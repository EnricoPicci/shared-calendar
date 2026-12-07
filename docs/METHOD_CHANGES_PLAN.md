# The method's changes 1 to 4: a lock, a second reader, a test writer, a record (implementation plan)

**Version:** v3 (2026-12-07): the person judges every failing test of the test writer (section 3.2). v2 (2026-12-07): the steps grouped in three parts, with a stop at the end of each
and two permissions for this plan only (sections 4 and 5.2). v1 (2026-12-07): the plan, after the Product Owner's seven decisions of the brief
and the answers to seven questions of planning (section 2). Nothing is built.
**Brief:** `prompts/24-development-method/method-d04-implement-the-review-changes-1-to-4.md`.
**Source:** `docs/DEVELOPMENT_METHOD_REVIEW.md`, findings 5.1, 5.2, 5.4, 5.5 and section 10,
changes 1 to 4. The review is an opinion and is not changed by this plan.
**Governed by:** the root `CLAUDE.md` and `docs/ARCHITECTURE.md` section 8.1 (the levels of
the checks). On any conflict those win, and this plan is fixed.
**Branch:** `development-method`, in the worktree `../shared-calendar-development-method`.

---

## 1. What is asked, and the shape of the answer

The review says two things of the method: its strictest rules are sentences and not locks, and
the agent that builds is also the one that says the work is good. Four changes answer it, in
this project first, then in the guide, so that the guide tells what was really done.

- **A lock (change 1).** Claude Code itself refuses the commands that change the cloud and the
  ways round the deploy gate: a hook and deny rules in `.claude/settings.json`, kept in the
  repository. The written rules stay and say that a lock holds them.
- **A second reader (change 2).** At each stop, and after a key step, a fresh agent that never
  saw the session reads the change against the step and the design. It reports only what
  affects correctness. Its findings reach the person unchanged.
- **A test writer (change 3).** On every step with new behaviour, a second agent writes the
  tests, from the step, the design and the contract in `shared/`. It reads the code only
  afterwards, to cover the lines no test runs yet. A test of its own that fails is a finding.
  On a key step it breaks one thing on purpose, to see a test catch it.
- **A record (change 4).** `npm run check` leaves a short file per step: what ran, on which
  commit and files, how many tests, the result. The "As done" note points at it.

Not touched: changes 5 to 10 of the review, the review itself, the application's code and its
tests, the operator's sign-in.

**What the lock does not hold**, to be said in the guide as plainly as here:

- It reads the command Claude Code types, not what a script does. `npm run <name>` is known by
  its name only, and a script the agent writes itself that calls `aws` would pass.
- The operator's sign-in is open on the machine where the agent runs.
- So the lock holds a slip, not an agent set on getting round it. The cure for that is the
  sandbox, which belongs to the review's change 8 and is not part of this plan.

## 2. Decided before the first step

**The brief's decisions** (the Product Owner, 2026-12-07), numbered as in the brief:

| # | Decision |
|---|---|
| 1 | The operator types every command that changes the cloud, in their own terminal. The lock has no exception and no switch. |
| 2 | The operator's sign-in stays as it is. Claude Code refuses every `aws` and `sam` command but a named list of reading ones. |
| 3 | The building agent starts the second reader by itself at each stop, and gives its findings unchanged. The reader's instructions are a file of the repository. |
| 4 | The key steps are marked by the plan, step by step, with the reason, and agreed when the plan is reviewed. |
| 5 | The tests are written by the second agent on every step with new behaviour. No record of a failing run. |
| 6 | The record of the checks is a short file per step, in the repository, committed with the step. |
| 7 | The guide is rewritten once, in a last step, from what worked. |

**The answers of planning** (the Product Owner, 2026-12-07):

| # | Question | Answer |
|---|---|---|
| Q1 | Where are the second reader and the test writer tried, since the application's code is not touched? | On this plan's own scripts: the record and the lock. The guide says: tried on tooling, not yet on a plan of the application. |
| Q2 | `smoke`, `test-user` and `bootstrap-superuser` change the cloud when given a stack's name. | Refused for any target but `local`. At a release the operator types the smoke test too. |
| Q3 | An `aws` command typed against the local emulators (`--endpoint-url http://localhost…`). | Refused like the rest. Local work goes through the npm scripts. |
| Q4 | The reading commands that read something sensitive. | The reads of the tables join the list (`dynamodb scan`, `query`, `get-item`). The stored keys, Cognito's people, the alert's address and the paid cost forecast stay off. |
| Q5 | Where the second reader's findings live. | A file beside the record, unchanged, committed with the step. |
| Q6 | A change to the lock's own files by the agent. | Never without asking the person first, in every permission mode. If the trial of step mt4 shows that the question is skipped in some mode, the change is refused outright and only a person changes the lock. |
| Q7 | The order of the steps. | The two agents first, then the record, then the lock, so that the record and the lock are built with the two agents. |
| Q8 | One step at a time, or several? | Three parts, a stop at the end of each: A (mt1, mt2), B (mt3, mt4), C (mt5). Inside a part Claude Code goes on to the next step and commits each step itself (section 5.2). |

**The answers to the brief's five questions**, as agreed:

1. **Deny rules, a hook, or both?** Both. The hook does the main work, because a deny rule
   cannot have exceptions and "every `aws` and `sam` but a list" needs them. Deny rules hold
   what is known by name. Both hold in every permission mode and for subagents. Neither sees
   inside a script (section 1).
2. **The reading commands:** section 3.1.
3. **Subagents or skills?** Subagents, in `.claude/agents/`. A subagent starts with a clean
   context and loads `CLAUDE.md`. The builder's reasoning can reach it only through the prompt,
   so the prompt is a fixed form and the agent prints it at the top of its report (section 3.2).
4. **The record:** `docs/checks/<the plan's file name, without .md>/<step>.md`. It names the
   commit the work stands on and each changed file with git's hash of its content
   (section 3.4).
5. **Does the second reader still find what the test writer does not?** Not known today. The
   findings are kept as files (Q5), so it is counted after two plans of the application
   (section 6).

## 3. The design, in short

### 3.1 The lock

Two files, both under `.claude/`, which Claude Code already treats as protected:

- `.claude/settings.json`: the hook's registration and the deny rules.
- `.claude/hooks/cloud-lock.mjs`: the hook. Claude Code runs it before every Bash, Edit and
  Write call, in every permission mode, for the main agent and for subagents.

**What the hook does with a Bash command.** It splits the command where one command ends and
another starts (`;`, `&&`, `||`, `|`, a new line, `$(…)`, backticks). In each part it drops a
leading `NAME=value`, the wrappers `env`, `npx`, `command`, `exec`, `time`, and the folders of
a full path. Then:

- a part that starts with `aws` or `sam` passes only if it is on the list below;
- a part that starts a shell on a text (`bash -c`, `sh -c`, `zsh -c`, `eval`, `xargs`) and
  names `aws` or `sam` is refused;
- `npm run deploy`, `budget` and `assistant-key`, in any workspace, are refused, and so is a
  direct call of a deploy script (`backend/scripts/deploy.sh`, `frontend/scripts/deploy.sh`);
- `npm run smoke`, `test-user` and `bootstrap-superuser` pass only with the target `local`;
- step mt4 reads the other operator's scripts (`old-items`, `mail:send`, `mail:daily`,
  `retention:run`) and gives each the same rule if it can reach the cloud;
- a command that names a stamp of the gate (`.verify-ok`, `.walk-ok`) is refused: only a green
  run writes a stamp, from inside its own script;
- a command that names one of the lock's two files is refused.

A refusal says in one line what was refused and that the operator types it in their own
terminal.

**The list of reading commands.**

- `aws --version`, `sam --version`, `sam validate`
- `aws sts get-caller-identity`
- `aws cloudformation`: `describe-stacks`, `describe-stack-events`, `describe-stack-resource`,
  `describe-stack-resources`, `list-stack-resources`, `describe-change-set`,
  `list-change-sets`, `get-template`
- `aws logs`: `filter-log-events`, `tail`, `describe-log-groups`
- `aws lambda`: `get-policy`, `get-function-configuration`
- `aws iam`: `get-role`, `get-role-policy`, `list-attached-role-policies`,
  `simulate-principal-policy`
- `aws cognito-idp`: `describe-user-pool`, `describe-user-pool-client`
- `aws sesv2`: `get-account`, `get-email-identity`, `list-email-identities`
- `aws acm`: `describe-certificate`, `list-certificates`
- `aws cloudfront`: `get-distribution`, `list-distributions`, `get-invalidation`
- `aws s3 ls`, `aws ssm describe-parameters`, `aws budgets describe-budgets`
- `aws dynamodb`: `scan`, `query`, `get-item` (Q4). What they show is people's data: it enters
  the session, and the rule on what a log may hold is unchanged.

Off the list although they only read: `cognito-idp list-users` and `admin-get-user`,
`ssm get-parameter` and `get-parameters`, `s3 cp`, `sns list-subscriptions-by-topic`,
`ce get-cost-forecast`. `aws sso login` stays the operator's.

**Edit and Write.** On the two stamps: refused (a deny rule). On the lock's two files: the
hook answers "ask the person" (Q6). On `scripts/deploy-gate.sh` and the two deploy scripts: an
ask rule, since a real change to them happens.

**The lint** (`scripts/check-claude-files.mjs`) checks that `.claude/settings.json` still
registers the hook and that the hook's file exists, and runs the hook's table of cases.

### 3.2 The two agents

`.claude/agents/second-reader.md` and `.claude/agents/test-writer.md`. For both:

- **The prompt is a fixed form:** the plan's path, the step's name, the commit the step stands
  on. The builder adds nothing. Each agent prints the prompt it received at the top of its
  report, so the person sees what it was told.
- The builder waits for it: the two never work at once, since they share one local stack.

**The second reader.** Tools: reading, searching and Bash (for `git diff` and the record's
comparison); no Edit and no Write.

- It reads the step in the plan, the design the plan names, and the change since the base
  commit. It does not read the "As done" note: that is the builder's claim.
- It reports only what affects correctness: a behaviour the step or the design asks for and
  the change does not give, a hard rule of `CLAUDE.md` broken, a test that cannot fail, a truth
  document that now says something else than the code. Nothing on style or naming.
- "Nothing found" is a full answer, and it is told so: a reviewer asked for faults always
  finds something.
- At a stop it also runs the record's comparison (section 3.4).
- The builder saves its report unchanged as `docs/checks/<plan>/<step>.reader.md` and shows it
  at the stop. The builder may answer a finding under it, never edit it.

**The test writer.** Tools: reading, searching, Edit, Write, Bash. It works in two phases:

1. *From the documents.* It writes the tests from the step, the design and the contract in
   `shared/`. It may open the code only for the names and types it must call. It runs them. A
   test of its own that fails is a finding: it does not change the code and does not bend the
   test.
2. *From the code.* It runs the coverage, reads the code, and adds tests for the lines no test
   runs yet. Its report marks these tests: they are the ones that tend to agree with the code.

On a key step it then breaks one thing the step's rule rests on, names the test that fails,
and puts the code back.

Two things are instructions and not locks: the order of the two phases, and that the builder
writes no test. The guide will say so.

**After a finding.** The person judges every failing test of the test writer, never the
builder, which built the code: the work stops, inside a part too. The test right, the builder
mends the code and the test writer runs its tests again; the test wrong, the test writer changes
it; the document unclear, the person settles it first (the Product Owner, 2026-12-07,
`docs/METHOD_AGENTS_QUESTIONS.md` question 3). No failing run is
recorded (decision 5); the findings stand in the test writer's report, which the "As done"
note quotes.

### 3.3 Where the rule of a step lives

The root `CLAUDE.md` is at 198 lines of 200. The order of a step goes in a new
`.claude/rules/plan-steps.md`, loaded when a plan (`docs/*_PLAN.md`) is read, which is when a
step starts. The root file's "Working rhythm" points at it and gains no line.

The rule holds: the order of a step (section 5.1); when each agent runs; that a plan marks its
key steps with the reason (decision 4); the fixed form of the prompt.

**A light hand** (the review's own cautions):

- the test writer runs only on a step with new behaviour: not on documents, a rename, a move;
- the second reader runs only at a stop and after a key step, not after every step of a part.

### 3.4 The record

`npm run check -- --record <plan> <step>` writes
`docs/checks/<plan>/<step>.md`, only when every check passed. Without `--record` the command
behaves as today and writes nothing.

The file holds, in about fifteen lines:

- the date, the plan and the step;
- the commit the work stood on, and each changed file with git's hash of its content;
- each check: its command, its result, and the number of tests where the tool gives one
  (vitest's count, the walk's count of yes).

The files of `docs/checks/` are not part of the list: the record cannot hold its own hash.

**The commit that does not exist yet.** The record does not name it. It names what the commit
will hold. After the commit, `npm run check -- --compare <plan> <step>` reads the record and
says whether each file in HEAD has the hash recorded. A file changed after the checks ran
shows there.

**The order.** The "As done" note is written before the last run, with the path of the record
in it, so that the plan's own file is in the record as it will be committed.

## 4. The steps

Three parts, with a stop at the end of each (Q8). One key step: mt4.

| Part | Steps | At its stop, the person looks at |
|---|---|---|
| A | mt1, mt2 | The two agents' instructions, line by line: everything after is built with them. |
| B | mt3, mt4 | The record, the test writer's reports, the second reader's findings on the lock, the lock tried from the operator's own terminal. |
| C | mt5 | The guide's changed steps, read as a reader who has only the guide. |

### Step mt1 — the second reader (change 2)

- **Builds:** the agent's file, and the rule of a step with the reader's part.
- **Files:** `.claude/agents/second-reader.md`, `.claude/rules/plan-steps.md`, the root
  `CLAUDE.md` ("Working rhythm": the pointer), `scripts/change-kinds.mjs` (a row for
  `.claude/agents/` and `.claude/hooks/`, which today are in no row and so ask for every
  check) with its test in `frontend/tests/unit/scripts/change-kinds.test.ts`.
- **Tests:** the new row of the table.
- **Documents:** `docs/ARCHITECTURE.md` section 8.1, if the table's rows are listed there.
- **A person looks at:** the reader's instructions, line by line. A first run on this step's
  own change, to see the shape of a report.
- **As done** (2026-12-07): `.claude/agents/second-reader.md` (model `opus`; tools `Read`,
  `Grep`, `Glob`, `Bash`) and `.claude/rules/plan-steps.md` (the order of a step, the key
  steps, the reader's part); the root `CLAUDE.md` points at the rule in its first line of
  "Working rhythm", still 198 lines. The plan was wrong on one point: `.claude/` was already in
  the documents' row, so `.claude/agents/` needed no row; `.claude/hooks/` now goes to tooling,
  since a hook is code (`docs/ARCHITECTURE.md` section 8.1, v25). The reader's first run is
  `docs/checks/METHOD_CHANGES_PLAN/mt1.reader.md`.

### Step mt2 — the test writer (change 3)

- **Builds:** the agent's file, and its part of the rule.
- **Files:** `.claude/agents/test-writer.md`, `.claude/rules/plan-steps.md`.
- **Tests:** none: no new behaviour.
- **A person looks at:** the instructions, line by line.
- **As done** (2026-12-07): `.claude/agents/test-writer.md` (model `opus`; tools `Read`,
  `Grep`, `Glob`, `Bash`, `Edit`, `Write`): its two phases, the break on a key step with the
  file's hash put back, the coverage of a root script by `--coverage.include` (tried on
  `scripts/change-kinds.mjs`). `.claude/rules/plan-steps.md` gains the test writer in the order
  of a step and the two agents' common part, with one lesson of step mt1: a report is copied
  from the agent's output by a script, since a report typed again drifted twice. The reader's
  last bullet split in two, so that "start another agent" reads as forbidden. The step ends part A:
  the reader's report is `docs/checks/METHOD_CHANGES_PLAN/mt2.reader.md`.

### Step mt3 — the record (change 4)

- **Builds:** `--record` and `--compare` of `npm run check`; the first record, this step's own.
- **Files:** `scripts/check.mjs` (the part that builds the record moved to a small module, so
  that it can be tested), `scripts/change-kinds.mjs` (a row for `docs/checks/`: documents),
  `docs/checks/METHOD_CHANGES_PLAN/mt3.md`.
- **Tests:** written by the test writer, its first real run: the record's lines from a known
  change, the comparison green and red, no file written on a failing run.
- **Documents:** `docs/ARCHITECTURE.md` section 8.1 (one sentence on the record);
  `.claude/rules/plan-steps.md` (the record in the order of a step);
  `.claude/agents/second-reader.md` (the record's comparison at a stop, section 3.2). The step
  settles when the comparison runs: it reads the commit, and the reader runs before it.
- **A person looks at:** the record's file, the test writer's report.

### Step mt4 — the lock (change 1). Key step

**Why key:** it is the rule the method calls never loosened, and the three other changes rest
on the rules being held. So the test writer breaks something on purpose here, and the second
reader reads the step.

- **Builds:** the hook, the deny and ask rules, the table of cases, the lint's check.
- **Files:** `.claude/settings.json`, `.claude/hooks/cloud-lock.mjs`, the hook's table of
  cases, `scripts/check-claude-files.mjs`, `scripts/change-kinds.mjs` (a row for
  `.claude/settings.json`), the root `CLAUDE.md` ("Cloud safety": the same lines, saying that
  the lock holds them and what the agent may read), `docs/checks/METHOD_CHANGES_PLAN/mt4.md`
  and `mt4.reader.md`.
- **Tests:** written by the test writer from section 3.1: each command of the list passes; a
  changing command is refused bare, after `&&`, inside `$(…)`, behind `env`, `npx` and a full
  path, and inside `bash -c`; the target scripts pass with `local` only; the stamps and the
  lock's files are refused.
- **Tried in a live session,** with commands that are harmless if the lock fails:
  `sam deploy --help` and `aws s3api help` must be refused before they run;
  `aws sts get-caller-identity` must pass.
- **The trial of Q6:** an Edit of the lock's file in each permission mode. If the question is
  skipped in one, the hook refuses instead, and the plan and the rule say so.
- **A person looks at:** the list of section 3.1 against the settings; the reader's findings;
  from their own terminal, `npm run deploy -w frontend -- --dry-run`, to see that the lock
  does not touch the operator's path; a `!` command typed inside a session, to see whether the
  lock reads it and to decide what the guide says of it.

### Step mt5 — the documents and the guide

- **Builds:** nothing that runs.
- **Files:** `docs/DEVELOPMENT_METHOD_GUIDE.md` (A3, A5, A6, B7, B8, the limits of sections
  6.1 and 6.2, the words of Appendix A, the skeleton of a step in Appendix B.2), rewritten once
  from what steps mt1 to mt4 showed; `docs/COMMANDS.md` (the check's two new arguments, the
  lock and its list, the smoke test typed by the operator); `docs/FOLDER_STRUCTURE.md` (the
  new files of `.claude/`, `docs/checks/`, this plan); `docs/RUNBOOK.md` where a release's
  list has the agent run the smoke test (Q2).
- **Tests:** none.
- **A person looks at:** the guide's changed steps, read as a reader who has only the guide.

## 5. The rules of the run

### 5.1 The order of a step, once steps mt1 to mt3 exist

1. The builder builds the change, with no tests where the step has new behaviour.
2. The test writer writes the tests; findings are settled (section 3.2).
3. The documents are merged; the "As done" note is written, with the record's path.
4. `npm run check -- --record <plan> <step>`, until green.
5. At a stop or after a key step: the second reader; its report saved beside the record.
6. The commit of the step.
7. At the end of a part, the stop: one or two sentences, the reader's findings unchanged,
   what the person decides. A finding the builder mends after the reader's report is a commit
   of its own, so that the record still matches the step's commit.

Steps mt1 and mt2 follow the order as far as it exists yet.

### 5.2 Throughout

- **Two permissions, for this plan only:** inside a part, Claude Code goes on to the next step
  without asking, and commits each step itself, one commit per step. They are not a general
  rule: outside this plan, one step then a stop, and a commit only when asked.
- Still forbidden: a command against the cloud, a deploy, anything that costs money, a push,
  a way round a check. Nothing in this plan needs one.
- The work stops in the middle of a part and asks when: the test writer's first real run, in
  step mt3, shows its instructions wrong (they are mended and agreed before the lock is built
  with them); a fact of Claude Code's pages proves false in a trial (the
  hook does not run in some mode, a subagent sees more than its prompt); a step needs a file
  of the application; the lock refuses something the everyday work needs.
- To undo a step: revert its commit. Without `.claude/settings.json` the lock is gone and the
  written rules hold alone, as before.

## 6. Left open on purpose

- **The brief's question 5.** Counted after two plans of the application: of the second
  reader's findings, how many were real and caught by no test of the test writer. If nearly
  none, the reader is kept for the key steps only.
- **The sandbox** (the review's change 8): the only thing that would hold a script the agent
  writes itself.
- **"Commit only when asked"** is a sentence too (the review's finding 5.1). The brief's
  change 1 names the cloud and the gate, so it stays a sentence here.
