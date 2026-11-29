#!/usr/bin/env bash
# Makes one User of one calendar for the operator to show or try the User's side of the page
# with, straight in Cognito and in the calendar table
# (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.6): an account for the e-mail address given,
# with a temporary password the operator types and three placeholder details, and an accepted
# link with the role user to the calendar named. At the first sign-in the page asks for a
# password of the person's own. It is the one path that links a person to a calendar without
# their own Accept, and no route does the same.
#
#   npm run test-user -w backend -- local <email> <calendarId>   the emulators of npm run local:up
#   npm run test-user -w backend -- cloud <email> <calendarId>   the stack of samconfig.toml, your AWS login
#
# Locally use an address at example.com, a domain kept for examples, so no mail reaches a person;
# in the cloud an address of the operator's own, so that the calendar's mails to this User reach
# the operator. The address is an argument, which ps shows on this machine for a moment; it is
# never written to a file of the repository. The temporary password is typed twice without echo,
# checked against the pool policy, never printed, never written to disk and never a command-line
# argument: it travels through a pipe to scripts/cognito.mjs. This is the one account whose first
# password the operator chooses: every other person gets Cognito's, by e-mail (root CLAUDE.md,
# "Hard rules from the design").
#
# An address that has an account already is refused, never changed; so is a calendar that does
# not exist or is being deleted. When a step after the creation fails, the account is deleted
# again, so that nothing half made is left.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/target.sh

[[ $# -eq 3 ]] || die "usage: npm run test-user -w backend -- <local|cloud> <email> <calendarId>"
[[ "$1" == local || "$1" == cloud ]] || die "the target is local or cloud, not $1. Nothing was changed."
email=$(printf '%s' "$2" | tr '[:upper:]' '[:lower:]')
calendar=$3
is_address "$email" || die "that is not an e-mail address this script takes. Nothing was changed."
# A calendar's identifier is a ULID (CalendarId of shared/src/calendar/calendars.ts), written
# again: a script cannot import TypeScript.
[[ "$calendar" =~ ^[0-7][0-9A-HJKMNP-TV-Z]{25}$ ]] || die "that is not a calendar's identifier. Nothing was changed."
# The cloud is the stack sam deploy makes, named in samconfig.toml (stack_name).
if [[ "$1" == cloud ]]; then
  stack=$(sed -n 's/^stack_name = "\(.*\)"$/\1/p' samconfig.toml | head -n 1)
  [[ -n "$stack" ]] || die "no stack_name in samconfig.toml. Nothing was changed."
  load_target "$stack"
else
  load_target local
fi
[[ -n "$CALENDAR_TABLE" && "$CALENDAR_TABLE" != None ]] || die "the calendar table's name was not found for this target."

# Read-only: the calendar must exist and not be on its way out.
state=$(ddb get-item --table-name "$CALENDAR_TABLE" --consistent-read \
  --key "{\"PK\":{\"S\":\"CALENDARS\"},\"SK\":{\"S\":\"$calendar\"}}" --query Item.state.S --output text) ||
  die "cannot read the calendar table."
[[ "$state" == active ]] || die "no calendar $calendar, or it is being deleted. Nothing was changed."

# Read-only: whether the address has an account. Any other error than "not found" stops here.
if output=$(idp admin-get-user --user-pool-id "$POOL_ID" --username "$email" 2>&1 >/dev/null); then
  die "that address has an account already. Nothing was changed."
fi
[[ "$output" == *UserNotFoundException* ]] || die "cannot read the pool of people (wrong pool, or no AWS login?)."
unset output

echo "Making a User of calendar $calendar in the pool of people $POOL_ID ($1), with a temporary password."
IFS= read -rs -p "Temporary password: " password || die "no password entered."
echo >&2
IFS= read -rs -p "Repeat it: " again || die "no password entered."
echo >&2
[[ "$password" == "$again" ]] || die "the two entries differ. Nothing was changed."
unset again
problems=$(printf '%s\n' "$password" | password_problems)
[[ -z "$problems" ]] || die "the password does not meet the pool policy. It needs:${problems}. Nothing was changed."

# The account, without Cognito's own invitation (SUPPRESS): the password is the one typed above.
# The details travel as JSON: the CLI's short form would split the address at its comma. The
# address check above lets no quote into the JSON. The account's name is the identifier Cognito
# makes, which the link is written with.
attributes='[{"Name":"email","Value":"'"$email"'"},{"Name":"email_verified","Value":"true"},'
attributes+='{"Name":"given_name","Value":"Test"},{"Name":"family_name","Value":"User"},'
attributes+='{"Name":"address","Value":"Via di Prova 1, 00100 Roma"}]'
id=$(idp admin-create-user --user-pool-id "$POOL_ID" --username "$email" --message-action SUPPRESS \
  --user-attributes "$attributes" --query User.Username --output text) ||
  die "Cognito refused to create the account (message above). Nothing was changed."
unset email attributes

# From here on a failure deletes the account again.
undo() {
  idp admin-delete-user --user-pool-id "$POOL_ID" --username "$id" >/dev/null 2>&1 || true
  die "$1 The account was deleted again: nothing was kept."
}
printf '%s' "$password" | cognito set-temporary-password "$POOL_ID" "$id" ||
  undo "Cognito refused the temporary password (message above)."
unset password

# The link, as src/lib/calendarDb.ts stores it: twice, by calendar and by person, in one
# transaction, and only while the calendar is still active. It says it was accepted at this
# moment and names the operator, who is no person of the pool, as the one who invited.
now=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
link="\"calendarId\":{\"S\":\"$calendar\"},\"personId\":{\"S\":\"$id\"},\"role\":{\"S\":\"user\"},\"state\":{\"S\":\"accepted\"},"
link+="\"invitedAt\":{\"S\":\"$now\"},\"invitedBy\":{\"M\":{\"id\":{\"S\":\"operator\"},\"role\":{\"S\":\"superuser\"}}},"
link+="\"acceptedAt\":{\"S\":\"$now\"},\"declinedAt\":{\"NULL\":true}"
items="[{\"ConditionCheck\":{\"TableName\":\"$CALENDAR_TABLE\",\"Key\":{\"PK\":{\"S\":\"CALENDARS\"},\"SK\":{\"S\":\"$calendar\"}},"
items+="\"ConditionExpression\":\"#state = :active\",\"ExpressionAttributeNames\":{\"#state\":\"state\"},\"ExpressionAttributeValues\":{\":active\":{\"S\":\"active\"}}}},"
items+="{\"Put\":{\"TableName\":\"$CALENDAR_TABLE\",\"Item\":{\"PK\":{\"S\":\"CAL#$calendar#LINK\"},\"SK\":{\"S\":\"$id\"},$link}}},"
items+="{\"Put\":{\"TableName\":\"$CALENDAR_TABLE\",\"Item\":{\"PK\":{\"S\":\"PERSON#$id#LINK\"},\"SK\":{\"S\":\"$calendar\"},$link}}}]"
ddb transact-write-items --transact-items "$items" >/dev/null ||
  undo "The link to the calendar could not be written (message above)."

echo "User made (account $id), linked to calendar $calendar, its password temporary. Sign in with the"
echo "address in the page: it asks for a password of your own."
