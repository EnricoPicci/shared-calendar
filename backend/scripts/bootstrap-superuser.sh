#!/usr/bin/env bash
# Makes one super-user (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.3), the only way to make
# one: the template makes no account, and no route can put anyone in the group superuser. It
# creates the account for the e-mail address typed, without Cognito's invitation, puts it in the
# group superuser and sets its permanent password. Run once per super-user. An address that has
# an account already is refused and nothing of that account is changed. A super-user is removed
# by the operator in the Cognito console.
#
#   npm run bootstrap-superuser -w backend -- <stack-name>   the deployed stack, your AWS login
#   npm run bootstrap-superuser -w backend -- local          cognito-local of npm run local:up
#
# The address is typed, kept in a variable and never written to a file; it is an argument of the
# AWS CLI, which ps shows on this machine for a moment. The password is typed twice without echo
# and checked against the pool policy before Cognito is called. It is never printed, never
# written to disk and never a command-line argument: it travels through a pipe to
# scripts/cognito.mjs. When a step after the creation fails, the account is deleted again, so
# that nothing half made is left.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/target.sh

[[ $# -eq 1 ]] || die "usage: npm run bootstrap-superuser -w backend -- <stack-name|local>"
load_target "$1"

echo "Making a super-user in the pool of people $POOL_ID ($1)."
IFS= read -r -p "E-mail address, the one to sign in with: " email || die "no address entered."
email=$(printf '%s' "$email" | tr '[:upper:]' '[:lower:]')
is_address "$email" || die "that is not an e-mail address this script takes. Nothing was changed."

# Read-only: whether the address has an account. Any other error than "not found" stops here.
if output=$(idp admin-get-user --user-pool-id "$POOL_ID" --username "$email" 2>&1 >/dev/null); then
  die "that address has an account already. Nothing was changed."
fi
[[ "$output" == *UserNotFoundException* ]] || die "cannot read the pool of people (wrong pool, or no AWS login?)."
unset output

IFS= read -rs -p "Password: " password || die "no password entered."
echo >&2
IFS= read -rs -p "Repeat it: " again || die "no password entered."
echo >&2
[[ "$password" == "$again" ]] || die "the two entries differ. Nothing was changed."
unset again

# The pool policy (template.yaml), checked here for a clear message. Cognito has the last word.
problems=$(printf '%s\n' "$password" | password_problems)
[[ -z "$problems" ]] || die "the password does not meet the pool policy. It needs:${problems}. Nothing was changed."

# The account, without Cognito's own invitation (SUPPRESS). Its name is the identifier Cognito
# makes, which the group's call is given.
id=$(idp admin-create-user --user-pool-id "$POOL_ID" --username "$email" --message-action SUPPRESS \
  --user-attributes "Name=email,Value=$email" Name=email_verified,Value=true --query User.Username --output text) ||
  die "Cognito refused to create the account (message above). Nothing was changed."
unset email

# From here on a failure deletes the account again.
undo() {
  idp admin-delete-user --user-pool-id "$POOL_ID" --username "$id" >/dev/null 2>&1 || true
  die "$1 The account was deleted again: nothing was kept."
}
idp admin-add-user-to-group --user-pool-id "$POOL_ID" --username "$id" --group-name superuser >/dev/null ||
  undo "Cognito refused to put the account in the group superuser (message above)."
printf '%s' "$password" | cognito set-password "$POOL_ID" "$id" ||
  undo "Cognito refused the password (message above)."
unset password

echo "Super-user made (account $id). Sign in with the address and the password to check."
