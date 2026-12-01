// The rules that keep docs/FRONTEND_WALK.md and the walk's files together
// (scripts/walk-rules.mjs, run by scripts/check-walk.mjs in `npm run lint`).

type DocumentCheck = { number: string; marks: string[]; section: string; part: string; notLocal: boolean };
type Module = {
  documentChecks: (markdown: string) => DocumentCheck[];
  fileChecks: (source: string) => { number: string; body: string }[];
  problems: (markdown: string, files: Record<string, string>) => string[];
};
// A path held in a variable: the compiler does not look for types of a Node script.
const file = `${import.meta.dirname}/../../../../scripts/walk-rules.mjs`;
const { documentChecks, fileChecks, problems } = (await import(file)) as Module;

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
