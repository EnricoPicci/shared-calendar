#!/usr/bin/env bash
# Counts, and on request deletes, the items of the one calendar of before several calendars that
# the new code never reads (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.7): in the table
# calendar its lock, settings, types, patterns, overrides, windows, appointments, events,
# pointers and deleted-user markers, and in the table mail the old settings of the daily mail.
# They hold personal data. The operator runs it once, at the release, after the new code was
# checked in the cloud (docs/RUNBOOK.md section 2.5, step R10a).
#
#   npm run old-items -w backend -- <stack-name>            count only, your AWS login
#   npm run old-items -w backend -- <stack-name> --delete   count, ask, delete, count again
#   npm run old-items -w backend -- local                   the same on DynamoDB Local
#
# Without --delete nothing is changed: it prints how many old items each kind has, and the total.
# With --delete it asks for that total to be typed back, deletes those items and counts again;
# it ends in error unless the count after is zero. The items are named by their old keys only,
# a list in scripts/old-items.mjs, which refuses to run if an entry of that list could match a
# key of the new layout. No key and no item's content is ever printed. A second run finds
# nothing. Its AWS rights are the operator's own: no function and no role is involved.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/target.sh

[[ $# -ge 1 && $# -le 2 ]] || die "usage: npm run old-items -w backend -- <stack-name|local> [--delete]"
mode=count
if [[ $# -eq 2 ]]; then
  [[ "$2" == --delete ]] || die "usage: npm run old-items -w backend -- <stack-name|local> [--delete]"
  mode=delete
fi
load_target "$1"
[[ -n "$CALENDAR_TABLE" && "$CALENDAR_TABLE" != None && "$CALENDAR_TABLE" != undefined ]] ||
  die "the calendar table was not found for target $1."

# The table mail: locally from env.local.json, on a stack the physical name of its resource
# MailTable (read-only).
if [[ "$1" == local ]]; then
  mail_table=$(node -p 'require("./env.local.json").Parameters.MAIL_TABLE')
else
  mail_table=$(aws cloudformation describe-stack-resource --stack-name "$1" --logical-resource-id MailTable \
    --query StackResourceDetail.PhysicalResourceId --output text) || die "cannot read the table mail of stack $1."
fi

old() { DYNAMODB_URL="$DYNAMODB_URL" node scripts/old-items.mjs "$@"; }

echo "Old items in $CALENDAR_TABLE and $mail_table ($1):"
counted=$(old count "$CALENDAR_TABLE" "$mail_table") || die "the count failed (message above). Nothing was deleted."
echo "$counted"
total=$(printf '%s\n' "$counted" | sed -n 's/^total \([0-9]*\)$/\1/p')
[[ "$mode" == delete ]] || exit 0

[[ "$total" != 0 ]] || { echo "Nothing to delete."; exit 0; }
IFS= read -r -p "To delete these $total items for good, type $total: " typed || die "nothing typed. Nothing was deleted."
[[ "$typed" == "$total" ]] || die "that is not $total. Nothing was deleted."
old delete "$CALENDAR_TABLE" "$mail_table" "$total" || die "the deletion did not end at zero (message above)."
