# Build part A of the method's changes: the second reader and the test writer

Build steps mt1 and mt2 of `docs/METHOD_CHANGES_PLAN.md`, in a row, then stop for review.

## What we want

- **Step mt1, the second reader.** Its instructions as a subagent of the repository, and the
  rule of a plan's step with the reader's part in it. The root `CLAUDE.md` points at the rule
  and gains no line.
- **Step mt2, the test writer.** Its instructions as a second subagent, and its part of the
  same rule.
- Both agents as the plan's section 3.2 describes them: the fixed form of the prompt, printed
  at the top of the report; what each reads and in which order; what each reports and what it
  leaves out; that "nothing found" is a full answer.
- Instructions short and concrete: a person reads every line at the stop, and every line will
  be obeyed.
- One first run of the second reader, on step mt1's own change, to see the shape of a report.
- The plan's two permissions hold: go on from mt1 to mt2 without asking, and commit each step,
  one commit per step. No push.

## What to produce

The files step mt1 and step mt2 name in the plan, and each step's "As done" note. Do not touch
the lock, the record, the guide, the application's code or its tests.

## What to read first

- `docs/METHOD_CHANGES_PLAN.md`, whole.
- The root `CLAUDE.md`, its last section above all.
- `.claude/rules/` and `.claude/skills/explain-journey/`, for how this project writes
  instructions for Claude Code.
- Claude Code's own page on subagents, read now.

## Questions to settle

1. Which model and which tools does each agent get, by name?
2. What does the second reader do when the step's change is too large to read whole?
3. How does the report of the first run look, and is anything in it noise to cut?

Ask first what is not clear. At the stop, give me the two agents' instructions to read line by
line, the report of the first run, and the answers to the questions.
