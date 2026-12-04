import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMyRole } from "@/hooks/use-is-manager";

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <p className="p-10 text-center text-muted-foreground">Загрузка…</p>;
  if (session) return <RoleGate userId={session.user.id}>{children}</RoleGate>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setBusy(false);
      if (error) setMsg("Неверная почта или пароль");
      return;
    }
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    // Supabase does not create a duplicate account; it returns a user with no identities instead.
    const exists = error?.code === "user_already_exists" || (!!data?.user && (data.user.identities?.length ?? 0) === 0);
    if (exists) setMsg("Пользователь с такой почтой уже зарегистрирован. Войдите или восстановите пароль.");
    else if (error) setMsg("Не удалось зарегистрироваться");
    else setMsg("Проверьте почту, чтобы подтвердить регистрацию");
  };

  return (
    <main className="mx-auto max-w-sm px-4 py-16">
      <h1 className="text-2xl font-semibold text-foreground">{mode === "in" ? "Вход" : "Регистрация"}</h1>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <div className="grid gap-2"><Label htmlFor="auth-email">Почта</Label><Input id="auth-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="grid gap-2"><Label htmlFor="auth-pass">Пароль</Label><Input id="auth-pass" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
        <Button type="submit" disabled={busy}>{mode === "in" ? "Войти" : "Зарегистрироваться"}</Button>
        <button type="button" className="text-sm text-primary" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>
          {mode === "in" ? "Нет аккаунта? Зарегистрироваться" : "Уже есть аккаунт? Войти"}
        </button>
      </form>
    </main>
  );
}

export function SignOutButton() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setOn(!!s));
    supabase.auth.getSession().then(({ data }) => setOn(!!data.session));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!on) return null;
  return <button className="text-muted-foreground hover:text-foreground" onClick={() => supabase.auth.signOut()}>Выйти</button>;
}

function RoleGate({ userId, children }: { userId: string; children: ReactNode }) {
  const role = useMyRole(userId);
  if (role.isLoading) return <p className="p-10 text-center text-muted-foreground">Загрузка…</p>;
  if (role.data === "manager" || role.data === "employee" || role.data === "tester") return <>{children}</>;
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="font-display text-xl font-semibold text-foreground">Доступ закрыт</h1>
      <p className="mt-3 text-muted-foreground">Ожидайте, пока руководитель откроет доступ</p>
      <Button variant="outline" className="mt-6" onClick={() => role.refetch()}>Проверить ещё раз</Button>
    </main>
  );
}
