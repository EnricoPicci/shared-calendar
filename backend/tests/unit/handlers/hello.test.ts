import { AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/hello';
import { ADA, directory, eventOf, logCapture, ROOT, USER_POOL } from './personFixtures';

// POST /hello (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.4).
const ddb = mockClient(DynamoDBDocumentClient);
const people = directory();
const log = logCapture();

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;
const ROUTE = 'POST /hello';
const person = eventOf(ROUTE, { sub: ADA });
const superuser = eventOf(ROUTE, { sub: ROOT, groups: ['superuser'] });

beforeEach(() => {
  ddb.reset();
  ddb.on(PutCommand).resolves({});
  people.reset();
  people.add(ADA, 'ada@example.com', { givenName: 'Ada', familyName: 'Rossi', address: 'Via Roma 1' });
  vi.stubEnv('MESSAGES_TABLE', 'hello-messages-test');
  log.start();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;

describe('hello handler', () => {
  it('answers a person by their first name, read in Cognito by the identifier of the token', async () => {
    const response = await handler(person);
    expect(response.statusCode).toBe(201);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    const result = body(response);
    expect(result).toEqual({ messageId: expect.stringMatching(ULID), role: 'person', message: 'Hello World, I am Ada', createdAt: expect.any(String) });
    expect(new Date(result.createdAt as string).toISOString()).toBe(result.createdAt);
    expect(people.cognito.commandCalls(AdminGetUserCommand)[0]!.args[0].input).toEqual({ UserPoolId: USER_POOL, Username: ADA });
  });

  it('answers "a new person" while the account holds no first name', async () => {
    people.add(ADA, 'ada@example.com');
    expect(body(await handler(person))).toMatchObject({ role: 'person', message: 'Hello World, I am a new person' });
  });

  it('answers a super-user as the super-user, reading no account', async () => {
    expect(body(await handler(superuser))).toMatchObject({ role: 'superuser', message: 'Hello World, the super-user is speaking' });
    expect(people.cognito.calls()).toHaveLength(0);
  });

  it('is open to every valid token: a group of another kind changes nothing', async () => {
    expect(body(await handler(eventOf(ROUTE, { sub: ADA, groups: ['admin', 'user'] })))).toMatchObject({ role: 'person', message: 'Hello World, I am Ada' });
  });

  it('stores exactly the item it returns, with the identifier and no name of its own', async () => {
    const { messageId, createdAt } = body(await handler(person));
    const calls = ddb.commandCalls(PutCommand);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.args[0].input).toEqual({
      TableName: 'hello-messages-test',
      Item: { messageId, userId: ADA, role: 'person', message: 'Hello World, I am Ada', createdAt, expiresAt: expect.any(Number) },
    });
  });

  it('stores with the message the moment a week after it was written, in seconds, at which the table deletes it', async () => {
    const { createdAt } = body(await handler(person));
    const stored = ddb.commandCalls(PutCommand)[0]!.args[0].input.Item!;
    expect(stored.expiresAt).toBe(Math.floor(new Date(createdAt as string).getTime() / 1000) + 7 * 24 * 60 * 60);
    // The answer says nothing of it.
    expect(body(await handler(person))).not.toHaveProperty('expiresAt');
  });

  it('gives every message a new id', async () => {
    const first = body(await handler(person));
    const second = body(await handler(person));
    expect(first.messageId).not.toBe(second.messageId);
  });

  it('answers 401 and stores nothing without an authorizer context', async () => {
    const response = await handler(eventOf(ROUTE));
    expect(response.statusCode).toBe(401);
    expect(body(response).error).toBe('unauthorized');
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });

  it('answers 404 user_not_found and stores nothing for an account that is gone while its token lives', async () => {
    people.reset();
    const response = await handler(person);
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'user_not_found', message: 'No account with this identifier' });
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });

  it('answers 500 when Cognito fails, storing nothing', async () => {
    people.cognito.on(AdminGetUserCommand).rejects(new Error('boom'));
    const response = await handler(person);
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the details' });
    expect(ddb.commandCalls(PutCommand)).toHaveLength(0);
  });

  it('answers 500 with a generic body when DynamoDB fails', async () => {
    ddb.on(PutCommand).rejects(new Error('ProvisionedThroughputExceededException: secret detail'));
    const response = await handler(person);
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not store the message' });
  });
});

describe('hello handler logging', () => {
  it('writes one info line with the identifier and the role, never the name', async () => {
    await handler(person);
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'req-1', route: ROUTE, userId: ADA, role: 'person', outcome: 'created', status: 201, durationMs: expect.any(Number) },
    ]);
    for (const secret of ['Ada', 'Rossi', 'example.com']) expect(log.text()).not.toContain(secret);
  });

  it('logs a super-user as such', async () => {
    await handler(superuser);
    expect(log.lines()).toEqual([expect.objectContaining({ userId: ROOT, role: 'superuser', outcome: 'created' })]);
  });

  it('logs an unauthorized call without an identifier', async () => {
    await handler(eventOf(ROUTE));
    const [line] = log.lines();
    expect(line).toEqual(expect.objectContaining({ level: 'info', outcome: 'unauthorized', status: 401 }));
    expect(line).not.toHaveProperty('userId');
  });

  it('logs a DynamoDB failure at error level with the reason', async () => {
    ddb.on(PutCommand).rejects(new Error('ProvisionedThroughputExceededException'));
    await handler(person);
    expect(log.lines()).toEqual([
      expect.objectContaining({ level: 'error', userId: ADA, outcome: 'error', status: 500, reason: { name: 'Error', message: 'ProvisionedThroughputExceededException' } }),
    ]);
  });
});
