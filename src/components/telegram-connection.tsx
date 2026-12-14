import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { connectTelegram, getTelegramState } from '@/lib/telegram/telegram.functions';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { assertOnline, isNetworkError, isRightsError, mutationErrorMessage } from '@/lib/mutation-errors';

export function TelegramConnection() {
  const getState = useServerFn(getTelegramState);
  const connect = useServerFn(connectTelegram);
  const qc = useQueryClient();
  const online = useOnlineStatus();
  const [url, setUrl] = useState<string | null>(null);
  const state = useQuery({ queryKey: ['telegram-state'], queryFn: () => getState(), refetchInterval: url ? 5000 : false });
  const link = useMutation({ mutationFn: async () => { await assertOnline(); return connect(); }, onSuccess: data => setUrl(data.url), onError: error => toast.error(isNetworkError(error) || isRightsError(error) ? mutationErrorMessage(error) : error.message) });
  return <div className="flex min-w-48 flex-col items-start gap-2">
    <span role="status" className="text-sm text-muted-foreground">{state.isError ? 'Не удалось проверить настройку бота' : !state.data ? 'Проверяем настройку бота…' : state.data.configured ? 'Бот настроен' : 'Токен не найден'}</span>
    <span className="text-sm text-muted-foreground">{state.isError ? 'Не удалось проверить подключение' : !state.data ? 'Проверяем…' : state.data.connected ? 'Подключён' : 'Не подключён'}</span>
    {url && <Button asChild size="sm" variant="outline" className="shadow-none"><a href={url} target="_blank" rel="noopener noreferrer"><Send />Открыть Telegram</a></Button>}
    <Button size="sm" variant="outline" className="shadow-none" disabled={!online || link.isPending || !state.data?.configured} onClick={() => link.mutate()}><Send />{url ? 'Получить новый код' : state.data?.connected ? 'Переподключить' : 'Подключить Telegram'}</Button>
    <Button size="icon" variant="ghost" aria-label="Проверить подключение Telegram" title="Проверить подключение Telegram" disabled={!online || state.isFetching} onClick={() => qc.invalidateQueries({ queryKey: ['telegram-state'] })}><RefreshCw /></Button>
  </div>;
}