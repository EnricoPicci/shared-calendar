#!/usr/bin/env bash
# Prepares the local emulators started by docker-compose.yml. Safe to run any number of times:
# every step first checks whether its object already exists.
#
#   1. tables hello-messages, calendar, assistant and mail on DynamoDB Local (same key schemas as
#      template.yaml; assistant and mail with their time to live)
#   2. the pool of people local_people, where a person signs in with their e-mail address, and
#      its app client local_client, on cognito-local
#   3. the group superuser
#   4. six people (invented, at example.com) with permanent passwords and their details: a
#      super-user, the Administrators of two calendars, and three Users, one of them of both
#   5. the two calendars and the people's links to them, accepted, in the calendar table
#   6. env.local.json with the generated pool and client ids, for sam local, with which Claude
#      the assistant talks to: the fake of the Docker stack, or the real one when ANTHROPIC_API_KEY
#      is set in the shell that runs this script, and with e-mail switched on against the fake mail
#
# Runs on the host, so it reaches the emulators on localhost. The Lambda containers reach them
# by service name (dynamodb, cognito) instead, which is what env.local.json contains.
set -euo pipefail
cd "$(dirname "$0")/.."

DYNAMODB_URL="http://localhost:${DYNAMODB_PORT:-8000}"
COGNITO_URL="http://localhost:9229"
FAKE_CLAUDE_URL="http://localhost:9230"
FAKE_MAIL_URL="http://localhost:8025"
# What env.local.json holds when the fake Claude is wired: its address as the Lambda containers
# reach it, and a key that is plainly not one (the fake checks none). The journeys' set-up
# (tests/integration/setup.ts) looks for exactly these two values.
FAKE_CLAUDE_BASE_URL="http://fake-claude:9230"
FAKE_CLAUDE_KEY="not-a-key-the-fake-claude-checks-none"
# The messages a person may send to the assistant in a day on the local stack.
LOCAL_DAILY_MESSAGE_LIMIT=10
TABLE_NAME="hello-messages"
CALENDAR_TABLE="calendar"
ASSISTANT_TABLE="assistant"
MAIL_TABLE="mail"
POOL_NAME="local_people"
CLIENT_NAME="local_client"
# The local accounts: each signs in with its address and this password (docs/COMMANDS.md).
SUPERUSER_PASSWORD="Super-Local-Pass-1!"
ADMIN_PASSWORD="Admin-Local-Pass-1!"
BRUNO_PASSWORD="Bruno-Local-Pass-1!"
ALICE_PASSWORD="Alice-Local-Pass-1!"
CARLA_PASSWORD="Carla-Local-Pass-1!"
DARIO_PASSWORD="Dario-Local-Pass-1!"
# The two calendars. The first has the lowest identifier a calendar can have, which the tests name
# by default; the second is there to show that nothing of it is ever answered with the first.
FIRST_CALENDAR_ID="00000000000000000000000000"
FIRST_CALENDAR_NAME="Studio Ada"
SECOND_CALENDAR_ID="00000000000000000000000001"
SECOND_CALENDAR_NAME="Studio Bruno"
# The moment the seeded calendars and links say they were made at.
SEEDED_AT="2026-01-01T00:00:00.000Z"

# Dummy credentials: the emulators accept anything, and this keeps the AWS CLI away from the
# real AWS account configured on this machine.
export AWS_ACCESS_KEY_ID=local AWS_SECRET_ACCESS_KEY=local AWS_REGION=eu-west-1 AWS_PAGER=""
unset AWS_PROFILE AWS_SESSION_TOKEN

ddb() { aws dynamodb --endpoint-url "$DYNAMODB_URL" "$@"; }
idp() { aws cognito-idp --endpoint-url "$COGNITO_URL" "$@"; }

wait_for() {
  local name=$1; shift
  for _ in $(seq 1 30); do
    if "$@" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  echo "ERROR: $name did not answer within 30 s. Is the Docker stack running (docker compose ps)?" >&2
  exit 1
}

# Makes sure localhost:<port> really is this project's container, attached to shared-calendar-local.
# When another project already holds the port, Docker can leave our container running with
# no port and no network: the seed would then fill the other project's emulator, and the
# Lambda containers could not reach ours by name.
check_service() {
  local service=$1 container_port=$2 host_port=$3 id published networks
  id=$(docker compose ps -q "$service" 2>/dev/null || true)
  if [[ -z "$id" ]]; then
    echo "ERROR: the $service container of this project is not running (docker compose ps)." >&2
    exit 1
  fi
  published=$(docker compose port "$service" "$container_port" 2>/dev/null || true)
  networks=$(docker inspect "$id" --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}} {{end}}')
  if [[ "$published" != "127.0.0.1:$host_port" || " $networks" != *" shared-calendar-local "* ]]; then
    echo "ERROR: localhost:$host_port is not this project's $service container" >&2
    networks=${networks% }
    echo "       (published: '${published:-none}', networks: '${networks:-none}')." >&2
    echo "       Another container probably holds port $host_port (docker ps). Run npm run local:down," >&2
    if [[ "$service" == dynamodb ]]; then
      echo "       then DYNAMODB_PORT=8002 npm run local:up (or another free port)." >&2
    else
      echo "       free port $host_port, then npm run local:up." >&2
    fi
    exit 1
  fi
}
check_service dynamodb 8000 "${DYNAMODB_PORT:-8000}"
check_service cognito 9229 9229
check_service fake-claude 9230 9230
check_service fake-mail 8025 8025

wait_for "DynamoDB Local ($DYNAMODB_URL)" ddb list-tables
wait_for "cognito-local ($COGNITO_URL)" idp list-user-pools --max-results 1
# Any message gets an answer from the fake Claude; an empty one gets its "not scripted" answer.
wait_for "the fake Claude ($FAKE_CLAUDE_URL)" curl -sf -o /dev/null -X POST "$FAKE_CLAUDE_URL/v1/messages" \
  -H 'content-type: application/json' -d '{}'
wait_for "the fake mail ($FAKE_MAIL_URL)" curl -sf -o /dev/null "$FAKE_MAIL_URL/mails"

# 1. Tables. The calendar table holds the two calendars and their links, written below, and
# nothing of a calendar's own: until its Administrator saves settings, the defaults apply
# (docs/SHARED_CALENDAR_SPEC.md R-SET-01). The calendar journeys empty it at their start and write
# the calendars and links again (tests/integration/setup.ts).
if ddb describe-table --table-name "$TABLE_NAME" >/dev/null 2>&1; then
  echo "table $TABLE_NAME: exists"
else
  ddb create-table \
    --table-name "$TABLE_NAME" \
    --attribute-definitions AttributeName=messageId,AttributeType=S \
    --key-schema AttributeName=messageId,KeyType=HASH \
    --provisioned-throughput ReadCapacityUnits=1,WriteCapacityUnits=1 >/dev/null
  echo "table $TABLE_NAME: created"
fi

if ddb describe-table --table-name "$CALENDAR_TABLE" >/dev/null 2>&1; then
  echo "table $CALENDAR_TABLE: exists"
else
  ddb create-table \
    --table-name "$CALENDAR_TABLE" \
    --attribute-definitions AttributeName=PK,AttributeType=S AttributeName=SK,AttributeType=S \
    --key-schema AttributeName=PK,KeyType=HASH AttributeName=SK,KeyType=RANGE \
    --provisioned-throughput ReadCapacityUnits=10,WriteCapacityUnits=10 >/dev/null
  echo "table $CALENDAR_TABLE: created"
fi

# The assistant's table. Its items carry the moment they expire in expiresAt, and the table is told
# so (time to live), as in template.yaml. DynamoDB Local may never delete an expired item: nothing
# depends on it, the code checks the age of a conversation itself.
if ddb describe-table --table-name "$ASSISTANT_TABLE" >/dev/null 2>&1; then
  echo "table $ASSISTANT_TABLE: exists"
else
  ddb create-table \
    --table-name "$ASSISTANT_TABLE" \
    --attribute-definitions AttributeName=PK,AttributeType=S AttributeName=SK,AttributeType=S \
    --key-schema AttributeName=PK,KeyType=HASH AttributeName=SK,KeyType=RANGE \
    --provisioned-throughput ReadCapacityUnits=8,WriteCapacityUnits=6 >/dev/null
  echo "table $ASSISTANT_TABLE: created"
fi
TTL_STATUS=$(ddb describe-time-to-live --table-name "$ASSISTANT_TABLE" \
  --query TimeToLiveDescription.TimeToLiveStatus --output text)
if [[ "$TTL_STATUS" == "ENABLED" ]]; then
  echo "table $ASSISTANT_TABLE: time to live on"
else
  ddb update-time-to-live --table-name "$ASSISTANT_TABLE" \
    --time-to-live-specification Enabled=true,AttributeName=expiresAt >/dev/null
  echo "table $ASSISTANT_TABLE: time to live switched on"
fi

# The table of e-mail (docs/EMAIL_ARCHITECTURE.md section 10.1): the daily mail's settings, its mark
# of each day and the counts of the mails on demand; the marks and the counts delete themselves
# (time to live, as in template.yaml). As for the assistant's table, DynamoDB Local may never delete
# an expired item, and nothing depends on it: a mark and a count are read by their date.
if ddb describe-table --table-name "$MAIL_TABLE" >/dev/null 2>&1; then
  echo "table $MAIL_TABLE: exists"
else
  ddb create-table \
    --table-name "$MAIL_TABLE" \
    --attribute-definitions AttributeName=PK,AttributeType=S AttributeName=SK,AttributeType=S \
    --key-schema AttributeName=PK,KeyType=HASH AttributeName=SK,KeyType=RANGE \
    --provisioned-throughput ReadCapacityUnits=2,WriteCapacityUnits=2 >/dev/null
  echo "table $MAIL_TABLE: created"
fi
TTL_STATUS=$(ddb describe-time-to-live --table-name "$MAIL_TABLE" \
  --query TimeToLiveDescription.TimeToLiveStatus --output text)
if [[ "$TTL_STATUS" == "ENABLED" ]]; then
  echo "table $MAIL_TABLE: time to live on"
else
  ddb update-time-to-live --table-name "$MAIL_TABLE" \
    --time-to-live-specification Enabled=true,AttributeName=expiresAt >/dev/null
  echo "table $MAIL_TABLE: time to live switched on"
fi

# 2. The pool of people and its app client. A person signs in with their e-mail address, and the
# account's own name is an identifier cognito-local makes, equal to the "sub" of its tokens
# (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.1). The emulator compares an address letter by
# letter, where the cloud's pool does not mind the case: every address here is in small letters.
POOL_ID=$(idp list-user-pools --max-results 60 --query "UserPools[?Name=='$POOL_NAME'].Id | [0]" --output text)
if [[ "$POOL_ID" == "None" || -z "$POOL_ID" ]]; then
  POOL_ID=$(idp create-user-pool --pool-name "$POOL_NAME" --username-attributes email \
    --policies 'PasswordPolicy={MinimumLength=12,RequireUppercase=true,RequireLowercase=true,RequireNumbers=true,RequireSymbols=true}' \
    --query UserPool.Id --output text)
  echo "pool of people $POOL_NAME: created ($POOL_ID)"
else
  echo "pool of people $POOL_NAME: exists ($POOL_ID)"
fi

CLIENT_ID=$(idp list-user-pool-clients --user-pool-id "$POOL_ID" --max-results 60 \
  --query "UserPoolClients[?ClientName=='$CLIENT_NAME'].ClientId | [0]" --output text)
if [[ "$CLIENT_ID" == "None" || -z "$CLIENT_ID" ]]; then
  CLIENT_ID=$(idp create-user-pool-client --user-pool-id "$POOL_ID" --client-name "$CLIENT_NAME" \
    --explicit-auth-flows ALLOW_USER_PASSWORD_AUTH ALLOW_REFRESH_TOKEN_AUTH \
    --query UserPoolClient.ClientId --output text)
  echo "app client $CLIENT_NAME: created ($CLIENT_ID)"
else
  echo "app client $CLIENT_NAME: exists ($CLIENT_ID)"
fi

# 3. The one group: its members are the super-users.
if idp get-group --user-pool-id "$POOL_ID" --group-name superuser >/dev/null 2>&1; then
  echo "group superuser: exists"
else
  idp create-group --user-pool-id "$POOL_ID" --group-name superuser >/dev/null
  echo "group superuser: created"
fi

# 4. People. Each is made by their address, and answered by the identifier cognito-local gave
# them, which the links below are written with. The password is (re)set as permanent on every
# run, so it is always the known one, and so are the details: first name, last name and postal
# address, given as JSON, the only form of the AWS CLI that holds the address's line break. They
# are invented: example.com receives no mail, and nobody lives there. A language chosen in an
# earlier look at the page is taken away, since the pool outlives local:down: a seeded person
# holds none, as the journeys and docs/FRONTEND_WALK.md expect.
ensure_person() {
  local email=$1 password=$2 details=$3 id
  if ! idp admin-get-user --user-pool-id "$POOL_ID" --username "$email" >/dev/null 2>&1; then
    idp admin-create-user --user-pool-id "$POOL_ID" --username "$email" --message-action SUPPRESS \
      --user-attributes "Name=email,Value=$email" Name=email_verified,Value=true >/dev/null
  fi
  id=$(idp admin-get-user --user-pool-id "$POOL_ID" --username "$email" --query Username --output text)
  idp admin-update-user-attributes --user-pool-id "$POOL_ID" --username "$id" --user-attributes "$details"
  idp admin-delete-user-attributes --user-pool-id "$POOL_ID" --username "$id" --user-attribute-names locale
  idp admin-set-user-password --user-pool-id "$POOL_ID" --username "$id" --password "$password" --permanent
  printf '%s' "$id"
}
details_of() {
  printf '[{"Name":"given_name","Value":"%s"},{"Name":"family_name","Value":"%s"},{"Name":"address","Value":"%s"}]' "$@"
}
SUPERUSER_ID=$(ensure_person superuser@example.com "$SUPERUSER_PASSWORD" "$(details_of Grace Hopper 'Via del Compilatore 9\n10100 Torino')")
ADMIN_ID=$(ensure_person admin@example.com "$ADMIN_PASSWORD" "$(details_of Ada Lovelace 'Via dei Calcoli 1\n00100 Roma')")
BRUNO_ID=$(ensure_person bruno@example.com "$BRUNO_PASSWORD" "$(details_of Bruno Munari 'Via delle Macchine 3\n20100 Milano')")
ALICE_ID=$(ensure_person alice@example.com "$ALICE_PASSWORD" "$(details_of Alice Liddell 'Piazza delle Meraviglie 7\n20100 Milano')")
CARLA_ID=$(ensure_person carla@example.com "$CARLA_PASSWORD" "$(details_of Carla Fracci 'Via della Scala 2\n20100 Milano')")
DARIO_ID=$(ensure_person dario@example.com "$DARIO_PASSWORD" "$(details_of Dario Fo 'Via del Mistero 5\n21100 Varese')")
idp admin-add-user-to-group --user-pool-id "$POOL_ID" --username "$SUPERUSER_ID" --group-name superuser
echo "people: a super-user, two Administrators (admin, bruno), three Users (alice, carla, dario)"

# 5. The two calendars and the links, written as src/lib/calendarDb.ts stores them
# (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2): a calendar, the item that holds its name,
# and each link twice, by calendar and by person. Every link is accepted, as if each person had
# answered their invitation. Written whole on every run, so a run repairs them.
put_item() { ddb put-item --table-name "$CALENDAR_TABLE" --item "$1"; }
actor() { printf '{"M":{"id":{"S":"%s"},"role":{"S":"superuser"}}}' "$SUPERUSER_ID"; }
put_calendar() {
  local id=$1 name=$2 administrator=$3 key
  key=$(printf '%s' "$name" | tr '[:upper:]' '[:lower:]')
  put_item "{\"PK\":{\"S\":\"CALNAME#$key\"},\"SK\":{\"S\":\"CALNAME\"},\"calendarId\":{\"S\":\"$id\"}}"
  put_item "{\"PK\":{\"S\":\"CALENDARS\"},\"SK\":{\"S\":\"$id\"},\"name\":{\"S\":\"$name\"},\"nameKey\":{\"S\":\"$key\"},\"state\":{\"S\":\"active\"},\"administratorId\":{\"S\":\"$administrator\"},\"createdAt\":{\"S\":\"$SEEDED_AT\"},\"createdBy\":$(actor)}"
  put_link "$id" "$administrator" admin
}
put_link() {
  local calendar=$1 person=$2 role=$3 link
  link="\"calendarId\":{\"S\":\"$calendar\"},\"personId\":{\"S\":\"$person\"},\"role\":{\"S\":\"$role\"},\"state\":{\"S\":\"accepted\"},\"invitedAt\":{\"S\":\"$SEEDED_AT\"},\"invitedBy\":$(actor),\"acceptedAt\":{\"S\":\"$SEEDED_AT\"},\"declinedAt\":{\"NULL\":true}"
  put_item "{\"PK\":{\"S\":\"CAL#$calendar#LINK\"},\"SK\":{\"S\":\"$person\"},$link}"
  put_item "{\"PK\":{\"S\":\"PERSON#$person#LINK\"},\"SK\":{\"S\":\"$calendar\"},$link}"
}
put_calendar "$FIRST_CALENDAR_ID" "$FIRST_CALENDAR_NAME" "$ADMIN_ID"
put_calendar "$SECOND_CALENDAR_ID" "$SECOND_CALENDAR_NAME" "$BRUNO_ID"
put_link "$FIRST_CALENDAR_ID" "$ALICE_ID" user
put_link "$FIRST_CALENDAR_ID" "$CARLA_ID" user
put_link "$SECOND_CALENDAR_ID" "$ALICE_ID" user
put_link "$SECOND_CALENDAR_ID" "$DARIO_ID" user
echo "calendars: $FIRST_CALENDAR_NAME (admin; alice, carla) and $SECOND_CALENDAR_NAME (bruno; alice, dario)"

# 6. Environment for sam local. Lambda containers use service names; the token issuer is the
# address the tokens were requested from (the host), hence localhost in COGNITO_ISSUER.
# "Parameters" applies to every function that declares the variable in template.yaml, so a
# function that only reads the tables needs no section of its own. CALENDAR_TIME_ZONE is
# deliberately absent: a value here would win over the template, and the CalendarTimeZone
# parameter (default Europe/Rome, or --parameter-overrides) must stay its one source. The
# functions that also read an account in Cognito get the pool, the emulator's address and the
# dummy credentials in a section of their own: HelloFunction, GetMeFunction, UpdateMeFunction,
# AcceptInvitationFunction and DeclineInvitationFunction (the caller's own account),
# InviteUserFunction and ResendInvitationFunction (the invited person's account),
# ListCalendarsFunction, CreateCalendarFunction and InviteAdministratorFunction (the account of a
# calendar's Administrator),
# RemoveUserFunction, LeaveCalendarFunction and EraserFunction (the end of an account left with
# no link), which, with InviteUserFunction and CreateCalendarFunction (the end of an account made
# for an invitation that was then not written), also get SKIP_GLOBAL_SIGN_OUT: cognito-local has no AdminUserGlobalSignOut and answers
# "Unsupported", so no account could be ended locally; in the cloud the variable stays empty
# and the sign-out runs (deletePerson in src/lib/cognito.ts),
# ListCalendarUsersFunction and the six appointment functions (the names of a
# calendar's Users), the three assistant functions that run tools, which run the code of those
# routes, and the mailer and the mail route (the recipient's address).
# ASSISTANT_TABLE, like CALENDAR_TABLE, reaches every function that declares it in template.yaml:
# an assistant function gets the table's local name by declaring the variable.
#
# Which Claude (docs/ARCHITECTURE.md section 8). By default the fake of the Docker stack:
# ANTHROPIC_BASE_URL with its address and a placeholder key. With ANTHROPIC_API_KEY set in this
# shell, the real Claude: that key and no ANTHROPIC_BASE_URL, so the SDK uses Anthropic's own
# address. The real key then sits in env.local.json, which is git-ignored and readable by its owner
# only; the next run without the variable writes the placeholder over it. Like ASSISTANT_TABLE,
# the two variables reach the functions that declare them in template.yaml.
#
# Two values only the local stack sets (docs/ARCHITECTURE.md section 8). The daily limit of
# messages is low, so that a journey can reach it: $LOCAL_DAILY_MESSAGE_LIMIT, or the value of
# ASSISTANT_DAILY_MESSAGE_LIMIT in this shell (for a long session by hand). And a spending limit,
# once Anthropic answered it, is not remembered: the journeys make the fake Claude answer one, and
# the next request must be asked about again at once.
#
# E-mail (docs/EMAIL_ARCHITECTURE.md section 14.2), for the functions that declare these variables:
# the stage is on, so the mail routes work; the table of the counts; the mailer's SES client talks
# to the fake mail of the Docker stack; and a mail route starts the mailer through
# `npm run local:lambda`, which serves the functions' invoke on the host's port 3001, reached from
# a Lambda container at host.docker.internal (docs/EMAIL_PLAN.md finding F3), under the function's
# name in template.yaml. The mailer starts the eraser of a calendar being deleted the same way,
# under the name in ERASER_FUNCTION. The mailer and the mail route read Cognito too, each with a section of its
# own below. The mailer's section also sets MAIL_ALLOW_NOW: the daily mail takes its "now" from the
# event, so that the journeys and npm run mail:daily can run it at any hour; the template declares it
# empty, and in the cloud the run reads the clock. DailyStarterFunction, which starts the mailer
# once for each calendar, gets MAIL_ALLOW_NOW too, to pass a "now" on, and the dummy credentials;
# the tables, MAILER_FUNCTION and LAMBDA_ENDPOINT reach it from "Parameters". The routes of the mail settings read the table
# only, and get all they need from "Parameters". Nothing seeds the daily mail's settings: until the
# Administrator saves them, the defaults apply.
#
# The key is written by printf, a builtin of bash, and never through a here-document or a
# command's argument: bash 3.2 keeps a here-document in a temporary file, and an argument shows in
# ps. It is checked first, since a quote or a backslash in it would break the JSON.
DAILY_MESSAGE_LIMIT="${ASSISTANT_DAILY_MESSAGE_LIMIT:-$LOCAL_DAILY_MESSAGE_LIMIT}"
if [[ ! "$DAILY_MESSAGE_LIMIT" =~ ^[1-9][0-9]*$ ]]; then
  echo "ERROR: ASSISTANT_DAILY_MESSAGE_LIMIT must be a whole number, 1 or more." >&2
  exit 1
fi
# The model and the effort, for a run of the evaluation with the real model (npm run
# assistant:eval): ASSISTANT_MODEL and ASSISTANT_EFFORT in this shell are written into the file,
# where they win over the template's default model and fill the effort, which the template
# declares empty. Without them neither is written: the model is the template's default and the
# effort the functions' own. The values are those the template and Anthropic allow.
LOCAL_MODEL="${ASSISTANT_MODEL:-}"
if [[ -n "$LOCAL_MODEL" && ! "$LOCAL_MODEL" =~ ^claude-(sonnet|opus|haiku)-5-5$ ]]; then
  echo "ERROR: ASSISTANT_MODEL must be claude-sonnet-5-5, claude-opus-5-5 or claude-haiku-5-5." >&2
  echo "       Nothing was written." >&2
  exit 1
fi
LOCAL_EFFORT="${ASSISTANT_EFFORT:-}"
if [[ -n "$LOCAL_EFFORT" && ! "$LOCAL_EFFORT" =~ ^(low|medium|high|xhigh|max)$ ]]; then
  echo "ERROR: ASSISTANT_EFFORT must be low, medium, high, xhigh or max." >&2
  echo "       Nothing was written." >&2
  exit 1
fi
REAL_CLAUDE_KEY="${ANTHROPIC_API_KEY:-}"
if [[ -n "$REAL_CLAUDE_KEY" && ! "$REAL_CLAUDE_KEY" =~ ^[A-Za-z0-9_-]+$ ]]; then
  echo "ERROR: ANTHROPIC_API_KEY holds a character that is not a letter, a digit, '-' or '_'." >&2
  echo "       Nothing was written. Unset it to wire the fake Claude." >&2
  exit 1
fi
umask 077
rm -f env.local.json
{
  cat <<EOF
{
  "Parameters": {
    "CALENDAR_TABLE": "$CALENDAR_TABLE",
    "ASSISTANT_TABLE": "$ASSISTANT_TABLE",
    "ASSISTANT_DAILY_MESSAGE_LIMIT": "$DAILY_MESSAGE_LIMIT",
    "ASSISTANT_BUDGET_MEMORY_SECONDS": "0",
    "MAIL_STAGE": "on",
    "MAIL_TABLE": "$MAIL_TABLE",
    "SES_ENDPOINT": "http://fake-mail:8025",
    "LAMBDA_ENDPOINT": "http://host.docker.internal:3001",
    "MAILER_FUNCTION": "MailerFunction",
    "ERASER_FUNCTION": "EraserFunction",
EOF
  if [[ -n "$REAL_CLAUDE_KEY" ]]; then
    printf '    "ANTHROPIC_API_KEY": "%s",\n' "$REAL_CLAUDE_KEY"
  else
    printf '    "ANTHROPIC_BASE_URL": "%s",\n' "$FAKE_CLAUDE_BASE_URL"
    printf '    "ANTHROPIC_API_KEY": "%s",\n' "$FAKE_CLAUDE_KEY"
  fi
  if [[ -n "$LOCAL_MODEL" ]]; then printf '    "ASSISTANT_MODEL": "%s",\n' "$LOCAL_MODEL"; fi
  if [[ -n "$LOCAL_EFFORT" ]]; then printf '    "ASSISTANT_EFFORT": "%s",\n' "$LOCAL_EFFORT"; fi
  cat <<EOF
    "DYNAMODB_ENDPOINT": "http://dynamodb:8000"
  },
  "AuthorizerFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "CLIENT_ID": "$CLIENT_ID",
    "JWKS_URI": "http://cognito:9229/$POOL_ID/.well-known/jwks.json",
    "COGNITO_ISSUER": "http://localhost:9229/$POOL_ID",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "HelloFunction": {
    "MESSAGES_TABLE": "$TABLE_NAME",
    "DYNAMODB_ENDPOINT": "http://dynamodb:8000",
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "BookAppointmentFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "GetCalendarFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "ListAppointmentsFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "UpdateAppointmentNoteFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "CancelAppointmentFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "ChangeAppointmentFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "ListCalendarUsersFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "InviteUserFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "SKIP_GLOBAL_SIGN_OUT": "true",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "ResendInvitationFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "ListCalendarsFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "CreateCalendarFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "SKIP_GLOBAL_SIGN_OUT": "true",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "InviteAdministratorFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "UpdateMeFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "AcceptInvitationFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "DeclineInvitationFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "RemoveUserFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "SKIP_GLOBAL_SIGN_OUT": "true",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "LeaveCalendarFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "SKIP_GLOBAL_SIGN_OUT": "true",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "EraserFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "SKIP_GLOBAL_SIGN_OUT": "true",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "GetMeFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "SendAssistantMessageFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "ContinueAssistantFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "ConfirmProposalFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "MailerFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "MAIL_ALLOW_NOW": "true",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "DailyStarterFunction": {
    "MAIL_ALLOW_NOW": "true",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  },
  "SendCalendarMailFunction": {
    "USER_POOL_ID": "$POOL_ID",
    "COGNITO_ENDPOINT": "http://cognito:9229",
    "AWS_ACCESS_KEY_ID": "local",
    "AWS_SECRET_ACCESS_KEY": "local"
  }
}
EOF
} > env.local.json
echo "env.local.json: written (pool $POOL_ID, client $CLIENT_ID)"
if [[ -n "$REAL_CLAUDE_KEY" ]]; then
  echo "Claude: the REAL Anthropic API, with the key of ANTHROPIC_API_KEY (now in env.local.json)."
  echo "        The journeys refuse to run. To go back to the fake: npm run local:up without the variable."
else
  echo "Claude: the fake of the Docker stack ($FAKE_CLAUDE_BASE_URL for the functions, $FAKE_CLAUDE_URL from here)."
fi
# The two defaults are named outside the line: bash 3.2 reads an apostrophe in the default of a
# parameter expansion as the start of a quoted text, and swallows what follows.
SHOWN_MODEL="${LOCAL_MODEL:-the default of the template}"
SHOWN_EFFORT="${LOCAL_EFFORT:-the default of the functions}"
echo "Assistant: $DAILY_MESSAGE_LIMIT messages a person a day; model $SHOWN_MODEL, effort $SHOWN_EFFORT."
echo
echo "Local stack ready. DB browser: http://localhost:8001, mails: $FAKE_MAIL_URL"
