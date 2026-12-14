import { z } from 'zod';
import { supabaseAdmin } from '@/integrations/supabase/client.server';
import { buildReport, reportDate, splitReport, type ReportLetter, type ReportProject, type StatusChange } from './report';
import type { Tables, TablesUpdate } from '@/integrations/supabase/types';
export const WEBHOOK_URL = 'https://project--6d9c921f-aef8-4ee5-a170-5815a30d9653.lovable.app/api/public/telegram/webhook';
export function secureEqual(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) difference |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}
export async function hash(value: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function webhookSecret(): Promise<string> {
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!key) throw new Error('Не настроено защищённое подключение Telegram');
  const signingKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', signingKey, new TextEncoder().encode('telegram-webhook-v1'))), byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function telegramCall(method: 'getMe' | 'getWebhookInfo' | 'setWebhook' | 'sendMessage', params: Record<string, unknown>) {
  const token = process.env['TELEGRAM_BOT_TOKEN'];
  if (!token) throw new Error('Токен бота сохранён в Supabase, но не подключён к серверу приложения. Отправка Telegram недоступна.');
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(25000) });
  } catch { throw new Error('Telegram не ответил. Доставка могла произойти; перед повтором проверьте сообщения бота.'); }
  const raw: unknown = await response.json().catch(() => null);
  const parsed = z.object({ ok: z.boolean(), result: z.unknown().optional(), description: z.string().optional() }).safeParse(raw);
  if (!response.ok || !parsed.success || !parsed.data.ok) {
    const description = parsed.success ? parsed.data.description?.replaceAll(token, '[скрыто]') : undefined;
    throw new Error(`Ошибка Telegram (${response.status}): ${description ?? 'Некорректный ответ'}`);
  }
  return parsed.data.result;
}
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < 100000; from += 1000) {
    const result = await page(from, from + 999);
    if (result.error) throw new Error(result.error.message);
    rows.push(...(result.data ?? []));
    if ((result.data?.length ?? 0) < 1000) return rows;
  }
  throw new Error('Слишком много данных для одного отчёта');
}
async function isManager(id: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin.from('user_roles').select('role').eq('user_id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.role === 'manager';
}
export async function createDigest(profileId: string, kind: 'daily' | 'on_demand', updateId?: number): Promise<Tables<'digests'>> {
  if (!(await isManager(profileId))) throw new Error('Нет доступа к отчётам');
  const day = reportDate(new Date());
  if (kind === 'daily') {
    const { data, error } = await supabaseAdmin.rpc('ensure_daily_digest', { _profile: profileId, _date: day });
    const row = data?.[0];
    if (error || !row) throw new Error(error?.message ?? 'Не удалось создать отчёт');
    return row;
  }
  if (updateId !== undefined) {
    const { data, error } = await supabaseAdmin.from('digests').select('*').eq('telegram_update_id', updateId).maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return data;
  }
  const { data, error } = await supabaseAdmin.from('digests').insert({ profile_id: profileId, report_date: day, kind, ...(updateId !== undefined ? { telegram_update_id: updateId } : {}) }).select('*').single();
  if (error) throw new Error(error.message);
  return data;
}
export async function sendDigest(id: string): Promise<{ status: 'sent' | 'failed' | 'pending'; error: string | null }> {
  const { data: claimed, error: claimError } = await supabaseAdmin.rpc('claim_digest', { _id: id });
  if (claimError) throw new Error(claimError.message);
  const digest = claimed?.[0];
  if (!digest) {
    const { data, error } = await supabaseAdmin.from('digests').select('status, error').eq('id', id).single();
    if (error) throw new Error(error.message);
    return { status: data.status as 'sent' | 'failed' | 'pending', error: data.error };
  }
  const sentIds = [...digest.telegram_message_ids];
  const owner = digest.lease_owner;
  if (!owner) throw new Error('Не удалось подтвердить попытку отправки');
  const write = async (changes: TablesUpdate<'digests'>, renew = false) => {
    let query = supabaseAdmin.from('digests').update(changes).eq('id', id).eq('lease_owner', owner);
    if (renew) query = query.gt('processing_until', new Date().toISOString());
    const { data, error } = await query.select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error('Отправка перешла к другой попытке');
  };
  try {
    if (!(await isManager(digest.profile_id))) throw new Error('Нет доступа к отчётам');
    const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('telegram_chat_id').eq('id', digest.profile_id).single();
    if (profileError) throw new Error(profileError.message);
    if (profile.telegram_chat_id === null) throw new Error('Telegram не подключён');
    let chunks = digest.message_chunks;
    if (!chunks.length) {
      const [projects, letters, history] = await Promise.all([
        allRows<ReportProject>((a, b) => supabaseAdmin.from('projects').select('id, name, date_from, date_to').order('id').range(a, b)),
        allRows<ReportLetter>((a, b) => supabaseAdmin.from('letters').select('id, project_id, subject, status, launch_date, is_demo').eq('is_demo', false).order('id').range(a, b)),
        allRows<StatusChange>((a, b) => supabaseAdmin.from('letter_status_history').select('letter_id, to_status, changed_at, is_initial').eq('to_status', 'Запущено').eq('is_initial', false).order('id').range(a, b)),
      ]);
      const report = buildReport(projects, letters, history, digest.report_date);
      await write({ report_text: report.text });
      chunks = splitReport(report.header, report.blocks, report.footer);
      await write({ message_chunks: chunks });
    }
    for (const text of chunks.slice(sentIds.length)) {
      // Re-check authorization before each message if role changed mid-report.
      if (!(await isManager(digest.profile_id))) throw new Error('Нет доступа к отчётам');
      await write({ processing_until: new Date(Date.now() + 10 * 60 * 1000).toISOString() }, true);
      const message = z.object({ message_id: z.number().int() }).parse(await telegramCall('sendMessage', { chat_id: String(profile.telegram_chat_id), text, parse_mode: 'HTML' }));
      sentIds.push(message.message_id);
      await write({ telegram_message_ids: sentIds });
    }
    await write({ status: 'sent', sent_at: new Date().toISOString(), processing_until: null, lease_owner: null, error: null });
    return { status: 'sent', error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Не удалось отправить отчёт';
    const { data: failed, error: saveError } = await supabaseAdmin.from('digests').update({ status: 'failed', error: message, telegram_message_ids: sentIds, processing_until: null, lease_owner: null }).eq('id', id).eq('lease_owner', owner).select('id');
    if (saveError) throw new Error('Не удалось записать ошибку отправки в журнал');
    if (!failed?.length) return { status: 'pending', error: null };
    return { status: 'failed', error: message };
  }
}
export async function sendDaily() {
  const managers = await allRows<{ user_id: string }>((a, b) => supabaseAdmin.from('user_roles').select('user_id').eq('role', 'manager').order('user_id').range(a, b));
  let sent = 0, failed = 0;
  for (const manager of managers) {
    const { data, error } = await supabaseAdmin.from('profiles').select('telegram_chat_id').eq('id', manager.user_id).maybeSingle();
    if (error) throw new Error(error.message);
    if (data?.telegram_chat_id == null) continue;
    const digest = await createDigest(manager.user_id, 'daily');
    const result = await sendDigest(digest.id);
    if (result.status === 'sent') sent++; else if (result.status === 'failed') failed++;
  }
  return { sent, failed };
}
export const updateSchema = z.object({ update_id: z.number().int().nonnegative(), message: z.object({ text: z.string().max(10000).optional(), chat: z.object({ id: z.number().int().safe(), type: z.string() }) }).optional() });
export async function handleTelegramUpdate(update: z.infer<typeof updateSchema>) {
  const message = update.message;
  if (!message?.text || message.chat.type !== 'private') return;
  const { data: claimed, error } = await supabaseAdmin.rpc('claim_telegram_update', { _id: update.update_id });
  if (error) throw new Error(error.message);
  if (!claimed) return;
  const chatId = message.chat.id;
  try {
    const start = /^\/start(?:@\w+)?\s+([a-f0-9]{32})$/.exec(message.text.trim());
    if (start?.[1]) {
      const { data: linked, error: linkError } = await supabaseAdmin.rpc('consume_telegram_link', { _hash: await hash(start[1]), _chat_id: chatId });
      if (linkError) throw new Error('Не удалось подключить Telegram');
      await telegramCall('sendMessage', { chat_id: String(chatId), text: linked ? 'Готово, отчёты по рассылкам будут приходить сюда' : 'Код недействителен или истёк. Получите новый код на странице «Доступ».' });
    } else if (/^\/report(?:@\w+)?$/.test(message.text.trim())) {
      const { data: profile, error: profileError } = await supabaseAdmin.from('profiles').select('id').eq('telegram_chat_id', chatId).maybeSingle();
      if (profileError) throw new Error(profileError.message);
      if (!profile || !(await isManager(profile.id))) await telegramCall('sendMessage', { chat_id: String(chatId), text: 'Нет доступа к отчётам' });
      else {
        const digest = await createDigest(profile.id, 'on_demand', update.update_id);
        const result = await sendDigest(digest.id);
        if (result.status === 'failed') await telegramCall('sendMessage', { chat_id: String(chatId), text: 'Не удалось отправить отчёт. Ошибка сохранена в журнале отчётов.' });
      }
    } else if (/^\/start/.test(message.text.trim())) {
      await telegramCall('sendMessage', { chat_id: String(chatId), text: 'Для подключения используйте кнопку «Подключить Telegram» на странице «Доступ».' });
    }
    const { error: doneError } = await supabaseAdmin.from('telegram_updates').update({ completed: true }).eq('update_id', update.update_id);
    if (doneError) throw new Error(doneError.message);
  } catch (e) {
    await supabaseAdmin.from('telegram_updates').update({ processing_until: new Date().toISOString() }).eq('update_id', update.update_id);
    throw e;
  }
}
