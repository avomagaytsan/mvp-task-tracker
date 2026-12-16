import type { Vac } from "@/lib/assign";

/** Rules for editing a letter's subject and launch date right in the list. */
export function subjectError(value: string): string | null {
  return value.trim() ? null : "Тема не может быть пустой";
}

/** Dates are ISO strings (YYYY-MM-DD); an unchanged date is always accepted. */
export function launchDateError(next: string, original: string, today: string): string | null {
  if (!next) return "Укажите срок запуска";
  if (next !== original && next < today) return "Срок не может быть в прошлом";
  return null;
}

export function isOnVacation(vacations: Vac[], employeeId: string, date: string): boolean {
  return vacations.some((v) => v.employee_id === employeeId && v.date_from <= date && date <= v.date_to);
}
