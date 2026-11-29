# Brief cal-c03: step cal1 of the plan of several calendars, the facts

## Before opening the new session (operator)

- The folder is `../shared-calendar-multi-calendar`, the branch `multi-calendar`. Never `main`.
- No other folder's local stack is up (`docker ps`): this folder's is started by the session.
- Your AWS session is open (`aws sso login --profile shared-calendar-admin --use-device-code`):
  this step deploys and deletes one small stack, each command on your word.
- Your own e-mail address is verified at SES (it is, since step m10 part A).

## Brief

Carry out step cal1 of `docs/MULTI_CALENDAR_PLAN.md`: try the facts the design still marks "to
try", correct `docs/MULTI_CALENDAR_ARCHITECTURE.md` by what they show, and stop (Stop 1 of the
plan's section 2.3). Nothing of the application is built in this step.

Read these in full first:
- `docs/MULTI_CALENDAR_PLAN.md`: sections 2, 3 (findings F6, F10, F12, F13), step cal1, 6.
- `docs/MULTI_CALENDAR_ARCHITECTURE.md`: sections 4.1, 4.2, 5.5, 5.7, 10.3, 10.7, 14.1, 22.
- `docs/MULTILANGUAGE_ARCHITECTURE.md` section 17 and `docs/RUNBOOK.md` section 3.4: how the
  same facts were tried on today's pool, and what that deploy taught.
- `backend/template.yaml`: `UserPool`, `UserPoolClient`, `InviteMessageFunction` and its
  permission, as the model of the trial's template; `backend/src/handlers/inviteMessage.ts`.

## Where we are (2026-11-28; measure again at the start)

- `multi-calendar` holds `main` at `491ca3c` (`v3.1.0`). The design is at version 4, its
  decisions K1 to K32 confirmed; the plan at version 1. Nothing of several calendars is built.
- The local Cognito emulator was tried on 2026-11-28: it signs a person in by e-mail address
  (the design's section 14.1). That trial is not repeated.
- The cloud runs `main`: the stack `shared-calendar-api`, e-mail at the stage `on` in SES's
  sandbox. **This step does not read or change that stack**, but for one count (point 3).

## Decided already (the Product Owner)

1. The facts of the new pool are tried now, in a stack of its own, deployed and deleted the
   same day (decision K32).
2. The build runs without a stop between the steps of a part; **this step is a part by itself
   and ends at Stop 1**.
3. No permission of the plan's section 2.2 covers the cloud: every `sam` and `aws` command of
   this step is shown first and run on the operator's word, one at a time, or run by the
   operator.

## Step cal1

1. **The trial's template**, in a folder of its own under `backend/scripts/`, for a stack
   named `shared-calendar-pool-trial` in `eu-north-1`:
   - a user pool with `UsernameAttributes: [email]`, `UsernameConfiguration` `CaseSensitive:
     false`, no required attribute in its schema, self sign-up off, `DeletionProtection`
     `ACTIVE`, the invitation by e-mail through the domain's SES identity as `UserPool` of
     `backend/template.yaml` has it at the stage `on`;
   - its app client with `ALLOW_USER_PASSWORD_AUTH` and `WriteAttributes: [locale]`;
   - the group `superuser`;
   - an invitation function written in the template itself, a few lines: for
     `CustomMessage_AdminCreateUser` it answers a subject and a body that hold Cognito's two
     placeholders in a sentence; its role may write its own log and nothing else; the
     permission that lets the pool call it.
   No table, no API, nothing of the application. No wildcard in any policy.
   `sam validate --lint` on it. Explain it to the operator in plain words before the deploy.
2. **The facts**, the table of step cal1 in the plan, each tried once with one person made at
   the operator's own verified address and deleted at the end:
   - the stack is created (the write list of `locale` alone is accepted), its change set read;
   - the invitation arrives: who it is from, what the placeholder for the username printed;
   - the sign-in by the address, and by the address in capitals; the claims `username` and
     `sub` of the access token, read without printing the token;
   - `GetUser` answers `locale` after the person's own write; the same token is refused on
     `email` and on `given_name`;
   - a second `AdminCreateUser` for the address is refused; `AdminGetUser` answers by the
     address and by the identifier;
   - the stack deleted: what CloudFormation does with a pool whose deletion protection is on,
     read in the stack's events. If the pool stays, the operator turns its protection off and
     deletes it, and the plan's item R12 is written by what happened.
   No token, password or e-mail address is printed or written in a file.
3. **The appointments still to come** in the cloud's calendar: one read that answers a count
   and prints no item, on the operator's word. With it, the last word on the design's section
   10.7.
4. **The local stack**: `local:up`, `local:api`; the time of the first request to one route,
   three times, written in the plan as finding F10's base. A transaction of the size of the
   removal's chunk against DynamoDB Local, from a script in the scratch folder.
5. **The documents**: the design's sections 5.5 (the invitation's wording, by what the
   placeholder printed), 14.1 (each row "tried", with what was found) and 22; a new version
   line; the plan's "As done" note of cal1 and its version line. The trial's folder is removed
   again: only its answers stay.

Not in this step: any file under `backend/src`, `frontend/src` or `shared/src`; the stack
`shared-calendar-api`; `npm run deploy`; a push.

## How we work

- Messages to the operator are short: one or two simple sentences, then what must be decided
  or done.
- Every command against the cloud is shown and waits for the operator's word.
- If a fact fails (above all, a write list of `locale` alone refused), stop at once and say
  what was found: decision K26 is read again before anything else.
- Commit only at the end, on the operator's word: one commit, its message starting "Step cal1
  of docs/MULTI_CALENDAR_PLAN.md:".
- Do not start step cal2.

## Acceptance

- Every row of the design's section 14.1 says "tried" with what was found, or why it could not
  be.
- The stack `shared-calendar-pool-trial` no longer exists, nor its pool; no person of the
  trial is left; the trial's folder is gone from the tree.
- `npm run typecheck`, `npm run lint` and `npm run test:unit` green; `git status` shows
  `docs/MULTI_CALENDAR_ARCHITECTURE.md` and `docs/MULTI_CALENDAR_PLAN.md` only.
- The message of Stop 1: what was found, the design's changes, the count of the appointments
  and what you advise about carrying them over.
