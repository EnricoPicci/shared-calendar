# The method: how this application was developed with an agent

**Brief:** `prompts/24-development-method/method-d01-describe-the-development-method.md`.
**Not a source of truth.** This document describes how the work was done. The rules are the
root `CLAUDE.md`, the files of `.claude/rules/` and `docs/ARCHITECTURE.md`; where this document
and a rule disagree, the rule wins and this document is fixed.

---

## 1. What this document is

It is written for an executive who must understand what changes when software is developed by
an AI agent under the direction of people, and what to plan for before moving a team to that
way of working. It takes about fifteen minutes to read and holds no code.

It tells only what was done, as the project's repository shows it. The repository is the folder
that holds every file of the project together with the history of every change. Nothing here
is an ideal method or advice that was not followed. The application built, a calendar that
people share to book appointments, is the example and not the subject.

Each part ends with three short lines that set it beside a traditional life cycle:

- **Stays**: what an agile team already does and keeps doing.
- **Changes**: what is still done, but differently or by someone else.
- **New**: what has no counterpart.

The comparison is with an agile team: a backlog, sprints, user stories, review of the code by a
colleague, a testing phase, release management. Where an organisation that works by phases and
sign-offs (stage-gate) would see it differently, a line says so.

The words used throughout:

- **The agent**: Claude Code, an AI system that reads the repository, writes documents, code and
  tests, and runs commands on the developer's machine.
- **A session**: one conversation with the agent. The agent remembers nothing from one session
  to the next except what is written in the repository.
- **A commit**: one recorded change to the repository, with a message that says what it did.
- **A deploy**: putting a version of the application into the cloud, where real people use it.
- **A release**: a deploy that is checked, recorded and given a version number.

---

## 2. The method in one page

A person writes what is wanted and decides. The agent writes everything else: the design, the
plan, the code, the tests, the documents, the record of the release. Because the agent starts
every session with no memory, the written documents carry the memory of the project, and the
agent reads them before it changes anything. The method is mostly the discipline around those
documents and around the points where the agent must stop and a person must decide.

```mermaid
%%{init: {'theme': 'default'}}%%
flowchart TD
  subgraph path["The path of one piece of work"]
    direction TB
    A["1 Brief<br/>a person writes what is wanted"]
    B["2 Questions<br/>the agent asks, the person answers"]
    C["3 Design<br/>the agent writes, the person reviews"]
    D["4 Plan<br/>small steps, each with its check"]
    E["5 Step<br/>the agent builds and checks"]
    F["6 Stop<br/>the person reviews"]
    G["7 Commit<br/>the change is recorded"]
    H["8 Gate<br/>fresh proof, or the deploy refuses"]
    I["9 Deploy<br/>a person runs it"]
    J["10 Record and tag<br/>what happened, written down"]
    A --> B --> C --> D --> E --> F
    F -->|accepted| G
    F -->|not accepted| E
    G -->|next step| E
    G -->|last step| H
    H --> I --> J
  end
```

| # | Stage | Who acts | What a person decides |
|---|---|---|---|
| 1 | Brief | the Product Owner | what is wanted, and what must not be touched |
| 2 | Questions | the agent asks | every answer |
| 3 | Design | the agent writes | whether the design stands |
| 4 | Plan | the agent writes | the order, the size of the steps, where the work stops |
| 5 | Step | the agent | nothing, unless the agent meets something it must ask |
| 6 | Stop | the agent reports | whether the step is accepted |
| 7 | Commit | the agent, on the person's word | that it is recorded |
| 8 | Gate | a script | nothing: it cannot be argued with |
| 9 | Deploy | the operator | each command that changes the cloud |
| 10 | Record and tag | the agent writes, the operator tags | that the release is closed |

---

## 3. The path of one piece of work

The example followed here is the change that let the application hold several calendars, each
with its own administrator, where before it held one. It touched the data, the accounts, every
screen and the security rules, so it shows every stage.

### 3.1 The brief

A brief is a short text file, kept in the repository under `prompts/`, in which the Product
Owner says what is wanted. This one said in a few lines what must change, then set limits: the
session was for design only, no code; which documents must not be edited; what to read first;
and a list of points to settle "one question at a time". Every brief ends by telling the agent
to ask before it starts.

The first brief of the project was written as an instruction to play a role ("you are an
experienced architect"). The later ones dropped that and took a fixed shape: what to do, what
we want, what to produce and not touch, what to read, the questions to settle.

- **Stays**: someone who owns the product states the need in plain words.
- **Changes**: the brief is addressed to the agent and is precise about limits (what not to
  touch, what to read first), because the agent does what the text says and has no corridor
  conversation to correct it.
- **New**: the brief is kept, in order, beside the code. Anyone can read later what was asked
  and compare it with what was built.
- *Stage-gate*: the brief is far shorter than a requirements document. The detail is worked out
  in the session and lands in the design, not in the brief.

### 3.2 The questions

The agent read the existing documents and asked. This stage changed the result more than any
other, and not in the agent's favour. The summary of that session, kept in the repository
(`prompts/15-multi-calendar/cal-c01-conversation.md`), lists the agent's first proposals that
the Product Owner overturned. The agent recommended that a person belong to one calendar only,
because it was the simplest to build. The Product Owner answered with his real case, a client of
two professionals who must not learn of each other, and the whole model of accounts changed.
The same record lists what the agent brought unasked: a limit of the cloud service that forced
a different approach, and a way one administrator could have learnt about another's clients.

- **Stays**: the conversation between the person who knows the need and the one who knows the
  technology.
- **Changes**: it happens in one sitting, in writing, with the technical side able to check a
  fact in the supplier's documentation while the question is still open.
- **New**: the conversation is summarised into a file. The agent's wrong proposals are on the
  record beside the corrections.

### 3.3 The design

The agent wrote a design document: the behaviour, the data, the security rules, the decisions
numbered one by one, the points still open. The Product Owner reviewed it by asking questions
and three of his questions changed it. No code existed yet.

- **Stays**: design before build, reviewed by someone accountable.
- **Changes**: the design is written in an hour, not a week, so it is cheap to demand one for
  every piece of work and cheap to rewrite it. The reviewer's time becomes the scarce thing.
- **New**: the design is also the agent's instruction. A decision missing from it is a decision
  the agent will take alone later.
- *Stage-gate*: this is the design phase with its sign-off, kept; what goes is the wait between
  the phases.

### 3.4 The plan

The agent wrote a plan (`docs/MULTI_CALENDAR_PLAN.md`): steps in order, each small enough to be
checked and undone alone, each with the check that proves it. Before writing it the agent tried
the facts the design relied on, and the plan lists what it found.

The plan also fixed, in advance, where the work would stop. The project's standing rule is one
step, then a stop for the person's review, then the next step. For this long plan the Product
Owner loosened it on purpose: the steps were grouped in four parts, the agent could go from
step to step inside a part and commit each one without asking, and at the end of each part it
stopped. The plan writes down that these permissions hold for this plan only, and lists what
stays forbidden throughout: no deploy, no command against the cloud, nothing that costs money.
It also lists the cases in which the agent must stop in the middle of a part and ask
(`docs/MULTI_CALENDAR_PLAN.md` section 6.3), among them any sign that the design is wrong.

- **Stays**: work cut into small pieces, each with a definition of done.
- **Changes**: the plan is written by the one who will build, in full, before the first step.
  It replaces the sprint backlog; there was no sprint, and the unit of rhythm is the step.
- **New**: the plan states how much the agent may do unattended and where a person must look.
  That is a management decision, taken per piece of work and written down.

### 3.5 A step

For each step the agent built the change with its tests, ran the checks the change needed, and
wrote under the step a note called "As done": what was built, what differed from the plan and
why, the numbers. Then one commit per step, its message saying in plain words what the step
did. At a stop the agent reported in a short message what was built, what was found, and what
the Product Owner had to decide.

The rule for the report is to say the failures too. The notes do: steps record what the plan
had foreseen wrongly, and the plan is corrected in the same commit.

- **Stays**: small changes, each tested, each recorded.
- **Changes**: the review at the stop is not a colleague reading the code. The person reads the
  note, the documents and the result; for the tests that matter most, a page that explains the
  test in simple words (`docs/journeys/`).
- **New**: the note of what differed from the plan, written every time, by the builder.

### 3.6 The release

A deploy does not start unless a script finds fresh proof that the checks passed on exactly the
files about to be deployed (section 5.4). The operator, not the agent, ran every command that
changed the cloud, typed every password, and looked at the result on a real screen and a real
phone. The agent ran the local checks and read-only commands, and wrote the record.

The record of this release is in `docs/RUNBOOK.md` section 5.13. It says who did what, what
each check answered, what the cloud changed, what it cost, and what went differently from the
plan: a paid evaluation of the application's AI system cost nearly three times its
forecast because it had to be run twice, and the cloud replaced many more components than the
plan had foreseen. The plan was corrected. Then the release was given its tag: a name, such as
`v4.0.0`, fixed on one commit for good.

- **Stays**: a controlled release, with someone accountable who presses the button.
- **Changes**: the checklist is enforced by a script, not by a person remembering it.
- **New**: a written record of every release, detailed enough to answer "what exactly did we
  do that day", at almost no cost in a person's time.
- *Stage-gate*: the release sign-off stays with a person; the evidence for it is produced by
  the checks and not assembled by hand.

---

## 4. Who does what

Three roles. They are roles, not head counts.

**The Product Owner** says what is wanted, answers the agent's questions, takes every product
decision, reviews the design and the plan, and accepts or refuses each step at its stop.

**The operator** holds the keys to the cloud. They run every command that creates, changes or
deletes something there, type every password and address, and look at the deployed application
with their own eyes.

**The agent** reads the documents, asks, proposes with a recommendation, writes the design, the
plan, the code, the tests and the records, runs the local checks, and reports honestly. It
stops where the rules or the plan say stop.

What a person always decides, in this repository, with no exception found:

- what is to be built, and every choice about the product's behaviour;
- whether a design or a plan stands;
- whether work is recorded: the rule is "commit only when asked", loosened only inside a plan
  that says so;
- every change to the cloud, one command at a time;
- everything that costs money;
- whether a release is closed.

The agent never sees a password or a person's e-mail address: the operator types them in their
own terminal, and the rules forbid them in any log.

- **Stays**: the Product Owner's role, almost unchanged in its purpose.
- **Changes**: the Product Owner's load. They answer more questions, earlier, and read far more
  than in a team where developers settle details among themselves. The operator's role is the
  release manager's, narrowed to the acts that cannot be undone.
- **New**: a builder who must be told where its authority ends, in writing, and who then keeps
  to it.

---

## 5. What keeps the work safe and steady

### 5.1 The documents that hold the truth

A small set of documents is declared the truth: the architecture (behaviour, data, security),
the product specification, the designs of the larger parts. They have an order: on a conflict
the architecture wins. Other documents (the guide for a newcomer, the operator's steps, the
explanations of the tests) are declared *not* the truth: when one disagrees with the truth or
with the tests, it is the one that gets fixed. When the building shows the design wrong, the
rule is to say so and propose the change to the document, not to quietly build something else.

- **Stays**: architecture and specification documents.
- **Changes**: they are kept current at every step, because the builder reads them every time.
  In a traditional team they drift, and the team's memory fills the gap.
- **New**: an explicit order of precedence between documents.

### 5.2 The rules the agent reads

One file, `CLAUDE.md`, is loaded by the agent at the start of every session. It holds what the
project is, where the truth lives, the working rhythm, the hard rules of the design, and the
rules of safety in the cloud ("never run a deploy unless explicitly instructed in the current
request"). Narrower files load only when the agent opens a file of the kind they govern.

Where it could be done, a rule is also enforced by a machine: a check that runs with every
change and fails if the rule is broken. The rule on comments in the code, the rule that
permissions in the cloud are never broader than one function needs, the rule that every text a
person reads exists in every language: each has its check.

- **Stays**: coding standards and team conventions.
- **Changes**: they are written down completely. A convention that lives only in people's
  heads does not exist for the agent.
- **New**: the rule file is itself maintained under rules (it must stay short, say nothing
  twice, hold no history), because the agent's attention to it is the control.

### 5.3 The test levels

Tests are programs that check the application. Here they come in levels: fast checks of each
piece in isolation, slower checks that run whole journeys through the application on the
developer's machine, a scripted walk through every screen in a real browser, and a short test
of the deployed application in the cloud. A table (`docs/ARCHITECTURE.md` section 8.1) says
which levels each kind of change needs, and one command reads the files changed and runs
exactly those. The agent does not choose the level, and neither does a person.

Every line of the application's code must be exercised by a test, and the checks refuse a
change that lowers that.

- **Stays**: automated tests at several levels.
- **Changes**: the tests are written by the agent with the code, in the same step. There was
  no separate testing phase and no separate tester.
- **New**: the level of testing is decided by a table read by a script. And the tests carry
  more weight than before: they are the main evidence a person has that the agent's work is
  right, since the person does not read every line.
- *Stage-gate*: the test phase disappears as a phase; its exit criteria survive as the gate.

### 5.4 The deploy's gate

The command that deploys first looks for a stamp, a small file written only by a run of the
checks that passed. The stamp must be less than thirty minutes old, must name the exact version
about to be deployed, and no file may have changed since. Otherwise the deploy refuses and
names the command that would give the proof. The rule file tells the agent never to bypass it.

- **Stays**: a quality gate before production.
- **Changes**: it is a script, so it holds at any hour and under any pressure.
- **New**: nothing; this is good practice anywhere. It matters more here because the builder
  works fast and a person's eye is not on every change.

### 5.5 The worktrees

A branch is a separate line of changes; a worktree is a second copy of the repository, in its
own folder, on its own branch. Each large piece of work had its own. The main line stayed equal
to what ran in the cloud and could always be deployed, while a piece of work that took days
was designed and built beside it and merged once, after its release. Two pieces of work went on
in the same days this way, one being built while another was being designed.

- **Stays**: branches, and a main line kept releasable.
- **Changes**: the unit that gets a branch is a whole piece of work with its documents, not a
  developer's task.
- **New**: one session of the agent per folder, so several pieces of work can be in progress
  without one session's files confusing another's.

### 5.6 The tags and the records

Every release has a tag and a section of the release record. The tag is also used by the
machinery: the deploy compares the files with the last tagged release to decide how much proof
it must ask for.

- **Stays**: version numbers and release notes.
- **Changes**: the record is complete and written at once, because writing costs nothing.
- **New**: nothing.

### 5.7 The knowledge the work leaves behind

The method produces, as a by-product, a base of knowledge for whoever changes the application
next. The designs number each decision and the plans say where each one comes from. The
summaries of the conversations keep what was proposed and refused, and why. The notes under
each step and the release records set what happened beside what was planned. It is tested at
every session: the agent starts with no memory and must work from the documents alone.

It is proven for an agent, not yet for a person. It is ordered by when the work was done, not
by topic, and has no index of decisions. A reason often stays in the plan where it was taken
when the rule moves to the architecture. Only some pieces of work have a summary of their
conversation. A few working preferences sit in the agent's own notes on one machine, outside
the repository. And no person new to the project has yet tried to learn it from the documents.

- **Stays**: the wish for a record of decisions, which most teams have and few keep.
- **Changes**: the record is written as the work goes, by the builder, at almost no cost in a
  person's time.
- **New**: a reader with no memory uses it every day, so a gap shows at once.

---

## 6. How the method grew

The method was not designed at the start. Most of its rules were added after something went
wrong. One line each:

- Comments in the code cited "section 10.2" of no named document, and the Product Owner could
  not follow them. Since then a comment names the document by its path, and a check refuses one
  that does not.
- Briefs grew to several hundred lines, repeating what the documents already held. A rule now
  holds a brief to about forty lines and one screen.
- A review of the test levels found gaps: no gate asked for the walk through the screens before
  the page was released, and some checks were run only when someone remembered. The table and
  the second stamp came from that review.
- The same review found waste: a small change to one screen paid for fourteen minutes of
  checks that it could not make fail. A lighter lane for such changes was added, with its own
  proof.
- A test passed on a first run and failed on a second, depending on the day of the week. It
  was recorded as an open item, then fixed in a piece of work of its own.
- A style name reused by accident once hid a button. The rule for the screens now says to look
  for the name first.
- The stop after every step proved too slow for a plan of many steps. It was loosened per plan,
  with the limits written in the plan (section 3.4).
- For a change to a screen, the plan's first step now makes pictures of the screen as it will
  be, and the person looks at them before anything is built.

---

## 7. What it cost, and where it strained

- **The documents are heavy.** Keeping them true at every step is real work, even when the
  agent does the writing, and a person can no longer reread them all. The rule file had to be
  given rules against its own growth. Several designs were later declared "merged into" the
  main documents to reduce the number of places where a fact lives.
- **The plans did not hold as written.** The plan followed here was corrected at almost every
  step and at every stop. Forecasts were wrong in both directions: the cost of the paid
  evaluation, the number of components the cloud would replace. The method absorbs this (the
  "As done" notes, the corrected plan); it does not prevent it.
- **The agent's first answer was often not the right one.** In the design session of the
  example, a good part of its opening recommendations were overturned by the Product Owner,
  and each time the reason was something the agent could not know: the real use, the real
  users. Without a Product Owner who pushes back, the simplest design to build would have been
  built.
- **The review rests on a person's attention.** At each stop someone must read and decide.
  Inside a part of a long plan, steps were committed with no person looking between them; the
  protection there was the tests and the limits of the plan, not a review.
- **Some things only a person sees.** Whether a screen is pleasant on a phone, whether a text
  in Italian reads well, whether a mail arrives and does not land in spam. Each release needed
  the operator's look, and it found things the checks had passed.
- **One check is still on the honour system.** The paid evaluation of the application's AI
  assistant is owed before certain deploys, and the architecture says plainly that no gate asks
  for it yet.
- **The local test environment is fragile, and one fault is unsolved.** The tool that imitates
  the cloud on the developer's machine sometimes stalls. It stalled on the day of the example's
  release and the gate's checks had to be run again. The plan's answer is a rule (stop and ask
  after the second stall), not a cure. Only one such environment can run on a machine, so work
  in two worktrees cannot be tested at the same moment.
- **The operator is a bottleneck by design.** Every command against the cloud waits for a
  person. That is the safety rule working, and it is also the slowest part of a release.

---

## 8. What this example did not try

The repository shows none of the following, so this document says nothing on how they would go:

- several people directing agents on the same code at the same time;
- review of a change by a second person before it is recorded: there are no pull requests, and
  the person who asked for the work is the one who accepted it;
- several agents working together on one piece of work;
- a handover of the project to a team that was not there when it was built, which is what the
  documents are meant to make possible and what would test them;
- a long life in production with many users, incidents and urgent fixes under pressure;
- an existing large system, with code no document describes, as the starting point.

---

## 9. What an executive must plan to change

Drawn only from the sections above.

1. **Where the people's time goes.** Almost none of it went to writing code. It went to writing
   what is wanted, answering questions, reviewing designs and plans, deciding at stops, and
   looking at the result. Plan for people whose main output is decisions and written intent.
2. **The Product Owner becomes the constraint.** The agent produces a design in an hour and
   waits. The speed of the work was set by how fast a person could read, answer and decide,
   and its quality by how hard that person pushed back.
3. **Review changes its object.** People reviewed intent, design, plans, reports and results
   far more than code. That works only if the tests can be trusted, so the investment in
   tests and in the gate comes first, not later.
4. **What was tacit must be written.** Conventions, the order of authority between documents,
   what must never be done in the cloud: all of it had to exist as text the agent reads. Plan
   the time to write it and the discipline to keep it short and true.
5. **Autonomy is set per piece of work, in writing.** How many steps the agent may take
   unattended was a decision taken plan by plan, with its limits listed. It was never a
   general setting.
6. **The irreversible acts stay with named people.** Recording work, changing the cloud,
   spending money, closing a release. This was the one part of the method never loosened.
7. **Expect the method to be built as you go.** Most rules here came from a mistake (section
   6). Plan for the mistakes to happen where they are cheap, and for someone to turn each one
   into a rule or a check.
8. **What the phases become.** Requirements, design, build, test and release all still exist,
   for every piece of work, but each takes hours and they follow one another without a queue
   between them. The gates between them remain; the waiting does not.

---

## 10. The figures

Counted from the repository on 2026-12-04, on the main line at commit `86b666f`. Nothing in the
sections above depends on this one.

| What | Figure |
|---|---|
| People | one, who held both the Product Owner's and the operator's role; one agent, Claude Code |
| Span of the work | 2026-10-27 to 2026-12-03, 38 calendar days; a commit on 29 of them |
| Commits on the main line | 290 |
| Releases (version tags) | 15, from `v1.0.0` to `v4.3.2` |
| Themes of work (folders of `prompts/`) | 23 |
| Brief files | 149, of which 7 are summaries of conversations; this document's own brief is one of them |
| Length of a brief before the rule of forty lines | half of them over 165 lines; the longest 557 |
| Plans (`docs/*_PLAN.md`) | 18 |
| Plan steps | 138, counted by their headings in the 14 plans that head each step "Step"; the other 4 name their steps another way and are not counted |
| Documents in `docs/` | 42, about 43,600 lines in all, not counting the pages of `docs/journeys/` |
| Rules the agent reads (`CLAUDE.md` files and `.claude/rules/`) | 10 files, 1,265 lines; the root file is held under 200 |
| Test files | 251, and 29 files of the walk through the screens |
| Worktrees, at the count | 3 beside the main folder; 9 branches beside the main line |

The example of section 3, several calendars:

| What | Figure |
|---|---|
| Design session | 2026-11-27 |
| Plan written | 2026-11-28 |
| Steps | 16, in 4 parts, built on 2026-11-29 |
| Released | 2026-11-30, as `v4.0.0` |
| Versions of the plan | 22 |
| The agent's first proposals overturned in the design session | 7 listed |
| Tests passed at the release's gate | 3,071 of the back end, 694 of the shared code, 3,710 of the page, and 351 in the journeys |
| The paid evaluation | 1.99 US dollars, against 70 cents foreseen |
