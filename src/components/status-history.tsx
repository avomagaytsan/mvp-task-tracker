import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const MONTHS = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
function fmtTime(iso: string) {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  const y = d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${y}, ${hh}:${mm}`;
}

export function StatusHistory({ letterId }: { letterId: string }) {
  const q = useQuery({
    queryKey: ["status-history", letterId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("letter_status_history")
        .select("id, from_status, to_status, changed_at, profile:profiles(email, employee:employees(name))")
        .eq("letter_id", letterId)
        .order("changed_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  return (
    <Collapsible className="rounded-md border border-border">
      <CollapsibleTrigger className="w-full px-3 py-2 text-left text-sm font-medium">История статусов</CollapsibleTrigger>
      <CollapsibleContent className="border-t border-border px-3 py-2 text-sm">
        {q.isLoading ? <p className="text-muted-foreground">Загружаем…</p>
          : q.isError ? <p className="text-destructive">Не удалось загрузить историю</p>
          : !q.data?.length ? <p className="text-muted-foreground">Изменений пока нет</p>
          : <ul className="grid gap-1">{q.data.map((h) => {
              const who = h.profile?.employee?.name || h.profile?.email;
              return <li key={h.id}>{fmtTime(h.changed_at)} — {h.from_status ? `${h.from_status} → ${h.to_status}` : `создано: ${h.to_status}`}{who ? ` (${who})` : ""}</li>;
            })}</ul>}
      </CollapsibleContent>
    </Collapsible>
  );
}
