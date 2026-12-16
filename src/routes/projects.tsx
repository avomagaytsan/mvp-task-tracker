import { Hint, HINTS } from "@/components/hint";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { assertOnline, mutationErrorMessage, RightsError, isNetworkError } from "@/lib/mutation-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIsTester } from "@/hooks/use-is-manager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { projectDeleteConsequence, projectDeleteError } from "@/lib/project-deletion";
import { toast } from "sonner";

export const Route = createFileRoute("/projects")({
  head: () => ({
    meta: [
      { title: "Проекты · Трекер рассылок" },
      { name: "description", content: "Список проектов отдела" },
      { property: "og:title", content: "Проекты · Трекер рассылок" },
      { property: "og:description", content: "Список проектов отдела" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProjectsPage,
});

type Project = { id: string; name: string; short_name: string; city: string; date_from: string | null; date_to: string | null; is_demo: boolean; letters: { count: number }[] };
type Draft = { id?: string; name: string; short_name: string; city: string; date_from: string; date_to: string; is_demo: boolean };
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const parts = (d: string) => { const [y = 0, m = 1, day = 1] = d.split("-").map(Number); return { y, m, day }; };
const yr = (y: number) => (y === new Date().getFullYear() ? "" : ` ${y}`);
const one = (d: string) => { const x = parts(d); return `${x.day} ${MONTHS[x.m - 1]}${yr(x.y)}`; };
const period = (p: Project) => {
  if (p.date_from && p.date_to) {
    const a = parts(p.date_from), b = parts(p.date_to);
    if (p.date_from === p.date_to) return one(p.date_from);
    if (a.y === b.y && a.m === b.m) return `${a.day}–${b.day} ${MONTHS[b.m - 1]}${yr(b.y)}`;
    if (a.y === b.y) return `${a.day} ${MONTHS[a.m - 1]} – ${b.day} ${MONTHS[b.m - 1]}${yr(b.y)}`;
    return `${one(p.date_from)} – ${one(p.date_to)}`;
  }
  if (p.date_from) return `с ${one(p.date_from)}`;
  if (p.date_to) return `по ${one(p.date_to)}`;
  return "";
};

function ProjectsPage() {
  const qc = useQueryClient();
  const online = useOnlineStatus();
  const isTester = useIsTester();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [onlyDemo, setOnlyDemo] = useState(false);
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("id, name, short_name, city, date_from, date_to, is_demo, letters(count)").order("date_from", { ascending: true }).order("name");
      if (error) throw error;
      return data as Project[];
    },
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      await assertOnline();
      const row = { name: d.name.trim(), short_name: d.short_name.trim(), city: d.city.trim(), date_from: d.date_from || null, date_to: d.date_to || null, is_demo: isTester || d.is_demo };
      const { data: saved, error } = d.id ? await supabase.from("projects").update(row).eq("id", d.id).select("id") : await supabase.from("projects").insert(row).select("id");
      if (error) throw error;
      if (!saved?.length) throw new RightsError();
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); setDraft(null); },
  });

  const remove = useMutation({
    mutationFn: async (p: Project) => {
      await assertOnline();
      const { data: deleted, error } = await supabase.from("projects").delete().eq("id", p.id).select("id");
      if (error) throw error;
      if (!deleted?.length) throw new RightsError();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      qc.invalidateQueries({ queryKey: ["projects-options"] });
      setDeleting(null);
      toast.success("Проект удалён");
    },
    onError: (error) => {
      setDeleting(null);
      toast.error(isNetworkError(error) || error instanceof RightsError ? mutationErrorMessage(error, "delete") : projectDeleteError(error));
    },
  });

  const badDates = !!draft && !!draft.date_from && !!draft.date_to && draft.date_to < draft.date_from;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">Проекты</h1>
        <Button disabled={!online} onClick={() => setDraft({ name: "", short_name: "", city: "", date_from: "", date_to: "", is_demo: isTester })}>Добавить проект</Button>
      </div>
      <div className="mt-6">
        <Button variant="outline" aria-pressed={onlyDemo} onClick={() => setOnlyDemo((v) => !v)} className={`h-9 px-3 shadow-xs ${onlyDemo ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground" : ""}`}>
          {onlyDemo ? "Показаны только учебные" : "Показать только учебные"}
        </Button>
      </div>
      <div className="mt-3 rounded-lg border border-border bg-card">
        {isLoading ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p>
          : error ? <p className="p-8 text-center text-destructive">Не удалось загрузить список</p>
          : data.length === 0 ? <p className="p-12 text-center text-muted-foreground">Проектов пока нет</p>
          : (
          <ul>
            {onlyDemo && !data.some((p) => p.is_demo) && <li className="p-8 text-center text-muted-foreground">Учебных проектов нет</li>}
            {data.filter((p) => !onlyDemo || p.is_demo).map((p, i) => (
              <li key={p.id} className={`flex items-center justify-between gap-4 p-3 ${i ? "border-t border-border" : ""}`}>
                <div className="min-w-0"><div className="truncate font-medium text-foreground">{p.short_name && <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">{p.short_name}</span>}{p.name}{p.is_demo && <span className="ml-2 rounded-sm border border-border bg-muted px-1.5 py-0.5 align-middle text-[11px] font-medium text-muted-foreground">учебная</span>}</div>{(p.city || period(p)) && <div className="text-sm text-muted-foreground">{[p.city, period(p)].filter(Boolean).join(" · ")}</div>}</div>
                <div className="flex shrink-0 gap-2">
                  <Button variant="outline" size="sm" onClick={() => setDraft({ id: p.id, name: p.name, short_name: p.short_name, city: p.city, date_from: p.date_from ?? "", date_to: p.date_to ?? "", is_demo: p.is_demo })}>Изменить</Button>
                  <Button variant="outline" size="sm" disabled={!online || remove.isPending} onClick={() => setDeleting(p)}>Удалить</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Изменить проект" : "Новый проект"}</DialogTitle></DialogHeader>
          {draft && (
            <form id="proj-form" className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); if (online && !save.isPending && draft.name.trim() && !badDates) save.mutate(draft); }}>
              <div className="grid gap-2"><Label htmlFor="proj-name">Название</Label><Input id="proj-name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
              <div className="grid gap-2"><Label htmlFor="proj-short">Аббревиатура</Label><Input id="proj-short" maxLength={20} value={draft.short_name} onChange={(e) => setDraft({ ...draft, short_name: e.target.value })} /></div>
              <div className="grid gap-2"><Label htmlFor="proj-city">Город</Label><Input id="proj-city" value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} /></div>
              <div className="flex items-center gap-1"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.is_demo} disabled={isTester} onChange={(e) => setDraft({ ...draft, is_demo: e.target.checked })} className="size-4 accent-primary" />Учебная запись</label><Hint label="Учебная запись">{HINTS.demo}</Hint></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2"><Label htmlFor="proj-from">Начало</Label><Input id="proj-from" type="date" value={draft.date_from} onChange={(e) => setDraft({ ...draft, date_from: e.target.value })} /></div>
                <div className="grid gap-2"><Label htmlFor="proj-to">Окончание</Label><Input id="proj-to" type="date" value={draft.date_to} onChange={(e) => setDraft({ ...draft, date_to: e.target.value })} /></div>
              </div>
              {badDates && <p className="text-sm text-destructive">Дата окончания раньше даты начала</p>}
              {(save.isError || !online) && <p className="text-sm text-destructive">{mutationErrorMessage(save.error)}</p>}
            </form>
          )}
          <DialogFooter><Button type="submit" form="proj-form" disabled={!online || save.isPending}>Сохранить</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && !remove.isPending && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Удалить проект?</AlertDialogTitle>
            <AlertDialogDescription>Проект «{deleting?.name}». {projectDeleteConsequence(deleting?.letters[0]?.count ?? 0)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!online || remove.isPending}>Отмена</AlertDialogCancel>
            <AlertDialogAction disabled={!online || remove.isPending} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={(event) => { event.preventDefault(); if (deleting) remove.mutate(deleting); }}>
              {remove.isPending ? "Удаляем…" : "Удалить"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
