import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { enterCalendar } from '../../../src/lib/access';
import {
  CALENDAR_ID,
  calendarKeyOf,
  callsPastTheGate,
  callsPastTheGateOf,
  gateReadsOf,
  keysRead,
  LINK_PARTITION,
  onlyTheGateOf,
  OTHER_CALENDAR_ID,
  partitionOf,
  partitionsSent,
  strayPartitions,
  stubAccess,
  stubAccessOf,
} from './accessFixtures';

// The fixtures of two calendars (./accessFixtures), played against the gate itself
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): bruno is the Administrator of the second
// calendar and carla a User of it; alice is a User of the first and nothing on the second.
const ddb = mockClient(DynamoDBDocumentClient);
// A client of the mocked table, for what a handler would send past the gate. It reaches no network.
const table = DynamoDBDocumentClient.from(new DynamoDBClient({ region: 'eu-west-1' }));
const caller = (who: string, groups: string[] = []) => ({ sub: `sub-${who}`, groups });
const roleOf = async (calendarId: string, who: string, groups: string[] = []) => {
  const entered = await enterCalendar(calendarId, caller(who, groups));
  return entered.ok ? entered.access.role : entered.response.statusCode;
};

beforeEach(() => {
  ddb.reset();
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  stubAccess(ddb);
  stubAccessOf(ddb, OTHER_CALENDAR_ID, { 'sub-bruno': { role: 'admin' }, 'sub-carla': { role: 'user' }, 'sub-dave': { role: 'user', state: 'pending' } });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the fixtures of a calendar given by its identifier', () => {
  it('each calendar answers its own people, and nobody of the other', async () => {
    expect(await roleOf(OTHER_CALENDAR_ID, 'bruno')).toBe('admin');
    expect(await roleOf(OTHER_CALENDAR_ID, 'carla')).toBe('user');
    expect(await roleOf(OTHER_CALENDAR_ID, 'dave')).toBe(404);
    expect(await roleOf(OTHER_CALENDAR_ID, 'alice')).toBe(404);
    expect(await roleOf(CALENDAR_ID, 'alice')).toBe('user');
    expect(await roleOf(CALENDAR_ID, 'bruno')).toBe(404);
    expect(await roleOf(OTHER_CALENDAR_ID, 'root', ['superuser'])).toBe('superuser');
  });

  it('the calendar is stored under its own identifier, the links in its own partition; null is a calendar that does not exist', async () => {
    expect((await table.send(new GetCommand({ TableName: 't', Key: calendarKeyOf(OTHER_CALENDAR_ID) }))).Item).toMatchObject({ PK: 'CALENDARS', SK: OTHER_CALENDAR_ID, state: 'active' });
    const listed = await table.send(new QueryCommand({ TableName: 't', ExpressionAttributeValues: { ':pk': partitionOf(OTHER_CALENDAR_ID, 'LINK') } }));
    expect(listed.Items!.map((item) => [item.PK, item.SK, item.calendarId])).toEqual([
      [`CAL#${OTHER_CALENDAR_ID}#LINK`, 'sub-bruno', OTHER_CALENDAR_ID],
      [`CAL#${OTHER_CALENDAR_ID}#LINK`, 'sub-carla', OTHER_CALENDAR_ID],
      [`CAL#${OTHER_CALENDAR_ID}#LINK`, 'sub-dave', OTHER_CALENDAR_ID],
    ]);
    expect(partitionOf(CALENDAR_ID, 'LINK')).toBe(LINK_PARTITION);

    stubAccessOf(ddb, OTHER_CALENDAR_ID, {}, null);
    expect(await roleOf(OTHER_CALENDAR_ID, 'bruno')).toBe(404);
    expect(await roleOf(CALENDAR_ID, 'alice')).toBe('user');
  });

  it('a request that stops at the gate of a calendar read its two keys and nothing else', async () => {
    await roleOf(OTHER_CALENDAR_ID, 'alice');
    expect(keysRead(ddb)).toEqual(gateReadsOf(OTHER_CALENDAR_ID, 'sub-alice'));
    expect(gateReadsOf(OTHER_CALENDAR_ID, 'sub-alice')).toEqual([{ PK: 'CALENDARS', SK: OTHER_CALENDAR_ID }, { PK: `CAL#${OTHER_CALENDAR_ID}#LINK`, SK: 'sub-alice' }]);
    expect(onlyTheGateOf(ddb, OTHER_CALENDAR_ID, 'sub-alice')).toBe(true);
    expect(onlyTheGateOf(ddb, CALENDAR_ID, 'sub-alice')).toBe(false);
    expect(onlyTheGateOf(ddb, OTHER_CALENDAR_ID, 'sub-bruno')).toBe(false);
    // Past the gate of the calendar asked there is nothing; the gate of the first calendar was not asked.
    expect(callsPastTheGateOf(ddb, OTHER_CALENDAR_ID)).toHaveLength(0);
    expect(callsPastTheGate(ddb)).toHaveLength(1);
    expect(callsPastTheGateOf(ddb, CALENDAR_ID)).toHaveLength(2);

    await table.send(new GetCommand({ TableName: 't', Key: { PK: partitionOf(OTHER_CALENDAR_ID, 'SETTINGS'), SK: 'SETTINGS' } }));
    expect(onlyTheGateOf(ddb, OTHER_CALENDAR_ID, 'sub-alice')).toBe(false);
    expect(callsPastTheGateOf(ddb, OTHER_CALENDAR_ID).map((call) => (call.args[0].input as { Key?: unknown }).Key)).toEqual([{ PK: `CAL#${OTHER_CALENDAR_ID}#SETTINGS`, SK: 'SETTINGS' }]);
  });

  it('the partitions a request sent, of a key, an item, a listing and a transaction; those outside a calendar are stray', async () => {
    ddb.on(PutCommand).resolves({});
    ddb.on(TransactWriteCommand).resolves({});
    await roleOf(OTHER_CALENDAR_ID, 'carla');
    await table.send(new QueryCommand({ TableName: 't', KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': partitionOf(OTHER_CALENDAR_ID, 'APPT') } }));
    await table.send(new PutCommand({ TableName: 't', Item: { PK: partitionOf(OTHER_CALENDAR_ID, 'TYPE'), SK: 'T1' } }));
    await table.send(
      new TransactWriteCommand({
        TransactItems: [{ Put: { TableName: 't', Item: { PK: partitionOf(OTHER_CALENDAR_ID, 'EVENT'), SK: 'E1' } } }, { Update: { TableName: 't', Key: { PK: partitionOf(OTHER_CALENDAR_ID, 'LOCK'), SK: 'LOCK' }, UpdateExpression: 'SET #v = :next' } }],
      }),
    );
    expect(partitionsSent(ddb)).toEqual(['CALENDARS', ...['LINK', 'APPT', 'TYPE', 'EVENT', 'LOCK'].map((kind) => `CAL#${OTHER_CALENDAR_ID}#${kind}`)]);
    expect(strayPartitions(ddb, OTHER_CALENDAR_ID)).toEqual([]);
    expect(strayPartitions(ddb, CALENDAR_ID)).toEqual(['LINK', 'APPT', 'TYPE', 'EVENT', 'LOCK'].map((kind) => `CAL#${OTHER_CALENDAR_ID}#${kind}`));
  });
});
