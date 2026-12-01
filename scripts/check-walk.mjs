// Part of `npm run lint`: docs/FRONTEND_WALK.md and the files that walk it stay together. Every
// check of the document has one place in frontend/tests/walk/*.walk.ts and no file holds a check
// the document lacks; a check marked [K] holds no click; a section's file holds no selector, no
// fixed sleep and no swallowed wait; a check marked [T] names tests that are there; and the
// tables that choose a walk for a change (frontend/tests/walk/levels.mjs) name every file of the
// walk and of the page. The rules themselves are in walk-rules.mjs. Run from the repository's
// root; prints one line a problem and exits 1 if there is one.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as levels from '../frontend/tests/walk/levels.mjs';
import { levelProblems, markProblems, problems } from './walk-rules.mjs';

const FOLDER = 'frontend/tests/walk';
const names = readdirSync(FOLDER).filter((name) => name.endsWith('.walk.ts'));
const files = Object.fromEntries(names.map((name) => [`${FOLDER}/${name}`, readFileSync(`${FOLDER}/${name}`, 'utf8')]));
const markdown = readFileSync('docs/FRONTEND_WALK.md', 'utf8');
const sources = ['views', 'logic', 'services'].flatMap((folder) =>
  readdirSync(`frontend/src/${folder}`).filter((name) => name.endsWith('.ts')).map((name) => `${folder}/${name}`));
const found = [
  ...problems(markdown, files),
  ...markProblems(markdown, (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null)),
  ...levelProblems(levels, names.map((name) => name.slice(0, -'.walk.ts'.length)), sources),
];
for (const line of found) console.error(`check-walk: ${line}`);
process.exit(found.length > 0 ? 1 : 0);
