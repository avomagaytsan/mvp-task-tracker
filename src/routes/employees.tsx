import { Hint, HINTS } from "@/components/hint";
import { toast } from "sonner";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { assertOnline, mutationErrorMessage, RightsError } from "@/lib/mutation-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIsTester } from "@/hooks/use-is-manager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/employees")({
  head: () => ({ meta: [{ title: "Сотрудники · Трекер рассылок" }, { name: "description", content: "Список сотрудников отдела" }, { property: "og:title", content: "Сотрудники · Трекер рассылок" }, { property: "og:description", content: "Список сотрудников отдела" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: EmployeesPage,
});

type Vac = { date_from: string; date_to: string };
type Employee = { id: string; name: string; role: string; is_demo: boolean; position: number; vacations: Vac[] };
type Draft = { id?: string; name: string; role: string; is_demo: boolean; vacations: Vac[] };
const empty: Draft = { name: "", role: "", is_demo: false, vacations: [] };

const fmt = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("ru-RU") : "");

function EmployeesPage() {
  const qc = useQueryClient();
  const online = useOnlineStatus();
  const isTester = useIsTester();
  const [draft, setDraft] = useState<Draft | null>(null);
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const { data, error } = await supabase.from("employees").select("id, name, role, is_demo, position, vacations(date_from, date_to)").order("position").order("name");
      if (error) throw error;
      return (data as Employee[]).map((e) => ({ ...e, vacations: [...e.vacations].sort((a, b) => a.date_from.localeCompare(b.date_from)) }));
    },
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await assertOnline();
      const row = { name: d.name.trim(), role: d.role.trim(), is_demo: isTester || d.is_demo };
      let id = d.id;
      if (id) {
        const { data: saved, error } = await supabase.from("employees").update(row).eq("id", id).select("id");
        if (error) throw error;
        if (!saved?.length) throw new RightsError();
        const { error: delErr } = await supabase.from("vacations").delete().eq("employee_id", id);
        if (delErr) throw delErr;
      } else {
        const maxPos = Math.max(0, ...(qc.getQueryData<Employee[]>(["employees"]) ?? []).map((e) => e.position));
        const { data, error } = await supabase.from("employees").insert({ ...row, position: maxPos + 1 }).select("id").single();
        if (error) throw error;
        id = data.id;
      }
      if (!id) throw new RightsError();
      const vacs = d.vacations.filter((v) => v.date_from && v.date_to).map((v) => ({ ...v, employee_id: id }));
      if (vacs.length) {
        const { error } = await supabase.from("vacations").insert(vacs);
        if (error) throw error;
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["employees"] }); setDraft(null); },
  });
  const move = useMutation({
    mutationFn: async ({ i, dir }: { i: number; dir: -1 | 1 }) => {
      await assertOnline();
      const list = [...data];
      const j = i + dir;
      const current = list[i], adjacent = list[j];
      if (!current || !adjacent) return;
      [list[i], list[j]] = [adjacent, current];
      const changed = list.map((e, k) => ({ id: e.id, position: k + 1 })).filter((u, k) => data[k]?.id !== u.id || data[k]?.position !== k + 1);
      for (const u of changed) {
        const { data: saved, error } = await supabase.from("employees").update({ position: u.position }).eq("id", u.id).select("id");
        if (error) throw error;
        if (!saved?.length) throw new RightsError();
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees"] }),
    onError: (error) => toast.error(mutationErrorMessage(error, "inline")),
  });
  const badDates = !!draft && draft.vacations.some((v) => v.date_from && v.date_to && v.date_to < v.date_from);
  const incomplete = !!draft && draft.vacations.some((v) => !v.date_from !== !v.date_to);
  const setVac = (i: number, patch: Partial<Vac>) => draft && setDraft({ ...draft, vacations: draft.vacations.map((v, j) => (j === i ? { ...v, ...patch } : v)) });

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">Сотрудники</h1>
        <Button disabled={!online} onClick={() => setDraft({ ...empty, is_demo: isTester })}>Добавить сотрудника</Button>
      </div>
      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        {isLoading ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p>
          : error ? <p className="p-8 text-center text-destructive">Не удалось загрузить список</p>
          : data.length === 0 ? <p className="p-12 text-center text-muted-foreground">Сотрудников пока нет</p>
          : (
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-muted-foreground">
              <tr><th className="w-20 p-3" /><th className="p-3 font-medium">Имя</th><th className="p-3 font-medium"><span className="flex items-center gap-1">Роль<Hint label="Роль">{HINTS.role}</Hint></span></th><th className="p-3 font-medium">Отпуска</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {data.map((e, i) => (
                <tr key={e.id} className="border-t border-border">
                  <td className="p-3 whitespace-nowrap">
                    <Button variant="ghost" size="sm" aria-label="Переместить выше" disabled={i === 0 || !online || move.isPending} onClick={() => move.mutate({ i, dir: -1 })}>↑</Button>
                    <Button variant="ghost" size="sm" aria-label="Переместить ниже" disabled={i === data.length - 1 || !online || move.isPending} onClick={() => move.mutate({ i, dir: 1 })}>↓</Button>
                  </td>
                  <td className="p-3 font-medium text-foreground">{e.name}{e.is_demo && <span className="ml-2 rounded-sm border border-border bg-muted px-1.5 py-0.5 align-middle text-[11px] font-medium text-muted-foreground">учебная</span>}</td>
                  <td className="p-3">{e.role || "—"}</td>
                  <td className="p-3">{e.vacations.length ? e.vacations.map((v, i) => <div key={i}>с {fmt(v.date_from)} по {fmt(v.date_to)}</div>) : "—"}</td>
                  <td className="p-3 text-right">
                    <Button variant="outline" size="sm" onClick={() => setDraft({ id: e.id, name: e.name, role: e.role, is_demo: e.is_demo, vacations: e.vacations.map((v) => ({ ...v })) })}>Изменить</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Изменить сотрудника" : "Новый сотрудник"}</DialogTitle></DialogHeader>
          {draft && (
            <form id="emp-form" className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); if (online && !save.isPending && draft.name.trim() && !badDates && !incomplete) save.mutate(draft); }}>
              <div className="grid gap-2"><Label htmlFor="emp-name">Имя</Label><Input id="emp-name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
              <div className="grid gap-2"><div className="flex items-center gap-1"><Label htmlFor="emp-role">Роль</Label><Hint label="Роль">{HINTS.role}</Hint></div><Input id="emp-role" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} /></div>
              <div className="flex items-center gap-1"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_demo} disabled={isTester} onChange={(e) => setDraft({ ...draft, is_demo: e.target.checked })} className="size-4 accent-primary" />Учебная запись</label><Hint label="Учебная запись">{HINTS.demo}</Hint></div>
              <div className="grid gap-2">
                <span className="text-sm font-medium">Отпуска</span>
                {draft.vacations.length === 0 && <p className="text-sm text-muted-foreground">Отпусков пока нет</p>}
                {draft.vacations.map((v, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                    <div className="grid gap-1"><Label htmlFor={`vac-from-${i}`} className="text-xs text-muted-foreground">С</Label><Input id={`vac-from-${i}`} type="date" value={v.date_from} onChange={(e) => setVac(i, { date_from: e.target.value })} /></div>
                    <div className="grid gap-1"><Label htmlFor={`vac-to-${i}`} className="text-xs text-muted-foreground">По</Label><Input id={`vac-to-${i}`} type="date" value={v.date_to} onChange={(e) => setVac(i, { date_to: e.target.value })} /></div>
                    <Button type="button" variant="ghost" size="sm" aria-label="Удалить отпуск" onClick={() => setDraft({ ...draft, vacations: draft.vacations.filter((_, j) => j !== i) })}>✕</Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setDraft({ ...draft, vacations: [...draft.vacations, { date_from: "", date_to: "" }] })}>+ Добавить отпуск</Button>
              </div>
              {incomplete && <p className="text-sm text-destructive">Укажите обе даты у каждого отпуска</p>}
              {badDates && <p className="text-sm text-destructive">Дата окончания отпуска раньше даты начала</p>}
              {(save.isError || !online) && <p className="text-sm text-destructive">{mutationErrorMessage(save.error)}</p>}
            </form>
          )}
          <DialogFooter><Button type="submit" form="emp-form" disabled={!online || save.isPending}>Сохранить</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
