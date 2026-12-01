// The rules that keep docs/FRONTEND_WALK.md and the walk's files together
// (scripts/walk-rules.mjs, run by scripts/check-walk.mjs in `npm run lint`).

type DocumentCheck = { number: string; marks: string[]; section: string; part: string; notLocal: boolean };
type Module = {
  documentChecks: (markdown: string) => DocumentCheck[];
  fileChecks: (source: string) => { number: string; body: string }[];
  problems: (markdown: string, files: Record<string, string>) => string[];
  provedRows: (markdown: string) => { number: string; file: string; name: string }[];
  markProblems: (markdown: string, sourceOf: (path: string) => string | null) => string[];
  levelProblems: (tables: Tables, walkFiles: string[], sourceFiles: string[]) => string[];
};
type Tables = { FILES: { file: string }[]; SCREENS: Record<string, string[]>; SOURCES: Record<string, string[] | string> };
// A path held in a variable: the compiler does not look for types of a Node script.
const file = `${import.meta.dirname}/../../../../scripts/walk-rules.mjs`;
const { documentChecks, fileChecks, problems, provedRows, markProblems, levelProblems } = (await import(file)) as Module;

const DOCUMENT = [
  '# The walk',
  '## 2. The sign-in screen',
  '1. `[K]` Type a wrong password. → Refused.',
  '2. `[=]` Sign in.',
  '4a. `[K]` `[N]` Press "Forgot your password?".',
  '## 3. A User',
  '### 3.1 Calendars',
  '5. `[K]` Press "Open".',
  '## 6. What is common',
  '### 6.1 The first sign-in',
  '230. **Not locally**, at the deployed page only: wait more than 3 minutes.',
].join('\n');

const SIGN_IN = [
  "describe('2. The sign-in screen', () => {",
  '  check(1, async () => {',
  '    await press(page, login.signIn);',
  '  });',
  '  check(2, async () => {',
  '    await login.signIn.click();',
  '  });',
  "  check('4a', async () => {",
  '    await press(page, login.forgot);',
  '  });',
  '  consoleIsClean(() => [window]);',
  '});',
].join('\n');

describe('the rules of the walk\'s files', () => {
  it('reads the checks of the document with their marks, their section and the ones not walked locally', () => {
    expect(documentChecks(DOCUMENT)).toEqual([
      { number: '1', marks: ['K'], section: '2', part: '2', notLocal: false },
      { number: '2', marks: ['='], section: '2', part: '2', notLocal: false },
      { number: '4a', marks: ['K', 'N'], section: '2', part: '2', notLocal: false },
      { number: '5', marks: ['K'], section: '3', part: '3.1', notLocal: false },
      { number: '230', marks: [], section: '6', part: '6.1', notLocal: true },
    ]);
  });

  it('reads the checks of a file, each with its own lines', () => {
    const found = fileChecks(SIGN_IN);
    expect(found.map((check) => check.number)).toEqual(['1', '2', '4a']);
    expect(found[1]?.body).toContain('login.signIn.click()');
    expect(found[1]?.body).not.toContain('login.forgot');
    expect(found[2]?.body).not.toContain('consoleIsClean');
  });

  const CALENDARS = 'check(5, async () => {\n});\n';

  it('finds nothing when every check has its place', () => {
    expect(problems(DOCUMENT, { '2-sign-in.walk.ts': SIGN_IN, '3-1.walk.ts': CALENDARS })).toEqual([]);
  });

  it('names a check with no file, unless its text says not locally', () => {
    expect(problems(DOCUMENT, { '2-sign-in.walk.ts': SIGN_IN })).toEqual(['Check 5 of docs/FRONTEND_WALK.md is in no file of frontend/tests/walk.']);
  });

  it('names a check in two places and one the document lacks', () => {
    const second = "check(1, async () => {\n});\ncheck(99, async () => {\n});\ncheck(5, async () => {\n});\n";
    expect(problems(DOCUMENT, { '2-sign-in.walk.ts': SIGN_IN, '3-1.walk.ts': second })).toEqual([
      '3-1.walk.ts holds check 99, which docs/FRONTEND_WALK.md does not have.',
      'Check 1 is in more than one place: 2-sign-in.walk.ts, 3-1.walk.ts.',
    ]);
  });

  it('refuses a click in a check done by keyboard only, and allows it in another', () => {
    const clicked = SIGN_IN.replace('await press(page, login.forgot);', 'await login.forgot.click();');
    expect(problems(DOCUMENT, { '2-sign-in.walk.ts': clicked, '3-1.walk.ts': CALENDARS })).toEqual(['2-sign-in.walk.ts: check 4a is marked [K], done by keyboard only, and holds a click.']);
  });

  it('refuses a selector, a fixed sleep and a swallowed wait in a section\'s file', () => {
    const bad = `${SIGN_IN}\nawait page.locator('#login').waitFor();\nawait page.waitForTimeout(500);\nawait shown(x).catch(() => {});\n`;
    expect(problems(DOCUMENT, { '2-sign-in.walk.ts': bad, '3-1.walk.ts': CALENDARS })).toEqual([
      '2-sign-in.walk.ts holds a selector (they are named once, in frontend/tests/walk/page/).',
      '2-sign-in.walk.ts holds a fixed sleep.',
      '2-sign-in.walk.ts holds a wait whose failure is swallowed.',
    ]);
  });
});

describe('the rule of the mark of a check the tests prove', () => {
  const MARKED = [
    '## 2. The sign-in screen',
    '1. `[K]` Type a wrong password.',
    '2. `[T]` `[=]` Sign in.',
    '## 9. The checks the tests prove',
    '| Check | The file | The test |',
    '|---|---|---|',
    '| 2 | `tests/login.test.ts` | pending: the button is disabled |',
    '| 2 | `tests/shell.test.ts` | it\'s "Calendars" \\| or the week |',
    '## 10. After',
    '| 1 | `tests/other.test.ts` | not a row of the table |',
  ].join('\n');
  const TESTS: Record<string, string> = {
    'tests/login.test.ts': "it('pending: the button is disabled', () => {});",
    'tests/shell.test.ts': "it('it\\'s \"Calendars\" | or the week', () => {});",
  };
  const sourceOf = (path: string) => TESTS[path] ?? null;

  it('reads the rows of the table and of no other', () => {
    expect(provedRows(MARKED)).toEqual([
      { number: '2', file: 'tests/login.test.ts', name: 'pending: the button is disabled' },
      { number: '2', file: 'tests/shell.test.ts', name: 'it\'s "Calendars" | or the week' },
    ]);
  });

  it('finds nothing when every marked check names tests that are there', () => {
    expect(markProblems(MARKED, sourceOf)).toEqual([]);
  });

  it('names a mark with no row and a row with no mark', () => {
    expect(markProblems(MARKED.replace('1. `[K]`', '1. `[T]`').replace('2. `[T]` ', '2. '), sourceOf)).toEqual([
      'Check 1 is marked [T] and the table "The checks the tests prove" of docs/FRONTEND_WALK.md names no test for it.',
      'The table "The checks the tests prove" of docs/FRONTEND_WALK.md has a row for check 2, which is not marked [T].',
    ]);
  });

  it('names a test\'s file that is gone and a test renamed', () => {
    expect(markProblems(MARKED, (path) => (path === 'tests/login.test.ts' ? "it('pending: the button is off', () => {});" : null))).toEqual([
      'Check 2 is marked [T] by a test of tests/login.test.ts that is not there any more: "pending: the button is disabled".',
      'Check 2 is marked [T] by a test of tests/shell.test.ts, which is not there.',
    ]);
  });
});

describe('the tables that choose a walk, against the folders', () => {
  const TABLES: Tables = {
    FILES: [{ file: '2-sign-in' }, { file: '3-2-week' }],
    SCREENS: { login: ['2-sign-in'], week: ['3-2-week'] },
    SOURCES: { 'views/login.view.ts': ['login'], 'logic/week.model.ts': ['week'], 'views/shell.ts': 'english' },
  };
  const SOURCE_FILES = ['views/login.view.ts', 'logic/week.model.ts', 'views/shell.ts'];

  it('finds nothing when every file is named', () => {
    expect(levelProblems(TABLES, ['2-sign-in', '3-2-week'], SOURCE_FILES)).toEqual([]);
  });

  it('names a file of the walk that is not listed and a listed one that is gone', () => {
    expect(levelProblems(TABLES, ['2-sign-in', '4-1-calendar'], SOURCE_FILES)).toEqual([
      '4-1-calendar.walk.ts is not in FILES of frontend/tests/walk/levels.mjs: no walk runs it.',
      'FILES of frontend/tests/walk/levels.mjs names 3-2-week, and there is no 3-2-week.walk.ts.',
    ]);
  });

  it('names a screen\'s file that is no file of the walk, a file of the page with no row, a row with no file and a screen there is not', () => {
    const tables: Tables = { ...TABLES, SCREENS: { login: ['2-sign-in', '9-gone'] }, SOURCES: { ...TABLES.SOURCES, 'logic/old.ts': ['login'] } };
    expect(levelProblems(tables, ['2-sign-in', '3-2-week'], [...SOURCE_FILES, 'views/new.view.ts'])).toEqual([
      'The screen "login" of frontend/tests/walk/levels.mjs names 9-gone, which is not a file of the walk.',
      'frontend/src/views/new.view.ts has no row in SOURCES of frontend/tests/walk/levels.mjs: say which screens\' walk a change to it asks for.',
      'SOURCES of frontend/tests/walk/levels.mjs gives logic/week.model.ts the screen "week", which SCREENS does not have.',
      'SOURCES of frontend/tests/walk/levels.mjs has a row for logic/old.ts, and frontend/src/logic/old.ts is not there.',
    ]);
  });
});
