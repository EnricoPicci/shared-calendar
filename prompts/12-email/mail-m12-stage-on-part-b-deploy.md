## Before opening the new session (operator, in your own terminal)

```bash
nvm use
git status                                                             # clean, on main
DYNAMODB_PORT=8002 npm run local:up -w backend                         # the emulators, for the gate's verify
npm run local:api -w backend 2>&1 | tee /tmp/shared-calendar-local-api.log   # a terminal of its own
npm run local:lambda -w backend                                        # a third terminal
aws sso login --profile shared-calendar-admin --use-device-code
export AWS_PROFILE=shared-calendar-admin
aws sts get-caller-identity --profile shared-calendar-admin            # the AdministratorAccess role
```

- **This part changes the cloud and sends real mail.** Each command that changes the cloud is run
  **by me, in my own terminal**, after a go I give in the session for that command alone. The
  session runs only the local checks, read-only `aws` commands and curl without credentials, and
  writes the code and the documents.
- **Decided by me before the session** (2026-12-03):
  1. **the condition `ses:FromAddress` on the mailer's sending right is kept.** The plan (part
     B, point 1) says removed, as before part A; kept, the mailer can send only as
     `noreply@<domain>`, not as any address of the domain: narrower, and it costs nothing. The
     plan's point 1 is corrected to say so.
  2. the commit is **pushed before the deploy**, so that the commit the cloud runs is on
     `origin`;
  3. this release is **tagged `v4.3.2`**, on the record's commit, with its row in `README.md`
     "Versions".

## Brief

Implement part B of plan step m10, "Cloud, stage `on`" (`docs/EMAIL_PLAN.md`), following
CLAUDE.md's working rhythm: its checks, an honest report, a stop at each pause.

AWS has granted SES production access: the account is out of the sandbox, and mail reaches any
address. After this part the mailer's role sends only through the domain's identity again, the
root `CLAUDE.md`'s rule on wildcards has no exception left, the real people are invited, the test
people are gone, and the e-mail plan is finished: `docs/EMAIL_ARCHITECTURE.md` becomes a record.

Read these in full first:
- `CLAUDE.md`: "Working rhythm" (**the closing message is short**), "Hard rules from the
  design" (the IAM rule and its exception), **"Cloud safety"**, "Comments", "Changing these
  files"; then `backend/CLAUDE.md`.
- `docs/EMAIL_PLAN.md`: **step m10, its findings on the sandbox, part A's "As done" note and
  part B**; section 4's row m10 B; section 5.2; section 7.
- `docs/RUNBOOK.md`: section 2 (the deploy and the gate), **2.4** (the smoke test),
  **3.3 "At `on`, part B"** (already rewritten for several calendars: the people are invited
  by each calendar's Administrator, by address), **5.11** (its "Owed to part B" line), and the
  record of the last deploy, **5.16**, for how a deploy is run today (`AWS_PROFILE`).
- `docs/EMAIL_ARCHITECTURE.md` sections **8.5**, **12.2**, **13.2** and its status line.
- `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections **5.7**, **12.2** and **18** (the sandbox, the
  mailer's exception, what part B is after the release of several calendars).
- `docs/ARCHITECTURE.md` section 7.1, rows "Least privilege IAM" and "Mail only to oneself".
- `backend/template.yaml`, the mailer's role (`MailerRole`: its comment and the policy
  `send-mail`) and the domain's identity (`AWS::SES::EmailIdentity`).
- `backend/tests/unit/lint/iam.test.ts`: the reader of the templates' permissions, which lets
  `MailerRole` alone hold `identity/*`.

## Where we are (2026-12-03)

- `main` at `2946c32`, clean, pushed; tag `v4.3.1`. The cloud runs that code, API and page, at
  `MailStage=on`. The plan was written before several calendars: what it says of "the Users of
  step m9's list" and of `miri` and `enri` is now `docs/RUNBOOK.md` section 3.3, part B's
  points 2 and 3 (the people of the pool of people, invited by their calendar's Administrator).
- SES: the domain verified, DKIM `SUCCESS`; **production access granted** (the support case,
  2026-12-02). The address identities verified for part A still exist.
- The mailer's `ses:SendEmail` is on `identity/*`, with the condition `ses:FromAddress`, since
  `d2817ab`. The only places that still name it as current: `backend/template.yaml`, the root
  `CLAUDE.md`, `backend/tests/unit/lint/iam.test.ts`, `docs/ARCHITECTURE.md`,
  `docs/EMAIL_ARCHITECTURE.md`, `docs/MULTI_CALENDAR_ARCHITECTURE.md`, `docs/RUNBOOK.md` section
  3.3. The finished plans and the records (`docs/MULTILANGUAGE_PLAN.md`,
  `docs/TEST_LEVELS_PLAN.md`, `docs/RUNBOOK.md` sections 5.x) are history and stay as they are.
- The smoke test has grown since the plan: it had 65 lines then and 86 at the last releases.
  "Every line PASS" is the bar, not a number.
- The plan's row m10 B names documents' versions of 2026-11-28 (`docs/ARCHITECTURE.md` v18…):
  the session works from what each document says today and tells me where the row is stale.

## The part

In this order. **Each point that changes the cloud waits for my go**; the session proposes the
exact command and I run it.

1. **The start, read-only.** `aws sesv2 get-account --query '{production:ProductionAccessEnabled,quota:SendQuota}'`:
   `production` true; the new quota and rate kept for the record. `aws sesv2 get-email-identity
   --email-identity enricopiccinin.com` with a `--query` of `VerificationStatus` and
   `DkimAttributes.Status`: both `SUCCESS`. The pool of people's members counted by group, read
   only and **printing no address** (counts, never `Attributes`), so that point 5 knows who is
   there.
2. **The code.** In `backend/template.yaml` the mailer's `ses:SendEmail` names the domain's
   identity (from `MailDomain`, as the identity resource does) and the configuration set; the
   condition `ses:FromAddress` kept (decision 1); the role's comment says what the role is now, with no
   history. `backend/tests/unit/lint/iam.test.ts` loses the mailer's exception: its test now
   shows that `identity/*` is refused for `MailerRole` too. The root `CLAUDE.md`'s IAM rule
   without its exception: "IAM policies never use a wildcard action or resource." Then
   `npm run check` (what it plans, and why); every check green. `grep -rn 'identity/\*'
   backend/template.yaml backend/tests CLAUDE.md docs/ARCHITECTURE.md` finds nothing.
   Committed on my go, then pushed (decision 2).
3. **The API's deploy** (my go): the gate's `verify` on that commit (`DYNAMODB_PORT=8002 npm run
   verify -w backend`, with `local:api` and `local:lambda` running), then `npm run deploy -w
   backend`. The change set is read before `y`: **the mailer's role alone, Modify**, nothing
   else. Anything else is a stop. The page is not deployed: neither `frontend/` nor `shared/`
   changes.
4. **The smoke test** in the cloud (my go), as a super-user whose address receives mail: every
   line PASS, its mail on demand `sent`, its closing mails in each super-user's mailbox, each
   Excel file opening. Then the log groups since the deploy searched by field only (`level`,
   `status`, `route`, `reason`), never `@message`: no `error`, no 5xx. **If the mail line fails
   with `AccessDeniedException`** (AWS does not say whether SES, out of the sandbox, still checks
   the role against a recipient that is a verified identity): stop and tell me. The way out is
   that recipient's address identity deleted by me in the console (`docs/RUNBOOK.md` section 3.3,
   part B, point 1), then the smoke test again on a new go; the role is not widened again.
5. **Operator, the people** (the session lists `docs/RUNBOOK.md` section 3.3, part B, points 2
   to 5 once, in plain words, and waits for my report):
   - each calendar's real people invited by its Administrator in "Users", by address; each
     receives the invitation (spam folder included), signs in and accepts; future appointments
     booked again by hand if wanted; the 20 invitations a calendar and day in mind;
   - the test people removed in "Users" by their calendar's Administrator;
   - the address identities of part A kept or deleted in the SES console, as I like; the
     domain's identity never;
   - the privacy notice updated, outside the system.
   After my report, the pool's counts by group read again, no address.
6. **The alarms, read-only.** `aws cloudwatch describe-alarms` with a `--query` of the names,
   states and last change: all `OK`, or each change explained.
7. **The documents**, from the plan's row m10 B checked against today:
   - `docs/ARCHITECTURE.md` section 7.1 (both rows), `docs/EMAIL_ARCHITECTURE.md` sections 8.5,
     12.2 (its heading too) and 13.2, `docs/MULTI_CALENDAR_ARCHITECTURE.md` sections 5.7, 12.2
     and 18: what holds out of the sandbox, the exception gone;
   - `docs/EMAIL_ARCHITECTURE.md`'s status line: a record, its content held by
     `docs/ARCHITECTURE.md`; `docs/SHARED_CALENDAR_SPEC.md` section 15 and
     `docs/CONVERSATIONAL_ARCHITECTURE.md`'s status line only if they still say e-mail is
     pending;
   - `docs/RUNBOOK.md` section 3.3 "At `on`, part B" corrected by what really happened; section
     5.11 closed with this part's record (the commit, the change set, the quota, the smoke
     test, the people invited as counts, the identities' fate, the alarms, the cost);
   - `docs/EMAIL_PLAN.md`: row m10 B, part B's "As done" note, section 7's rows of part B, the
     version line saying the plan is finished; the plan's point 1 corrected: the
     condition kept;
   - the root `CLAUDE.md`: `docs/EMAIL_PLAN.md` (and, if it is now a record, the e-mail
     architecture's line) moved among the finished work, within "Changing these files";
   - `README.md` "Versions": `v4.3.2`.
   `npm run typecheck` and `npm run lint` green.
8. **The tag `v4.3.2`** on the record's commit, created and pushed only on my word.

Not in this part: any other change to the mailer, the Reply-To per calendar
(`docs/MULTI_CALENDAR_ARCHITECTURE.md`), the daily mail in Italian still owed from
`docs/RUNBOOK.md` section 5.12, unless I ask.

## How we work in this part

- **Messages to me are short.** At the end of a point and at each pause: one or two simple
  sentences on what was done, then plainly what I must decide or do. Questions one at a time.
- **The pauses:** production access not `true`; the domain not `SUCCESS`; before each go; a
  change set with more than the mailer's role, or with a Remove or a Replacement; a smoke line
  FAIL; a mail that does not arrive or lands in spam; an alarm in ALARM that nothing explains;
  anything in the cloud that differs from `docs/RUNBOOK.md` section 3.3; two documents that
  disagree.
- **Each go is for one command.** A go for the deploy is not a go for the smoke test. When a
  command fails, I am told what happened and nothing is retried without a new go.
- **AWS in the session: read-only only** (`describe-*`, `get-*`, `list-*`, `filter-log-events`
  with fields only). Never `sam deploy`, `npm run deploy`, `npm run smoke`, a change set's
  creation or deletion, an identity's creation or deletion, or any `aws` command that creates,
  changes or deletes, from the session.
- **Recorded output**: I record with `script -q /tmp/<name>.txt <command>`; the session reads
  those files with commands that print the lines needed, never a whole file or the
  neighbourhood of a prompt, and never a line that holds an address.
- **Ask me before you stop or restart the local stack**: I run it in my own terminals.
- **Hard rules that bear on this part:** no token, password, account id or e-mail address in a
  command's argument, a log, a document or a message to me (the repository is public; the domain
  and the page's address are already in it); comments follow CLAUDE.md "Comments"; lint must
  pass.
- When two documents disagree, stop and tell me: the architecture wins over the plan, the plan
  over this brief.
- Commit only when asked.

## Acceptance (`docs/EMAIL_PLAN.md` step m10, check B)

- Production access `true`; the domain `SUCCESS` before and after.
- **The wildcard gone:** the grep of point 2 finds nothing; the root `CLAUDE.md`'s rule has no
  exception; `iam.test.ts` refuses `identity/*` for every role; the deployed mailer's role names
  the domain's identity alone (`aws iam get-role-policy` on it, read-only).
- The gate's `verify` green on the commit that ships; the change set the mailer's role alone.
- The smoke test in the cloud: every line PASS after that deploy; its mails received.
- My report: the people invited and their mails received, the test people gone, the
  identities' fate, the privacy notice.
- The alarms `OK`; the documents of point 7; `npm run typecheck` and `npm run lint` green. Then
  the short closing message, the commit suggested, and the tag `v4.3.2` on my word.
