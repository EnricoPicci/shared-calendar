import {
  AdminCreateUserCommand,
  AdminDeleteUserAttributesCommand,
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  AdminSetUserPasswordCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { DescribeTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
  type BatchWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';

// Helpers for the integration journeys (docs/IMPLEMENTATION_PLAN.md step 9). They talk to the local
// stack of docs/ARCHITECTURE.md section 8: `npm run local:up` (emulators), `npm run local:api`
// (sam local) and `npm run local:lambda` (the functions' invoke, for the mailer). Unlike the handlers, tests may use the AWS SDK directly.

export const API_URL = 'http://127.0.0.1:3000';
const COGNITO_URL = 'http://localhost:9229';
const DYNAMODB_PORT = process.env.DYNAMODB_PORT ?? '8000';
const DYNAMODB_URL = `http://localhost:${DYNAMODB_PORT}`;
const TABLE_NAME = 'hello-messages';
const CALENDAR_TABLE = 'calendar';
const ASSISTANT_TABLE = 'assistant';
const MAIL_TABLE = 'mail';
// Where `npm run local:lambda` serves the functions' invoke, and where the fake mail listens
// (docs/EMAIL_ARCHITECTURE.md section 14.2).
const LAMBDA_PORT = 3001;
const FAKE_MAIL_URL = 'http://localhost:8025';
// Where the fake Parameter Store listens, and the path `npm run local:up` gives the calendars'
// own Anthropic API keys (scripts/local-seed.sh; docs/CALENDAR_KEYS_ARCHITECTURE.md section 13).
const FAKE_PARAMETERS_PORT = 9231;
const FAKE_PARAMETERS_URL = `http://localhost:${FAKE_PARAMETERS_PORT}`;
const CALENDAR_KEYS_PATH = '/shared-calendar-local/calendar-anthropic-keys';
const ENV_FILE = 'env.local.json';
// What `npm run local:up` writes into env.local.json when it wires the fake Claude of the Docker
// stack (scripts/local-seed.sh), and the port the fake listens on.
const FAKE_CLAUDE_BASE_URL = 'http://fake-claude:9230';
const FAKE_CLAUDE_KEY = 'not-a-key-the-fake-claude-checks-none';
const FAKE_CLAUDE_PORT = 9230;

// Dummy credentials: the emulators accept anything, and this keeps the SDK away from the real
// AWS login of this machine.
const LOCAL = { region: 'eu-west-1', credentials: { accessKeyId: 'local', secretAccessKey: 'local' } };

const cognito = new CognitoIdentityProviderClient({ ...LOCAL, endpoint: COGNITO_URL });
const dynamoClient = new DynamoDBClient({ ...LOCAL, endpoint: DYNAMODB_URL });
const dynamo = DynamoDBDocumentClient.from(dynamoClient);

// Read lazily: globalSetup imports this module before it has checked that the file exists.
let pool: { userPoolId: string; clientId: string } | undefined;
function localPool() {
  if (!pool) {
    const env = JSON.parse(readFileSync(ENV_FILE, 'utf8')) as {
      AuthorizerFunction: { USER_POOL_ID: string; CLIENT_ID: string };
    };
    pool = { userPoolId: env.AuthorizerFunction.USER_POOL_ID, clientId: env.AuthorizerFunction.CLIENT_ID };
  }
  return pool;
}

function portOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host: '127.0.0.1', port, timeout: 1000 });
    const finish = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

async function tableExists(name: string): Promise<boolean> {
  try {
    await dynamoClient.send(new DescribeTableCommand({ TableName: name }));
    return true;
  } catch {
    return false;
  }
}

// Why the journeys must not run, or null when the local stack is wired to the fake Claude. No
// journey ever talks to the real Claude: it would cost money and answer differently every time
// (docs/CONVERSATIONAL_ARCHITECTURE.md section 12.2). One rule for every journey, the calendar's
// too. The file is what `npm run local:api` read when it started, hence the restart in the message.
export function claudeWiringProblem(): string | null {
  const parameters = (JSON.parse(readFileSync(ENV_FILE, 'utf8')) as { Parameters?: Record<string, string> }).Parameters ?? {};
  if (parameters.ANTHROPIC_BASE_URL === FAKE_CLAUDE_BASE_URL && parameters.ANTHROPIC_API_KEY === FAKE_CLAUDE_KEY) return null;
  return (
    `${ENV_FILE} does not wire the fake Claude: the journeys never run against the real Claude. ` +
    'Run npm run local:up in a shell where ANTHROPIC_API_KEY is not set, then restart npm run local:api ' +
    '(it reads the file only when it starts)'
  );
}

// Whether env.local.json wires the real Claude: no other address than Anthropic's own, and a key
// that is not the fake's placeholder. The evaluation with the real model asks this
// (docs/CONVERSATIONAL_ARCHITECTURE.md section 12.3); the key itself is never given back.
export function realClaudeWired(): boolean {
  const parameters = (JSON.parse(readFileSync(ENV_FILE, 'utf8')) as { Parameters?: Record<string, string> }).Parameters ?? {};
  return !parameters.ANTHROPIC_BASE_URL && Boolean(parameters.ANTHROPIC_API_KEY) && parameters.ANTHROPIC_API_KEY !== FAKE_CLAUDE_KEY;
}

// vitest globalSetup: fail fast, with the command to run, when the local stack is not up.
export async function setup(): Promise<void> {
  const missing: string[] = [];
  if (!existsSync(ENV_FILE)) {
    missing.push(`${ENV_FILE} is missing (npm run local:up)`);
  } else {
    const problem = claudeWiringProblem();
    if (problem !== null) missing.push(problem);
  }
  if (!(await portOpen(Number(DYNAMODB_PORT)))) {
    missing.push(`DynamoDB Local is not listening on port ${DYNAMODB_PORT} (npm run local:up; set DYNAMODB_PORT if it uses another port)`);
  } else if (!(await tableExists(TABLE_NAME))) {
    // Typically another project's DynamoDB Local holds the port (DYNAMODB_PORT not set).
    missing.push(`no table ${TABLE_NAME} on port ${DYNAMODB_PORT}: wrong DYNAMODB_PORT, or run npm run local:up`);
  } else if (!(await tableExists(CALENDAR_TABLE))) {
    // A stack started before the calendar table existed: local:up creates it (it is idempotent).
    missing.push(`no table ${CALENDAR_TABLE} on port ${DYNAMODB_PORT}: run npm run local:up again`);
  } else if (!(await tableExists(ASSISTANT_TABLE))) {
    missing.push(`no table ${ASSISTANT_TABLE} on port ${DYNAMODB_PORT}: run npm run local:up again`);
  } else if (!(await tableExists(MAIL_TABLE))) {
    missing.push(`no table ${MAIL_TABLE} on port ${DYNAMODB_PORT}: run npm run local:up again`);
  }
  if (!(await portOpen(9229))) missing.push('cognito-local is not listening on port 9229 (npm run local:up)');
  if (!(await portOpen(FAKE_CLAUDE_PORT))) missing.push(`the fake Claude is not listening on port ${FAKE_CLAUDE_PORT} (npm run local:up)`);
  if (!(await portOpen(8025))) missing.push('the fake mail is not listening on port 8025 (npm run local:up)');
  if (!(await portOpen(FAKE_PARAMETERS_PORT))) missing.push(`the fake Parameter Store is not listening on port ${FAKE_PARAMETERS_PORT} (npm run local:up)`);
  if (!(await portOpen(3000))) missing.push('the API is not listening on port 3000 (npm run local:api)');
  if (!(await portOpen(LAMBDA_PORT))) missing.push(`the functions' invoke is not listening on port ${LAMBDA_PORT} (npm run local:lambda)`);
  if (missing.length > 0) {
    // Printed as well as thrown: vitest 5 crashes while formatting an error thrown from a
    // globalSetup (TypeError: code.charCodeAt is not a function) and the message is lost.
    const message = `Integration tests need the local stack:\n  - ${missing.join('\n  - ')}`;
    console.error(`\n${message}\n`);
    throw new Error(message);
  }
}

// ── The seeded people and calendars (scripts/local-seed.sh) ─────────────────────────────────────
// A person signs in with their e-mail address. Every address is at example.com, a domain kept for
// examples, so no mail could ever reach a real person.

/** The super-user. */
export const SUPERUSER = 'superuser@example.com';
export const SUPERUSER_PASSWORD = 'Super-Local-Pass-1!';
/** The Administrator of the first calendar. */
export const ADMIN = 'admin@example.com';
export const ADMIN_PASSWORD = 'Admin-Local-Pass-1!';
/** The Administrator of the second calendar. */
export const BRUNO = 'bruno@example.com';
export const BRUNO_PASSWORD = 'Bruno-Local-Pass-1!';
/** A User of both calendars. */
export const ALICE = 'alice@example.com';
export const ALICE_PASSWORD = 'Alice-Local-Pass-1!';
/** A User of the first calendar only. */
export const CARLA = 'carla@example.com';
export const CARLA_PASSWORD = 'Carla-Local-Pass-1!';
/** A User of the second calendar only. */
export const DARIO = 'dario@example.com';
export const DARIO_PASSWORD = 'Dario-Local-Pass-1!';

/** The first calendar, the one the assistant's tools work on. */
export const FIRST_CALENDAR = { id: '00000000000000000000000000', name: 'Studio Ada' };
/** The second calendar. */
export const SECOND_CALENDAR = { id: '00000000000000000000000001', name: 'Studio Bruno' };

/**
 * The path of a route of a calendar: `rest` is what follows the calendar, starting with a slash
 * ("/settings", "/view?from=…"), and the calendar is the first one unless another is given.
 */
export function calendarPath(rest: string, calendar: { id: string } | string = FIRST_CALENDAR): string {
  return `/calendars/${typeof calendar === 'string' ? calendar : calendar.id}${rest}`;
}
const SEEDED_AT = '2026-01-01T00:00:00.000Z';

// Returns the access token. Throws if Cognito answers with a challenge instead of tokens.
// The error never contains the password or a token. `username` is the person's e-mail address.
export async function signIn(username: string, password: string): Promise<string> {
  const result = await cognito.send(
    new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: localPool().clientId,
      AuthParameters: { USERNAME: username, PASSWORD: password },
    }),
  );
  if (result.ChallengeName) throw new Error(`Sign-in as ${username} returned the challenge ${result.ChallengeName}`);
  const token = result.AuthenticationResult?.AccessToken;
  if (!token) throw new Error(`Sign-in as ${username} returned no access token`);
  return token;
}

export type ApiResponse = { status: number; body: Record<string, unknown> | undefined };

// body is the parsed JSON answer, or undefined when the answer is empty (204).
export async function api(method: string, path: string, token?: string, body?: unknown): Promise<ApiResponse> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (token !== undefined) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!text) return { status: res.status, body: undefined };
  try {
    return { status: res.status, body: JSON.parse(text) as Record<string, unknown> };
  } catch {
    throw new Error(`${method} ${path} answered ${res.status} with a body that is not JSON`);
  }
}

// Every row of the hello-messages table, read directly from DynamoDB Local.
export async function scanMessages(): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await dynamo.send(new ScanCommand({ TableName: TABLE_NAME, ExclusiveStartKey: startKey }));
    items.push(...(page.Items ?? []));
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return items;
}

/** The identifier of the account of an address, the `sub` of its tokens; undefined when there is none. */
export async function idOf(email: string): Promise<string | undefined> {
  try {
    return (await cognito.send(new AdminGetUserCommand({ UserPoolId: localPool().userPoolId, Username: email }))).Username;
  } catch (err) {
    if ((err as { name?: unknown }).name === 'UserNotFoundException') return undefined;
    throw err;
  }
}

// ── The calendar table (docs/SHARED_CALENDAR_SPEC.md 18.2) ────────────────────────────────────
// The calendar journeys own the local table: they empty it first, then write the seeded calendars
// and links again, so that the seeded people are what they were.

export type CalendarItem = { PK: string; SK: string } & Record<string, unknown>;

// These helpers write straight into the table, so they refuse anything but the local emulator.
async function localCalendar(): Promise<DynamoDBDocumentClient> {
  const endpoint = await dynamoClient.config.endpoint?.();
  const host = endpoint?.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    throw new Error(`Refusing to touch the calendar table on ${host ?? 'the default AWS endpoint'}: only DynamoDB Local`);
  }
  return dynamo;
}

// Deletes every item of the local calendar table, including what an earlier failed run left, the
// links of throw-away people among them, then writes the seeded calendars and links again.
export async function resetCalendarTable(): Promise<void> {
  const client = await localCalendar();
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await client.send(
      new ScanCommand({ TableName: CALENDAR_TABLE, ProjectionExpression: 'PK, SK', ExclusiveStartKey: startKey }),
    );
    const keys = (page.Items ?? []) as { PK: string; SK: string }[];
    for (let i = 0; i < keys.length; i += 25) {
      const requests = keys.slice(i, i + 25).map((Key) => ({ DeleteRequest: { Key } }));
      let unprocessed: BatchWriteCommandInput['RequestItems'] = { [CALENDAR_TABLE]: requests };
      while (unprocessed && Object.keys(unprocessed).length > 0) {
        unprocessed = (await client.send(new BatchWriteCommand({ RequestItems: unprocessed }))).UnprocessedItems;
      }
    }
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  await seedCalendars();
}

/** A link's state as a journey writes it. */
export type LinkInput = { role?: 'admin' | 'user'; state?: 'pending' | 'accepted' | 'declined' };

// Writes a person's link to a calendar straight into the table, as backend/src/lib/calendarDb.ts
// stores it: twice, by calendar and by person. Accepted and of the role `user` unless said
// otherwise. For states a journey needs at once, without an invitation and its answer.
export async function putLink(calendarId: string, personId: string, { role = 'user', state = 'accepted' }: LinkInput = {}): Promise<void> {
  const link = {
    calendarId,
    personId,
    role,
    state,
    invitedAt: SEEDED_AT,
    invitedBy: { id: (await idOf(SUPERUSER)) ?? 'nobody', role: 'superuser' },
    acceptedAt: state === 'accepted' ? SEEDED_AT : null,
    declinedAt: state === 'declined' ? SEEDED_AT : null,
  };
  await putCalendarItem({ PK: `CAL#${calendarId}#LINK`, SK: personId, ...link });
  await putCalendarItem({ PK: `PERSON#${personId}#LINK`, SK: calendarId, ...link });
}

/** Deletes a person's link to a calendar, both items, straight in the table. */
export async function removeLink(calendarId: string, personId: string): Promise<void> {
  await deleteCalendarItem(`CAL#${calendarId}#LINK`, personId);
  await deleteCalendarItem(`PERSON#${personId}#LINK`, calendarId);
}

// The two seeded calendars with their Administrators and Users, as scripts/local-seed.sh writes
// them. A seeded person missing from cognito-local means the stack was not seeded: an error.
async function seedCalendars(): Promise<void> {
  const id = async (email: string): Promise<string> => {
    const found = await idOf(email);
    if (!found) throw new Error(`The seeded person ${email} is missing: run npm run local:up`);
    return found;
  };
  const superuser = await id(SUPERUSER);
  const calendars = [
    { ...FIRST_CALENDAR, administrator: await id(ADMIN), users: [await id(ALICE), await id(CARLA)] },
    { ...SECOND_CALENDAR, administrator: await id(BRUNO), users: [await id(ALICE), await id(DARIO)] },
  ];
  for (const calendar of calendars) {
    const nameKey = calendar.name.toLowerCase();
    await putCalendarItem({ PK: `CALNAME#${nameKey}`, SK: 'CALNAME', calendarId: calendar.id });
    await putCalendarItem({
      PK: 'CALENDARS',
      SK: calendar.id,
      name: calendar.name,
      nameKey,
      state: 'active',
      administratorId: calendar.administrator,
      createdAt: SEEDED_AT,
      createdBy: { id: superuser, role: 'superuser' },
      globalKeyAllowed: true,
    });
    await putLink(calendar.id, calendar.administrator, { role: 'admin' });
    for (const user of calendar.users) await putLink(calendar.id, user);
  }
}

// Writes an item directly, for states the API cannot produce (e.g. an appointment in the past).
export async function putCalendarItem(item: CalendarItem): Promise<void> {
  const client = await localCalendar();
  await client.send(new PutCommand({ TableName: CALENDAR_TABLE, Item: item }));
}

// One item read directly (consistent), or undefined.
export async function getCalendarItem(PK: string, SK: string): Promise<CalendarItem | undefined> {
  const client = await localCalendar();
  const { Item } = await client.send(new GetCommand({ TableName: CALENDAR_TABLE, Key: { PK, SK }, ConsistentRead: true }));
  return Item as CalendarItem | undefined;
}

// Deletes one item directly (e.g. a deleted-user marker a journey wrote with putCalendarItem).
export async function deleteCalendarItem(PK: string, SK: string): Promise<void> {
  const client = await localCalendar();
  await client.send(new DeleteCommand({ TableName: CALENDAR_TABLE, Key: { PK, SK } }));
}

// Every item of one partition (consistent), in SK order, following LastEvaluatedKey.
export async function queryCalendarPartition(PK: string): Promise<CalendarItem[]> {
  const client = await localCalendar();
  const items: CalendarItem[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await client.send(
      new QueryCommand({
        TableName: CALENDAR_TABLE,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': PK },
        ConsistentRead: true,
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((page.Items ?? []) as CalendarItem[]));
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return items;
}

// ── The assistant (docs/ARCHITECTURE.md section 4, "The assistant's routes") ──────────────────

// The messages a person may send to the assistant in a day on the local stack: what
// `npm run local:up` wrote into env.local.json (scripts/local-seed.sh).
export function localDailyMessageLimit(): number {
  const parameters = (JSON.parse(readFileSync(ENV_FILE, 'utf8')) as { Parameters: Record<string, string> }).Parameters;
  return Number(parameters.ASSISTANT_DAILY_MESSAGE_LIMIT);
}

// The `sub` of an access token: the name under which the person's conversation is stored. Read
// from the token's middle part, without checking the signature; for looking up stored items only.
export function subOf(token: string): string {
  const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { sub: string };
  return payload.sub;
}

export type AssistantItem = { PK: string; SK: string } & Record<string, unknown>;

// Every item of one partition of the local assistant table (consistent), in SK order.
export async function queryAssistantPartition(PK: string): Promise<AssistantItem[]> {
  const client = await localCalendar();
  const items: AssistantItem[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await client.send(
      new QueryCommand({
        TableName: ASSISTANT_TABLE,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': PK },
        ConsistentRead: true,
        ExclusiveStartKey: startKey,
      }),
    );
    items.push(...((page.Items ?? []) as AssistantItem[]));
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return items;
}

// The entries of the person's conversation in progress that Claude is given, as stored: each
// message item of that conversation, in order, its content read as the JSON text it is kept as.
// A notice, which only the person reads, is left out, and so are the messages of the person's
// earlier conversations, which the partition also holds.
export async function storedEntries(token: string): Promise<{ role: string; content: unknown }[]> {
  const items = await queryAssistantPartition(`CONV#${subOf(token)}`);
  const id = items.find((item) => item.SK === 'META')?.conversationId as string;
  return items.filter((item) => item.SK.startsWith(`MSG#${id}#`) && item.kind === 'model').map((item) => JSON.parse(item.content as string) as { role: string; content: unknown });
}

// Forgets what a person used of the assistant so far, by deleting the items that count it. For the
// seeded accounts only: they keep their `sub` from one run to the next, so without this a day of
// runs would use up their messages. One of the two writes a journey makes to this table directly;
// the other is setStoredPromptVersion.
export async function forgetDailyUse(sub: string): Promise<void> {
  const client = await localCalendar();
  for (const item of await queryAssistantPartition(`USAGE#${sub}`)) {
    await client.send(new DeleteCommand({ TableName: ASSISTANT_TABLE, Key: { PK: item.PK, SK: item.SK } }));
  }
}

// Writes another mark of the instructions and tools on the person's conversation in progress: the
// state a deployment that changes them leaves behind, which no route can produce
// (docs/CONVERSATIONAL_ARCHITECTURE.md section 4.3). Refused when the person has no stored
// conversation. The other write a journey makes to this table directly.
export async function setStoredPromptVersion(sub: string, promptVersion: string): Promise<void> {
  const client = await localCalendar();
  await client.send(
    new UpdateCommand({
      TableName: ASSISTANT_TABLE,
      Key: { PK: `CONV#${sub}`, SK: 'META' },
      UpdateExpression: 'SET promptVersion = :mark',
      ConditionExpression: 'attribute_exists(PK) AND attribute_type(conversationId, :string)',
      ExpressionAttributeValues: { ':mark': promptVersion, ':string': 'S' },
    }),
  );
}

// ── What a step of the assistant costs the table ──────────────────────────────────────────────
// For the measurements of docs/CONVERSATIONAL_ARCHITECTURE.md section 9. Nothing here is asserted
// by a journey: DynamoDB Local is an emulator, and its count is not a contract.

// The size of an item as DynamoDB counts it for capacity: the UTF-8 bytes of each attribute name
// and of each string, about one byte per two digits of a number plus one, one byte for a null or
// a boolean, and three bytes for a list or a map plus one for each of its elements.
export function itemBytes(item: Record<string, unknown>): number {
  const valueBytes = (value: unknown): number => {
    if (typeof value === 'string') return Buffer.byteLength(value, 'utf8');
    if (typeof value === 'number') return Math.ceil(String(Math.abs(value)).replace(/[^0-9]/g, '').replace(/^0+|0+$/g, '').length / 2) + 1;
    if (value === null || typeof value === 'boolean') return 1;
    if (Array.isArray(value)) return 3 + value.reduce<number>((bytes, element) => bytes + 1 + valueBytes(element), 0);
    return 3 + Object.entries(value as Record<string, unknown>).reduce((bytes, [name, element]) => bytes + 1 + Buffer.byteLength(name, 'utf8') + valueBytes(element), 0);
  };
  return Object.entries(item).reduce((bytes, [name, value]) => bytes + Buffer.byteLength(name, 'utf8') + valueBytes(value), 0);
}

// What the person's conversation in progress weighs in the table, and what DynamoDB Local says the
// three reads of a step consume on it: the same reads on the same keys as the functions make,
// strongly consistent, asked again here with the consumed capacity.
export type AssistantWeight = {
  storedBytes: number;
  version: number;
  metaBytes: number;
  // The size of each message item of the conversation, by its sort key.
  messageBytes: Record<string, number>;
  // The person's use of the day as stored (the latest date), and its size.
  usage: Record<string, unknown> | null;
  usageBytes: number;
  readUnits: { meta: number; messages: number; usage: number };
};

export async function weighAssistant(sub: string): Promise<AssistantWeight> {
  const client = await localCalendar();
  const consumed = { ReturnConsumedCapacity: 'TOTAL' } as const;
  const meta = await client.send(new GetCommand({ TableName: ASSISTANT_TABLE, Key: { PK: `CONV#${sub}`, SK: 'META' }, ConsistentRead: true, ...consumed }));
  const messageBytes: Record<string, number> = {};
  let messageUnits = 0;
  const conversationId = meta.Item?.conversationId as string | null | undefined;
  if (conversationId) {
    let startKey: Record<string, unknown> | undefined;
    do {
      const page = await client.send(
        new QueryCommand({
          TableName: ASSISTANT_TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: { ':pk': `CONV#${sub}`, ':prefix': `MSG#${conversationId}#` },
          ConsistentRead: true,
          ExclusiveStartKey: startKey,
          ...consumed,
        }),
      );
      for (const item of page.Items ?? []) messageBytes[item.SK as string] = itemBytes(item);
      messageUnits += page.ConsumedCapacity?.CapacityUnits ?? 0;
      startKey = page.LastEvaluatedKey;
    } while (startKey);
  }
  const days = await queryAssistantPartition(`USAGE#${sub}`);
  const day = days.at(-1);
  const usage = day ? await client.send(new GetCommand({ TableName: ASSISTANT_TABLE, Key: { PK: day.PK, SK: day.SK }, ConsistentRead: true, ...consumed })) : null;
  return {
    storedBytes: conversationId ? (meta.Item?.storedBytes as number) : 0,
    version: (meta.Item?.version as number | undefined) ?? 0,
    metaBytes: meta.Item ? itemBytes(meta.Item) : 0,
    messageBytes,
    usage: usage?.Item ?? null,
    usageBytes: usage?.Item ? itemBytes(usage.Item) : 0,
    readUnits: { meta: meta.ConsumedCapacity?.CapacityUnits ?? 0, messages: messageUnits, usage: usage?.ConsumedCapacity?.CapacityUnits ?? 1 },
  };
}

// One request to the assistant as the table saw it: what it read (the conversation as it was
// before) and what it wrote, worked out from the items that are new or changed afterwards.
export type AssistantStepCost = {
  step: string;
  storedBytes: number;
  readBytes: number;
  readUnits: number;
  itemsWritten: number;
  writtenBytes: number;
  largestItemBytes: number;
  writeUnits: number;
};

const KB = 1024;

// The write units by AWS's rule: each item written counts its size rounded up to the next
// kilobyte, the larger of before and after for an item that existed, and twice that inside a
// transaction. The step that ends a conversation is the one write that is no transaction.
export function assistantStepCost(step: string, before: AssistantWeight, after: AssistantWeight, transaction = true): AssistantStepCost {
  const written: number[] = [];
  if (after.version !== before.version) written.push(Math.max(before.metaBytes, after.metaBytes));
  for (const [sk, bytes] of Object.entries(after.messageBytes)) if (!(sk in before.messageBytes)) written.push(bytes);
  if (JSON.stringify(after.usage) !== JSON.stringify(before.usage)) written.push(Math.max(before.usageBytes, after.usageBytes));
  const readBytes = before.metaBytes + Object.values(before.messageBytes).reduce((sum, bytes) => sum + bytes, 0) + before.usageBytes;
  return {
    step,
    storedBytes: after.storedBytes,
    readBytes,
    readUnits: before.readUnits.meta + before.readUnits.messages + before.readUnits.usage,
    itemsWritten: written.length,
    writtenBytes: written.reduce((sum, bytes) => sum + bytes, 0),
    largestItemBytes: Math.max(0, ...written),
    writeUnits: (transaction ? 2 : 1) * written.reduce((sum, bytes) => sum + Math.ceil(bytes / KB), 0),
  };
}

// Appends the measured steps, one JSON line each, to the file named by ASSISTANT_CAPACITY_FILE.
// Without the variable nothing is written: the gate leaves no file behind.
export function reportAssistantCosts(costs: AssistantStepCost[]): void {
  const file = process.env.ASSISTANT_CAPACITY_FILE;
  if (file) appendFileSync(file, costs.map((cost) => `${JSON.stringify(cost)}\n`).join(''));
}

// ── Throw-away people ───────────────────────────────────────────────────────────────────────────

/** The three details of a throw-away person, made from a short name. */
export type Details = { givenName: string; familyName: string; address: string };
export function detailsOf(name: string): Details {
  return { givenName: 'Throw', familyName: `Away ${name}`, address: 'Via di Prova 1\n00100 Roma' };
}

/** The address of a throw-away person: the short name, at example.com. */
export function addressOf(name: string): string {
  return `${name.toLowerCase().replace(/[^a-z0-9.-]/g, '-')}@example.com`;
}

// The password of a throw-away person, a test value of the project.
export const THROWAWAY_PASSWORD = 'Throwaway-Local-Pass-1!';

/** A throw-away person as made: the identifier, and what they sign in with. */
export type MadePerson = { id: string; email: string; password: string };

/**
 * What a throw-away person is made with. `calendarId`: the calendar they are linked to, the first
 * one unless said, or `null` for a person with no link at all. `link`: the link's role and state,
 * an accepted User unless said. `details`: `false` for an account that holds only its address, as
 * one that never typed its details.
 */
export type PersonInput = { calendarId?: string | null; link?: LinkInput; details?: boolean; password?: string };

// Makes a throw-away person straight in cognito-local and in the table, with no invitation: the
// account for the address made from the short name, its password permanent, its three details,
// and its link. Remove it with removePersonIfPresent, before and after the journey that makes it.
export async function createPerson(name: string, input: PersonInput = {}): Promise<MadePerson> {
  const { calendarId = FIRST_CALENDAR.id, link, details = true, password = THROWAWAY_PASSWORD } = input;
  const UserPoolId = localPool().userPoolId;
  const email = addressOf(name);
  const made = await cognito.send(
    new AdminCreateUserCommand({
      UserPoolId,
      Username: email,
      MessageAction: 'SUPPRESS',
      UserAttributes: [
        { Name: 'email', Value: email },
        { Name: 'email_verified', Value: 'true' },
      ],
    }),
  );
  const id = made.User?.Username;
  if (!id) throw new Error(`cognito-local made no account for the throw-away person ${name}`);
  await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId, Username: id, Password: password, Permanent: true }));
  if (details) await setDetailsOf(id, detailsOf(name));
  if (calendarId !== null) await putLink(calendarId, id, link);
  return { id, email, password };
}

// Removes a throw-away person, what an earlier, interrupted run left included: every link of
// theirs, then the account. Straight in the table and in cognito-local, not through the API.
// Never call it for a seeded person.
export async function removePersonIfPresent(name: string): Promise<void> {
  const id = await idOf(addressOf(name));
  if (!id) return;
  for (const link of await queryCalendarPartition(`PERSON#${id}#LINK`)) await removeLink(link.SK, id);
  await cognito.send(new AdminDeleteUserCommand({ UserPoolId: localPool().userPoolId, Username: id }));
}

/** Sets the three details of an account straight in cognito-local; `who` is its address or its identifier. */
export async function setDetailsOf(who: string, details: Details): Promise<void> {
  await cognito.send(
    new AdminUpdateUserAttributesCommand({
      UserPoolId: localPool().userPoolId,
      Username: who,
      UserAttributes: [
        { Name: 'given_name', Value: details.givenName },
        { Name: 'family_name', Value: details.familyName },
        { Name: 'address', Value: details.address },
      ],
    }),
  );
}

// Sets an account's own language, the attribute `locale`, straight in cognito-local, as the
// person's choice in "My details" would (docs/MULTILANGUAGE_ARCHITECTURE.md section 4.1).
export async function setLanguageOf(username: string, language: string): Promise<void> {
  await cognito.send(new AdminUpdateUserAttributesCommand({ UserPoolId: localPool().userPoolId, Username: username, UserAttributes: [{ Name: 'locale', Value: language }] }));
}

// ── E-mail (docs/EMAIL_ARCHITECTURE.md section 14.2) ───────────────────────────────────────────

/** A mail as the fake mail keeps it: the headers, the two bodies, each file in base64. */
export type FakeMail = {
  id: string;
  from: string | null;
  to: string[];
  replyTo: string[];
  subject: string;
  text: string;
  html: string;
  attachments: { fileName: string; contentType: string; size: number; content: string }[];
};

// The mails the fake mail holds for one address, oldest first.
export async function mailsTo(address: string): Promise<FakeMail[]> {
  const res = await fetch(`${FAKE_MAIL_URL}/mails?to=${encodeURIComponent(address)}`);
  if (!res.ok) throw new Error(`The fake mail answered ${res.status}`);
  return ((await res.json()) as { mails: FakeMail[] }).mails;
}

// Makes the fake mail forget the mails of one address, and only those: a journey starts from none.
export async function forgetMailsTo(address: string): Promise<void> {
  const res = await fetch(`${FAKE_MAIL_URL}/mails?to=${encodeURIComponent(address)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`The fake mail answered ${res.status}`);
}

// Whether the fake Parameter Store holds a key of a calendar's own: its name is asked, never its
// value, which the fake gives to the functions alone.
export async function keyIsStored(calendarId: string): Promise<boolean> {
  const res = await fetch(`${FAKE_PARAMETERS_URL}/names`);
  if (!res.ok) throw new Error(`The fake Parameter Store answered ${res.status}`);
  return ((await res.json()) as { names: string[] }).names.includes(`${CALENDAR_KEYS_PATH}/${calendarId}`);
}

// Makes the fake Parameter Store forget the key of one calendar, and only that one.
export async function forgetStoredKey(calendarId: string): Promise<void> {
  const res = await fetch(`${FAKE_PARAMETERS_URL}/names?under=${encodeURIComponent(`${CALENDAR_KEYS_PATH}/${calendarId}`)}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`The fake Parameter Store answered ${res.status}`);
}

// Waits until the fake mail holds `count` mails for an address, and gives them: a mail route starts
// the mailer in the background, so its mail comes a little after the route's answer.
export async function waitForMails(address: string, count: number, timeoutMs = 45_000): Promise<FakeMail[]> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const mails = await mailsTo(address);
    if (mails.length >= count || Date.now() > until) return mails;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

/** The mailer's event (backend/src/lib/mailerEvent.ts): never an address. */
export type MailerEventInput = { kind: 'calendar' | 'mine'; calendarId: string; sub: string; role: 'admin' | 'user'; from: string; to: string; requestId: string };

// Runs the mailer once through `npm run local:lambda`, synchronously, as `npm run mail:send` does,
// and gives its result: the mail is in the fake when this returns.
export async function runMailer(event: MailerEventInput | Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`http://127.0.0.1:${LAMBDA_PORT}/2015-03-31/functions/MailerFunction/invocations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(event),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`The mailer's run answered ${res.status}: ${text}`);
  return JSON.parse(text) as Record<string, unknown>;
}

// Runs the function between the assistant and the mailer once through `npm run local:lambda`,
// synchronously, and gives its result: it only starts the mailer, in the background.
export async function runKeyAlert(event: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`http://127.0.0.1:${LAMBDA_PORT}/2015-03-31/functions/KeyAlertFunction/invocations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(event),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`The key alert's run answered ${res.status}: ${text}`);
  return JSON.parse(text) as Record<string, unknown>;
}

// The partition of the marks of the mail of a failing key: a calendar's own key, or the
// platform's when no calendar is given (docs/CALENDAR_KEYS_ARCHITECTURE.md section 9).
export const keyAlertMarks = (calendarId: string | null): string => `KEYALERT#${calendarId ?? 'GLOBAL'}`;
const KEY_ALERT_REASONS = ['spend_limit', 'refused'];
// Yesterday, today and tomorrow as UTC dates: the local date of any time zone is one of them.
const daysAroundNow = () => [-1, 0, 1].map((days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10));

// Writes the marks of the mail of a failing key for these keys (null is the platform's), both
// reasons, straight in DynamoDB Local, as if today's mails had gone: a journey that makes a key
// fail for another purpose then sends no mail to the seeded people, whose mails other journeys count.
export async function quietKeyAlerts(calendarIds: (string | null)[]): Promise<void> {
  for (const calendarId of calendarIds) for (const date of daysAroundNow()) for (const reason of KEY_ALERT_REASONS) await putMailItem({ PK: keyAlertMarks(calendarId), SK: `${date}#${reason}`, state: 'sent', sentAt: new Date().toISOString() });
}

// Deletes the same marks: the journeys of the mail of a failing key start from none.
export async function forgetKeyAlerts(calendarIds: (string | null)[]): Promise<void> {
  for (const calendarId of calendarIds) for (const date of daysAroundNow()) for (const reason of KEY_ALERT_REASONS) await deleteMailItem(keyAlertMarks(calendarId), `${date}#${reason}`);
}

/** An item of the local table `mail` (docs/EMAIL_ARCHITECTURE.md section 10.1). */
export type MailItem = { PK: string; SK: string } & Record<string, unknown>;

// Writes one item of the local table `mail` straight in DynamoDB Local, for a state the mailer
// would leave only by failing: a daily mark `failed`, or `sending` from a run cut off. These three
// helpers refuse anything but the local emulator, as the calendar's do.
export async function putMailItem(item: MailItem): Promise<void> {
  const client = await localCalendar();
  await client.send(new PutCommand({ TableName: MAIL_TABLE, Item: item }));
}

// One item of the local table `mail`, read directly (consistent), or undefined.
export async function getMailItem(PK: string, SK: string): Promise<MailItem | undefined> {
  const client = await localCalendar();
  const { Item } = await client.send(new GetCommand({ TableName: MAIL_TABLE, Key: { PK, SK }, ConsistentRead: true }));
  return Item as MailItem | undefined;
}

// Deletes one item of the local table `mail`: a daily mark a journey made, on a date of its own.
export async function deleteMailItem(PK: string, SK: string): Promise<void> {
  const client = await localCalendar();
  await client.send(new DeleteCommand({ TableName: MAIL_TABLE, Key: { PK, SK } }));
}

// Gives an account a permanent password straight in cognito-local, which ends its wait for the
// first sign-in as the person's own choice of a password would. For an account an invitation made:
// cognito-local mails no temporary password, so a journey cannot sign in with it
// (docs/ARCHITECTURE.md section 8). `who` is the account's address or its identifier.
export async function setPasswordOf(who: string, password: string): Promise<void> {
  await cognito.send(new AdminSetUserPasswordCommand({ UserPoolId: localPool().userPoolId, Username: who, Password: password, Permanent: true }));
}

// ── What a journey opened in a calendar, taken away again ──────────────────────────────────────

/**
 * Takes out of a calendar, through the API and as its Administrator, everything that hangs on the
 * availability types of the given names: their booked appointments from `from` to `to` (local
 * dates, at most 31 days) are cancelled, their one-off windows of those dates and their weekly
 * patterns are deleted, then the types themselves. For a journey that does not empty the table:
 * called before it starts, it removes what an interrupted run left, and a calendar that holds no
 * such type is left alone. Any refusal is an error.
 */
export async function removeTypesAndTheirs(calendar: { id: string }, administratorToken: string, typeNames: string[], from: string, to: string): Promise<void> {
  const call = async (method: string, rest: string, expected: number): Promise<Record<string, unknown>> => {
    const res = await api(method, calendarPath(rest, calendar), administratorToken);
    if (res.status !== expected) throw new Error(`${method} ${rest} answered ${res.status} (${String(res.body?.error)}), not ${expected}`);
    return res.body ?? {};
  };
  const types = ((await call('GET', '/types', 200)).types as { typeId: string; name: string }[]).filter((type) => typeNames.includes(type.name));
  if (types.length === 0) return;
  const theirs = (item: { typeId: string }) => types.some((type) => type.typeId === item.typeId);

  const appointments = (await call('GET', `/appointments?from=${from}&to=${to}&status=booked`, 200)).appointments as { appointmentId: string; typeId: string }[];
  for (const appointment of appointments.filter(theirs)) await call('POST', `/appointments/${appointment.appointmentId}/cancel`, 200);

  const days = (await call('GET', `/view?from=${from}&to=${to}`, 200)).days as { windows: { typeId: string; source?: string; sourceId?: string }[] }[];
  const windowIds = new Set(days.flatMap((day) => day.windows).filter((window) => window.source === 'one_off' && theirs(window)).map((window) => window.sourceId as string));
  for (const windowId of windowIds) await call('DELETE', `/windows/${windowId}`, 204);

  const patterns = (await call('GET', '/patterns', 200)).patterns as { patternId: string; typeId: string }[];
  for (const pattern of patterns.filter(theirs)) await call('DELETE', `/patterns/${pattern.patternId}`, 204);

  for (const type of types) await call('DELETE', `/types/${type.typeId}`, 204);
}

// Takes an account's own language away, the attribute `locale`, straight in cognito-local: the
// account is then as the seed made it, with no language of its own, and gets the installation's.
// For a seeded person whose language a journey set with setLanguageOf.
export async function clearLanguageOf(username: string): Promise<void> {
  await cognito.send(new AdminDeleteUserAttributesCommand({ UserPoolId: localPool().userPoolId, Username: username, UserAttributeNames: ['locale'] }));
}

// ── A calendar looked for everywhere ────────────────────────────────────────────────────────────

/**
 * Every item of the local tables `calendar` and `mail` whose partition key or sort key holds the
 * given text, or whose attribute `calendarId` is that text: one whole scan of each table, sorted
 * by the two keys. Given a calendar's identifier, it is everything the two tables hold of that
 * calendar, whatever the layout: the calendar's own partitions, its item in the list of the
 * calendars, the item of its name, the links' mirrors under the persons and the persons' booked
 * times in it. The proof that a deleted calendar left nothing behind.
 */
export async function itemsNaming(text: string): Promise<{ calendar: CalendarItem[]; mail: MailItem[] }> {
  const client = await localCalendar();
  const scan = async (table: string): Promise<CalendarItem[]> => {
    const items: CalendarItem[] = [];
    let startKey: Record<string, unknown> | undefined;
    do {
      const page = await client.send(
        new ScanCommand({
          TableName: table,
          FilterExpression: 'contains(PK, :text) OR contains(SK, :text) OR calendarId = :text',
          ExpressionAttributeValues: { ':text': text },
          ConsistentRead: true,
          ExclusiveStartKey: startKey,
        }),
      );
      items.push(...((page.Items ?? []) as CalendarItem[]));
      startKey = page.LastEvaluatedKey;
    } while (startKey);
    return items.sort((a, b) => (`${a.PK} ${a.SK}` < `${b.PK} ${b.SK}` ? -1 : 1));
  };
  return { calendar: await scan(CALENDAR_TABLE), mail: await scan(MAIL_TABLE) };
}

// Runs the retention once through `npm run local:lambda`, synchronously, as
// `npm run retention:run` does, and gives its result: by then every active calendar was gone
// through and what is old enough was deleted.
export async function runRetention(): Promise<Record<string, unknown>> {
  const res = await fetch(`http://127.0.0.1:${LAMBDA_PORT}/2015-03-31/functions/RetentionFunction/invocations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'retention' }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`The run of the retention answered ${res.status}: ${text}`);
  return JSON.parse(text) as Record<string, unknown>;
}

/** The event the starter of the daily mail is started with (backend/src/lib/mailerEvent.ts): no calendar. */
export type DailyStartEventInput = { kind: 'daily'; now?: string };

// Runs the starter of the daily mail once through `npm run local:lambda`, synchronously, as
// `npm run mail:daily` does, and gives its result: the mailer is then started for every active
// calendar, each in the background, so the mails may come after this returns.
export async function runDailyStarter(event: DailyStartEventInput): Promise<Record<string, unknown>> {
  const res = await fetch(`http://127.0.0.1:${LAMBDA_PORT}/2015-03-31/functions/DailyStarterFunction/invocations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(event),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`The run of the daily mail's starter answered ${res.status}: ${text}`);
  return JSON.parse(text) as Record<string, unknown>;
}
