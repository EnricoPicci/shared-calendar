#!/usr/bin/env bash
# Runs the retention once by hand on the local stack (docs/GDPR_ANALYSIS.md section 6, G2), as
# its daily timer does in the cloud:
#
#   npm run retention:run -w backend
#
# It starts RetentionFunction, which goes through every active calendar and deletes the
# appointments whose day is 24 months old, with their pointers and booked times, and the calendar
# events written 60 days ago. It takes no argument: the run reads the clock. The answer printed is
# the function's: how many calendars there are, how many were gone through and how much was
# deleted. What it did for each calendar is in the terminal of local:lambda, one line a calendar,
# by identifier.
#
# Needs npm run local:up, local:api (for the build) and local:lambda. Local only: it talks to sam
# local start-lambda on 127.0.0.1:3001, never to AWS.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ $# -gt 0 ]]; then
  echo "Usage: npm run retention:run -w backend" >&2
  exit 1
fi

# A synchronous invoke with the timer's event, so that the answer is the function's own result.
if ! result=$(curl -sS --fail-with-body -X POST -H 'content-type: application/json' --data '{"kind":"retention"}' \
  http://127.0.0.1:3001/2015-03-31/functions/RetentionFunction/invocations); then
  echo "ERROR: the retention could not be started. Is 'npm run local:lambda' running? Its terminal says why." >&2
  echo "$result" >&2
  exit 1
fi
echo "The retention ran, and answered: $result"
echo "What it did for each calendar: the terminal of 'npm run local:lambda', one line a calendar."
