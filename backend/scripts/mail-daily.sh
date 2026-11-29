#!/usr/bin/env bash
# Runs the daily mail once by hand on the local stack (docs/EMAIL_ARCHITECTURE.md section 14.2),
# as the hourly timer does in the cloud:
#
#   npm run mail:daily -w backend -- [<instant>]
#
# It starts the starter of the daily mail (DailyStarterFunction), which starts the mailer once for
# every calendar: it takes no calendar as an argument. Without an instant each run reads the clock;
# with one (a whole minute, YYYY-MM-DDTHH:mm:00.000Z, in UTC) they run as if it were that moment,
# which env.local.json allows the local starter and mailer alone (MAIL_ALLOW_NOW). Each calendar
# gets its mail only at the hour of its own settings in the calendar's time zone, at most once a
# day (docs/EMAIL_ARCHITECTURE.md section 6.2). The answer printed is the starter's: how many
# calendars there are and for how many the mailer was started. What the mailer did for each
# calendar is in the terminal of local:lambda, one line a calendar, by identifier, and the mails
# land in the fake mail (http://localhost:8025). To send a calendar's mail again the same day,
# delete that day's mark (PK CAL#<calendarId>#DAILY, SK the date) in the table mail at
# http://localhost:8001. When the mailer could not be started for a calendar the starter ends in
# an error, after the others were started.
#
# Needs npm run local:up, local:api (for the build) and local:lambda. Local only: it talks to sam
# local start-lambda on 127.0.0.1:3001, never to AWS.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# -gt 1 ]]; then
  echo "Usage: npm run mail:daily -w backend -- [<instant YYYY-MM-DDTHH:mm:00.000Z>]" >&2
  exit 1
fi
now=${1:-}
if [[ -n "$now" && ! "$now" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:00\.000Z$ ]]; then
  echo "ERROR: '$now' is not an instant of a whole minute, such as 2026-12-01T06:00:00.000Z." >&2
  exit 1
fi
if [[ ! -f env.local.json ]]; then
  echo "ERROR: env.local.json is missing. Run 'npm run local:up' first." >&2
  exit 1
fi

# The timer's event, {"kind":"daily"}, with the instant when one is given.
event='{"kind":"daily"}'
[[ -n "$now" ]] && event="{\"kind\":\"daily\",\"now\":\"$now\"}"

# A synchronous invoke of the starter, so that the answer is its own result, once it has started
# the mailer for every calendar.
if ! result=$(curl -sS --fail-with-body -X POST -H 'content-type: application/json' --data "$event" \
  http://127.0.0.1:3001/2015-03-31/functions/DailyStarterFunction/invocations); then
  echo "ERROR: the daily mail could not be started. Is 'npm run local:lambda' running? Its terminal says why." >&2
  echo "$result" >&2
  exit 1
fi
echo "The starter of the daily mail started the mailer for every calendar, and answered: $result"
echo "What the mailer did for each calendar: the terminal of 'npm run local:lambda', one line a calendar."
echo "The mails: http://localhost:8025"
