Build step g1 of `docs/FUNCTION_GROUPS_PLAN.md`: the mechanism of a function of several routes
and the two checks, with nothing grouped yet.

The step is as the plan's section 5 writes it ("Step g1"), and the plan is the brief; this file
records what was agreed on top of it.

## The rhythm agreed for the plan (the Product Owner, 2026-12-01)

- **g1 alone**, then a stop for review: every later step leans on its mechanism and its checks.
- **g2 to g5 in one run**, each with its own acceptance check and its own commit, so that each
  can be reviewed or reverted alone. The run stops early when a check fails or a step proves
  the plan wrong.
- **g6 alone**, on an explicit word: it is the release, with the deploy and the tag.

## What g1 builds

- `backend/src/lib/routes.ts`, `byRoute(table)`, with its unit test.
- `FUNCTION_ROUTES` and `GROUPED` in `eslint.config.js` (the plan's finding F8, built as
  proposed there).
- The test of the routes, `backend/tests/unit/lint/functionRoutes.test.ts`, its readers and its
  comparison tried on made-up cases first.
- The lint rule `local/function-entry` (`scripts/eslint-function-entry.mjs`) and its test.
- The test of `GATED_HANDLERS` reading its paths from `FUNCTION_ROUTES`.
- `src/functions/**` in the back end's coverage list.
- The documents of the plan's table for g1: `docs/ARCHITECTURE.md` section 12,
  `backend/CLAUDE.md`, `docs/FOLDER_STRUCTURE.md`, the plan's "As done".
- The trial of `sam local` with a function of two `HttpApi` events, on a scratch change of the
  template that is thrown away.

## What it does not

Group a function, change `backend/template.yaml` or `backend/scripts/local-seed.sh`, touch a
role, run anything in the cloud.

## Check

`npm run typecheck`, `npm run lint`, `npm run test:unit`; the trial's answer in the report.
Commit only when asked.
