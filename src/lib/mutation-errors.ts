import { checkConnection, getOnlineStatus } from "@/lib/connection";

export const NO_RIGHTS = "Недостаточно прав для этого действия";
export class RightsError extends Error {}

export function isRightsError(error: unknown): boolean {
  return error instanceof RightsError || (typeof error === "object" && error !== null && "code" in error && error.code === "42501");
}

export function isNetworkError(error: unknown): boolean {
  if (isRightsError(error)) return false;
  if (!getOnlineStatus()) return true;
  const message = typeof error === "object" && error !== null && "message" in error ? String(error.message) : String(error);
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed/i.test(message);
}

export async function assertOnline(): Promise<void> {
  if (!getOnlineStatus() || !await checkConnection()) throw new TypeError("Failed to fetch");
}

export function mutationErrorMessage(error: unknown, context: "form" | "inline" | "delete" = "form"): string {
  if (isRightsError(error)) return NO_RIGHTS;
  if (isNetworkError(error)) return context === "inline"
    ? "Нет подключения к интернету. Изменение не сохранено"
    : "Нет подключения к интернету, попробуйте ещё раз";
  return context === "delete" ? "Не удалось удалить" : "Не удалось сохранить, попробуйте ещё раз";
}