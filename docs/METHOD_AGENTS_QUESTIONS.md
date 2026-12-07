# The second reader and the test writer: three questions answered

**Date:** 2026-12-07, at the stop of part A of `docs/METHOD_CHANGES_PLAN.md`.
**Asked by:** the Product Owner. Not a source of truth: the rule `.claude/rules/plan-steps.md`
and the two agents' files in `.claude/agents/` win.

---

## 1. Why agents and not skills?

Because the point of both is a second pair of eyes, and only an agent has them.

- **A skill is a text loaded into the session that is already working.** The session that built
  the step reads the skill and goes on with everything it already thinks: its reasons, its
  shortcuts, its idea of what the step meant. A review by the builder, with a checklist in its
  hand, is still the builder's review.
- **An agent starts empty.** It gets the project's `CLAUDE.md`, its own instructions and a
  prompt of three lines (the plan, the step, the commit). It cannot see the building
  session's conversation, so it can only judge the change against what the documents say.
- **An agent has its own tools and model, fixed in its file.** The second reader has no Edit
  and no Write: it cannot "just fix" what it finds. A skill cannot take tools away like that:
  its list of tools only spares the questions for the tools it names, it does not forbid the
  others.

A skill *can* run in an agent of its own (its field `context: fork`, with `agent:` naming the
agent). Then it is a way of starting the agent, and the agent's file still does the work. We
do not need it: the building session starts the agent itself, as the rule says. It would be
worth adding only if a person wants to start the reader by hand, with a command.

What it costs: an agent must read the documents again each time (more time and tokens), it
cannot ask the person a question, and a new folder of agents was found only after a restart
of Claude Code.

## 2. If the second reader finds something to change, who changes it?

**The building session changes it, never the reader, and the person sees both sides.**

1. The reader cannot edit: it has no tool for it. It only reports.
2. Its report is saved word for word, by a script, as `docs/checks/<plan>/<step>.reader.md`.
3. The builder writes its answer under the report, in "The builder's answers": "agreed, mended
   in commit …", or "not agreed, because …". It never edits the report.
4. When it agrees, it mends the finding in a commit of its own, after the step's commit, so
   that what the reader read and what was mended stay apart in the history.
5. When it does not agree, the work stops and the person decides.
6. At the stop the person sees the findings unchanged, with the builder's answer to each.

The same, as a picture:

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
        actor Person as The person
        participant Builder as The builder agent
        participant Reader as The second reader agent
    end
    Note over Person,Builder: the step is built and checked, not committed yet
    Builder->>Reader: the plan, the step, the base commit
    Note over Builder,Reader: reads the step, the design, the change
    Reader-->>Builder: its report, with its findings
    Note over Builder,Reader: report saved word for word, step committed
    Builder->>Person: the findings unchanged, with an answer to each
    alt the builder agrees
        Note over Person,Builder: the builder mends it in a commit of its own
    else the builder does not agree
        Person->>Builder: the person decides
    end
```

Both findings of part A went this way (commits `125709b` and `2257f07`).

**A gap:** nobody reads the mend again with fresh eyes. The person sees it, but the reader
does not. A possible rule: after a key step, the reader runs once more on the mend's commit.
Not decided.

## 3. If a test fails because the test is wrong, who fixes it, and how do we avoid changing the code to fit a wrong test?

**You judge every failing test. No agent does.** Decided by the Product Owner on 2026-12-07,
written in `.claude/rules/plan-steps.md` ("The test writer").

Why not an agent: the main session built the code, so it would be judging its own work against
the test. If it judged "the test is right" on its own, it would change the code without asking,
and a wrong test could bend good code with nobody seeing it in time.

What happens when a test of the test writer fails:

1. The test writer leaves the test as it is and reports it. Each test names the sentence of a
   document it was written from: in the plan's step, in the design, or in the contract in
   `shared/`.
2. The work stops, inside a part too, and the main session shows you three things: the test,
   that sentence, and what the code did.
3. You read the sentence and answer one of three:
   - **"The test is right":** the main session fixes the code, and the test writer runs its
     tests again.
   - **"The test is wrong":** the test writer changes that test, and its report says what
     changed and why. The main session never changes a test.
   - **"The document is unclear":** you settle what the document says first, then the code or
     the test follows it.

An example, from step mt4: the plan's section 3.1 says "`npm run smoke` passes only with the
target `local`". The test writer writes "smoke against `shared-calendar-api` is refused". If it
fails, you read that sentence: it says refused, so the test is right and the code is fixed.

Every finding and your answer are quoted in the step's "As done" note.

The same, as a picture:

```mermaid
%%{init: {'theme': 'default'}}%%
sequenceDiagram
    box rgb(250, 250, 247)
        actor Person as The person
        participant Builder as The builder agent
        participant Writer as The test writer agent
    end
    Note over Person,Builder: the step is built, with no tests
    Builder->>Writer: the plan, the step, the base commit
    Note over Builder,Writer: writes tests from the documents, runs them
    Writer-->>Builder: its report, a failing test is a finding
    Builder->>Person: the test, its sentence, what the code did
    Note over Person,Writer: the work stops, nothing changes until the person answers
    alt the test is right
        Person->>Builder: the test is right
        Note over Builder,Writer: the builder mends the code
        Builder->>Writer: run your tests again
        Writer-->>Builder: the result
    else the test is wrong
        Person->>Builder: the test is wrong
        Builder->>Writer: change that test
        Writer-->>Builder: what changed and why
    else the document is unclear
        Person->>Builder: the document now says this
        Note over Person,Writer: then the code or the test follows it, as above
    end
    Note over Person,Writer: each finding and its answer are quoted in the As done note
```
