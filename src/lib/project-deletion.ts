function lettersLabel(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  if (last === 1 && lastTwo !== 11) return "письмо";
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return "письма";
  return "писем";
}

export function projectDeleteConsequence(letterCount: number): string {
  if (letterCount === 0) return "Проект будет удалён без возможности восстановления.";
  return `Вместе с проектом будет удалено ${letterCount} ${lettersLabel(letterCount)}. Восстановить их будет нельзя.`;
}

export function projectDeleteError(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error
    ? (error as { code?: string }).code
    : undefined;
  if (code === "42501") return "Недостаточно прав для этого действия";
  return "Не удалось удалить проект";
}
