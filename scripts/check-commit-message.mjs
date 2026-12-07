// The commit-msg hook's check (.githooks/commit-msg): a commit message opens with one or two
// short sentences that say what the commit does, then a blank line, then the longer
// description, as the root CLAUDE.md asks in its section "Working rhythm". Takes the path of the
// message file that git passes to the hook; prints the problem and exits 1 if there is one.
import { readFileSync } from 'node:fs';

const MAX_SENTENCES = 2;
const MAX_SUMMARY_CHARS = 300;

const raw = readFileSync(process.argv[2], 'utf8');
// Git drops the lines that start with '#' and everything under the scissors line of
// `git commit -v`; the check reads the message as git will keep it.
const kept = raw.split(/^# -+ >8 -+$/m)[0];
const text = kept
  .split('\n')
  .filter((line) => !line.startsWith('#'))
  .join('\n')
  .trim();

// Messages that git or a tool writes itself are left as they are.
if (/^(Merge |Revert "|fixup! |squash! |amend! )/.test(text)) process.exit(0);

const [summary, ...rest] = text.split(/\n\s*\n/);
const body = rest.join('\n\n').trim();
const summaryLine = summary.replace(/\s*\n\s*/g, ' ').trim();
// A sentence ends at '.', '!' or '?' followed by a space or the end; a file name's dot is not followed by a space.
const sentences = (summaryLine.match(/[.!?](\s|$)/g) ?? []).length || 1;

const problems = [];
if (sentences > MAX_SENTENCES) problems.push(`the opening paragraph has ${sentences} sentences; at most ${MAX_SENTENCES}`);
if (summaryLine.length > MAX_SUMMARY_CHARS) problems.push(`the opening paragraph has ${summaryLine.length} characters; at most ${MAX_SUMMARY_CHARS}`);
if (body === '') problems.push('no longer description after a blank line');

if (problems.length > 0) {
  console.error('Commit message refused (root CLAUDE.md, section "Working rhythm"):');
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('Shape: one or two short sentences, a blank line, then the longer description.');
  process.exit(1);
}
