import { describe, expect, it } from 'vitest';
import { buildReport, splitReport, reportDate, type ReportLetter } from '@/lib/telegram/report';
const projects = [{ id: 'b', name: 'Бета' }, { id: 'a', name: 'Альфа' }, { id: 'c', name: 'Без работы' }];
const letter = (id: string, overrides: Partial<ReportLetter> = {}): ReportLetter => ({ id, project_id: 'a', subject: id, status: 'Проект', launch_date: '2026-12-14', is_demo: false, ...overrides });
describe('Telegram reports', () => {
  it('excludes demo letters', () => { expect(buildReport(projects, [letter('учебное', { is_demo: true })], [], '2026-12-14').blocks).toEqual([]); });
  it('includes only projects with work, excluding stopped and launched from work', () => {
    const r = buildReport(projects, [letter('active'), letter('stop', { status: 'На стопе' }), letter('done', { project_id: 'c', status: 'Запущено' })], [], '2026-12-14');
    expect(r.blocks).toHaveLength(1); expect(r.text).toContain('в работе 1.'); expect(r.text).not.toContain('stop'); expect(r.text).not.toContain('Без работы');
  });
  it('sorts projects alphabetically', () => { expect(buildReport(projects, [letter('a'), letter('b', { project_id: 'b' })], [], '2026-12-14').blocks.map(b => b.split('</b>')[0])).toEqual(['<b>Альфа', '<b>Бета']); });
  it('uses latest real launch transition, falls back to launch_date and sorts launched dates', () => {
    const r = buildReport(projects, [letter('active'), letter('fallback', { status: 'Запущено', launch_date: '2026-12-12' }), letter('actual', { status: 'Запущено' })], [
      { letter_id: 'actual', to_status: 'Запущено', changed_at: '2026-12-01T10:00:00Z', is_initial: true },
      { letter_id: 'actual', to_status: 'Запущено', changed_at: '2026-12-10T10:00:00Z', is_initial: false },
      { letter_id: 'actual', to_status: 'Запущено', changed_at: '2026-12-13T10:00:00Z', is_initial: false },
    ], '2026-12-14'); expect(r.text).toContain('1. fallback (12.12)\n2. actual (13.12)');
  });
  it('sorts work by launch_date with undated last', () => { const r = buildReport(projects, [letter('undated', { launch_date: null }), letter('later'), letter('first', { launch_date: '2026-12-10' })], [], '2026-12-14'); expect(r.text).toContain('1. «first» (Проект, дата запуска 10.12)\n2. «later» (Проект, дата запуска 14.12)\n3. «undated» (Проект, дата не указана)'); });
  it('omits empty launched section and escapes HTML', () => { const r = buildReport([{ id: 'a', name: '<Проект>' }], [letter('<Тема>&')], [], '2026-12-14'); expect(r.text).not.toContain('Запущено:'); expect(r.text).toContain('&lt;Тема&gt;&amp;'); expect(r.text).toContain('<b>&lt;Проект&gt;</b>'); expect(r.text).toMatch(/^Рассылки на 14.12.2026/); });
  it('splits at project boundaries and never exceeds 4096', () => { const blocks = ['a'.repeat(3000), 'b'.repeat(3000)]; const chunks = splitReport('Рассылки', blocks); expect(chunks).toHaveLength(2); for (const block of blocks) expect(chunks.join('\n\n')).toContain(block); expect(chunks.every(c => c.length <= 4096)).toBe(true); });
  it('splits a project over 4096 with a repeated title', () => { const chunks = splitReport('Рассылки', [`<b>Проект</b> — запущено 0 писем, в работе 1.\nВ работе:\n${'a'.repeat(5000)}`]); expect(chunks.length).toBeGreaterThan(1); expect(chunks.every(c => c.length <= 4096)).toBe(true); expect(chunks.at(-1)).toContain('<b>Проект</b>'); expect(chunks.at(-1)).toContain('(продолжение)'); });
  it('never splits HTML entities in oversized subjects', () => { const chunks = splitReport('Рассылки', [`<b>Проект</b>\nВ работе:\n${'&lt;'.repeat(1500)}`]); for (const chunk of chunks) expect(chunk.replaceAll('&lt;', '')).not.toContain('&'); });
  it('uses Moscow report date', () => { expect(reportDate(new Date('2026-12-13T22:00:00Z'))).toBe('2026-12-14'); });
  it('shows actual launch day in Moscow time', () => {
    const report = buildReport(projects, [letter('active'), letter('done', { status: 'Запущено' })], [{ letter_id: 'done', to_status: 'Запущено', changed_at: '2026-12-13T22:00:00Z', is_initial: false }], '2026-12-14');
    expect(report.text).toContain('done (14.12)');
  });
});
