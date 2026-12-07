import { AdminGetUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { PersonNotFoundError } from '../../../src/lib/cognito';
import { assistantPerson, readMe, widestRole } from '../../../src/lib/me';
import { ADA, BOB, calendarItem, directory, linkItems, LINK_TIMES, ROOT, USER_POOL } from '../handlers/personFixtures';
import { tableFake } from './tableFake';

// The person as the routes under /me answer them (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2).
const table = tableFake();
const people = directory();

const STUDIO = '01M6DMBE008N3QKX5R2D7W9VT4';
const ATELIER = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const BOTTEGA = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const CLOSING = '01M70P0000Q7R2C9T5XH3KD8MV';
const GONE = '01M70Q0000Q7R2C9T5XH3KD8MV';
const DETAILS = { givenName: 'Ada', familyName: 'Verdi', address: 'Piazza Duomo 1\n20100 Milano' };
const ada = { sub: ADA, groups: [] };

const seed = (...items: Record<string, unknown>[]) => items.forEach((item) => table.put(item));

beforeEach(() => {
  table.reset();
  people.reset();
  people.add(ADA, 'ada@example.com', DETAILS);
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('readMe', () => {
  it('a person with no link: the identifier, the address, the three details, no calendar and no invitation', async () => {
    await expect(readMe(ada)).resolves.toEqual({ id: ADA, email: 'ada@example.com', ...DETAILS, superuser: false, calendars: [], invitations: [], assistantPayer: null });
    expect(people.cognito.commandCalls(AdminGetUserCommand).map((call) => call.args[0].input)).toEqual([{ UserPoolId: USER_POOL, Username: ADA }]);
  });

  it('answers null for each detail not typed yet, and no language', async () => {
    people.add(ADA, 'ada@example.com', { locale: 'it' });
    await expect(readMe(ada)).resolves.toEqual({ id: ADA, email: 'ada@example.com', givenName: null, familyName: null, address: null, superuser: false, calendars: [], invitations: [], assistantPayer: null });
  });

  it('the accepted links are calendars, the pending ones invitations; a declined link is in neither', async () => {
    seed(
      calendarItem(STUDIO, 'Studio', BOB),
      calendarItem(ATELIER, 'Atelier', ADA),
      calendarItem(BOTTEGA, 'Bottega', BOB),
      calendarItem(GONE, 'Declined', BOB),
      ...linkItems(STUDIO, ADA, 'user', 'accepted'),
      ...linkItems(ATELIER, ADA, 'admin', 'accepted'),
      ...linkItems(BOTTEGA, ADA, 'user', 'pending'),
      ...linkItems(GONE, ADA, 'user', 'declined'),
    );
    const me = await readMe(ada);
    expect(me.calendars).toEqual([
      { calendarId: ATELIER, name: 'Atelier', role: 'admin', assistant: true, assistantOwnKey: false },
      { calendarId: STUDIO, name: 'Studio', role: 'user', assistant: true, assistantOwnKey: false },
    ]);
    expect(me.invitations).toEqual([{ calendarId: BOTTEGA, name: 'Bottega', role: 'user', invitedAt: LINK_TIMES.invitedAt }]);
  });

  it('reads the links of the caller alone, and never the calendar of a declined link', async () => {
    seed(
      calendarItem(STUDIO, 'Studio', BOB),
      calendarItem(GONE, 'Declined', BOB),
      ...linkItems(STUDIO, ADA, 'user', 'accepted'),
      ...linkItems(GONE, ADA, 'user', 'declined'),
      ...linkItems(BOTTEGA, BOB, 'admin', 'accepted'),
    );
    const me = await readMe(ada);
    expect(me.calendars.map((calendar) => calendar.calendarId)).toEqual([STUDIO]);
    expect(table.ddb.commandCalls(QueryCommand).map((call) => call.args[0].input.ExpressionAttributeValues![':pk'])).toEqual([`PERSON#${ADA}#LINK`]);
    expect(table.ddb.calls()).toHaveLength(2);
  });

  it('each list is sorted by the calendar name without case, then by the identifier', async () => {
    seed(
      calendarItem(STUDIO, 'studio', BOB),
      calendarItem(ATELIER, 'Zeta', BOB),
      calendarItem(BOTTEGA, 'Bottega', BOB),
      calendarItem(CLOSING, 'bottega', BOB),
      calendarItem(GONE, 'Atelier', BOB),
      ...[STUDIO, ATELIER, BOTTEGA, CLOSING, GONE].flatMap((calendarId) => linkItems(calendarId, ADA, 'user', 'accepted')),
    );
    // BOTTEGA and CLOSING share a name without case: the smaller identifier first.
    expect((await readMe(ada)).calendars.map((calendar) => calendar.calendarId)).toEqual([GONE, BOTTEGA, CLOSING, STUDIO, ATELIER]);

    table.reset();
    seed(
      calendarItem(STUDIO, 'studio', BOB),
      calendarItem(BOTTEGA, 'Bottega', BOB),
      calendarItem(CLOSING, 'BOTTEGA', BOB),
      ...[STUDIO, CLOSING, BOTTEGA].flatMap((calendarId) => linkItems(calendarId, ADA, 'user', 'pending')),
    );
    expect((await readMe(ada)).invitations.map((invitation) => invitation.calendarId)).toEqual([BOTTEGA, CLOSING, STUDIO]);
  });

  it('each calendar says whether it has the assistant, a key of its own or the platform\'s allowed, and whether the key is its own; nothing else of the key', async () => {
    const key = { endsWith: 'wxyz', setAt: LINK_TIMES.invitedAt, setBy: { id: BOB, role: 'admin' }, responsibleAt: LINK_TIMES.invitedAt };
    seed(
      { ...calendarItem(STUDIO, 'Studio', BOB), globalKeyAllowed: false },
      { ...calendarItem(ATELIER, 'Atelier', BOB), globalKeyAllowed: false, assistantKey: key },
      { ...calendarItem(BOTTEGA, 'Bottega', BOB), globalKeyAllowed: true },
      ...linkItems(STUDIO, ADA, 'user', 'accepted'),
      ...linkItems(ATELIER, ADA, 'user', 'accepted'),
      ...linkItems(BOTTEGA, ADA, 'user', 'accepted'),
    );
    const me = await readMe(ada);
    expect(me.calendars).toEqual([
      { calendarId: ATELIER, name: 'Atelier', role: 'user', assistant: true, assistantOwnKey: true },
      { calendarId: BOTTEGA, name: 'Bottega', role: 'user', assistant: true, assistantOwnKey: false },
      { calendarId: STUDIO, name: 'Studio', role: 'user', assistant: false, assistantOwnKey: false },
    ]);
    expect(JSON.stringify(me)).not.toContain('wxyz');
  });

  it('the calendar that pays outside a calendar is the one joined first among those that have the assistant, whatever the names; none when none has it', async () => {
    seed(
      { ...calendarItem(ATELIER, 'Atelier', BOB), globalKeyAllowed: true },
      { ...calendarItem(BOTTEGA, 'Bottega', BOB), globalKeyAllowed: false },
      { ...calendarItem(STUDIO, 'Studio', BOB), globalKeyAllowed: true },
      ...linkItems(ATELIER, ADA, 'user', 'accepted').map((item) => ({ ...item, acceptedAt: '2026-11-03T10:00:00.000Z' })),
      ...linkItems(BOTTEGA, ADA, 'user', 'accepted').map((item) => ({ ...item, acceptedAt: '2026-11-01T10:00:00.000Z' })),
      ...linkItems(STUDIO, ADA, 'user', 'accepted').map((item) => ({ ...item, acceptedAt: '2026-11-02T10:00:00.000Z' })),
    );
    // Bottega was joined first and has no assistant: Studio, joined next, pays.
    await expect(readMe(ada)).resolves.toMatchObject({ assistantPayer: STUDIO });
    seed({ ...calendarItem(STUDIO, 'Studio', BOB), globalKeyAllowed: false }, { ...calendarItem(ATELIER, 'Atelier', BOB), globalKeyAllowed: false });
    await expect(readMe(ada)).resolves.toMatchObject({ assistantPayer: null });
  });

  it('a link whose calendar is missing or being deleted is left out', async () => {
    seed(
      calendarItem(STUDIO, 'Studio', BOB),
      calendarItem(CLOSING, 'Closing', BOB, 'deleting'),
      calendarItem(BOTTEGA, 'Bottega', BOB, 'deleting'),
      ...linkItems(STUDIO, ADA, 'user', 'accepted'),
      ...linkItems(CLOSING, ADA, 'user', 'accepted'),
      ...linkItems(BOTTEGA, ADA, 'user', 'pending'),
      ...linkItems(GONE, ADA, 'user', 'pending'),
    );
    const me = await readMe(ada);
    expect(me.calendars).toEqual([{ calendarId: STUDIO, name: 'Studio', role: 'user', assistant: true, assistantOwnKey: false }]);
    expect(me.invitations).toEqual([]);
  });

  it('a super-user: superuser true, both lists empty, no link read', async () => {
    people.add(ROOT, 'root@example.com');
    seed(calendarItem(STUDIO, 'Studio', BOB), ...linkItems(STUDIO, ROOT, 'user', 'accepted'));
    await expect(readMe({ sub: ROOT, groups: ['superuser'] })).resolves.toEqual({
      id: ROOT,
      email: 'root@example.com',
      givenName: null,
      familyName: null,
      address: null,
      superuser: true,
      calendars: [],
      invitations: [],
      assistantPayer: null,
    });
    expect(table.ddb.calls()).toHaveLength(0);
  });

  it('throws PersonNotFoundError for an account that is gone, and any other failure as it is', async () => {
    people.reset();
    await expect(readMe(ada)).rejects.toBeInstanceOf(PersonNotFoundError);

    people.add(ADA, 'ada@example.com');
    table.ddb.on(QueryCommand).rejects(new Error('down'));
    await expect(readMe(ada)).rejects.toThrow('down');
  });
});

// Test names: the section number is that of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('widestRole (11.1)', () => {
  it('a person with no link, and a User of every calendar they have: user', async () => {
    await expect(widestRole(ada)).resolves.toBe('user');
    seed(calendarItem(STUDIO, 'Studio', BOB), calendarItem(BOTTEGA, 'Bottega', BOB), ...linkItems(STUDIO, ADA, 'user', 'accepted'), ...linkItems(BOTTEGA, ADA, 'user', 'accepted'));
    await expect(widestRole(ada)).resolves.toBe('user');
  });

  it('the Administrator of one calendar among several: admin', async () => {
    seed(calendarItem(STUDIO, 'Studio', BOB), calendarItem(ATELIER, 'Atelier', ADA), ...linkItems(STUDIO, ADA, 'user', 'accepted'), ...linkItems(ATELIER, ADA, 'admin', 'accepted'));
    await expect(widestRole(ada)).resolves.toBe('admin');
  });

  it('an invitation as Administrator that waits or was declined, and a calendar being deleted or gone, give nothing: user', async () => {
    seed(
      calendarItem(STUDIO, 'Studio', ADA),
      calendarItem(BOTTEGA, 'Bottega', ADA),
      calendarItem(CLOSING, 'Closing', ADA, 'deleting'),
      ...linkItems(STUDIO, ADA, 'admin', 'pending'),
      ...linkItems(BOTTEGA, ADA, 'admin', 'declined'),
      ...linkItems(CLOSING, ADA, 'admin', 'accepted'),
      ...linkItems(GONE, ADA, 'admin', 'accepted'),
    );
    await expect(widestRole(ada)).resolves.toBe('user');
  });

  it('a super-user: admin, with nothing read, of the table or of the account', async () => {
    await expect(widestRole({ sub: ROOT, groups: ['superuser'] })).resolves.toBe('admin');
    expect(table.ddb.calls()).toHaveLength(0);
    expect(people.cognito.commandCalls(AdminGetUserCommand)).toHaveLength(0);
  });

  it('never reads the account, and a failure of the table is thrown as it is', async () => {
    await widestRole(ada);
    expect(people.cognito.commandCalls(AdminGetUserCommand)).toHaveLength(0);
    table.ddb.on(QueryCommand).rejects(new Error('down'));
    await expect(widestRole(ada)).rejects.toThrow('down');
  });
});

// Test names: the section number is that of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('assistantPerson: the role and the calendars that may pay (4.1)', () => {
  // A link accepted at the instant given.
  const joinedAt = (calendarId: string, role: 'admin' | 'user', acceptedAt: string) => linkItems(calendarId, ADA, role, 'accepted').map((item) => ({ ...item, acceptedAt }));
  const KEY = { endsWith: 'wxyz', setAt: '2026-12-01T09:00:00.000Z', setBy: { id: BOB, role: 'admin' }, responsibleAt: '2026-12-01T08:59:00.000Z' };

  it('gives the calendars the person joined, the one joined first coming first, each with its switch and whether it has a key, never the key', async () => {
    seed(
      { ...calendarItem(STUDIO, 'Studio', BOB), globalKeyAllowed: false, assistantKey: KEY },
      { ...calendarItem(ATELIER, 'Atelier', ADA), globalKeyAllowed: false },
      calendarItem(BOTTEGA, 'Bottega', BOB),
      ...joinedAt(STUDIO, 'user', '2026-11-03T10:00:00.000Z'),
      ...joinedAt(ATELIER, 'admin', '2026-11-01T10:00:00.000Z'),
      ...joinedAt(BOTTEGA, 'user', '2026-11-02T10:00:00.000Z'),
    );

    const person = await assistantPerson(ada);

    expect(person).toEqual({
      role: 'admin',
      payers: [
        { calendarId: ATELIER, acceptedAt: '2026-11-01T10:00:00.000Z', ownKey: null, globalKeyAllowed: false },
        // A calendar whose item says nothing of the switch may use the platform's key.
        { calendarId: BOTTEGA, acceptedAt: '2026-11-02T10:00:00.000Z', ownKey: null, globalKeyAllowed: true },
        { calendarId: STUDIO, acceptedAt: '2026-11-03T10:00:00.000Z', ownKey: { setAt: KEY.setAt }, globalKeyAllowed: false },
      ],
    });
    expect(JSON.stringify(person)).not.toContain('wxyz');
  });

  it('two calendars joined at the same instant come in the order of their identifiers, and a link with no instant first', async () => {
    seed(calendarItem(STUDIO, 'Studio', BOB), calendarItem(ATELIER, 'Atelier', BOB), calendarItem(BOTTEGA, 'Bottega', BOB), ...linkItems(BOTTEGA, ADA, 'user', 'accepted'), ...linkItems(ATELIER, ADA, 'user', 'accepted'), ...linkItems(STUDIO, ADA, 'user', 'accepted').map(({ acceptedAt: _none, ...item }) => item));

    const { role, payers } = await assistantPerson(ada);

    expect(role).toBe('user');
    expect(payers.map((payer) => [payer.calendarId, payer.acceptedAt])).toEqual([[STUDIO, ''], [ATELIER, LINK_TIMES.acceptedAt], [BOTTEGA, LINK_TIMES.acceptedAt]]);
  });

  it('an invitation that waits or was declined, and a calendar being deleted or gone, are no calendar of the person', async () => {
    seed(
      calendarItem(STUDIO, 'Studio', ADA),
      calendarItem(BOTTEGA, 'Bottega', ADA),
      calendarItem(CLOSING, 'Closing', ADA, 'deleting'),
      ...linkItems(STUDIO, ADA, 'admin', 'pending'),
      ...linkItems(BOTTEGA, ADA, 'admin', 'declined'),
      ...linkItems(CLOSING, ADA, 'admin', 'accepted'),
      ...linkItems(GONE, ADA, 'admin', 'accepted'),
    );
    await expect(assistantPerson(ada)).resolves.toEqual({ role: 'user', payers: [] });
  });

  it('a super-user: admin and no calendar, with nothing read, of the table or of the account', async () => {
    await expect(assistantPerson({ sub: ROOT, groups: ['superuser'] })).resolves.toEqual({ role: 'admin', payers: [] });
    expect(table.ddb.calls()).toHaveLength(0);
    expect(people.cognito.commandCalls(AdminGetUserCommand)).toHaveLength(0);
  });

  it('never reads the account, and a failure of the table is thrown as it is', async () => {
    await assistantPerson(ada);
    expect(people.cognito.commandCalls(AdminGetUserCommand)).toHaveLength(0);
    table.ddb.on(QueryCommand).rejects(new Error('down'));
    await expect(assistantPerson(ada)).rejects.toThrow('down');
  });
});
