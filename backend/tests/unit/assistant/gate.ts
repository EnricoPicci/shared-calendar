import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { INTERIM_CALENDAR_ID } from '../../../src/lib/interimCalendar';

// The table as the gate reads it (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), for the tests
// of the assistant's handlers: the one calendar the assistant works on, and the links of the people
// a test names. It answers the gate's two reads and nothing else: the item of the calendar,
// CALENDARS / <calendarId>, and a person's link to it, CAL#<calendarId>#LINK / <sub>.

export const CALENDAR_ID = INTERIM_CALENDAR_ID;
const AT = '2026-11-01T10:00:00.000Z';
const ROOT = { id: 'sub-root', role: 'superuser' };

type Key = { PK?: unknown; SK?: unknown };

export function gateFake() {
  const ddb = mockClient(DynamoDBDocumentClient);
  const links = new Map<string, Record<string, unknown>>();
  // The calendar's state, or null for a table that holds no calendar.
  let calendar: 'active' | 'deleting' | null = 'active';

  const read = (key: Key): Record<string, unknown> | undefined => {
    if (key.PK === 'CALENDARS' && key.SK === CALENDAR_ID && calendar !== null) {
      return { PK: 'CALENDARS', SK: CALENDAR_ID, name: 'Calendar 1', nameKey: 'calendar 1', state: calendar, administratorId: 'sub-admin', createdAt: AT, createdBy: ROOT };
    }
    return key.PK === `CAL#${CALENDAR_ID}#LINK` ? links.get(String(key.SK)) : undefined;
  };

  return {
    ddb,
    /** A table with the calendar, active, and no link; and the configuration the calendar's module reads. */
    reset() {
      vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
      vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
      ddb.reset();
      links.clear();
      calendar = 'active';
      ddb.on(GetCommand).callsFake((input: { Key: Key }) => ({ Item: read(input.Key) }));
    },
    /** A person's link to the calendar: accepted unless a test says otherwise. */
    link(sub: string, role: 'admin' | 'user', state: 'pending' | 'accepted' | 'declined' = 'accepted') {
      links.set(sub, {
        PK: `CAL#${CALENDAR_ID}#LINK`,
        SK: sub,
        calendarId: CALENDAR_ID,
        personId: sub,
        role,
        state,
        invitedAt: AT,
        invitedBy: ROOT,
        acceptedAt: state === 'accepted' ? AT : null,
        declinedAt: state === 'declined' ? AT : null,
      });
    },
    /** The calendar is being deleted, or (null) is not there at all. */
    calendarIs(state: 'active' | 'deleting' | null) {
      calendar = state;
    },
    /** Every read of the table fails. */
    fails() {
      ddb.on(GetCommand).rejects(new Error('DynamoDB is down'));
    },
    /** The keys the gate read, in order. */
    reads: () => ddb.commandCalls(GetCommand).map((call) => call.args[0].input.Key as Key),
  };
}

/** The identity the authorizer attaches to a request: the person's identifier and the token's groups, as a JSON text. */
export const tokenOf = (sub: string, groups: string[] = []): Record<string, string> => ({ sub, groups: JSON.stringify(groups) });
