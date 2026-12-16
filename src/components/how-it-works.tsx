import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useMyRole } from "@/hooks/use-is-manager";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const STEPS: { title: string; text: string }[] = [
  { title: "Как завести письмо", text: "Руководитель нажимает «Новое письмо», выбирает проект, пишет тему и срок запуска, затем нажимает «Назначить». Письмо появляется в списке задач." },
  { title: "Как система подбирает исполнителя", text: "Она предлагает сотрудника с наименьшей загрузкой, который не в отпуске на дату запуска. При равной загрузке выбирает того, у кого меньше писем в работе, затем по алфавиту. Руководитель может выбрать другого." },
  { title: "Что такое вес статуса", text: "Число от 0 до 5: насколько письмо в этом статусе загружает исполнителя. Загрузка сотрудника равна сумме весов его писем. Веса меняет руководитель в «Настройках»." },
  { title: "Что такое учебные записи", text: "Тестовые письма, проекты и сотрудники для обучения и проверки. Они помечены словом «учебная», не попадают в рабочие списки и отчёты, их можно скрыть кнопкой «Скрыть учебные»." },
  { title: "Как поменять тему или срок", text: "Нажмите на тему или срок прямо в списке. Enter или клик вне поля сохраняет, Esc отменяет. Если исполнитель в отпуске на новую дату, система предложит другого." },
  { title: "Как удалить письмо", text: "Нажмите «Удалить» в строке письма и подтвердите. Вернуть письмо нельзя, загрузка исполнителя пересчитается, а запись об удалении останется в истории." },
];

export function HowItWorks() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const shownFor = useRef<string | null>(null);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUid(s?.user.id ?? null));
    supabase.auth.getSession().then(({ data }) => setUid(data.session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  const role = useMyRole(uid);
  const hasAccess = !!uid && (role.data === "manager" || role.data === "employee" || role.data === "tester");
  const seen = useQuery({
    queryKey: ["guide-seen", uid],
    enabled: hasAccess,
    queryFn: async () => {
      const { data, error } = await supabase.from("guide_views").select("user_id").eq("user_id", uid ?? "").maybeSingle();
      if (error) throw error;
      return !!data;
    },
  });
  // First sign-in: open once and remember it for this account.
  useEffect(() => {
    if (!uid || !hasAccess || seen.data !== false || shownFor.current === uid) return;
    shownFor.current = uid;
    setOpen(true);
    void supabase.from("guide_views").insert({ user_id: uid }).then(({ error }) => {
      if (!error) qc.setQueryData(["guide-seen", uid], true);
    });
  }, [uid, hasAccess, seen.data, qc]);

  if (!hasAccess) return null;
  return (
    <>
      <button type="button" className="shrink-0 whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setOpen(true)}>Как это работает</button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Как это работает</DialogTitle>
            <DialogDescription>Короткая инструкция по трекеру рассылок.</DialogDescription>
          </DialogHeader>
          <ol className="grid gap-3 text-sm">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-2">
                <span className="font-mono text-muted-foreground">{i + 1}.</span>
                <span><span className="font-medium text-foreground">{s.title}.</span> <span className="text-muted-foreground">{s.text}</span></span>
              </li>
            ))}
          </ol>
          <DialogFooter><Button onClick={() => setOpen(false)}>Понятно</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
