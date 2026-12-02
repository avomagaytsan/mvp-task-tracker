import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export const Route = createFileRoute("/employees")({
  head: () => ({ meta: [{ title: "Сотрудники — Трекер рассылок" }, { name: "description", content: "Список сотрудников отдела" }] }),
  component: EmployeesPage,
});

type Employee = { id: string; name: string; role: string; vacation_from: string | null; vacation_to: string | null };
type Draft = { id?: string; name: string; role: string; vacation_from: string; vacation_to: string };
const empty: Draft = { name: "", role: "", vacation_from: "", vacation_to: "" };

const fmt = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString("ru-RU") : "");

function EmployeesPage() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["employees"],
    queryFn: async () => {
      const { data, error } = await supabase.from("employees").select("*").order("name");
      if (error) throw error;
      return data as Employee[];
    },
  });
  const save = useMutation({
    mutationFn: async (d: Draft) => {
      const row = { name: d.name.trim(), role: d.role.trim(), vacation_from: d.vacation_from || null, vacation_to: d.vacation_to || null };
      const { error } = d.id ? await supabase.from("employees").update(row).eq("id", d.id) : await supabase.from("employees").insert(row);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["employees"] }); setDraft(null); },
  });
  const badDates = !!draft && !!draft.vacation_from && !!draft.vacation_to && draft.vacation_to < draft.vacation_from;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">Сотрудники</h1>
        <Button onClick={() => setDraft(empty)}>Добавить сотрудника</Button>
      </div>
      <div className="mt-6 overflow-x-auto rounded-lg border border-border">
        {isLoading ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p>
          : error ? <p className="p-8 text-center text-destructive">Не удалось загрузить список</p>
          : data.length === 0 ? <p className="p-12 text-center text-muted-foreground">Сотрудников пока нет</p>
          : (
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-muted-foreground">
              <tr><th className="p-3 font-medium">Имя</th><th className="p-3 font-medium">Роль</th><th className="p-3 font-medium">Отпуск</th><th className="p-3" /></tr>
            </thead>
            <tbody>
              {data.map((e) => (
                <tr key={e.id} className="border-t border-border">
                  <td className="p-3 font-medium text-foreground">{e.name}</td>
                  <td className="p-3">{e.role || "—"}</td>
                  <td className="p-3">{e.vacation_from || e.vacation_to ? `с ${fmt(e.vacation_from) || "…"} по ${fmt(e.vacation_to) || "…"}` : "—"}</td>
                  <td className="p-3 text-right">
                    <Button variant="outline" size="sm" onClick={() => setDraft({ id: e.id, name: e.name, role: e.role, vacation_from: e.vacation_from ?? "", vacation_to: e.vacation_to ?? "" })}>Изменить</Button>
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
            <form id="emp-form" className="grid gap-4" onSubmit={(ev) => { ev.preventDefault(); if (draft.name.trim() && !badDates) save.mutate(draft); }}>
              <div className="grid gap-2"><Label htmlFor="emp-name">Имя</Label><Input id="emp-name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
              <div className="grid gap-2"><Label htmlFor="emp-role">Роль</Label><Input id="emp-role" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2"><Label htmlFor="emp-from">Отпуск с</Label><Input id="emp-from" type="date" value={draft.vacation_from} onChange={(e) => setDraft({ ...draft, vacation_from: e.target.value })} /></div>
                <div className="grid gap-2"><Label htmlFor="emp-to">Отпуск по</Label><Input id="emp-to" type="date" value={draft.vacation_to} onChange={(e) => setDraft({ ...draft, vacation_to: e.target.value })} /></div>
              </div>
              {badDates && <p className="text-sm text-destructive">Дата окончания отпуска раньше даты начала</p>}
              {save.isError && <p className="text-sm text-destructive">Не удалось сохранить</p>}
            </form>
          )}
          <DialogFooter><Button type="submit" form="emp-form" disabled={save.isPending}>Сохранить</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
