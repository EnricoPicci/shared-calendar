// The rules that keep docs/FRONTEND_WALK.md and the files that walk it
// (frontend/tests/walk/*.walk.ts) together, as functions of their texts: check-walk.mjs reads
// the files and prints what these find. The rules in words are in .claude/rules/walk.md.

// The checks of the document, in its order: the number, the marks at its start (`[K]`, `[N]`),
// the top-level section it is in ("2", "6") and the part of it, named by the number of its own
// heading (the section itself where it has no parts), and whether its own text says it is not
// walked locally (the deployed page only), so that no file has to hold it.
export function documentChecks(markdown) {
  const checks = [];
  let section = '';
  let part = '';
  for (const line of markdown.split('\n')) {
    const heading = /^##+ ((\d+)(?:\.\d+)*)\.? /.exec(line);
    if (heading) [, part, section] = heading;
    const check = /^(\d+[a-z]?)\. (.*)$/.exec(line);
    if (!check) continue;
    const marks = [...check[2].matchAll(/`\[([A-Z0-9=])\]`/g)].map((m) => m[1]);
    checks.push({ number: check[1], marks, section, part, notLocal: /\*\*Not locally\*\*/.test(check[2]) });
  }
  return checks;
}

// The checks a file of the walk holds: each `check(14, …` or `check('4a', …`, with the text from
// it to the next one, or to the file's last look at the console.
export function fileChecks(source) {
  const starts = [...source.matchAll(/^\s*check\((?:'([^']+)'|(\d+)),/gm)];
  const end = source.search(/^\s*consoleIsClean\(/m);
  return starts.map((match, i) => ({
    number: match[1] ?? match[2],
    body: source.slice(match.index, starts[i + 1]?.index ?? (end > match.index ? end : source.length)),
  }));
}

// What a file of a section may not hold: the selectors live in tests/walk/page/, a wait is on a
// state of the page and its failure is the check's.
const FORBIDDEN = [
  { pattern: /\.locator\(|querySelector|\$\$?\(/, what: 'a selector (they are named once, in frontend/tests/walk/page/)' },
  { pattern: /waitForTimeout|setTimeout/, what: 'a fixed sleep' },
  { pattern: /\.catch\(/, what: 'a wait whose failure is swallowed' },
];

// Every breach of the rules, one sentence each. `files`: the walk's files by name with their
// text.
export function problems(markdown, files) {
  const out = [];
  const checks = documentChecks(markdown);
  const byNumber = new Map(checks.map((check) => [check.number, check]));
  const holders = new Map();
  for (const [name, source] of Object.entries(files)) {
    for (const { pattern, what } of FORBIDDEN) {
      if (pattern.test(source)) out.push(`${name} holds ${what}.`);
    }
    for (const { number, body } of fileChecks(source)) {
      holders.set(number, [...(holders.get(number) ?? []), name]);
      const check = byNumber.get(number);
      if (!check) out.push(`${name} holds check ${number}, which docs/FRONTEND_WALK.md does not have.`);
      else if (check.marks.includes('K') && /\.click\(/.test(body)) out.push(`${name}: check ${number} is marked [K], done by keyboard only, and holds a click.`);
    }
  }
  for (const check of checks) {
    const held = holders.get(check.number) ?? [];
    if (held.length > 1) out.push(`Check ${check.number} is in more than one place: ${held.join(', ')}.`);
    if (held.length === 0 && !check.notLocal) out.push(`Check ${check.number} of docs/FRONTEND_WALK.md is in no file of frontend/tests/walk.`);
  }
  return out;
}

// The rows of the document's table "The checks the tests prove": one row a test, with the check
// it helps to prove, the test's file and the name of its `it` as the file writes it.
export function provedRows(markdown) {
  const rows = [];
  let inside = false;
  for (const line of markdown.split('\n')) {
    if (/^#+ /.test(line)) inside = /The checks the tests prove/.test(line);
    const row = inside ? /^\| (\d+[a-z]?) \| `([^`]+)` \| (.+) \|$/.exec(line) : null;
    if (row) rows.push({ number: row[1], file: row[2], name: row[3].replaceAll('\\|', '|') });
  }
  return rows;
}

// The mark `[T]` (a check that named tests prove whole) and its table stay together: every
// marked check has a row, every row's check is marked, and every row names a test that is
// there. `sourceOf` gives the text of a test's file by its path, or null when there is none.
export function markProblems(markdown, sourceOf) {
  const out = [];
  const rows = provedRows(markdown);
  const marked = new Set(documentChecks(markdown).filter((check) => check.marks.includes('T')).map((check) => check.number));
  const withRow = new Set(rows.map((row) => row.number));
  for (const number of marked) {
    if (!withRow.has(number)) out.push(`Check ${number} is marked [T] and the table "The checks the tests prove" of docs/FRONTEND_WALK.md names no test for it.`);
  }
  for (const number of withRow) {
    if (!marked.has(number)) out.push(`The table "The checks the tests prove" of docs/FRONTEND_WALK.md has a row for check ${number}, which is not marked [T].`);
  }
  for (const { number, file, name } of rows) {
    const source = sourceOf(file);
    if (source === null) out.push(`Check ${number} is marked [T] by a test of ${file}, which is not there.`);
    // A quote inside a name is written with a backslash in the file.
    else if (!source.replaceAll("\\'", "'").includes(name)) out.push(`Check ${number} is marked [T] by a test of ${file} that is not there any more: "${name}".`);
  }
  return out;
}

// The tables of frontend/tests/walk/levels.mjs against the folders: every file of the walk is
// listed with its modes and nothing listed is missing, every screen names files of the walk,
// and every file of the page's views, logic and services has a row that names screens there
// are. `walkFiles`: the names of the *.walk.ts files, without the ending; `sourceFiles`: the
// files of frontend/src/views, logic and services, as `views/week.view.ts`.
export function levelProblems({ FILES, SCREENS, SOURCES }, walkFiles, sourceFiles) {
  const out = [];
  const where = 'frontend/tests/walk/levels.mjs';
  const listed = new Set(FILES.map(({ file }) => file));
  for (const name of walkFiles) {
    if (!listed.has(name)) out.push(`${name}.walk.ts is not in FILES of ${where}: no walk runs it.`);
  }
  for (const name of listed) {
    if (!walkFiles.includes(name)) out.push(`FILES of ${where} names ${name}, and there is no ${name}.walk.ts.`);
  }
  for (const [screen, files] of Object.entries(SCREENS)) {
    for (const name of files) {
      if (!listed.has(name)) out.push(`The screen "${screen}" of ${where} names ${name}, which is not a file of the walk.`);
    }
  }
  for (const name of sourceFiles) {
    if (SOURCES[name] === undefined) out.push(`frontend/src/${name} has no row in SOURCES of ${where}: say which screens' walk a change to it asks for.`);
  }
  for (const [name, row] of Object.entries(SOURCES)) {
    if (!sourceFiles.includes(name)) out.push(`SOURCES of ${where} has a row for ${name}, and frontend/src/${name} is not there.`);
    for (const screen of Array.isArray(row) ? row : []) {
      if (!SCREENS[screen]) out.push(`SOURCES of ${where} gives ${name} the screen "${screen}", which SCREENS does not have.`);
    }
  }
  return out;
}
