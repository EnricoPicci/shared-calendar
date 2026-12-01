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
// text. `notRewritten`: the sections of the document, or the parts of one, whose checks
// are still walked by the scripts of the release, and so need no file yet.
export function problems(markdown, files, notRewritten) {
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
    const listed = notRewritten.find((name) => name === check.section || name === check.part);
    if (held.length > 1) out.push(`Check ${check.number} is in more than one place: ${held.join(', ')}.`);
    if (held.length === 0 && !check.notLocal && listed === undefined) out.push(`Check ${check.number} of docs/FRONTEND_WALK.md is in no file of frontend/tests/walk.`);
    if (held.length > 0 && listed !== undefined) out.push(`Check ${check.number} has its file, and its section ${listed} is still listed as not rewritten in scripts/check-walk.mjs.`);
  }
  return out;
}
