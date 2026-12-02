import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/projects")({
  head: () => ({ meta: [{ title: "Проекты — Трекер рассылок" }, { name: "description", content: "Список проектов отдела" }] }),
  component: ProjectsPage,
});

type Project = { id: string; name: string };
type Draft = { id?: string; name: string };

function ProjectsPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase.from("projects").select("id, name").order("name");
      if (error) throw error;
      return data as Project[];
    },
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const row = { name: d.name.trim() };
      const { error } = d.id ? await supabase.from("projects").update(row).eq("id", d.id) : await supabase.from("projects").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); setDraft(null); },
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">Проекты</h1>
        <Button onClick={() => setDraft({ name: "" })}>Добавить проект</Button>
      </div>
      <div className="mt-6 rounded-lg border border-border">
        {isLoading ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p>
          : error ? <p className="p-8 text-center text-destructive">Не удалось загрузить список</p>
          : data.length === 0 ? <p className="p-12 text-center text-muted-foreground">Проектов пока нет</p>
          : (
          <ul>
            {data.map((p, i) => (
              <li key={p.id} className={`flex items-center justify-between gap-4 p-3 ${i ? "border-t border-border" : ""}`}>
                <span className="min-w-0 truncate font-medium text-foreground">{p.name}</span>
                <Button variant="outline" size="sm" className="shrink-0" onClick={() => setDraft({ id: p.id, name: p.name })}>Изменить</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{draft?.id ? "Изменить проект" : "Новый проект"}</DialogTitle></DialogHeader>
          {draft && (
            <form id="proj-form" className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); if (draft.name.trim()) save.mutate(draft); }}>
              <div className="grid gap-2"><Label htmlFor="proj-name">Название</Label><Input id="proj-name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
              {save.isError && <p className="text-sm text-destructive">Не удалось сохранить</p>}
            </form>
          )}
          <DialogFooter><Button type="submit" form="proj-form" disabled={save.isPending}>Сохранить</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
