import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
export const getTelegramState = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: role, error } = await context.supabase.from('user_roles').select('role').eq('user_id', context.userId).single();
  if (error || role.role !== 'manager') throw new Error('Нет доступа к отчётам');
  const { data: profile, error: profileError } = await context.supabase.from('profiles').select('telegram_chat_id').eq('id', context.userId).single();
  if (profileError) throw new Error(profileError.message);
  const { isTelegramConfigured } = await import('./telegram.server');
  return { connected: profile.telegram_chat_id !== null, configured: isTelegramConfigured() };
});
export const connectTelegram = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: role, error } = await context.supabase.from('user_roles').select('role').eq('user_id', context.userId).single();
  if (error || role.role !== 'manager') throw new Error('Нет доступа к отчётам');
  const { telegramCall, hash, webhookSecret, getWebhookUrl } = await import('./telegram.server');
  const url = getWebhookUrl();
  const bot = z.object({ username: z.string().regex(/^\w+$/) }).parse(await telegramCall('getMe', {}));
  // Register only once the published webhook is reachable, never a private preview URL.
  const reachable = await fetch(url, { signal: AbortSignal.timeout(8000) }).then(async r => r.ok && (await r.text()) === 'telegram-webhook-ready').catch(() => false);
  if (!reachable) throw new Error('Сначала опубликуйте приложение: адрес Telegram ещё недоступен.');
  await telegramCall('setWebhook', { url, secret_token: await webhookSecret(), allowed_updates: ['message'] });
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
