import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useIsManager } from "@/hooks/use-is-manager";

export const Route = createFileRoute("/metrics")({
  head: () => ({ meta: [{ title: "Метрики · Трекер рассылок" }, { name: "description", content: "Метрики работы отдела" }, { property: "og:title", content: "Метрики · Трекер рассылок" }, { property: "og:description", content: "Метрики работы отдела" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: MetricsPage,
});

type Row = any;
const VIEWS = ["metrics_acceptance", "metrics_assign_time", "metrics_employee_load", "metrics_load_spread", "metrics_prep_duration", "metrics_status_time", "metrics_flow"] as const;
const NO_DATA = "Недостаточно данных";
const fmt = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

function Card({ title, value, what, how, src, children }: { title: string; value: ReactNode; what: string; how: string; src: string; children?: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-5">
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="font-display text-2xl font-semibold text-foreground">{value}</div>
      {children}
      <dl className="mt-auto grid gap-1 border-t border-border pt-3 text-xs text-muted-foreground">
        <div><dt className="inline font-semibold text-foreground">Что измеряет: </dt><dd className="inline">{what}</dd></div>
        <div><dt className="inline font-semibold text-foreground">Как считается: </dt><dd className="inline">{how}</dd></div>
        <div><dt className="inline font-semibold text-foreground">Источник данных: </dt><dd className="inline">{src}</dd></div>
      </dl>
    </section>
  );
}

function MetricsPage() {
  const isManager = useIsManager();
  const [demo, setDemo] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ["metrics", demo],
    enabled: isManager,
    queryFn: async () => {
      const res = await Promise.all(VIEWS.map((v) => (supabase.from as any)(v).select("*").eq("include_demo", demo)));
      const out: any = {};
      res.forEach((r: { data: Row[] | null; error: Error | null }, i) => { if (r.error) throw r.error; out[VIEWS[i]!] = r.data ?? []; });
      return out as Record<(typeof VIEWS)[number], Row[]>;
    },
  });
  if (!isManager) return <main className="mx-auto max-w-6xl px-4 py-10 text-muted-foreground">Страница доступна только руководителю.</main>;

  const acc = data?.metrics_acceptance[0], at = data?.metrics_assign_time[0], sp = data?.metrics_load_spread[0], pd = data?.metrics_prep_duration[0], fl = data?.metrics_flow[0];
  const loads = [...(data?.metrics_employee_load ?? [])].sort((a, b) => a.position - b.position);
  const maxLoad = Math.max(1, ...loads.map((l) => l.load));
  const st = [...(data?.metrics_status_time ?? [])].sort((a, b) => (a.position ?? 99) - (b.position ?? 99));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-semibold">Метрики</h1>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} className="size-4 accent-[var(--stamp)]" />
          Включить учебные
        </label>
      </div>
      {isLoading ? <p className="text-muted-foreground">Загрузка…</p> : error ? <p className="text-destructive">Не удалось загрузить метрики</p> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Доля принятых предложений"
            value={acc && acc.total > 0 ? <>{Math.round((acc.accepted / acc.total) * 100)}% <span className="text-base font-normal text-muted-foreground">({acc.accepted} из {acc.total})</span></> : NO_DATA}
            what="Как часто руководитель оставляет исполнителя, которого предложила система."
            how="Письма, где первый исполнитель совпал с предложенным, делённые на письма с предложением."
            src="Письма: предложенный и первоначальный исполнитель (представление metrics_acceptance)." />
          <Card title="Время на назначение (7 дней)"
            value={at && at.events > 0 ? <>медиана {fmt(at.median_minutes)} мин <span className="text-base font-normal text-muted-foreground">· всего {fmt(at.total_minutes)} мин</span></> : NO_DATA}
            what="Сколько времени уходит от открытия формы нового письма до его сохранения."
            how="Медиана и сумма секунд по событиям «письмо создано» за последние 7 дней, в минутах."
            src="Журнал событий, letter_created (представление metrics_assign_time)." />
          <Card title="Загрузка по сотрудникам"
            value={sp && sp.employees > 0 ? <>разброс {sp.spread} <span className="text-base font-normal text-muted-foreground">(макс. {sp.max_load}, мин. {sp.min_load})</span></> : NO_DATA}
            what="Насколько равномерно письма распределены между специалистами."
            how="Сумма весов статусов всех писем сотрудника, без руководителей; разброс = максимум − минимум."
            src="Письма, сотрудники, веса статусов (metrics_employee_load, metrics_load_spread).">
            {loads.length > 0 && <div className="grid gap-1.5">{loads.map((l) => (
              <div key={l.employee_id} className="grid grid-cols-[7rem_minmax(0,1fr)_2rem] items-center gap-2 text-sm">
                <span className="truncate">{l.name}</span>
                <span className="h-4 rounded-sm bg-primary" style={{ width: `${(l.load / maxLoad) * 100}%`, minWidth: l.load ? 4 : 0 }} />
                <span className="text-right tabular-nums">{l.load}</span>
              </div>))}</div>}
          </Card>
          <Card title="Длительность подготовки"
            value={pd && pd.letters > 0 ? <>{fmt(pd.avg_days)} дн. <span className="text-base font-normal text-muted-foreground">в среднем, по {pd.letters} письмам</span></> : NO_DATA}
            what="Сколько дней письмо идёт от первой смены статуса до запуска."
            how="Среднее время от первой реальной записи истории до перехода в «Запущено»; стартовые записи не учитываются."
            src="История статусов (metrics_prep_duration, metrics_status_time).">
            <div>
              <div className="mb-1 text-xs font-semibold text-muted-foreground">Среднее время в каждом статусе</div>
              {st.length === 0 ? <p className="text-sm text-muted-foreground">{NO_DATA}</p> : (
                <table className="w-full text-sm"><tbody>{st.map((s) => (
                  <tr key={s.status} className="border-t border-border"><td className="py-1">{s.status}</td><td className="py-1 text-right tabular-nums">{fmt(s.avg_days)} дн.</td></tr>))}</tbody></table>)}
            </div>
          </Card>
          <Card title="Поток писем"
            value={fl && fl.total > 0 ? <>{fl.new_7d} новых за 7 дней <span className="text-base font-normal text-muted-foreground">· {fl.in_work} в работе</span></> : NO_DATA}
            what="Сколько писем приходит и сколько сейчас в работе."
            how="Новые: созданы за последние 7 дней. В работе: статус с весом больше нуля."
            src="Письма и веса статусов (представление metrics_flow)." />
        </div>
      )}
    </main>
  );
}
