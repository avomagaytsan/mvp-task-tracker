import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_KEY = "theme";
/** Runs in <head> before the first paint so a saved dark theme never flashes light. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem(THEME_KEY, next ? "dark" : "light"); } catch { /* private mode: the choice lasts until reload */ }
    setDark(next);
  };
  const label = dark ? "Включить светлую тему" : "Включить тёмную тему";
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={dark} onClick={toggle} className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}
