import { useOnlineStatus } from "@/hooks/use-online-status";
import { assertOnline, mutationErrorMessage, RightsError } from "@/lib/mutation-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIsManager } from "@/hooks/use-is-manager";
import { STATUS_COLORS } from "@/lib/assign";
import { Hint, HINTS } from "@/components/hint";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Настройки · Трекер рассылок" }, { name: "description", content: "Веса статусов писем" }, { property: "og:title", content: "Настройки · Трекер рассылок" }, { property: "og:description", content: "Веса статусов писем" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const qc = useQueryClient();
  const online = useOnlineStatus();
  const isManager = useIsManager();
  const { data = [], isLoading } = useQuery({
    queryKey: ["status-weights"],
    queryFn: async () => {
      const { data, error } = await supabase.from("status_weights").select("status, weight").order("position");
      if (error) throw error;
      return data;
    },
  });
  const [vals, setVals] = useState<Record<string, number>>({});
  useEffect(() => { setVals(Object.fromEntries(data.map((r) => [r.status, r.weight]))); }, [data]);
  const save = useMutation({
    mutationFn: async () => {
      await assertOnline();
      for (const r of data) {
        if (vals[r.status] !== r.weight) {
          const { data: saved, error } = await supabase.from("status_weights").update({ weight: vals[r.status] ?? r.weight }).eq("status", r.status).select("status");
          if (error) throw error;
          if (!saved?.length) throw new RightsError();
        }
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["status-weights"] }),
  });

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold text-foreground">Настройки</h1>
      <p className="mt-1 text-sm text-muted-foreground">Вес статуса (0–5) показывает, насколько письмо в этом статусе загружает исполнителя.{!isManager && " Менять веса может только руководитель."}</p>
      <div className="mt-6 rounded-lg border border-border bg-card">
        {isLoading ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p> : (
          <ul>
            <li className="flex items-center justify-between gap-4 bg-muted/50 px-3 py-2 text-sm font-medium text-muted-foreground"><span>Статус</span><span className="flex items-center gap-1">Вес статуса<Hint label="Вес статуса">{HINTS.weight}</Hint></span></li>
            {data.map((r, i) => (
              <li key={r.status} className={`flex items-center justify-between gap-4 p-3 border-t border-border`}>
                <span className="flex min-w-0 items-center gap-2"><span className="h-3 w-3 shrink-0 rounded-full" style={{ background: STATUS_COLORS[r.status] }} /><span className="truncate">{r.status}</span></span>
                {isManager
                  ? <Input aria-label={`Вес: ${r.status}`} type="number" min={0} max={5} className="w-20 shrink-0" value={vals[r.status] ?? r.weight} onChange={(e) => setVals({ ...vals, [r.status]: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })} />
                  : <span className="font-medium">{r.weight}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {isManager && (
        <div className="mt-4 flex items-center gap-3">
          <Button onClick={() => save.mutate()} disabled={!online || save.isPending}>Сохранить веса</Button>
          {save.isSuccess && <span className="text-sm text-muted-foreground">Сохранено</span>}
          {save.isError && <span className="text-sm text-destructive">{mutationErrorMessage(save.error)}</span>}
        </div>
      )}
    </main>
  );
}
