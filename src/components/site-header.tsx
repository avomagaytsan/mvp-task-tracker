import { Link } from "@tanstack/react-router";
import { SignOutButton } from "./auth-gate";
import { HowItWorks } from "./how-it-works";
import { ThemeToggle } from "./theme-toggle";
import { useIsManager } from "@/hooks/use-is-manager";

const items = [
  { to: "/", label: "Задачи", exact: true },
  { to: "/projects", label: "Проекты" },
  { to: "/employees", label: "Сотрудники" },
  { to: "/settings", label: "Настройки" },
  { to: "/metrics", label: "Метрики", managerOnly: true },
  { to: "/reports", label: "Журнал отчётов", managerOnly: true },
  { to: "/access", label: "Доступ", managerOnly: true },
] as const;

export function SiteHeader() {
  const isManager = useIsManager();
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <span className="stamp-edge flex h-9 w-8 shrink-0 bg-stamp">
            <span className="flex flex-1 items-center justify-center border border-stamp-foreground/60 font-display text-sm font-semibold text-stamp-foreground">@</span>
          </span>
          <span className="truncate font-display text-base font-semibold tracking-tight text-foreground">Трекер рассылок</span>
        </Link>
        <nav className="flex h-full items-stretch gap-5 overflow-x-auto text-sm">
          {items.filter((i) => !("managerOnly" in i) || isManager).map((i) => (
            <Link
              key={i.to}
              to={i.to}
              activeOptions={{ exact: "exact" in i }}
              className="flex items-center border-b-2 border-transparent text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              activeProps={{ className: "!border-stamp text-foreground font-semibold" }}
            >
              {i.label}
            </Link>
          ))}
          <span className="flex shrink-0 items-center gap-5 pl-2"><HowItWorks /><ThemeToggle /><SignOutButton /></span>
        </nav>
      </div>
    </header>
  );
}
