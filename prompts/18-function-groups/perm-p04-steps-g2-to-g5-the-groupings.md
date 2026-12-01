Build steps g2 to g5 of `docs/FUNCTION_GROUPS_PLAN.md`, one after the other: `read`, then
`calendarWrite`, then the pair `mailStart` and `accounts`, then the pair `me` and `assistant`
with the local stack.

The steps are as the plan's section 5 writes them, and the plan is the brief; this file records
what was asked on top of it.

## The request (the Product Owner, 2026-12-01)

"Implement from g2 to g5, commit after each step without asking."

- `main` merged into the branch first (the plan's section 6).
- Each step with its own acceptance check (the plan's section 5) and **its own commit, made
  without asking**, so that each can be reviewed or reverted alone.
- The run stops early when a check fails or a step proves the plan wrong, and says why.
- Step g6, the release, is not part of this run: it waits for an explicit word.
- Nothing runs in the cloud.
