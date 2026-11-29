## Brief

Carry out part B of `docs/MULTI_CALENDAR_PLAN.md`: steps cal2 to cal9, the back end up to the
privacy gate, one after the other without a stop between them, and stop at Stop 2 (the plan's
section 2.3) with the journey of two Administrators green. Nothing reaches the cloud.

Read these in full first:
- `docs/MULTI_CALENDAR_PLAN.md`: sections 2 (above all 2.2, the three permissions and their
  limits, and 2.4, decisions D1 to D10), 3 (the findings), steps cal2 to cal9, 6 (the rules of
  the run), 7.
- `docs/MULTI_CALENDAR_ARCHITECTURE.md`, whole: it is the design every step builds. Above all
  sections 3 to 6, 8 to 10, 12 and 14.
- The root `CLAUDE.md`, and `backend/CLAUDE.md`, `shared/CLAUDE.md`, `frontend/CLAUDE.md` and
  the files of `.claude/rules/` as they load.
- Before each step, the sections of the governing documents the step names under
  "Documents": they are what the step merges into (decision K31).

## Where we are (2026-11-29; measure again at the start)

- The branch `multi-calendar`, in the worktree `../shared-calendar-multi-calendar`, at
  `6d4e576`: step cal1 committed, the design at version 5, the plan at version 2. Nothing of
  several calendars is built. Nothing of this branch is pushed.
- `main` is at `491ca3c` (`v3.1.0`) and runs in the cloud. If it has moved, the branch merges
  it at the start of the next step, and that step's check says the merge is green (the plan's
  section 9).
- Step cal1 found every fact of the new pool to hold (the design's section 14.1). What part B
  uses of it: the token's `username` and `sub` are both the made identifier; the placeholder
  for the username prints the e-mail address in Cognito's invitation, and the sentence of the
  design's section 5.5 is the one step cal7 writes; a chunk of 30 appointments fits one
  transaction; the first request of the local API, with today's 39 functions, takes under one
  second (finding F10's base).
- The local stack of this folder may be up. Check whose it is and whether it answers before
  using it (the plan's section 6.4, point 4).

## Decided already (the Product Owner)

1. The design's decisions K1 to K32 and the plan's D1 to D10 stand. None is reopened.
2. Nothing is carried over at the release: no person, no appointment (Stop 1, 2026-11-29).
3. Part B runs with the three permissions of the plan's section 2.2, and only those: a commit
   per step without asking; from one step to the next without a stop; this folder's local
   stack started, stopped and restarted without asking.
4. Nothing else is loosened: no push, no deploy, no command against the cloud, not even a
   read, no paid run, no change outside this worktree, no amend of a commit, no bypass of a
   check.

## The steps

Each as the plan writes it: what it builds, its files, its tests, its journeys, its check,
its documents. The plan is the list; this is only the order and what each must leave behind.

1. **cal2**, the contract in `shared/`: the new names added, nothing in use removed.
2. **cal3**, every key gains its calendar, behind `backend/src/lib/interimCalendar.ts`.
   `calendar.test.ts` and `mail.test.ts` run whole: nothing a client sees has moved.
3. **cal4**, a person is named by their identifier, on today's pool. From here to cal13 the
   page's journeys, `seed:local` and the smoke test are not run; the page is kept compiling
   and its unit tests green, to the least (decision D4).
4. **cal5**, calendars, links and the gate in the library, with the gate's lint rule and its
   test, no route yet.
5. **cal6**, the accounts: the new pool beside the old one in the template, the local seed of
   the new kind, the roles from the links, the routes under `/users` gone. The step that
   cannot be cut. The four journey files of the back end run, one at a time.
6. **cal7**, the people of a calendar: invitations, accepting and declining, `PUT /me`.
7. **cal8**, every route under its calendar, through the gate.
8. **cal9**, busy elsewhere, leaving, and the new journey `two-administrators.test.ts` with
   the seven checks of the design's section 12.3. Every journey of the back end runs, one
   file at a time. Then Stop 2.

After each step, in this order (the plan's section 6.1): the check green; the "As done" note
and the plan's version line; new lines in the plan's section 7; the documents the step names,
merged; `git status` read; one commit whose message starts "Step calN of
docs/MULTI_CALENDAR_PLAN.md:"; the next step.

## How we work

- No message to the operator between the steps, unless the work must stop and ask. Then it is
  short: one or two simple sentences, then what must be decided or done.
- A step's check is the short one of the plan's section 6.2: `npm run typecheck`, `npm run
  lint`, `npm run test:unit` at the root, 100 % line coverage kept where it is enforced; only
  the journeys the step adds or changes, unless the step says "run whole"; `sam validate
  --lint` when `backend/template.yaml` changed. No root `verify`, no walk, no smoke test.
- The back end's and the front end's integration tests never run at the same time. After
  `npm run build -w backend`, `local:api` and `local:lambda` are restarted.
- The steps that change the template's functions (cal6, cal7, cal9) time the first request of
  the local API before and after (finding F10), and tell a stall from a slow start with
  `docker ps`.
- To stop a `local:api` started in the background, send its `sam` process the terminate
  signal (`pkill -TERM -f "sam local start-api"`): it ignores an interrupt, and the script's
  own exit then removes the Lambda containers.
- Every text a person reads is added in English and in Italian in the step that adds it; a
  doubt on an Italian wording goes into the plan's section 7 and does not stop the work.
- A journey that changes takes its page under `docs/journeys/` with it, in the same commit,
  written and checked with the project skill `explain-journey`.
- When the implementation proves the design wrong, stop, say what was found and propose the
  document's change: the design is not bent in the code.
- Stop and ask in the cases of the plan's section 6.3, and nowhere else: above all a check
  that cannot be made green without bending a rule, the local API stalled twice on the same
  request, another folder's local stack found up, and **a check of the privacy gate that
  fails in a way that is not the step's own mistake: a route that answers something of
  another calendar is never worked around.**
- A session that starts in the middle follows the plan's section 6.4 before anything else.

Not in part B: the stack `shared-calendar-api`; any `sam deploy`, `npm run deploy` or `aws`
command; a push; the page beyond what compiles (steps cal13 to cal15); e-mail per calendar,
a calendar's life and the assistant over every calendar (part C, steps cal10 to cal12).

## Acceptance

- Eight commits on `multi-calendar`, one per step, cal2 to cal9, each with its "As done" note
  and the documents it names; the plan's version line names the last step.
- At the last commit: `npm run typecheck`, `npm run lint` and `npm run test:unit` green at the
  root; `sam validate --lint` green in `backend/`; every journey file of the back end green,
  run one at a time, `two-administrators.test.ts` among them.
- `backend/src/lib/interimCalendar.ts` is used by the assistant's tools and the mailer's daily
  run alone; no handler of a route that names a calendar skips the gate, and the lint rule
  says so.
- `git status` clean; nothing pushed; nothing in the cloud read or changed.
- The message of Stop 2: what was built, in a few sentences; what differed from the plan; the
  page of the two Administrators' journey under `docs/journeys/`, named, for the Product Owner
  to read in simple words; what must be decided before part C.
- Do not start step cal10.
