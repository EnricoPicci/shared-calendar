import { addDays, weekdayOf } from '@shared-calendar/shared';
import { datesFor, firstOfMonthBefore } from '../../walk/dates';

// The parts of the walk's scripts that decide something with no browser (frontend/tests/walk):
// the dates that follow from the day of the walk, the report of a run, and which walk a change
// asks for.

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

type Part = { file: string; mode: string; mailOff: boolean };
type Asks = { release?: boolean; whole?: boolean; english?: boolean; texts?: boolean; screens?: string[]; files?: string[] };
type Ask = Asks & { why: string; backend?: boolean };
const levelsFile = `${WALK}/levels.mjs`;
const { partsOf, askOf, askOfChange, nameOf, FILES } = (await import(levelsFile)) as {
  partsOf: (asks: Asks) => Part[];
  askOf: (path: string) => Ask;
  askOfChange: (paths: string[]) => { lines: (Ask & { path: string })[]; asks: Asks; backend: boolean };
  nameOf: (asks: Asks) => string;
  FILES: { file: string; modes: string[] }[];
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
    expect(checkOf('176')).toBe('176');
    expect(checkOf('4a')).toBe('4a');
    expect(checkOf('console 2-sign-in')).toBeNull();
  });

  it('keeps the last result of a check in a mode, and each mode apart', () => {
    const out = report([line('1', false), line('1', true), line('1', false, '1280 it'), line('2', true)], DOCUMENT);
    expect(out.yes).toBe(2);
    expect(out.no).toBe(1);
    expect(out.text).toContain('No:\n  1 (1280 it): seen');
    expect(out.text).not.toContain('NO  1                1280 en');
  });

  it('lists the checks nobody recorded, the mail-off ones apart unless they were asked for', () => {
    const lines = [line('1', true), line('2', true), line('1', true, '390 en')];
    const out = report(lines, DOCUMENT);
    expect(out.text).toContain('no file recorded: 4a, 12, 275.');
    expect(out.text).toContain('(--mail-off): 257, 258, 259, 260.');
    expect(out.missing).toBe(3);
    const asked = report(lines, DOCUMENT, { mailOff: true });
    expect(asked.text).toContain('no file recorded: 4a, 12, 257, 258, 275.');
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
    expect(report(all, DOCUMENT, { mailOff: true }).text).toContain('no file recorded: none.');
  });
});

describe('which walk for which change', () => {
  const runs = (asks: Asks) => partsOf(asks).map(({ file, mode }) => `${file} ${mode}`);
  const every = FILES.flatMap(({ file, modes }) => modes.map((mode) => `${file} ${mode}`));

  it('the release\'s walk and the walk with no argument are every file in every mode', () => {
    expect(runs({ release: true })).toEqual(every);
    expect(runs({ whole: true })).toEqual(every);
    expect(partsOf({ release: true }).filter((part) => part.mailOff).map(({ file }) => file)).toEqual(['6-6-mail-off']);
  });

  it('the whole English walk leaves out the sign-in screen in Italian alone', () => {
    expect(every.filter((run) => !runs({ english: true }).includes(run))).toEqual(['2-sign-in 1280 it', '2-sign-in 390 it']);
  });

  it('the texts\' walk is the sign-in screen and the languages, in all their modes', () => {
    expect(runs({ texts: true })).toEqual([
      '2-sign-in 1280 en', '2-sign-in 1280 it', '2-sign-in 390 en', '2-sign-in 390 it',
      '6-7-languages 1280 it',
      '6-7-every-screen 1280 en', '6-7-every-screen 1280 it', '6-7-every-screen 1280 padded', '6-7-every-screen 390 en', '6-7-every-screen 390 it', '6-7-every-screen 390 padded',
    ]);
  });

  it('a screen\'s walk is its sections in English, at the phone\'s width where they are listed there, and the look at 390', () => {
    expect(runs({ screens: ['appointments'] })).toEqual(['3-4-appointments 1280 en', '6-7-every-screen 390 en', '6-7-every-screen 390 it', '6-7-every-screen 390 padded']);
    expect(runs({ screens: ['login'] })).toEqual([
      '2-sign-in 1280 en', '2-sign-in 390 en', '6-1-choose-password 1280 en', '6-1-choose-password 390 en', '6-7-languages 1280 it',
      '6-7-every-screen 390 en', '6-7-every-screen 390 it', '6-7-every-screen 390 padded',
    ]);
    // The languages' own screen: the look of every screen in the six modes.
    expect(runs({ screens: ['language'] }).filter((run) => run.startsWith('6-7-every-screen'))).toHaveLength(6);
  });

  it('what is asked together is walked once, in the order of the files', () => {
    expect(runs({ screens: ['users', 'calendars'], files: ['0-reset'] })).toEqual([
      '0-reset 1280 en', '3-1-calendars 1280 en', '4-1-calendar 1280 en', '4-4-users 1280 en', '4-4-users 390 en', '6-3-invitations 1280 en', '6-4-leave 1280 en', '6-6-mail-off 1280 en',
      '6-7-every-screen 390 en', '6-7-every-screen 390 it', '6-7-every-screen 390 padded',
    ]);
    expect(runs({})).toEqual([]);
  });

  it('a file of one screen asks for that screen, a file of every screen for the whole English walk', () => {
    expect(askOf('frontend/src/views/week.view.ts')).toMatchObject({ screens: ['week'] });
    expect(askOf('frontend/src/logic/times.ts')).toMatchObject({ screens: ['week', 'availability'] });
    expect(askOf('frontend/src/services/users.types.ts')).toMatchObject({ screens: ['users'] });
    for (const path of ['frontend/src/views/shell.ts', 'frontend/src/services/api.ts', 'frontend/style.css', 'frontend/index.html', 'frontend/src/main.ts', 'frontend/src/views/unknown.view.ts', 'shared/src/api.ts', 'frontend/tests/walk/support/see.ts', 'frontend/tests/walk/run.mjs', 'frontend/scripts/walk-reset.mjs']) {
      expect(askOf(path), path).toMatchObject({ english: true });
    }
    expect(askOf('frontend/src/services/hello.service.ts')).toEqual({ why: 'no screen uses it: no walk' });
  });

  it('the texts ask for the texts\' walk, the mails\' and the assistant\'s with the sections that read them', () => {
    expect(askOf('frontend/src/texts/texts.it.ts')).toMatchObject({ texts: true });
    expect(askOf('shared/src/mail/texts.en.ts')).toMatchObject({ texts: true, files: ['3-5-mail', '4-3-settings', '4-8-mail', '5-super-user', '6-3-invitations'] });
    expect(askOf('shared/src/assistant/texts.ts')).toMatchObject({ texts: true, screens: ['assistant'] });
    expect(askOf('shared/src/language/formats.it.ts')).toMatchObject({ texts: true, english: true });
  });

  it('a file of the walk asks for itself, and the back end, the documents and the tests for no walk', () => {
    expect(askOf('frontend/tests/walk/3-2-week.walk.ts')).toMatchObject({ files: ['3-2-week'] });
    expect(askOf('frontend/tests/walk/9-gone.walk.ts').files).toBeUndefined();
    expect(askOf('backend/src/handlers/me.ts')).toMatchObject({ backend: true });
    expect(askOf('backend/template.yaml')).toMatchObject({ backend: true });
    for (const path of ['docs/FRONTEND_WALK.md', 'frontend/tests/unit/views/shell.test.ts', 'backend/tests/integration/calendar.test.ts', 'CLAUDE.md']) {
      expect(askOf(path), path).toEqual({ why: 'no walk' });
    }
  });

  it('a change asks for all that its files ask for, each screen once', () => {
    const change = askOfChange(['frontend/src/views/week.view.ts', 'frontend/src/logic/week.model.ts', 'frontend/src/texts/texts.en.ts', 'backend/src/handlers/me.ts', 'docs/COMMANDS.md']);
    expect(change.asks).toEqual({ english: false, texts: true, screens: ['week'], files: [] });
    expect(change.backend).toBe(true);
    expect(change.lines.map((line) => line.path)).toHaveLength(5);
    expect(askOfChange(['docs/COMMANDS.md'])).toMatchObject({ asks: { english: false, texts: false, screens: [], files: [] }, backend: false });
  });

  it('says in words what is asked', () => {
    expect(nameOf({ release: true })).toBe('the release\'s walk');
    expect(nameOf({ whole: true })).toBe('the whole walk');
    expect(nameOf({ english: true, texts: true, screens: ['week', 'users'], files: ['0-reset'] })).toBe('the whole English walk, the texts\' walk, the walk of "week", "users", the files 0-reset');
    expect(nameOf({ english: false, texts: false, screens: [], files: [] })).toBe('no walk');
  });
});

type StampArgs = { green: boolean; base: string | null; headBefore: string; headAfter: string; cleanBefore: boolean; cleanAfter: boolean; seconds: number };
const stampFile = `${WALK}/stamp.mjs`;
const { stampBaseOf, stampLine } = (await import(stampFile)) as {
  stampBaseOf: (asked: { release: boolean; changedSince: string | null; onlyFile: string | null }) => 'release' | 'changed' | null;
  stampLine: (run: StampArgs) => string | null;
};

describe('the walk\'s stamp', () => {
  it('the release\'s walk and the walk of a change since one commit leave one; any other walk none', () => {
    expect(stampBaseOf({ release: true, changedSince: null, onlyFile: null })).toBe('release');
    expect(stampBaseOf({ release: false, changedSince: 'v4.3.0', onlyFile: null })).toBe('changed');
    expect(stampBaseOf({ release: false, changedSince: 'a..b', onlyFile: null })).toBeNull();
    expect(stampBaseOf({ release: false, changedSince: null, onlyFile: null })).toBeNull();
    expect(stampBaseOf({ release: false, changedSince: 'v4.3.0', onlyFile: '2-sign-in' })).toBeNull();
  });

  const run: StampArgs = { green: true, base: 'abc', headBefore: 'h1', headAfter: 'h1', cleanBefore: true, cleanAfter: true, seconds: 1764700000 };

  it('a green run on a clean tree writes the commit, the time, clean and the base', () => {
    expect(stampLine(run)).toBe('h1 1764700000 clean abc');
    expect(stampLine({ ...run, base: 'release' })).toBe('h1 1764700000 clean release');
  });

  it.each([
    ['not green', { green: false }],
    ['no base', { base: null }],
    ['a tree not clean at the start', { cleanBefore: false }],
    ['a tree not clean at the end', { cleanAfter: false }],
    ['HEAD moved while it ran', { headAfter: 'h2' }],
  ])('none when %s', (_, change) => {
    expect(stampLine({ ...run, ...change })).toBeNull();
  });
});
