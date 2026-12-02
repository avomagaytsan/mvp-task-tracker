import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Задачи — Трекер рассылок" },
      { name: "description", content: "Таск-трекер отдела email-рассылок" },
      { property: "og:title", content: "Задачи — Трекер рассылок" },
      { property: "og:description", content: "Таск-трекер отдела email-рассылок" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type Letter = { id: string; subject: string; launch_date: string | null; comment: string; project_id: string | null; projects: { name: string; short_name: string } | null };
type Draft = { id?: string; project_id: string; subject: string; launch_date: string; comment: string };
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const fmt = (d: string) => { const [y = 0, m = 1, day = 1] = d.split("-").map(Number); return `${day} ${MONTHS[m - 1]}${y === new Date().getFullYear() ? "" : ` ${y}`}`; };

function Index() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const letters = useQuery({
    queryKey: ["letters"],
    queryFn: async () => {
      const { data, error } = await supabase.from("letters").select("id, subject, launch_date, comment, project_id, projects(name, short_name)").order("launch_date", { nullsFirst: false }).order("created_at");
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
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const row = { project_id: d.project_id, subject: d.subject.trim(), launch_date: d.launch_date || null, comment: d.comment.trim() };
      const { error } = d.id ? await supabase.from("letters").update(row).eq("id", d.id) : await supabase.from("letters").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["letters"] }); setDraft(null); },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("letters").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["letters"] }); setDraft(null); },
  });
  const data = letters.data ?? [];

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">Задачи</h1>
        <Button onClick={() => { save.reset(); setDraft({ project_id: "", subject: "", launch_date: "", comment: "" }); }}>Новое письмо</Button>
      </div>
      <div className="mt-6 rounded-lg border border-border">
        {letters.isLoading ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p>
          : letters.error ? <p className="p-8 text-center text-destructive">Не удалось загрузить письма</p>
          : data.length === 0 ? <p className="p-12 text-center text-muted-foreground">Писем пока нет</p>
          : (
          <ul>
            {data.map((l, i) => (
              <li key={l.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 p-3 ${i ? "border-t border-border" : ""}`}>
                <div className="min-w-0">
                <div className="font-medium text-foreground">{l.projects && <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">{l.projects.short_name || l.projects.name}</span>}{l.subject}</div>
                <div className="text-sm text-muted-foreground">{l.launch_date ? `Запуск ${fmt(l.launch_date)}` : "Срок не указан"}</div>
                {l.comment && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{l.comment}</p>}
                </div>
                <Button variant="outline" size="sm" onClick={() => { save.reset(); remove.reset(); setDraft({ id: l.id, project_id: l.project_id ?? "", subject: l.subject, launch_date: l.launch_date ?? "", comment: l.comment }); }}>Изменить</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Изменить письмо" : "Новое письмо"}</DialogTitle></DialogHeader>
          {draft && (
            <form id="letter-form" className="grid min-w-0 gap-4" onSubmit={(ev) => { ev.preventDefault(); if (draft.project_id && draft.subject.trim()) save.mutate(draft); }}>
              <div className="grid gap-2">
                <Label htmlFor="letter-project">Проект</Label>
                <select id="letter-project" required value={draft.project_id} onChange={(e) => setDraft({ ...draft, project_id: e.target.value })} className="h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs">
                  <option value="" disabled>Выберите проект</option>
                  {(projects.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.short_name ? `${p.short_name} — ${p.name}` : p.name}</option>)}
                </select>
              </div>
              <div className="grid gap-2"><Label htmlFor="letter-subject">Тема</Label><Input id="letter-subject" required value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></div>
              <div className="grid gap-2"><Label htmlFor="letter-date">Срок запуска</Label><Input id="letter-date" type="date" value={draft.launch_date} onChange={(e) => setDraft({ ...draft, launch_date: e.target.value })} /></div>
              <div className="grid gap-2"><Label htmlFor="letter-comment">Комментарий</Label><Textarea id="letter-comment" rows={3} value={draft.comment} onChange={(e) => setDraft({ ...draft, comment: e.target.value })} /></div>
              {save.isError && <p className="text-sm text-destructive">Не удалось сохранить</p>}
            </form>
          )}
          <DialogFooter className="gap-2">
            {draft?.id && <Button type="button" variant="destructive" className="sm:mr-auto" disabled={remove.isPending} onClick={() => { if (draft.id && confirm("Удалить письмо?")) remove.mutate(draft.id); }}>Удалить</Button>}
            {remove.isError && <p className="text-sm text-destructive">Не удалось удалить</p>}
            <Button type="submit" form="letter-form" disabled={save.isPending}>Сохранить</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
