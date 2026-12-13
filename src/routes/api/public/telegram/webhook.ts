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
