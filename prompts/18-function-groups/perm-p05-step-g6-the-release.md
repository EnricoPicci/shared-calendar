Build step g6 of `docs/FUNCTION_GROUPS_PLAN.md`, the release `v4.1.0`: the 44 routes in their
eight functions, deployed in one update of the stack `shared-calendar-api`.

The step is as the plan's section 5 writes it, and the plan is the brief; this file records
what was asked on top of it.

## The request (the Product Owner, 2026-12-01)

"Step g6 of docs/FUNCTION_GROUPS_PLAN.md, the release v4.1.0. Write its brief first. Part A
now: merge main if it moved, compare the roles with the tag v4.0.0, run the full regression
and take the measures. Then stop before part B: the reads in the cloud, the deploy and the tag
each wait for my word."

- **Part A now, locally**, as the plan writes it: the merge with `main` if it moved; the roles
  of the new template against the unions of the roles of the tag `v4.0.0`, by a throw-away
  script in the scratch folder, every difference from the plan's section 4 explained or fixed;
  the full regression (the root `DYNAMODB_PORT=8002 npm run verify` with every journey of both
  packages, the whole `docs/FRONTEND_WALK.md`, `npm run smoke -w backend -- local`); the
  measures of `docs/FUNCTION_COUNT_OPTIONS.md` section 2.3 taken again.
- **Then a stop**, with an honest report, failures too. Nothing runs in the cloud in this
  part: no read of the log groups, no deploy, no tag, no push.
- **Each of the rest waits for its own word**: part B (the reads in the cloud), parts C and D
  (the deploy and the checks after it), the tag `v4.1.0` and part F's record. Part G is read
  some days later.
- Commit only when asked.
