// The whole walk of docs/FRONTEND_WALK.md by one command, `npm run walk -w frontend`: the files of
// this folder (*.walk.ts, run by vitest in its project `walk`) one after the other, each in each
// of its modes (a width and a language), then one line per check and mode, the checks of the
// document that no file recorded, and a failing exit when a check is no or a file failed. It
// needs the local stack with the API, the mailer's invoke and the page running; each file makes
// the walk's state itself before its first check, and the runner makes it once more after the
// last file, so that the stack is left as seeded (README.md of this folder).
//
// `--mail-off` also walks docs/FRONTEND_WALK.md section 6.6, which needs the API restarted with
// e-mail switched off and restarted again afterwards: its file (`6-6-mail-off.walk.ts`) stops
// whatever serves port 3000 and starts `npm run local:api -w backend` itself, in the background,
// twice.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { report } from './report.mjs';

const DIR = import.meta.dirname;
const REPO = resolve(DIR, '..', '..', '..');
const MAIL_OFF = process.argv.includes('--mail-off');
// `--file 2-sign-in` runs one file of the frame alone, in its modes.
const ONLY_FILE = process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : null;
// The run's tag names what the walk creates (`walk-<tag>-a`, "Walk <tag>"), so that it can be
// told from the seed's.
const TAG = process.env.TAG ?? `k${Date.now().toString(36).slice(-4)}`;

// Each file with the modes it is walked in. A file whose section holds a check written for a
// phone's width is walked at 390 too, whole: its checks ask of the layout what the width of the
// run allows (support/layout.ts).
const DESK = ['1280 en'];
const BOTH_WIDTHS = ['1280 en', '390 en'];
const FILES = [
  // The walk's own ground: the reset leaves what the back end's seed leaves.
  { file: '0-reset', modes: DESK },
  { file: '2-sign-in', modes: ['1280 en', '1280 it', '390 en', '390 it'] },
  { file: '3-1-calendars', modes: DESK },
  { file: '3-2-week', modes: BOTH_WIDTHS },
  { file: '3-3-busy-elsewhere', modes: DESK },
  { file: '3-4-appointments', modes: DESK },
  { file: '3-5-mail', modes: BOTH_WIDTHS },
  { file: '3-6-my-details', modes: DESK },
  { file: '3-7-assistant', modes: DESK },
  { file: '3-8-password', modes: DESK },
  { file: '4-1-calendar', modes: DESK },
  { file: '4-2-week', modes: DESK },
  { file: '4-3-settings', modes: BOTH_WIDTHS },
  { file: '4-4-users', modes: BOTH_WIDTHS },
  { file: '4-5-availability', modes: DESK },
  { file: '4-6-capacity', modes: BOTH_WIDTHS },
  { file: '4-7-five-minutes', modes: BOTH_WIDTHS },
  { file: '4-8-mail', modes: BOTH_WIDTHS },
  { file: '4-9-assistant-tools', modes: DESK },
  { file: '4-10-details-password', modes: DESK },
  { file: '5-super-user', modes: BOTH_WIDTHS },
  { file: '6-1-choose-password', modes: BOTH_WIDTHS },
  { file: '6-2-your-details', modes: BOTH_WIDTHS },
  { file: '6-3-invitations', modes: DESK },
  { file: '6-4-leave', modes: DESK },
  { file: '6-5-one-after-another', modes: DESK },
  // Walked only with `--mail-off`: the file restarts the API itself, twice.
  { file: '6-6-mail-off', modes: DESK, mailOff: true },
  // The two languages themselves: the file starts in a browser in English and walks in Italian.
  { file: '6-7-languages', modes: ['1280 it'] },
  // Every screen and its dialogs, looked at in each language and at each width.
  { file: '6-7-every-screen', modes: ['1280 en', '1280 it', '1280 padded', '390 en', '390 it', '390 padded'] },
];
const PARTS = FILES.flatMap(({ file, modes, mailOff }) => modes.map((mode) => ({ file, mode, mailOff })));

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

if (ONLY_FILE && !FILES.some(({ file }) => file === ONLY_FILE)) { console.error(`No file of the walk is named ${ONLY_FILE}: ${FILES.map(({ file }) => file).join(', ')}.`); process.exit(2); }
mkdirSync(resolve(DIR, 'shots'), { recursive: true });
const RESULTS = resolve(DIR, `results-${TAG}.jsonl`);
rmSync(RESULTS, { force: true });

const began = Date.now();
const failedFiles = [];
const times = {};
for (const part of PARTS) {
  if (part.mailOff && !MAIL_OFF) continue;
  if (ONLY_FILE && part.file !== ONLY_FILE) continue;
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
// A file run alone leaves most of the document unwalked: only its own lines are printed.
console.log(`\n${ONLY_FILE ? out.text.split('\n\n')[0] : out.text}`);
if (failedFiles.length > 0) console.log(`\nFiles that ended in failure:\n${failedFiles.map((name) => `  ${name}`).join('\n')}`);
console.log(`\nTime: ${Object.entries(times).map(([mode, ms]) => `${mode} ${seconds(ms)}`).join(', ')}; the whole run ${seconds(Date.now() - began)}.`);
if (!resetAfter) console.log('\nThe reset after the walk did not leave the state of the seed: see its lines above.');
const failed = out.no > 0 || out.notRun > 0 || failedFiles.length > 0 || !resetAfter;
console.log(failed ? `\nNOT GREEN: ${out.no} no, ${out.notRun} not run, ${failedFiles.length} file(s) failed.` : `\nGreen: ${out.yes} yes, ${out.notToday} not walked today by their text, ${out.missing} of the document's checks not recorded.`);
process.exit(failed ? 1 : 0);
