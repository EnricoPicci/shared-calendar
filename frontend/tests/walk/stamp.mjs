// The walk's stamp, `frontend/.walk-ok`, which a release of the page asks for
// (docs/TEST_LEVELS_PLAN.md section 4.3): one line, `<commit> <epoch seconds> clean <base>`, where
// <base> is the commit the change was walked against (`-- --changed <tag>`) or `release` (the
// whole walk). run.mjs writes it; scripts/deploy-gate.sh reads it. Data and functions alone.

// What a run asked, as the base its stamp would name: `release` for the release's walk, the
// commit for `--changed <one commit>`, null for anything else (a screen, the texts, one file, a
// range of two commits), which writes no stamp.
export function stampBaseOf({ release, changedSince, onlyFile }) {
  if (onlyFile !== null) return null;
  if (release) return 'release';
  if (changedSince !== null && !changedSince.includes('..')) return 'changed';
  return null;
}

// The stamp's line, or null when the run may not leave one: it was not green, it asked for no
// base, the tree was not clean at its start and at its end (a stamp proves a commit, and files
// git does not know are not in it), or HEAD moved while it ran.
export function stampLine({ green, base, headBefore, headAfter, cleanBefore, cleanAfter, seconds }) {
  if (!green || base === null || !cleanBefore || !cleanAfter || headBefore !== headAfter) return null;
  return `${headAfter} ${seconds} clean ${base}`;
}
