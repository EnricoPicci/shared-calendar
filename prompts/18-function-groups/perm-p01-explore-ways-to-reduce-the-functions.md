Explore the ways to reduce the number of the back end's Lambda functions, compare them and
recommend one. This comes before any plan.

## The problem

Today every route has a function of its own, and every function has a role of its own
(root CLAUDE.md, "One role per function, with only what its route needs";
`docs/ARCHITECTURE.md` section 7.1, row "Least privilege IAM"). That gives 49 functions and
50 roles in `backend/template.yaml`, which is close to 5 000 lines long, and the count grows
with every route. What it costs us:

- **The template.** Each new route adds a function, a role, a log group, a route and an
  integration, about a hundred lines, most of it copied from its neighbour. Reviewing the
  template, and keeping section 7.1 of `docs/ARCHITECTURE.md` in line with it, gets harder with
  every route.
- **The local stack.** `sam local start-api` starts one container per function, and it stalls
  now and then when a new container starts while many others are warm (`docs/COMMANDS.md`
  section 3 holds the local stack's quirks).
- **Cold starts.** With about ten people, most functions are cold at most requests.
- **Build and deploy.** esbuild bundles every function on its own, and CloudFormation creates
  and updates each one; both take longer as the count grows.

What we would not like to lose, and what each solution must be measured against:

- Least privilege: today no route holds a permission it does not need, and the security claims
  of `docs/ARCHITECTURE.md` section 7.1 rest on it (for example: the route that deletes a
  calendar holds no `DeleteItem`; the two assistant functions that read free text cannot write
  the calendar; `confirmProposal` is the one assistant function that can write it or start the
  mailer).
- The rules checked per handler: the calendar gate's lint rule (`GATED_HANDLERS` in
  `eslint.config.js`), the rule that `backend/src/assistant/confirm.ts` is reached only from
  `handlers/confirmProposal.ts`, the 100 % line coverage, the logs' rules.
- The assistant calling the calendar's handlers as tools, in its own process.

What stays fixed whatever the solution: the API contract (same paths, same answers, no change
in `frontend/` or `shared/`), and no wildcard action or resource in a policy.

## What I want

A document, `docs/FUNCTION_COUNT_OPTIONS.md`, in the shape of `docs/FRONTEND_VIEW_OPTIONS.md`:
the facts first, then the options side by side, then your recommendation.

**The facts**, taken from the code and not from this brief, whose numbers are a rough count:

- The functions of `backend/template.yaml`, one line each: what starts it (a route, the
  authorizer, another function by name, a schedule), its permissions, its memory and timeout.
- The different sets of permissions among them, and which sets contain which.
- What can be measured cheaply and locally: the build's time, the size of the bundles, the
  local stack's start, how many lines of the template are repeated. No cloud measure in this
  session.

**The options.** Find them yourself; do not stop at the ones I name. At least these:

- One function per set of identical permissions, so that no route gains any.
- Fewer, larger groups, where a route gains a few permissions of its neighbours: by part of the
  product (calendars, availability, appointments, invitations, people, the assistant), by who
  may call (super-user, Administrator, User), or by reading against writing.
- One function for the whole API with a router inside, and the few that cannot join it (the
  authorizer, the mailer, the functions started by name or by a schedule).
- A mix: the sensitive routes alone, the rest grouped.
- Keeping one function per route and removing the costs another way: a template that is
  generated or that repeats less, a different way to run the local stack, anything else that
  takes away one of the four costs above without touching the count.

**For each option**, in the same order so that they can be compared:

- How many functions and roles remain, and roughly how long the template would be.
- What it does to each of the four costs above, with a number where one is cheap to get and an
  honest "not measured" where it is not.
- What each route gains in permissions, and which claims of `docs/ARCHITECTURE.md` section 7.1
  stop being guaranteed by IAM and would rest on the code alone. Say plainly what an error in
  one handler could then do that it cannot do today.
- What happens to the lint rules, the unit tests, the journeys, the logs and the alarms, and to
  the assistant's tools.
- New weaknesses: a larger bundle and its cold start, one fault or one throttle touching many
  routes, memory and timeout shared by routes that need different ones.
- The work it takes, in rough size, and how the cloud passes from today's functions to the new
  ones and back if it fails.
- Which documents and which hard rules of the CLAUDE.md files it would change.

**The recommendation.** Your real opinion, also if it is "leave it as it is" or "solve the
local stack and the template, not the count", with the reasons and what you would give up.
Then the second choice, and when it would be the better one.

This session is for the exploration only: no code, no template change, no test, no plan of
steps. `npm run lint` must stay green (`scripts/doc-references.mjs` checks every reference to a
document). Where a fact of AWS or of SAM decides between two options (a limit, a price, what
`sam local` does with several routes on one function), check it in the current documentation
and say where you read it.

Read first: the root CLAUDE.md and `backend/CLAUDE.md`, `docs/ARCHITECTURE.md` sections 4 and 7,
`backend/template.yaml`, `backend/samconfig.toml`, `eslint.config.js`,
`docs/FOLDER_STRUCTURE.md`, `docs/COMMANDS.md` section 3, and `docs/FRONTEND_VIEW_OPTIONS.md`
as an example of such a document.

Ask any questions you may have to clarify this task, one at a time, before you start. The
result is the document for my review; I choose the option, and the plan is a later brief.
