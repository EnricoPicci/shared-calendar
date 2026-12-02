## Before opening the new session (operator, in your own terminal)

```bash
nvm use
git switch main
git status                                    # clean, on main (step a2 of docs/ASSISTANT_PHONE_PLAN.md committed)
```

No local stack is needed to write the plan: this session reads and writes documents only. No cloud.

## Brief

Plan four changes to the page, found by using it on an iPhone. Write the plan as
`docs/PAGE_PHONE_PLAN.md`; build nothing. Stop for my review when the plan is written.

### The four changes

1. **See the password.** Every password field gets the usual "eye" button that shows the
   password and hides it again: the sign-in, "Choose your password", "Forgot your password?",
   "Password". The button's name, for a screen reader, says what it does, in every language.
   A password shown is hidden again when the form is sent and when the person leaves the
   screen.
2. **The week opens on today, on a phone.** At a phone's width the week shows one day at a
   time and opens on Monday. It must open on today's column when the week shown holds today:
   on arrival and after "Today". Another week, reached with ‹ or ›, opens on Monday as now.
   The desktop does not change.
3. **The top of the week stays.** On the week, the toolbar (‹, "Today", ›, "E-mail…" and the
   dates) and the days' names stay in place while the hours scroll, as the assistant's bar
   stays at the bottom. The header and the navigation scroll away. On a phone and on a
   desktop.
4. **One way to close the assistant.** Open, the panel has two buttons on top that do the
   same, collapse it: "Assistant ▾" and "Close". "Assistant ▾" stays, since it also opens the
   panel; "Close" goes. Say what a person loses, if anything (where they look for it, a
   finger, the keyboard, a screen reader), and how the plan makes up for it.

### The tests: lighter after each change, whole at the end

The whole set of checks takes too long to run after each change. I decided: after each step,
the lint, the typecheck, the unit tests and the walk of the screens that step changes only
(`npm run walk -w frontend -- --file <name>`); the whole set once, after the last step, before
the release. This is an exception, for this plan only, to the rule of the root `CLAUDE.md`
("Working rhythm") that `npm run check` chooses a step's checks: a change to
`frontend/style.css` makes it ask for the whole English walk. The plan writes the exception
down, names the walk's files for each step and why they are enough, and says where a step's
risk reaches further than its screens.

### What the plan must hold

- For each change: what the code does today, what changes, file by file, and its tests.
- Small steps, one change each, each paying off alone; the order, and why.
- What I look at on my iPhone after each step (`npm run dev -w frontend -- --lan`).
- The release at the end, with step a3 of `docs/ASSISTANT_PHONE_PLAN.md`: one release for both
  plans.
- Any decision still open for me, with its consequence. Those above are taken.

### How to write it

Short and clear: only the key points, in plain words, short sentences, no repetition. Where this
brief is wrong once you have read the code, say so and propose the change. Report in one or two
simple sentences, then what I must decide. Commit only on my word.
