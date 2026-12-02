## Before opening the new session (operator, in your own terminal)

```bash
nvm use
git switch main
git status                                    # clean, on main (v4.2.0 or later)
```

No local stack is needed: this session reads and writes documents only. No cloud.

## Brief

Plan how to get real feedback on small changes to the screens, tried on real phones, in the
least time, **without making the app less safe**. Write the plan as a new document,
`docs/FAST_FEEDBACK_PLAN.md`, with the change it asks of `docs/ARCHITECTURE.md` section 8.1;
build nothing. Stop for my review when the plan is written.

### Why

After `v4.2.0` I will ask for minor changes to the screens, one after the other, coming from
using the app on real phones. Each one must reach a phone quickly. Today the slow part of a
page release is not the deploy: it is the deploy gate (`scripts/deploy-gate.sh`,
`docs/ARCHITECTURE.md` section 8.1). `npm run deploy -w frontend` needs the stamp
`backend/.verify-ok`, so the back end's whole `verify` with every journey, on this very commit,
younger than 30 minutes. For a change that touches only a screen, that proves again, at length,
code that did not change.

### The guidance to plan (two levels, nothing more)

**Level 1: the phone against the local stack, no deploy.** `npm run dev -w frontend`
(`frontend/scripts/dev.mjs`) already serves the page, `/api/…` and `/cognito/…` from one origin,
so a phone on the home Wi-Fi could use it as it is, but the server listens on `127.0.0.1` only.
Add an opt-in switch (for example `npm run dev -w frontend -- --lan`), off by default, that
listens on the local network and prints the address to type on the phone
(`http://<the Mac's address>:5173`). Layout, touch, the phone's keyboard and the text sizes are
then checked on the real phone with an edit and a reload, before any deploy. What it exposes:
the local stack and its fake accounts, to the home network only, while the switch is on.

**Level 2: a fast lane for releases of the page alone.** The baseline is the latest release
tag (`v*`): a commit where the full `verify` passed and both stacks were deployed. A commit may
take the fast lane only when it descends from the baseline and `git diff <baseline>..HEAD`
touches nothing but:

- `frontend/src/views/`
- `frontend/src/texts/`
- `frontend/style.css`
- the front end's tests and the walk (`frontend/tests/`)
- `docs/`

Anything else (`backend/`, `shared/`, `frontend/src/services/`, `frontend/src/logic/`,
`frontend/src/main.ts`, `frontend/index.html`, either `template.yaml`, any script, any
`package.json` or the lock) sends the release through the full gate, as today. The fast lane
still runs, in order: a clean and committed tree, `npm run verify -w frontend` (typecheck, lint,
unit tests with 100 % coverage, the template's lint), `npm run walk -w frontend -- --changed
<baseline>`, then the deploy as today with its four checks (the Content-Security-Policy among
them). Why it stays safe: in this lane the API, the handling of tokens, the bundle's entry and
the security headers cannot change; only how the screens look and what they say. A way back is
a revert commit through the same lane. Every release is a commit, so what is on the phone is
always known.

**Deliberately left out.** Skipping `sam deploy` of the page's stack when its template has not
changed: it would save some 30 seconds, while the invalidation of CloudFront (a minute or two)
cannot be skipped, and deciding from git when the stack needs no deploy is wrong whenever the
page's parameters (`PAGE_DOMAIN`, `PAGE_CERTIFICATE_ARN`) or the live stack differ from the
commit. Not worth a new branch in a script that changes the cloud. Releasing two or three small
fixes together when they are ready close together is a habit, not something to build. A
second page stack for previews is left out while I am the only one trying the changes; say in
the plan when it would start to earn its place.

### The default for every future change of the screens

What this plan builds must apply by itself to every later enhancement that touches only the
page, without anyone, a person or a session of Claude Code, having to remember it or a brief
having to repeat it:

- **The lane is chosen by the deploy, not by memory.** `npm run deploy -w frontend` decides
  from the diff against the baseline: a commit that qualifies takes the fast lane with no flag;
  one that does not goes through the full gate and its refusal names the first path outside
  the list and the full gate's command. No opt-in switch for level 2. If the code says this is
  wrong, say why.
- **The rule lives where every session reads it.** The root `CLAUDE.md` says today, in
  "Working rhythm" and "Cloud safety", that the full regression and `verify` come before any
  deploy: both must name the fast lane, or a future session will run the full gate for a change
  of a screen. A file of `.claude/rules/` whose `paths:` are the fast lane's paths (it loads when
  a session reads such a file) says how such a change is tried (level 1, on the phone) and
  released (the fast lane), and what makes a change leave the lane; `frontend/CLAUDE.md` points
  at it. The root `CLAUDE.md` has 199 of its 200 lines: say what moves out to make room, as its
  section "Changing these files" asks.
- **The acceptance check of a step that changes only screens** is the fast lane's own: the
  plan writes it once, in `CLAUDE.md` "Working rhythm" or in the rule file, so that later plans
  and briefs point at it instead of listing checks. Also `docs/FRONTEND_WALK.md` section 1
  (which walk for which change) and, if a brief's shape is described anywhere
  (`docs/FOLDER_STRUCTURE.md` section 8), the line a brief of a screen change carries.
- **Proof that it holds without a reminder.** The last step's real change of a screen is run
  from a brief that does not mention the fast lane or level 1: the session must find both on
  its own, from the files above.

### What the plan must answer

1. **Level 1:** the switch's name and behaviour; how the phone signs in with a local account
   (where the codes and temporary passwords are read); what a page served over plain HTTP on
   the network cannot do that the deployed page can, if anything; the lines for
   `docs/COMMANDS.md`.
2. **Level 2, the gate:** where the fast lane's check lives (`scripts/deploy-gate.sh` or beside
   it), how it finds the baseline tag and refuses a commit that does not descend from it, the
   exact list of allowed paths, and the words of each refusal. Whether `npm run test:integration
   -w frontend` belongs in the lane too: say what it would catch that the walk of the changed
   screens does not, and recommend honestly.
3. **Level 2, the record:** how a fast release is recorded (a commit is enough, or a patch tag
   such as `v4.2.1`), keeping in mind that the baseline must stay a commit that passed the full
   `verify`, so a patch tag must not become a baseline by mistake.
4. **The documents:** the new text of `docs/ARCHITECTURE.md` section 8.1, and the lines to change
   in `docs/RUNBOOK.md` section 2, `docs/COMMANDS.md` section 6 and `CLAUDE.md` ("Cloud safety"
   says `verify` must be green before any deployment).
5. **The default:** each file named in "The default for every future change of the screens"
   with the exact text to add or change, the rule file's name and `paths:`, and what leaves the
   root `CLAUDE.md` to make room.
6. **The steps:** small steps, each with its acceptance check as in `CLAUDE.md` ("Working
   rhythm"), level 1 first because it gives the most for the least. The last step tries the
   fast lane once with a real change of a screen, on my word, since it deploys.

Report honestly where this guidance is wrong once you have read the code; propose the change
instead of following it.
