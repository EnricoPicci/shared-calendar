// npm run walk:reset -w frontend: puts the LOCAL stack back in the state docs/FRONTEND_WALK.md
// section 1 asks for, without stopping or starting anything. It:
//   1. empties the tables `calendar`, `assistant` and `mail` of DynamoDB Local, so that the
//      calendars' data, the conversations and the counts of the day (messages, mails,
//      invitations) start again;
//   2. ends every account of cognito-local that is not one of the six seeded ones;
//   3. runs backend/scripts/local-seed.sh, which finds the tables, the pool and the six people,
//      gives each person their password and details again with no language, and writes the two
//      calendars and their links;
//   4. forgets the mails the fake mail keeps;
//   5. runs seed-local.mjs, the week to look at;
//   6. reads the state back and says whether it is the one the walk needs (walk-state.mjs).
// It refuses any address that is not on this machine, and it never touches a container. What it
// does not reset is in docs/COMMANDS.md section 5. It prints counts, never an address, a name, a
// token or a password.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { accountsToEnd, differences, isLocal, stateOf } from './walk-state.mjs';

const REPO = resolve(import.meta.dirname, '..', '..');
const DYNAMODB = `http://localhost:${process.env.DYNAMODB_PORT ?? '8000'}/`;
const COGNITO = process.env.SEED_COGNITO_URL ?? 'http://localhost:9229/';
const API = process.env.SEED_API_URL ?? 'http://127.0.0.1:3000';
const MAIL = 'http://localhost:8025/mails';
const TABLES = ['calendar', 'assistant', 'mail'];

function stop(message) {
  console.error(`walk:reset: ${message}`);
  process.exit(1);
}

for (const address of [DYNAMODB, COGNITO, API, MAIL]) {
  if (!isLocal(address)) stop(`refused: ${address} is not on this machine. The reset is for the local stack only.`);
}

let poolId;
try {
  poolId = JSON.parse(readFileSync(resolve(REPO, 'backend', 'env.local.json'), 'utf8')).AuthorizerFunction.USER_POOL_ID;
} catch {
  stop('cannot read the user pool from backend/env.local.json. Start the local stack first: npm run local:up -w backend');
}

// One call of DynamoDB Local, which checks no signature but wants the header in the shape of one.
async function dynamo(action, body) {
  let response;
  try {
    response = await fetch(DYNAMODB, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-amz-json-1.0',
        'X-Amz-Target': `DynamoDB_20120810.${action}`,
        Authorization: 'AWS4-HMAC-SHA256 Credential=local/20260101/eu-west-1/dynamodb/aws4_request, SignedHeaders=host, Signature=0',
      },
      body: JSON.stringify(body),
    });
  } catch {
    stop(`DynamoDB Local is not reachable at ${DYNAMODB}: is DYNAMODB_PORT the port of npm run local:up -w backend?`);
  }
  if (response.status !== 200) stop(`DynamoDB Local answered ${response.status} to ${action}: is DYNAMODB_PORT the port of npm run local:up -w backend?`);
  return response.json();
}

// Every item of a table, whole or only its two keys.
async function itemsOf(table, keysOnly) {
  const items = [];
  let from;
  do {
    const page = await dynamo('Scan', {
      TableName: table,
      ...(keysOnly ? { ProjectionExpression: 'PK, SK' } : {}),
      ...(from ? { ExclusiveStartKey: from } : {}),
    });
    items.push(...page.Items);
    from = page.LastEvaluatedKey;
  } while (from);
  return items;
}

// Deletes every item of a table, 25 at a time, the most one request takes; what DynamoDB sends
// back as not done is asked again.
async function empty(table) {
  const keys = await itemsOf(table, true);
  for (let i = 0; i < keys.length; i += 25) {
    let requests = keys.slice(i, i + 25).map((Key) => ({ DeleteRequest: { Key } }));
    while (requests.length > 0) {
      const answer = await dynamo('BatchWriteItem', { RequestItems: { [table]: requests } });
      requests = answer.UnprocessedItems?.[table] ?? [];
    }
  }
  return keys.length;
}

// One of the administrator's calls on cognito-local, which takes them unsigned.
async function cognito(action, body) {
  let response;
  try {
    response = await fetch(COGNITO, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-amz-json-1.1', 'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify({ UserPoolId: poolId, ...body }),
    });
  } catch {
    stop(`cognito-local is not reachable at ${COGNITO} (npm run local:up -w backend)`);
  }
  if (response.status !== 200) stop(`cognito-local answered ${response.status} to ${action}.`);
  return response.json().catch(() => ({}));
}

// The accounts of the pool: the username, the address and the language each holds.
async function accounts() {
  const found = [];
  let token;
  do {
    const page = await cognito('ListUsers', token ? { PaginationToken: token } : {});
    for (const user of page.Users ?? []) {
      const attribute = (name) => user.Attributes?.find((a) => a.Name === name)?.Value;
      found.push({ username: user.Username, email: attribute('email'), locale: attribute('locale') });
    }
    token = page.PaginationToken;
  } while (token);
  return found;
}

// Runs one of the two seeds and stops with its output when it fails. Their output on success is
// not shown: it is the same at every reset.
function run(what, command, args) {
  const done = spawnSync(command, args, { cwd: REPO, encoding: 'utf8' });
  if (done.status !== 0) stop(`${what} failed:\n${done.stdout}\n${done.stderr}`);
}

const began = Date.now();
if (!(await fetch(`${API}/hello`).then(() => true, () => false))) stop(`the local API is not reachable at ${API} (npm run local:api -w backend): the seed of the week needs it.`);

const emptied = [];
for (const table of TABLES) emptied.push(`${await empty(table)} of "${table}"`);
const ended = accountsToEnd(await accounts());
for (const Username of ended) await cognito('AdminDeleteUser', { Username });
run('backend/scripts/local-seed.sh', 'bash', [resolve(REPO, 'backend', 'scripts', 'local-seed.sh')]);
const forgotten = await fetch(MAIL, { method: 'DELETE' }).then((r) => r.json(), () => stop(`the fake mail is not reachable at ${MAIL} (npm run local:up -w backend)`));
run('frontend/scripts/seed-local.mjs', process.execPath, [resolve(REPO, 'frontend', 'scripts', 'seed-local.mjs')]);

const state = stateOf({
  accounts: await accounts(),
  calendarItems: await itemsOf('calendar', false),
  assistantItems: (await itemsOf('assistant', true)).length,
  mailItems: (await itemsOf('mail', true)).length,
  mails: (await fetch(MAIL).then((r) => r.json())).mails.length,
});
const wrong = differences(state);
console.log(`walk:reset: emptied ${emptied.join(', ')} items; ended ${ended.length} accounts; forgot ${forgotten.forgotten} mails; seeded again. ${Math.round((Date.now() - began) / 100) / 10} s.`);
if (wrong.length > 0) stop(`the state is NOT the one docs/FRONTEND_WALK.md section 1 asks for:\n${wrong.map((line) => `  ${line}`).join('\n')}`);
console.log('walk:reset: the state is the one docs/FRONTEND_WALK.md section 1 asks for: the six accounts with no language, the two calendars with the seed\'s people, types, patterns and appointments, no conversation, no count of the day, no mail.');
