import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { fmtTime, loadNames } from "@/components/status-history";

/** Deletion records outlive the letters, so they are listed apart from the table. */
export function DeletedLetters() {
  const q = useQuery({
    queryKey: ["deleted-letters"],
    queryFn: async () => {
      const { data, error } = await supabase.from("letter_change_history").select("id, subject, is_demo, changed_at, changed_by").eq("kind", "deleted").order("changed_at", { ascending: false }).limit(50);
      if (error) throw error;
      const who = await loadNames(data.map((h) => h.changed_by));
      return data.map((h) => ({ ...h, who: who(h.changed_by) }));
    },
  });
  return (
    <Collapsible className="mt-3 rounded-lg border border-border bg-card">
      <CollapsibleTrigger className="w-full px-3 py-2 text-left text-sm font-medium text-muted-foreground hover:text-foreground">Удалённые письма</CollapsibleTrigger>
      <CollapsibleContent className="border-t border-border px-3 py-2 text-sm">
        {q.isLoading ? <p className="text-muted-foreground">Загружаем…</p>
          : q.isError ? <p className="text-destructive">Не удалось загрузить список</p>
          : !q.data?.length ? <p className="text-muted-foreground">Удалённых писем нет</p>
          : <ul className="grid gap-1">{q.data.map((h) => <li key={h.id}>«{h.subject}»{h.is_demo ? " (учебная)" : ""}: удалено {fmtTime(h.changed_at)} ({h.who})</li>)}</ul>}
      </CollapsibleContent>
    </Collapsible>
  );
}
