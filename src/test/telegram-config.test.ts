import { afterEach, describe, expect, it, vi } from 'vitest';
import { webhookUrl } from '@/lib/telegram/config';
import { getWebhookUrl, isTelegramConfigured } from '@/lib/telegram/telegram.server';
afterEach(() => vi.unstubAllEnvs());
describe('Telegram runtime configuration', () => {
  it('uses the configured published app and tolerates a trailing slash', () => {
    vi.stubEnv('PUBLIC_APP_URL', 'https://email-ttracker.lovable.app');
    expect(getWebhookUrl()).toBe('https://email-ttracker.lovable.app/api/public/telegram/webhook');
    expect(webhookUrl('https://example.org/')).toBe('https://example.org/api/public/telegram/webhook');
  });
  it.each([undefined, '', 'not-a-url', 'http://example.org', 'https://example.org/path', 'https://example.org?x=1', 'https://example.org#hash', 'https://user:pass@example.org', 'https://id-preview--test.lovable.app', 'https://project--test.lovable.app'])('rejects an invalid or preview origin', value => {
    expect(() => webhookUrl(value)).toThrow();
  });
  it('checks only presence of the project token at runtime', () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    expect(isTelegramConfigured()).toBe(false);
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test-value-not-a-credential');
    expect(isTelegramConfigured()).toBe(true);
  });
});
