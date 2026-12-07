---
paths:
  - "docs/*_PLAN.md"
---

# A step of a plan: its order, its test writer and its second reader

Applies to every step of a plan in `docs/`. The root `CLAUDE.md` ("Working rhythm") holds the
rest: one step, its acceptance check, the stop, the commit only when asked.

## The order of a step

1. Build the change. On a step with new behaviour, write no test.
2. On a step with new behaviour: the test writer (below). The person judges each failing test.
3. Merge the documents the step names; write the step's "As done" note.
4. `npm run check`, until it passes.
5. At a stop, and after a key step: the second reader (below). Its report is saved unchanged.
6. The commit, when the person asked for it or agreed it in the plan.
7. At a stop: one or two sentences on what was done, then the reader's findings unchanged, then
   what the person must decide. A finding mended after the reader's report is a commit of its
   own.

## Key steps

A plan marks a step as key in its own heading, with one or two lines that say why: the step
holds a hard rule of `CLAUDE.md`, or the steps after it rest on it. The person agrees the marks
when they review the plan. Nothing else makes a step key.

## The two agents

Both are subagents of `.claude/agents/`, started with the Agent tool. Their prompt is these
three lines and nothing else, with no hint of what to look at or what was meant:

```
Plan: docs/<NAME>_PLAN.md
Step: <the step's name in the plan>
Base: <the commit the step stands on>
```

Wait for an agent's report and do nothing else meanwhile: the two never work at once, and
never beside a run of the journeys or the walk. A report you save or quote is copied from the
agent's output by a script, never typed again: a retyped report drifts from what was said.

## The test writer

The subagent `test-writer` (`.claude/agents/test-writer.md`) writes the step's tests, from the
documents first, then from the code for the lines no test runs.

- It runs on every step with new behaviour: something the code does that it did not do. Not on
  documents, a rename, a move, a change of instructions.
- A test of its own that fails is a finding, and **the person judges it, never you**: you built
  the code. Stop, and show the test, the document's sentence it rests on and what the code did.
  Change nothing until the person answers:
  - "the test is right": mend the code, then ask the same agent to run its tests again
    (SendMessage);
  - "the test is wrong": ask the same agent to change that test (SendMessage); never change a
    test yourself;
  - "the document is unclear": the person settles the document first, then the code or the
    test follows it.
- This stop holds inside a part too, whatever a plan allows.
- Quote its report in the step's "As done" note: its findings and how each was settled.

## The second reader

The subagent `second-reader` (`.claude/agents/second-reader.md`) reads the step's change against
the step and its design, with none of the building session's reasoning.

- It runs at each stop, on the last step before the stop, and after each key step. Not after the
  other steps of a part.
- Start it before the step's commit, so that it reads the change as it will be committed.
- Save its report word for word as
  `docs/checks/<the plan's file name without .md>/<step>.reader.md`, committed with the step.
  Answer a finding under the report, in a section "The builder's answers", never inside it.
- Show the findings to the person at the stop, unchanged, with your answer to each.
