// `npm run check`: the checks a change needs before its commit (docs/TEST_LEVELS_PLAN.md section
// 4.2), chosen from the files it touches by the table of scripts/change-kinds.mjs.
//
//   npm run check                    the work not yet committed, new files included
//   npm run check -- <commit>        the work since that commit
//   npm run check -- <a>..<b>        the files changed between two commits
//   npm run check -- --plan          says each file's kind and the checks, and runs nothing
//
// It prints each file's kind and each check with the kind that asked for it, then runs the
// checks in order and stops at the first failure. It starts nothing: when a check needs the
// local stack or the page and they do not answer, it stops before running anything and names
// the commands. It runs one thing at a time, so two checks never share the stack at once. It
// writes no stamp: the deploy asks for its own proof.
import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CHECKS, KINDS, checksOf, dependenciesChanged, kindOf, parseRaw } from './change-kinds.mjs';
import { askOfChange, partsOf } from '../frontend/tests/walk/levels.mjs';

const REPO = resolve(import.meta.dirname, '..');
const ARGS = process.argv.slice(2);
const PLAN_ONLY = ARGS.includes('--plan');
const BASE = ARGS.find((word) => !word.startsWith('--')) ?? 'HEAD';
const RANGE = BASE.includes('..');

const stop = (message) => { console.error(`check: ${message}`); process.exit(2); };

function git(...args) {
  const done = spawnSync('git', args, { cwd: REPO, encoding: 'utf8' });
  if (done.status !== 0) stop(`git ${args.join(' ')} failed: ${done.stderr.trim()}`);
  return done.stdout;
}

const exists = (path) => { try { lstatSync(resolve(REPO, path)); return true; } catch { return false; } };

// The change: git's list with renames off, and against one commit the files git does not know
// yet, each with whether it is a symbolic link.
const tracked = parseRaw(git('diff', '--raw', '--no-renames', BASE));
const untracked = RANGE ? [] : git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)
  .map((path) => ({ path, symlink: lstatSync(resolve(REPO, path)).isSymbolicLink() }));
// A package.json is a change of the dependencies only when they changed: its text at the base and
// now (at the end of the range, or on disk).
const [FROM, TO] = RANGE ? BASE.split('..') : [BASE, null];
function textAt(commit, path) {
  if (commit === null) { try { return readFileSync(resolve(REPO, path), 'utf8'); } catch { return null; } }
  const done = spawnSync('git', ['show', `${commit || 'HEAD'}:${path}`], { cwd: REPO, encoding: 'utf8' });
  return done.status === 0 ? done.stdout : null;
}
const changes = [...tracked, ...untracked].sort((a, b) => a.path.localeCompare(b.path)).map((change) =>
  /(^|\/)package\.json$/.test(change.path) && !dependenciesChanged(textAt(FROM, change.path), textAt(TO, change.path))
    ? { ...change, scriptsOnly: true } : change);

console.log(`The files changed (${RANGE ? BASE : `since ${BASE}`}), and their kind:`);
for (const change of changes) console.log(`  ${change.path}: ${kindOf(change)}${change.symlink ? ' (a symbolic link)' : ''}`);
if (changes.length === 0) { console.log('  none\nNothing to check.'); process.exit(0); }

const checks = checksOf(changes, RANGE ? () => true : exists);
// The walk the files ask for, by the walk's own table: none means no walk and no stack for it.
const walkParts = partsOf(askOfChange(changes.map(({ path }) => path)).asks);
const todo = checks.filter(({ check }) => check !== 'walk' || walkParts.length > 0);
const filesOf = ({ files }) => (files === undefined ? '' : files === 'all' ? ': every file' : `: ${files.map((path) => path.split('/').pop()).join(', ')}`);

console.log('\nThe checks:');
for (const item of checks) {
  const skipped = !todo.includes(item);
  console.log(`  ${CHECKS[item.check].name}${filesOf(item)}${skipped ? ': nothing to walk' : ''} (${KINDS[item.kind].split(':')[0]})`);
}
if (PLAN_ONLY) process.exit(0);

// What must answer, asked before the first check, so that nothing runs half.
const PORT = process.env.DYNAMODB_PORT ?? '8000';
const NEEDS = {
  api: [
    ['DynamoDB Local (DYNAMODB_PORT=<port> npm run local:up -w backend)', `http://localhost:${PORT}/`],
    ['cognito-local (npm run local:up -w backend)', 'http://localhost:9229/'],
    ['the API (npm run local:api -w backend)', 'http://127.0.0.1:3000/'],
  ],
  lambda: [['the mailer\'s invoke (npm run local:lambda -w backend)', 'http://127.0.0.1:3001/']],
  page: [['the page (npm run dev -w frontend)', 'http://localhost:5173/']],
};
async function answers(url) {
  try { await fetch(url, { signal: AbortSignal.timeout(3000) }); return true; } catch { return false; }
}
const needed = [...new Set(todo.flatMap(({ check }) => CHECKS[check].stack))].flatMap((name) => NEEDS[name]);
const missing = [];
for (const [name, url] of needed) if (!(await answers(url))) missing.push(`  ${name}, at ${url}`);
if (missing.length > 0) stop(`these checks need what does not answer (start it, or ask whoever runs it):\n${missing.join('\n')}\nNothing was run.`);

function run(command, cwd = REPO, env = {}) {
  console.log(`\n==> ${command.join(' ')}${cwd === REPO ? '' : ` (in ${cwd.slice(REPO.length + 1)})`}`);
  const done = spawnSync(command[0], command.slice(1), { cwd, stdio: 'inherit', env: { ...process.env, ...env } });
  if (done.status !== 0) { console.error(`\ncheck FAILED: ${command.join(' ')}`); process.exit(1); }
}

const journeys = (workspace, files) => {
  const names = files === 'all' ? [] : files.map((path) => path.replace(`${workspace}/`, ''));
  run(['npm', 'run', 'test:integration', '-w', workspace, ...(names.length > 0 ? ['--', ...names] : [])], REPO, { RUN_INTEGRATION: '1' });
};

for (const item of todo) {
  if (item.check === 'templates') {
    run(['sam', 'validate', '--lint'], resolve(REPO, 'backend'));
    run(['sam', 'validate', '--lint'], resolve(REPO, 'frontend'));
  } else if (item.check === 'backendJourneys') journeys('backend', item.files);
  else if (item.check === 'frontendJourneys') journeys('frontend', item.files);
  else if (item.check === 'walk') run(['npm', 'run', 'walk', '-w', 'frontend', '--', '--changed', BASE]);
  else run(CHECKS[item.check].command);
}
console.log('\ncheck PASSED.');
