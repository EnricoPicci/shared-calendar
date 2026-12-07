import { tableFake } from './tableFake';

// Calendars and links (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 3.2 and 10.2), against a table
// in memory whose transactions are all or nothing.
type CalendarDb = typeof import('../../../src/lib/calendarDb');
let db: CalendarDb;

const table = tableFake();
const A = '01M6DMBE008N3QKX5R2D7W9VT4';
const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const ADA = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const CARL = '33333333-3333-4333-8333-333333333333';
const ROOT = { id: '99999999-9999-4999-8999-999999999999', role: 'superuser' } as const;
const NOW = '2026-11-29T09:00:00.000Z';
const LATER = '2026-11-29T10:00:00.000Z';

beforeEach(async () => {
  table.reset();
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.resetModules();
  db = await import('../../../src/lib/calendarDb');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const makeA = () => db.createCalendar({ calendarId: A, name: 'Studio Rossi', administratorId: ADA, by: ROOT }, NOW);
const adminOf = (calendarId: string) => ({ id: ADA, role: 'admin' as const, calendarId });

// The two items of one link, as stored: by calendar and by person.
const stored = (calendarId: string, personId: string) => [table.get(`CAL#${calendarId}#LINK`, personId), table.get(`PERSON#${personId}#LINK`, calendarId)];
const withoutKeys = (item: Record<string, unknown> | undefined) => {
  if (!item) return undefined;
  return Object.fromEntries(Object.entries(item).filter(([name]) => name !== 'PK' && name !== 'SK'));
};
// Every link in the table has its twin, with the same attributes.
function expectTwins(): void {
  const links = table.all().filter((item) => String(item.PK).endsWith('#LINK'));
  for (const item of links) {
    const [byCalendar, byPerson] = stored(item.calendarId as string, item.personId as string);
    expect(withoutKeys(byCalendar)).toEqual(withoutKeys(byPerson));
    expect(byCalendar).toBeDefined();
  }
}

describe('createCalendar', () => {
  it('writes the calendar, its name and the pending link of its Administrator, in one transaction under that person\'s lock', async () => {
    const made = await makeA();
    const calendar = { calendarId: A, name: 'Studio Rossi', nameKey: 'studio rossi', state: 'active', administratorId: ADA, createdAt: NOW, createdBy: ROOT, globalKeyAllowed: false };
    expect(made).toEqual({ result: { ok: true, value: calendar }, attempts: 1 });
    expect(table.transactions()).toHaveLength(1);
    expect(table.get('CALENDARS', A)).toEqual({ PK: 'CALENDARS', SK: A, name: 'Studio Rossi', nameKey: 'studio rossi', state: 'active', administratorId: ADA, createdAt: NOW, createdBy: ROOT, globalKeyAllowed: false });
    expect(table.get('CALNAME#studio rossi', 'CALNAME')).toEqual({ PK: 'CALNAME#studio rossi', SK: 'CALNAME', calendarId: A });
    expect(table.get(`PERSON#${ADA}#LOCK`, 'LOCK')).toMatchObject({ version: 1 });
    const link = { calendarId: A, personId: ADA, role: 'admin', state: 'pending', invitedAt: NOW, invitedBy: ROOT, acceptedAt: null, declinedAt: null };
    expect(stored(A, ADA).map(withoutKeys)).toEqual([link, link]);
    expect(await db.readCalendar(A)).toEqual(calendar);
    expect(await db.readLink(A, ADA)).toEqual(link);
  });

  it('a new calendar may not use the platform\'s key; an item that says nothing of it may, and a key\'s record is read whole', async () => {
    await makeA();
    expect((await db.readCalendar(A))?.globalKeyAllowed).toBe(false);
    const stored = table.get('CALENDARS', A)!;
    const older: Record<string, unknown> = { ...stored };
    delete older.globalKeyAllowed;
    table.put(older);
    expect(await db.readCalendar(A)).toMatchObject({ globalKeyAllowed: true });
    expect('assistantKey' in (await db.readCalendar(A))!).toBe(false);
    const key = { endsWith: 'wxyz', setAt: NOW, setBy: { id: ADA, role: 'admin' }, responsibleAt: NOW };
    table.put({ ...stored, assistantKey: { ...key, more: 'not read' } });
    expect(await db.readCalendar(A)).toMatchObject({ globalKeyAllowed: false, assistantKey: key });
    expect((await db.readCalendar(A))!.assistantKey).toEqual(key);
    // What is not a key's record is read as no key.
    table.put({ ...stored, assistantKey: { endsWith: 'wxyz' } });
    expect('assistantKey' in (await db.readCalendar(A))!).toBe(false);
  });

  it('setGlobalKeyAllowed writes the one attribute of an active calendar, and nothing of one that is being deleted or does not exist', async () => {
    await makeA();
    expect(await db.setGlobalKeyAllowed(A, true)).toBe(true);
    expect(await db.readCalendar(A)).toMatchObject({ name: 'Studio Rossi', state: 'active', globalKeyAllowed: true });
    expect(await db.setGlobalKeyAllowed(A, false)).toBe(true);
    expect((await db.readCalendar(A))?.globalKeyAllowed).toBe(false);
    await db.markCalendarDeleting(A);
    expect(await db.setGlobalKeyAllowed(A, true)).toBe(false);
    expect((await db.readCalendar(A))?.globalKeyAllowed).toBe(false);
    expect(await db.setGlobalKeyAllowed(B, true)).toBe(false);
    expect(await db.readCalendar(B)).toBeNull();
  });

  it('setAssistantKey writes what is kept of a key over what was kept, removeAssistantKey takes it away, and neither touches a calendar being deleted or one that does not exist', async () => {
    await makeA();
    const first = { endsWith: 'wxyz', setAt: NOW, setBy: { id: ADA, role: 'admin' as const }, responsibleAt: NOW };
    const second = { endsWith: 'abcd', setAt: LATER, setBy: ROOT, responsibleAt: LATER };
    // What does not belong to the record is not stored, should a caller hand more.
    expect(await db.setAssistantKey(A, { ...first, key: 'sk-ant-never-stored' } as typeof first)).toBe(true);
    expect((await db.readCalendar(A))?.assistantKey).toEqual(first);
    expect(table.get('CALENDARS', A)?.assistantKey).toEqual(first);
    expect(await db.setAssistantKey(A, second)).toBe(true);
    expect(await db.readCalendar(A)).toMatchObject({ name: 'Studio Rossi', state: 'active', globalKeyAllowed: false, assistantKey: second });
    expect(await db.removeAssistantKey(A)).toBe(true);
    expect('assistantKey' in (await db.readCalendar(A))!).toBe(false);
    expect(await db.removeAssistantKey(A)).toBe(true);

    await db.setAssistantKey(A, first);
    await db.markCalendarDeleting(A);
    expect(await db.setAssistantKey(A, second)).toBe(false);
    expect(await db.removeAssistantKey(A)).toBe(false);
    expect((await db.readCalendar(A))?.assistantKey).toEqual(first);
    expect(await db.setAssistantKey(B, first)).toBe(false);
    expect(await db.removeAssistantKey(B)).toBe(false);
    expect(await db.readCalendar(B)).toBeNull();
  });

  it.each(['Studio Rossi', 'STUDIO ROSSI', 'studio rossi'])('a second calendar named %j is refused, calendar_name_taken, and nothing of it is written', async (name) => {
    await makeA();
    const before = table.all().length;
    const second = await db.createCalendar({ calendarId: B, name, administratorId: BOB, by: ROOT }, LATER);
    expect(second.result).toEqual({ ok: false, error: 'calendar_name_taken' });
    expect(table.all()).toHaveLength(before);
    expect(await db.readCalendar(B)).toBeNull();
    expect(await db.readLink(B, BOB)).toBeNull();
    expect(table.get(`PERSON#${BOB}#LOCK`, 'LOCK')).toBeUndefined();
  });

  it('another name is another calendar; the list is in the order of the identifiers', async () => {
    await db.createCalendar({ calendarId: B, name: 'Piscina', administratorId: ADA, by: ROOT }, NOW);
    await makeA();
    expect((await db.listCalendars()).map((c) => [c.calendarId, c.name])).toEqual([[A, 'Studio Rossi'], [B, 'Piscina']]);
    expect((await db.linksOfPerson(ADA)).map((l) => l.calendarId)).toEqual([A, B]);
  });

  it('an identifier already in use is an error, not a second calendar', async () => {
    await makeA();
    await expect(db.createCalendar({ calendarId: A, name: 'Altro', administratorId: BOB, by: ROOT }, LATER)).rejects.toThrow();
    expect((await db.readCalendar(A))?.name).toBe('Studio Rossi');
    expect(table.get('CALNAME#altro', 'CALNAME')).toBeUndefined();
  });

  it('no calendars: an empty list, and no calendar under an unknown identifier', async () => {
    expect(await db.listCalendars()).toEqual([]);
    expect(await db.readCalendar(A)).toBeNull();
  });
});

describe('a link, from the invitation to its end', () => {
  beforeEach(async () => {
    await makeA();
  });

  it('inviteUser writes the link pending, twice, under the person\'s lock and the condition that the calendar is active', async () => {
    const invited = await db.inviteUser(A, BOB, adminOf(A), LATER);
    const link = { calendarId: A, personId: BOB, role: 'user', state: 'pending', invitedAt: LATER, invitedBy: { id: ADA, role: 'admin' }, acceptedAt: null, declinedAt: null };
    expect(invited).toEqual({ result: { ok: true, link }, attempts: 1 });
    expect(stored(A, BOB).map(withoutKeys)).toEqual([link, link]);
    const write = table.transactions().at(-1)!;
    expect(write.map((item) => Object.keys(item)[0])).toEqual(['Update', 'ConditionCheck', 'Put', 'Put']);
    expect(write[0]!.Update!.Key).toEqual({ PK: `PERSON#${BOB}#LOCK`, SK: 'LOCK' });
    expect(write[1]!.ConditionCheck!.Key).toEqual({ PK: 'CALENDARS', SK: A });
  });

  it('nothing but the identifiers, the role, the state and the instants is stored: no name, no address', async () => {
    await db.inviteUser(A, BOB, adminOf(A), LATER);
    expect(Object.keys(stored(A, BOB)[0]!).sort()).toEqual(['PK', 'SK', 'acceptedAt', 'calendarId', 'declinedAt', 'invitedAt', 'invitedBy', 'personId', 'role', 'state']);
  });

  it('a pending or an accepted link is not invited again: wrong_state with the link as it is, nothing written', async () => {
    await db.inviteUser(A, BOB, adminOf(A), LATER);
    const sent = table.transactions().length;
    const again = await db.inviteUser(A, BOB, adminOf(A), LATER);
    expect(again.result).toMatchObject({ ok: false, reason: 'wrong_state', link: { state: 'pending' } });
    await db.acceptLink(A, BOB, LATER);
    expect((await db.inviteUser(A, BOB, adminOf(A), LATER)).result).toMatchObject({ ok: false, reason: 'wrong_state', link: { state: 'accepted' } });
    expect(table.transactions()).toHaveLength(sent + 1);
  });

  it('acceptLink: pending becomes accepted, with its instant, in both items', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    const accepted = await db.acceptLink(A, BOB, LATER);
    expect(accepted.result).toMatchObject({ ok: true, link: { state: 'accepted', role: 'user', invitedAt: NOW, acceptedAt: LATER, declinedAt: null } });
    expect(stored(A, BOB).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expectTwins();
  });

  it('the Administrator accepts their own link the same way', async () => {
    expect((await db.acceptLink(A, ADA, LATER)).result).toMatchObject({ ok: true, link: { role: 'admin', state: 'accepted', acceptedAt: LATER } });
  });

  it('declineLink: pending becomes declined, with its instant; a declined person may be invited again, as new', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    expect((await db.declineLink(A, BOB, LATER)).result).toMatchObject({ ok: true, link: { state: 'declined', declinedAt: LATER, acceptedAt: null } });
    expectTwins();
    const again = await db.inviteUser(A, BOB, adminOf(A), '2026-11-30T09:00:00.000Z');
    expect(again.result).toMatchObject({ ok: true, link: { state: 'pending', invitedAt: '2026-11-30T09:00:00.000Z', declinedAt: null } });
    expectTwins();
  });

  it.each(['acceptLink', 'declineLink'] as const)('%s on a link that is not pending, or on none, writes nothing', async (answer) => {
    expect((await db[answer](A, CARL, LATER)).result).toEqual({ ok: false, reason: 'no_link' });
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    await db.acceptLink(A, BOB, NOW);
    const sent = table.transactions().length;
    expect((await db[answer](A, BOB, LATER)).result).toMatchObject({ ok: false, reason: 'wrong_state', link: { state: 'accepted', acceptedAt: NOW } });
    expect(table.transactions()).toHaveLength(sent);
  });

  it('deleteLink deletes both items of a User\'s link, whatever its state, and answers the link deleted', async () => {
    for (const prepare of [async () => undefined, () => db.acceptLink(A, BOB, NOW), () => db.declineLink(A, BOB, NOW)]) {
      await db.inviteUser(A, BOB, adminOf(A), NOW);
      await prepare();
      const deleted = await db.deleteLink(A, BOB);
      expect(deleted.result).toMatchObject({ ok: true, link: { personId: BOB, calendarId: A } });
      expect(stored(A, BOB)).toEqual([undefined, undefined]);
    }
    expect((await db.deleteLink(A, BOB)).result).toEqual({ ok: false, reason: 'no_link' });
  });

  it('the Administrator\'s link is never deleted', async () => {
    const sent = table.transactions().length;
    expect((await db.deleteLink(A, ADA)).result).toEqual({ ok: false, reason: 'administrator' });
    expect(table.transactions()).toHaveLength(sent);
    expect(await db.readLink(A, ADA)).not.toBeNull();
  });

  it('the links of a calendar and the links of a person are the same links, read from the two sides', async () => {
    await db.createCalendar({ calendarId: B, name: 'Piscina', administratorId: BOB, by: ROOT }, NOW);
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    await db.inviteUser(A, CARL, adminOf(A), NOW);
    await db.inviteUser(B, CARL, { id: BOB, role: 'admin' }, NOW);
    await db.acceptLink(B, CARL, LATER);
    expect((await db.linksOfCalendar(A)).map((l) => [l.personId, l.role, l.state])).toEqual([[ADA, 'admin', 'pending'], [BOB, 'user', 'pending'], [CARL, 'user', 'pending']]);
    expect((await db.linksOfCalendar(B)).map((l) => [l.personId, l.role, l.state])).toEqual([[BOB, 'admin', 'pending'], [CARL, 'user', 'accepted']]);
    expect((await db.linksOfPerson(CARL)).map((l) => [l.calendarId, l.state])).toEqual([[A, 'pending'], [B, 'accepted']]);
    expect(await db.linksOfPerson(CARL)).toEqual([await db.readLink(A, CARL), await db.readLink(B, CARL)]);
    expect(await db.linksOfCalendar('01M70NR5E0Q7R2C9T5XH3KD8MV')).toEqual([]);
    expectTwins();
  });
});

describe('a write of a link that is refused leaves the two items as they were', () => {
  beforeEach(async () => {
    await makeA();
  });

  it.each([
    ['a calendar that does not exist', B, undefined],
    ['a calendar being deleted', A, 'deleting'],
  ])('%s: calendar_not_found, and no item of a link is written', async (_case, calendarId, state) => {
    if (state) table.put({ ...table.get('CALENDARS', A)!, state });
    const before = JSON.stringify(table.all());
    expect((await db.inviteUser(calendarId, BOB, ROOT, LATER)).result).toEqual({ ok: false, reason: 'calendar_not_found' });
    expect(JSON.stringify(table.all())).toBe(before);
    expect(stored(calendarId, BOB)).toEqual([undefined, undefined]);
  });

  it('an answer and a deletion on a calendar being deleted are refused too, and the link stays whole', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    table.put({ ...table.get('CALENDARS', A)!, state: 'deleting' });
    const before = JSON.stringify(table.all());
    expect((await db.acceptLink(A, BOB, LATER)).result).toEqual({ ok: false, reason: 'calendar_not_found' });
    expect((await db.declineLink(A, BOB, LATER)).result).toEqual({ ok: false, reason: 'calendar_not_found' });
    expect((await db.deleteLink(A, BOB)).result).toEqual({ ok: false, reason: 'calendar_not_found' });
    expect(JSON.stringify(table.all())).toBe(before);
    expectTwins();
  });

  // Another request of the same person moves the person's lock on, as every write of a link does.
  const moveLockOn = () => {
    const lock = table.get(`PERSON#${BOB}#LOCK`, 'LOCK')!;
    table.put({ ...lock, version: (lock.version as number) + 1 });
  };

  it('two answers of the same person at the same moment: the one that lost the lock reads again, and decides on what it finds', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    // Between the decline's reads and its write, another request accepts the invitation.
    table.meanwhile(() => {
      table.meanwhile(null);
      for (const [PK, SK] of [[`CAL#${A}#LINK`, BOB], [`PERSON#${BOB}#LINK`, A]] as const) table.put({ ...table.get(PK, SK)!, state: 'accepted', acceptedAt: NOW });
      moveLockOn();
    });
    const declined = await db.declineLink(A, BOB, LATER);
    expect(declined).toMatchObject({ attempts: 2, result: { ok: false, reason: 'wrong_state', link: { state: 'accepted' } } });
    expect(stored(A, BOB).map((item) => item?.state)).toEqual(['accepted', 'accepted']);
    expectTwins();
  });

  it('a lock busy three times is ConcurrentUpdateError, and the link is untouched', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    const link = JSON.stringify(stored(A, BOB));
    table.meanwhile(moveLockOn);
    await expect(db.acceptLink(A, BOB, LATER)).rejects.toMatchObject({ name: 'ConcurrentUpdateError', attempts: 3 });
    expect(JSON.stringify(stored(A, BOB))).toBe(link);
  });
});

describe('personHasNoLink', () => {
  beforeEach(async () => {
    await makeA();
  });

  const lockOf = (personId: string) => table.get(`PERSON#${personId}#LOCK`, 'LOCK')?.version;

  it('a person with no link: true, and the person\'s lock is moved on in a transaction of its own', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    await db.deleteLink(A, BOB);
    const version = lockOf(BOB) as number;
    const sent = table.transactions().length;
    expect(await db.personHasNoLink(BOB)).toBe(true);
    const [write, ...rest] = table.transactions().slice(sent);
    expect(rest).toEqual([]);
    expect(write).toHaveLength(1);
    expect(write![0]!.Update).toMatchObject({ Key: { PK: `PERSON#${BOB}#LOCK`, SK: 'LOCK' }, ConditionExpression: '#version = :current', ExpressionAttributeValues: { ':current': version, ':next': version + 1 } });
    expect(lockOf(BOB)).toBe(version + 1);
  });

  it('a person the table has never seen has no link either', async () => {
    expect(await db.personHasNoLink(CARL)).toBe(true);
    expect(lockOf(CARL)).toBe(1);
  });

  it.each(['pending', 'accepted', 'declined'] as const)('a %s link is a link: false, and nothing is written', async (state) => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    if (state === 'accepted') await db.acceptLink(A, BOB, LATER);
    if (state === 'declined') await db.declineLink(A, BOB, LATER);
    const sent = table.transactions().length;
    expect(await db.personHasNoLink(BOB)).toBe(false);
    expect(table.transactions()).toHaveLength(sent);
  });

  it('reads the links of the person alone, by person, consistently, after the lock', async () => {
    table.ddb.resetHistory();
    await db.personHasNoLink(BOB);
    const reads = table.ddb.calls().slice(0, 2).map((call) => call.args[0].input as { Key?: unknown; ExpressionAttributeValues?: unknown; ConsistentRead?: boolean });
    expect(reads.map((input) => [input.Key ?? input.ExpressionAttributeValues, input.ConsistentRead])).toEqual([
      [{ PK: `PERSON#${BOB}#LOCK`, SK: 'LOCK' }, true],
      [{ ':pk': `PERSON#${BOB}#LINK` }, true],
    ]);
  });

  it('an invitation written between its read and its write: it loses the lock, reads again and answers false', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    await db.deleteLink(A, BOB);
    table.meanwhile(async () => {
      table.meanwhile(null);
      await db.inviteUser(A, BOB, adminOf(A), LATER);
    });
    expect(await db.personHasNoLink(BOB)).toBe(false);
    expect(stored(A, BOB).map((item) => item?.state)).toEqual(['pending', 'pending']);
  });

  it('an invitation that reads before it and writes after it: the invitation loses the lock and is written at its second attempt', async () => {
    await db.inviteUser(A, BOB, adminOf(A), NOW);
    await db.deleteLink(A, BOB);
    let none: boolean | undefined;
    table.meanwhile(async () => {
      table.meanwhile(null);
      none = await db.personHasNoLink(BOB);
    });
    const invited = await db.inviteUser(A, BOB, adminOf(A), LATER);
    expect(none).toBe(true);
    expect(invited).toMatchObject({ attempts: 2, result: { ok: true } });
  });

  it('a lock busy three times is ConcurrentUpdateError', async () => {
    let version = 9;
    table.meanwhile(() => table.put({ PK: `PERSON#${CARL}#LOCK`, SK: 'LOCK', version: version++ }));
    await expect(db.personHasNoLink(CARL)).rejects.toMatchObject({ name: 'ConcurrentUpdateError', attempts: 3 });
  });
});
