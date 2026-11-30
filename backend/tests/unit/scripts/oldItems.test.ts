import { DeleteCommand, DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';

// The operator's command that deletes the items of the one-calendar layout
// (scripts/old-items.mjs, docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.7): its list of old keys
// never reaches a key of the new layout, and it finds, counts and deletes the old items only.
const SCRIPT = new URL('../../../scripts/old-items.mjs', import.meta.url).href;

type Entry = { table: string; kind: string; pk?: string; pkPrefix?: string; sk?: string };
type Found = { table: string; tableName: string; kind: string; key: { PK: string; SK: string } };
type Script = {
  OLD_ITEMS: Entry[];
  unsafeKinds: (list?: Entry[]) => string[];
  kindOf: (table: string, pk: string, sk: string) => string | undefined;
  findAll: (client: DynamoDBDocumentClient, calendarTable: string, mailTable: string) => Promise<Found[]>;
  report: (found: Found[]) => string[];
  deleteAll: (client: DynamoDBDocumentClient, found: Found[]) => Promise<void>;
};
const script = (await import(SCRIPT)) as Script;

describe('the list of old keys', () => {
  it('cannot match a key of the new layout', () => {
    expect(script.unsafeKinds()).toEqual([]);
  });

  it('is refused when an entry could match the calendars, a name, a calendar or a person', () => {
    const risky: Entry[] = [
      { table: 'calendar', kind: 'a', pk: 'CALENDARS' },
      { table: 'calendar', kind: 'b', pkPrefix: 'CAL' },
      { table: 'calendar', kind: 'c', pk: 'PERSON#x#BUSY' },
      { table: 'calendar', kind: 'd', pkPrefix: 'CALNAME#ab' },
      { table: 'calendar', kind: 'e', pk: 'APPT' },
    ];
    expect(script.unsafeKinds(risky)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('names every kind of the old layout', () => {
    expect(script.OLD_ITEMS.map((e) => `${e.table} ${e.kind}`)).toEqual([
      'calendar LOCK', 'calendar SETTINGS', 'calendar TYPE', 'calendar PATTERN', 'calendar OVERRIDE', 'calendar WINDOW',
      'calendar APPT', 'calendar EVENT', 'calendar APPTID#…', 'calendar DELETEDUSER#…', 'mail SETTINGS of the daily mail',
    ]);
  });
});

describe('an item of the tables', () => {
  it.each([
    ['calendar', 'LOCK', 'LOCK', 'LOCK'],
    ['calendar', 'APPT', '2026-11-30T08:00:00.000Z#01J', 'APPT'],
    ['calendar', 'APPTID#01J', 'APPTID', 'APPTID#…'],
    ['calendar', 'DELETEDUSER#abc', 'DELETEDUSER', 'DELETEDUSER#…'],
    ['mail', 'SETTINGS', 'SETTINGS', 'SETTINGS of the daily mail'],
  ])('%s %s / %s is old', (table, pk, sk, kind) => {
    expect(script.kindOf(table, pk, sk)).toBe(kind);
  });

  it.each([
    ['calendar', 'CALENDARS', 'cal-1'],
    ['calendar', 'CALNAME#studio', 'CALNAME'],
    ['calendar', 'CAL#cal-1#APPT', '2026-11-30T08:00:00.000Z#01J'],
    ['calendar', 'CAL#cal-1#SETTINGS', 'SETTINGS'],
    ['calendar', 'PERSON#p-1#LINK', 'cal-1'],
    ['calendar', 'APPTID#', 'APPTID'],
    ['calendar', 'LOCK', 'other'],
    ['mail', 'CAL#cal-1#SETTINGS', 'SETTINGS'],
    ['mail', 'QUOTA#p-1', '2026-11-30'],
    ['mail', 'DAILY', '2026-11-30'],
    ['mail', 'APPT', 'x'],
  ])('%s %s / %s is left alone', (table, pk, sk) => {
    expect(script.kindOf(table, pk, sk)).toBeUndefined();
  });
});

describe('the count and the deletion', () => {
  it('scans both tables page by page, counts by kind and deletes only the old items', async () => {
    const ddb = mockClient(DynamoDBDocumentClient);
    ddb
      .on(ScanCommand, { TableName: 'cal' })
      .resolvesOnce({ Items: [{ PK: 'APPT', SK: 's1' }, { PK: 'CAL#c#APPT', SK: 's1' }], LastEvaluatedKey: { PK: 'x', SK: 'y' } })
      .resolvesOnce({ Items: [{ PK: 'APPTID#1', SK: 'APPTID' }, { PK: 'SETTINGS', SK: 'SETTINGS' }] });
    ddb.on(ScanCommand, { TableName: 'mail' }).resolves({ Items: [{ PK: 'SETTINGS', SK: 'SETTINGS' }, { PK: 'DAILY', SK: 'd' }] });
    ddb.on(DeleteCommand).resolves({});
    const client = DynamoDBDocumentClient.from(new (await import('@aws-sdk/client-dynamodb')).DynamoDBClient({}));

    const found = await script.findAll(client, 'cal', 'mail');
    const lines = script.report(found);
    expect(lines.at(-1)).toBe('total 4');
    expect(lines.find((l) => l.startsWith('calendar SETTINGS'))).toMatch(/ 1$/);
    expect(lines.find((l) => l.startsWith('mail'))).toMatch(/ 1$/);
    expect(lines.join('\n')).not.toMatch(/APPTID#1|s1/);

    await script.deleteAll(client, found);
    expect(ddb.commandCalls(DeleteCommand).map((c) => `${c.args[0].input.TableName} ${String(c.args[0].input.Key?.PK)}`)).toEqual([
      'cal APPT', 'cal APPTID#1', 'cal SETTINGS', 'mail SETTINGS',
    ]);
    ddb.restore();
  });
});
