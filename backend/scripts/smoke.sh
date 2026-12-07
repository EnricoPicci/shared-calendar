#!/usr/bin/env bash
# Post-deploy smoke test (docs/ARCHITECTURE.md section 9.3), on the API of several calendars. It
# makes two throw-away calendars and six throw-away people, plays the API on them, and removes all
# of it again. Prints PASS, FAIL or SKIP per check; exits 1 if any check failed.
#
#   npm run smoke -w backend -- <stack-name>   the deployed stack, your AWS login (after every deploy)
#   npm run smoke -w backend -- local          the local stack (local:up, local:api and local:lambda;
#                                              pass DYNAMODB_PORT)
#
# What it makes. Two calendars, smoke-<timestamp>-a and smoke-<timestamp>-b ("A" and "B" below),
# created by a super-user through POST /calendars, each with its own Administrator; a person who is
# a User of both; a User of A alone and a User of B alone; a third User of A, for the capacity. The
# lines name a person by what they are ("A's Administrator") and by the account's identifier, never
# by an address.
#
# The super-user. The script signs in as a super-user who exists already (made with
# npm run bootstrap-superuser): against a stack it asks for the address and the password, locally
# for the password of the seeded superuser@example.com. It reads the super-user's account and never
# changes it: no detail, no password, no conversation with the assistant.
#
# How the throw-away people sign in. Each is invited through the API, by POST /calendars (an
# Administrator) or POST /calendars/{calendarId}/users (a User), so Cognito makes the account with
# a temporary password and e-mails its invitation. The script cannot read that mail, so it sets
# each account a permanent password of its own making through scripts/cognito.mjs (new_password,
# node's crypto, checked against the pool's rule by password_problems in target.sh), and the person
# signs in without the challenge. Then, as the page does: accepting without the three details is
# refused, PUT /me stores made-up details, POST /me/invitations/{calendarId}/accept accepts.
#
# The addresses. Locally smoke-<timestamp>-<person>@example.com, a domain kept for examples:
# cognito-local sends nothing. Against a stack success+smoke-<timestamp>-<person>@simulator.amazonses.com,
# SES's mailbox simulator with a label: SES takes the mail, also while the account is in its
# sandbox, and delivers it to nobody (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.7; SES's guide
# on the mailbox simulator says that a label after a plus sign is accepted). So no address of a
# real person is typed, and no mail of the invitations reaches anybody. The closing mail of each
# deleted calendar is the one mail that reaches real people: it goes to every super-user of the
# stack (docs/ARCHITECTURE.md section 4, "A calendar being deleted"), two mails a run each.
#
# The stage of e-mail, MAIL_STAGE (docs/EMAIL_ARCHITECTURE.md section 13.2): the stack's parameter
# MailStage, read by target.sh; the local stack runs at 'on'. A calendar is created, and deleted,
# only at 'on', since both are a mail. At 'off' and 'domain' the script checks the sign-in, Hello
# World, the super-user's list and that POST /calendars answers 503 mail_unavailable and makes
# nothing, and says that the rest was not run.
#
# The checks, in this order:
#   - the super-user: sign-in, GET /me, POST /hello and its row in DynamoDB;
#   - the two calendars created, the same answer for both; each Administrator signs in and accepts;
#     GET /calendars answers an Administrator 403 forbidden;
#   - the invitations. Check 2 of docs/MULTI_CALENDAR_ARCHITECTURE.md section 12.3: in A, the
#     invitation of an address with no account and of one with an account answer the same status
#     and the same body, but for the person's own identifier and address. An address invited twice
#     is 409 already_invited. The Users sign in and accept; A's list of Users holds its three;
#   - POST /hello as a User and its row;
#   - check 1 of the same section: a calendar that is not the caller's answers 404
#     calendar_not_found on its routes, with the very body of a calendar that does not exist. Nine
#     routes, as A's Administrator and A's User on B and as B's Administrator and B's User on A;
#   - calendar A's set-up and appointments, on the first regular date from 50 days ahead, 03:00 to
#     05:00 local: the settings read, a type of capacity 2, a one-off window of 45 minutes refused
#     (a window lasts whole hours, docs/SHARED_CALENDAR_SPEC.md decision D33), the window created;
#     a User books their own slot with a note, lists it, moves it to the next hour and cancels it;
#     the Administrator books custom times on the 5-minute step for the User and cancels them
#     (docs/SHARED_CALENDAR_SPEC.md decision D32), and a start off the step is refused;
#   - the capacity (docs/SHARED_CALENDAR_SPEC.md decisions D24 to D31), in the slot 04:00: a User's
#     own overbook refused, two Users booked into the slot, the slot full in the Administrator's
#     view and not offered, its hour busy, in a third User's view, the third refused slot_taken,
#     then booked with overbook, the first booked again refused user_busy;
#   - check 5 of docs/MULTI_CALENDAR_ARCHITECTURE.md section 12.3: the person of both calendars
#     books 03:00 in B; in A, their view holds that hour in busyElsewhere and offers no slot there,
#     the Administrator's view holds nothing of it, and the Administrator's booking of that person
#     at that hour answers 409 user_busy with the very body of a User busy in A itself, which
#     names no calendar and no appointment;
#   - a User removed from A by its Administrator: 204, and the account, left with no link, is gone;
#   - calendar A's assistant (docs/CALENDAR_KEYS_ARCHITECTURE.md section 13, the smoke test): a
#     calendar is created without the platform's key, so A has no assistant yet. A's
#     Administrator saves a key of its own made up by the script, which Anthropic refuses:
#     400 assistant_key_refused, and A still has no key of its own; against a stack the real
#     Anthropic answers, which proves that the function of the keys reaches it, and the check
#     costs nothing. Locally the fake Claude refuses it by its last word. Then the super-user
#     turns the platform's key on for A: 200, A has the assistant;
#   - one exchange with the assistant, as A's Administrator: the sentence SMOKE_SENTENCE with A as
#     the calendar on the screen, continue while the exchange is working (eight steps at most).
#     Only statuses and counts are printed, never a text. Against a stack the real model answers,
#     which proves the key, the permissions and the route, and costs about a US cent at Anthropic
#     (docs/CONVERSATIONAL_ARCHITECTURE.md section 14); without the key the message answers
#     503 assistant_unavailable, one FAIL line. Locally the fake Claude answers, and its scripted
#     request reads the settings of a seeded calendar (tests/integration/fake-claude/answers.json),
#     which is not this person's: the exchange proves the route and the two steps, and that the
#     read was answered as a calendar that does not exist;
#   - the super-user turns the platform's key off for A again: 200, A has no assistant, and a
#     message of A's Administrator with A on the screen answers 403 assistant_off, before any
#     request to Anthropic;
#   - a person's own change of password at Cognito, as the page does (docs/ARCHITECTURE.md
#     section 6.9), as A's User: a wrong current password refused, the change, the refresh token
#     from before it still valid, GlobalSignOut and that token refused (both skipped locally:
#     cognito-local has no GlobalSignOut, docs/ARCHITECTURE.md section 8), the old password
#     refused, the new one signing in;
#   - a mail on demand for A's Administrator (POST /calendars/{calendarId}/mail, 202), and the
#     proof that the mailer sent it: against a stack its log line with the outcome sent, read in
#     its log group; locally the mail in the fake mail (http://localhost:8025), since the mailer's
#     line is printed in local:lambda's terminal, which the script cannot read;
#   - the deletion: the wrong name refused, an Administrator refused, DELETE /calendars/{calendarId}
#     with the name answered 202 for both, the calendar answering 404 at once to its Administrator,
#     both calendars gone from GET /calendars within three minutes (the closing mail, then the
#     eraser), every throw-away account gone with its last link, a deleted person refused at the
#     sign-in.
#
# What it leaves. Nothing in the pool of people and nothing in the table of the calendars: the
# eraser deletes what the two calendars held and ends the accounts, and the script deletes its two
# Hello World rows itself. On every exit, also after a failed check or Ctrl-C, the same removal
# runs: the assistant's conversation ended, the calendars deleted through the API and waited for,
# an account still there deleted straight in Cognito, the rows deleted. What stays expires by
# itself: the items of the ended conversation in the table of the assistant, and the count of the
# day's mails of one person in the table of the mails. So the script can be run twice in a row.
# It spends invitations of its own two calendars alone: four of A's twenty of the day, three of B's.
#
# Tokens and passwords stay in shell variables and travel through pipes only: never printed, never
# command-line arguments, never written to disk. No answer body is printed: a status and an error
# code only.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/target.sh

[[ $# -eq 1 ]] || die "usage: npm run smoke -w backend -- <stack-name|local>"
load_target "$1"
TARGET=$1
[[ "$MAIL_STAGE" == off || "$MAIL_STAGE" == domain || "$MAIL_STAGE" == on ]] ||
  die "the stage of e-mail of $TARGET is '$MAIL_STAGE', not off, domain or on (a stack made before e-mail?)."

RUN="smoke-$(date +%s)"
NAME_A="$RUN-a"
NAME_B="$RUN-b"
# The six throw-away people, each a short word that the variables of a person end with
# (id_<person>, token_<person>, password_<person>, invited_<person>).
PEOPLE="ada bea both one two cap"
# An identifier no calendar has, in the shape of one: the calendar that does not exist of check 1.
NOWHERE="7ZZZZZZZZZZZZZZZZZZZZZZZZZ"
# The booking's note: the log search of docs/SHARED_CALENDAR_SPEC.md AC-36 looks for "must never
# reach a log". Never printed.
SMOKE_NOTE="smoke-test note ${RUN#smoke-}, must never reach a log"
# The assistant's exchange: a read, the same sentence for the fake Claude and the real model.
# Never printed.
SMOKE_SENTENCE="What are the calendar's settings right now?"
# A key of calendar A's own, made up: shaped as an Anthropic key, unknown to Anthropic, which
# refuses it; the fake Claude refuses a key whose last word is "refused" (docs/COMMANDS.md section
# 3.6). Never printed.
SMOKE_KEY="sk-ant-api03-${RUN}-refused"

failures=0
skipped=0
cal_a=""
cal_b=""
super_token=""
super_row=""
person_row=""
asst_open=false     # the assistant's message was sent and its conversation not ended yet
removal_done=false  # the calendars were deleted and seen gone by the checks themselves
cleanup_failed=false
for person in $PEOPLE; do
  printf -v "id_$person" '%s' ""
  printf -v "token_$person" '%s' ""
  printf -v "password_$person" '%s' ""
  printf -v "invited_$person" '%s' false
done

pass() { echo "PASS  $*"; }
# skip <check>: a check the local stack cannot run; never used against a stack.
skip() {
  echo "SKIP  $*"
  skipped=$((skipped + 1))
}
fail() {
  echo "FAIL  $*"
  failures=$((failures + 1))
}
# stop <check>: a failed check without which nothing after it can run; the removal runs on exit.
stop() {
  fail "$* (nothing else can run)"
  exit 1
}

# label_of <person>: what the lines call a person.
label_of() {
  case "$1" in
    ada) printf "A's Administrator" ;;
    bea) printf "B's Administrator" ;;
    both) printf "the User of both" ;;
    one) printf "A's User" ;;
    two) printf "B's User" ;;
    cap) printf "A's third User" ;;
  esac
}

# address_of <person>: the throw-away address of a person (the header says why these). Never printed.
address_of() {
  if [[ "$TARGET" == local ]]; then
    printf '%s-%s@example.com' "$RUN" "$1"
  else
    printf 'success+%s-%s@simulator.amazonses.com' "$RUN" "$1"
  fi
}

# of <kind> <person>: the value of the variable <kind>_<person>.
of() {
  local name="$1_$2"
  printf '%s' "${!name}"
}

# sign_in <address>: password on stdin, access token on stdout. Fails on a Cognito error (printed
# to stderr) and when Cognito answers with a challenge instead of tokens.
sign_in() { cognito sign-in "$CLIENT_ID" "$1"; }

# api <method> <path> <token> [json body]: sets STATUS and BODY. The token reaches curl on stdin
# as a header (-H @-), never as an argument. STATUS is 000 when the API cannot be reached.
api() {
  local response
  response=$(printf 'Authorization: Bearer %s\n' "$3" |
    curl -sS --max-time 60 -X "$1" -H @- -H 'Content-Type: application/json' \
      ${4:+--data "$4"} -w '\n%{http_code}' "$API_URL$2") || { STATUS=000; BODY=""; return 0; }
  STATUS=${response##*$'\n'}
  BODY=${response%$'\n'*}
}

# field <name>: a string field of the API answer in BODY (see json_field in target.sh).
field() { printf '%s' "$BODY" | json_field "$1"; }

# The error code of an API answer, safe to print (never the body itself: it may hold a person's
# details).
error_code() {
  local code
  code=$(field error)
  printf '%s' "${code:-$(field message)}"
}

# answered <status> [code]: whether the last answer has that status and, when given, that error code.
answered() {
  [[ "$STATUS" == "$1" ]] || return 1
  [[ $# -lt 2 || "$(field error)" == "$2" ]]
}

# cal <mode> [args]: reads the answer in BODY, in node (stdin; never printed, only what a mode
# returns is written):
#   test <code> [args]   exit 0 if the JavaScript body <code> returns true for b (answer), a (args)
#   get <code> [args]    writes the string <code> returns (an id, a count; never the answer itself)
#   day                  settings answer -> "<zone> <date> <instant of 03:00>": the first date from
#                        50 days ahead whose 03:00, 04:00 and 05:00 local exist and lie 60 real
#                        minutes apart, so a day on which the clocks change at night is passed over
# The time helpers are shared/src/calendar/time.ts itself (Node 22 runs it, stripping its types),
# so local dates and DST follow the back end's rules and never the machine's zone.
CAL_JS='
const fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
const [mode, ...a] = process.argv.slice(1);
let b;
try { b = JSON.parse(fs.readFileSync(0, "utf8")); } catch { process.exit(1); }
const out = (text) => process.stdout.write(text);
if (mode === "test" || mode === "get") {
  let r;
  try { r = new Function("b", "a", a[0])(b, a.slice(1)); } catch { r = undefined; }
  if (mode === "test") process.exit(r === true ? 0 : 1);
  if (typeof r === "string") out(r);
  process.exit(0);
}
const HOUR = 3600000;
import(pathToFileURL(path.resolve("../shared/src/calendar/time.ts")).href).then((t) => {
  if (mode !== "day") process.exit(1);
  const zone = b.timeZone;
  if (!t.isValidTimeZone(zone)) process.exit(1);
  const first = t.addDays(t.localDateOf(new Date().toISOString(), zone), 50);
  for (let i = 0; i < 5; i++) {
    const date = t.addDays(first, i);
    const at = ["03:00", "04:00", "05:00"].map((time) => t.toInstant(date, time, zone));
    const regular = at.every((instant, n) => t.localDateOf(instant, zone) === date &&
      t.localTimeOf(instant, zone) === ["03:00", "04:00", "05:00"][n] &&
      (n === 0 || Date.parse(instant) - Date.parse(at[n - 1]) === HOUR));
    if (regular) return out([zone, date, at[0]].join(" "));
  }
  process.exit(1);
}).catch(() => process.exit(1));
'
cal() { printf '%s' "$BODY" | node --disable-warning=ExperimentalWarning -e "$CAL_JS" "$@"; }

# minutes_after <instant> <minutes>: the instant that many real minutes later, in the API's form.
minutes_after() {
  node -e 'process.stdout.write(new Date(Date.parse(process.argv[1]) + Number(process.argv[2]) * 60000).toISOString())' "$1" "$2"
}

# new_password: a new random password of 20 characters, on stdout for the caller's variable only:
# one upper-case letter, one lower-case letter, one digit and one symbol at least, the rest from all
# four, shuffled, each pick by node's crypto.randomInt. Fails unless password_problems (target.sh)
# finds nothing missing of the pool's rule.
new_password() {
  local password
  password=$(node -e '
const { randomInt } = require("crypto");
const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "-_!#%+=.,"];
const all = sets.join("");
const chars = sets.map((set) => set[randomInt(set.length)]);
while (chars.length < 20) chars.push(all[randomInt(all.length)]);
for (let i = chars.length - 1; i > 0; i--) {
  const j = randomInt(i + 1);
  [chars[i], chars[j]] = [chars[j], chars[i]];
}
process.stdout.write(chars.join(""));') || return 1
  [[ -z "$(printf '%s' "$password" | password_problems)" ]] || return 1
  printf '%s' "$password"
}

# hello_row <messageId> <role> <account>: whether the row the API wrote, read straight from
# DynamoDB, holds that role and that account's identifier.
hello_row() {
  local row role user_id
  row=$(ddb get-item --table-name "$TABLE_NAME" --key "{\"messageId\": {\"S\": \"$1\"}}" \
    --query 'Item.[role.S, userId.S]' --output text 2>/dev/null) || return 1
  read -r role user_id <<< "$row"
  [[ "$role" == "$2" && "$user_id" == "$3" ]]
}

# account_state <person>: "there", "gone", or "unknown" when the pool could not be read; the
# account is looked for by its address, which is how an account without a known identifier is found.
account_state() {
  local output
  if output=$(idp admin-get-user --user-pool-id "$POOL_ID" --username "$(address_of "$1")" --query Username --output text 2>&1); then
    printf 'there'
  elif [[ "$output" == *UserNotFoundException* ]]; then
    printf 'gone'
  else
    printf 'unknown'
  fi
}

# listed <name>: "<calendarId> <state>" of the calendar of that name in the GET /calendars answer
# in BODY, or nothing when the list does not hold it.
listed() { cal get 'const c = (b.calendars || []).find((x) => x.name === a[0]); return c ? c.calendarId + " " + c.state : "";' "$1"; }

# wait_gone: asks GET /calendars every three seconds, three minutes at most, until it lists
# neither of the two calendars; leaves the seconds it took in waited. Fails when they are still
# listed at the end, or when the list cannot be read.
wait_gone() {
  local started=$SECONDS
  waited=0
  while (( SECONDS - started <= 180 )); do
    api GET /calendars "$super_token"
    if [[ "$STATUS" == 200 && -z "$(listed "$NAME_A")" && -z "$(listed "$NAME_B")" ]]; then
      waited=$((SECONDS - started))
      return 0
    fi
    sleep 3
  done
  waited=$((SECONDS - started))
  return 1
}

# Removes whatever the run made and has not removed, on every exit: the assistant's conversation,
# the two calendars through DELETE /calendars/{calendarId} (found by their names in the
# super-user's list, so one whose creation was never answered is found too), each account the
# eraser did not end, the two Hello World rows. Quiet when there is nothing to remove.
cleanup() {
  local status=$? person name found id token listed_a listed_b
  trap - EXIT
  token=$(of token ada)
  if [[ "$asst_open" == true && -n "$token" ]]; then
    api DELETE /assistant/conversation "$token"
    [[ "$STATUS" == 204 ]] && echo "cleanup: the assistant's conversation of A's Administrator ended"
  fi
  if [[ "$removal_done" == false && -n "$super_token" ]]; then
    api GET /calendars "$super_token"
    if [[ "$STATUS" == 200 ]]; then
      # Both are looked for in the list before the first is deleted: a deletion's answer takes
      # the list's place in BODY.
      found=false
      listed_a=$(listed "$NAME_A")
      listed_b=$(listed "$NAME_B")
      for name in "$NAME_A" "$NAME_B"; do
        if [[ "$name" == "$NAME_A" ]]; then id=${listed_a%% *}; else id=${listed_b%% *}; fi
        [[ -n "$id" ]] || continue
        found=true
        api DELETE "/calendars/$id" "$super_token" "{\"name\": \"$name\"}"
        if [[ "$STATUS" == 202 ]]; then
          echo "cleanup: calendar $id deleted through the API"
        else
          echo "CLEANUP FAILED: DELETE /calendars/$id ($name) -> $STATUS $(error_code); delete it as a super-user." >&2
          cleanup_failed=true
        fi
      done
      if [[ "$found" == true ]]; then
        if wait_gone; then
          echo "cleanup: the calendars are gone from GET /calendars after $waited s"
        else
          echo "CLEANUP FAILED: a calendar of $RUN is still listed after $waited s; see docs/RUNBOOK.md on a deletion that is stuck." >&2
          cleanup_failed=true
        fi
      fi
    else
      echo "CLEANUP FAILED: GET /calendars -> $STATUS; look for the calendars $NAME_A and $NAME_B as a super-user." >&2
      cleanup_failed=true
    fi
  fi
  for person in $PEOPLE; do
    [[ "$(of invited "$person")" == true ]] || continue
    case "$(account_state "$person")" in
      gone) ;;
      there)
        if idp admin-delete-user --user-pool-id "$POOL_ID" --username "$(address_of "$person")" >/dev/null 2>&1; then
          echo "cleanup: the account of $(label_of "$person") deleted straight in Cognito"
        else
          echo "CLEANUP FAILED: the account of $(label_of "$person") of $RUN is still in pool $POOL_ID; delete it in the Cognito console." >&2
          cleanup_failed=true
        fi
        ;;
      *)
        echo "CLEANUP FAILED: pool $POOL_ID could not be read for the account of $(label_of "$person") of $RUN." >&2
        cleanup_failed=true
        ;;
    esac
  done
  for id in $super_row $person_row; do
    ddb delete-item --table-name "$TABLE_NAME" --key "{\"messageId\": {\"S\": \"$id\"}}" >/dev/null 2>&1 || {
      echo "CLEANUP FAILED: the Hello World row $id is still in $TABLE_NAME." >&2
      cleanup_failed=true
    }
  done
  [[ "$cleanup_failed" == true ]] && status=1
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# enter <person> <calendarId>: the invited person comes in, as the header says: at their first
# calendar a permanent password, the sign-in, the invitation seen in GET /me, the acceptance
# refused without the details, the details stored; then the acceptance. Stops the run at the first
# failure: everything after it needs the person.
enter() {
  local person=$1 calendar=$2 label password token
  label=$(label_of "$person")
  token=$(of token "$person")
  if [[ -z "$token" ]]; then
    password=$(new_password) || stop "people: no password from new_password that passes the pool's rule"
    printf '%s' "$password" | cognito set-password "$POOL_ID" "$(address_of "$person")" ||
      stop "people: no permanent password could be set for $label"
    token=$(printf '%s' "$password" | sign_in "$(address_of "$person")") || stop "people: sign-in as $label"
    printf -v "password_$person" '%s' "$password"
    printf -v "token_$person" '%s' "$token"
    api GET /me "$token"
    if [[ "$STATUS" == 200 ]] &&
      cal test 'return b.superuser === false && b.givenName === null && b.calendars.length === 0 && b.invitations.some((i) => i.calendarId === a[0]);' "$calendar"; then
      printf -v "id_$person" '%s' "$(field id)"
      pass "people: $label signs in with a password set through scripts/cognito.mjs, no challenge (account $(field id)): no detail, the invitation waiting"
    else
      stop "people: GET /me as $label -> $STATUS $(error_code), or not a new person with the invitation"
    fi
    api POST "/me/invitations/$calendar/accept" "$token"
    if answered 409 details_required; then
      pass "people: $label accepting without the three details -> 409 details_required"
    else
      fail "people: $label accepting without the three details -> $STATUS $(error_code), expected 409 details_required"
    fi
    api PUT /me "$token" "{\"givenName\": \"Smoke\", \"familyName\": \"Test\", \"address\": \"1 Smoke Street\"}"
    [[ "$STATUS" == 200 && "$(field givenName)" == Smoke ]] || stop "people: PUT /me as $label -> $STATUS $(error_code)"
  fi
  api POST "/me/invitations/$calendar/accept" "$token"
  if [[ "$STATUS" == 200 ]] && cal test 'return b.calendars.some((c) => c.calendarId === a[0]) && !b.invitations.some((i) => i.calendarId === a[0]);' "$calendar"; then
    pass "people: $label stores the details and accepts calendar $calendar -> 200, the calendar among theirs"
  else
    stop "people: $label accepting calendar $calendar -> $STATUS $(error_code)"
  fi
}

# invite <person> <calendarId> <Administrator's token>: POST /calendars/{calendarId}/users with
# the person's address; sets STATUS and BODY. The address is made by address_of, so it holds no
# quote to escape.
invite() {
  printf -v "invited_$1" '%s' true
  api POST "/calendars/$2/users" "$3" "{\"email\": \"$(address_of "$1")\"}"
}

# invitation_shape: the status of the invitation's answer in BODY with the names of its fields
# and its state, which is all of the answer but the person's own identifier and address.
invitation_shape() {
  printf '%s ' "$STATUS"
  cal get 'return Object.keys(b).sort().join(",") + " " + b.status + " " + (typeof b.userId === "string" && b.userId.length > 0 && typeof b.email === "string");'
}

# The routes of check 1, each "<method> <path after /calendars/{calendarId}> <body or ->". The
# booking's body would be refused as invalid on a calendar of the caller's: the gate answers first.
ROUTES='GET /settings -
GET /types -
GET /users -
GET /view?from=2030-01-07&to=2030-01-07 -
GET /appointments?upcoming=true -
POST /appointments {}
POST /mail {"from":"2030-01-07","to":"2030-01-07"}
PUT / {"name":"smoke"}
LEAVE / -'

# route_call <calendarId> <token> <method> <path> <body>: one route of ROUTES on that calendar.
# LEAVE is DELETE /me/calendars/{calendarId}, the one route of the list that is not under
# /calendars and still answers 404 calendar_not_found.
route_call() {
  local body=$5 path="/calendars/$1${4%/}"
  [[ "$body" == - ]] && body=""
  if [[ "$3" == LEAVE ]]; then
    api DELETE "/me/calendars/$1" "$2"
  else
    api "$3" "$path" "$2" "$body"
  fi
}

# The answers of a calendar that does not exist, one line per route of ROUTES, read once.
nowhere_answers=""
read_nowhere() {
  local method path body
  while read -r method path body; do
    route_call "$NOWHERE" "$1" "$method" "$path" "$body"
    nowhere_answers+="$STATUS $BODY"$'\n'
  done <<< "$ROUTES"
}

# not_mine <person> <calendar letter> <calendarId>: check 1 for one caller, every route of ROUTES
# on a calendar that is not theirs: 404 calendar_not_found, and the status and the body equal to
# those of the calendar that does not exist.
not_mine() {
  local token method path body n=0 wrong="" expected
  token=$(of token "$1")
  while read -r method path body; do
    n=$((n + 1))
    route_call "$3" "$token" "$method" "$path" "$body"
    expected=$(printf '%s' "$nowhere_answers" | sed -n "${n}p")
    if ! answered 404 calendar_not_found || [[ "$STATUS $BODY" != "$expected" ]]; then
      wrong+=" [$method ${path%%\?*} -> $STATUS $(error_code)]"
    fi
  done <<< "$ROUTES"
  if [[ -z "$wrong" ]]; then
    pass "check 1: $(label_of "$1") on calendar $2: $n routes -> 404 calendar_not_found, the body of a calendar that does not exist"
  else
    fail "check 1: $(label_of "$1") on calendar $2, not the answer of a calendar that does not exist:$wrong"
  fi
}

# book <calendarId> <token> <json body>: POST /calendars/{calendarId}/appointments; sets STATUS and
# BODY, and booked_id to the appointment's id when one was made.
book() {
  booked_id=""
  api POST "/calendars/$1/appointments" "$2" "$3"
  if [[ "$STATUS" == 201 ]]; then booked_id=$(field appointmentId); fi
}

# set_up <calendar letter> <calendarId> <Administrator's token> <end>: a type "smoke" of capacity 2
# and its one-off window from 03:00 to <end> on the run's date; leaves the type's id in type_id.
set_up() {
  api POST "/calendars/$2/types" "$3" '{"name": "smoke", "capacity": 2}'
  type_id=""
  if [[ "$STATUS" == 201 ]]; then type_id=$(field typeId); fi
  if [[ -n "$type_id" ]] && cal test 'return b.name === "smoke" && b.capacity === 2;'; then
    pass "calendar $1: POST /types smoke, capacity 2 -> 201"
  else
    stop "calendar $1: POST /types smoke, capacity 2 -> $STATUS $(error_code)"
  fi
  if [[ "$1" == A ]]; then
    api POST "/calendars/$2/windows" "$3" "{\"date\": \"$day\", \"start\": \"03:05\", \"end\": \"03:50\", \"typeId\": \"$type_id\"}"
    if answered 400 invalid_request; then
      pass "calendar A: POST /windows $day 03:05-03:50 -> 400 invalid_request (not whole hours)"
    else
      fail "calendar A: POST /windows $day 03:05-03:50 -> $STATUS $(error_code), expected 400 invalid_request"
    fi
  fi
  api POST "/calendars/$2/windows" "$3" "{\"date\": \"$day\", \"start\": \"03:00\", \"end\": \"$4\", \"typeId\": \"$type_id\"}"
  if [[ "$STATUS" == 201 && -n "$(field windowId)" ]]; then
    pass "calendar $1: POST /windows $day 03:00-$4 -> 201"
  else
    stop "calendar $1: POST /windows $day 03:00-$4 -> $STATUS $(error_code)"
  fi
}

# Calendar A's appointments, as the header says: a User's own booking, its listing, its move and
# its cancellation, then the Administrator's custom times. A failed check stops this part alone.
appointments_journey() {
  local admin user id moved
  admin=$(of token ada)
  user=$(of token one)
  book "$cal_a" "$user" "{\"start\": \"$t0\", \"note\": \"$SMOKE_NOTE\"}"
  id=$booked_id
  if [[ -n "$id" ]] &&
    cal test 'return b.status === "booked" && b.user === undefined && b.start === a[0] && b.end === a[1] && b.typeName === "smoke" && b.note === a[2] && typeof b.cancellableUntil === "string";' "$t0" "$t1" "$SMOKE_NOTE"; then
    pass "calendar A: A's User books their own slot $day 03:00 with a note -> 201, booked, 60 min, type smoke"
  else
    fail "calendar A: A's User booking $day 03:00 -> $STATUS $(error_code)"
    return 0
  fi

  api GET "/calendars/$cal_a/appointments?upcoming=true" "$user"
  if [[ "$STATUS" == 200 ]] &&
    cal test 'const l = b.appointments || []; return l.length === 1 && l[0].appointmentId === a[0] && l[0].start === a[1] && l[0].note === a[2];' "$id" "$t0" "$SMOKE_NOTE"; then
    pass "calendar A: upcoming as A's User -> the appointment, with its note"
  else
    fail "calendar A: upcoming as A's User -> $STATUS $(error_code)"
  fi

  api POST "/calendars/$cal_a/appointments/$id/change" "$user" "{\"start\": \"$t1\"}"
  moved=""
  if [[ "$STATUS" == 201 ]]; then
    moved=$(cal get 'return b.booked.appointmentId;')
  fi
  if [[ -n "$moved" ]] &&
    cal test 'return b.cancelled.appointmentId === a[0] && b.cancelled.status === "cancelled" && b.cancelled.cancelReason === "changed" && b.cancelled.replacedBy === b.booked.appointmentId && b.booked.replaces === a[0] && b.booked.start === a[1] && b.booked.status === "booked" && b.booked.note === a[2];' "$id" "$t1" "$SMOKE_NOTE"; then
    pass "calendar A: A's User moves it to 04:00 -> 201, the old one cancelled (changed), the new one booked with the note"
  else
    fail "calendar A: A's User moving the appointment to 04:00 -> $STATUS $(error_code)"
    return 0
  fi

  api POST "/calendars/$cal_a/appointments/$moved/cancel" "$user"
  if [[ "$STATUS" == 200 ]] && cal test 'return b.status === "cancelled" && b.cancelReason === "cancelled";'; then
    pass "calendar A: A's User cancels it -> 200, cancelled (cancelReason cancelled)"
  else
    fail "calendar A: A's User cancelling the appointment -> $STATUS $(error_code)"
  fi

  # The Administrator's custom times on the 5-minute step (docs/SHARED_CALENDAR_SPEC.md decision
  # D32 and R-BOOK-02): 03:10-03:35 is booked for the User, the answer gives back exactly those
  # two instants and names the User, and the Administrator cancels it; then a start at 03:07, off
  # the step, is refused before anything is written.
  book "$cal_a" "$admin" "{\"userId\": \"$(of id one)\", \"start\": \"$(minutes_after "$t0" 10)\", \"end\": \"$(minutes_after "$t0" 35)\"}"
  id=$booked_id
  if [[ -n "$id" ]] &&
    cal test 'return b.status === "booked" && b.user && b.user.userId === a[0] && b.start === a[1] && b.end === a[2];' \
      "$(of id one)" "$(minutes_after "$t0" 10)" "$(minutes_after "$t0" 35)"; then
    pass "calendar A: the Administrator books $day 03:10-03:35 for A's User -> 201, the times on the 5-minute step read back, the User named"
    api POST "/calendars/$cal_a/appointments/$id/cancel" "$admin"
    if [[ "$STATUS" == 200 ]] && cal test 'return b.status === "cancelled";'; then
      pass "calendar A: the Administrator cancels 03:10-03:35 -> 200, cancelled"
    else
      fail "calendar A: the Administrator cancelling 03:10-03:35 -> $STATUS $(error_code)"
    fi
  else
    fail "calendar A: the Administrator booking $day 03:10-03:35 for A's User -> $STATUS $(error_code)"
  fi
  book "$cal_a" "$admin" "{\"userId\": \"$(of id one)\", \"start\": \"$(minutes_after "$t0" 7)\", \"end\": \"$(minutes_after "$t0" 35)\"}"
  if answered 400 invalid_request; then
    pass "calendar A: the Administrator booking $day 03:07-03:35 -> 400 invalid_request (off the 5-minute step)"
  else
    fail "calendar A: the Administrator booking $day 03:07-03:35 -> $STATUS $(error_code), expected 400 invalid_request"
  fi
}

# The capacity (docs/SHARED_CALENDAR_SPEC.md decisions D24 to D31), in A's slot 04:00, whose type
# holds two people. It leaves in busy_here the answer of a User busy in A itself, which check 5
# compares with. A failed check stops this part alone.
busy_here=""
capacity_journey() {
  local admin
  admin=$(of token ada)
  book "$cal_a" "$(of token one)" "{\"start\": \"$t1\", \"overbook\": true}"
  if answered 403 forbidden; then
    pass "capacity: overbook: true as A's User -> 403 forbidden"
  else
    fail "capacity: overbook: true as A's User -> $STATUS $(error_code), expected 403 forbidden"
  fi
  book "$cal_a" "$admin" "{\"userId\": \"$(of id one)\", \"start\": \"$t1\"}"
  if [[ "$STATUS" != 201 ]]; then
    fail "capacity: the Administrator booking $day 04:00 for A's User -> $STATUS $(error_code)"
    return 0
  fi
  book "$cal_a" "$admin" "{\"userId\": \"$(of id cap)\", \"start\": \"$t1\"}"
  if [[ "$STATUS" == 201 ]]; then
    pass "capacity: the Administrator books $day 04:00 for A's User and for A's third User -> 201 both (2 of 2)"
  else
    fail "capacity: the Administrator booking $day 04:00 for A's third User -> $STATUS $(error_code)"
    return 0
  fi

  api GET "/calendars/$cal_a/view?from=$day&to=$day" "$admin"
  if [[ "$STATUS" == 200 ]] &&
    cal test 'const s = b.days[0].slots.filter((x) => x.start === a[0]); return s.length === 1 && s[0].capacity === 2 && s[0].placesLeft === 0 && b.appointments.filter((x) => x.start === a[0]).length === 2;' "$t1"; then
    pass "capacity: the Administrator's view: the slot 04:00 with capacity 2, placesLeft 0, 2 appointments"
  else
    fail "capacity: the Administrator's view of $day -> $STATUS $(error_code), or the slot 04:00 not full"
  fi
  api GET "/calendars/$cal_a/view?from=$day&to=$day" "$(of token both)"
  if [[ "$STATUS" == 200 ]] &&
    cal test 'const d = b.days[0], s = Date.parse(a[0]), e = Date.parse(a[1]); return !d.slots.some((x) => x.start === a[0]) && d.busy.some((x) => Date.parse(x.start) <= s && e <= Date.parse(x.end)) && b.appointments.length === 0;' "$t1" "$t2"; then
    pass "capacity: the view of the User of both: the slot 04:00 not offered, 04:00-05:00 busy, nobody's appointment"
  else
    fail "capacity: the view of the User of both of $day -> $STATUS $(error_code), or the slot 04:00 still offered"
  fi

  book "$cal_a" "$admin" "{\"userId\": \"$(of id both)\", \"start\": \"$t1\"}"
  if answered 409 slot_taken; then
    pass "capacity: the Administrator booking $day 04:00 for the User of both -> 409 slot_taken"
  else
    fail "capacity: the Administrator booking $day 04:00 for the User of both -> $STATUS $(error_code), expected 409 slot_taken"
  fi
  book "$cal_a" "$admin" "{\"userId\": \"$(of id both)\", \"start\": \"$t1\", \"overbook\": true}"
  if [[ "$STATUS" == 201 ]]; then
    pass "capacity: the same with overbook: true -> 201 (3 of 2)"
  else
    fail "capacity: the same with overbook: true -> $STATUS $(error_code)"
  fi
  book "$cal_a" "$admin" "{\"userId\": \"$(of id one)\", \"start\": \"$t1\", \"overbook\": true}"
  if answered 409 user_busy; then
    busy_here="$STATUS $BODY"
    pass "capacity: the Administrator booking A's User again at 04:00 with overbook: true -> 409 user_busy"
  else
    fail "capacity: the Administrator booking A's User again at 04:00 with overbook: true -> $STATUS $(error_code), expected 409 user_busy"
  fi
}

# Check 5 of docs/MULTI_CALENDAR_ARCHITECTURE.md section 12.3, at 03:00, an hour in which calendar
# A holds no booked appointment: the person of both calendars is busy in B, and A shows it to that
# person alone, as a time and nothing else.
busy_elsewhere() {
  local other
  book "$cal_b" "$(of token both)" "{\"start\": \"$t0\"}"
  other=$booked_id
  if [[ -n "$other" ]]; then
    pass "check 5: the User of both books their own slot $day 03:00 in calendar B -> 201"
  else
    fail "check 5: the User of both booking $day 03:00 in calendar B -> $STATUS $(error_code) (the rest of check 5 is not run)"
    return 0
  fi

  api GET "/calendars/$cal_a/view?from=$day&to=$day" "$(of token both)"
  if [[ "$STATUS" == 200 ]] &&
    cal test 'return b.busyElsewhere.length === 1 && Object.keys(b.busyElsewhere[0]).sort().join() === "end,start" && b.busyElsewhere[0].start === a[0] && b.busyElsewhere[0].end === a[1] && !b.days[0].slots.some((x) => x.start === a[0]);' "$t0" "$t1" &&
    [[ "$BODY" != *"$cal_b"* && "$BODY" != *"$other"* ]]; then
    pass "check 5: in calendar A their view holds 03:00-04:00 in busyElsewhere, a start and an end alone, and offers no slot at 03:00"
  else
    fail "check 5: the view of calendar A of the User of both -> $STATUS $(error_code), or busyElsewhere is not the one hour, or it names calendar B"
  fi

  api GET "/calendars/$cal_a/view?from=$day&to=$day" "$(of token ada)"
  if [[ "$STATUS" == 200 ]] &&
    cal test 'return b.busyElsewhere.length === 0 && !b.appointments.some((x) => x.start === a[0]) && b.days[0].slots.some((x) => x.start === a[0] && x.placesLeft === 2);' "$t0" &&
    [[ "$BODY" != *"$cal_b"* && "$BODY" != *"$other"* ]]; then
    pass "check 5: the view of A's Administrator holds nothing of it: busyElsewhere empty, the slot 03:00 with both its places"
  else
    fail "check 5: the view of A's Administrator -> $STATUS $(error_code), or it holds something of calendar B"
  fi

  book "$cal_a" "$(of token ada)" "{\"userId\": \"$(of id both)\", \"start\": \"$t0\"}"
  if answered 409 user_busy && [[ -n "$busy_here" && "$STATUS $BODY" == "$busy_here" && "$BODY" != *"$cal_b"* && "$BODY" != *"$other"* ]]; then
    pass "check 5: A's Administrator booking that person at 03:00 -> 409 user_busy, the very body of a User busy in calendar A, no place named"
  elif answered 409 user_busy && [[ -z "$busy_here" ]]; then
    fail "check 5: A's Administrator booking that person at 03:00 -> 409 user_busy, but the capacity's user_busy to compare its body with was not answered"
  else
    fail "check 5: A's Administrator booking that person at 03:00 -> $STATUS $(error_code), expected 409 user_busy with the body of a User busy in calendar A"
  fi
}

# reply <code>: what the JavaScript body <code> returns for the assistant's answer in BODY, as text
# (a status, a count; never a text of the conversation).
reply() { cal get "return String($1);"; }

# assistant_end: ends the conversation after the message, as a check of its own.
assistant_end() {
  asst_open=false
  api DELETE /assistant/conversation "$(of token ada)"
  if [[ "$STATUS" == 204 ]]; then
    pass "assistant: DELETE /assistant/conversation -> 204, the conversation ended"
  else
    fail "assistant: DELETE /assistant/conversation at the end -> $STATUS $(error_code)"
  fi
}

# Calendar A's assistant before the exchange: a key of its own refused, then the platform's key
# turned on by the super-user. Stops the run when the switch is not on, since the exchange needs it.
assistant_keys() {
  api PUT "/calendars/$cal_a/assistant/key" "$(of token ada)" "{\"key\": \"$SMOKE_KEY\", \"responsible\": true}"
  if answered 400 assistant_key_refused; then
    api GET "/calendars/$cal_a/assistant" "$(of token ada)"
    if [[ "$STATUS" == 200 ]] && cal test 'return b.ownKey === null && b.globalKeyAllowed === false && b.available === false;'; then
      pass "keys: PUT /assistant/key of a made-up key as A's Administrator -> 400 assistant_key_refused, A with no key and no assistant"
    else
      fail "keys: after the refused key, GET /assistant -> $STATUS $(error_code), or A has a key or the assistant"
    fi
  else
    fail "keys: PUT /assistant/key of a made-up key as A's Administrator -> $STATUS $(error_code), not 400 assistant_key_refused"
  fi

  api PUT "/calendars/$cal_a/assistant/global-key" "$super_token" '{"allowed": true}'
  if [[ "$STATUS" == 200 ]] && cal test 'return b.globalKeyAllowed === true && b.available === true;'; then
    pass "keys: PUT /assistant/global-key on, as the super-user -> 200, A has the assistant"
  else
    stop "keys: PUT /assistant/global-key on, as the super-user -> $STATUS $(error_code)"
  fi
}

# The platform's key turned off again for A, and the assistant refused there.
assistant_off() {
  api PUT "/calendars/$cal_a/assistant/global-key" "$super_token" '{"allowed": false}'
  if [[ "$STATUS" == 200 ]] && cal test 'return b.globalKeyAllowed === false && b.available === false;'; then
    pass "keys: PUT /assistant/global-key off, as the super-user -> 200, A has no assistant"
  else
    fail "keys: PUT /assistant/global-key off, as the super-user -> $STATUS $(error_code)"
    return 0
  fi
  api POST /assistant/messages "$(of token ada)" "{\"text\": \"$SMOKE_SENTENCE\", \"calendarId\": \"$cal_a\"}"
  if answered 403 assistant_off; then
    pass "keys: POST /assistant/messages in A as its Administrator -> 403 assistant_off"
  else
    fail "keys: POST /assistant/messages in A as its Administrator -> $STATUS $(error_code), not 403 assistant_off"
    # A message that was taken opened a conversation: end it.
    if [[ "$STATUS" == 200 ]]; then
      asst_open=true
      assistant_end
    fi
  fi
}

# The assistant's exchange, as A's Administrator, with calendar A as the calendar on the screen.
# Stops at the first failed check, but always ends the conversation once the message was sent.
assistant_exchange() {
  local token before="" after steps=1 said=0 n status code refused=false
  token=$(of token ada)
  api GET /assistant/conversation "$token"
  if [[ "$STATUS" == 200 ]]; then before=$(reply 'b.remainingToday') || before=""; fi
  if [[ "$before" =~ ^[0-9]+$ ]]; then
    pass "assistant: GET /assistant/conversation -> 200 ($before messages left today)"
  else
    fail "assistant: GET /assistant/conversation -> $STATUS $(error_code)"
    return 0
  fi

  asst_open=true
  api POST /assistant/messages "$token" "{\"text\": \"$SMOKE_SENTENCE\", \"calendarId\": \"$cal_a\"}"
  if [[ "$STATUS" == 200 ]]; then
    pass "assistant: POST /assistant/messages -> 200, status $(reply 'b.status')"
  else
    code=$(error_code)
    if [[ "$STATUS" == 503 && "$code" == assistant_unavailable ]]; then
      fail "assistant: POST /assistant/messages -> 503 assistant_unavailable: no key yet, or Anthropic unavailable"
    else
      fail "assistant: POST /assistant/messages -> $STATUS $code"
    fi
    assistant_end
    return 0
  fi
  said=$(reply '(b.messages || []).filter((m) => m.from === "assistant").length') || said=0

  # The first step was the message; each continue is one step more, eight in all at most.
  while [[ "$(reply 'b.status')" == working ]] && (( steps < 8 )); do
    api POST /assistant/continue "$token"
    if [[ "$STATUS" != 200 ]]; then
      fail "assistant: POST /assistant/continue (step $((steps + 1))) -> $STATUS $(error_code)"
      assistant_end
      return 0
    fi
    steps=$((steps + 1))
    n=$(reply '(b.messages || []).filter((m) => m.from === "assistant").length') || n=0
    said=$((said + ${n:-0}))
    if cal test 'return (b.messages || []).some((m) => m.from === "assistant" && m.text.includes("calendar_not_found"));'; then refused=true; fi
  done

  status=$(reply 'b.status') || status=""
  if [[ "$status" == idle ]]; then
    pass "assistant: the exchange ended idle after $steps steps"
  else
    fail "assistant: the exchange is $status after $steps steps"
    assistant_end
    return 0
  fi
  if (( steps >= 2 )); then
    pass "assistant: a tool was asked for ($steps steps: the request, then the answer)"
  else
    fail "assistant: no tool was asked for (answered in $steps step)"
  fi
  if (( said >= 1 )); then
    pass "assistant: the answer holds $said message(s) of the assistant"
  else
    fail "assistant: the answer holds no message of the assistant"
  fi
  # The fake Claude's answer is the result of its read, word for word, and its read names a seeded
  # calendar, which A's Administrator is nothing on.
  if [[ "$TARGET" == local ]]; then
    if [[ "$refused" == true ]]; then
      pass "assistant: the fake Claude's read of a seeded calendar, not this person's, was answered calendar_not_found"
    else
      fail "assistant: the fake Claude's read of a seeded calendar, not this person's, was not answered calendar_not_found"
    fi
  fi
  after=$(reply 'b.remainingToday') || after=""
  if [[ "$after" == "$((before - 1))" ]]; then
    pass "assistant: $after messages left today, one less"
  else
    fail "assistant: $after messages left today, expected $((before - 1))"
  fi
  assistant_end
}

# The change of A's User's own password (the header says what and why). Stops at the first failed
# check that leaves nothing to test; password_one follows the password the person has.
password_journey() {
  local address tokens access refresh old new wrong err
  address=$(address_of one)
  old=$password_one
  if ! tokens=$(printf '%s' "$old" | cognito tokens "$CLIENT_ID" "$address"); then
    fail "password: sign-in as A's User for its access and refresh tokens"
    return 0
  fi
  access=${tokens%%$'\n'*}
  refresh=${tokens#*$'\n'}
  refresh=${refresh%$'\n'}
  tokens=""
  if ! new=$(new_password) || ! wrong=$(new_password) || [[ "$new" == "$old" || "$wrong" == "$old" ]]; then
    fail "password: no new password from new_password that passes the pool's rule"
    return 0
  fi

  if err=$(printf '%s\n%s\n%s\n' "$access" "$wrong" "$new" | cognito change-password 2>&1); then
    password_one=$new
    fail "password: ChangePassword with a wrong current password succeeded"
    return 0
  elif [[ "$err" == NotAuthorizedException* || "$err" == InvalidPasswordException* ]]; then
    pass "password: ChangePassword with a wrong current password is refused (${err%% *})"
  else
    fail "password: ChangePassword with a wrong current password is refused for an unexpected reason: ${err%% *}"
    return 0
  fi

  if err=$(printf '%s\n%s\n%s\n' "$access" "$old" "$new" | cognito change-password 2>&1); then
    password_one=$new
    pass "password: ChangePassword as A's User succeeds"
  else
    # The answer may have been lost after the change was made: the password the person has decides.
    if printf '%s' "$new" | sign_in "$address" >/dev/null 2>&1; then password_one=$new; fi
    fail "password: ChangePassword as A's User -> ${err%% *}"
    return 0
  fi

  if err=$(printf '%s\n' "$refresh" | cognito refresh "$CLIENT_ID" 2>&1); then
    pass "password: the refresh token from before the change still works after ChangePassword alone"
  else
    fail "password: the refresh token from before the change is refused after ChangePassword alone: ${err%% *}"
  fi

  if [[ "$TARGET" == local ]]; then
    skip "password: GlobalSignOut (cognito-local has none, docs/ARCHITECTURE.md section 8)"
    skip "password: the refresh token from before the change refused after GlobalSignOut"
  elif err=$(printf '%s\n' "$access" | cognito sign-out 2>&1); then
    pass "password: GlobalSignOut with the access token from before the change succeeds"
    if err=$(printf '%s\n' "$refresh" | cognito refresh "$CLIENT_ID" 2>&1); then
      fail "password: the refresh token from before the change still works after GlobalSignOut"
    elif [[ "$err" == NotAuthorizedException* ]]; then
      pass "password: the refresh token from before the change is refused after GlobalSignOut (NotAuthorizedException)"
    else
      fail "password: the refresh token from before the change is refused for an unexpected reason: ${err%% *}"
    fi
  else
    fail "password: GlobalSignOut with the access token from before the change -> ${err%% *}"
  fi
  access=""
  refresh=""

  if err=$(printf '%s' "$old" | sign_in "$address" 2>&1 >/dev/null); then
    fail "password: the old password still signs in"
  elif [[ "$err" == NotAuthorizedException* || "$err" == InvalidPasswordException* ]]; then
    pass "password: the old password is refused at the sign-in (${err%% *})"
  else
    fail "password: the old password fails to sign in for an unexpected reason: ${err%% *}"
  fi
  if printf '%s' "$new" | sign_in "$address" >/dev/null; then
    pass "password: the new password signs in"
  else
    fail "password: the new password does not sign in"
  fi
}

# fake_mail_count <address>: how many mails the local fake mail holds for <address> (stdin of node,
# never printed), or nothing when the fake mail cannot be read.
fake_mail_count() {
  curl -sS --max-time 10 -G --data-urlencode "to=$1" http://localhost:8025/mails 2>/dev/null |
    node -e 'try { process.stdout.write(String(JSON.parse(require("fs").readFileSync(0, "utf8")).mails.length)); } catch {}'
}

# mailer_sent_since <epoch ms>: how many of the mailer's log lines since then say that a mail of
# calendar A was sent on demand; read-only, in the stack's log group of the mailer
# (backend/template.yaml, MailerLogGroup). The AWS CLI reads the answer page by page and prints
# the query's count once per page, one line each, so the lines are added up into one number.
mailer_sent_since() {
  aws logs filter-log-events --log-group-name "/aws/lambda/$TARGET-mailer" --start-time "$1" \
    --filter-pattern "{ (\$.outcome = \"sent\") && (\$.kind = \"calendar\") && (\$.calendarId = \"$cal_a\") }" \
    --query 'length(events)' --output text 2>/dev/null | awk '{ s += $1 } END { print s + 0 }'
}

# A mail on demand for A's Administrator, today to today: POST /calendars/{calendarId}/mail answers
# 202; then, for up to a minute, the proof that the mailer sent it (the header says how locally).
mail_check() {
  local today since address before="" count="" tries=0
  today=$(date -u +%Y-%m-%d)
  if [[ "$TARGET" == local ]]; then
    address=$(address_of ada)
    before=$(fake_mail_count "$address")
    if [[ ! "$before" =~ ^[0-9]+$ ]]; then
      fail "mail: the fake mail cannot be read (npm run local:up)"
      return 0
    fi
  fi
  since=$(node -p 'Date.now() - 5000')
  api POST "/calendars/$cal_a/mail" "$(of token ada)" "{\"from\": \"$today\", \"to\": \"$today\"}"
  if [[ "$STATUS" == 202 && "$(field status)" == queued ]]; then
    pass "mail: POST /calendars/{calendarId}/mail $today to $today as A's Administrator -> 202, queued"
  else
    fail "mail: POST /calendars/{calendarId}/mail as A's Administrator -> $STATUS $(error_code)"
    return 0
  fi

  while (( tries < 12 )); do
    sleep 5
    tries=$((tries + 1))
    if [[ "$TARGET" == local ]]; then
      count=$(fake_mail_count "$address")
      [[ "$count" =~ ^[0-9]+$ ]] && (( count > before )) && break
    else
      count=$(mailer_sent_since "$since")
      [[ "$count" =~ ^[0-9]+$ ]] && (( count > 0 )) && break
    fi
    count=""
  done
  if [[ -n "$count" && "$TARGET" == local ]]; then
    pass "mail: the mail reached the fake mail after $((tries * 5)) s (local:lambda's terminal shows the line sent)"
  elif [[ -n "$count" ]]; then
    pass "mail: the mailer's log line says sent, after $((tries * 5)) s"
  elif [[ "$TARGET" == local ]]; then
    fail "mail: no mail in the fake mail after a minute (is npm run local:lambda running? Its terminal says why)"
  else
    fail "mail: no log line of the mailer saying sent after a minute (/aws/lambda/$TARGET-mailer)"
  fi
}

# The deletion of both calendars, as the header says, and the proof that nothing of the run is left.
deletion() {
  local id name state person left="" err
  api DELETE "/calendars/$cal_a" "$super_token" "{\"name\": \"$NAME_B\"}"
  if answered 409 name_mismatch; then
    pass "deletion: DELETE /calendars/{calendarId} of A with another name -> 409 name_mismatch"
  else
    fail "deletion: DELETE /calendars/{calendarId} of A with another name -> $STATUS $(error_code), expected 409 name_mismatch"
  fi
  api DELETE "/calendars/$cal_a" "$(of token ada)" "{\"name\": \"$NAME_A\"}"
  if answered 403 forbidden; then
    pass "deletion: DELETE /calendars/{calendarId} of A as its Administrator -> 403 forbidden"
  else
    fail "deletion: DELETE /calendars/{calendarId} of A as its Administrator -> $STATUS $(error_code), expected 403 forbidden"
  fi

  for name in "$NAME_A" "$NAME_B"; do
    id=$cal_a
    [[ "$name" == "$NAME_B" ]] && id=$cal_b
    api DELETE "/calendars/$id" "$super_token" "{\"name\": \"$name\"}"
    if [[ "$STATUS" == 202 && "$(field state)" == deleting ]]; then
      pass "deletion: DELETE /calendars/$id with its name, as the super-user -> 202, deleting"
    else
      fail "deletion: DELETE /calendars/$id with its name, as the super-user -> $STATUS $(error_code)"
    fi
  done
  api GET "/calendars/$cal_a/settings" "$(of token ada)"
  if answered 404 calendar_not_found; then
    pass "deletion: calendar A answers its Administrator 404 calendar_not_found at once"
  else
    fail "deletion: GET /settings of calendar A as its Administrator, after the deletion -> $STATUS $(error_code), expected 404 calendar_not_found"
  fi

  if wait_gone; then
    removal_done=true
    pass "deletion: both calendars are gone from GET /calendars after $waited s (the closing mail, then the eraser)"
  else
    fail "deletion: a calendar is still listed by GET /calendars after $waited s (locally: is npm run local:lambda running?)"
    return 0
  fi

  for person in $PEOPLE; do
    state=$(account_state "$person")
    [[ "$state" == gone ]] || left+=" [$(label_of "$person"): $state]"
  done
  if [[ -z "$left" ]]; then
    pass "deletion: the six throw-away accounts are gone from the pool, each with its last link"
  else
    fail "deletion: accounts not gone from the pool:$left"
  fi
  if err=$(printf '%s' "$password_one" | sign_in "$(address_of one)" 2>&1 >/dev/null); then
    fail "deletion: sign-in as the deleted A's User still works"
  elif [[ "$err" == *NotAuthorizedException* || "$err" == *UserNotFoundException* ]]; then
    pass "deletion: sign-in as the deleted A's User fails (${err%% *})"
  else
    fail "deletion: sign-in as the deleted A's User fails for an unexpected reason: ${err%% *}"
  fi
}

# The super-user's sign-in: the address typed against a stack, the seeded one locally; the
# password typed without echo. Neither is printed or written down.
if [[ "$TARGET" == local ]]; then
  super_address="superuser@example.com"
else
  IFS= read -r -p "E-mail address of a super-user of $TARGET: " super_address || die "no address entered."
  super_address=$(printf '%s' "$super_address" | tr '[:upper:]' '[:lower:]')
  is_address "$super_address" || die "that is not an e-mail address this script takes."
fi
IFS= read -rs -p "Password of the super-user: " super_password || die "no password entered."
echo >&2
echo "Smoke test of $TARGET ($API_URL), e-mail stage $MAIL_STAGE, run $RUN"
echo

started=$SECONDS
if super_token=$(printf '%s' "$super_password" | sign_in "$super_address"); then
  pass "sign-in as the super-user"
else
  super_token=""
  stop "sign-in as the super-user"
fi
unset super_password super_address

api GET /me "$super_token"
super_id=$(field id)
if [[ "$STATUS" == 200 && -n "$super_id" ]] && cal test 'return b.superuser === true && b.calendars.length === 0 && b.invitations.length === 0;'; then
  pass "GET /me as the super-user -> 200, superuser, linked to no calendar"
else
  stop "GET /me -> $STATUS $(error_code), or the account is not a super-user's"
fi

# Hello World (docs/ARCHITECTURE.md section 4): the chain API, authorizer, Lambda, DynamoDB.
api POST /hello "$super_token"
if [[ "$STATUS" == 201 && "$(field role)" == superuser && "$(field message)" == "Hello World, the super-user is speaking" ]]; then
  super_row=$(field messageId)
  pass "hello: POST /hello as the super-user -> 201, the super-user's message"
  if hello_row "$super_row" superuser "$super_id"; then
    pass "hello: row $super_row in $TABLE_NAME (superuser, the super-user's identifier)"
  else
    fail "hello: row $super_row missing or wrong in $TABLE_NAME"
  fi
else
  fail "hello: POST /hello as the super-user -> $STATUS $(error_code)"
fi

api GET /calendars "$super_token"
if [[ "$STATUS" == 200 ]] && cal test 'return Array.isArray(b.calendars);'; then
  pass "calendars: GET /calendars as the super-user -> 200, $(cal get 'return String(b.calendars.length);') calendar(s)"
else
  stop "calendars: GET /calendars as the super-user -> $STATUS $(error_code)"
fi

# Below the stage 'on' a calendar cannot be created: the refusal is checked, and the run ends here.
if [[ "$MAIL_STAGE" != on ]]; then
  invited_ada=true
  api POST /calendars "$super_token" "{\"name\": \"$NAME_A\", \"administratorEmail\": \"$(address_of ada)\"}"
  state=$(account_state ada)
  api_status=$STATUS
  api_code=$(error_code)
  api GET /calendars "$super_token"
  if [[ "$api_status" == 503 && "$api_code" == mail_unavailable && "$state" == gone && "$STATUS" == 200 && -z "$(listed "$NAME_A")" ]]; then
    pass "calendars: POST /calendars -> 503 mail_unavailable, nothing made (stage $MAIL_STAGE)"
  else
    fail "calendars: POST /calendars at stage $MAIL_STAGE -> $api_status $api_code, expected 503 mail_unavailable and nothing made (the account: $state)"
  fi
  echo
  echo "The stage of e-mail is $MAIL_STAGE: no calendar can be created, so the checks of the calendars were NOT run."
  if (( failures > 0 )); then
    echo "Smoke test FAILED: $failures check(s)."
    exit 1
  fi
  echo "Smoke test PASSED as far as the stage allows."
  exit 0
fi

# The two calendars, created by the super-user, each with the invitation of its Administrator.
for letter in A B; do
  name=$NAME_A
  person=ada
  if [[ "$letter" == B ]]; then
    name=$NAME_B
    person=bea
  fi
  printf -v "invited_$person" '%s' true
  api POST /calendars "$super_token" "{\"name\": \"$name\", \"administratorEmail\": \"$(address_of "$person")\"}"
  id=""
  if [[ "$STATUS" == 201 ]]; then id=$(field calendarId); fi
  if [[ -n "$id" ]] && cal test 'return b.name === a[0] && b.state === "active" && b.administrator.status === "pending" && b.userCount === 0;' "$name"; then
    pass "calendars: POST /calendars $name -> 201, active, its Administrator pending (calendar $letter: $id)"
  else
    stop "calendars: POST /calendars $name -> $STATUS $(error_code)"
  fi
  if [[ "$letter" == A ]]; then cal_a=$id; else cal_b=$id; fi
done
enter ada "$cal_a"
enter bea "$cal_b"

api GET /calendars "$token_ada"
if answered 403 forbidden; then
  pass "calendars: GET /calendars as A's Administrator -> 403 forbidden"
else
  fail "calendars: GET /calendars as A's Administrator -> $STATUS $(error_code), expected 403 forbidden"
fi

# The invitations. B's Administrator invites first, so that the person of both calendars has an
# account when A's Administrator invites them: check 2 compares that answer with the one for A's
# User, whose address has no account yet.
invite both "$cal_b" "$token_bea"
[[ "$STATUS" == 202 ]] || stop "invitations: B's Administrator inviting the User of both -> $STATUS $(error_code)"
invite two "$cal_b" "$token_bea"
[[ "$STATUS" == 202 ]] || stop "invitations: B's Administrator inviting B's User -> $STATUS $(error_code)"
pass "invitations: B's Administrator invites two addresses -> 202 both"
invite one "$cal_a" "$token_ada"
[[ "$STATUS" == 202 ]] || stop "invitations: A's Administrator inviting A's User -> $STATUS $(error_code)"
shape_new=$(invitation_shape)
invite both "$cal_a" "$token_ada"
[[ "$STATUS" == 202 ]] || stop "invitations: A's Administrator inviting the User of both -> $STATUS $(error_code)"
shape_known=$(invitation_shape)
if [[ "$shape_new" == "$shape_known" && "$shape_new" == "202 email,status,userId pending true" ]]; then
  pass "check 2: in calendar A the invitation of an address with no account and of one with an account answer the same: 202, userId, email, pending"
else
  fail "check 2: the two invitations answer differently, or not 202 with userId, email and pending: [$shape_new] and [$shape_known]"
fi
invite one "$cal_a" "$token_ada"
if answered 409 already_invited; then
  pass "invitations: the same address again -> 409 already_invited"
else
  fail "invitations: the same address again -> $STATUS $(error_code), expected 409 already_invited"
fi
invite cap "$cal_a" "$token_ada"
[[ "$STATUS" == 202 ]] || stop "invitations: A's Administrator inviting A's third User -> $STATUS $(error_code)"

enter both "$cal_b"
enter two "$cal_b"
enter one "$cal_a"
enter both "$cal_a"
enter cap "$cal_a"

api GET "/calendars/$cal_a/users" "$token_ada"
if [[ "$STATUS" == 200 ]] &&
  cal test 'const u = b.users || []; return u.length === 3 && u.every((x) => x.status === "accepted" && x.givenName === "Smoke") && a.every((id) => u.some((x) => x.userId === id));' "$id_one" "$id_both" "$id_cap"; then
  pass "invitations: GET /users of calendar A -> its 3 Users, accepted, with their details"
else
  fail "invitations: GET /users of calendar A -> $STATUS $(error_code), or not its 3 accepted Users"
fi

api POST /hello "$token_one"
if [[ "$STATUS" == 201 && "$(field role)" == person && "$(field message)" == "Hello World, I am Smoke" ]]; then
  person_row=$(field messageId)
  pass "hello: POST /hello as A's User -> 201, 'Hello World, I am Smoke'"
  if hello_row "$person_row" person "$id_one"; then
    pass "hello: row $person_row in $TABLE_NAME (person, the User's identifier)"
  else
    fail "hello: row $person_row missing or wrong in $TABLE_NAME"
  fi
else
  fail "hello: POST /hello as A's User -> $STATUS $(error_code)"
fi

# Check 1, both ways.
read_nowhere "$token_ada"
not_mine ada B "$cal_b"
not_mine one B "$cal_b"
not_mine bea A "$cal_a"
not_mine two A "$cal_a"

# Calendar A: the settings give the zone and the date; then its set-up and its appointments.
api GET "/calendars/$cal_a/settings" "$token_ada"
plan=""
if [[ "$STATUS" == 200 ]]; then plan=$(cal day) || plan=""; fi
[[ -n "$plan" ]] || stop "calendar A: GET /settings -> $STATUS $(error_code), or no regular date from 50 days ahead"
read -r zone day t0 <<< "$plan"
t1=$(minutes_after "$t0" 60)
t2=$(minutes_after "$t0" 120)
pass "calendar A: GET /settings -> 200 (zone $zone); the run's date is $day, 03:00 to 05:00"
set_up A "$cal_a" "$token_ada" 05:00
appointments_journey
capacity_journey

# Calendar B's set-up, then check 5.
set_up B "$cal_b" "$token_bea" 04:00
busy_elsewhere

# A User removed by the Administrator: the link goes, and with it, the last one, the account.
api DELETE "/calendars/$cal_a/users/$id_cap" "$token_ada"
if [[ "$STATUS" == 204 && "$(account_state cap)" == gone ]]; then
  pass "removal: DELETE /users/{userId} of A's third User -> 204, the account gone with its last link"
else
  fail "removal: DELETE /users/{userId} of A's third User -> $STATUS $(error_code), or the account is still there"
fi

assistant_keys
assistant_exchange
assistant_off
password_journey
mail_check
deletion

echo
if (( failures > 0 )); then
  echo "Smoke test FAILED: $failures check(s), $((SECONDS - started)) s."
  exit 1
fi
if (( skipped > 0 )); then
  echo "Smoke test PASSED in $((SECONDS - started)) s ($skipped check(s) skipped on the local stack)."
else
  echo "Smoke test PASSED in $((SECONDS - started)) s."
fi
