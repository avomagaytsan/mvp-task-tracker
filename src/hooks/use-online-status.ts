import { useSyncExternalStore } from "react";
import { getOnlineStatus, subscribeConnection } from "@/lib/connection";

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeConnection, getOnlineStatus, () => true);
}