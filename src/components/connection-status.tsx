import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useOnlineStatus } from "@/hooks/use-online-status";

export function ConnectionStatus() {
  const online = useOnlineStatus();
  const previous = useRef(online);
  const qc = useQueryClient();
  useEffect(() => {
    if (online && !previous.current) void qc.invalidateQueries({ queryKey: ["letters"] });
    previous.current = online;
  }, [online, qc]);
  if (online) return null;
  return <div role="alert" className="border-b border-destructive/30 bg-destructive/10 px-4 py-3 text-center text-sm text-destructive">Нет подключения к интернету. Изменения не сохраняются</div>;
}