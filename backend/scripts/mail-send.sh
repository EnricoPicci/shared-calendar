#!/usr/bin/env bash
# Runs the mailer once by hand on the local stack (docs/EMAIL_ARCHITECTURE.md section 14.2):
#
#   npm run mail:send -w backend -- <calendar|mine> <email> <from> <to> [<calendarId>]
#
# calendar: one whole calendar from <from> to <to> (local dates, YYYY-MM-DD), to its Administrator
# or a super-user; mine: a User's own appointments in it. <calendarId> is the calendar's
# identifier, 26 characters, as the path of its routes carries it; left out, it is the first
# calendar of the local stack, 00000000000000000000000000 (the second is
# 00000000000000000000000001). The mail goes to the account's own address, as from the page, and
# lands in the fake mail (http://localhost:8025). The person's identifier is read in cognito-local
# and what they are on that calendar in the table, as the gate reads it; the mailer itself checks
# the rest (the calendar, the range) and says what it did.
# Unlike the route, nothing is counted: this is a tool of the laptop, not a request of a person.
#
# Needs npm run local:up, local:api (for the build) and local:lambda, and DYNAMODB_PORT as they
# had it. Local only: it talks to cognito-local, DynamoDB Local and sam local start-lambda on
# 127.0.0.1:3001, never to AWS.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# -lt 4 || $# -gt 5 ]]; then
  echo "Usage: npm run mail:send -w backend -- <calendar|mine> <email> <from YYYY-MM-DD> <to YYYY-MM-DD> [<calendarId>]" >&2
  echo "  <calendarId>: the calendar's identifier, 26 characters; left out, the first calendar of the local stack." >&2
  exit 1
fi
# The calendar the mail is of: the one given, else the first calendar of the local stack.
kind=$1 email=$2 from=$3 to=$4 CALENDAR_ID=${5:-00000000000000000000000000}
if [[ "$kind" != calendar && "$kind" != mine ]]; then
  echo "ERROR: the kind is calendar (an Administrator's) or mine (a User's), not '$kind'." >&2
  exit 1
fi
if [[ ! "$email" =~ ^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$ ]]; then
  echo "ERROR: that is not an e-mail address in small letters." >&2
  exit 1
fi
if [[ ! "$CALENDAR_ID" =~ ^[0-9A-HJKMNP-TV-Z]{26}$ ]]; then
  echo "ERROR: '$CALENDAR_ID' is not a calendar's identifier: 26 digits and capital letters." >&2
  exit 1
fi
if [[ ! -f env.local.json ]]; then
  echo "ERROR: env.local.json is missing. Run 'npm run local:up' first." >&2
  exit 1
fi

# Dummy credentials: the emulator accepts anything, and this keeps the AWS CLI away from the real
# AWS account configured on this machine.
export AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=eu-west-1 AWS_PAGER=""
unset AWS_PROFILE AWS_SESSION_TOKEN
idp() { aws cognito-idp --endpoint-url http://localhost:9229 "$@"; }
ddb() { aws dynamodb --endpoint-url "http://localhost:${DYNAMODB_PORT:-8000}" "$@"; }

pool=$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync("env.local.json", "utf8")).AuthorizerFunction.USER_POOL_ID)')
if ! sub=$(idp admin-get-user --user-pool-id "$pool" --username "$email" --query Username --output text 2>/dev/null); then
  echo "ERROR: no account for that address in cognito-local." >&2
  exit 1
fi
# What the person is on the calendar, as the gate resolves it
# (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): a super-user counts as the Administrator,
# then the accepted link says admin or user.
groups=$(idp admin-list-groups-for-user --user-pool-id "$pool" --username "$sub" --query 'Groups[].GroupName' --output text)
role=""
if [[ " $groups " == *" superuser "* ]]; then
  role=admin
else
  link=$(ddb get-item --table-name calendar --consistent-read \
    --key "{\"PK\":{\"S\":\"CAL#$CALENDAR_ID#LINK\"},\"SK\":{\"S\":\"$sub\"}}" \
    --query '[Item.state.S, Item.role.S]' --output text)
  [[ "$link" == accepted*admin ]] && role=admin
  [[ "$link" == accepted*user ]] && role=user
fi
if [[ -z "$role" ]]; then
  echo "ERROR: that person has no accepted link to the calendar $CALENDAR_ID." >&2
  exit 1
fi
if [[ "$kind" == calendar && "$role" != admin ]] || [[ "$kind" == mine && "$role" != user ]]; then
  echo "ERROR: that person is $role: the kind calendar is an Administrator's, mine a User's." >&2
  exit 1
fi

# The mailer's event (docs/EMAIL_ARCHITECTURE.md section 6.1), never an address, written by node so
# that every value is quoted as JSON.
event=$(node -e 'const [kind, calendarId, sub, role, from, to] = process.argv.slice(1);
  process.stdout.write(JSON.stringify({ kind, calendarId, sub, role, from, to, requestId: `by-hand-${Date.now()}` }));' \
  "$kind" "$CALENDAR_ID" "$sub" "$role" "$from" "$to")

# A synchronous invoke, so that the answer is the mailer's own result once the mail is in the fake.
if ! result=$(curl -sS --fail-with-body -X POST -H 'content-type: application/json' --data "$event" \
  http://127.0.0.1:3001/2015-03-31/functions/MailerFunction/invocations); then
  echo "ERROR: the mailer could not be run. Is 'npm run local:lambda' running? Its terminal says why." >&2
  echo "$result" >&2
  exit 1
fi
echo "The mailer answered: $result"
echo "The mails: http://localhost:8025"
