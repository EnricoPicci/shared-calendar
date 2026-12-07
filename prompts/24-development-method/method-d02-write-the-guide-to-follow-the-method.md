# Write the guide to follow the method

Write a guide that explains the method step by step, in clear words, so that someone who wants
to develop software the same way knows how to proceed.

## What we want

- The reader wants to do it, not to judge it: someone who starts a piece of work with Claude
  Code and asks "what do I do first, and then?". Each step says what to do, who does it, what
  comes out of it, and how to know it is done.
- Two parts: what to set up once (the documents that hold the truth, the rules the agent reads,
  the checks, the deploy's gate), then the path of one piece of work, from the brief to the
  record of its release.
- The method as it is now, with the rules in force. No history: not how a rule came about,
  not what was tried before it.
- Learning is told as a part of the method itself: when something goes wrong, it becomes a
  rule or a check. Say who does it, when, and where the rule is written.
- One short real example per step, with the path of its file. The app is the example, not
  the subject: the steps must hold for another product and another cloud.
- Honest: what the method does not cover and where it strained, not softened.
- Plain words, no term left unexplained, no figures counted from the repository.

## What to produce

`docs/DEVELOPMENT_METHOD_GUIDE.md`, and its line in `docs/FOLDER_STRUCTURE.md`. It is not a
source of truth: it explains, and the rules win. Touch no code and no other document.

## What to read first

- `docs/DEVELOPMENT_METHOD.md`: what the method is. The guide says how, and does not repeat it.
- The root `CLAUDE.md` and `.claude/rules/`.
- `prompts/15-multi-calendar/` and `docs/MULTI_CALENDAR_PLAN.md`: one piece of work, whole.
- `docs/ARCHITECTURE.md` for the test levels and the gate, `docs/RUNBOOK.md` for a release.

## The questions to settle

1. The reader: a developer, a Product Owner, or both?
2. The start: a new project only, or also an existing one that has no such documents?
3. Models to copy: does the guide hold a model of a brief, of a plan's step and of the rules
   file, or only point at the real ones?
4. Claude Code by name, with its own files, or told so that it holds for another agent too?
5. The length: one sitting to read, or a reference to come back to at each step?

Ask first what is not clear. Then give me the outline for review before writing the guide.
