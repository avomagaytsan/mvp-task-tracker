import { Link } from "@tanstack/react-router";
import { SignOutButton } from "./auth-gate";

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Link to="/" className="flex min-w-0 items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
            @
          </span>
          <span className="truncate font-semibold text-foreground">Трекер рассылок</span>
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link
            to="/"
            className="text-muted-foreground transition-colors hover:text-foreground"
            activeOptions={{ exact: true }}
            activeProps={{ className: "text-foreground font-medium" }}
          >
            Задачи
          </Link>
          <Link
            to="/employees"
            className="text-muted-foreground transition-colors hover:text-foreground"
            activeProps={{ className: "text-foreground font-medium" }}
          >
            Сотрудники
          </Link>
          <Link
            to="/projects"
            className="text-muted-foreground transition-colors hover:text-foreground"
            activeProps={{ className: "text-foreground font-medium" }}
          >
            Проекты
          </Link>
          <Link
            to="/settings"
            className="text-muted-foreground transition-colors hover:text-foreground"
            activeProps={{ className: "text-foreground font-medium" }}
          >
            Настройки
          </Link>
          <SignOutButton />
        </nav>
      </div>
    </header>
  );
}
