# The method in short: developing software with an agent

**The short version of** `docs/DEVELOPMENT_METHOD.md`, which holds the example, the comparison
part by part and the figures.
**Not a source of truth.** It describes how the work was done; the rules are the root
`CLAUDE.md`, the files of `.claude/rules/` and `docs/ARCHITECTURE.md`, and they win.

---

## 1. What this is

For an executive who must understand what changes when software is developed by an AI agent
directed by people. It tells only what was done in this project, as its repository shows: the
folder that holds every file together with the history of every change. Ten minutes, no code.

The agent is Claude Code: an AI system that reads the repository, writes documents, code and
tests, and runs commands on the developer's machine. It works in sessions, and it remembers
nothing from one session to the next except what is written in the repository.

---

## 2. The idea

A person writes what is wanted and decides. The agent writes everything else: the design, the
plan, the code, the tests, the record of each release. Since the agent has no memory, the
written documents are the memory of the project, and the agent reads them before it changes
anything. The method is the discipline around those documents, and around the points where the
agent must stop and a person must decide.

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

---

## 3. The path, stage by stage

- **The brief.** A short text, kept in the repository, in which the Product Owner says what is
  wanted, what must not be touched and what to read first. It always ends by telling the agent
  to ask before it starts. It takes the place of the user story, and it is far shorter than a
  requirements document: the detail is worked out afterwards.
- **The questions.** The agent reads the documents and asks. This stage changed the results
  more than any other. The agent's first recommendation was often the simplest thing to build,
  and the Product Owner overturned it with what the agent could not know: how real people would
  use the product. The conversation is summarised into a file, wrong proposals included.
- **The design.** The agent writes it before any code exists, and a person reviews it. It is
  written in an hour, so one can be asked for every piece of work. It is also the agent's
  instruction: a decision missing from it is one the agent will take alone later.
- **The plan.** Small steps in order, each with the check that proves it, each able to be
  undone alone. The plan also says where the work stops for review, and how far the agent may
  go unattended.
- **A step.** The agent builds the change with its tests, runs the checks, and writes a note:
  what was built and what differed from the plan. Then it stops and reports, failures included.
  The change is recorded (a commit) on the person's word.
- **The release.** A script refuses to deploy without fresh proof that the checks passed. A
  person runs every command that changes the cloud and looks at the result. The agent writes
  the record of what happened, and the release gets a version number fixed on it for good (a
  tag).

Set beside a traditional life cycle, every phase is still there: requirements, design, build,
test, release. Each takes hours and they follow one another with no queue between them. The
gates between the phases remain; the waiting does not. What goes is the sprint as the unit of
rhythm, the separate testing phase, and the review of code by a colleague.

---

## 4. Who does what

Three roles, not head counts.

- **The Product Owner** says what is wanted, answers the questions, takes every decision about
  the product, reviews the design and the plan, and accepts or refuses each step.
- **The operator** holds the keys to the cloud: runs every command that changes it, types every
  password, and looks at the deployed application with their own eyes.
- **The agent** reads, asks, proposes, writes, checks and reports. It stops where the rules or
  the plan say stop.

What a person always decides: what is built, whether a design or a plan stands, whether work is
recorded, every change to the cloud, everything that costs money, whether a release is closed.

---

## 5. What keeps the work safe

- **Documents that hold the truth.** A few documents are declared the truth, with an order
  between them when they disagree. They are kept current at every step, because the builder
  reads them every time. In a traditional team they drift and people's memory fills the gap.
- **Rules the agent reads.** One file is loaded at the start of every session: the working
  rhythm, the hard rules of the design, what must never be done in the cloud. A convention
  that lives only in people's heads does not exist for the agent. Where possible a rule is
  also enforced by a check that fails when it is broken.
- **Test levels.** Fast checks of each piece, slower checks of whole journeys, a scripted walk
  through every screen, a test of the deployed application. A table says which levels each
  kind of change needs and a script applies it, so nobody chooses. The tests carry more weight
  than before: they are the main evidence a person has that the agent's work is right.
- **The deploy's gate.** No deploy without proof that is recent and matches exactly the files
  about to be deployed. It is a script, so it holds under pressure.
- **Separate copies for separate work.** Each large piece of work had its own copy of the
  repository on its own line of changes, merged once after its release. The main line stayed
  equal to what ran in the cloud.
- **Tags and records.** Every release has its version and a written record of what was done,
  what each check answered and what went differently from the plan.
- **A base of knowledge, as a by-product.** The decisions with their reasons, the proposals
  refused, and what happened beside what was planned are all written down as the work goes,
  for whoever changes the application next. It is tested daily by the agent, which starts each
  session with no memory. It is not yet proven for a person: it is ordered by when the work was
  done, not by topic, it has no index of decisions, and no newcomer has tried to learn from it.

---

## 6. How the method grew

It was not designed at the start. Most rules were added after something went wrong: comments
in the code that nobody could trace to a document; briefs that grew long by repeating the
documents; a release path where no gate asked for one of the checks; a test that passed or
failed with the day of the week. Each became a rule or a check. The stop after every step
proved too slow for a long plan and was loosened, plan by plan, with the limits written down.

---

## 7. What it cost, and where it strained

- **The documents are heavy.** Keeping them true at every step is real work, and a person can
  no longer reread them all.
- **Plans did not hold as written.** They were corrected at almost every step, and forecasts
  were wrong. The method absorbs this; it does not prevent it.
- **The agent's first answer was often not the right one.** Without a Product Owner who pushes
  back, the simplest design to build would have been built.
- **The review rests on a person's attention.** Where the agent ran several steps unattended,
  the protection was the tests and the plan's limits, not a review.
- **Some things only a person sees**: a screen on a real phone, a text in another language, a
  mail that arrives. Each release needed a person's look, and it found things.
- **Gaps remain.** One check is still owed by rule and asked for by no gate, and the test
  environment on the developer's machine has a fault that is not solved.
- **The operator is a bottleneck by design.** That is the safety rule working, and it is the
  slowest part of a release.

**What this project did not try**, so nothing is claimed about it: several people directing
agents on the same code; review by a second person; several agents on one piece of work; a
handover to a team that was not there; a long life in production; an existing large system as
the starting point.

---

## 8. What an executive must plan to change

1. **Where people's time goes.** Almost none went to writing code. It went to writing what is
   wanted, answering, reviewing, deciding and looking at the result.
2. **The Product Owner becomes the constraint.** The agent writes fast and waits. Speed was set
   by how fast a person could read and decide, quality by how hard that person pushed back.
3. **Review changes its object.** People reviewed intent, designs, plans and results far more
   than code. That works only if the tests and the gate can be trusted, so they come first.
4. **What was tacit must be written.** Conventions, the order of authority between documents,
   what is forbidden. Plan the time to write it and the discipline to keep it short and true.
5. **Autonomy is set per piece of work, in writing.** Never as a general setting.
6. **The irreversible acts stay with named people.** Recording work, changing the cloud,
   spending money, closing a release. This was the one part never loosened.
7. **Expect to build the method as you go.** Plan for mistakes to happen where they are cheap,
   and for someone to turn each into a rule or a check.
