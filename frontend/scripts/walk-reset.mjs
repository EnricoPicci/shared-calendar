// npm run walk:reset -w frontend: puts the LOCAL stack back in the state docs/FRONTEND_WALK.md
// section 1 asks for, without stopping or starting anything. It:
//   1. empties the tables `calendar`, `assistant` and `mail` of DynamoDB Local, so that the
//      calendars' data, the conversations and the counts of the day (messages, mails,
//      invitations) start again;
//   2. ends every account of cognito-local that is not one of the six seeded ones;
//   3. gives the six seeded people their password and details again, with no language, and
//      writes the two calendars and their links: what backend/scripts/local-seed.sh gives, written
//      here from walk-seed.mjs in a second. With `-- --seed` it runs that script instead, which
//      takes half a minute and is the one that makes a pool or a table that is missing;
//   4. forgets the mails the fake mail keeps;
//   5. runs seed-local.mjs, the week to look at;
//   6. reads the state back and says whether it is the one the walk needs (walk-state.mjs).
// It refuses any address that is not on this machine, and it never touches a container. What it
// does not reset is in docs/COMMANDS.md section 5. It prints counts, never an address, a name, a
// token or a password.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SEEDED_PEOPLE, attributesOf, calendarItems } from './walk-seed.mjs';
import { accountsToEnd, comparable, differences, isLocal, stateOf } from './walk-state.mjs';

const REPO = resolve(import.meta.dirname, '..', '..');
const DYNAMODB = `http://localhost:${process.env.DYNAMODB_PORT ?? '8000'}/`;
const COGNITO = process.env.SEED_COGNITO_URL ?? 'http://localhost:9229/';
const API = process.env.SEED_API_URL ?? 'http://127.0.0.1:3000';
const MAIL = 'http://localhost:8025/mails';
const TABLES = ['calendar', 'assistant', 'mail'];
const BY_THE_SEED = process.argv.includes('--seed');
// `--write <file>`: after the reset, everything the stack holds is written to the file as sorted
// lines (walk-state.mjs, `comparable`), so that two resets can be compared item by item.
const WRITE_TO = process.argv.includes('--write') ? process.argv[process.argv.indexOf('--write') + 1] : null;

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

// A request, tried once more when it fails before any answer: after a pause (the seed of the
// week can take half a minute) the connection kept open to an emulator may have been closed by
// the other side, and the first request on it fails at once.
async function send(url, init) {
  try {
    return await fetch(url, init);
  } catch {
    return fetch(url, init);
  }
}

// One call of DynamoDB Local, which checks no signature but wants the header in the shape of one.
async function dynamo(action, body) {
  let response;
  try {
    response = await send(DYNAMODB, {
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
    response = await send(COGNITO, {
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
      found.push({ username: user.Username, email: attribute('email'), locale: attribute('locale'), whole: { Username: user.Username, Enabled: user.Enabled, UserStatus: user.UserStatus, Attributes: Object.fromEntries((user.Attributes ?? []).map((a) => [a.Name, a.Value])) } });
    }
    token = page.PaginationToken;
  } while (token);
  return found;
}

// What the back end's seed gives, written from here: each of the six people gets the details,
// the password and no language, and the table `calendar` the two calendars with their links.
async function seedPeopleAndCalendars() {
  const found = await accounts();
  const idOf = (email) => found.find((account) => account.email === email)?.username ?? stop(`a seeded account is missing. Make the stack's people again: npm run local:up -w backend`);
  for (const person of SEEDED_PEOPLE) {
    const Username = idOf(person.email);
    await cognito('AdminUpdateUserAttributes', { Username, UserAttributes: attributesOf(person) });
    await cognito('AdminDeleteUserAttributes', { Username, UserAttributeNames: ['locale'] });
    await cognito('AdminSetUserPassword', { Username, Password: person.password, Permanent: true });
  }
  for (const Item of calendarItems(idOf)) await dynamo('PutItem', { TableName: 'calendar', Item });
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
if (BY_THE_SEED) run('backend/scripts/local-seed.sh', 'bash', [resolve(REPO, 'backend', 'scripts', 'local-seed.sh')]);
else await seedPeopleAndCalendars();
const forgotten = await send(MAIL, { method: 'DELETE' }).then((r) => r.json(), () => stop(`the fake mail is not reachable at ${MAIL} (npm run local:up -w backend)`));
run('frontend/scripts/seed-local.mjs', process.execPath, [resolve(REPO, 'frontend', 'scripts', 'seed-local.mjs')]);

const after = {
  accounts: await accounts(),
  tables: { calendar: await itemsOf('calendar', false), assistant: await itemsOf('assistant', false), mail: await itemsOf('mail', false) },
  mails: (await send(MAIL).then((r) => r.json())).mails.length,
};
if (WRITE_TO) writeFileSync(WRITE_TO, `${comparable({ tables: after.tables, accounts: after.accounts.map((account) => account.whole), mails: after.mails }).join('\n')}\n`);
const state = stateOf({
  accounts: after.accounts,
  calendarItems: after.tables.calendar,
  assistantItems: after.tables.assistant.length,
  mailItems: after.tables.mail.length,
  mails: after.mails,
});
const wrong = differences(state);
console.log(`walk:reset: emptied ${emptied.join(', ')} items; ended ${ended.length} accounts; forgot ${forgotten.forgotten} mails; seeded again. ${Math.round((Date.now() - began) / 100) / 10} s.`);
if (wrong.length > 0) stop(`the state is NOT the one docs/FRONTEND_WALK.md section 1 asks for:\n${wrong.map((line) => `  ${line}`).join('\n')}`);
console.log('walk:reset: the state is the one docs/FRONTEND_WALK.md section 1 asks for: the six accounts with no language, the two calendars with the seed\'s people, types, patterns and appointments, no conversation, no count of the day, no mail.');
