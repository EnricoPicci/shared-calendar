import { appendFileSync } from 'node:fs';
import { basename } from 'node:path';
import { MODE } from './mode';
import type { Window } from './window';

// One check of docs/FRONTEND_WALK.md, by its number: `check('4a', …)` is the test "check 4a".
// Each result is also written as a line of the run's results, which the runner (run.mjs) puts
// into its report beside the other modes'. After the first check of a file that fails, the ones
// after it are reported "not run", not "no": they start from what the failed one left.

const RESULTS = process.env.WALK_RESULTS;
let failedBefore = false;

type Outcome = true | false | 'not run';

function record(name: string, ok: Outcome, note: string): void {
  if (!RESULTS) return;
  appendFileSync(RESULTS, `${JSON.stringify({ n: name, ok, note, mode: MODE.name, at: new Date().toISOString() })}\n`);
}

function run(number: string | null, body: () => Promise<void>): void {
  it(number === null ? 'the console' : `check ${number}`, async (context) => {
    // The console's line carries its file's name, so that two files' lines stay apart in the report.
    const name = number ?? `console ${basename(expect.getState().testPath ?? '', '.walk.ts')}`;
    if (failedBefore) {
      record(name, 'not run', 'an earlier check of this file failed');
      context.skip();
      return;
    }
    try {
      await body();
    } catch (error) {
      failedBefore = true;
      record(name, false, error instanceof Error ? (error.message.split('\n')[0] ?? '') : String(error));
      throw error;
    }
    record(name, true, '');
  });
}

export function check(number: number | string, body: () => Promise<void>): void {
  run(String(number), body);
}

// What every file of the walk ends with: the console of its windows holds no error but the ones
// named. `known` is the report of the Content-Security-Policy that `zod` causes
// (docs/FRONTEND_ARCHITECTURE.md section 10, open point O5); `expected` are the browser's own
// lines for the answers 4xx and 5xx the file's checks ask for, each with how many times.
const KNOWN = /script-src|Content Security Policy|unsafe-eval/;
export function consoleIsClean(windows: () => Window[], expected: { line: RegExp; times: number }[] = []): void {
  run(null, async () => {
    const lines = windows().flatMap((window) => window.errors).filter((line) => !KNOWN.test(line));
    const left = [...lines];
    const problems: string[] = [];
    for (const { line, times } of expected) {
      const found = left.filter((candidate) => line.test(candidate));
      if (found.length !== times) problems.push(`${found.length} lines like ${String(line)}, not ${times}: ${found.join(' | ')}`);
      for (const one of found) left.splice(left.indexOf(one), 1);
    }
    for (const line of left) problems.push(`not expected: ${line}`);
    expect(problems).toEqual([]);
  });
}
