export function projectDeleteBlockReason(letterCount: number): string | null {
  return letterCount > 0 ? "Сначала удалите или перенесите письма этого проекта" : null;
}

export function projectDeleteError(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error
    ? (error as { code?: string }).code
    : undefined;
  if (code === "23503") return projectDeleteBlockReason(1)!;
  if (code === "42501") return "Недостаточно прав для этого действия";
  return "Не удалось удалить проект";
}
