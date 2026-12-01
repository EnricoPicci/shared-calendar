// The report of a run of the walk: from the lines the scripts recorded and the text of
// docs/FRONTEND_WALK.md, one line per check and mode with the last result winning, and the
// document's checks that no line records. No file, no clock: run.mjs reads and prints.

// The numbers of the document's checks, in its order: every line that starts a check ("12. ",
// "4a. ").
export function documentChecks(markdown) {
  return [...markdown.matchAll(/^(\d+[a-z]?)\. /gm)].map((m) => m[1]);
}

// The document's check a recorded name belongs to: "176@1280", "1 it", "202 (n)" and "277 admin"
// are checks 176, 1, 202 and 277. A name that starts with "390 " is the look of every screen at
// the phone's width, and "console" a file's last look at the console: no numbered check, null.
export function checkOf(name) {
  if (/^390 /.test(name)) return null;
  return /^(\d+[a-z]?)/.exec(name)?.[1] ?? null;
}

// The checks written for a phone's width that the scripts walk at the desktop's only.
export const PHONE_AT_DESKTOP = ['12', '52', '176', '191', '198'];
// The checks of docs/FRONTEND_WALK.md section 6.6, walked only when the run restarts the API.
export const MAIL_OFF_CHECKS = ['257', '258', '259', '260'];

// A line's result in a word: yes, no, not walked today by its text (null), or not run because an
// earlier check of its file failed.
const word = (ok) => (ok === null ? '---' : ok === 'not run' ? 'not run' : ok ? 'yes' : 'NO ');

export function report(lines, markdown, { mailOff = false } = {}) {
  // The last line of a name in a mode wins: a script that looks twice has said its last word.
  const last = new Map();
  for (const line of lines) {
    const key = `${line.n}|${line.mode}`;
    last.delete(key);
    last.set(key, line);
  }
  const results = [...last.values()];
  const checks = documentChecks(markdown);
  const order = new Map(checks.map((n, i) => [n, i]));
  const place = (line) => order.get(checkOf(line.n)) ?? checks.length;
  results.sort((a, b) => place(a) - place(b) || a.n.localeCompare(b.n) || a.mode.localeCompare(b.mode));

  const recorded = new Set(results.map((line) => checkOf(line.n)).filter(Boolean));
  const missing = checks.filter((n) => !recorded.has(n) && (mailOff || !MAIL_OFF_CHECKS.includes(n)));
  const unknown = results.filter((line) => checkOf(line.n) !== null && !order.has(checkOf(line.n)));
  const no = results.filter((line) => line.ok === false);
  const notRun = results.filter((line) => line.ok === 'not run');

  const text = [
    'Each check, in each mode it was walked in:',
    ...results.map((line) => `  ${word(line.ok)} ${line.n.padEnd(16)} ${line.mode.padEnd(11)}${line.ok === true ? '' : ` ${line.note}`}`),
    '',
    `Checks of docs/FRONTEND_WALK.md that no script recorded: ${missing.length > 0 ? missing.join(', ') : 'none'}.`,
    ...(mailOff ? [] : [`Not walked because the run was not asked to restart the API (--mail-off): ${MAIL_OFF_CHECKS.join(', ')}.`]),
    `Written for a phone's width and walked at 1280 only: ${PHONE_AT_DESKTOP.join(', ')}.`,
    ...(unknown.length > 0 ? [`Recorded under a number the document does not have: ${unknown.map((line) => line.n).join(', ')}.`] : []),
    ...(no.length > 0 ? ['', 'No:', ...no.map((line) => `  ${line.n} (${line.mode}): ${line.note}`)] : []),
    ...(notRun.length > 0 ? ['', `Not run, after a check of their file that failed: ${notRun.map((line) => `${line.n} (${line.mode})`).join(', ')}.`] : []),
  ].join('\n');
  return {
    text,
    yes: results.filter((line) => line.ok === true).length,
    no: no.length,
    notRun: notRun.length,
    notToday: results.filter((line) => line.ok === null).length,
    missing: missing.length,
  };
}
