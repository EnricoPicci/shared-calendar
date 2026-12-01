// Part of `npm run lint`: docs/FRONTEND_WALK.md and the files that walk it stay together. Every
// check of the document has one place in frontend/tests/walk/*.walk.ts and no file holds a check
// the document lacks; a check marked [K] holds no click; a section's file holds no selector, no
// fixed sleep and no swallowed wait. The rules themselves are in walk-rules.mjs. Run from the
// repository's root; prints one line a problem and exits 1 if there is one.
import { readdirSync, readFileSync } from 'node:fs';
import { problems } from './walk-rules.mjs';

// The sections of the document still walked by the scripts of the release
// (frontend/tests/walk/s*.mjs): their checks need no file yet. The list empties as each section
// is rewritten.
const NOT_REWRITTEN = ['3', '4', '5', '6'];

const FOLDER = 'frontend/tests/walk';
const files = Object.fromEntries(
  readdirSync(FOLDER)
    .filter((name) => name.endsWith('.walk.ts'))
    .map((name) => [`${FOLDER}/${name}`, readFileSync(`${FOLDER}/${name}`, 'utf8')]),
);
const found = problems(readFileSync('docs/FRONTEND_WALK.md', 'utf8'), files, NOT_REWRITTEN);
for (const line of found) console.error(`check-walk: ${line}`);
process.exit(found.length > 0 ? 1 : 0);
