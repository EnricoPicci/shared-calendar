# Describe the method followed to develop this app

Write a document that describes the method we followed to develop this app with Claude Code,
for executives who must understand how an agentic software development life cycle works.

## What we want

- The reader is an executive, not a developer: plain words, no code, no term of the project
  left unexplained. Fifteen minutes to read.
- The purpose: help them see what they must plan to change if they move from a traditional
  life cycle to an agentic one. Each part of the method is set beside its traditional
  counterpart: what stays, what changes, what is new.
- Only what was actually done, shown by the repository: the briefs, the documents, the plans,
  the commits, the tags. No ideal method, no advice we did not follow, no history of features.
- The path of one piece of work, from the idea to the release: brief, questions, design, plan,
  small steps with a stop for review, checks, deploy, record. One diagram of it.
- Who does what: the Product Owner, the operator, the agent. What a person always decides.
- What keeps the work safe and steady: the documents that hold the truth, the rules the agent
  reads, the test levels, the deploy's gate, the worktrees, the tags.
- A rule that came from a mistake is worth one line: it shows how the method grew.

## What to produce

`docs/DEVELOPMENT_METHOD.md`, and its line in `docs/FOLDER_STRUCTURE.md`. It is not a source of
truth: it describes, and the rules win. Touch no code and no other document.

## What to read first

- The root `CLAUDE.md` and `.claude/rules/`.
- `prompts/`, folder by folder: the first and the last brief of each theme are enough.
- The plans in `docs/` (`*_PLAN.md`) and `docs/RUNBOOK.md` for the releases.
- `git log` and `git tag`, for the order and the rhythm of the work.

## Settled already

1. The method is told so that it does not depend on the size of this app: the reader must not
   conclude that it fits a small side project only. The app is the example, not the subject.
2. Figures counted from the repository (briefs, plan steps, releases, days, people) go in one
   last section, with the date they were counted, and nowhere else. The rest of the document
   reads whole without it, so that I can show the method with or without the figures.

Ask first what is not clear. Then give me the outline for review before writing the document.
