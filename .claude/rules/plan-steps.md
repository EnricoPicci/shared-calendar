---
paths:
  - "docs/*_PLAN.md"
---

# A step of a plan: its order and its second reader

Applies to every step of a plan in `docs/`. The root `CLAUDE.md` ("Working rhythm") holds the
rest: one step, its acceptance check, the stop, the commit only when asked.

## The order of a step

1. Build the change.
2. Merge the documents the step names; write the step's "As done" note.
3. `npm run check`, until it passes.
4. At a stop, and after a key step: the second reader (below). Its report is saved unchanged.
5. The commit, when the person asked for it or agreed it in the plan.
6. At a stop: one or two sentences on what was done, then the reader's findings unchanged, then
   what the person must decide. A finding mended after the reader's report is a commit of its
   own.

## Key steps

A plan marks a step as key in its own heading, with one or two lines that say why: the step
holds a hard rule of `CLAUDE.md`, or the steps after it rest on it. The person agrees the marks
when they review the plan. Nothing else makes a step key.

## The second reader

The subagent `second-reader` (`.claude/agents/second-reader.md`) reads the step's change against
the step and its design, with none of the building session's reasoning.

- It runs at each stop, on the last step before the stop, and after each key step. Not after the
  other steps of a part.
- Its prompt is these three lines and nothing else, with no hint of what to look at:

  ```
  Plan: docs/<NAME>_PLAN.md
  Step: <the step's name in the plan>
  Base: <the commit the step stands on>
  ```

- Start it before the step's commit, so that it reads the change as it will be committed. Wait
  for its report and do nothing else meanwhile.
- Save its report word for word as
  `docs/checks/<the plan's file name without .md>/<step>.reader.md`, committed with the step. Answer a finding under the report, in a section "The builder's
  answers", never inside it.
- Show the findings to the person at the stop, unchanged, with your answer to each.
