import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { assertOnline, RightsError, mutationErrorMessage } from "@/lib/mutation-errors";
import { logEvent } from "@/lib/events";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMyRole } from "@/hooks/use-is-manager";
import { STATUS_COLORS, statusTextColor, suggestAssignee } from "@/lib/assign";
import { toast } from "sonner";
import { StatusHistory } from "@/components/status-history";
import { DeletedLetters } from "@/components/deleted-letters";
import { Hint, HINTS } from "@/components/hint";
import { isOnVacation, launchDateError, subjectError } from "@/lib/letter-edit";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Задачи · Трекер рассылок" },
      { name: "description", content: "Таск-трекер отдела email-рассылок" },
      { property: "og:title", content: "Задачи · Трекер рассылок" },
      { property: "og:description", content: "Таск-трекер отдела email-рассылок" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Letter = { id: string; subject: string; status: string; assignee_id: string | null; employees: { name: string } | null; launch_date: string | null; comment: string; vlast_rf: boolean | null; is_demo: boolean; project_id: string | null; projects: { name: string; short_name: string } | null };
type Draft = { opened_at?: number; touched?: boolean; suggested_id?: string | null; id?: string; orig_date?: string; status: string; assignee_id: string; project_id: string; subject: string; launch_date: string; comment: string; vlast: string; is_demo: boolean };
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
type InlineEdit = { id: string; field: "subject" | "date"; value: string; error?: string };
type Errs = Partial<Record<"project" | "subject" | "date", string | undefined>>;
function validate(d: Draft): Errs {
  const e: Errs = {};
  if (!d.project_id) e.project = "Выберите проект";
  if (!d.subject.trim()) e.subject = "Укажите тему письма";
  if (!d.launch_date) e.date = "Укажите срок запуска";
  else if (d.launch_date !== d.orig_date && d.launch_date < todayISO()) e.date = "Срок не может быть в прошлом";
  return e;
}
const errMsg = mutationErrorMessage;
const fmt = (d: string) => { const [y = 0, m = 1, day = 1] = d.split("-").map(Number); return `${day} ${MONTHS[m - 1]}${y === new Date().getFullYear() ? "" : ` ${y}`}`; };

function Index() {
  const qc = useQueryClient();
  const online = useOnlineStatus();
  const [editRevision, setEditRevision] = useState<Record<string, number>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Errs>({});
  const letters = useQuery({
    queryKey: ["letters"],
    queryFn: async () => {
      const { data, error } = await supabase.from("letters").select("id, subject, status, assignee_id, launch_date, comment, vlast_rf, is_demo, project_id, projects(name, short_name), employees!letters_assignee_id_fkey(name)").order("launch_date", { nullsFirst: false }).order("created_at");
      if (error) throw error;
      return data as Letter[];
    },
  });
  const projects = useQuery({
    queryKey: ["projects-options"],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("id, name, short_name").order("name");
      if (error) throw error;
      return data;
    },
  });
  const roleQ = useMyRole();
  const roleLoading = roleQ.isLoading;
  const isTester = roleQ.data === "tester";
  // Testers see only demo letters (RLS) and manage them like a manager.
  const isManager = roleQ.data === "manager" || isTester;
  const myEmp = useQuery({
    queryKey: ["my-employee-id"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const { data, error } = await supabase.from("profiles").select("employee_id").eq("id", u.user.id).maybeSingle();
      if (error) throw error;
      return data?.employee_id ?? null;
    },
  });
  const myEmpId = myEmp.data ?? null;
  const weightsQ = useQuery({
    queryKey: ["status-weights"],
    queryFn: async () => {
      const { data, error } = await supabase.from("status_weights").select("status, weight").order("position");
      if (error) throw error;
      return data;
    },
  });
  const staff = useQuery({
    queryKey: ["staff-for-assign"],
    queryFn: async () => {
      const [e, v] = await Promise.all([
        supabase.from("employees").select("id, name, role, is_demo").order("name"),
        supabase.from("vacations").select("employee_id, date_from, date_to"),
      ]);
      if (e.error) throw e.error;
      if (v.error) throw v.error;
      return { employees: e.data, vacations: v.data };
    },
  });
  const statuses = (weightsQ.data ?? []).map((w) => w.status);
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await assertOnline();
      const row: { status: string; assignee_id?: string | null; suggested_assignee_id?: string | null; project_id: string; subject: string; launch_date: string | null; comment: string; vlast_rf: boolean | null; is_demo?: boolean } = { status: d.status, project_id: d.project_id, subject: d.subject.trim(), launch_date: d.launch_date || null, comment: d.comment.trim(), vlast_rf: d.vlast === "" ? null : d.vlast === "yes" };
      if (isManager) { row.assignee_id = d.assignee_id || null; row.is_demo = isTester || d.is_demo; }
      if (!d.id) row.suggested_assignee_id = d.suggested_id ?? null;
      const { data: res, error } = d.id ? await supabase.from("letters").update(row).eq("id", d.id).select("id") : await supabase.from("letters").insert(row).select("id");
      if (error) throw error;
      const saved = res?.[0];
      if (!saved) throw new RightsError();
      return saved.id;
    },
    onSuccess: (newId, d) => {
      qc.invalidateQueries({ queryKey: ["letters"] }); qc.invalidateQueries({ queryKey: ["status-history"] }); setDraft(null);
      if (!d.id) { const name = isManager && d.assignee_id ? staff.data?.employees.find((e) => e.id === d.assignee_id)?.name : null; toast.success(`Письмо создано, назначено: ${name ?? "пока никому"}`);
        const chosen_id = d.assignee_id || null, suggested_id = d.suggested_id ?? null;
        logEvent("letter_created", { letter_id: newId, is_demo: d.is_demo, payload: { suggested_id, chosen_id, accepted: !!chosen_id && chosen_id === suggested_id, seconds_to_assign: d.opened_at ? Math.round((Date.now() - d.opened_at) / 1000) : null } }); }
    },
  });
  const quick = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: { status?: string; comment?: string; vlast_rf?: boolean | null; assignee_id?: string | null; subject?: string; launch_date?: string }; from_id?: string | null; is_demo?: boolean }) => {
      await assertOnline();
      const { data: res, error } = await supabase.from("letters").update(patch).eq("id", id).select("id");
      if (error) throw error;
      if (!res?.length) throw new RightsError();
    },
    onSuccess: (_r, v) => { if ("assignee_id" in v.patch) logEvent("assignee_changed", { letter_id: v.id, is_demo: v.is_demo ?? false, payload: { from_id: v.from_id ?? null, to_id: v.patch.assignee_id ?? null } }); if (v.patch.status) toast.success(`Статус изменён на «${v.patch.status}»`);
      if (v.patch.subject) toast.success("Тема изменена");
      if (v.patch.launch_date) { const name = v.patch.assignee_id ? staff.data?.employees.find((e) => e.id === v.patch.assignee_id)?.name : null; toast.success(`Срок изменён на ${fmt(v.patch.launch_date)}${name ? `, исполнитель: ${name}` : ""}`); } },
    onError: (e, v) => {
      setEditRevision((old) => ({ ...old, [v.id]: (old[v.id] ?? 0) + 1 }));
      toast.error(mutationErrorMessage(e, "inline"));
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ["letters"] }); qc.invalidateQueries({ queryKey: ["status-history"] }); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await assertOnline();
      const { data: res, error } = await supabase.from("letters").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!res?.length) throw new RightsError();
    },
    // Refetching letters recalculates every assignee's load, since load is derived from the list.
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["letters"] }); qc.invalidateQueries({ queryKey: ["deleted-letters"] }); qc.invalidateQueries({ queryKey: ["metrics"] }); setDraft(null); setDelTarget(null); toast.success("Письмо удалено"); },
    onError: (e) => { setDelTarget(null); toast.error(mutationErrorMessage(e, "delete")); },
  });
  const data = letters.data ?? [];
  const [fProject, setFProject] = useState("");
  const [fEmp, setFEmp] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [showLaunched, setShowLaunched] = useState(false);
  const [hideDemo, setHideDemo] = useState(false);
  const [onlyDemo, setOnlyDemo] = useState(false);
  const [delTarget, setDelTarget] = useState<{ id: string; subject: string } | null>(null);
  const [edit, setEditState] = useState<InlineEdit | null>(null);
  // The ref keeps Enter followed by the blur of the removed field from saving twice.
  const editRef = useRef<InlineEdit | null>(null);
  const setEdit = (e: InlineEdit | null) => { editRef.current = e; setEditState(e); };
  const [vac, setVac] = useState<{ letter: Letter; date: string } | null>(null);
  const commitEdit = (l: Letter) => {
    const e = editRef.current;
    if (!e || e.id !== l.id) return;
    if (e.field === "subject") {
      const v = e.value.trim(), error = subjectError(v);
      if (error) return setEdit({ ...e, error });
      setEdit(null);
      if (v !== l.subject) quick.mutate({ id: l.id, patch: { subject: v } });
      return;
    }
    const error = launchDateError(e.value, l.launch_date ?? "", todayISO());
    if (error) return setEdit({ ...e, error });
    setEdit(null);
    if (e.value === (l.launch_date ?? "")) return;
    if (l.assignee_id && staff.data && isOnVacation(staff.data.vacations, l.assignee_id, e.value)) return setVac({ letter: l, date: e.value });
    quick.mutate({ id: l.id, patch: { launch_date: e.value } });
  };
  const editKeys = (l: Letter) => (ev: React.KeyboardEvent) => { if (ev.key === "Enter") { ev.preventDefault(); commitEdit(l); } else if (ev.key === "Escape") { ev.preventDefault(); setEdit(null); } };
  const cellBtn = "w-full cursor-text rounded border border-transparent px-1.5 py-1 text-left hover:border-input focus-visible:border-input focus-visible:outline-hidden disabled:cursor-default disabled:hover:border-transparent";
  const cellInput = (bad: boolean) => `h-8 w-full rounded border bg-background px-1.5 text-sm focus:outline-hidden ${bad ? "border-destructive ring-1 ring-destructive" : "border-input"}`;
  const shown = data.filter((l) => (!fProject || l.project_id === fProject) && (!fEmp || (fEmp === "none" ? !l.assignee_id : l.assignee_id === fEmp)) && (!fStatus || l.status === fStatus) && (fStatus === "Запущено" || showLaunched || l.status !== "Запущено") && (!hideDemo || !l.is_demo) && (!onlyDemo || l.is_demo));
  const sel = "h-9 w-44 min-w-0 shrink-0 rounded-md border border-input bg-background px-3 text-sm shadow-xs";
  const ready = !!draft && !!draft.project_id && !!draft.subject.trim();
  const bad = "border-destructive ring-1 ring-destructive";
  const errText = (m?: string) => m ? <p className="text-sm text-destructive">{m}</p> : null;
  const assignLoading = staff.isLoading || weightsQ.isLoading;
  const pick = draft && ready && staff.data && weightsQ.data ? suggestAssignee({
    employees: staff.data.employees.filter((e) => e.is_demo === draft.is_demo), vacations: staff.data.vacations, letters: data.filter((l) => l.is_demo === draft.is_demo),
    weights: Object.fromEntries((weightsQ.data ?? []).map((w) => [w.status, w.weight])),
    launchDate: draft.launch_date || null, excludeLetterId: draft.id,
  }) : null;

  const assignFail = staff.isError || weightsQ.isError;
  // Same picker as in the new letter form, run for the date the manager has just chosen.
  const vacPick = vac && staff.data && weightsQ.data ? suggestAssignee({
    employees: staff.data.employees.filter((e) => e.is_demo === vac.letter.is_demo), vacations: staff.data.vacations, letters: data.filter((l) => l.is_demo === vac.letter.is_demo),
    weights: Object.fromEntries(weightsQ.data.map((w) => [w.status, w.weight])),
    launchDate: vac.date, excludeLetterId: vac.letter.id,
  }) : null;
  const vacName = vac?.letter.employees?.name ?? "Исполнитель";
  const chosen = !draft ? "" : draft.touched || draft.id ? draft.assignee_id : pick?.suggested?.id ?? draft.assignee_id;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">Задачи</h1>
        {isManager && <Button disabled={!online || roleLoading} onClick={() => { save.reset(); setErrs({}); logEvent("letter_form_opened"); setDraft({ opened_at: Date.now(), status: "Проект", assignee_id: "", project_id: "", subject: "", launch_date: "", comment: "", vlast: "", is_demo: isTester }); }}>Новое письмо</Button>}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <select aria-label="Фильтр по проекту" value={fProject} onChange={(e) => setFProject(e.target.value)} className={sel}>
          <option value="">Все проекты</option>
          {(projects.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.short_name || p.name}</option>)}
        </select>
        <select aria-label="Фильтр по сотруднику" value={fEmp} onChange={(e) => setFEmp(e.target.value)} className={sel}>
          <option value="">Все сотрудники</option>
          <option value="none">Не назначен</option>
          {(staff.data?.employees ?? []).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <select aria-label="Фильтр по статусу" value={fStatus} onChange={(e) => setFStatus(e.target.value)} className={sel}>
          <option value="">Все статусы</option>
          {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <Button variant="outline" aria-pressed={showLaunched} onClick={() => setShowLaunched((v) => !v)} className={`h-9 shrink-0 px-3 shadow-xs ${showLaunched ? "border-launched bg-launched text-launched-foreground hover:bg-launched/90 hover:text-launched-foreground" : "border-launched/30 bg-launched/10 text-launched hover:bg-launched/15 hover:text-launched"}`}>
          {showLaunched ? "Запущенные показаны" : "Показать запущенные письма"}
        </Button>
        <Button variant="outline" aria-pressed={hideDemo} onClick={() => { setHideDemo((v) => !v); setOnlyDemo(false); }} className={`h-9 shrink-0 px-3 shadow-xs ${hideDemo ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground" : ""}`}>
          {hideDemo ? "Учебные скрыты" : "Скрыть учебные"}
        </Button>
        <Button variant="outline" aria-pressed={onlyDemo} onClick={() => { setOnlyDemo((v) => !v); setHideDemo(false); }} className={`h-9 shrink-0 px-3 shadow-xs ${onlyDemo ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground" : ""}`}>
          {onlyDemo ? "Показаны только учебные" : "Показать только учебные"}
        </Button>
        {(fProject || fEmp || fStatus || showLaunched || hideDemo || onlyDemo) && <Button variant="ghost" className="h-9 shrink-0 px-3" onClick={() => { setFProject(""); setFEmp(""); setFStatus(""); setShowLaunched(false); setHideDemo(false); setOnlyDemo(false); }}>Сбросить</Button>}
      </div>
            <div className="mt-3 rounded-lg border border-border bg-card">
        {letters.isLoading ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p>
          : letters.error && !letters.data ? <p className="p-8 text-center text-destructive">Не удалось загрузить письма</p>
          : data.length === 0 ? <p className="p-12 text-center text-muted-foreground">Писем пока нет</p>
          : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-sm">
            <thead className="bg-muted/50 text-left text-muted-foreground">
              <tr>{["Проект", "Тема", "Статус", "Исполнитель", "Срок", "Власть РФ", "Комментарий", ""].map((h, i) => <th key={i} className="px-3 py-2 font-medium">{h === "Власть РФ" ? <span className="flex items-center gap-1 whitespace-nowrap">{h}<Hint label={h}>{HINTS.vlast}</Hint></span> : h}</th>)}</tr>
            </thead>
            <tbody>
              {shown.length === 0 ? <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">Нет писем по выбранным фильтрам</td></tr> : shown.map((l) => { const mine = isManager || (!!myEmpId && l.assignee_id === myEmpId); return (
                <tr key={`${l.id}:${editRevision[l.id] ?? 0}`} className="border-t border-border align-middle">
                  <td className="px-3 py-2">{l.projects ? <span title={l.projects.name} className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wide text-foreground">{l.projects.short_name || l.projects.name}</span> : "—"}</td>
                  <td className="px-3 py-2 font-medium text-foreground">
                    {edit?.id === l.id && edit.field === "subject" ? (
                      <div className="grid min-w-48 gap-1">
                        <input autoFocus aria-label={`Тема письма «${l.subject}»`} aria-invalid={!!edit.error} value={edit.value} onChange={(e) => setEdit({ id: l.id, field: "subject", value: e.target.value })} onBlur={() => commitEdit(l)} onKeyDown={editKeys(l)} className={cellInput(!!edit.error)} />
                        {edit.error && <p role="alert" className="text-xs font-normal text-destructive">{edit.error}</p>}
                      </div>
                    ) : isManager ? (
                      <button type="button" disabled={!online || quick.isPending} title="Нажмите, чтобы изменить тему" aria-label={`Изменить тему письма «${l.subject}»`} onClick={() => setEdit({ id: l.id, field: "subject", value: l.subject })} className={`${cellBtn} font-medium`}>{l.subject}</button>
                    ) : l.subject}
                    {l.is_demo && <span className="ml-2 rounded-sm border border-border bg-muted px-1.5 py-0.5 align-middle text-[11px] font-medium text-muted-foreground">учебная</span>}
                  </td>
                  <td className="px-3 py-2">{!mine ? <StatusBadge status={l.status} className="rounded-full px-3" /> : (
                    <select disabled={!online || quick.isPending} aria-label={`Статус письма «${l.subject}»`} value={l.status} onChange={(e) => quick.mutate({ id: l.id, patch: { status: e.target.value } })} className="h-6 w-fit max-w-full cursor-pointer appearance-none rounded-full border-0 px-3 text-xs font-medium focus:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" style={{ background: STATUS_COLORS[l.status] ?? "#e6e6e6", color: statusTextColor(STATUS_COLORS[l.status] ?? "#e6e6e6") }}>
                      {statuses.map((s) => <option key={s} value={s} style={{ background: "#fff", color: "#1f1f1f" }}>{s}</option>)}
                    </select>)}
                  </td>
                  <td className="px-3 py-2">{isManager ? (
                    <select disabled={!online || quick.isPending} aria-label={`Исполнитель письма «${l.subject}»`} value={l.assignee_id ?? ""} onChange={(e) => quick.mutate({ id: l.id, from_id: l.assignee_id, is_demo: l.is_demo, patch: { assignee_id: e.target.value || null } })} className="h-8 w-40 min-w-0 cursor-pointer rounded-md border border-transparent bg-transparent px-1.5 text-sm hover:border-input focus:border-input focus:outline-hidden">
                      <option value="">Не назначен</option>
                      {(staff.data?.employees ?? []).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  ) : l.employees?.name ?? <span className="text-muted-foreground">Не назначен</span>}</td>
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">
                    {edit?.id === l.id && edit.field === "date" ? (
                      <div className="grid gap-1">
                        <input autoFocus type="date" aria-label={`Срок запуска письма «${l.subject}»`} aria-invalid={!!edit.error} value={edit.value} onChange={(e) => setEdit({ id: l.id, field: "date", value: e.target.value })} onBlur={() => commitEdit(l)} onKeyDown={editKeys(l)} className={cellInput(!!edit.error)} />
                        {edit.error && <p role="alert" className="whitespace-normal text-xs text-destructive">{edit.error}</p>}
                      </div>
                    ) : isManager ? (
                      <button type="button" disabled={!online || quick.isPending} title="Нажмите, чтобы изменить срок" aria-label={`Изменить срок запуска письма «${l.subject}»`} onClick={() => setEdit({ id: l.id, field: "date", value: l.launch_date ?? "" })} className={`${cellBtn} tabular-nums`}>{l.launch_date ? fmt(l.launch_date) : <span className="text-muted-foreground">—</span>}</button>
                    ) : l.launch_date ? fmt(l.launch_date) : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-3 py-2">{!isManager ? <span className={l.vlast_rf == null ? "text-muted-foreground" : ""}>{l.vlast_rf == null ? "—" : l.vlast_rf ? "Да" : "Нет"}</span> : <select disabled={!online || quick.isPending} aria-label={`Власть РФ для письма «${l.subject}»`} value={l.vlast_rf == null ? "" : l.vlast_rf ? "yes" : "no"} onChange={(e) => quick.mutate({ id: l.id, patch: { vlast_rf: e.target.value === "" ? null : e.target.value === "yes" } })} className="h-8 w-20 cursor-pointer rounded-md border border-transparent bg-transparent px-1.5 text-sm hover:border-input focus:border-input focus:outline-hidden"><option value="">—</option><option value="yes">Да</option><option value="no">Нет</option></select>}</td>
                  <td className="px-3 py-2">{!mine ? <div className="w-56 whitespace-pre-wrap px-1.5 text-sm text-muted-foreground">{l.comment}</div> : <textarea disabled={!online || quick.isPending} aria-label={`Комментарий к письму «${l.subject}»`} key={l.comment} defaultValue={l.comment} rows={Math.max(1, l.comment.split("\n").length)} placeholder="Добавить…" onBlur={(e) => { const v = e.target.value.trim(); if (v !== l.comment) quick.mutate({ id: l.id, patch: { comment: v } }); }} className="w-56 resize-y rounded border border-transparent bg-transparent px-1.5 py-1 text-sm text-muted-foreground hover:border-input focus:border-input focus:bg-background focus:text-foreground focus:outline-hidden" />}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{isManager && <span className="inline-flex gap-2"><Button variant="outline" size="sm" onClick={() => { save.reset(); remove.reset(); setErrs({}); setDraft({ id: l.id, orig_date: l.launch_date ?? "", status: l.status, assignee_id: l.assignee_id ?? "", project_id: l.project_id ?? "", subject: l.subject, launch_date: l.launch_date ?? "", comment: l.comment, vlast: l.vlast_rf == null ? "" : l.vlast_rf ? "yes" : "no", is_demo: l.is_demo }); }}>Изменить</Button><Button variant="outline" size="sm" aria-label={`Удалить письмо «${l.subject}»`} disabled={!online || remove.isPending} className="text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDelTarget({ id: l.id, subject: l.subject }); }}>Удалить</Button></span>}</td>
                </tr>
              ); })}
            </tbody>
          </table>
          </div>
        )}
      </div>
      <DeletedLetters />
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{draft?.id ? "Изменить письмо" : "Новое письмо"}</DialogTitle></DialogHeader>
          {draft && (
            <form id="letter-form" className="grid min-w-0 gap-4" noValidate onSubmit={(ev) => { ev.preventDefault(); if (!online || save.isPending || (!draft.id && (assignFail || assignLoading))) return; const e = validate(draft); setErrs(e); if (Object.keys(e).length === 0) save.mutate({ ...draft, assignee_id: chosen, suggested_id: pick?.suggested?.id ?? null }); }}>
              <div className="grid gap-2">
                <Label htmlFor="letter-project">Проект</Label>
                <select id="letter-project" required value={draft.project_id} aria-invalid={!!errs.project} onChange={(e) => { setDraft({ ...draft, project_id: e.target.value }); setErrs({ ...errs, project: undefined }); }} className={`${errs.project ? bad : ""} h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs`}>
                  <option value="" disabled>Выберите проект</option>
                  {(projects.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.short_name ? `${p.short_name} · ${p.name}` : p.name}</option>)}
                </select>
                {errText(errs.project)}
              </div>
              <div className="grid gap-2"><Label htmlFor="letter-subject">Тема</Label><Input id="letter-subject" aria-invalid={!!errs.subject} className={errs.subject ? bad : ""} value={draft.subject} onChange={(e) => { setDraft({ ...draft, subject: e.target.value }); setErrs({ ...errs, subject: undefined }); }} />{errText(errs.subject)}</div>
              <div className="grid gap-2"><Label htmlFor="letter-date">Срок запуска</Label><Input id="letter-date" type="date" min={todayISO()} aria-invalid={!!errs.date} className={errs.date ? bad : ""} value={draft.launch_date} onChange={(e) => { setDraft({ ...draft, launch_date: e.target.value }); setErrs({ ...errs, date: undefined }); }} />{errText(errs.date)}</div>
              <div className="grid gap-2">
                <Label htmlFor="letter-status">Статус</Label>
                <select id="letter-status" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })} className="h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs">
                  {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="grid gap-2"><div className="flex items-center gap-1"><Label htmlFor="letter-vlast">Власть РФ</Label><Hint label="Власть РФ">{HINTS.vlast}</Hint></div><select id="letter-vlast" value={draft.vlast} onChange={(e) => setDraft({ ...draft, vlast: e.target.value })} className="h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"><option value="">Не указано</option><option value="yes">Да</option><option value="no">Нет</option></select></div>
              <div className="grid gap-2"><Label htmlFor="letter-comment">Комментарий</Label><Textarea id="letter-comment" rows={3} value={draft.comment} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} /></div>
              {isManager && <div className="flex items-center gap-1"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_demo} disabled={isTester} onChange={(e) => setDraft({ ...draft, is_demo: e.target.checked })} className="size-4 accent-primary" />Учебная запись</label><Hint label="Учебная запись">{HINTS.demo}</Hint></div>}
              {assignFail && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">Не удалось загрузить данные для подбора исполнителя</p>}
              {ready && !assignFail && assignLoading && <p className="rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground" aria-label="Предложенный исполнитель">Подбираем исполнителя…</p>}
              {pick && (
                <section className="grid gap-3 rounded-md border border-border bg-muted/40 p-3 text-sm" aria-label="Предложенный исполнитель">
                  <div>
                    <div className="font-medium text-foreground">Предлагаем: {pick.suggested ? pick.suggested.name : "некого, все в отпуске"}</div>
                    <div className="text-muted-foreground">Наименьшая загрузка{draft.launch_date ? ` среди тех, кто не в отпуске ${fmt(draft.launch_date)}` : ""}. При равенстве: меньше писем с ненулевым весом, затем по алфавиту.</div>
                  </div>
                  <div className="flex items-center gap-1 font-medium text-foreground">Загрузка<Hint label="Загрузка">{HINTS.load}</Hint></div>
                  <ul className="grid gap-2">
                    {pick.candidates.map((c) => (
                      <li key={c.employee.id}>
                        <div className={c.employee.id === pick.suggested?.id ? "font-semibold text-foreground" : "text-foreground"}>{c.employee.name}: загрузка {c.load}{c.items.length ? `, писем с весом: ${c.weighted}` : ""}</div>
                        {c.items.length > 0 && <div className="text-xs text-muted-foreground">{c.items.map((it) => `«${it.subject}»: ${it.status} (${it.weight})`).join("; ")}</div>}
                      </li>
                    ))}
                  </ul>
                  {pick.skipped.length > 0 && <div className="text-muted-foreground">В отпуске на дату запуска, пропущены: {pick.skipped.map((s) => s.employee.name).join(", ")}</div>}
                  {pick.heads.length > 0 && <div className="text-muted-foreground">Руководители, не предлагаются: {pick.heads.map((s) => s.employee.name).join(", ")}</div>}
                  {isManager ? (
                    <div className="grid gap-2">
                      <select aria-label="Исполнитель" value={chosen} onChange={(e) => setDraft({ ...draft, assignee_id: e.target.value, touched: true })} className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm shadow-xs">
                        <option value="">Не назначен</option>
                        {(staff.data?.employees ?? []).map((e) => <option key={e.id} value={e.id}>{e.name}{e.id === pick.suggested?.id ? " (предложен системой)" : ""}</option>)}
                      </select>
                    </div>
                  ) : <div className="text-muted-foreground">Назначает исполнителя руководитель.</div>}
                </section>
              )}
              {draft.id && <StatusHistory letterId={draft.id} />}
              {(save.isError || !online) && <p className="text-sm text-destructive">{errMsg(save.error)}</p>}
            </form>
          )}
          <DialogFooter className="gap-2">
            {draft?.id && isManager && <Button type="button" variant="destructive" className="sm:mr-auto" disabled={!online || remove.isPending} onClick={() => setDelTarget({ id: draft.id ?? "", subject: draft.subject })}>Удалить</Button>}
            
            <Button type="submit" form="letter-form" disabled={!online || save.isPending || roleLoading || (!draft?.id && (assignFail || assignLoading))}>{save.isPending ? "Сохраняем…" : isManager && chosen ? "Назначить" : "Сохранить"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!delTarget} onOpenChange={(o) => !o && setDelTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить письмо „{delTarget?.subject}“?</AlertDialogTitle>
            <AlertDialogDescription>Его нельзя будет вернуть.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction disabled={!online || remove.isPending} className="bg-destructive text-white hover:bg-destructive/90" onClick={(e) => { e.preventDefault(); if (delTarget?.id) remove.mutate(delTarget.id); }}>Удалить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!vac} onOpenChange={(o) => !o && setVac(null)}>
        <AlertDialogContent className="max-w-[calc(100vw-2rem)] grid-cols-[minmax(0,1fr)] rounded-lg sm:max-w-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Исполнитель в отпуске</AlertDialogTitle>
            <AlertDialogDescription>
              {vac && `${vacName} в отпуске ${fmt(vac.date)}. `}
              {vacPick?.suggested ? `Система предлагает сменить исполнителя на: ${vacPick.suggested.name}. У этого сотрудника наименьшая загрузка (${vacPick.candidates[0]?.load ?? 0}) среди тех, кто свободен в этот день.` : assignFail ? "Не удалось загрузить данные для подбора исполнителя." : "Свободных исполнителей на эту дату нет."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-wrap sm:space-x-0">
            <AlertDialogCancel className="mt-0">Не менять срок</AlertDialogCancel>
            <Button variant="outline" disabled={!online || quick.isPending} onClick={() => { if (vac) quick.mutate({ id: vac.letter.id, patch: { launch_date: vac.date } }); setVac(null); }}>Оставить исполнителя</Button>
            {vacPick?.suggested && <AlertDialogAction disabled={!online || quick.isPending} onClick={() => { if (vac && vacPick.suggested) quick.mutate({ id: vac.letter.id, from_id: vac.letter.assignee_id, is_demo: vac.letter.is_demo, patch: { launch_date: vac.date, assignee_id: vacPick.suggested.id } }); setVac(null); }}>Назначить: {vacPick.suggested.name}</AlertDialogAction>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function StatusBadge({ status, className = "" }: { status: string; className?: string }) {
  const bg = STATUS_COLORS[status] ?? "#e6e6e6";
  return <span className={`inline-block rounded px-1.5 py-0.5 align-middle text-xs font-medium ${className}`} style={{ background: bg, color: statusTextColor(bg) }}>{status}</span>;
}
