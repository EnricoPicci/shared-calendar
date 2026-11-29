import { GetCommand, QueryCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { AwsClientStub } from 'aws-sdk-client-mock';

// Shared by the handlers' tests: what the gate reads in the mocked table at every request
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), the calendar and then the caller's link to
// it, and the callers the tests play.

/** The one calendar every route works on: `INTERIM_CALENDAR_ID` of src/lib/interimCalendar.ts. */
export const CALENDAR_ID = '00000000000000000000000000';
export const CALENDAR_KEY = { PK: 'CALENDARS', SK: CALENDAR_ID };
export const LINK_PARTITION = `CAL#${CALENDAR_ID}#LINK`;
const LINKED_AT = '2026-11-01T08:00:00.000Z';

/** A link of a person to the calendar, as a test states it: accepted unless said otherwise. */
export type TestLink = { role: 'admin' | 'user'; state?: 'accepted' | 'pending' | 'declined' };

/**
 * The people of the calendar in every test that does not say otherwise: `sub-admin` its
 * Administrator, `sub-alice` and `sub-bob` its Users, `sub-pending` invited as a User and not yet
 * accepted. Anybody else has no link.
 */
export const LINKS: Record<string, TestLink> = {
  'sub-admin': { role: 'admin' },
  'sub-alice': { role: 'user' },
  'sub-bob': { role: 'user' },
  'sub-pending': { role: 'user', state: 'pending' },
};

/** The calendar's item as stored (CALENDARS / <calendarId>); `more` overrides, as `{ state: 'deleting' }`. */
export const calendarItem = (more: Record<string, unknown> = {}) => ({
  ...CALENDAR_KEY,
  name: 'Studio Rossi',
  nameKey: 'studio rossi',
  state: 'active',
  administratorId: 'sub-admin',
  createdAt: LINKED_AT,
  createdBy: { id: 'sub-root', role: 'superuser' },
  ...more,
});

/** A link's item as stored by calendar (CAL#<calendarId>#LINK / <personId>). */
export const linkItem = (personId: string, { role, state = 'accepted' }: TestLink) => ({
  PK: LINK_PARTITION,
  SK: personId,
  calendarId: CALENDAR_ID,
  personId,
  role,
  state,
  invitedAt: LINKED_AT,
  invitedBy: role === 'admin' ? { id: 'sub-root', role: 'superuser' } : { id: 'sub-admin', role: 'admin' },
  acceptedAt: state === 'accepted' ? LINKED_AT : null,
  declinedAt: state === 'declined' ? LINKED_AT : null,
});

type Table = AwsClientStub<DynamoDBDocumentClient>;

/**
 * Puts the calendar and its links in the mocked table: the read of the calendar, the read of each
 * person's link (nothing for a person not in `links`) and the listing of the links, which the
 * answers that name people read. `calendar` null: the calendar does not exist. A stub a test adds
 * afterwards for every `GetCommand` or every `QueryCommand` hides these: call it again after one.
 */
export function stubAccess(ddb: Table, links: Record<string, TestLink> = LINKS, calendar: Record<string, unknown> | null = calendarItem()): void {
  ddb.on(GetCommand, { Key: CALENDAR_KEY }).resolves(calendar ? { Item: calendar } : {});
  ddb.on(GetCommand, { Key: { PK: LINK_PARTITION } }).resolves({});
  const items = Object.entries(links)
    .map(([personId, link]) => linkItem(personId, link))
    .sort((a, b) => (a.SK < b.SK ? -1 : 1));
  for (const item of items) ddb.on(GetCommand, { Key: { PK: LINK_PARTITION, SK: item.SK } }).resolves({ Item: item });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': LINK_PARTITION } }).resolves({ Items: items });
}

/** Makes the gate's first read, the calendar's, fail: the handler answers 500 before anything else. */
export function failAccess(ddb: Table, err: Error = new Error('gate down')): void {
  ddb.on(GetCommand, { Key: CALENDAR_KEY }).rejects(err);
}

/** The gate's reads a request made, in order: the keys of the calendar and of the caller's link. */
export const accessReads = (ddb: Table) =>
  ddb
    .commandCalls(GetCommand)
    .map((call) => call.args[0].input.Key as { PK: string; SK: string })
    .filter((key) => key.PK === CALENDAR_KEY.PK || key.PK === LINK_PARTITION);

/** How many times the calendar's links were listed: once per answer that names people. */
export const linkListings = (ddb: Table) =>
  ddb.commandCalls(QueryCommand).filter((call) => call.args[0].input.ExpressionAttributeValues?.[':pk'] === LINK_PARTITION).length;

/** Every call of the mocked table but the gate's two reads: what the handler itself did. */
export const callsPastTheGate = (ddb: Table) =>
  ddb.calls().filter((call) => {
    const key = (call.args[0].input as { Key?: { PK?: string } }).Key;
    return !(call.args[0] instanceof GetCommand && (key?.PK === CALENDAR_KEY.PK || key?.PK === LINK_PARTITION));
  });

/**
 * The authorizer's context of a caller (src/lib/auth.ts): the identifier `sub-<who>` and the
 * token's groups: none unless given, but for `root`, the super-user. What anybody else is on the
 * calendar comes from `LINKS`.
 */
export const claimsOf = (who: string, groups: string[] = who === 'root' ? ['superuser'] : []) => ({ sub: `sub-${who}`, groups: JSON.stringify(groups) });

/** A super-user: in the group `superuser`, with no link to the calendar. */
export const SUPERUSER = claimsOf('root');
/** A person the calendar does not know: no link. */
export const STRANGER = claimsOf('nobody');
/** A person invited to the calendar who has not accepted. */
export const PENDING = claimsOf('pending');

/** The gate's answer to a caller with no access. */
export const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };

/** The links without one person's: somebody removed from the calendar. */
export const linksWithout = (personId: string, links: Record<string, TestLink> = LINKS): Record<string, TestLink> =>
  Object.fromEntries(Object.entries(links).filter(([id]) => id !== personId));
