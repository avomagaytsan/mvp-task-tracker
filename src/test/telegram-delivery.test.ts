import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  manager: true, connected: true, claimed: true, lost: false,
  digest: { id: 'd', profile_id: 'p', status: 'pending', error: null, message_chunks: ['Первая часть', 'Вторая часть'], telegram_message_ids: [] as number[], lease_owner: 'owner', report_date: '2026-12-14', report_text: '' },
  writes: [] as { patch: Record<string, unknown>; owner: unknown; renewed: boolean }[],
}));
vi.mock('@/integrations/supabase/client.server', () => ({ supabaseAdmin: {
  rpc: vi.fn(async () => ({ data: state.claimed ? [state.digest] : [], error: null })),
  from: (table: string) => {
    let patch: Record<string, unknown> | null = null;
    let owner: unknown;
    let renewed = false;
    const resolve = () => {
      if (patch) {
        state.writes.push({ patch, owner, renewed });
        if (renewed && state.lost || owner && state.lost) return { data: [], error: null };
        return { data: [{ id: 'd' }], error: null };
      }
      return { data: table === 'user_roles' ? { role: state.manager ? 'manager' : 'tester' } : table === 'profiles' ? { telegram_chat_id: state.connected ? 123 : null } : state.digest, error: null };
    };
    const query = {
      select: () => query,
      update: (value: Record<string, unknown>) => { patch = value; return query; },
      eq: (key: string, value: unknown) => { if (key === 'lease_owner') owner = value; return query; },
      gt: () => { renewed = true; return query; },
      single: async () => resolve(), maybeSingle: async () => resolve(),
      then: (callback: (value: ReturnType<typeof resolve>) => unknown) => Promise.resolve(resolve()).then(callback),
    };
    return query;
  },
} }));
import { sendDigest, secureEqual } from '@/lib/telegram/telegram.server';
beforeEach(() => {
  state.manager = true; state.connected = true; state.claimed = true; state.lost = false;
  state.digest.status = 'pending'; state.digest.telegram_message_ids = []; state.writes = [];
  vi.stubEnv('TELEGRAM_BOT_TOKEN', 'unit-test-only');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('Telegram delivery rules', () => {
  it('does not send an already sent daily digest', async () => {
    state.claimed = false; state.digest.status = 'sent';
    expect(await sendDigest('d')).toEqual({ status: 'sent', error: null });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('marks missing Telegram as failed with the required error', async () => {
    state.connected = false;
    expect(await sendDigest('d')).toEqual({ status: 'failed', error: 'Telegram не подключён' });
    expect(state.writes.at(-1)?.patch['status']).toBe('failed');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('does not deliver to a user who lost the manager role', async () => {
    state.manager = false;
    expect((await sendDigest('d')).error).toBe('Нет доступа к отчётам');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('saves all message IDs and sent_at only after confirmation', async () => {
    expect((await sendDigest('d')).status).toBe('sent');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(state.writes.at(-2)?.patch['telegram_message_ids']).toEqual([42, 42]);
    expect(state.writes.at(-1)?.patch['sent_at']).toEqual(expect.any(String));
    expect(state.writes.at(-1)?.patch['status']).toBe('sent');
    expect(state.writes.every(w => w.owner === 'owner')).toBe(true);
  });
  it('retries the same record and skips already confirmed parts', async () => {
    state.digest.telegram_message_ids = [17];
    expect((await sendDigest('d')).status).toBe('sent');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(state.writes.at(-2)?.patch['telegram_message_ids']).toEqual([17, 42]);
  });
  it('renews the owned lease before each message', async () => {
    await sendDigest('d');
    expect(state.writes.filter(w => w.renewed)).toHaveLength(2);
    expect(state.writes.filter(w => w.renewed).every(w => w.owner === 'owner')).toBe(true);
  });
  it('stops without sending or overwriting another worker after losing its lease', async () => {
    state.lost = true;
    expect((await sendDigest('d')).status).toBe('pending');
    expect(fetch).not.toHaveBeenCalled();
    expect(state.writes.every(w => w.owner === 'owner')).toBe(true);
  });
  it('records Telegram errors and does not report success', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, description: 'Forbidden: bot was blocked by the user' }), { status: 403 })));
    const result = await sendDigest('d');
    expect(result.status).toBe('failed'); expect(result.error).toContain('403');
    expect(state.writes.at(-1)?.patch['status']).toBe('failed');
    expect(state.writes.at(-1)?.patch['telegram_message_ids']).toEqual([]);
  });
  it('rejects unequal and empty authentication comparisons', () => {
    expect(secureEqual('expected', 'other')).toBe(false);
    expect(secureEqual('expected', '')).toBe(false);
    expect(secureEqual('expected', 'expected')).toBe(true);
  });
});
