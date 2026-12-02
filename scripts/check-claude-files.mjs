// Part of `npm run lint`: the root CLAUDE.md stays under 200 lines, as its own section
// "Changing these files" asks, since every session reads it whole. Run from the repository's
// root; prints the problem and exits 1 if there is one.
import { readFileSync } from 'node:fs';

const LIMIT = 200;
const lines = readFileSync('CLAUDE.md', 'utf8').replace(/\n$/, '').split('\n').length;
if (lines >= LIMIT) {
  console.error(`CLAUDE.md: ${lines} lines; it must stay under ${LIMIT} (its section "Changing these files": move what concerns one package or some files out).`);
  process.exit(1);
}
