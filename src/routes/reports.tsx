import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useIsManager } from '@/hooks/use-is-manager';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { supabase } from '@/integrations/supabase/client';
import { assertOnline, isNetworkError, isRightsError, mutationErrorMessage } from '@/lib/mutation-errors';
import { requestTelegramReport } from '@/lib/telegram/telegram.functions';

export const Route = createFileRoute('/reports')({
  head: () => ({ meta: [
    { title: 'Журнал отчётов · Трекер рассылок' },
    { name: 'description', content: 'История отправки отчётов по рассылкам в Telegram' },
    { property: 'og:title', content: 'Журнал отчётов · Трекер рассылок' },
    { property: 'og:description', content: 'История отправки отчётов по рассылкам в Telegram' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: ReportsPage,
});
const labels = { pending: 'Отправляется', sent: 'Отправлен', failed: 'Ошибка' };
const date = (value: string | null) => value ? new Intl.DateTimeFormat('ru', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Moscow' }).format(new Date(value)) : '—';
function ReportsPage() {
  const manager = useIsManager();
  const online = useOnlineStatus();
  const [page, setPage] = useState(0);
  const qc = useQueryClient();
  const send = useServerFn(requestTelegramReport);
  const reports = useQuery({ queryKey: ['digests', page], enabled: manager, queryFn: async () => {
    const { data, error, count } = await supabase.from('digests').select('*, profiles(email)', { count: 'exact' }).order('requested_at', { ascending: false }).order('id').range(page * 25, page * 25 + 24);
    if (error) throw error;
    return { rows: data, count: count ?? 0 };
  }, refetchInterval: query => query.state.data?.rows.some(r => r.status === 'pending') ? 5000 : false });
  const mutation = useMutation({ mutationFn: async (retryId?: string) => { await assertOnline(); return send({ data: retryId ? { retryId } : {} }); },
    onSuccess: result => { if (result.status === 'sent') toast.success('Отчёт отправлен'); else if (result.status === 'failed') toast.error(result.error ?? 'Не удалось отправить отчёт'); else toast.info('Отчёт уже отправляется'); },
    onError: error => toast.error(isNetworkError(error) || isRightsError(error) ? mutationErrorMessage(error) : error.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ['digests'] }),
  });
  if (!manager) return <main className="mx-auto max-w-2xl px-4 py-10"><p className="text-muted-foreground">Эта страница доступна только руководителю.</p></main>;
  return <main className="mx-auto max-w-6xl px-4 py-10">
    <div className="flex flex-wrap items-center justify-between gap-4"><h1 className="font-display text-2xl font-semibold">Журнал отчётов</h1><Button className="shadow-none" disabled={!online || mutation.isPending} onClick={() => mutation.mutate(undefined)}><Send />Отправить отчёт сейчас</Button></div>
    {reports.isError ? <div role="alert" className="mt-6 text-destructive">Не удалось загрузить журнал. <Button variant="outline" className="shadow-none" onClick={() => reports.refetch()}><RotateCcw />Повторить</Button></div> : reports.isPending ? <p className="mt-6 text-muted-foreground">Загрузка…</p> : !reports.data?.rows.length ? <p className="mt-6 text-muted-foreground">Отчётов пока нет.</p> : <div className="mt-6 overflow-x-auto border-y border-border">
      <table className="w-full min-w-[960px] text-sm"><thead><tr className="border-b border-border text-left text-muted-foreground">{['Дата', 'Тип', 'Получатель', 'Статус', 'Попытки', 'Сообщения', 'Ошибка', 'Время (МСК)', ''].map((h, i) => <th key={i} className="p-3 font-medium">{h}</th>)}</tr></thead>
      <tbody>{reports.data.rows.map(r => <ReportRow key={r.id} report={r} disabled={!online || mutation.isPending} onRetry={() => mutation.mutate(r.id)} />)}</tbody></table>
    </div>}
    <div className="mt-4 flex items-center justify-end gap-2"><Button size="icon" variant="outline" className="shadow-none" aria-label="Предыдущая страница" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft /></Button><span className="text-sm text-muted-foreground">{page + 1} / {Math.max(1, Math.ceil((reports.data?.count ?? 0) / 25))}</span><Button size="icon" variant="outline" className="shadow-none" aria-label="Следующая страница" disabled={(page + 1) * 25 >= (reports.data?.count ?? 0)} onClick={() => setPage(p => p + 1)}><ChevronRight /></Button></div>
  </main>;
}
type Report = import('@/integrations/supabase/types').Tables<'digests'> & { profiles: { email: string } | null };
function ReportRow({ report: r, disabled, onRetry }: { report: Report; disabled: boolean; onRetry: () => void }) {
  return <tr className="border-b border-border last:border-0 align-top">
    <td className="p-3 whitespace-nowrap">{r.report_date.split('-').reverse().join('.')}</td><td className="p-3">{r.kind === 'daily' ? 'Ежедневный' : 'По запросу'}</td><td className="p-3 break-all">{r.profiles?.email ?? '—'}</td><td className={`p-3 ${r.status === 'failed' ? 'text-destructive' : 'text-foreground'}`}>{labels[r.status as keyof typeof labels] ?? r.status}</td><td className="p-3">{r.attempts}</td><td className="p-3">{r.telegram_message_ids.join(', ') || '—'}</td><td className="max-w-64 p-3 break-words">{r.error ?? '—'}</td><td className="p-3 whitespace-nowrap">{date(r.requested_at)}<br />{r.sent_at ? date(r.sent_at) : '—'}</td>
    <td className="min-w-44 p-3"><div className="flex flex-col items-start gap-2">{r.status === 'failed' && <Button size="sm" variant="outline" className="shadow-none" disabled={disabled} onClick={onRetry}><RotateCcw />Повторить</Button>}<details className="max-w-96"><summary className="cursor-pointer text-muted-foreground">Текст отчёта</summary><pre className="mt-3 whitespace-pre-wrap break-words font-sans text-sm">{r.report_text || 'Текст ещё не сформирован'}</pre></details></div></td>
  </tr>;
}