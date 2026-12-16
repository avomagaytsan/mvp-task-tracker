import { Hint, HINTS } from "@/components/hint";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { assertOnline, mutationErrorMessage, RightsError } from "@/lib/mutation-errors";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIsManager, type AppRole } from "@/hooks/use-is-manager";
import { TelegramConnection } from "@/components/telegram-connection";

export const Route = createFileRoute("/access")({
  head: () => ({ meta: [{ title: "Доступ · Трекер рассылок" }, { name: "description", content: "Роли пользователей" }, { property: "og:title", content: "Доступ · Трекер рассылок" }, { property: "og:description", content: "Роли пользователей" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AccessPage,
});

const ROLE_LABELS: Record<AppRole, string> = { manager: "Руководитель", employee: "Сотрудник", tester: "Тестировщик", none: "Без доступа" };
const selectCls = "h-9 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm";

function AccessPage() {
  const isManager = useIsManager();
  const qc = useQueryClient();
  const online = useOnlineStatus();
  const { data, isLoading } = useQuery({
    queryKey: ["access"],
    enabled: isManager,
    queryFn: async () => {
      const [p, r, e, u] = await Promise.all([
        supabase.from("profiles").select("id, email, employee_id, telegram_chat_id").order("email"),
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("employees").select("id, name").order("name"),
        supabase.auth.getUser(),
      ]);
      if (p.error) throw p.error;
      if (r.error) throw r.error;
      if (e.error) throw e.error;
      const roles = new Map(r.data.map((x) => [x.user_id, x.role as AppRole]));
      return { users: p.data.map((x) => ({ ...x, role: roles.get(x.id) ?? "none" })), employees: e.data, me: u.data.user?.id };
    },
  });
  const fail = (err: Error) => toast.error(err.message.includes("последнего") ? "Нельзя лишить роли последнего руководителя" : err.message.includes("собственную") ? "Нельзя менять собственную роль" : mutationErrorMessage(err));
  const setRole = useMutation({
    mutationFn: async ({ id, role }: { id: string; role: AppRole }) => {
      await assertOnline();
      const { data: saved, error } = await supabase.from("user_roles").update({ role }).eq("user_id", id).select("user_id");
      if (error) throw error;
      if (!saved?.length) throw new RightsError();
    },
    onSuccess: () => toast.success("Роль изменена"),
    onError: fail,
    onSettled: () => qc.invalidateQueries({ queryKey: ["access"] }),
  });
  const setEmployee = useMutation({
    mutationFn: async ({ id, employee_id }: { id: string; employee_id: string | null }) => {
      await assertOnline();
      const { data: saved, error } = await supabase.from("profiles").update({ employee_id }).eq("id", id).select("id");
      if (error) throw error;
      if (!saved?.length) throw new RightsError();
    },
    onSuccess: () => toast.success("Сотрудник привязан"),
    onError: fail,
    onSettled: () => qc.invalidateQueries({ queryKey: ["access"] }),
  });

  if (!isManager) return <main className="mx-auto max-w-2xl px-4 py-10"><p className="text-muted-foreground">Эта страница доступна только руководителю.</p></main>;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-2xl font-semibold text-foreground">Доступ</h1>
      <p className="mt-1 text-sm text-muted-foreground">Все зарегистрированные пользователи. Новые получают роль «Без доступа», пока вы её не смените.</p>
      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        {isLoading || !data ? <p className="p-8 text-center text-muted-foreground">Загрузка…</p> : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-muted-foreground"><th className="p-3 font-medium">Почта</th><th className="p-3 font-medium"><span className="flex items-center gap-1">Роль<Hint label="Роль">{HINTS.role}</Hint></span></th><th className="p-3 font-medium">Сотрудник</th><th className="p-3 font-medium">Telegram</th></tr></thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id} className="border-b border-border last:border-0">
                  <td className="p-3 align-middle">{u.email}{u.id === data.me && <span className="ml-2 text-muted-foreground">(вы)</span>}</td>
                  <td className="w-48 p-3">
                    <select aria-label={`Роль: ${u.email}`} className={selectCls} value={u.role} disabled={!online || setRole.isPending || u.id === data.me}
                      title={u.id === data.me ? "Свою роль менять нельзя" : undefined}
                      onChange={(e) => setRole.mutate({ id: u.id, role: e.target.value as AppRole })}>
                      {(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </select>
                  </td>
                  <td className="w-56 p-3">
                    <select disabled={!online || setEmployee.isPending} aria-label={`Сотрудник: ${u.email}`} className={selectCls} value={u.employee_id ?? ""}
                      onChange={(e) => setEmployee.mutate({ id: u.id, employee_id: e.target.value || null })}>
                      <option value="">Не выбран</option>
                      {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    {u.role !== "manager" ? "—" : u.id === data.me ? <TelegramConnection /> : <span className="text-muted-foreground">{u.telegram_chat_id !== null ? "Подключён" : "Не подключён"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
