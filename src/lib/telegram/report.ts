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
export function letterCount(count: number): string {
  const lastTwo = count % 100;
  const last = count % 10;
  const noun = lastTwo >= 11 && lastTwo <= 14 ? 'писем' : last === 1 ? 'письмо' : last >= 2 && last <= 4 ? 'письма' : 'писем';
  return `${count} ${noun}`;
}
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
    const lines = [`<b>${escapeHtml(project.name)}</b>${dates ? ` (${dates})` : ''}: запущено ${letterCount(launched.length)}, в работе ${letterCount(work.length)}.`];
    if (launched.length) lines.push('За последние 7 дней запущено:', launched.map(l => `"${escapeHtml(l.subject)}"`).join('\n'));
    lines.push('В работе:');
    if (work.length) lines.push(work.map(l => `«${escapeHtml(l.subject)}» (${escapeHtml(l.status)})`).join('\n'));
    blocks.push(lines.join('\n\n'));
  }
  const header = `Рассылки на ${day.split('-').reverse().join('.')}`;
  const footer = `Итого за неделю запущено ${letterCount(totalLaunched)}, в работе ${letterCount(totalWork)}`;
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
