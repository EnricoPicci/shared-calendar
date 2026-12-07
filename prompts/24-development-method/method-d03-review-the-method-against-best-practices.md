# Review the method against the labs' best practices

Review the method we follow to develop with Claude Code, against what Anthropic and the other
AI labs publish today on developing software with agents. Tell me where it stands.

## What we want

- An honest review, not a complacent one: do not praise what is merely usual, and do not hunt
  for faults that are not there. Where the method is right, say so in one line and move on.
- Each finding sets a practice beside what we do: the practice, its source, what the method
  does, and the verdict: in line, behind, ahead, or different on purpose.
- Sources read now, not remembered: the labs' own pages (Anthropic first, then OpenAI, Google
  and others that publish on it), each with its address and the date read. A practice only one
  blog repeats is not a best practice: say how well each one is supported.
- The whole method: the truth documents, the rules files, the briefs, the plans and their
  stops, the checks and the gate, the cloud's safety, the learning, the limits it admits.
- What the labs advise and we do not do at all: say it, with what it would cost us and what
  it would give. And the other way: what we do that no lab asks for, and whether it earns
  its cost.
- At the end, the changes you would make, in order of worth, each in one or two lines. Your
  own opinion, plainly, even against our habits.
- Plain words, no term left unexplained.

## What to produce

`docs/DEVELOPMENT_METHOD_REVIEW.md`, and its line in `docs/FOLDER_STRUCTURE.md`. It is not a
source of truth. Touch no code, no rule and no other document: the changes are proposed, not made.

## What to read first

- `docs/DEVELOPMENT_METHOD_GUIDE.md` and `docs/DEVELOPMENT_METHOD.md`.
- The root `CLAUDE.md` and `.claude/rules/`.
- `docs/MULTI_CALENDAR_PLAN.md`, as the method at work.

## Settled already

1. The measure: the labs and well-known practitioners count the same.
2. The object: the method as the guide tells it, taken at its word. The other files are read
   only to understand the guide.
3. The reader: also someone outside the project who has only the guide.
4. The size: the ten or so findings that matter told in full, every other practice one row of
   a table.
5. The sources: the list agreed with the Product Owner, labs and practitioners, as the review's
   own table names them, with five of DORA's capability pages. What rests on DORA alone is weak.
6. No figures from `docs/DEVELOPMENT_METHOD.md`: the review travels with the guide, and weighs
   cost in words.
7. Where a lab contradicts itself across dates, the newest page is followed, and said.
8. Simple words: short sentences, every technical word explained at its first use, and each
   finding opens by saying what the matter is and why it concerns the reader.

Ask first what is not clear. Then give me the list of sources and the outline for review before
writing the document.
