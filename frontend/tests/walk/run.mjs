// The walk of docs/FRONTEND_WALK.md by one command, `npm run walk -w frontend`: the files of this
// folder (*.walk.ts, run by vitest in its project `walk`) one after the other, each in each of
// its modes (a width and a language), then one line per check and mode, the checks of the
// document that no file recorded, and a failing exit when a check is no or a file failed. It
// needs the local stack with the API, the mailer's invoke and the page running; each file makes
// the walk's state itself before its first check, and the runner makes it once more after the
// last file, so that the stack is left as seeded (README.md of this folder).
//
// With no argument it walks every file in every mode. What follows `--` chooses less or more
// (levels.mjs holds what each walks):
//   screen <name> [<name>…]   the sections of those screens, and the look of every screen at 390
//   texts                     section 2 and section 6.7, in every language and at both widths
//   english                   every section in English, section 6.7 as it is written
//   release                   every file in every mode, section 6.6 included
//   --changed [<commit>]      what the files changed since that commit ask for (HEAD when none
//                             is named: the work not yet committed); `a..b` asks for the files
//                             changed between two commits
//   --plan                    says what would be walked, and walks nothing
//   --file <name>             one file alone, in its modes
//   --mail-off                also walks docs/FRONTEND_WALK.md section 6.6 where it belongs to
//                             what was asked. Its file (`6-6-mail-off.walk.ts`) stops whatever
//                             serves port 3000 and starts `npm run local:api -w backend` itself,
//                             in the background, twice. `release` implies it.
//
// A green run of `release`, or of `--changed <one commit>`, on a tree clean at its start and at
// its end writes the stamp `frontend/.walk-ok` (stamp.mjs), which a release of the page asks for
// (docs/TEST_LEVELS_PLAN.md section 4.3); every other run only removes an older one.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { askOfChange, FILES, nameOf, partsOf, SCREENS } from './levels.mjs';
import { report } from './report.mjs';
import { stampBaseOf, stampLine } from './stamp.mjs';

const DIR = import.meta.dirname;
const REPO = resolve(DIR, '..', '..', '..');
const ARGS = process.argv.slice(2);
const stop = (message) => { console.error(message); process.exit(2); };
// The words after an argument, up to the next one that starts with `--`.
function wordsAfter(name) {
  const at = ARGS.indexOf(name);
  if (at < 0) return null;
  const rest = ARGS.slice(at + 1);
  const end = rest.findIndex((word) => word.startsWith('--'));
  return end < 0 ? rest : rest.slice(0, end);
}
const PLAN_ONLY = ARGS.includes('--plan');
const ONLY_FILE = wordsAfter('--file')?.[0] ?? null;
// The run's tag names what the walk creates (`walk-<tag>-a`, "Walk <tag>"), so that it can be
// told from the seed's.
const TAG = process.env.TAG ?? `k${Date.now().toString(36).slice(-4)}`;

// The files git names, one a line.
function git(...args) {
  const done = spawnSync('git', args, { cwd: REPO, encoding: 'utf8' });
  if (done.status !== 0) stop(`git ${args.join(' ')} failed: ${done.stderr.trim()}`);
  return done.stdout.split('\n').filter(Boolean);
}

// What was asked: one of the levels, a file, or what a change asks for.
function asked() {
  const level = ARGS.find((word) => ['screen', 'texts', 'english', 'release'].includes(word));
  if (ONLY_FILE !== null) {
    if (!FILES.some(({ file }) => file === ONLY_FILE)) stop(`No file of the walk is named ${ONLY_FILE}: ${FILES.map(({ file }) => file).join(', ')}.`);
    return { files: [ONLY_FILE] };
  }
  const since = wordsAfter('--changed');
  if (since !== null) {
    const base = since[0] ?? 'HEAD';
    // Between two commits git's own list is the answer; against one commit the files not yet
    // known to git are part of the work too. Renames off: a moved file is its old path and its
    // new one, so a move cannot hide the folder it left.
    const diff = () => git('diff', '--name-only', '--no-renames', base);
    const paths = base.includes('..') ? diff() : [...new Set([...diff(), ...git('ls-files', '--others', '--exclude-standard')])].sort();
    const change = askOfChange(paths);
    console.log(`The files changed (${base.includes('..') ? base : `since ${base}`}), and what each asks for:`);
    for (const line of change.lines) console.log(`  ${line.path}: ${line.why}`);
    if (paths.length === 0) console.log('  none');
    if (change.backend) console.log('\nThe back end changed. Its files choose no walk: when the change alters a route\'s answer that a screen shows, walk that screen too (-- screen <name>).');
    return change.asks;
  }
  if (level === 'screen') {
    const names = wordsAfter('screen');
    const unknown = names.filter((name) => !SCREENS[name]);
    if (names.length === 0 || unknown.length > 0) stop(`${names.length === 0 ? 'No screen is named' : `No screen is named ${unknown.join(', ')}`}: ${Object.keys(SCREENS).join(', ')}.`);
    return { screens: names };
  }
  if (level) return { [level]: true };
  return { whole: true };
}

const ASKS = asked();

// The stamp this run may leave, and what it must find unchanged at its end. An older stamp goes
// first, so that a failed run never leaves one.
const STAMP = resolve(REPO, 'frontend', '.walk-ok');
const since = wordsAfter('--changed');
const stampKind = stampBaseOf({ release: ASKS.release === true, changedSince: since === null ? null : (since[0] ?? 'HEAD'), onlyFile: ONLY_FILE });
const STAMP_BASE = stampKind === 'changed' ? git('rev-parse', `${since[0] ?? 'HEAD'}^{commit}`)[0] : stampKind;
const headNow = () => git('rev-parse', 'HEAD')[0];
const cleanNow = () => git('status', '--porcelain').length === 0;
const HEAD_BEFORE = headNow();
const CLEAN_BEFORE = cleanNow();
if (!PLAN_ONLY) rmSync(STAMP, { force: true });
function leaveStamp(green) {
  const line = stampLine({ green, base: STAMP_BASE, headBefore: HEAD_BEFORE, headAfter: headNow(), cleanBefore: CLEAN_BEFORE, cleanAfter: cleanNow(), seconds: Math.floor(Date.now() / 1000) });
  if (line !== null) {
    writeFileSync(STAMP, `${line}\n`);
    console.log(`\nStamp written: frontend/.walk-ok (${STAMP_BASE === 'release' ? 'the release\'s walk' : `the change since ${STAMP_BASE.slice(0, 12)}`}, commit ${HEAD_BEFORE.slice(0, 12)}).`);
  } else if (green && STAMP_BASE !== null) {
    console.log('\nNo stamp: the tree was not clean (git status) at the start or at the end, or HEAD moved. A release asks for a stamp of a committed change.');
  }
}
// A walk that covers the whole document says which checks no file recorded; a shorter one prints
// its own lines alone.
const WHOLE = ASKS.whole === true || ASKS.release === true || ASKS.english === true;
const MAIL_OFF = ARGS.includes('--mail-off') || ASKS.release === true;
const PARTS = partsOf(ASKS);
const WALKED = PARTS.filter((part) => MAIL_OFF || !part.mailOff);
const LEFT_MAIL_OFF = PARTS.length > WALKED.length;

console.log(`\nAsked: ${nameOf(ASKS)}.`);
if (PARTS.length === 0) { console.log('Nothing to walk.'); if (!PLAN_ONLY) leaveStamp(true); process.exit(0); }
const modesOf = (file) => WALKED.filter((part) => part.file === file).map(({ mode }) => mode).join(', ');
console.log(`${WALKED.length} runs:\n${[...new Set(WALKED.map(({ file }) => file))].map((file) => `  ${file}: ${modesOf(file)}`).join('\n')}`);
if (LEFT_MAIL_OFF) console.log('Section 6.6 (checks 257 to 260) belongs to this walk and is left out: it restarts the API twice, and is walked with --mail-off.');
if (PLAN_ONLY) process.exit(0);

const seconds = (ms) => `${Math.round(ms / 1000)} s`;

// Whether an address of this machine answers at all, whatever it answers.
async function answers(url) {
  try { await fetch(url, { signal: AbortSignal.timeout(3000) }); return true; } catch { return false; }
}

// What the run needs, asked once before the first script.
for (const [name, url] of [['the page (npm run dev -w frontend)', 'http://localhost:5173/'], ['the API (npm run local:api -w backend)', 'http://127.0.0.1:3000/'], ['the mailer\'s invoke (npm run local:lambda -w backend)', 'http://127.0.0.1:3001/'], ['cognito-local (npm run local:up -w backend)', 'http://localhost:9229/'], ['the fake mail (npm run local:up -w backend)', 'http://localhost:8025/mails']]) {
  if (!(await answers(url))) { console.error(`Not running: ${name}, at ${url}`); process.exit(2); }
}
if (!process.env.DYNAMODB_PORT) console.log('DYNAMODB_PORT is not set: the scripts that call the back end\'s commands will look for DynamoDB Local on port 8000.');

// The state docs/FRONTEND_WALK.md section 1 asks for, made without a restart
// (frontend/scripts/walk-reset.mjs): every file makes it before its first check, and the runner
// once more after the last file, so that the stack is left as seeded.
function reset(when) {
  const at = Date.now();
  const done = spawnSync(process.execPath, [resolve(DIR, '..', '..', 'scripts', 'walk-reset.mjs')], { cwd: REPO, stdio: 'inherit' });
  console.log(`=== the reset ${when}: ${seconds(Date.now() - at)}`);
  return done.status === 0;
}

mkdirSync(resolve(DIR, 'shots'), { recursive: true });
const RESULTS = resolve(DIR, `results-${TAG}.jsonl`);
rmSync(RESULTS, { force: true });

const began = Date.now();
const failedFiles = [];
const times = {};
for (const part of WALKED) {
  console.log(`\n=== ${part.file}, ${part.mode}`);
  const at = Date.now();
  const run = spawnSync('npx', ['vitest', 'run', '--project', 'walk', `tests/walk/${part.file}.walk.ts`], {
    cwd: resolve(DIR, '..', '..'),
    stdio: 'inherit',
    env: { ...process.env, RUN_WALK: '1', WALK_MODE: part.mode, WALK_TAG: TAG, WALK_RESULTS: RESULTS },
  });
  const took = Date.now() - at;
  times[part.mode] = (times[part.mode] ?? 0) + took;
  console.log(`=== ${part.file}: ${seconds(took)}${run.status === 0 ? '' : `, FAILED (exit ${run.status ?? run.signal})`}`);
  // A file that ends in failure has said which check is no, or failed outside a check (its
  // reset, its browser): it is named at the end.
  if (run.status !== 0) failedFiles.push(`${part.file}, ${part.mode}`);
}

const resetAfter = reset('after the walk');

const lines = existsSync(RESULTS) ? readFileSync(RESULTS, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
const out = report(lines, readFileSync(resolve(REPO, 'docs', 'FRONTEND_WALK.md'), 'utf8'), { mailOff: MAIL_OFF });
// A walk shorter than the document leaves most of it unwalked: only its own lines are printed.
console.log(`\n${WHOLE ? out.text : out.text.split('\n\n')[0]}`);
if (LEFT_MAIL_OFF) console.log('\nSection 6.6 (checks 257 to 260) belongs to this walk and was not walked: add --mail-off.');
if (failedFiles.length > 0) console.log(`\nFiles that ended in failure:\n${failedFiles.map((name) => `  ${name}`).join('\n')}`);
console.log(`\nTime: ${Object.entries(times).map(([mode, ms]) => `${mode} ${seconds(ms)}`).join(', ')}; the whole run ${seconds(Date.now() - began)}.`);
if (!resetAfter) console.log('\nThe reset after the walk did not leave the state of the seed: see its lines above.');
const failed = out.no > 0 || out.notRun > 0 || failedFiles.length > 0 || !resetAfter;
console.log(failed ? `\nNOT GREEN: ${out.no} no, ${out.notRun} not run, ${failedFiles.length} file(s) failed.` : `\nGreen (${nameOf(ASKS)}): ${out.yes} yes, ${out.notToday} not walked today by their text${WHOLE ? `, ${out.missing} of the document's checks not recorded` : ''}.`);
leaveStamp(!failed);
process.exit(failed ? 1 : 0);
