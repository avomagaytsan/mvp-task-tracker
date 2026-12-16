import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const MONTHS = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
export function fmtTime(iso: string) {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  const y = d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${y}, ${hh}:${mm}`;
}
function fmtDay(iso: string | null) {
  if (!iso) return "без срока";
  const [y = 0, m = 1, day = 1] = iso.split("-").map(Number);
  return `${day} ${MONTHS[m - 1]} ${y}`;
}

/** Display names for the people behind history rows; unknown authors show a dash. */
export async function loadNames(userIds: (string | null)[]) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: profs } = await supabase.from("profiles").select("id, email, employee:employees(name)").in("id", ids);
    for (const p of profs ?? []) names.set(p.id, p.employee?.name || p.email || "—");
  }
  return (id: string | null) => (id ? names.get(id) ?? "—" : "—");
}

export function StatusHistory({ letterId }: { letterId: string }) {
  const q = useQuery({
    queryKey: ["status-history", letterId],
    queryFn: async () => {
      const [st, ch] = await Promise.all([
        supabase.from("letter_status_history").select("id, from_status, to_status, changed_at, changed_by, is_initial").eq("letter_id", letterId),
        supabase.from("letter_change_history").select("id, kind, old_value, new_value, changed_at, changed_by").eq("letter_id", letterId),
      ]);
      if (st.error) throw st.error;
      if (ch.error) throw ch.error;
      const who = await loadNames([...st.data, ...ch.data].map((h) => h.changed_by));
      const rows = [
        ...st.data.map((h) => ({
          id: h.id, at: h.changed_at,
          what: h.is_initial ? `${h.to_status}, начальное состояние` : h.from_status ? `статус: ${h.from_status} → ${h.to_status}` : `создано: ${h.to_status}`,
          who: h.is_initial ? null : who(h.changed_by),
        })),
        ...ch.data.map((h) => ({
          id: h.id, at: h.changed_at,
          what: h.kind === "subject" ? `тема: «${h.old_value ?? ""}» → «${h.new_value ?? ""}»` : `срок: ${fmtDay(h.old_value)} → ${fmtDay(h.new_value)}`,
          who: who(h.changed_by) as string | null,
        })),
      ];
      return rows.sort((a, b) => b.at.localeCompare(a.at));
    },
  });
  return (
    <Collapsible className="rounded-md border border-border">
      <CollapsibleTrigger className="w-full px-3 py-2 text-left text-sm font-medium">История письма</CollapsibleTrigger>
      <CollapsibleContent className="border-t border-border px-3 py-2 text-sm">
        {q.isLoading ? <p className="text-muted-foreground">Загружаем…</p>
          : q.isError ? <p className="text-destructive">Не удалось загрузить историю</p>
          : !q.data?.length ? <p className="text-muted-foreground">Изменений пока нет</p>
          : <ul className="grid gap-1">{q.data.map((h) => <li key={h.id}>{fmtTime(h.at)}: {h.what}{h.who ? ` (${h.who})` : ""}</li>)}</ul>}
      </CollapsibleContent>
    </Collapsible>
  );
}
