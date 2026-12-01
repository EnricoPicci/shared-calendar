// The whole walk of docs/FRONTEND_WALK.md by one command, `npm run walk -w frontend`: the scripts
// of this folder one after the other, in their order and in each mode (a width and a language),
// then one line per check and mode, the checks of the document that no script recorded, and a
// failing exit when a check is no or a script stopped. It needs the local stack with the API, the
// mailer's invoke and the page running, and makes the walk's state itself, before the first
// script and after the last (README.md of this folder).
//
// `--mail-off` also walks docs/FRONTEND_WALK.md section 6.6, which needs the API restarted with
// e-mail switched off and restarted again afterwards: the runner stops whatever serves port 3000
// and starts `npm run local:api -w backend` itself, in the background, twice.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { report } from './report.mjs';

const DIR = import.meta.dirname;
const REPO = resolve(DIR, '..', '..', '..');
const MAIL_OFF = process.argv.includes('--mail-off');
// `--file 2-sign-in` runs one file of the frame alone, in its modes.
const ONLY_FILE = process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : null;
// The run's tag names what the walk creates (`walk-<tag>-a`, "Walk <tag>"), so that it can be
// told from the seed's; the phone's part has its own.
const TAG = process.env.TAG ?? `k${Date.now().toString(36).slice(-4)}`;
const PHONE_TAG = `${TAG}p`;

const DESK = { tag: TAG, width: 1280 };
const PHONE = { tag: PHONE_TAG, width: 390 };
// Each part: a script, the mode it is counted in, and what it is told. The order is the walk's:
// a script may need what an earlier one left (README.md of this folder).
// The files rewritten on the frame (*.walk.ts, run by vitest in its project `walk`) come first:
// each resets the stack for itself and is run once in each of its modes. Then the scripts of the
// release that still walk the other sections, in their order.
const FILES = [
  // The walk's own ground: the reset leaves what the back end's seed leaves.
  { file: '0-reset', modes: ['1280 en'] },
  { file: '2-sign-in', modes: ['1280 en', '1280 it', '390 en', '390 it'] },
  { file: '3-1-calendars', modes: ['1280 en'] },
  { file: '3-2-week', modes: ['1280 en'] },
  { file: '3-3-busy-elsewhere', modes: ['1280 en'] },
  { file: '3-4-appointments', modes: ['1280 en'] },
  { file: '3-5-mail', modes: ['1280 en'] },
  { file: '3-6-my-details', modes: ['1280 en'] },
  { file: '3-7-assistant', modes: ['1280 en'] },
  { file: '3-8-password', modes: ['1280 en'] },
  { file: '4-1-calendar', modes: ['1280 en'] },
  { file: '4-2-week', modes: ['1280 en'] },
  { file: '4-3-settings', modes: ['1280 en'] },
  { file: '4-4-users', modes: ['1280 en'] },
  { file: '4-5-availability', modes: ['1280 en'] },
  { file: '4-6-capacity', modes: ['1280 en'] },
  { file: '4-7-five-minutes', modes: ['1280 en'] },
  { file: '4-8-mail', modes: ['1280 en'] },
  { file: '4-9-assistant-tools', modes: ['1280 en'] },
  { file: '4-10-details-password', modes: ['1280 en'] },
];
const PARTS = [
  ...FILES.flatMap(({ file, modes }) => modes.map((mode) => ({ file, mode, tag: TAG }))),
  { script: 's5', mode: '1280 en', ...DESK },
  { script: 's6a', mode: '1280 en', ...DESK },
  { script: 's65', mode: '1280 en', ...DESK },
  { script: 's66', mode: '1280 en', ...DESK, env: { STAGE: 'off' }, mailOff: true },
  { script: 's66', mode: '1280 en', ...DESK, env: { STAGE: 'on' } },
  { script: 's67a', mode: '1280 en', ...DESK },
  { script: 's67sweep', mode: '1280 en', ...DESK },
  { script: 's67sweep', mode: '1280 en', ...DESK, env: { PADDED: '1' } },
  { script: 's67c', mode: '1280 en', ...DESK },
  { script: 's390', mode: '390 en', ...PHONE },
  { script: 's390', mode: '390 it', ...PHONE, env: { LANG_: 'it' } },
  { script: 's390', mode: '390 padded', ...PHONE, env: { PADDED: '1' } },
  { script: 's390b', mode: '390 en', ...PHONE },
  { script: 's390b', mode: '390 it', ...PHONE, env: { LANG_: 'it' } },
];

const seconds = (ms) => `${Math.round(ms / 1000)} s`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Whether an address of this machine answers at all, whatever it answers.
async function answers(url) {
  try { await fetch(url, { signal: AbortSignal.timeout(3000) }); return true; } catch { return false; }
}

// Stops whatever listens on port 3000, sets e-mail's stage in backend/env.local.json, starts the
// API again in the background and waits until it answers. Its output goes to a file of the
// machine's temporary folder.
async function restartApi(stage) {
  const began = Date.now();
  const pids = spawnSync('lsof', ['-ti', 'tcp:3000', '-sTCP:LISTEN'], { encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean);
  for (const pid of pids) process.kill(Number(pid), 'SIGINT');
  for (let i = 0; i < 60 && (await answers('http://127.0.0.1:3000/')); i++) await sleep(1000);
  const file = resolve(REPO, 'backend', 'env.local.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/("MAIL_STAGE": )"(on|off)"/g, `$1"${stage}"`));
  const log = resolve(tmpdir(), `shared-calendar-walk-api-${stage}.log`);
  const out = openSync(log, 'w');
  spawn('npm', ['run', 'local:api', '-w', 'backend'], { cwd: REPO, detached: true, stdio: ['ignore', out, out] }).unref();
  for (let i = 0; i < 300 && !(await answers('http://127.0.0.1:3000/')); i++) await sleep(1000);
  if (!(await answers('http://127.0.0.1:3000/'))) throw new Error(`The API did not start again: see ${log}`);
  console.log(`The API restarted with e-mail ${stage} in ${seconds(Date.now() - began)}; its output: ${log}`);
}

// What the run needs, asked once before the first script.
for (const [name, url] of [['the page (npm run dev -w frontend)', 'http://localhost:5173/'], ['the API (npm run local:api -w backend)', 'http://127.0.0.1:3000/'], ['the mailer\'s invoke (npm run local:lambda -w backend)', 'http://127.0.0.1:3001/'], ['cognito-local (npm run local:up -w backend)', 'http://localhost:9229/'], ['the fake mail (npm run local:up -w backend)', 'http://localhost:8025/mails']]) {
  if (!(await answers(url))) { console.error(`Not running: ${name}, at ${url}`); process.exit(2); }
}
if (!process.env.DYNAMODB_PORT) console.log('DYNAMODB_PORT is not set: the scripts that call the back end\'s commands will look for DynamoDB Local on port 8000.');

// The state the walk starts from, made without a restart (frontend/scripts/walk-reset.mjs): it
// runs before the first script, so that a run can follow another run or the journeys, and after
// the last, so that the stack is left as seeded. It stops the run when the state is not right.
function reset(when) {
  const at = Date.now();
  const done = spawnSync(process.execPath, [resolve(DIR, '..', '..', 'scripts', 'walk-reset.mjs')], { cwd: REPO, stdio: 'inherit' });
  console.log(`=== the reset ${when}: ${seconds(Date.now() - at)}`);
  return done.status === 0;
}

if (ONLY_FILE && !FILES.some(({ file }) => file === ONLY_FILE)) { console.error(`No file of the walk is named ${ONLY_FILE}: ${FILES.map(({ file }) => file).join(', ')}.`); process.exit(2); }
mkdirSync(resolve(DIR, 'shots'), { recursive: true });
for (const tag of [TAG, PHONE_TAG]) rmSync(resolve(DIR, `results-${tag}.jsonl`), { force: true });

const began = Date.now();
const stopped = [];
const failedFiles = [];
const times = {};
// A rewritten file resets the stack before itself. The scripts of the release start from one
// reset, made after the last rewritten file: a file leaves what it walked (an account that took
// the language of an Italian run), and the scripts need the state as seeded.
let scriptsBegun = false;
for (const part of PARTS) {
  if (part.mailOff && !MAIL_OFF) continue;
  if (ONLY_FILE && part.file !== ONLY_FILE) continue;
  if (!part.file && !scriptsBegun) {
    if (!reset('before the scripts')) process.exit(2);
    scriptsBegun = true;
  }
  const name = part.file ?? `${part.script}${part.env ? ` (${Object.entries(part.env).map(([k, v]) => `${k}=${v}`).join(' ')})` : ''}`;
  console.log(`\n=== ${name}, ${part.mode}`);
  if (part.mailOff) await restartApi('off');
  const at = Date.now();
  const run = part.file
    ? spawnSync('npx', ['vitest', 'run', '--project', 'walk', `tests/walk/${part.file}.walk.ts`], {
      cwd: resolve(DIR, '..', '..'),
      stdio: 'inherit',
      env: { ...process.env, RUN_WALK: '1', WALK_MODE: part.mode, WALK_TAG: part.tag, WALK_RESULTS: resolve(DIR, `results-${part.tag}.jsonl`) },
    })
    : spawnSync(process.execPath, [resolve(DIR, `${part.script}.mjs`)], {
      cwd: DIR,
      stdio: 'inherit',
      env: { ...process.env, TAG: part.tag, WIDTH: String(part.width), MODE: part.mode, ...part.env },
    });
  if (part.mailOff) await restartApi('on');
  const took = Date.now() - at;
  times[part.mode] = (times[part.mode] ?? 0) + took;
  console.log(`=== ${name}: ${seconds(took)}${run.status === 0 ? '' : `, STOPPED (exit ${run.status ?? run.signal})`}`);
  // A script of the release that ends in failure stopped before its end. A file of the frame
  // that ends in failure has said which check is no, or failed outside a check (its reset, its
  // browser): it is named too.
  if (run.status !== 0) (part.file ? failedFiles : stopped).push(`${name}, ${part.mode}`);
}

const resetAfter = reset('after the walk');

const lines = [TAG, PHONE_TAG].flatMap((tag) => {
  const file = resolve(DIR, `results-${tag}.jsonl`);
  return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
});
const out = report(lines, readFileSync(resolve(REPO, 'docs', 'FRONTEND_WALK.md'), 'utf8'), { mailOff: MAIL_OFF });
// A file run alone leaves most of the document unwalked: only its own lines are printed.
console.log(`\n${ONLY_FILE ? out.text.split('\n\n')[0] : out.text}`);
if (failedFiles.length > 0) console.log(`\nFiles that ended in failure:\n${failedFiles.map((s) => `  ${s}`).join('\n')}`);
if (stopped.length > 0) console.log(`\nScripts that stopped before their end (their later checks are not recorded):\n${stopped.map((s) => `  ${s}`).join('\n')}`);
console.log(`\nTime: ${Object.entries(times).map(([mode, ms]) => `${mode} ${seconds(ms)}`).join(', ')}; the whole run ${seconds(Date.now() - began)}.`);
if (!resetAfter) console.log('\nThe reset after the walk did not leave the state of the seed: see its lines above.');
const failed = out.no > 0 || out.notRun > 0 || stopped.length > 0 || failedFiles.length > 0 || !resetAfter;
console.log(failed ? `\nNOT GREEN: ${out.no} no, ${out.notRun} not run, ${failedFiles.length} file(s) failed, ${stopped.length} script(s) stopped.` : `\nGreen: ${out.yes} yes, ${out.notToday} not walked today by their text, ${out.missing} of the document's checks not recorded.`);
process.exit(failed ? 1 : 0);
