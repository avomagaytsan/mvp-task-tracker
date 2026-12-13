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
