# Implement changes 1 to 4 of the method's review

Make changes 1 to 4 of `docs/DEVELOPMENT_METHOD_REVIEW.md` section 10: in this project first,
then in the guide, so that the guide tells what we really do.

## What we want

- **1. Locks, not signs.** The commands that change the cloud, and any way round the deploy
  gate, are refused by Claude Code itself: deny rules or a hook in a settings file kept in the
  repository. The written rules stay and say that a lock holds them. The guide says what the
  lock does not hold: the operator's sign-in is open where the agent runs.
- **2. A second reader.** At each stop, and after the steps everything else is built on, a
  fresh agent that never saw the session reads the change against the step and the design. It
  reports only what affects correctness. Its findings go to the person with the "As done" note.
- **3. Tests known to test.** Not test-first: a second agent writes the tests. It never sees
  the builder's session and works from the step, the design and the contract in `shared/`; it
  reads the code only afterwards, to cover the lines no test runs yet. A test of its own that
  fails is a finding. On the key steps, something is broken on purpose once, to see a test
  catch it.
- **4. A record, not a sentence.** `npm run check` leaves a small record at every step: what
  ran, on which commit, how many tests, the result. The "As done" note points at it.
- Each change is as light as it can be: the review's own cautions hold (a reviewer always finds
  something; a second agent on an easy step is waste).
- The lock must not stop the release's own path: the operator's typed deploy, the agent's reading.

## What to produce

A short plan first, one step per change, then the changes themselves: the settings and
scripts, the root `CLAUDE.md` and `.claude/rules/`, `docs/DEVELOPMENT_METHOD_GUIDE.md` (A3, A5,
A6, B7, B8), and what `docs/COMMANDS.md` and `docs/FOLDER_STRUCTURE.md` must say of them. Do
not touch changes 5 to 10, the review itself, the application's code or its tests.

## What to read first

- `docs/DEVELOPMENT_METHOD_REVIEW.md`: findings 5.1, 5.2, 5.4, 5.5 and section 10.
- `docs/DEVELOPMENT_METHOD_GUIDE.md`.
- The root `CLAUDE.md`, `scripts/check.mjs` and `scripts/deploy-gate.sh`.
- Claude Code's own pages on settings, permissions, hooks and subagents, read now.

## Settled already

1. The operator types every command that changes the cloud, in their own terminal. The lock
   has no exception and no switch.
2. The operator's sign-in stays as it is. Claude Code refuses every `aws` and `sam` command
   but a named list of reading ones.
3. The building agent starts the second reader by itself at each stop, and gives its findings
   unchanged. The reader's instructions are a file of the repository.
4. The key steps ("everything is built on") are marked by the plan, step by step, with the
   reason, and agreed when the plan is reviewed.
5. The tests: as in point 3 above, on every step with new behaviour. No record of a failing run.
6. The record of the checks is a short file per step, in the repository, committed with the step.
7. The guide is rewritten once, in a last step, from what worked.

## Questions to settle

1. Deny rules, a hook, or both? Which hold against a command hidden inside a script?
2. The reading commands of the list, by name.
3. The second reader and the test writer: subagents kept in `.claude/agents/`, or skills? How
   is the test writer kept from the builder's reasoning when the builder starts it?
4. The record: its folder, its name, and how it names a commit that does not exist yet.
5. After a plan or two, does the second reader still find what the test writer does not?

Ask first what is not clear. Then give me the answers to the questions and the plan for review
before changing anything.
