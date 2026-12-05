# The local API that stalls

Make `npm run local:api -w backend` start every time, or fail fast and say so.

## What we want

- Today `sam local start-api` sometimes stalls while it starts its warm containers: no error,
  nothing listens on port 3000. Seen four times on 2026-12-05, once after a restart of Docker
  Desktop, and in November. A walk, the journeys or section 6.6 (which restarts the API twice)
  then lose an hour.
- Where it waits, by macOS `sample`: a lock, among one file-watcher thread per warm container.
- On 2026-12-05, with warm containers started on the first request (LAZY) it started every time;
  in November LAZY hung on a first request instead.
- After the change a stall costs a minute at most: the start notices and tries again, or stops
  with a sentence that says what to do.

## What to produce, and what not to touch

`backend/scripts/local-api.sh`, `backend/samconfig.toml` if needed, and the documents that
follow (`docs/COMMANDS.md`). No route, no handler, nothing of `src/`.

## What to read first

- `backend/scripts/local-api.sh`, `backend/scripts/check-sam.sh`, `backend/samconfig.toml`.
- `docs/COMMANDS.md` on `local:api` and the local stack's quirks.
- `frontend/tests/walk/support/stack.ts`, `restartApiWithMail`: how the walk restarts the API.

## The questions to settle

1. Does SAM 1.174.1 (1.172.1 is installed) still stall? How do we try it enough times to tell?
2. EAGER, LAZY or no warm containers: which, given speed and both kinds of stall?
3. A start that waits for the API to answer, then stops it and tries again: how long, how many times?
4. Should `restartApiWithMail` stop the API more firmly (a process that ignores Ctrl-C keeps the port)?

Ask first what is not clear. What comes back for review: your answers, before any file changes.
