import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';

// The table as the assistant's handlers read it (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1
// and 11.1), for their tests: calendars, and the links of the people a test names. It answers the
// reads of a person's links (the partition PERSON#<sub>#LINK), of a calendar's item
// (CALENDARS / <calendarId>) and of a person's link to a calendar (CAL#<calendarId>#LINK / <sub>),
// and nothing else.

/** The calendar every test starts with, and a second one for the tests of a person who has two. */
export const CALENDAR_ID = '00000000000000000000000000';
export const OTHER_CALENDAR_ID = '00000000000000000000000001';
/** The names of the two calendars. */
export const CALENDAR_NAMES: Record<string, string> = { [CALENDAR_ID]: 'Studio Ada', [OTHER_CALENDAR_ID]: 'Studio Bruno' };
const AT = '2026-11-01T10:00:00.000Z';
const ROOT = { id: 'sub-root', role: 'superuser' };

type Key = { PK?: unknown; SK?: unknown };
type Item = Record<string, unknown>;

export function gateFake() {
  const ddb = mockClient(DynamoDBDocumentClient);
  // The links, each under its calendar and its person.
  const links = new Map<string, Item>();
  // The state of each calendar; a calendar that is not there has none.
  const calendars = new Map<string, 'active' | 'deleting'>();

  const read = (key: Key): Item | undefined => {
    if (key.PK === 'CALENDARS') {
      const state = calendars.get(String(key.SK));
      const name = CALENDAR_NAMES[String(key.SK)] ?? 'Studio';
      return state && { PK: 'CALENDARS', SK: key.SK, name, nameKey: name.toLowerCase(), state, administratorId: 'sub-admin', createdAt: AT, createdBy: ROOT };
    }
    const [, calendarId] = /^CAL#(.+)#LINK$/.exec(String(key.PK)) ?? [];
    return calendarId === undefined ? undefined : links.get(`${calendarId} ${String(key.SK)}`);
  };
  const query = (partition: unknown): Item[] => {
    const [, sub] = /^PERSON#(.+)#LINK$/.exec(String(partition)) ?? [];
    return [...links.values()].filter((link) => link.personId === sub);
  };

  return {
    ddb,
    /** A table with the two calendars, active, and no link; and the configuration the calendar's module reads. */
    reset() {
      vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
      vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
      ddb.reset();
      links.clear();
      calendars.clear();
      calendars.set(CALENDAR_ID, 'active');
      calendars.set(OTHER_CALENDAR_ID, 'active');
      ddb.on(GetCommand).callsFake((input: { Key: Key }) => ({ Item: read(input.Key) }));
      ddb.on(QueryCommand).callsFake((input: { ExpressionAttributeValues: Record<string, unknown> }) => ({ Items: query(input.ExpressionAttributeValues[':pk']) }));
    },
    /** A person's link to a calendar, the first unless named: accepted unless a test says otherwise. */
    link(sub: string, role: 'admin' | 'user', state: 'pending' | 'accepted' | 'declined' = 'accepted', calendarId = CALENDAR_ID) {
      links.set(`${calendarId} ${sub}`, {
        calendarId,
        personId: sub,
        role,
        state,
        invitedAt: AT,
        invitedBy: ROOT,
        acceptedAt: state === 'accepted' ? AT : null,
        declinedAt: state === 'declined' ? AT : null,
      });
    },
    /** A calendar, the first unless named, is being deleted, or (null) is not there at all. */
    calendarIs(state: 'active' | 'deleting' | null, calendarId = CALENDAR_ID) {
      if (state === null) calendars.delete(calendarId);
      else calendars.set(calendarId, state);
    },
    /** Every read of the table fails. */
    fails() {
      ddb.on(GetCommand).rejects(new Error('DynamoDB is down'));
      ddb.on(QueryCommand).rejects(new Error('DynamoDB is down'));
    },
    /** The number of reads of the table, of any kind. */
    reads: () => ddb.commandCalls(GetCommand).length + ddb.commandCalls(QueryCommand).length,
  };
}

/** The identity the authorizer attaches to a request: the person's identifier and the token's groups, as a JSON text. */
export const tokenOf = (sub: string, groups: string[] = []): Record<string, string> => ({ sub, groups: JSON.stringify(groups) });
