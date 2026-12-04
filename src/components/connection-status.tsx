import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { reportDisconnected } from "@/lib/connection";
import { isNetworkError } from "@/lib/mutation-errors";

export function ConnectionStatus() {
  const online = useOnlineStatus();
  const previous = useRef(online);
  const qc = useQueryClient();
  useEffect(() => {
    // A mounted preview may retain a QueryClient created before a hot update.
    qc.setDefaultOptions({ ...qc.getDefaultOptions(), mutations: { ...qc.getDefaultOptions().mutations, networkMode: "always", retry: false } });
    const unsubscribeMutations = qc.getMutationCache().subscribe((event) => {
      if (event.type === "added") event.mutation.setOptions({ ...event.mutation.options, networkMode: "always", retry: false });
      if (event.type === "updated" && event.action.type === "error" && isNetworkError(event.mutation.state.error)) reportDisconnected();
    });
    const unsubscribeQueries = qc.getQueryCache().subscribe((event) => {
      if (event.type === "updated" && event.action.type === "error" && isNetworkError(event.query.state.error)) reportDisconnected();
    });
    return () => { unsubscribeMutations(); unsubscribeQueries(); };
  }, [qc]);
  useEffect(() => {
    if (online && !previous.current) void qc.invalidateQueries({ queryKey: ["letters"] });
    previous.current = online;
  }, [online, qc]);
  if (online) return null;
  return <div role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-center text-sm text-destructive">Нет подключения к интернету. Изменения не сохраняются</div>;
}