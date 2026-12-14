import { describe, expect, it } from 'vitest';
import { buildReport, splitReport, reportDate, type ReportLetter, type ReportProject } from '@/lib/telegram/report';
const projects: ReportProject[] = [
  { id: 'b', name: 'Бета', date_from: '2027-04-01' },
  { id: 'a', name: 'Альфа', date_from: '2027-03-03' },
  { id: 'c', name: 'Без работы', date_from: null },
];
const letter = (id: string, overrides: Partial<ReportLetter> = {}): ReportLetter => ({ id, project_id: 'a', subject: id, status: 'Проект', launch_date: '2026-12-14', is_demo: false, ...overrides });
describe('Telegram reports', () => {
  it('excludes demo letters', () => { expect(buildReport(projects, [letter('учебное', { is_demo: true })], [], '2026-12-14').blocks).toEqual([]); });
  it('includes projects with work or recent launches, excluding stopped from work', () => {
    const r = buildReport(projects, [letter('active'), letter('stop', { status: 'На стопе' }), letter('done', { project_id: 'c', status: 'Запущено' })], [], '2026-12-14');
    expect(r.blocks).toHaveLength(2); expect(r.text).toContain('в работе 1 письмо.'); expect(r.text).not.toContain('stop'); expect(r.text).toContain('<b>Без работы</b>: запущено 1 письмо, в работе 0 писем.');
  });
  it('sorts projects by event date, earliest first and undated last', () => {
    const dated: ReportProject[] = [
      { id: 'x', name: 'ПМЮФ', date_from: '2027-05-20' },
      { id: 'y', name: 'МКГУ', date_from: '2027-03-03' },
      { id: 'z', name: 'Без даты', date_from: null },
    ];
    const r = buildReport(dated, [letter('pmu', { project_id: 'x' }), letter('mkgu', { project_id: 'y' }), letter('none', { project_id: 'z' })], [], '2026-12-14');
    expect(r.blocks.map(b => b.split('</b>')[0])).toEqual(['<b>МКГУ', '<b>ПМЮФ', '<b>Без даты']);
  });
  it('breaks date ties alphabetically', () => {
    const same: ReportProject[] = [{ id: 'q', name: 'Ябрь', date_from: '2027-03-03' }, { id: 'w', name: 'Апрель', date_from: '2027-03-03' }];
    const r = buildReport(same, [letter('ya', { project_id: 'q' }), letter('ap', { project_id: 'w' })], [], '2026-12-14');
    expect(r.blocks.map(b => b.split('</b>')[0])).toEqual(['<b>Апрель', '<b>Ябрь']);
  });
  it('uses latest real launch transition, falls back to launch_date and sorts launched dates', () => {
    const r = buildReport(projects, [letter('active'), letter('fallback', { status: 'Запущено', launch_date: '2026-12-12' }), letter('actual', { status: 'Запущено' })], [
      { letter_id: 'actual', to_status: 'Запущено', changed_at: '2026-12-01T10:00:00Z', is_initial: true },
      { letter_id: 'actual', to_status: 'Запущено', changed_at: '2026-12-10T10:00:00Z', is_initial: false },
      { letter_id: 'actual', to_status: 'Запущено', changed_at: '2026-12-13T10:00:00Z', is_initial: false },
    ], '2026-12-14'); expect(r.text).toContain('"fallback"\n"actual"');
  });
  it('sorts work by launch_date with undated last without printing dates or numbering', () => { const r = buildReport(projects, [letter('undated', { launch_date: null }), letter('later'), letter('first', { launch_date: '2026-12-10' })], [], '2026-12-14'); expect(r.text).toContain('«first» (Проект)\n«later» (Проект)\n«undated» (Проект)'); });
  it('omits empty launched section and escapes HTML', () => { const r = buildReport([{ id: 'a', name: '<Проект>', date_from: null }], [letter('<Тема>&')], [], '2026-12-14'); expect(r.text).not.toContain('За последние 7 дней запущено:'); expect(r.text).toContain('&lt;Тема&gt;&amp;'); expect(r.text).toContain('<b>&lt;Проект&gt;</b>'); expect(r.text).toMatch(/^Рассылки на 14.12.2026/); });
  it('splits at project boundaries and never exceeds 4096', () => { const blocks = ['a'.repeat(3000), 'b'.repeat(3000)]; const chunks = splitReport('Рассылки', blocks); expect(chunks).toHaveLength(2); for (const block of blocks) expect(chunks.join('\n\n')).toContain(block); expect(chunks.every(c => c.length <= 4096)).toBe(true); });
  it('splits a project over 4096 with a repeated title', () => { const chunks = splitReport('Рассылки', [`<b>Проект</b>: запущено 0 писем, в работе 1 письмо.\nВ работе:\n${'a'.repeat(5000)}`]); expect(chunks.length).toBeGreaterThan(1); expect(chunks.every(c => c.length <= 4096)).toBe(true); expect(chunks.at(-1)).toContain('<b>Проект</b>'); expect(chunks.at(-1)).toContain('(продолжение)'); });
  it('never splits HTML entities in oversized subjects', () => { const chunks = splitReport('Рассылки', [`<b>Проект</b>\nВ работе:\n${'&lt;'.repeat(1500)}`]); for (const chunk of chunks) expect(chunk.replaceAll('&lt;', '')).not.toContain('&'); });
  it('uses Moscow report date', () => { expect(reportDate(new Date('2026-12-13T22:00:00Z'))).toBe('2026-12-14'); });
  it('shows actual launch day in Moscow time', () => {
    const report = buildReport(projects, [letter('active'), letter('done', { status: 'Запущено' })], [{ letter_id: 'done', to_status: 'Запущено', changed_at: '2026-12-13T22:00:00Z', is_initial: false }], '2026-12-14');
    expect(report.text).toContain('"done"');
  });
  it('counts only launches during seven calendar days including report day', () => {
    const rows = [letter('first', { status: 'Запущено', launch_date: '2026-12-08' }), letter('today', { status: 'Запущено' }), letter('old', { status: 'Запущено', launch_date: '2026-12-07' }), letter('future', { status: 'Запущено', launch_date: '2026-12-15' }), letter('unknown', { status: 'Запущено', launch_date: null })];
    const r = buildReport(projects, rows, [], '2026-12-14');
    expect(r.text).toContain('запущено 2 письма');
    expect(r.text).toContain('"first"'); expect(r.text).toContain('"today"');
    for (const name of ['old', 'future', 'unknown']) expect(r.text).not.toContain(`"${name}"`);
  });
  it('uses actual launch date instead of planned date for the seven-day window', () => {
    const r = buildReport(projects, [letter('old', { status: 'Запущено' }), letter('recent', { status: 'Запущено', launch_date: '2026-01-01' })], [
      { letter_id: 'old', to_status: 'Запущено', changed_at: '2026-12-07T12:00:00Z', is_initial: false },
      { letter_id: 'recent', to_status: 'Запущено', changed_at: '2026-12-07T22:00:00Z', is_initial: false },
    ], '2026-12-14');
    expect(r.text).toContain('запущено 1 письмо'); expect(r.text).toContain('"recent"'); expect(r.text).not.toContain('"old"');
  });
  it('separates headings, sections and projects with blank lines', () => {
    const r = buildReport(projects, [letter('done', { status: 'Запущено' }), letter('active'), letter('other', { project_id: 'b' })], [], '2026-12-14');
    expect(r.text).toBe('Рассылки на 14.12.2026\n\n<b>Альфа</b> (3 марта 2027): запущено 1 письмо, в работе 1 письмо.\n\nЗа последние 7 дней запущено:\n\n"done"\n\nВ работе:\n\n«active» (Проект)\n\n<b>Бета</b> (1 апреля 2027): запущено 0 писем, в работе 1 письмо.\n\nВ работе:\n\n«other» (Проект)\n\nИтого за неделю запущено 1 письмо, в работе 2 письма');
  });
  it('keeps subjects on consecutive lines in both sections, including delivered chunks', () => {
    const r = buildReport(projects, [letter('done1', { status: 'Запущено' }), letter('done2', { status: 'Запущено' }), letter('active1'), letter('active2')], [], '2026-12-14');
    const expected = 'Рассылки на 14.12.2026\n\n<b>Альфа</b> (3 марта 2027): запущено 2 письма, в работе 2 письма.\n\nЗа последние 7 дней запущено:\n\n"done1"\n"done2"\n\nВ работе:\n\n«active1» (Проект)\n«active2» (Проект)\n\nИтого за неделю запущено 2 письма, в работе 2 письма';
    expect(r.text).toBe(expected);
    expect(splitReport(r.header, r.blocks, r.footer)).toEqual([expected]);
  });
  it('ends the report with weekly totals', () => {
    const r = buildReport(projects, [letter('done1', { status: 'Запущено' }), letter('done2', { status: 'Запущено' }), letter('active1'), letter('active2')], [], '2026-12-14');
    expect(r.footer).toBe('Итого за неделю запущено 2 письма, в работе 2 письма');
    expect(r.text.endsWith(r.footer)).toBe(true);
    expect(splitReport(r.header, r.blocks, r.footer).at(-1)).toContain(r.footer);
  });
  it('counts only launches inside the week in the total line', () => {
    const r = buildReport(projects, [letter('old', { status: 'Запущено', launch_date: '2026-12-01' }), letter('fresh', { status: 'Запущено' }), letter('work')], [], '2026-12-14');
    expect(r.footer).toBe('Итого за неделю запущено 1 письмо, в работе 1 письмо');
  });
  it('omits projects with only old launches', () => { expect(buildReport(projects, [letter('old', { status: 'Запущено', launch_date: '2026-12-07' })], [], '2026-12-14').blocks).toEqual([]); });
  it('repeats weekly section in oversized launch blocks', () => {
    const r = buildReport(projects, Array.from({ length: 100 }, (_, i) => letter(`subject${i}${'x'.repeat(60)}`, { status: 'Запущено' })), [], '2026-12-14');
    const chunks = splitReport(r.header, r.blocks, r.footer);
    expect(chunks.length).toBeGreaterThan(1); expect(chunks[1]).toContain('За последние 7 дней запущено:'); expect(chunks.every(c => c.length <= 4096)).toBe(true);
  });
});

import { projectDates } from '@/lib/telegram/report';
describe('project dates', () => {
  it('formats single day, range and missing date', () => {
    expect(projectDates('2026-12-15')).toBe('15 декабря 2026');
    expect(projectDates('2027-03-03', '2027-03-05')).toBe('3–5 марта 2027');
    expect(projectDates('2027-05-30', '2027-06-02')).toBe('30 мая – 2 июня 2027');
    expect(projectDates(null)).toBe('');
  });
  it('shows dates next to project name', () => {
    const r = buildReport([{ id: 'p', name: 'Россия-Пакистан', date_from: '2026-12-15', date_to: '2026-12-15' }], [{ id: 'l', project_id: 'p', subject: 'Т', status: 'Проект', launch_date: null, is_demo: false }], [], '2026-12-14');
    expect(r.text).toContain('<b>Россия-Пакистан</b> (15 декабря 2026):');
  });
});


describe('Russian letter count agreement in project and total lines', () => {
  it.each([
    [0, 'писем'], [1, 'письмо'], [2, 'письма'], [3, 'письма'], [4, 'письма'],
    [5, 'писем'], [10, 'писем'], [11, 'писем'], [12, 'писем'], [14, 'писем'],
    [20, 'писем'], [21, 'письмо'], [22, 'письма'], [24, 'письма'], [25, 'писем'],
    [101, 'письмо'], [111, 'писем'], [112, 'писем'], [114, 'писем'], [121, 'письмо'],
  ])('agrees for %i letters (%s)', (count, noun) => {
    const rows = [
      ...Array.from({ length: count }, (_, i) => letter(`done${i}`, { status: 'Запущено' })),
      ...Array.from({ length: count }, (_, i) => letter(`work${i}`)),
      letter('keep-project', { project_id: 'b' }),
    ];
    const r = buildReport(projects, rows, [], '2026-12-14');
    if (count) expect(r.blocks[0]).toContain(`запущено ${count} ${noun}, в работе ${count} ${noun}.`);
    else expect(r.blocks[0]).toContain('запущено 0 писем, в работе 1 письмо.');
    expect(r.footer).toContain(`Итого за неделю запущено ${count} ${noun},`);
    const workOnly = buildReport(projects, rows.filter(l => l.project_id !== 'b'), [], '2026-12-14');
    expect(workOnly.footer).toBe(`Итого за неделю запущено ${count} ${noun}, в работе ${count} ${noun}`);
  });
});
