## Before opening the new session (operator, in your own terminal)

The work is done on `main` in `../shared-calendar`, with no worktree: one test block, its
fake's answers, its journey's page and a line of the runbook.

```bash
cd ../shared-calendar                                                   # main, no change but untracked files
git status
nvm use
DYNAMODB_PORT=8002 npm run local:up -w backend                          # a fresh local stack
npm run local:api -w backend 2>&1 | tee /tmp/shared-calendar-local-api.log   # a terminal of its own
npm run local:lambda -w backend                                         # a third terminal
```

Only one local stack runs on this machine: stop the one of any other worktree first.

## Brief

Fix the open item of `docs/RUNBOOK.md` section 5.3, "A journey that fails on a second run in
the same local tables". Nothing in the cloud changes; no deploy, no `aws` command at all.

**What happens.** `backend/tests/integration/calendar.test.ts` empties the local `calendar`
table at its start (`resetCalendarTable()`) and, by design, leaves its own set-up behind: weekly
patterns on the working days, among them Monday 07:00 to 08:00 and Wednesday 07:00 to 12:00
of the first local calendar. The block "a proposal over two calendars (5.4, 5.5)" of
`backend/tests/integration/assistant.test.ts` opens a one-off window 04:00 to 08:00 on
`dayOfJourney(14)`, in both local calendars (`openWindow`). When that day is a Monday or a
Wednesday, the window overlaps the pattern and `POST …/windows` answers `409`: the block
fails in `beforeAll`. It happens whenever `assistant.test.ts` runs after `calendar.test.ts` on
the same tables, in one `verify` or across two (the files run in no fixed order). It was seen
at the release of `v4.0.0` on 2026-11-30, a Monday (`docs/RUNBOOK.md` section 5.13).

**What the house already does about it.** `saturdayOfJourney` in `assistant.test.ts` and the
mark `{{saturday+N}}` of `backend/tests/integration/fake-claude/answers.json` exist for this:
"the journeys that change the hours of a whole day run on a Saturday, where the calendar's
journeys leave nothing" (the comment above `saturdayOfJourney`). The other blocks that open a
window end it at 07:00, before any pattern the calendar's journeys leave; this block alone
needs four hours, 04:00 to 08:00, because the fake books 04:00, 05:00, 06:00 and 07:00.

**The fix, to be confirmed by what you find:** the block runs on `saturdayOfJourney(14)`, and
its four scripted answers in `answers.json` (`msg_fake_tool_book_both_calendars_day14` and
`…_later`, their tool requests) name `{{saturday+14}}` where they name `{{date+14}}`. Before
writing it, check:

1. That `{{saturday+N}}` is the first Saturday on or after the date N days ahead, as
   `saturdayOfJourney(N)` is, in the fake's code (`backend/docker/fake-claude.mjs`), so that
   the test and the fake name the same day.
2. That no other block of `assistant.test.ts` uses the type name of this block, and that no
   journey of another file leaves anything on a Saturday in the second local calendar. The
   blocks on `{{saturday+12}}` and `{{saturday+19}}` often fall on the same Saturday and open
   04:00 to 07:00 on it: this is accepted, since the blocks run one after another and each
   removes its own hours at its end. A run cut short may leave them behind, and the next run
   needs fresh tables (`local:down`, `local:up`), as it does today; say so in
   `docs/RUNBOOK.md` section 5.3.
3. Every other `openWindow` of the file, against every pattern `calendar.test.ts` and the
   page's `npm run seed:local -w frontend` (`frontend/scripts/seed-local.mjs`) leave (their
   days and hours, and a pattern whose
   `validFrom` lies ahead, such as a Sunday 01:00 to 04:00): which window could still meet
   one on some weekday or some date. Say what you find; fix only what can fail.
4. The other journey files of the back end (`journeys`, `two-administrators`,
   `calendar-life`, `mail`) for the same weakness: a day of their own chosen on any weekday
   with hours that a pattern of `calendar.test.ts` may cover.

If one of these says the fix is wrong, stop and tell me before writing another.

Also: `openWindow`'s `expect(window.status).toBe(201)` says only "expected 409 to be 201".
Make its failure say the answer's error code, so that the next such failure names itself.
Nothing else in the helpers changes.

## Read first

- `CLAUDE.md` "Working rhythm" (the closing message is short), "Comments"; `backend/CLAUDE.md`
  "Tests" (the journeys' rules: they never empty the table, each prepares its own state, files
  run one at a time in no fixed order; a changed journey changes its page in the same commit).
- `backend/tests/integration/assistant.test.ts`: `dayOfJourney`, `saturdayOfJourney`,
  `openWindow`, `removeFromCalendar`, and the block "a proposal over two calendars".
- `backend/tests/integration/calendar.test.ts`, its `beforeAll` and what it leaves.
- `backend/tests/integration/fake-claude/answers.json`: its first notes on the marks, and the
  four answers named above. `backend/docker/fake-claude.mjs`, where the marks are replaced.
- `docs/journeys/backend/assistant-two-calendars.md`, the page of the block, which names
  `dayOfJourney(14)` and `{{date+14}}`; `docs/journeys/README.md` and the project skill
  `explain-journey` for how a page is brought up to date.
- `docs/RUNBOOK.md` section 5.3, the open item, and section 5.13, where it was seen.

## How to prove it

The failure is not played again: it is recorded in `docs/RUNBOOK.md` section 5.13, and it
shows only when the day 14 days ahead is a Monday or a Wednesday.

1. **The order that failed at the release**, after the fix: `calendar.test.ts`, then the
   whole of `assistant.test.ts`, twice in a row on the same tables, without a restart, each
   with `DYNAMODB_PORT=8002 RUN_INTEGRATION=1 npm run test:integration -w backend -- <file>`.
2. The short check: `npm run typecheck`, `npm run lint`, `npm run test:unit`. The root
   `verify` is not run here; it runs before the next deploy.

The local API has stalled before (`docs/RUNBOOK.md` section 5.3): a request that gets no
answer for three minutes while `docker ps` shows no container starting is a stall, not a
slow start. Tell me; I restart `local:api`. A second stall on the same request is a stop.

## What changes with it

- `backend/tests/integration/assistant.test.ts` and `fake-claude/answers.json`, as above.
- `docs/journeys/backend/assistant-two-calendars.md`, checked with `explain-journey` against
  the changed block, in the same commit.
- `docs/RUNBOOK.md` section 5.3: the open item closed, with the commit; `docs/COMMANDS.md`
  section 4 or 3, if what a journey leaves behind is listed there and changes.
- Nothing under `backend/src`, `shared/` or `frontend/`.

## How we work

- Messages to me are short: what was done, then what I must decide or do. Questions one at a
  time.
- The local stack: the session may stop and restart it without asking in this work, but
  never runs the back end's and the front end's journeys at the same time.
- Commit only on my word: one commit on `main`, the brief included. The push on my word.

## Acceptance

- The block "a proposal over two calendars" passes after `calendar.test.ts` on the same
  tables, on any weekday, and so does the whole of `assistant.test.ts`, twice in a row.
- What steps 3 and 4 of "The fix" found is said, and anything else that could fail is fixed or
  written as an open item.
- A failed `openWindow` names the error code.
- The journey's page matches the test; `docs/RUNBOOK.md` section 5.3 is closed for it.
- `typecheck`, `lint` and `test:unit` green; after the commit, `git status` shows only the
  untracked files that were there before.
