---
paths:
  - "frontend/src/views/**"
  - "frontend/src/logic/**"
  - "frontend/src/texts/**"
  - "frontend/style.css"
  - "frontend/index.html"
---

# A change of the screens: tried on a phone, released by the fast lane

Adds to `frontend/CLAUDE.md`. The levels and the lanes are `docs/ARCHITECTURE.md` section 8.1;
the commands in full, `docs/COMMANDS.md` sections 5 and 6.

## Is it a change of the screens alone?

It is when every file it touches since the latest tag `vX.Y.0` is a document, a test, or a
screen's file: the views but `frontend/src/views/shell.ts`, the logic, the texts, `style.css`,
`index.html`. `node scripts/lane.mjs page` says it, naming the first file outside. A change that
needs another file (a service, `shell.ts`, `main.ts`, `shared/`, the back end, a script, a
template, a dependency) leaves the fast lane: say so before starting, and do not bend the change
to stay in it.

## Pictures first, before anything is built

When a person asks for a change of the screens, the plan's first step makes pictures of the page
as it will be, even when the person did not ask for them: a script in the session's scratch
folder opens the local stack's page in the walk's Chromium at an iPhone's size (and at a
desktop's when the change reaches it), adds the planned markup and style for the picture only,
and saves the pictures beside the brief in `prompts/<theme>/`. The person looks at them before
the first step that changes a file. Step a0 of `docs/ASSISTANT_PHONE_PLAN.md` is the example.

## Trying it on the phone, before any deploy

- The local stack up (`local:up`, `local:api`, `local:lambda`), then
  `npm run dev -w frontend -- --lan`, which prints the address to open on a phone on the same
  Wi-Fi. Ask the person before starting or restarting any of them.
- An edit shows on the phone after a reload; a reload signs out. The accounts: `docs/COMMANDS.md`
  section 3; a temporary password or a code is in cognito-local's log, a mail at
  http://localhost:8025, both on the Mac.
- The page there is on plain HTTP, not a secure context: what needs one (`crypto.subtle`, the
  clipboard, a service worker) is judged at the deployed page.
- Stop `--lan` when the trying is over: until then the network reaches the local stack.

## Its checks

`npm run check`: the static checks, the unit tests and the walk the change asks for, nothing
more. Say in one line what the person should look at on the phone.

## Releasing it

Only on the person's word (root `CLAUDE.md`, "Cloud safety"). On a clean, committed tree:
`npm run walk -w frontend -- --changed <the latest vX.Y.0>`, green, then within 30 minutes
`npm run deploy -w frontend`. It must print `Lane: fast.`; `Lane: full.` names a file outside
the lane: stop and say which. It tags the commit `vX.Y.Z` and prints the command to push the tag.
Then a sign-in at the deployed page on the phone. The way back is a revert commit, through the
same lane.
