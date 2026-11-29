import { GetCommand, QueryCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { AwsClientStub } from 'aws-sdk-client-mock';

// Shared by the handlers' tests: what the gate reads in the mocked table at every request
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1), the calendar of the route's path and then
// the caller's link to it, and the callers the tests play. The first part is about one calendar,
// `CALENDAR_ID`, with the people of `LINKS`; the last part is the same for a calendar given by
// its identifier, for the tests that play two calendars.

/**
 * The calendar the tests put in a route's path unless they say otherwise; the same identifier as
 * `INTERIM_CALENDAR_ID` of src/lib/interimCalendar.ts.
 */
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
  stubAccessOf(ddb, CALENDAR_ID, links, calendar);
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

/**
 * Every call of the mocked table but the gate's two reads on the calendar `CALENDAR_ID`: what the
 * handler itself did. For another calendar: `callsPastTheGateOf`.
 */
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

// A calendar given by its identifier: what the tests of two calendars need.

/** A second calendar's identifier, for the tests that put another calendar in the path. */
export const OTHER_CALENDAR_ID = '01M6DMBE008N3QKX5R2D7W9VT4';

/** A partition of a calendar, as src/lib/calendarKeys.ts builds it: `CAL#<calendarId>#<kind>`. */
export const partitionOf = (calendarId: string, kind: string) => `CAL#${calendarId}#${kind}`;

/** The key of a calendar's own item: CALENDARS / <calendarId>. */
export const calendarKeyOf = (calendarId: string) => ({ PK: 'CALENDARS', SK: calendarId });

/**
 * `stubAccess` for the calendar with this identifier: its item (`calendarItem` with that
 * identifier unless another is given, null for a calendar that does not exist), the read of each
 * person's link to it and the listing of its links. The calendars stubbed before stay as they are.
 */
export function stubAccessOf(
  ddb: Table,
  calendarId: string,
  links: Record<string, TestLink>,
  calendar: Record<string, unknown> | null = calendarItem({ SK: calendarId }),
): void {
  const partition = partitionOf(calendarId, 'LINK');
  ddb.on(GetCommand, { Key: calendarKeyOf(calendarId) }).resolves(calendar ? { Item: calendar } : {});
  ddb.on(GetCommand, { Key: { PK: partition } }).resolves({});
  const items = Object.entries(links)
    .map(([personId, link]) => ({ ...linkItem(personId, link), PK: partition, calendarId }))
    .sort((a, b) => (a.SK < b.SK ? -1 : 1));
  for (const item of items) ddb.on(GetCommand, { Key: { PK: partition, SK: item.SK } }).resolves({ Item: item });
  ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': partition } }).resolves({ Items: items });
}

/**
 * The keys of the gate's two reads on a calendar, in order, for a caller who is no super-user:
 * the calendar, then the caller's link to it. A super-user's gate reads the first alone.
 */
export const gateReadsOf = (calendarId: string, personId: string) => [calendarKeyOf(calendarId), { PK: partitionOf(calendarId, 'LINK'), SK: personId }];

/** The key of every call a request made, in order; a call that names no key gives undefined. */
export const keysRead = (ddb: Table) => ddb.calls().map((call) => (call.args[0].input as { Key?: { PK: string; SK: string } }).Key);

/**
 * Whether a request stopped at the gate of a calendar: it sent the table the gate's two reads on
 * that calendar, for that caller, and nothing else.
 */
export function onlyTheGateOf(ddb: Table, calendarId: string, personId: string): boolean {
  return JSON.stringify(keysRead(ddb)) === JSON.stringify(gateReadsOf(calendarId, personId));
}

/**
 * `callsPastTheGate` for the calendar with this identifier: every call of the mocked table but the
 * gate's two reads on that calendar, what the handler itself did.
 */
export const callsPastTheGateOf = (ddb: Table, calendarId: string) =>
  ddb.calls().filter((call) => {
    const key = (call.args[0].input as { Key?: { PK?: string; SK?: string } }).Key;
    const ofTheGate = (key?.PK === 'CALENDARS' && key.SK === calendarId) || key?.PK === partitionOf(calendarId, 'LINK');
    return !(call.args[0] instanceof GetCommand && ofTheGate);
  });

type Sent = { Key?: { PK?: unknown }; Item?: { PK?: unknown }; ExpressionAttributeValues?: Record<string, unknown> };

/**
 * The partition key of everything a request sent to the table, in order: of a key, of an item, of
 * a listing, and of each item of a transaction.
 */
export const partitionsSent = (ddb: Table): string[] =>
  ddb
    .calls()
    .flatMap((call) => {
      const input = call.args[0].input as unknown as Sent & { TransactItems?: Record<string, Sent>[] };
      return [input, ...(input.TransactItems ?? []).flatMap((item) => Object.values(item))];
    })
    .flatMap((sent) => [sent.Key?.PK, sent.Item?.PK, sent.ExpressionAttributeValues?.[':pk']])
    .filter((pk): pk is string => typeof pk === 'string');

/**
 * The partitions a request touched that belong neither to this calendar nor to the list of the
 * calendars: empty when the request stayed inside the calendar.
 */
export const strayPartitions = (ddb: Table, calendarId: string): string[] =>
  partitionsSent(ddb).filter((pk) => pk !== 'CALENDARS' && !pk.startsWith(partitionOf(calendarId, '')));
