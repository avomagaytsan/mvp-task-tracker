export const STATUS_COLORS: Record<string, string> = {
  "Проект": "#a61c1c",
  "Согласование": "#f4ccca",
  "Правки в макет": "#fce5a3",
  "Корректура/перевод": "#e3d3ef",
  "Вёрстка": "#c9e2f5",
  "Правки в вёрстку": "#e6e6e6",
  "Ждём списки/ссылки": "#3d3d3d",
  "Согласование АЛМ": "#c9e2f5",
  "Согласование АП": "#2453a6",
  "Согласование МИК": "#dcefc8",
  "Вычитка": "#5a3489",
  "Запущено": "#2f7550",
  "На стопе": "#a61c1c",
};

/** Text colour that stays readable on the given status colour. */
export function statusTextColor(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#1f1f1f" : "#ffffff";
}

export type Emp = { id: string; name: string; role?: string };
/** Heads of the department are never suggested: the main load goes to specialists. */
export const isHead = (e: Emp) => /руководител/i.test(e.role ?? "");
export type Vac = { employee_id: string; date_from: string; date_to: string };
export type AssignedLetter = { id: string; subject: string; status: string; assignee_id: string | null };
export type Load = { employee: Emp; load: number; weighted: number; items: { subject: string; status: string; weight: number }[] };

export function suggestAssignee(opts: {
  employees: Emp[]; vacations: Vac[]; letters: AssignedLetter[]; weights: Record<string, number>;
  launchDate: string | null; excludeLetterId?: string | undefined;
}) {
  const { employees, vacations, letters, weights, launchDate, excludeLetterId } = opts;
  const onVacation = (id: string) => !!launchDate && vacations.some((v) => v.employee_id === id && v.date_from <= launchDate && launchDate <= v.date_to);
  const loads: Load[] = employees.map((e) => {
    const items = letters.filter((l) => l.assignee_id === e.id && l.id !== excludeLetterId)
      .map((l) => ({ subject: l.subject, status: l.status, weight: weights[l.status] ?? 0 }))
      .filter((i) => i.weight > 0);
    return { employee: e, items, load: items.reduce((s, i) => s + i.weight, 0), weighted: items.length };
  });
  const heads = loads.filter((l) => isHead(l.employee));
  const skipped = loads.filter((l) => !isHead(l.employee) && onVacation(l.employee.id));
  const candidates = loads.filter((l) => !isHead(l.employee) && !onVacation(l.employee.id))
    .sort((a, b) => a.load - b.load || a.weighted - b.weighted || a.employee.name.localeCompare(b.employee.name, "ru"));
  return { suggested: candidates[0]?.employee ?? null, candidates, skipped, heads };
}
