# A review of the method, against what is published on developing with agents

**Brief:** `prompts/24-development-method/method-d03-review-the-method-against-best-practices.md`.
**Not a source of truth.** This document gives an opinion on `docs/DEVELOPMENT_METHOD_GUIDE.md`
(here "the guide"). Every change it names is proposed, not made: the guide, the rules and the
code are as they were.

---

## 1. What this review is

The guide tells a way of building software with an AI agent: a program that reads the files of a
project, writes files and runs commands. This review sets that way beside what the makers of
such agents, and well-known people who use them, publish today. It says where the guide does
the same, where it does less, where it does more, and what I would change.

- **The object** is the guide, taken at its word. Its steps are named as the guide names them
  (A5, B8). A reader needs the guide and nothing else. Where a fact about the project behind the
  guide matters, a short note says so and is marked "outside the object".
- **The measure** is the list of sources of section 4, all read from the web on 2026-12-07.
  The AI labs (Anthropic, OpenAI, Google) and the practitioners count the same.
- **Honest in both directions.** What is merely usual gets one line. A fault is named only where
  a source and the guide's own text show it.

**The four verdicts**, used the same way throughout:

- **In line**: the guide does what the sources advise.
- **Behind**: the sources advise something useful and the guide does less, or nothing.
- **Ahead**: the guide does something useful that the sources do not ask for, or does it better.
- **Different on purpose**: the guide chose another way, for a reason it gives. This is not a
  fault in itself; the review says whether the reason holds.

**How well a practice is supported:**

- **Strong**: three or more sources say it, labs and practitioners both.
- **Fair**: two sources, or one lab that explains it at length.
- **Weak**: one source alone.

A practice with weak support is not a best practice. It is one voice.

**When a lab disagrees with itself**, the newest page is followed, and the finding says so.
The agents change fast, and advice of last year is sometimes withdrawn by its own author.

---

## 2. Where the method stands, on one page

The guide is sound where most sources are loudest: write down what the agent cannot know, plan
before building, work in small steps, give the agent checks it can run, keep the acts that
cannot be undone with a person. On these it is in line, and that is usual today, not special.

Its weak side is one idea seen from several angles: **the agent that builds is also the one
that says the work is good**. It writes the code, the tests, the note and the report, and no
one else looks. Findings 2, 4, 5 and 10 are that idea. Its second weak side is that its
strictest rules are sentences, not locks (finding 1). Its real strength is how it writes down,
plan by plan, what the agent may do alone (finding 8).

| # | The matter | Verdict | Support |
|---|---|---|---|
| 1 | A rule with no exception is held by the tool, not by a sentence | behind | strong |
| 2 | The one who judges the work is not the one who did it | behind; the largest gap | strong |
| 3 | Does a person read the code? | different on purpose | the sources are split |
| 4 | The tests carry the proof, and nothing proves the tests | behind | strong |
| 5 | Evidence, not the agent's word | behind, lightly | fair |
| 6 | The repository's documents as the truth | in line; ahead and behind in parts | strong, with one voice against |
| 7 | The weight of the path follows the size of the work | behind | strong |
| 8 | Stops, and what the agent may do alone | ahead in one part, too careful in another | strong |
| 9 | The proof is made on the agent's own machine; releases are large | different; behind in parts | fair |
| 10 | Nobody looks for what nobody noticed | behind | fair |
| 11 | The method only grows | behind | fair |

---

## 3. The words

The guide's own words (agent, session, commit, branch, check, lint, gate, stop) are in its
Appendix A. These are the words this review adds.

| Word | Meaning |
|---|---|
| Source | A page read for this review: a lab's or a practitioner's |
| Lab | A company that makes AI models and agents: Anthropic, OpenAI, Google |
| Rules file | The file the agent reads at the start of every session. `CLAUDE.md` for Claude Code, `AGENTS.md` for Codex, `GEMINI.md` for Gemini CLI |
| Context | Everything the agent has in front of it at one moment: the rules file, the files it read, the conversation. It is limited, and a crowded one is read less well |
| Deny rule | A setting of the agent's program that forbids a command. The program refuses it, whatever the agent decides |
| Hook | A small script that the agent's program runs by itself at a fixed moment, for example before every command. It can block the command |
| Sandbox | A closed area of the computer. A program inside it cannot touch files or the network outside it |
| Permission mode | The setting that says when the agent must ask a person before it acts |
| Subagent | A second agent that the first one starts for one task. It begins with a clean context and knows nothing of the first one's reasoning |
| Skill | A written procedure, kept in the repository, that the agent loads only when the task needs it |
| Spec | Short for specification: a document that says what the software must do, written before the code |
| CI | Continuous integration: a server, not the developer's machine, that runs the checks by itself each time a change is sent to it |
| Pull request | A change offered for review before it joins the main line |
| Main line, or trunk | The line of commits that everyone shares and that goes to the cloud |
| Test-first | Writing the test before the code, and seeing it fail, so that the test is known to test something |
| Coverage | The share of the code's lines that some test runs |
| Drift | The slow slide of the code or the documents away from good order, one small unseen step at a time |
| Harness | Everything built around the agent to guide it: rules, checks, scripts |

---

## 4. The sources

All read on 2026-12-07, whole unless the table says otherwise. Nothing is taken from memory.

**The labs**

| Source | Address | Page's date |
|---|---|---|
| Anthropic, "Best practices for Claude Code" | https://code.claude.com/docs/en/best-practices | none shown |
| Anthropic, "How Claude remembers your project" | https://code.claude.com/docs/en/memory | none shown |
| Anthropic, "Effective harnesses for long-running agents" | https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents | 2025-11-26 |
| Anthropic, "Harness design for long-running application development" | https://www.anthropic.com/engineering/harness-design-long-running-apps | 2026-03-24 |
| Anthropic, "Effective context engineering for AI agents" | https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents | 2025-09-29 |
| Anthropic, "Building effective agents" | https://www.anthropic.com/engineering/building-effective-agents | 2024-12-19; the page warns that much has changed |
| OpenAI, "Harness engineering: leveraging Codex in an agent-first world" | https://openai.com/index/harness-engineering/ | 2026-02-11 |
| OpenAI, "Best practices" for Codex | https://developers.openai.com/codex/learn/best-practices (it leads to https://learn.chatgpt.com/guides/best-practices) | none shown |
| Google Cloud, "Five Best Practices for Using AI Coding Assistants" | https://cloud.google.com/blog/topics/developers-practitioners/five-best-practices-for-using-ai-coding-assistants | 2025-10-07 |
| Gemini CLI, "Manage context and memory" | https://www.geminicli.com/docs/cli/tutorials/memory-management | 2026-05-13 |
| Google Cloud, "Announcing the 2025 DORA Report" | https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report | 2025-09-23; a summary |
| DORA, "Capability catalog" | https://dora.dev/capabilities/ | none shown; a list of one-line entries |
| DORA, "Version control" | https://dora.dev/capabilities/version-control/ | 2026-01-12 |
| DORA, "Working in small batches" | https://dora.dev/capabilities/working-in-small-batches/ | 2025-12-08 |
| DORA, "Trunk-based development" | https://dora.dev/capabilities/trunk-based-development/ | none shown |
| DORA, "Test automation" | https://dora.dev/capabilities/test-automation/ | 2025-07-17 |
| DORA, "Streamlining change approval" | https://dora.dev/capabilities/streamlining-change-approval/ | 2025-10-30 |

DORA is Google's research programme on how teams deliver software. Its full report of 2025 is
behind a form and **was not read**. A verdict that rests on DORA alone is marked weak.

**The practitioners**

| Source | Address | Page's date |
|---|---|---|
| Simon Willison, "Agentic Engineering Patterns", the index and its 16 chapters | https://simonwillison.net/guides/agentic-engineering-patterns/ | chapters undated; its introduction is of 2026-02-23 |
| Addy Osmani, "My LLM coding workflow going into 2026" | https://addyosmani.com/blog/ai-coding-workflow/ | 2026-01-04 |
| Birgitta Böckeler, "Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl" | https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html | 2025-10-15 |
| Birgitta Böckeler, "Context Engineering for Coding Agents" | https://martinfowler.com/articles/exploring-gen-ai/context-engineering-coding-agents.html | 2026-02-05 |
| Thoughtworks Technology Radar, "GitHub Spec Kit" | https://www.thoughtworks.com/en-de/radar/languages-and-frameworks/github-spec-kit | 2026-04-15; the page says it is not in the current edition |
| GitHub, "Spec-driven development with AI" | https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/ | 2025-09-02 |

Of Simon Willison's chapters, four were read in part, because they are about how models work
and about his own prompts, not about method: "How coding agents work", "GIF optimization tool",
"Adding a new content type", "Prompts I use". The other twelve were read whole.

---

## 5. The findings

### 5.1 A rule with no exception is held by the tool, not by a sentence

**The matter.** An agent reads its rules file and nearly always obeys it. "Nearly always" is
fine for a matter of style. It is not fine for "never deploy to the cloud by yourself". Think
of a sign on a door that says "do not enter", against a lock. The guide's strictest rules are
signs.

**The sources.** Support: strong. Anthropic's two pages for Claude Code, Böckeler, OpenAI.
- Anthropic: "`CLAUDE.md` is for guidelines, and Claude is allowed to decide a guideline doesn't
  apply."
- Anthropic: "your 'never' rules belong in deny rules or hooks". That is: in settings that the
  agent's program applies by itself.
- On writing a rule louder: "adding IMPORTANT probably won't fix it".
- Böckeler calls the belief that a written rule ensures a behaviour an "illusion of control".

**The guide.** Its checks and its gate are scripts, and step C2 says it well: "A rule a machine
holds is worth more than a rule that is read". But the rules it calls the most serious are
sentences: never run a command that changes the cloud (A6), never bypass the gate (A5), commit
only when asked (B9). A6 asks for them "in bold where a breach does damage". Bold is the louder
sign that Anthropic says does not help.

**Verdict: behind**, on the one part of the method the guide says is never loosened. The guide
does have one real lock: the operator holds the keys of the cloud (A6). It holds only while the
operator's signed-in session is not open in the same terminal where the agent runs, and the
guide does not say that.

*Outside the object:* the project behind the guide keeps no settings file with a deny rule or a
hook in its repository.

### 5.2 The one who judges the work is not the one who did it

**The matter.** Ask the person who wrote a text to check it, and they read what they meant, not
what they wrote. Agents do the same, and worse: they tend to praise their own work. In the
guide the agent writes the code, the tests, the note of what was done and the report. Nobody
else, person or agent, reads the code.

**The sources.** Support: strong. Anthropic twice, OpenAI, DORA, Osmani, Böckeler.
- Anthropic, on agents asked to judge their own work: they "respond by confidently praising the
  work—even when, to a human observer, the quality is obviously mediocre".
- Anthropic: "Separating the agent doing the work from the agent judging it proves to be a
  strong lever."
- Anthropic's Claude Code page offers a review by a subagent "that never saw your
  conversation", so it is not swayed by the builder's reasoning.
- OpenAI: "At OpenAI, Codex reviews 100% of PRs" (pull requests).
- DORA asks that a change be "approved by someone other than the author".

**Two cautions from the same sources.** A reviewer asked for faults "will always find
*something*", so it must be told to report only what affects correctness. And a second agent is
"worth the cost when the task sits beyond what the current model does reliably solo": on easy
steps it is waste.

**The guide.** Section 6.2 admits there is no second person. It says nothing of a second agent,
which costs minutes, not a salary.

**Verdict: behind. This is the largest gap.** The cure fits the guide's shape: a review by a
fresh agent at each stop (B8) and on the steps everything else is built on.

### 5.3 Does a person read the code?

**The matter.** In the guide the Product Owner reads notes, documents and plain-word pages about
the tests, and never the code (B8). So the code is a box that only agents open. The reader
should know that the sources do not agree on whether this is wise.

**The sources.** Support: split.
- For reading: Osmani, "Never commit code you can't explain". Willison names "cognitive debt":
  what a team owes when it no longer understands how its own code works.
- Against the need: OpenAI built a product this way, and says "Humans may review pull requests,
  but aren't required to."

**The guide.** It says plainly that the tests are "the main proof that the work is right" (A3),
and section 6.1 warns that the stops rest on the person's attention.

**Verdict: different on purpose**, and the reason holds for a Product Owner who is not a
developer. But look at what OpenAI put in the place of the human reader: other agents that
review every change, strict checks on the structure of the code, and a regular cleanup. The
guide puts tests alone in that place. So this choice stands only if findings 5.2, 5.4 and 5.10
are answered. Without them it is not "a person need not read the code". It is "nobody does".

### 5.4 The tests carry the proof, and nothing proves the tests

**The matter.** A test can pass and prove nothing. It may check the wrong thing, or check
nothing at all. If the same agent writes the code and then the test, the test tends to agree
with the code, right or wrong. The guide rests everything on the tests, and never asks how we
know the tests are good.

**The sources.** Support: strong. Willison at length, DORA, and Anthropic, GitHub and Osmani
more briefly.
- Willison: "It's important to confirm that the tests fail before implementing the code to make
  them pass." A test seen failing first is a test known to test something.
- DORA asks developers to write "unit tests before writing production code".
- Willison again: "Just because code passes tests doesn't mean it works as intended."

**The guide.** Step A3 asks that every line be run by a test (full coverage). That shows the
line was run, not that its result was checked. A3 also says "break something on purpose", which
is the right idea, but once, when the checks are set up. Step B7 says "builds the change with
its tests" and nothing on their order.

**Verdict: behind.** One thing here is **ahead**: the page that explains an important test in
plain words, read by the Product Owner at a stop (B8). No source has it. It lets a person who
cannot read code judge what a test claims to prove. It does not show that the test proves it.

### 5.5 Evidence, not the agent's word

**The matter.** At a stop the agent writes "the checks are green". The person believes it. A
tired or hurried agent, like a person, sometimes writes what it hoped had happened.

**The sources.** Support: fair. Anthropic and Willison directly.
- Anthropic: "'All tests pass' on its own tells you very little". It advises asking for "the
  command it ran and its output".
- Willison built a tool that records each command with its real output, "designed to discourage
  the agent from cheating and writing what it hoped had happened".

**The guide.** At a deploy it is strict: the stamp is a file only a green run writes (A5). At a
step it is not: the proof is the agent's sentence and the note the agent wrote (B7, B8).

**Verdict: behind, lightly.** The guide already owns the cure. Let the command of step A3 leave
a small record at every step (what ran, on which commit, how many tests), and let the note
point at it.

### 5.6 The repository's documents as the truth

**The matter.** The agent forgets everything between sessions, so the project's memory must be
written. The guide makes a few documents "the truth" and keeps them true at every step. That is
its heart. It is also its heaviest cost.

**The sources.** Support: strong, with one clear voice against the weight.
- OpenAI does nearly the same: a short rules file as "a map, not a 1,000-page instruction
  manual", and a folder of documents as "the system of record", plans included.
- OpenAI does not trust people to keep them true. Scripts check them, and a "doc-gardening"
  agent looks for pages that no longer match the code.
- Böckeler, after trying tools that write many documents before any code: "I'd rather review
  code than all these markdown files." She asks whether we are making things worse while trying
  to make them better.

**The guide.** Step A1, and the merge into the truth at every step (B7).

**Verdict, in three parts.**
- **In line** on the idea.
- **Ahead** on saying which document wins when two disagree. No source asks for it, it costs
  one line, and it removes a real doubt.
- **Behind** on keeping the documents true. Section 6.1 says "a person cannot reread them all"
  and offers no cure. OpenAI shows one. A check for references that lead nowhere (C2) is a
  start; it does not find a page that says what the code no longer does.

My opinion: the weight of the documents is the method's main cost, and Böckeler's warning fits
it. A document that nobody can reread is not a control. It is a hope.

### 5.7 The weight of the path follows the size of the work

**The matter.** The guide has one path, B1 to B12: brief, questions, design, plan, steps,
stops, record. For a change that moves the whole product, that is right. For a wrong word on a
button, it is a form in three copies to buy a pencil.

**The sources.** Support: strong. Böckeler, OpenAI, Anthropic, DORA, Thoughtworks.
- Böckeler, on giving a small bug to a tool with one fixed path: "like using a sledgehammer to
  crack a nut".
- OpenAI: "Ephemeral lightweight plans are used for small changes". Ephemeral means thrown away
  after use.
- DORA lists "Treating all changes equally" among the common mistakes.
- Anthropic's page says a first plain request is often enough.

**The guide.** It has light and heavy lanes for the *checks* (A3). It has none for the *path*.
Step B6 says a "small urgent change" can go from the main line, and stops there.

**Verdict: behind.** A reader with only the guide will either push every small thing through
twelve steps or drop the method for small things and not know what they lost.

### 5.8 Stops, and what the agent may do alone

**The matter.** How often must the agent stop and wait for a person? Too rarely, and it builds
for hours on a wrong idea. Too often, and the person starts saying yes without reading.

**The sources.** Support: strong.
- Anthropic gives five questions to answer before an agent runs alone: does it know what done
  looks like, can it check itself, what may it touch, what stops it, who signs off.
- Anthropic, on asking at every command: "after the tenth prompt you start approving without
  reading".
- Google: tell the agent to ask for approval "before executing on new plan milestones".
- OpenAI, at the far end: "corrections are cheap, and waiting is expensive".

**The guide.** The standing rule is "one step, then a stop" (B5). A plan may loosen it in
writing, with three lists: what the agent may do, what stays forbidden, when it must stop and
ask.

**Verdict, in two parts.**
- **Ahead**: the three lists, written per plan and valid for that plan only. They answer four
  of Anthropic's five questions before Anthropic asked them, and the list "stop and ask when…"
  is better than anything in the sources. This is the best page of the guide.
- **Different on purpose, and too careful**: the standing rule. No lab asks for a stop after
  every step today, and Anthropic warns of what frequent stops do to attention. I would turn
  it round: stops at the ends of parts and after the risky steps as the rule, a stop after
  every step as the exception for work whose tests are not yet trusted.

One of the five questions has no answer in the guide: "what stops it?". Anthropic means a
limit on time or money for a run that nobody watches.

### 5.9 The proof is made on the agent's own machine, and releases are large

**The matter.** Two things. First: the checks run on the developer's machine, started by the
agent, and the stamp that opens the gate is a file on that same machine. It is like marking
your own exam. Second: a large piece of work lives on its own branch for days and reaches the
cloud in one big release.

**The sources.** Support: fair. DORA at length, Osmani, Anthropic and OpenAI more briefly.
- On the first: Anthropic lists CI (a server that runs the checks) and a protected main line
  among the controls that do not depend on the agent. Osmani wants "automated tests run on
  every commit" on such a server.
- On the second: DORA says "Any batch of code that takes longer than a week to complete and
  check is too big", and advises merging into the main line "at least once a day". It says
  small batches are "a safety net for AI adoption". OpenAI: "Pull requests are short-lived."

**The guide.** No server runs the checks. "Never bypass the gate" is a sentence (see 5.1).
Step B6 keeps the work on its branch and says "Merge the branch once, after its release."

**Verdict.**
- The stamp: **different**. For one person it is a good, cheap idea that no source describes.
  With two people it is **behind**: the proof must come from a place neither controls.
- The large release: **behind**, with support from DORA and one line of OpenAI. The guide's own
  example in B12 shows the price: the cloud changed far more than the plan foresaw. Small
  releases make such surprises small. The cost is real, though: the design must let a feature
  reach the cloud unfinished and hidden from users.

### 5.10 Nobody looks for what nobody noticed

**The matter.** An agent copies what it finds in the code, the poor patterns too. Each copy is
small. After a few months the code is full of things done three different ways. This slow slide
is drift. Since no person reads the code (5.3), nobody is placed to see it.

**The sources.** Support: fair. OpenAI at length, Willison more briefly.
- OpenAI: "Codex replicates patterns that already exist in the repository—even uneven or
  suboptimal ones."
- Its team first spent every Friday cleaning by hand. Then it wrote down its principles and
  had agents scan for breaches on a regular schedule: "This functions like garbage collection."
- Willison: the cost of such cleaning is now so low that "we can afford a zero tolerance
  attitude to minor code smells".

**The guide.** Part C turns a mistake into a rule, when someone *notices* the mistake. Nothing
goes looking.

**Verdict: behind.** The guide has no step for it at all.

### 5.11 The method only grows

**The matter.** Every rule and every check was added for a reason. The agents improve every
few months, and some reasons go away. A method that only adds becomes slow and heavy, and the
guide already says its documents are heavy.

**The sources.** Support: fair. Anthropic twice, Böckeler, DORA.
- Anthropic: "every component in a harness encodes an assumption about what the model can't do
  on its own, and those assumptions are worth stress testing". In plain words: each rule
  exists because the agent once could not do something; check whether that is still so.
- Anthropic's Claude Code page has a whole table named "What you can stop doing".
- Böckeler: "what you might have had to put into the context half a year ago might not even be
  necessary anymore".
- DORA lists "Responding to problems by adding more process" as a mistake that makes things
  worse.

**The guide.** Part C adds a rule or a check after each mistake. Step C4 keeps the rules file
short by moving text elsewhere. No step asks "is this rule still needed?".

**Verdict.** Turning a mistake into a rule is **in line**, and usual: Anthropic, OpenAI and
Willison all say it. The missing question is **behind**. Part C is exactly the habit DORA warns
about, unless something is also taken away now and then.

---

## 6. Every other practice, one row each

| Practice, and who asks for it | Verdict |
|---|---|
| A short rules file, with narrower rules loaded by folder or kind of file (Anthropic, OpenAI, Gemini CLI, Böckeler, Thoughtworks) | in line; the check on its length is slightly ahead |
| Instructions concrete enough to check; a fact said once (Anthropic) | in line |
| A request that says the goal, what to read, the limits and what "done" means (OpenAI) | in line; "name no checks" in B1 is different on purpose, since the table of A3 chooses them |
| The agent asks questions before the design is written (Anthropic, OpenAI, Osmani) | in line (B2) |
| Push back when the agent proposes the smallest thing (Anthropic says the agent tends to "build the smallest thing") | in line (B2, 6.1) |
| The plan kept in the repository, with what was decided on the way (OpenAI, Google) | in line (B4, B7) |
| One small step at a time, one commit each, with a clear message (Anthropic, Osmani, DORA) | in line (B7, B9) |
| Briefs kept in the repository (DORA: "version AI prompts to share knowledge and create audit trails") | in line (A7); support weak |
| A new session finds where the work stands from files and the list of commits (Anthropic) | in line (B10); Anthropic adds "run a basic test first", which B10 leaves out |
| Each piece of work in its own copy of the repository (Anthropic, OpenAI, Osmani) | in line (B6) |
| Each such copy can run the whole software by itself (OpenAI) | behind; section 6.1 admits it |
| Tests that drive a real browser as a user would (Anthropic, Willison, OpenAI) | in line (A3) |
| A person's own look before a release (Willison) | in line (B11) |
| Try a fact with a small trial before the design rests on it (Willison) | in line (B4) |
| Rules of the code's structure held by checks, with the cure in the message (OpenAI) | in line (C2, A5) |
| A picture of a screen before it is built (no source asks) | ahead, small (B4) |
| Repeated procedures written as skills (Anthropic, OpenAI, Böckeler, Thoughtworks) | behind, small: the guide never names them |
| The permission mode and the sandbox chosen on purpose (Anthropic, OpenAI) | behind: A2 says only "a way to ask the person before a command runs" |
| A limit of time or money on a run nobody watches (Anthropic) | behind, small |
| The agent can read the running software's logs and measures (OpenAI alone) | not covered; support weak |
| A list of all decisions in one place (OpenAI alone) | behind, small; support weak |
| A person's own preferences kept apart from the shared rules (Anthropic) | C2 is stricter than the source: right for rules, too strict for one person's tastes |
| A regular reading of the rules files for old or clashing lines (Anthropic, Gemini CLI) | behind, small; part of 5.11 |
| Subagents for searching and for work side by side (Anthropic, Willison) | no gap: the agent now does this by itself |
| One rules file that several makers' agents can read (Anthropic, OpenAI) | not covered; A2 says the method was not tried with another agent |
| Never rewrite a commit (the guide, B9); Willison rewrites freely | different on purpose; it protects B10 |

*Outside the object:* the project behind the guide has one skill, for writing the plain-word
pages about its tests. The guide tells of the pages (B8) and not of the skill.

---

## 7. What the sources advise and the guide does not do: cost and gain

| Not done | What it would cost | What it would give |
|---|---|---|
| The never-rules held by the agent's program (5.1) | An hour, once | The rule the guide calls never loosened stops resting on the agent's reading |
| A review by a fresh agent (5.2) | Some minutes and a little money at each stop; the person reads one more short list; some false alarms | A second pair of eyes on code that today nobody reads |
| The test seen failing first (5.4) | A little time in each step | A test known to test something |
| A record of the checks at every step (5.5) | A small change to one script | The person reads a fact, not a claim |
| A short path for small changes (5.7) | A paragraph in the guide, and the judgement of which path fits | Small things stay inside the method |
| A regular search for drift and stale pages (5.6, 5.10) | An agent's run at each release, and a person's hour to read what it found | The code and the documents stay in order without anyone reading them all |
| A regular pruning of rules and checks (5.11) | An hour at each release; the risk of removing a rule still needed | A method that does not grow heavier every month |
| The checks on a server (5.9) | A day to set up, a hosted service, and the slow tests are hard to run there | Proof that does not come from the agent's own machine |
| Smaller releases (5.9) | The most of all: the design must allow unfinished features to be in the cloud, hidden | Small surprises at each deploy, not one large one |

---

## 8. What the guide does that no source asks for

- **Which document wins.** The order between the truth documents, and the list of those that
  are not the truth (A1). Costs nothing. Earns its place.
- **The table that picks the checks.** One command reads the files changed and runs what they
  need (A3). It takes away a choice the agent would sometimes get wrong. It earns its cost. It
  is also one more thing to keep true.
- **The stamp, good for a short time.** Earns its cost for one person. It marks its own exam
  (5.9).
- **Every line run by a test.** Easy for an agent to reach, so worth little alone. It earns its
  place only together with 5.4.
- **The plain-word page about a test.** The only way a person who cannot read code can review
  the proof. Earns its cost. It can go stale like any page.
- **The summary of the design conversation**, with the agent's refused proposals (B2). Cheap,
  and it shows a later reader why the design is not the obvious one. Earns its place for a
  design that matters.
- **The release record.** The part that sets what was foreseen beside what happened earns its
  cost: it corrects the next plan. The rest is a diary; I would keep it short.
- **The operator types every command against the cloud.** Stricter than Anthropic's "a person
  approving… the deploy". It is slow, as section 6.1 says. It earns its cost, and it is the one
  real lock of 5.1.
- **The admitted limits** (sections 6.1 and 6.2). Rare in the sources. Keep them.

---

## 9. Where the sources disagree

- **Reading the code.** Osmani and Willison: always. OpenAI: not needed. See 5.3.
- **How much to write before building.** GitHub and Osmani: a full specification first. Böckeler
  is "very skeptical that lots of up-front spec design is a good idea". Thoughtworks sees "Two
  broad camps". Anthropic kept its planning agent away from detail, so that an early mistake
  would not spread. The guide stands with the first camp.
- **What goes in the rules file.** Anthropic's page of best practices lists "Describe your
  architecture and file layout" as advice to drop, because the agent reads the code itself.
  Anthropic's page on memory still names the project's layout as fit for the file. Neither page
  shows a date, so the newest cannot be told; this review follows the first, which withdraws
  the advice in so many words. OpenAI and Google still ask for the layout.
- **Is the context the main limit?** Anthropic in 2025, Willison and Böckeler: yes. Anthropic's
  page for Claude Code today: running out "is rare". This review follows the page for Claude
  Code, as the living one. A short rules file is still advised, for attention, not for space.
- **Small steps.** Anthropic, November 2025: one feature at a time "turned out to be critical".
  Anthropic, March 2026, with a newer model: "I started by removing the sprint construct
  entirely". The newest says small steps matter less to the agent than they did. They still
  matter to the person who reviews, and to DORA. The guide's rhythm stands, for that reason.
- **Gates that block.** OpenAI keeps few of them. Osmani and DORA want more checks, not fewer.
- **More structure or less.** Anthropic: remove what the newer agent no longer needs. OpenAI:
  "the discipline shows up more in the scaffolding", meaning in what is built around the agent.
- **The history of commits.** Willison: "a deliberately authored story", free to rewrite.
  Anthropic's and DORA's pages treat it as the record to go back to.

---

## 10. The changes I would make, in order of worth

Each names the step of the guide it would touch. None is made.

1. **A6 and A5.** Hold the commands that change the cloud, and the gate, with deny rules or a
   hook. Say that the operator's signed-in session must not be open where the agent runs.
2. **B8.** At each stop, and after the steps everything is built on, have a fresh agent read
   the change against the step and the design. It reports only what affects correctness. The
   person reads its findings with the note.
3. **B7.** For new behaviour, the test is written first and seen to fail. On the steps
   everything is built on, something is broken on purpose once, to see a test catch it.
4. **A3, B7, B8.** The command of the checks leaves a record at every step. The "As done" note
   points at it.
5. **Part B, at its start, and B5.** Two paths: a short one for a small change (a request, the
   step, the checks, the commit) and the full one for work that changes the design. Make the
   stop at the end of a part the rule, and the stop after every step the exception.
6. **Part C, a new step.** At each release and at each new version of the agent: which rule,
   check or document no longer earns its place? And a run of an agent over the code and the
   documents, looking for drift and for pages that no longer match.
7. **A5.** Say plainly that the stamp is proof made by the one it judges. Add a server for the
   fast checks when a second person joins, or sooner.
8. **A2.** Name the permission mode and the sandbox to work in, and a limit of time or money
   for a run that nobody watches.
9. **A2 and C2.** Put the procedures that repeat (the release's list, the plain-word pages)
   in skills.
10. **B6 and B11.** Consider smaller releases from a shorter branch. This is the dearest
    change and its support is the thinnest of the ten; it comes last for both reasons.

My opinion in one sentence: the guide trusts written rules a little too much and the builder's
own word far too much, and changes 1 to 4 would fix both in a few days.

---

## 11. What this review did not do

- It did not read the full DORA report of 2025, nor four of Simon Willison's chapters in whole.
- It tried nothing. Each change is argued from the sources, not tested on a project.
- It did not check the guide against the project it draws its examples from, except for the
  two notes marked "outside the object".
- It read the sources on one day. Several show no date, and the pages of the agents' makers
  change often: a verdict here can age within months.
