# A guide to developing software with an agent

## 1. What this guide is

This is a guide to agentic development: a way of building software in which an AI agent writes
the design, the plan, the code, the tests and the records, and people say what is wanted and
decide. It tells you what to do first and what to do next, whether you are the person who owns
the product or the developer who sits with the agent.

The agent starts every conversation with no memory of the one before. So the method is mostly
two things: written documents that carry the memory of the project, and fixed points where the
agent stops and a person decides. The guide shows how to set up both, and how to take one piece
of work through them.

It has four parts:

- **Part A, what to set up once** (section 3): the documents that hold the truth, the rules the
  agent reads, the checks, the gate in front of a deploy.
- **Part B, the path of one piece of work** (section 4): from the brief, a short text that says
  what is wanted, to the record of its release.
- **Part C, learning** (section 5): how a mistake becomes a rule or a check.
- **Part D, the limits** (section 6): what the method does not cover and where it strains.

Each step says the same five things: what to do, who does it, what comes out, how to know it
is done, and one example. Section 2 holds the whole path on one page; read it first, then open
a step when you are at it.

**The examples.** Every example comes from one real project, built this way from its first day
by one person and Claude Code, Anthropic's coding agent. The project is a web application of
shared calendars: a professional publishes the hours when they are free, and their clients
book appointments. It runs in a public cloud. You need to know nothing more about it: each
example says what it shows, and gives the path of its file for a reader who has the project
open. The steps do not depend on that product or on that cloud.

**The words.** Three roles appear in every step: the Product Owner, the operator and the
agent. They are roles, not people: one person may hold two. Appendix A explains them and every
other word the guide uses.

---

## 2. The path on one page

```mermaid
%%{init: {'theme': 'default'}}%%
flowchart TD
  subgraph all["Developing with an agent"]
    direction TB
    subgraph setup["Part A: set up once"]
      direction LR
      S1["Truth documents"]
      S2["Rules the agent reads"]
      S3["Checks"]
      S4["Deploy gate"]
      S1 --- S2 --- S3 --- S4
    end
    subgraph path["Part B: one piece of work"]
      direction TB
      B1["Brief<br/>the Product Owner writes"]
      B2["Questions<br/>the agent asks"]
      B3["Design<br/>the agent writes, a person reviews"]
      B4["Plan, with its stops<br/>the agent writes, a person agrees"]
      B7["Step<br/>the agent builds and checks"]
      B8["Stop<br/>a person reads and decides"]
      B9["Commit<br/>the step is recorded"]
      B11["Gate, then deploy<br/>the operator runs it"]
      B12["Record and tag"]
      B1 --> B2 --> B3 --> B4 --> B7 --> B8
      B8 -->|accepted| B9
      B8 -->|sent back| B7
      B9 -->|next step| B7
      B9 -->|last step| B11
      B11 --> B12
    end
    subgraph learn["Part C: learning"]
      L1["Something went wrong<br/>it becomes a rule or a check"]
    end
    setup --> path
    path -->|a mistake| learn
    learn -->|written into| setup
  end
```

**Once, before the first piece of work:**

| Step | What | Who |
|---|---|---|
| A1 | Write the documents that hold the truth, and say which one wins | the agent writes, the Product Owner agrees |
| A2 | Write the rules the agent reads at every session | the agent writes, a person agrees every line |
| A3 | Build the checks, and the table that says which change needs which | the agent |
| A4 | Make a copy of the cloud on the developer's machine | the agent builds, the operator starts it |
| A5 | Put a gate in front of the deploy | the agent |
| A6 | Write who may touch the cloud, and keep the keys with the operator | the operator |
| A7 | Decide where briefs, plans, records and tags are kept | the agent proposes, a person agrees |

**For each piece of work:**

| Step | What | Who |
|---|---|---|
| B1 | Write the brief | the Product Owner |
| B2 | Answer the agent's questions, keep the summary | the agent asks, the Product Owner answers |
| B3 | Review the design | the agent writes, the Product Owner reviews |
| B4 | Agree the plan: small steps, each with its check | the agent writes, the Product Owner agrees |
| B5 | Set the stops and what the agent may do between them | the Product Owner |
| B6 | Give the work its own branch and folder | the developer |
| B7 | Build one step | the agent |
| B8 | Stop: read the report, accept or send back | the Product Owner |
| B9 | Commit the step | the agent, on a person's word |
| B10 | Start again in a new session, when one ends | the agent |
| B11 | Pass the gate and deploy | the operator |
| B12 | Write the record, tag the release, merge | the agent writes, the operator tags |

Steps B7 to B9 repeat for every step of the plan.

---

## 3. Part A: what to set up once

Set these up before the first piece of work, small. A first version of each is enough: they
grow by part C. In a new project the set-up is itself the first piece of work, and it can
follow part B: a brief, questions, a design, a plan.

### A1. The documents that hold the truth

- **Do.** Choose a small set of documents that say what the software does: its behaviour, its
  data, its security rules, what the product is for. Declare them the truth. Give them an
  order: say which one wins when two disagree. Name the other documents (a guide for a
  newcomer, the operator's steps) as *not* the truth: when one of those disagrees with the
  truth or with the tests, it is the one that gets fixed.
- **Who.** The agent writes them from what the Product Owner says; the Product Owner reads and
  agrees. They are the first thing the first piece of work produces.
- **Comes out.** One architecture document to start with, and a list of "where the truth
  lives" at the top of the rules file (step A2).
- **Done when.** A person who reads only these documents can say what the software must do,
  and nothing a session needs lives only in someone's head.

> **Example.** The project's rules file opens its list of documents with the order between
> them: "`docs/ARCHITECTURE.md`: the behaviour, the API contract, the data model and the
> security rules. On any conflict, the architecture wins." Further down, a second list starts
> "Not sources of truth; when one disagrees with the documents above or with the tests, it is
> the one that is fixed". File: `CLAUDE.md`, section "Where the truth lives".

### A2. The rules the agent reads

- **Do.** Write one file that the agent loads at the start of every session. Put in it only
  what every session needs and could not learn from the code: what the project is, where the
  truth lives, the working rhythm (one step, then a stop), the hard rules of the design, the
  rules of safety in the cloud, the everyday commands. Put what concerns one part of the code
  in a file beside that part, and what concerns one kind of file in a rule that loads only
  when such a file is opened.
- **Do also.** Give the rules file rules of its own, and write them in it: it stays short; a
  fact has one home and is said once; an instruction is concrete enough to check ("run the
  lint", not "keep the code clean"); it holds no history. The agent's attention to this file
  is your control, and a long file is read badly.
- **Who.** The agent drafts; a person agrees every line, because every line will be obeyed.
- **Comes out.** With Claude Code: `CLAUDE.md` at the root of the repository, a `CLAUDE.md` in
  each large folder, and files under `.claude/rules/`, each with the list of paths it
  applies to.
- **Done when.** A new session, given a small task and nothing else, reads the right documents
  first, runs the right check, and stops where you want it to stop. Try it.

> **Example.** The project keeps a rule for one kind of file, the briefs. It starts with the
> paths it applies to (`prompts/**`), so the agent reads it only when it opens a brief, and it
> says: "It fits on one screen: about 40 lines at most." File: `.claude/rules/briefs.md`.

**What the agent must offer.** The guide names Claude Code and its files because that is what
the project used. Another agent serves if it offers the same four things: a file it reads
whole at the start of every session; narrower rules it loads by folder or by kind of file; the
ability to read the repository and run commands on the developer's machine; and a way to ask
the person before a command runs. The method was not tried with another agent.

### A3. The checks

- **Do.** Build checks at several levels, each a command:
  - *static*: programs that read the code without running it and find mistakes of type and
    of style;
  - *unit tests*: fast tests of each piece alone, with no network;
  - *journeys*: slower tests that play whole uses of the software, from signing in to the
    result, against the local copy (step A4);
  - *the walk*: a script that opens every screen in a real browser and looks at it;
  - *the smoke test*: a short test of the deployed software, in the cloud.
- **Do also.** Write a table: each kind of file, and the checks a change to it needs before a
  commit and before a deploy. Then one command that reads the files changed and runs exactly
  those checks. Neither the agent nor a person chooses the level. A file in no row asks for
  every check.
- **Do also.** Ask that every line of the code is run by a test, and let the checks refuse a
  change that lowers that. A person does not read every line the agent writes: the tests are
  the main proof that the work is right.
- **Who.** The agent builds them. The Product Owner decides the table's rows that carry risk:
  what may never be in a light row.
- **Comes out.** The commands, the table as a file a script reads, and its description in the
  architecture document.
- **Done when.** One command, run after any change, says what it will check and why, runs it,
  and fails when the change is wrong. Prove the last part: break something on purpose.

> **Example.** Two rows of the project's table. A change to documents asks for the lint only.
> A change to the server's code asks for "static, unit, the journeys changed or added" before a
> commit, and before a deploy for the full proof and then the smoke test. The command is
> `npm run check`; with `-- --plan` it says what it would run and why, and runs nothing.
> Files: `docs/ARCHITECTURE.md` section 8.1, `scripts/change-kinds.mjs`.

### A4. A copy of the cloud on the developer's machine

- **Do.** Make the software run whole on the developer's machine, on emulators: programs that
  imitate the cloud's services. The journeys and the walk of step A3 run against it. It needs
  no cloud account, costs nothing and can be emptied at will.
- **Who.** The agent builds it. The operator decides who starts and stops it: write that in
  the rules file, because a session that restarts it under another session's feet breaks
  that session's tests.
- **Comes out.** A command that starts it with known test data, one that stops it, and a
  page that lists the commands and the emulators' quirks.
- **Done when.** The agent can build and check a whole step with the network cable out,
  except for what only the real cloud can show.

> **Example.** The project's rules file says in one line what the local copy is: "Local
> development uses the Docker stack (DynamoDB Local, dynamodb-admin, cognito-local, a fake
> Claude, a fake mail) […]: no AWS account." The names are the emulators of the database, of
> the sign-in service, of the AI model and of the mail service. File: `CLAUDE.md`, section
> "Cloud safety"; the commands in `docs/COMMANDS.md`.

### A5. The deploy's gate

- **Do.** Make the deploy command refuse unless it finds fresh proof that the checks passed on
  exactly the files it is about to deploy. The proof is a *stamp*: a small file that only a
  green run of the checks writes, holding the commit it ran on and the time. The deploy
  refuses when the stamp is missing, is too old, names another commit, or when a file changed
  since. A refusal says why, and names the command that gives the proof.
- **Do also.** Write in the rules file that the gate is never bypassed.
- **Who.** The agent builds it; nobody can argue with it afterwards, the operator included.
- **Comes out.** A script that every deploy command calls first.
- **Done when.** A deploy tried on an unchecked change refuses, and a deploy tried an hour
  after the checks refuses too. Try both before the first real deploy.

> **Example.** The project's gate allows a stamp thirty minutes. When it refuses, it prints
> two lines such as: "Deploy refused: verify passed 45 minutes ago; the limit is 30." and
> "Run … on a clean, committed tree, then deploy within 30 minutes." with the command in the
> place of the dots. File: `scripts/deploy-gate.sh`.

### A6. The safety of the cloud, and who holds the keys

- **Do.** List the commands that create, change or delete something in the cloud, or that
  cost money. Write in the rules file that the agent never runs one unless told to in the
  current request. Decide who the operator is: the person who runs those commands in their
  own terminal and types every password. Write what must never appear in a log or in a
  message: passwords, keys, people's names and addresses.
- **Who.** The operator decides; the agent writes it down.
- **Comes out.** A short section of the rules file, in bold where a breach does damage.
- **Done when.** A session asked to "deploy it" without more answers with the command and
  waits, and no password has ever been typed into a session.

> **Example.** "Never run `sam deploy`, `sam delete`, `npm run deploy` […] or an `aws` command
> that creates, changes or deletes resources unless explicitly instructed in the current
> request." The first names are the project's deploy and delete commands. File: `CLAUDE.md`,
> section "Cloud safety".

### A7. Where things are kept

- **Do.** Decide four places, and write them in a document on the layout of the repository:
  - *the briefs*: a folder, with a numbered folder per theme of work and the briefs numbered
    inside it, so that what was asked can be read later in the order it was asked;
  - *the plans*: one document per piece of work, beside the truth documents;
  - *the release record*: one document with a section per release;
  - *the tags*: a version name fixed on the commit of each release.
- **Who.** The agent proposes; a person agrees.
- **Comes out.** The layout document, and empty folders.
- **Done when.** Anyone can answer "where does a new brief go?" from the document alone.

> **Example.** "`prompts/` holds one numbered folder per theme of the work, in the order the
> themes were taken up […]. A brief goes in its theme's folder and is numbered in sequence
> inside it; a new theme gets the next number." File: `docs/FOLDER_STRUCTURE.md` section 8.

### A8. Starting on a project that exists already

**This was not tried.** The example project was built this way from its first day. What
follows is how the same set-up would be reached from the other side, as reasoning, not as
experience.

- Start with A6 and A5: the safety of the cloud and the gate cost little and protect at once.
- For A1, do not describe the whole system. Before each piece of work, have the agent write
  the truth document for the part that work will touch, from the code, and have a person who
  knows that part correct it. The truth grows with the work.
- For A3, the table of checks can only be as strict as the tests that exist. A part with no
  tests has no proof: say so in the table, and let the first step of a piece of work there be
  its tests.

Expect the agent's reading of old code to be confident and sometimes wrong, and plan the
person's review of those first documents as real work.

---

## 4. Part B: the path of one piece of work

The examples follow one piece of work of the project, from its questions to its release. The
application held one calendar; the work made it hold several, each with its own Administrator,
and let one person book in more than one. It changed the data, the accounts, every screen
and the security rules, so it shows every step. Its files are the folder
`prompts/15-multi-calendar/` and the plan `docs/MULTI_CALENDAR_PLAN.md`.

### B1. Write the brief

- **Do.** Write a short text file that says what is wanted. Keep to one screen and to this
  order: one line on what to do; what you want, in a few bullets; what to produce and what
  not to touch; what to read first; the questions to settle, numbered; one closing line that
  tells the agent to ask what is not clear before it starts, and what must come back for
  review. Leave out anything the documents already say: point at the document. Name no
  checks: the table of step A3 chooses them.
- **Do also.** Say what kind of session this is. A first brief asks for a design and no code.
- **Who.** The Product Owner. The agent may tidy the wording when asked; the content is the
  Product Owner's.
- **Comes out.** One file in the theme's folder, kept for good.
- **Done when.** A person who knows the project could start from it, and it holds no detail
  that belongs in the design.

> **Example.** A brief of the project that asks for a document, not for code, so it reads
> without knowing the application. It opens "Write a document that describes the method we
> followed to develop this app", lists what is wanted in seven bullets, says what to produce
> and "Touch no code and no other document", names four things to read, and closes: "Ask
> first what is not clear. Then give me the outline for review before writing the document."
> File: `prompts/24-development-method/method-d01-describe-the-development-method.md`. The
> briefs of the piece of work followed below are longer than this shape allows, which is why
> the example is another one.

### B2. Answer the questions

- **Do.** Start a session with the brief. The agent reads the documents it names, then asks.
  Answer one question at a time. When the agent recommends an option, ask what it rests on,
  and answer from the real use of the product: the agent tends to recommend what is simplest
  to build, and it cannot know your users. Tell your real case rather than choosing among
  its options when none fits.
- **Do also.** Let the agent check facts in the supplier's documentation while a question is
  open, and ask it what it found that you did not ask about.
- **Do also.** For a design that matters, have the agent write a summary of the conversation
  into the briefs' folder: what it proposed, what you answered, what it became.
- **Who.** The agent asks and proposes; the Product Owner decides every answer.
- **Comes out.** The decisions, and the summary.
- **Done when.** The agent says it has no question left, and you can say in one sentence what
  will be built.

> **Example.** The agent's first question was whether a client belongs to one calendar or to
> several, and it recommended one. The summary keeps the exchange in a table of three
> columns. Its first row: the agent first proposed "A User belongs to one calendar"; the
> Product Owner said "I have two personal trainers; I want to book on both with a single
> sign-in, and I do not want one to know about the other"; it became "One account per
> person, linked to calendars". File: `prompts/15-multi-calendar/cal-c01-conversation.md`.

### B3. Review the design

- **Do.** Have the agent write the design as a document: the behaviour, the data, the
  security rules, each decision numbered, the alternatives refused, the points still open,
  and which truth documents will change. Read it and question it until you could explain it
  to someone else. Ask for a picture where words do not carry it. No code exists yet.
- **Do also.** Look for the decision that is missing. A choice the design does not take is a
  choice the agent will take alone later, in the middle of a step.
- **Who.** The agent writes; the Product Owner reviews, and a developer if the Product Owner
  cannot judge the technical side.
- **Comes out.** A design document, with a list at its end of what the person must decide
  or do.
- **Done when.** That list is empty, and every decision has a number a plan can cite.

> **Example.** The design numbers its decisions in a table. One row: "K9: Only the super-user
> creates and deletes calendars, and names the Administrator of a new one. […] A calendar has
> exactly one Administrator, for its whole life". The plan and the code later cite "decision
> K9" instead of repeating it. File: `docs/MULTI_CALENDAR_ARCHITECTURE.md` section 2.

### B4. Agree the plan

- **Do.** Have the agent write the plan: the steps in order, each small enough to be checked
  and undone alone. A step says what it builds, the files, the tests, and the documents it
  merges into the truth. The plan's last part is the release, as a list of items.
- **Do also.** Before the plan is written, have the agent read the code the work will touch
  and try the facts the design rests on (on the local copy, or in a throw-away corner of the
  cloud that the operator runs). The plan lists what it found, numbered.
- **Do also.** When the work changes a screen, make the plan's first step produce pictures of
  the screen as it will be. Look at them before anything is built.
- **Who.** The agent writes; the Product Owner agrees the order and the size of the steps.
- **Comes out.** A plan document.
- **Done when.** Each step could be given to a session that knows nothing else, and you know
  which step is the last moment to change each decision cheaply.

> **Example.** One step of the plan, of four short entries: "Builds, with no route yet" (the
> functions that store a calendar and a person's link to it), "Files", "Tests" ("every row of
> the design's section 8.1 […]; the two items of a link never disagree, also when a
> transaction is refused") and "Documents" (the sections of the truth it merges). The plan's
> findings come before the steps; the first one counts the pieces the change will touch.
> File: `docs/MULTI_CALENDAR_PLAN.md`, step cal5 in section 4, the findings in section 3.

### B5. Set the stops and the permissions

- **Do.** Decide, for this plan, where the agent stops for your review. The standing rule is
  the safe one: one step, then a stop. For a long plan you may loosen it: group the steps in
  parts, let the agent go from step to step and commit each one inside a part, and stop at the
  end of each part. Put a stop after the step on which everything later is built.
- **Do also.** Write in the plan three lists: what the agent may do without asking, and that
  this holds for this plan only; what stays forbidden throughout (no deploy, no command
  against the cloud, nothing that costs money, no bypass of a check); and the cases in which
  the agent must stop in the middle of a part and ask.
- **Who.** The Product Owner. It is a decision on how much to trust the tests of this plan.
- **Comes out.** Two sections of the plan: the stops, and the rules of the run.
- **Done when.** You can say for each stop what you will look at there.

> **Example.** The plan has four stops. The second comes after the step that proves two
> Administrators cannot see each other's clients, and names what the Product Owner looks at:
> the test that proves it, explained in simple words. Its permissions are three, and the
> plan says: "The three permissions are not a general rule." Among the cases that stop the
> work in the middle: "A fact turns out false, or anything else proves the design wrong", and
> "A decision Claude Code is not comfortable taking alone." File:
> `docs/MULTI_CALENDAR_PLAN.md` sections 2.2, 2.3 and 6.3.

### B6. Give the work its own branch and folder

- **Do.** For a piece of work that takes more than a day, make a branch (a separate line of
  changes) and a worktree (a second copy of the repository in its own folder, on that
  branch). Run that work's sessions in that folder only. The main line stays equal to what
  runs in the cloud and can be deployed at any moment. Merge the branch once, after its
  release.
- **Who.** The developer makes it; the plan names it.
- **Comes out.** A folder and a branch, named after the work.
- **Done when.** A small urgent change can be made and released from the main line while the
  large work is half built.

> **Example.** The plan names where its permissions hold: "on the branch `multi-calendar`, in
> the worktree `../shared-calendar-multi-calendar`". The command that makes such a folder is
> `git worktree add ../shared-calendar-multi-calendar -b multi-calendar`. File:
> `docs/MULTI_CALENDAR_PLAN.md` section 2.2.

### B7. Build one step

- **Do.** Tell the agent to build the step. In this order it: builds the change with its
  tests; runs the checks the change needs (the command of step A3) until they are green;
  merges what the step decided into the truth documents; writes under the step a note called
  "As done". The note says what was built, what differed from the plan and why, and what the
  next step finds ready. When the step showed the plan wrong, the plan is corrected in the
  same change.
- **Who.** The agent. The person does nothing, unless the agent meets one of the cases of
  step B5 and asks.
- **Comes out.** The code, its tests, the documents changed, the note.
- **Done when.** The checks are green, the note is written, and the files changed are only
  the step's.

> **Example.** The note of the step shown in B4 lists what was built, then: "**Differed from
> the plan**, or decided in the work", with five entries. The first says that one item the
> step was to store is not written yet, because it belongs to a later step's change. The
> order of the work after each step is a list of six points in the plan. File:
> `docs/MULTI_CALENDAR_PLAN.md`, the "As done" note of step cal5, and section 6.1.

### B8. The stop

- **Do, the agent.** Report in one or two simple sentences what was done, then say plainly
  what the person must decide or do. Say the failures too. No long report unless asked.
- **Do, the person.** Read the note, the documents changed and the result. You are not asked
  to read the code. For the tests that matter most, read a page that explains the test in
  simple words, written by the agent and checked against the test. Look yourself at what no
  check sees: a screen, a wording. Then accept, or send the step back with what is wrong.
- **Who.** The agent reports; the Product Owner decides.
- **Comes out.** A yes, or a list of what to change.
- **Done when.** You could tell someone else what the step did and how you know it works.

> **Example.** At the plan's second stop the Product Owner read one page: the test of two
> Administrators, told as a story of who does what and what each must not see. Such pages
> live beside the tests' own files and change in the same commit as their test. File:
> `docs/journeys/backend/two-administrators.md`.

### B9. Commit

- **Do.** One commit per step, holding the step's code, tests, documents and note together.
  Its message says in plain words what the step built and names the step. The agent commits
  only when asked, or where the plan's permissions say it may. A commit already made is never
  rewritten; a step is undone by a new commit that reverts it.
- **Who.** The agent, on the person's word.
- **Comes out.** One commit.
- **Done when.** Nothing is left uncommitted, and the history reads as the plan's steps in
  order.

> **Example.** The plan's rule to undo a step: "`git revert <the step's commit>`: each commit
> holds one step, its tests, its documents and its note. […] Nothing is ever reset or
> amended." File: `docs/MULTI_CALENDAR_PLAN.md` section 6.5.

### B10. Start again in a new session

- **Do.** A session ends, by choice or because it grew long. The next one knows nothing. Tell
  it the plan's name and nothing else, and let it find where the work stands: the first step
  with no "As done" note, and the last commit that names a step. The two must agree. If
  files are changed and uncommitted, the step was interrupted: the agent reads the change
  against the step and goes on, or asks. It never throws the change away unasked.
- **Do also.** Put this procedure in the plan, so the new session finds it.
- **Who.** The agent.
- **Comes out.** A session that goes on from the right step.
- **Done when.** The agent says which step it is at and why, and you agree.

> **Example.** The plan's section for it has five points; the second reads: "Find where the
> work stands: the first step of section 4 whose 'As done' note is empty, and `git log
> --oneline` for the last commit that names a step. The two must agree." File:
> `docs/MULTI_CALENDAR_PLAN.md` section 6.4.

### B11. Pass the gate and deploy

- **Do.** Follow the plan's release list, one item at a time, each on the Product Owner's
  word. The agent runs the full checks locally, which write the stamp of step A5. The
  operator then runs the deploy in their own terminal; before saying yes, they read what the
  cloud says it will change and compare it with what the plan foresaw. Anything else is a
  stop. Then the smoke test in the cloud, and the operator's look: the real page on a real
  screen and a real phone, a real mail in a real mailbox.
- **Do also.** Decide before the deploy whether there is a way back to the version before,
  and write the answer in the plan.
- **Who.** The operator runs every command that changes the cloud and types every password.
  The agent runs local checks and commands that only read, proposes each command, and waits.
- **Comes out.** The new version in the cloud, checked.
- **Done when.** The smoke test passes, every item of the operator's look is a yes, and the
  cloud's alarms are quiet.

> **Example.** The release's list runs from "the full regression" to the tag and the merge;
> its heading says "Each item on the Product Owner's word, in this order." At the first
> deploy the gate held and the deploy still stopped at once, on a sign-in to the cloud that
> had expired: nothing was made, the operator signed in again and it went on. Files:
> `docs/MULTI_CALENDAR_PLAN.md` section 5; the operator's steps in `docs/RUNBOOK.md`
> section 2.5.

### B12. Record, tag, merge

- **Do.** Have the agent write the record of the release while it is fresh: who did what,
  what each check answered, what the cloud changed, what it cost, and what went differently
  from the plan. Correct the plan and the operator's steps by what really happened. Then the
  operator fixes the tag on the record's commit and merges the branch into the main line.
- **Who.** The agent writes; the operator tags and merges; the Product Owner says the
  release is closed.
- **Comes out.** A section of the release record, a tag, a main line equal to the cloud.
- **Done when.** Someone who was not there can answer "what exactly did we do that day?"
  from the record, and the plan says it is finished.

> **Example.** The record says what was foreseen and what happened, side by side. The plan
> had foreseen that the cloud would replace one component; the record: "**25 replacements,
> not the one section 2.5 foresaw** […] section 2.5 is corrected." It also says that a paid
> test cost nearly three times its forecast, and why. File: `docs/RUNBOOK.md` section 5.13.

---

## 5. Part C: learning

The method is not complete on its first day and is not meant to be. It grows each time
something goes wrong. This part says how, so that a mistake is paid for once.

### C1. When something goes wrong: who, and when

- **Who notices.** Anyone: the person at a stop ("I cannot follow this"), the agent in a
  step ("the plan says X and the code shows Y"), a check that fails, the operator's look
  after a deploy.
- **Who writes the rule.** The agent, when the person asks: "what rule or check would have
  caught this?" The person agrees the wording. Ask the question every time; the agent
  rarely proposes a rule against itself unasked.
- **When.** A small rule goes into the same change as the fix. A rule that needs a script, or
  that touches much of the code, is a piece of work of its own, with its brief. A fault that
  cannot be fixed now is written as an open item in the release record, never left to memory.

### C2. Where the rule is written

Choose the first row that fits. A rule a machine holds is worth more than a rule that is
read, because it holds when attention does not.

| What was learnt | Where it goes | Example in the project |
|---|---|---|
| Something a program can test | A check that fails, run with every change | A comment in the code that points at "section 10.2" and names no document cannot be followed. The lint now refuses a comment whose reference does not name its document: `scripts/doc-references.mjs` |
| A rule every session needs | The rules file | "Commit only when asked": `CLAUDE.md`, section "Working rhythm" |
| A rule for one kind of file | A rule that loads with that kind of file | A brief that repeats what the documents hold is long and read badly. The rule of one screen: `.claude/rules/briefs.md` |
| Which checks a change needs | The table of step A3 | A change of one screen need not pay for every check of the server: a lighter row, with its own proof, in `scripts/change-kinds.mjs` |
| A fact about the product | The truth document | A decision taken in a step, merged into `docs/ARCHITECTURE.md` in that step's commit |
| Something for this work only | The plan | The cases that stop the work in the middle: `docs/MULTI_CALENDAR_PLAN.md` section 6.3 |
| A way of working the person wants | The rules file | "End every task with one or two simple sentences on what was done": `CLAUDE.md`, section "Working rhythm" |

Do not leave a rule in the agent's own notes on one machine. What is not in the repository
does not exist for the next person or the next machine.

### C3. When the plan or the design proves wrong

It will. The rule is to say so, not to build something else quietly.

- The agent stops, says what it found and proposes the change to the document.
- The person decides. The design or the plan is corrected, in the same commit as the step.
- The "As done" note keeps what differed and why.

A plan that was corrected at many steps is the method working. A plan that was never
corrected was probably not compared with what was built.

### C4. Keeping the rules short

Every rule added makes the rules file longer, and a long file is obeyed less.

- When a new line would make the file too long, make room in the same change: move what
  concerns one part to that part's file, move reference material to a document and leave one
  line that points at it, delete what no longer earns its place.
- Let a check hold the limit.
- When a check takes over a rule, shorten the rule to one line that names the check.

> **Example.** The project's rules file ends with the rules about itself: "This file stays
> under 200 lines", "Nothing is said twice; no two files disagree", "No history and no status
> of finished work". A script that runs with the lint fails when the file reaches the limit.
> Files: `CLAUDE.md`, section "Changing these files"; `scripts/check-claude-files.mjs`.

---

## 6. Part D: what the method does not cover, and where it strains

### 6.1 Where it strains

Know these before you start. None has a cure here; each has something to watch.

- **The stops rest on your attention.** At each stop a person must really read. Inside a part
  of a long plan, steps are committed with nobody looking between them: what protects you
  there is the tests and the plan's limits, not a review. Loosen the stops only as far as you
  trust the tests.
- **The agent's first answer is often not the right one.** It recommends what is simplest to
  build, with confidence. If the Product Owner does not push back from the real use, the
  simplest design gets built. The speed of the work is set by how fast a person reads and
  decides, and its quality by how hard they question.
- **Plans do not hold as written.** Forecasts are wrong in both directions: what a step
  touches, what the cloud will change, what a paid test costs. The method absorbs this (the
  notes, the corrected plan). It does not prevent it.
- **The documents are heavy.** Keeping them true at every step is real work even when the
  agent writes, and a person cannot reread them all. Expect to merge designs into the truth
  documents once their work is done, to keep few places where a fact lives.
- **Some things only a person sees.** Whether a screen is pleasant on a phone, whether a
  text reads well in another language, whether a mail lands in the spam folder. Every release
  needs the operator's look, and it finds things the checks passed.
- **A check that no gate asks for is on the honour system.** If one of your checks costs
  money or needs a person, it is easy to leave out of the gate. The project has one, a paid
  test of its AI assistant, and its architecture document says plainly that no gate asks for
  it. Write such a check in the table all the same, and say that it is not enforced.
- **The local copy is fragile.** Emulators differ from the cloud and sometimes stall. The
  project's stalls now and then for a cause not found, and its only answer is a rule: stop
  and ask after the second stall. One machine runs one local copy, so two pieces of work in
  two folders cannot be tested at the same moment.
- **The operator is a bottleneck by design.** Every command against the cloud waits for a
  person. That is the safety rule working, and it is the slowest part of a release.
- **Some preferences escape the repository.** The agent keeps notes of its own on the
  developer's machine. In the project a few working preferences sit there and nowhere else,
  against the advice of section C2.

### 6.2 What it does not cover

The project the examples come from never did the following, so the guide cannot say how they
go:

- several people directing agents on the same code at the same time;
- a second person who reviews a change before it is recorded: the one who asked for the
  work is the one who accepted it;
- several agents working together on one piece of work;
- the handover of the project to a team that was not there when it was built, which is what
  the documents are meant to allow and what would test them;
- a long life in production, with many users, incidents and urgent fixes under pressure;
- an existing large system, with code that no document describes, as the starting point
  (section A8 is reasoning only).

---

## Appendix A. The roles and the words

### The roles

- **The Product Owner** says what is wanted, answers the agent's questions, takes every
  decision about the product, reviews the design and the plan, and accepts or refuses each
  step at its stop.
- **The operator** holds the keys to the cloud: runs every command that creates, changes or
  deletes something there, types every password, and looks at the deployed software with
  their own eyes.
- **The developer** is the person at the machine where the agent runs: starts the sessions,
  keeps the local copy running, makes the branches. Often the same person as the operator.
- **The agent** reads the documents, asks, proposes with a recommendation, writes the
  design, the plan, the code, the tests and the records, runs the local checks, reports
  honestly, and stops where the rules or the plan say stop.

What a person always decides: what is built; whether a design or a plan stands; whether work
is committed; every change to the cloud; everything that costs money; whether a release is
closed.

### The shape of a step in this guide

**Do**: what to do. **Who**: which role acts and which decides. **Comes out**: the file or
the state the step leaves. **Done when**: how to know it is finished. **Example**: one case
from the project, and the path of its file.

### The words

| Word | Meaning |
|---|---|
| Agent | An AI system that reads the repository, writes files and runs commands on the developer's machine. Here, Claude Code |
| Session | One conversation with the agent. It remembers nothing from one session to the next, except what is written in the repository |
| Repository | The folder that holds every file of the project, with the history of every change |
| Commit | One recorded change to the repository, with a message that says what it did |
| Branch | A separate line of commits, apart from the main line until it is merged |
| Worktree | A second copy of the repository in its own folder, on its own branch |
| Tag | A name, such as `v4.0.0`, fixed on one commit for good |
| The cloud | The supplier's computers on which the software runs for its real users |
| Deploy | Putting a version of the software into the cloud |
| Release | A deploy that is checked, recorded and given a tag |
| Brief | A short text file in which the Product Owner says what is wanted |
| Design | A document that says how the wanted thing will work, before any code |
| Plan | A document that cuts the work into steps, each with its check |
| Truth documents | The few documents declared to say what the software does; the code follows them |
| Rules file | The file the agent reads at the start of every session |
| Check | A command that passes or fails: it tests the code, or reads it for mistakes |
| Lint | A check that reads the files without running them and refuses what breaks a written rule |
| Unit test | A fast test of one piece of code alone |
| Journey | A test that plays a whole use of the software from start to end |
| Walk | A script that opens the screens in a real browser and checks what they show |
| Smoke test | A short test of the software as deployed in the cloud |
| Emulator | A program that imitates one of the cloud's services on the developer's machine |
| Local copy | The software running whole on the developer's machine, on emulators |
| Gate | The script that refuses a deploy without fresh proof that the checks passed |
| Stamp | The small file a green run of the checks writes; the gate's proof |
| Stop | A point where the agent reports and waits for a person's decision |

---

## Appendix B. Three skeletons to copy

Each is the bare shape. Fill it with your own product; the real file named under it shows
one filled in.

### B.1 A brief

```markdown
# <What to do, in one line>

<One or two sentences: what is asked and for whom.>

## What we want

- <A few bullets: what the result must be like. No detail the session will work out.>

## What to produce

<The files to write. What must not be touched.>

## What to read first

- <A few documents, by path.>

## The questions to settle

1. <One or two lines each.>

Ask first what is not clear. Then give me <what comes back for review> before <the work>.
```

A real one: `prompts/24-development-method/method-d01-describe-the-development-method.md`.
Its rule: `.claude/rules/briefs.md`.

### B.2 A plan's step

```markdown
### Step <name> — <what it builds, in a few words>

- **Builds:** <what exists after the step that did not before.>
- **Files:** <the files it changes or adds.>
- **Tests:** <what the new tests prove.>
- **Documents:** <the sections of the truth documents it merges.>

**As done (step <name>).** <Written by the agent after the step: what was built.>
**Differed from the plan**, or decided in the work:
- <What differed, and why.>
<What the next step finds ready. The documents merged.>
```

Around the steps, a plan holds: what is asked; what was decided before the first step; the
stops and the permissions; what planning found; the release as a list; the rules of the run
(the order after each step, where the work stops and asks, a session that starts in the
middle, how to undo a step).

A real one: `docs/MULTI_CALENDAR_PLAN.md`, step cal5.

### B.3 The rules file

```markdown
# <The file's name>

What every session needs. <Where the rest is: per-folder files, rules by kind of file.>

## What this project is
<Three or four lines.>

## Where the truth lives
- <Each truth document, what it holds, and which one wins on a conflict.>
Not sources of truth: <the other documents; they are the ones that get fixed.>

## Working rhythm
- One plan step at a time. <Its check.> Report honestly, stop for review. Commit only when asked.
- <How a task's last message reads.>
- When the implementation proves the design wrong, say so and propose the document change.

## Hard rules from the design
- <The few rules of the design that must never be broken, one line each.>

## Cloud safety
- **Never run <the commands that change the cloud or cost money> unless explicitly
  instructed in the current request.**
- **Never bypass the deploy's gate.**

## Everyday commands
<The short list.>

## Changing these files
- This file stays under <a limit>. A fact has one home. An instruction is concrete enough
  to check. No history.
```

A real one: `CLAUDE.md` at the root of the project.
