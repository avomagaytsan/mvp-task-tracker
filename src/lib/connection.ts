// Browser-wide reachability state. No browser access or timers at module evaluation.
let reachable = true;
let revision = 0;
const listeners = new Set<() => void>();

export function getOnlineStatus(): boolean {
  return typeof navigator === "undefined" || (navigator.onLine && reachable);
}

function update(reached: boolean) {
  reachable = reached;
  for (const listener of listeners) listener();
}

export function reportDisconnected(): void {
  revision += 1;
  update(false);
}

export async function checkConnection(): Promise<boolean> {
  if (typeof window === "undefined") return true;
  if (!navigator.onLine) { reportDisconnected(); return false; }
  const startedAtRevision = ++revision;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    // A fresh read, never a write. Browser cache must not hide a disconnected network.
    await fetch(new URL("/robots.txt", window.location.origin), { method: "HEAD", cache: "no-store", signal: controller.signal });
    if (startedAtRevision !== revision) return getOnlineStatus();
    const online = navigator.onLine;
    update(online);
    return online;
  } catch {
    if (startedAtRevision === revision) update(false);
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  const offline = reportDisconnected;
  const online = () => { void checkConnection(); };
  // Only the first subscriber starts the shared monitor.
  if (listeners.size === 1) {
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    window.addEventListener("focus", online);
    let checking = false;
    const poll = async () => {
      if (checking) return;
      checking = true;
      try { await checkConnection(); } finally { checking = false; }
    };
    void poll();
    const interval = window.setInterval(() => { void poll(); }, 3000);
    stopMonitor = () => {
      window.clearInterval(interval);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
      window.removeEventListener("focus", online);
    };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) { stopMonitor?.(); stopMonitor = undefined; }
  };
}

let stopMonitor: (() => void) | undefined;