import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

// The reset every file of the walk starts with (frontend/scripts/walk-reset.mjs) writes the six
// people and the two calendars itself, from frontend/scripts/walk-seed.mjs, where
// backend/scripts/local-seed.sh takes half a minute. Here the two are held together: the stack
// after the reset is, item by item and account by account, the stack after the same reset made
// with the seed itself. No check of docs/FRONTEND_WALK.md: it is the walk's own ground.

const REPO = resolve(import.meta.dirname, '..', '..', '..');

function resetAndWrite(file: string, bySeed: boolean): void {
  const args = [resolve(REPO, 'frontend', 'scripts', 'walk-reset.mjs'), ...(bySeed ? ['--seed'] : []), '--write', file];
  const done = spawnSync(process.execPath, args, { cwd: REPO, encoding: 'utf8' });
  if (done.status !== 0) throw new Error(`The reset failed:\n${done.stdout}\n${done.stderr}`);
}

describe('the walk\'s reset', () => {
  it('leaves what the back end\'s seed leaves', () => {
    const folder = mkdtempSync(resolve(tmpdir(), 'walk-reset-'));
    const bySeed = resolve(folder, 'by-the-seed.txt');
    const byReset = resolve(folder, 'by-the-reset.txt');
    resetAndWrite(bySeed, true);
    resetAndWrite(byReset, false);
    const lines = readFileSync(byReset, 'utf8').split('\n');
    expect(lines.length).toBeGreaterThan(60);
    expect(lines).toEqual(readFileSync(bySeed, 'utf8').split('\n'));
  }, 180_000);
});
