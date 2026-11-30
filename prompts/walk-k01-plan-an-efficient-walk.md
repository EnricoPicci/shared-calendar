## Before opening the new session (operator, in your own terminal)

```bash
nvm use
git switch walk-efficiency
git status                                    # clean, on the branch walk-efficiency
```

No local stack is needed: this session reads and writes documents only. No cloud.

## Brief

Plan how to make the walk of `docs/FRONTEND_WALK.md` take much less time **without making it
less safe**: every fault the walk can find today, it must still find. Write the plan as a new
document, `docs/WALK_PLAN.md`; build nothing. Stop for my review when the plan is written.

### Why

The full walk before `v4.0.0` (`docs/FRONTEND_WALK.md` v22, the release's part A) was the
longest part of the release's local work. Where the time went, as the session that ran it
reported:

1. **The size.** 283 numbered checks plus 4a to 4d. Every check in English at 1280 × 720;
   section 2 and section 6.7 in Italian; every screen with its dialogs once at 390 × 844 in
   English, in Italian and with `?padded`.
2. **The scripts were written from nothing.** The walk is driven by Playwright scripts kept
   outside the repository (`docs/FRONTEND_VIEW_PLAN.md` section 8, decision 6). The ones of
   `v3.1.0` were lost with their session. Those of `v4.0.0` are kept on this branch in
   `frontend/walk/`, as they ran: one script per run (not per section), `lib.mjs` their helpers,
   Playwright not a dependency of the repository, the folder left out of `npm run lint`
   (`eslint.config.js`) and its outputs out of git (`.gitignore`). They are the plan's starting
   point, to read before proposing anything.
3. **Faults of the scripts, not of the page.** About fifteen checks failed first on a wrong
   selector, a wait too short or a value read too early; each cost a look, a fix and a run.
4. **Checks that were wrong.** Four checks disagreed with the page and the page was right
   (checks 132, 195, 237, 251): the document drifts from the page between two full walks.
5. **State left behind.** A mail quota used up, a daily hour changed, a calendar of the run
   left, an account's language left Italian: each had to be found and undone before a check
   could pass. Some checks depend on the day or the hour.
6. **One slow stack.** Cold containers of `sam local`, a rebuild at each restart of
   `local:api`, and every run one after the other since the back end's journeys, the front
   end's and the walk share the one local stack.

### What the plan must answer

1. **What the walk is for**, against what the tests already prove. For each section of
   `docs/FRONTEND_WALK.md`, which checks are already proved by the unit tests, the DOM tests or
   the integration journeys (`docs/journeys/`), and which only a browser can prove (layout,
   focus, real time, the page as a whole). A check is dropped from the walk only when a named
   test proves the same thing; the plan lists each such check with its test. Nothing else is
   dropped.
2. **Where the scripts live.** Options with their cost: a folder outside the repository that
   survives sessions; a folder in the repository that is not a test (no CI, no coverage);
   an end-to-end test of the repository (that reopens decision 6 of
   `docs/FRONTEND_VIEW_PLAN.md`, a decision for me, with what it costs to keep). Say which you
   recommend and why, honestly, even against the project's habits.
3. **How the scripts stay right.** One script per section, each check named by its number,
   selectors kept in one place, waits on a state of the page rather than on time; how a
   change to a screen updates its checks in the same commit, so that the document and the
   scripts do not drift (fault 4).
4. **A clean, known state.** How each run starts from a state it knows (the seed, a fixed
   date if the page allows it, the quotas and hours reset) and leaves nothing behind, and
   how a check that depends on the day or the hour is made not to.
5. **Levels of walk.** Which walk for which change: a change to one screen, a change to the
   texts, a release. What each level covers, in which languages and widths; how a level is
   chosen, written so that a session can apply it without asking. The release's level keeps
   everything that today's full walk proves.
6. **Time.** An estimate per level, today and after the plan, and what can run side by side
   (one local stack per folder: say whether a second worktree's stack is worth it).
7. **What stays for a person.** Section 7 of the walk, unchanged unless a check can honestly
   be moved to a script.

### Rules

- `docs/FRONTEND_WALK.md` stays what it is: a list a person can follow by hand. A script
  runs that list; it does not replace it.
- No library, tool or service the architecture does not call for, unless the plan names it,
  says why and leaves it to my decision.
- The plan is in steps, each with its acceptance check, in the style of the other plans
  (`docs/MULTI_CALENDAR_PLAN.md`); the first step must pay off alone (for instance: keeping
  the scripts).
- The documents' rules of `CLAUDE.md` hold: the comment rule, references by path, no history
  in comments. If the plan changes `CLAUDE.md`, a package's `CLAUDE.md` or `.claude/rules/`,
  it says how, within the section "Changing these files".
- Report in one or two simple sentences, then what I must decide. Commit only on my word.
