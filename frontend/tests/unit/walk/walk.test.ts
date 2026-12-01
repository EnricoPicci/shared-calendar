import { addDays, weekdayOf } from '@shared-calendar/shared';
import { datesFor, firstOfMonthBefore } from '../../walk/dates';

// The parts of the walk's scripts that decide something with no browser (frontend/tests/walk):
// the dates that follow from the day of the walk, and the report of a run.

const WALK = `${import.meta.dirname}/../../walk`;

type Line = { n: string; ok: boolean | null | 'not run'; note: string; mode: string };
type Report = { text: string; yes: number; no: number; notRun: number; notToday: number; missing: number };
// A path held in a variable: the compiler does not look for types of a Node script.
const reportFile = `${WALK}/report.mjs`;
const { report, documentChecks, checkOf } = (await import(reportFile)) as {
  report: (lines: Line[], markdown: string, options?: { mailOff?: boolean }) => Report;
  documentChecks: (markdown: string) => string[];
  checkOf: (name: string) => string | null;
};

describe('the dates of the walk', () => {
  it('on a Monday they are the ones the release was walked with', () => {
    expect(datesFor('2026-11-30')).toEqual({
      todayIndex: 0, monday: '2026-11-30', nextMonday: '2026-12-07', nextSunday: '2026-12-13', walkDate: '2027-01-06', walkWeeks: 5,
    });
  });

  it('on every day of a week, over a change of year and of the clocks, they keep the rules', () => {
    for (const start of ['2026-11-30', '2026-12-28', '2027-03-22', '2027-10-25']) {
      for (let i = 0; i < 7; i++) {
        const today = addDays(start, i);
        const d = datesFor(today);
        expect(d.todayIndex).toBe(i);
        expect(d.monday).toBe(start);
        expect(d.nextMonday).toBe(addDays(start, 7));
        expect(weekdayOf(d.nextSunday)).toBe(7);
        expect(d.nextSunday).toBe(addDays(start, 13));
        // The walk's date: a Wednesday, 35 to 41 days ahead, reached by whole weeks from this week's Wednesday.
        expect(weekdayOf(d.walkDate)).toBe(3);
        const ahead = (Date.parse(d.walkDate) - Date.parse(today)) / 86_400_000;
        expect(ahead).toBeGreaterThanOrEqual(35);
        expect(ahead).toBeLessThanOrEqual(41);
        expect(addDays(d.monday, d.walkWeeks * 7 + 2)).toBe(d.walkDate);
      }
    }
  });

  it('the backup of the daily mail starts on the first day of the month before', () => {
    expect(firstOfMonthBefore('2026-12-01')).toBe('2026-11-01');
    expect(firstOfMonthBefore('2027-01-15')).toBe('2026-12-01');
    expect(firstOfMonthBefore('2027-03-31')).toBe('2027-02-01');
  });
});

describe('the report of a run of the walk', () => {
  const DOCUMENT = '# Walk\n\n1. One.\n2. Two.\n4a. Four a.\n12. Twelve, at a phone.\n257. Mail off.\n258. Mail off too.\n275. Long words.\n';
  const line = (n: string, ok: boolean | null | 'not run', mode = '1280 en', note = 'seen'): Line => ({ n, ok, note, mode });

  it('reads the checks of the document and the check of a recorded name', () => {
    expect(documentChecks(DOCUMENT)).toEqual(['1', '2', '4a', '12', '257', '258', '275']);
    expect(checkOf('176@1280')).toBe('176');
    expect(checkOf('4a it')).toBe('4a');
    expect(checkOf('202 (n)')).toBe('202');
    expect(checkOf('390 padded')).toBeNull();
    expect(checkOf('look')).toBeNull();
  });

  it('keeps the last result of a check in a mode, and each mode apart', () => {
    const out = report([line('1', false), line('1', true), line('1', false, '1280 it'), line('2', true)], DOCUMENT);
    expect(out.yes).toBe(2);
    expect(out.no).toBe(1);
    expect(out.text).toContain('No:\n  1 (1280 it): seen');
    expect(out.text).not.toContain('NO  1                1280 en');
  });

  it('lists the checks nobody recorded, the mail-off ones apart unless they were asked for', () => {
    const lines = [line('1', true), line('2', true), line('390 en', true, '390 en')];
    const out = report(lines, DOCUMENT);
    expect(out.text).toContain('no script recorded: 4a, 12, 275.');
    expect(out.text).toContain('(--mail-off): 257, 258, 259, 260.');
    expect(out.missing).toBe(3);
    const asked = report(lines, DOCUMENT, { mailOff: true });
    expect(asked.text).toContain('no script recorded: 4a, 12, 257, 258, 275.');
    expect(asked.text).not.toContain('--mail-off');
  });

  it('counts a check not walked today as neither yes nor no, and names a number the document lacks', () => {
    const out = report([line('2', null, '1280 en', 'not walked today, by its text: Friday'), line('999', true)], DOCUMENT);
    expect(out).toMatchObject({ yes: 1, no: 0, notToday: 1 });
    expect(out.text).toContain('--- 2');
    expect(out.text).toContain('a number the document does not have: 999.');
  });

  it('names the checks not run after a failed one, and keeps a file\'s look at the console out of the numbers', () => {
    const out = report([line('1', false), line('2', 'not run'), line('console 2-sign-in', 'not run')], DOCUMENT);
    expect(out).toMatchObject({ yes: 0, no: 1, notRun: 2 });
    expect(out.text).toContain('not run 2');
    expect(out.text).toContain('Not run, after a check of their file that failed: 2 (1280 en), console 2-sign-in (1280 en).');
    expect(checkOf('console 2-sign-in')).toBeNull();
  });

  it('says so when every check of the document is recorded', () => {
    const all = documentChecks(DOCUMENT).map((n) => line(n, true));
    expect(report(all, DOCUMENT, { mailOff: true }).text).toContain('no script recorded: none.');
  });
});
