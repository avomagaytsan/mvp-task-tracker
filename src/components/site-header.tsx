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
    <header className="border-b border-border bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <span className="stamp-edge flex h-9 w-8 shrink-0 bg-stamp">
            <span className="flex flex-1 items-center justify-center border border-stamp-foreground/60 font-display text-sm font-semibold text-stamp-foreground">@</span>
          </span>
          <span className="truncate font-display text-base font-semibold tracking-tight text-foreground">Трекер рассылок</span>
        </Link>
        <nav className="flex h-full items-stretch gap-5 overflow-x-auto text-sm">
          {items.map((i) => (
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
          <span className="flex shrink-0 items-center pl-2"><SignOutButton /></span>
        </nav>
      </div>
    </header>
  );
}
