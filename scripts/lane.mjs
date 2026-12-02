// What the deploy scripts ask of the table of scripts/change-kinds.mjs, through git
// (docs/TEST_LEVELS_PLAN.md section 4.3). Run from anywhere inside the repository:
//
//   node scripts/lane.mjs stamp <commit>
//
// says whether a stamp written on <commit> holds for HEAD: <commit> is HEAD, or an ancestor of
// it whose change up to HEAD deploys nothing (documents and tests alone, renames off). It prints
// `ok`, or one line saying why not, and exits 0 or 1.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { firstDeployed, parseRaw } from './change-kinds.mjs';

const REPO = resolve(import.meta.dirname, '..');
const [command, ...rest] = process.argv.slice(2);

function git(...args) {
  const done = spawnSync('git', args, { cwd: REPO, encoding: 'utf8' });
  return { ok: done.status === 0, out: done.stdout.trim() };
}

function stamp(commit) {
  const head = git('rev-parse', 'HEAD').out;
  if (commit === head) return null;
  if (!git('merge-base', '--is-ancestor', commit, 'HEAD').ok) return `its commit ${commit.slice(0, 12)} is not an ancestor of HEAD ${head.slice(0, 12)}.`;
  const path = firstDeployed(parseRaw(git('diff', '--raw', '--no-renames', commit, 'HEAD').out));
  return path === null ? null : `HEAD ${head.slice(0, 12)} changes ${path} since its commit ${commit.slice(0, 12)}, and that file is neither a document nor a test.`;
}

if (command === 'stamp' && rest.length === 1) {
  const why = stamp(rest[0]);
  console.log(why ?? 'ok');
  process.exit(why === null ? 0 : 1);
}
console.error('Usage: node scripts/lane.mjs stamp <commit>');
process.exit(2);
