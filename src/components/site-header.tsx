import { Link } from "@tanstack/react-router";
import { SignOutButton } from "./auth-gate";

const items = [
  { to: "/", label: "Задачи", exact: true },
  { to: "/employees", label: "Сотрудники" },
  { to: "/projects", label: "Проекты" },
  { to: "/settings", label: "Настройки" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/75 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link to="/" className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-primary text-base font-bold text-primary-foreground shadow-soft">
            @
          </span>
          <span className="truncate font-display text-base font-semibold text-foreground">Трекер рассылок</span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto text-sm">
          {items.map((i) => (
            <Link
              key={i.to}
              to={i.to}
              activeOptions={{ exact: "exact" in i }}
              className="rounded-full px-3 py-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              activeProps={{ className: "bg-card text-foreground font-semibold shadow-soft" }}
            >
              {i.label}
            </Link>
          ))}
          <span className="ml-2 shrink-0"><SignOutButton /></span>
        </nav>
      </div>
    </header>
  );
}
