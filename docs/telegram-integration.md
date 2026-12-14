# Telegram: отчёты по рассылкам

## Состояние

Добавлены таблицы, ограничения доступа, одноразовые коды привязки, форматирование отчётов, защищённые команды /start и /report, журнал и повтор неудачной записи. Крупный проект разделяется на сообщения с повторением названия, по вашему выбору.

**Токен подключён; отправка пока не активирована.** TELEGRAM_BOT_TOKEN доступен серверу приложения. Telegram подтвердил ответ бота email_tracker_xxx_bot. Значение токена не выводилось. Webhook не зарегистрирован: опубликованная версия ещё возвращает 404 для его адреса. Внешний планировщик не подключён.

В этом проекте новые Supabase Edge Functions не поддерживаются. Поэтому приведён код TanStack server functions и защищённых HTTP-обработчиков, а не фиктивный код развёрнутых Edge Functions.

## Что осталось для запуска

1. Подключение токена выполнено: TELEGRAM_BOT_TOKEN доступен, бот отвечает. В предпросмотре секрет уже доступен; опубликованная версия получает его при следующей публикации. Не отправляйте токен в чат.
2. Опубликовать приложение. Webhook использует стабильный публичный адрес:
   `https://project--6d9c921f-aef8-4ee5-a170-5815a30d9653.lovable.app/api/public/telegram/webhook`.
3. Руководителю нажать «Подключить Telegram» на странице «Доступ». Кнопка проверяет доступность опубликованного адреса, регистрирует webhook и создаёт ссылку на бота. Код действует 15 минут и используется однократно; в таблице хранится только его хеш. При переподключении доступна новая ссылка.
4. Открыть ссылку и отправить /start через Telegram. Привязка принимается только в личном чате, для пользователя с ролью manager. Команда /report отправляет отчёт только привязанному руководителю.
5. Настроить внешний планировщик, например cron-job.org. Требуется один вызов в сутки, ежедневно в 06:00 UTC, то есть 09:00 МСК. Не выбирайте местный часовой пояс компьютера.
   - Метод: POST.
   - Адрес: `https://project--6d9c921f-aef8-4ee5-a170-5815a30d9653.lovable.app/api/public/telegram/daily`.
   - Тело: `{}`.
   - Заголовок: `x-report-secret`, значение общего секрета TELEGRAM_SCHEDULER_SECRET.
   - Один и тот же общий секрет должен быть введён защищённой формой в приложении и в заголовке планировщика. Секрет ещё не создан; защищённую форму следует открыть после публикации доступного адреса.
   - Расписание в формате cron: `0 6 * * *`, часовой пояс UTC.

SQL для HTTP-вызовов pg_cron/pg_net не создавался: этот вариант недоступен для подключённого пользовательского Supabase. Вы выбрали внешний планировщик. Один ежедневный запуск достаточен для заданного времени и не создаёт постоянный опрос базы.

## Защита и доставка

- Журнал читают руководители; браузер не может создавать или менять записи журнала.
- Суточная запись уникальна по дате и получателю только для daily. Уже sent повторно не отправляется.
- Одна попытка владеет записью, продлевает блокировку перед каждой частью и сохраняет прогресс только с проверкой владельца. Подтверждённые части при повторе пропускаются.
- Telegram не поддерживает ключ идемпотентности sendMessage. Если ответ потерялся после фактической отправки, невозможно доказать отсутствие доставки. В журнале сохраняется предупреждение; перед ручным повтором нужно проверить чат. Подтверждённые message_id не повторяются.
- При нескольких реальных переходах в «Запущено» используется последний. Начальные записи is_initial не считаются фактическим запуском. Дата запуска и дата отчёта показываются по московскому времени.
- Текст сохраняется как текст с HTML-разметкой; журнал не исполняет HTML из письма.
- Список писем, проектов и истории читается страницами, а не ограничивается первой тысячей строк.
- В браузере проверено: закрытый журнал показывает вход; незащищённый webhook получает отказ, ежедневный адрес без настроенного секрета недоступен. Дополнительно проверен реальный ответ бота через getMe; getWebhookInfo подтвердил отсутствие регистрации webhook. Вход под реальным руководителем и фактическая доставка не проверены: доступ к сессии пользовательского Supabase инструментам не предоставляется, опубликованный адрес пока недоступен.

## SQL применённых миграций

Ниже SQL уже применённых изменений в порядке выполнения. Не запускайте повторно без адаптации.

### 20261213143735_4ce2e17a-5729-4563-824f-8ae70cc34c0e.sql

```sql
ALTER TABLE public.profiles ADD COLUMN telegram_chat_id bigint;
CREATE UNIQUE INDEX profiles_telegram_chat_id_unique ON public.profiles(telegram_chat_id) WHERE telegram_chat_id IS NOT NULL;
CREATE TABLE public.telegram_link_codes (code_hash text PRIMARY KEY, profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.telegram_link_codes TO service_role;
ALTER TABLE public.telegram_link_codes ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.digests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kind text NOT NULL CHECK(kind IN ('daily','on_demand')), report_date date NOT NULL, profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')), attempts integer NOT NULL DEFAULT 0, telegram_message_ids bigint[] NOT NULL DEFAULT '{}', error text, report_text text NOT NULL DEFAULT '', requested_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz, processing_until timestamptz);
GRANT SELECT ON public.digests TO authenticated;
GRANT ALL ON public.digests TO service_role;
ALTER TABLE public.digests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read digests" ON public.digests FOR SELECT TO authenticated USING ((SELECT private.has_role((SELECT auth.uid()), 'manager')));
CREATE UNIQUE INDEX digests_daily_unique ON public.digests(report_date, profile_id) WHERE kind = 'daily';
CREATE INDEX digests_requested_at_idx ON public.digests(requested_at DESC);
CREATE OR REPLACE FUNCTION public.protect_telegram_chat_id() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN IF NEW.telegram_chat_id IS DISTINCT FROM OLD.telegram_chat_id AND auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Telegram linking is server-only' USING ERRCODE='42501'; END IF; RETURN NEW; END $$;
CREATE TRIGGER profiles_telegram_chat_guard BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.protect_telegram_chat_id();
CREATE OR REPLACE FUNCTION public.consume_telegram_link(_hash text, _chat_id bigint) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ DECLARE _id uuid; BEGIN DELETE FROM public.telegram_link_codes WHERE code_hash = _hash AND expires_at > now() RETURNING profile_id INTO _id; IF _id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_id AND role='manager') THEN RETURN NULL; END IF; UPDATE public.profiles SET telegram_chat_id=_chat_id WHERE id=_id; RETURN _id; END $$;
REVOKE ALL ON FUNCTION public.consume_telegram_link(text,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_telegram_link(text,bigint) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_digest(_id uuid) RETURNS SETOF public.digests LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ UPDATE public.digests SET status='pending', error=NULL, attempts=attempts+1, processing_until=now()+interval '10 minutes' WHERE id=_id AND status<>'sent' AND (processing_until IS NULL OR processing_until<now()) RETURNING * $$;
REVOKE ALL ON FUNCTION public.claim_digest(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_digest(uuid) TO service_role;
```

### 20261213143749_331519bd-6f57-4e3a-8510-ac6dc7565ff0.sql

```sql
CREATE POLICY "Service manages link codes" ON public.telegram_link_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE INDEX telegram_link_codes_profile_idx ON public.telegram_link_codes(profile_id);
CREATE INDEX digests_profile_idx ON public.digests(profile_id);
```

### 20261213143941_9f1917df-1121-4f19-adc5-5913f533568c.sql

```sql
ALTER TABLE public.digests ADD COLUMN message_chunks text[] NOT NULL DEFAULT '{}', ADD COLUMN telegram_update_id bigint;
CREATE UNIQUE INDEX digests_telegram_update_unique ON public.digests(telegram_update_id) WHERE telegram_update_id IS NOT NULL;
CREATE TABLE public.telegram_updates (update_id bigint PRIMARY KEY, completed boolean NOT NULL DEFAULT false, processing_until timestamptz NOT NULL DEFAULT now()+interval '10 minutes', created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.telegram_updates TO service_role;
ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service manages Telegram updates" ON public.telegram_updates FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE OR REPLACE FUNCTION public.claim_telegram_update(_id bigint) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.telegram_updates(update_id) VALUES(_id) ON CONFLICT(update_id) DO UPDATE SET processing_until=now()+interval '10 minutes' WHERE NOT telegram_updates.completed AND telegram_updates.processing_until<now(); RETURN FOUND; END $$;
REVOKE ALL ON FUNCTION public.claim_telegram_update(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_telegram_update(bigint) TO service_role;
CREATE OR REPLACE FUNCTION public.ensure_daily_digest(_profile uuid,_date date) RETURNS SETOF public.digests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.digests(kind,report_date,profile_id) VALUES('daily',_date,_profile) ON CONFLICT(report_date,profile_id) WHERE kind='daily' DO NOTHING; RETURN QUERY SELECT * FROM public.digests WHERE profile_id=_profile AND report_date=_date AND kind='daily'; END $$;
REVOKE ALL ON FUNCTION public.ensure_daily_digest(uuid,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_daily_digest(uuid,date) TO service_role;
```

### 20261213144308_8b87a430-66e3-4e4b-893f-b57f3d1bfc14.sql

```sql
ALTER TABLE public.digests ADD COLUMN lease_owner uuid;
CREATE OR REPLACE FUNCTION public.claim_digest(_id uuid) RETURNS SETOF public.digests LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$ UPDATE public.digests SET status='pending', error=NULL, attempts=attempts+1, processing_until=now()+interval '10 minutes', lease_owner=gen_random_uuid() WHERE id=_id AND status<>'sent' AND (processing_until IS NULL OR processing_until<now()) RETURNING * $$;
REVOKE ALL ON FUNCTION public.claim_digest(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_digest(uuid) TO service_role;
```

## Код серверных функций и обработчиков

### src/lib/telegram/report.ts

```typescript
export type ReportLetter = { id: string; project_id: string | null; subject: string; status: string; launch_date: string | null; is_demo: boolean };
export type ReportProject = { id: string; name: string; date_from: string | null; date_to?: string | null };
const MONTHS = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
// Event dates in parentheses: «15 декабря 2026», «3–5 марта 2027», «30 мая – 2 июня 2027».
export function projectDates(from: string | null, to: string | null = null): string {
  if (!from) return '';
  const [y1 = 0, m1 = 1, d1 = 0] = from.split('-').map(Number);
  if (!to || to === from) return `${d1} ${MONTHS[m1 - 1]} ${y1}`;
  const [y2 = 0, m2 = 1, d2 = 0] = to.split('-').map(Number);
  if (y1 !== y2) return `${d1} ${MONTHS[m1 - 1]} ${y1} – ${d2} ${MONTHS[m2 - 1]} ${y2}`;
  if (m1 !== m2) return `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]} ${y2}`;
  return `${d1}–${d2} ${MONTHS[m2 - 1]} ${y2}`;
}
export type StatusChange = { letter_id: string; to_status: string; changed_at: string; is_initial: boolean };
export const TELEGRAM_LIMIT = 4096;
export function escapeHtml(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
export function reportDate(now: Date): string {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = (type: string) => parts.find(p => p.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}
function sortDate(a: string | null, b: string | null): number { return (a ?? '9999').localeCompare(b ?? '9999'); }
// Projects run in event-date order, earliest first; projects without a date go last.
function projectOrder(a: ReportProject, b: ReportProject): number {
  return sortDate(a.date_from, b.date_from) || a.name.localeCompare(b.name, 'ru');
}
export function buildReport(projects: ReportProject[], letters: ReportLetter[], history: StatusChange[], day: string) {
  // Seven calendar days including the report day, using Moscow launch dates.
  const start = new Date(`${day}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 6);
  const firstDay = start.toISOString().slice(0, 10);
  const actualDates = new Map<string, string>();
  for (const change of history) {
    if (change.is_initial || change.to_status !== 'Запущено') continue;
    const previous = actualDates.get(change.letter_id);
    if (!previous || change.changed_at > previous) actualDates.set(change.letter_id, change.changed_at);
  }
  const real = letters.filter(l => !l.is_demo);
  const blocks: string[] = [];
  let totalLaunched = 0;
  let totalWork = 0;
  for (const project of [...projects].sort(projectOrder)) {
    const group = real.filter(l => l.project_id === project.id);
    const work = group.filter(l => l.status !== 'Запущено' && l.status !== 'На стопе')
      .sort((a, b) => sortDate(a.launch_date, b.launch_date) || a.subject.localeCompare(b.subject, 'ru'));
    const launchedDate = (l: ReportLetter) => {
      const actual = actualDates.get(l.id);
      return actual ? reportDate(new Date(actual)) : l.launch_date;
    };
    const launched = group.filter(l => {
      const date = launchedDate(l);
      return l.status === 'Запущено' && date !== null && date >= firstDay && date <= day;
    }).sort((a, b) => sortDate(launchedDate(a), launchedDate(b)) || a.subject.localeCompare(b.subject, 'ru'));
    if (!work.length && !launched.length) continue;
    totalLaunched += launched.length;
    totalWork += work.length;
    const dates = projectDates(project.date_from, project.date_to ?? null);
    const lines = [`<b>${escapeHtml(project.name)}</b>${dates ? ` (${dates})` : ''} — запущено ${launched.length} писем, в работе ${work.length}.`];
    if (launched.length) lines.push('За последние 7 дней запущено:', launched.map(l => `"${escapeHtml(l.subject)}"`).join('\n'));
    lines.push('В работе:');
    if (work.length) lines.push(work.map(l => `«${escapeHtml(l.subject)}» (${escapeHtml(l.status)})`).join('\n'));
    blocks.push(lines.join('\n\n'));
  }
  const header = `Рассылки на ${day.split('-').reverse().join('.')}`;
  const footer = `Всего запущено за последние 7 дней ${totalLaunched} писем, в работе ${totalWork} писем`;
  return { header, blocks, footer, text: [header, ...(blocks.length ? blocks : ['Нет писем в работе.']), footer].join('\n\n') };
}
export function splitReport(header: string, blocks: string[], footer = ''): string[] {
  const chunks: string[] = [];
  let chunk = header;
  const parts = [...(blocks.length ? blocks : ['Нет писем в работе.']), ...(footer ? [footer] : [])];
  for (const block of parts) {
    const pieces = splitProject(block);
    for (const part of pieces) {
      if (chunk.length + part.length + 2 > TELEGRAM_LIMIT) { chunks.push(chunk); chunk = part; }
      else chunk += `\n\n${part}`;
    }
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function splitProject(block: string): string[] {
  if (block.length <= TELEGRAM_LIMIT) return [block];
  const [heading, ...lines] = block.split('\n');
  if (!heading || heading.length > 2000) throw new Error('Название проекта слишком длинное для Telegram');
  const parts: string[] = [];
  let current = heading;
  let section = '';
  const next = () => {
    parts.push(current);
    current = `${heading}\n\n(продолжение)${section ? `\n\n${section}\n` : ''}`;
  };
  for (const line of lines) {
    if (line === 'За последние 7 дней запущено:' || line === 'В работе:') section = line;
    if (current.length + line.length + 1 <= TELEGRAM_LIMIT) { current += `\n${line}`; continue; }
    next();
    // Never split an HTML entity or a Unicode code point in a long subject.
    const tokens = line.match(/&(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);|[\s\S]/gu) ?? [];
    current += '\n';
    for (const token of tokens) {
      if (current.length + token.length > TELEGRAM_LIMIT) next();
      current += token;
    }
  }
  parts.push(current);
  return parts;
}
```

### src/lib/telegram/telegram.server.ts

```typescript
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

```

### src/lib/telegram/telegram.functions.ts

```typescript
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const getTelegramState = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: role, error } = await context.supabase.from('user_roles').select('role').eq('user_id', context.userId).single();
  if (error || role.role !== 'manager') throw new Error('Нет доступа к отчётам');
  const { data: profile, error: profileError } = await context.supabase.from('profiles').select('telegram_chat_id').eq('id', context.userId).single();
  if (profileError) throw new Error(profileError.message);
  return { connected: profile.telegram_chat_id !== null, configured: Boolean(process.env['TELEGRAM_BOT_TOKEN']) };
});
export const connectTelegram = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: role, error } = await context.supabase.from('user_roles').select('role').eq('user_id', context.userId).single();
  if (error || role.role !== 'manager') throw new Error('Нет доступа к отчётам');
  const { telegramCall, hash, webhookSecret, WEBHOOK_URL } = await import('./telegram.server');
  const bot = z.object({ username: z.string().regex(/^\w+$/) }).parse(await telegramCall('getMe', {}));
  // Register only once the published webhook is reachable, never a private preview URL.
  const reachable = await fetch(WEBHOOK_URL, { signal: AbortSignal.timeout(8000) }).then(async r => r.ok && (await r.text()) === 'telegram-webhook-ready').catch(() => false);
  if (!reachable) throw new Error('Сначала опубликуйте приложение: адрес Telegram ещё недоступен.');
  await telegramCall('setWebhook', { url: WEBHOOK_URL, secret_token: await webhookSecret(), allowed_updates: ['message'] });
  const code = crypto.randomUUID().replaceAll('-', '');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { error: deleteError } = await supabaseAdmin.from('telegram_link_codes').delete().eq('profile_id', context.userId);
  if (deleteError) throw new Error(deleteError.message);
  const { error: insertError } = await supabaseAdmin.from('telegram_link_codes').insert({ profile_id: context.userId, code_hash: await hash(code), expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString() });
  if (insertError) throw new Error(insertError.message);
  return { url: `https://t.me/${bot.username}?start=${code}` };
});
export const requestTelegramReport = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ retryId: z.string().uuid().optional() }))
  .handler(async ({ context, data }) => {
    const { data: role, error } = await context.supabase.from('user_roles').select('role').eq('user_id', context.userId).single();
    if (error || role.role !== 'manager') throw new Error('Нет доступа к отчётам');
    const { createDigest, sendDigest } = await import('./telegram.server');
    let id: string;
    if (data.retryId) {
      const { data: digest, error: readError } = await context.supabase.from('digests').select('id, status').eq('id', data.retryId).single();
      if (readError || digest.status !== 'failed') throw new Error('Повтор доступен только для неудачного отчёта');
      id = digest.id;
    } else id = (await createDigest(context.userId, 'on_demand')).id;
    return { id, ...await sendDigest(id) };
  });

```

### src/lib/telegram/auth-client.ts

```typescript
import { createMiddleware } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
// Authentication stays in the header, never in RPC data.
export const attachTelegramAuth = createMiddleware({ type: 'function' }).client(async ({ next }) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});

```

### src/routes/api/public/telegram/webhook.ts

```typescript
import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/public/telegram/webhook')({ server: { handlers: {
  GET: () => new Response('telegram-webhook-ready', { headers: { 'Cache-Control': 'no-store' } }),
  POST: async ({ request }) => {
    const { secureEqual, webhookSecret, updateSchema, handleTelegramUpdate } = await import('@/lib/telegram/telegram.server');
    const provided = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
    if (!provided || !secureEqual(provided, await webhookSecret())) return new Response('Unauthorized', { status: 401 });
    const text = await request.text();
    if (text.length > 64000) return new Response('Payload too large', { status: 413 });
    let body: unknown; try { body = JSON.parse(text); } catch { return new Response('Invalid JSON', { status: 400 }); }
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) return new Response('Invalid update', { status: 400 });
    try { await handleTelegramUpdate(parsed.data); return Response.json({ ok: true }); }
    catch { return Response.json({ error: 'Unable to process Telegram update' }, { status: 503 }); }
  },
} } });

```

### src/routes/api/public/telegram/daily.ts

```typescript
import { createFileRoute } from '@tanstack/react-router';
export const Route = createFileRoute('/api/public/telegram/daily')({ server: { handlers: {
  GET: () => new Response('telegram-daily-ready', { headers: { 'Cache-Control': 'no-store' } }),
  POST: async ({ request }) => {
    const secret = process.env['TELEGRAM_SCHEDULER_SECRET'];
    if (!secret) return new Response('Scheduler not configured', { status: 503 });
    const { secureEqual, sendDaily } = await import('@/lib/telegram/telegram.server');
    if (!secureEqual(request.headers.get('x-report-secret') ?? '', secret)) return new Response('Unauthorized', { status: 401 });
    const body = await request.text();
    if (body.trim() !== '' && body.trim() !== '{}') return new Response('Invalid body', { status: 400 });
    try { const result = await sendDaily(); return Response.json(result, { status: result.failed ? 502 : 200 }); }
    catch { return Response.json({ error: 'Daily reports failed' }, { status: 503 }); }
  },
} } });

```
