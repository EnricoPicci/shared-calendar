// What the deploy scripts ask of the table of scripts/change-kinds.mjs, through git
// (docs/TEST_LEVELS_PLAN.md section 4.3). Run from anywhere inside the repository:
//
//   node scripts/lane.mjs stamp <commit>
//
// says whether a stamp written on <commit> holds for HEAD: <commit> is HEAD, or an ancestor of
// it whose change up to HEAD deploys nothing (documents and tests alone, renames off). It prints
// `ok`, or one line saying why not, and exits 0 or 1.
//
//   node scripts/lane.mjs page
//
// the lane of a release of the page, one line: `fast <tag> <commit> -` when HEAD descends from
// the latest release `<tag>` (`vX.Y.0`, at <commit>) and changes since it only documents, tests
// and the screens' files; else `full <tag|-> <commit|-> <the reason in words>`.
//
//   node scripts/lane.mjs patch-tag
//
// the tag of a release of the page by the fast lane: the next `vX.Y.Z` after the baseline.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { baselineOf, firstDeployed, nextPatchTag, pageLaneOf, parseRaw } from './change-kinds.mjs';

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

const TAGS = () => git('tag', '--list', 'v*').out.split('\n').filter(Boolean);

function page() {
  const tag = baselineOf(TAGS());
  if (tag === null) return 'full - - no release tag vX.Y.0 in this clone (git fetch --tags).';
  const commit = git('rev-parse', `${tag}^{commit}`).out;
  if (!git('merge-base', '--is-ancestor', commit, 'HEAD').ok) return `full ${tag} ${commit} HEAD does not descend from ${tag}, the latest release.`;
  const lane = pageLaneOf(parseRaw(git('diff', '--raw', '--no-renames', commit, 'HEAD').out));
  return lane.lane === 'fast' ? `fast ${tag} ${commit} -` : `full ${tag} ${commit} ${lane.path} changed since ${tag} and is outside the fast lane.`;
}

if (command === 'stamp' && rest.length === 1) {
  const why = stamp(rest[0]);
  console.log(why ?? 'ok');
  process.exit(why === null ? 0 : 1);
}
if (command === 'page' && rest.length === 0) {
  console.log(page());
  process.exit(0);
}
if (command === 'patch-tag' && rest.length === 0) {
  const tag = baselineOf(TAGS());
  if (tag === null) { console.error('No release tag vX.Y.0 in this clone.'); process.exit(1); }
  console.log(nextPatchTag(TAGS(), tag));
  process.exit(0);
}
console.error('Usage: node scripts/lane.mjs stamp <commit> | page | patch-tag');
process.exit(2);
