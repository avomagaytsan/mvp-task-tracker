// The public origin is configuration, never inferred from a preview request.
export function webhookUrl(publicAppUrl: string | undefined): string {
  if (!publicAppUrl) throw new Error('Не настроен PUBLIC_APP_URL опубликованного приложения');
  let url: URL;
  try { url = new URL(publicAppUrl); } catch { throw new Error('PUBLIC_APP_URL должен быть HTTPS-адресом опубликованного приложения'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash || /^(id-preview--|project--)/.test(url.hostname)) {
    throw new Error('PUBLIC_APP_URL должен быть HTTPS-адресом опубликованного приложения без пути и параметров');
  }
  return `${url.origin}/api/public/telegram/webhook`;
}