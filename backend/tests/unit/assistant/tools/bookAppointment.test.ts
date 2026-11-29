import { ASSISTANT_TEXTS_EN, ASSISTANT_TEXTS_IT, type BookingSummary } from '@shared-calendar/shared';
import { bookAppointment, bookAppointmentDefinition } from '../../../../src/assistant/tools/bookAppointment';
import { handler as getCalendar } from '../../../../src/handlers/getCalendar';
import { handler as listUsers } from '../../../../src/handlers/listCalendarUsers';
import { forClaude, isChange, type ChangeTool, type RouteAnswer } from '../../../../src/assistant/tools/tool';

// The calendar every input of these tests names.
const CALENDAR = '00000000000000000000000000';

// The route GET /calendars/{calendarId}/view is replaced by `route`, the function a confirmation is given to call a
// route with: no handler runs and nothing is read. The calendar's zone is Europe/Rome.
const USER = { timeZone: 'Europe/Rome', role: 'user' as const };
const ADMIN = { timeZone: 'Europe/Rome', role: 'admin' as const };
// The Users as GET /calendars/{calendarId}/users answers them to the Administrator, each with the identifier a booking
// names them by; and an identifier that is well made and nobody's.
const ALICE_ID = '11111111-1111-4111-8111-111111111111';
const BOB_ID = '22222222-2222-4222-8222-222222222222';
const GHOST_ID = '99999999-9999-4999-8999-999999999999';
const PENDING_ID = '44444444-4444-4444-8444-444444444444';
const DECLINED_ID = '55555555-5555-4555-8555-555555555555';
const USERS_ROUTE = 'GET /calendars/{calendarId}/users';
const PEOPLE = {
  alice: { userId: ALICE_ID, givenName: 'Alice', familyName: 'Rossi' },
  bob: { userId: BOB_ID, givenName: 'Bob', familyName: 'Bianchi' },
  carol: { userId: '33333333-3333-4333-8333-333333333333', givenName: 'Carol', familyName: 'Verdi' },
};
const USERS = {
  status: 200,
  body: {
    users: [
      { ...PEOPLE.alice, email: 'alice@example.com', address: 'Via Roma 1', status: 'accepted', invitedAt: '2026-11-01T10:00:00.000Z', acceptedAt: '2026-11-01T11:00:00.000Z' },
      { ...PEOPLE.bob, email: 'bob@example.com', address: 'Via Roma 2', status: 'accepted', invitedAt: '2026-11-02T10:00:00.000Z', acceptedAt: '2026-11-02T11:00:00.000Z' },
      // Invited, and no User yet: the route answers no name of such a person.
      { userId: PENDING_ID, email: 'carl@example.com', status: 'pending', invitedAt: '2026-11-03T10:00:00.000Z' },
      { userId: DECLINED_ID, email: 'dora@example.com', status: 'declined', invitedAt: '2026-11-03T10:00:00.000Z' },
    ],
  },
};
const tool = bookAppointment as ChangeTool<Record<string, unknown>, BookingSummary>;
const route = vi.fn<(handler: unknown, call: unknown) => Promise<RouteAnswer>>();

const TYPE = '01JD00000000000000000TYPE1';
// One day as GET /calendars/{calendarId}/view answers a User: a window of the type "Visit" and its free slots.
const view = (date: string, windowStart: string, windowEnd: string, slotStarts: string[]) => ({
  status: 200,
  body: {
    days: [
      {
        date,
        weekday: 2,
        windows: [{ start: windowStart, end: windowEnd, typeId: TYPE, typeName: 'Visit' }],
        slots: slotStarts.map((start) => ({ start, end: new Date(Date.parse(start) + 3_600_000).toISOString(), typeId: TYPE, capacity: 1, placesLeft: 1 })),
        busy: [],
      },
    ],
    appointments: [] as unknown[],
    busyElsewhere: [] as { start: string; end: string }[],
  },
});
// Tuesday 24 November 2026, open 09:00-12:00 local, 10:00 and 11:00 free.
const TUESDAY = view('2026-11-24', '2026-11-24T08:00:00.000Z', '2026-11-24T11:00:00.000Z', ['2026-11-24T09:00:00.000Z', '2026-11-24T10:00:00.000Z']);
const read = (input: Record<string, unknown>) => tool.confirmation.read({ calendarId: CALENDAR, ...input }, USER, route);

beforeEach(() => {
  vi.resetAllMocks();
  route.mockResolvedValue(TUESDAY);
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('book_appointment: what Claude is given (3, 8.2)', () => {
  it('is a change, offered to both roles, and holds no handler of the booking route', () => {
    expect(bookAppointmentDefinition).toMatchObject({ name: 'book_appointment', kind: 'change', roles: ['admin', 'user'], reads: 'calendar' });
    expect(isChange(bookAppointment)).toBe(true);
    expect(bookAppointment).not.toHaveProperty('toHandler');
  });

  it("the Administrator's input has a userId, a User's has none: the two schemas", () => {
    const admin = forClaude(bookAppointmentDefinition, 'admin').input_schema;
    expect(Object.keys(admin.properties as object)).toEqual(['calendarId', 'userId', 'date', 'time', 'occurrence', 'note', 'overbook']);
    // A person who is the Administrator of one calendar and a User of another is given this schema
    // for both, so the User's own booking must fit it too: `userId` is not required here, and the
    // confirmation refuses the Administrator's booking that names nobody.
    expect(admin.required).toEqual(['calendarId', 'date', 'time']);
    expect((admin.properties as Record<string, { description: string }>).userId?.description).toContain('where the person is a User, leave it out');
    expect(admin.additionalProperties).toBe(false);

    const forAdmin = bookAppointmentDefinition.input('admin');
    expect(forAdmin.safeParse({ calendarId: CALENDAR, userId: ALICE_ID, date: '2026-11-24', time: '10:00' }).success).toBe(true);
    expect(forAdmin.safeParse({ calendarId: CALENDAR, date: '2026-11-24', time: '10:00' }).success).toBe(true);
    // An identifier as list_users gives it and nothing else: no name, no username, no capitals.
    for (const userId of ['Alice Rossi', 'alice', ALICE_ID.toUpperCase().replace('1', 'A'), `${ALICE_ID} `, '']) {
      expect(forAdmin.safeParse({ calendarId: CALENDAR, userId, date: '2026-11-24', time: '10:00' }).success).toBe(false);
    }
    expect(forAdmin.safeParse({ calendarId: CALENDAR, username: 'alice', date: '2026-11-24', time: '10:00' }).success).toBe(false);
    expect(forAdmin.safeParse({ calendarId: CALENDAR, userId: ALICE_ID, username: 'alice', date: '2026-11-24', time: '10:00' }).success).toBe(false);
    expect(bookAppointmentDefinition.input('user').safeParse({ calendarId: CALENDAR, userId: ALICE_ID, date: '2026-11-24', time: '10:00' }).success).toBe(false);
    expect(bookAppointmentDefinition.input('user').safeParse({ calendarId: CALENDAR, username: 'alice', date: '2026-11-24', time: '10:00' }).success).toBe(false);
  });

  it("overbook is in the Administrator's input only, a boolean, and the Administrator alone is told when to give it", () => {
    const forAdmin = bookAppointmentDefinition.input('admin');
    expect(forAdmin.safeParse({ calendarId: CALENDAR, userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook: true }).success).toBe(true);
    expect(forAdmin.safeParse({ calendarId: CALENDAR, userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook: false }).success).toBe(true);
    expect(forAdmin.safeParse({ calendarId: CALENDAR, userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook: 'true' }).success).toBe(false);
    // A User's request with overbook is refused by the schema, before anything is read.
    expect(bookAppointmentDefinition.input('user').safeParse({ calendarId: CALENDAR, date: '2026-11-24', time: '10:00', overbook: true }).success).toBe(false);
    const property = (forClaude(bookAppointmentDefinition, 'admin').input_schema.properties as Record<string, { type: string; description: string }>).overbook!;
    expect(property.type).toBe('boolean');
    expect(property.description).toContain('never on your own');
    expect(forClaude(bookAppointmentDefinition, 'admin').description).toContain('"overbook": true');
    expect(forClaude(bookAppointmentDefinition, 'user').description).not.toContain('overbook');
  });

  it('only the Administrator is told about booking for a User', () => {
    const forUser = forClaude(bookAppointmentDefinition, 'user').description;
    const forAdmin = forClaude(bookAppointmentDefinition, 'admin').description;
    expect(forUser).toBe(bookAppointmentDefinition.description);
    expect(forUser).not.toContain('userId');
    expect(forAdmin).toContain('"userId"');
    expect(forAdmin).not.toContain('username');
    expect(forAdmin).toBe(`${bookAppointmentDefinition.description} ${bookAppointmentDefinition.descriptionForAdmin}`);
    expect(forAdmin).toContain('list_users');
  });

  it('asks for a day and a start time, with an optional note and an optional occurrence: no end, no type, nobody named', () => {
    const schema = forClaude(bookAppointmentDefinition, 'user').input_schema;
    expect(Object.keys(schema.properties as object)).toEqual(['calendarId', 'date', 'time', 'occurrence', 'note']);
    expect(schema.required).toEqual(['calendarId', 'date', 'time']);
    expect(schema.additionalProperties).toBe(false);
    expect((schema.properties as Record<string, unknown>).occurrence).toMatchObject({ type: 'string', enum: ['first', 'second'] });
  });

  it('the description says that calling the tool books nothing by itself', () => {
    expect(bookAppointmentDefinition.description).toContain('books nothing by itself');
    expect(bookAppointmentDefinition.description).toContain('confirm');
  });

  it('the description says that several bookings are asked for in one answer', () => {
    expect(bookAppointmentDefinition.description).toContain('call this tool once for each in the same answer');
  });

  it('refuses an end, a type, a person named, a time off the grid and a date that is not one', () => {
    const input = bookAppointmentDefinition.input('user');
    expect(input.safeParse({ calendarId: CALENDAR, date: '2026-11-24', time: '10:00' }).success).toBe(true);
    expect(input.safeParse({ calendarId: CALENDAR, date: '2026-11-24', time: '10:00', note: 'x', occurrence: 'second' }).success).toBe(true);
    for (const extra of [{ end: '11:00' }, { typeId: TYPE }, { username: 'bob' }, { userId: BOB_ID }]) {
      expect(input.safeParse({ calendarId: CALENDAR, date: '2026-11-24', time: '10:00', ...extra }).success).toBe(false);
    }
    expect(input.safeParse({ calendarId: CALENDAR, date: '2026-11-24', time: '10:07' }).success).toBe(false);
    expect(input.safeParse({ calendarId: CALENDAR, date: '24/11/2026', time: '10:00' }).success).toBe(false);
    expect(input.safeParse({ calendarId: CALENDAR, date: '2026-11-24' }).success).toBe(false);
    expect(input.safeParse({ calendarId: CALENDAR, date: '2026-11-24', time: '10:00', occurrence: 'third' }).success).toBe(false);
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('book_appointment: the facts of the confirmation (5.5 rule 2)', () => {
  it('reads the day through the handler of GET /calendars/{calendarId}/view, and gives what the route will be sent and what the proposal shows', async () => {
    const result = await read({ date: '2026-11-24', time: '10:00' });

    expect(route).toHaveBeenCalledTimes(1);
    expect(route).toHaveBeenCalledWith(getCalendar, { routeKey: 'GET /calendars/{calendarId}/view', path: `/calendars/${CALENDAR}/view`, pathParameters: { calendarId: CALENDAR }, query: { from: '2026-11-24', to: '2026-11-24' } });
    expect(result).toEqual({
      ok: true,
      call: { routeKey: 'POST /calendars/{calendarId}/appointments', path: `/calendars/${CALENDAR}/appointments`, pathParameters: { calendarId: CALENDAR }, body: { start: '2026-11-24T09:00:00.000Z' } },
      // The place it takes, which the exchange counts against the other changes of the answer.
      place: { slot: 'slot 2026-11-24T09:00:00.000Z', left: 1, who: '', overbook: false },
      facts: { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', note: null, secondTime: false, person: null, over: null },
    });
  });

  it('the note goes to the route trimmed, and is shown as it is sent; a note of spaces is no note', async () => {
    expect(await read({ date: '2026-11-24', time: '10:00', note: '  Bring the forms \n' })).toMatchObject({
      call: { body: { start: '2026-11-24T09:00:00.000Z', note: 'Bring the forms' } },
      facts: { note: 'Bring the forms' },
    });
    const empty = await read({ date: '2026-11-24', time: '10:00', note: '   ' });
    expect(empty).toMatchObject({ ok: true, facts: { note: null } });
    expect(empty.ok && empty.call.body).toEqual({ start: '2026-11-24T09:00:00.000Z' });
  });

  it('a note the route would refuse is refused here, and the calendar is not read', async () => {
    expect(await read({ date: '2026-11-24', time: '10:00', note: 'x'.repeat(501) })).toMatchObject({ ok: false, error: 'invalid_note' });
    expect(await read({ date: '2026-11-24', time: '10:00', note: 'a\u0007b' })).toMatchObject({ ok: false, error: 'invalid_note' });
    expect(route).not.toHaveBeenCalled();
  });

  it.each([
    ['a time outside the open hours', '14:00'],
    ['a slot that is not free', '09:00'],
    ['a time on the 5-minute step that is no whole hour, inside the open hours', '10:10'],
  ])('no proposal for %s: Claude is told there is no free slot', async (_what, time) => {
    expect(bookAppointmentDefinition.input('user').safeParse({ calendarId: CALENDAR, date: '2026-11-24', time }).success).toBe(true);
    const result = await read({ date: '2026-11-24', time });
    expect(result).toMatchObject({ ok: false, error: 'no_free_slot' });
    expect(result.ok === false && result.message).toContain('get_calendar');
    // Only the day was read: nothing that changes the calendar was called.
    expect(route.mock.calls.map(([, call]) => (call as { routeKey: string }).routeKey)).toEqual(['GET /calendars/{calendarId}/view']);
  });

  it('no proposal for a full slot the Administrator is given with no place left (D30 of docs/SHARED_CALENDAR_SPEC.md)', async () => {
    const full = structuredClone(TUESDAY);
    full.body.days[0]!.slots[1]!.placesLeft = 0;
    route.mockResolvedValue(full);
    const refused = await read({ date: '2026-11-24', time: '11:00' });
    expect(refused).toMatchObject({ ok: false, error: 'no_free_slot' });
    // The message says the time is full, and when it can be booked all the same.
    expect(refused.ok === false && refused.message).toContain('is full: its 1 place is taken');
    expect(refused.ok === false && refused.message).toContain('"overbook": true');
    expect(await read({ date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: true });
  });

  it('no proposal for a day the calendar does not give, or a slot whose hours are not in the answer', async () => {
    route.mockResolvedValue({ status: 200, body: { days: [], busyElsewhere: [] } });
    expect(await read({ date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: false, error: 'no_free_slot' });
    const withoutWindow = structuredClone(TUESDAY);
    withoutWindow.body.days[0]!.windows = [];
    route.mockResolvedValue(withoutWindow);
    expect(await read({ date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: false, error: 'no_free_slot' });
  });

  it('no proposal when the calendar cannot be read: the refusal of the route, or a failure without one', async () => {
    route.mockResolvedValue({ status: 400, body: { error: 'invalid_request', message: 'Invalid input: from' } });
    expect(await read({ date: '2026-11-24', time: '10:00' })).toEqual({ ok: false, error: 'invalid_request', message: 'Invalid input: from' });
    route.mockResolvedValue({ status: 500, body: null });
    expect(await read({ date: '2026-11-24', time: '10:00' })).toEqual({ ok: false, error: 'internal_error', message: 'The calendar could not be read.' });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('book_appointment for a User, by the Administrator (5.4, 5.5 rule 2)', () => {
  const asAdmin = (input: Record<string, unknown>) => tool.confirmation.read({ calendarId: CALENDAR, ...input }, ADMIN, route);
  // The list of the calendar's Users, and the day for GET /calendars/{calendarId}/view.
  const routes = (users: RouteAnswer = USERS) => route.mockImplementation((_handler, call) => Promise.resolve((call as { routeKey: string }).routeKey === USERS_ROUTE ? users : TUESDAY));

  it('the Administrator asking for 10:10, on the 5-minute step but no whole hour, gets no proposal: a custom time stays in the web pages', async () => {
    routes();
    expect(bookAppointmentDefinition.input('admin').safeParse({ calendarId: CALENDAR, userId: ALICE_ID, date: '2026-11-24', time: '10:10' }).success).toBe(true);
    expect(await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:10' })).toMatchObject({ ok: false, error: 'no_free_slot' });
    expect(route.mock.calls.map(([, call]) => (call as { routeKey: string }).routeKey)).toEqual([USERS_ROUTE, 'GET /calendars/{calendarId}/view']);
  });

  it("reads the users through the handler of the calendar's Users list, then the day, and sends the route the identifier, the proposal the name", async () => {
    routes();
    const result = await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00', note: 'First visit' });

    expect(route.mock.calls).toEqual([
      [listUsers, { routeKey: USERS_ROUTE, path: `/calendars/${CALENDAR}/users`, pathParameters: { calendarId: CALENDAR } }],
      [getCalendar, { routeKey: 'GET /calendars/{calendarId}/view', path: `/calendars/${CALENDAR}/view`, pathParameters: { calendarId: CALENDAR }, query: { from: '2026-11-24', to: '2026-11-24' } }],
    ]);
    expect(result).toEqual({
      ok: true,
      call: { routeKey: 'POST /calendars/{calendarId}/appointments', path: `/calendars/${CALENDAR}/appointments`, pathParameters: { calendarId: CALENDAR }, body: { start: '2026-11-24T09:00:00.000Z', userId: ALICE_ID, note: 'First visit' } },
      place: { slot: 'slot 2026-11-24T09:00:00.000Z', left: 1, who: ALICE_ID, overbook: false },
      facts: { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', note: 'First visit', secondTime: false, person: 'Alice Rossi', over: null },
    });
  });

  it('an identifier that is not in the list makes no proposal: the code of the route, and the day is not read', async () => {
    routes();
    const result = await asAdmin({ userId: GHOST_ID, date: '2026-11-24', time: '10:00' });
    expect(result).toEqual({
      ok: false,
      error: 'user_not_found',
      message: 'There is no User with this "userId". Use list_users to see the Users an appointment can be booked for, and ask the person which one they mean.',
    });
    expect(route).toHaveBeenCalledTimes(1);
  });

  it('a person invited who has not accepted, or has declined, is no User to book for: not found, as an identifier of nobody', async () => {
    routes();
    for (const userId of [PENDING_ID, DECLINED_ID]) {
      expect(await asAdmin({ userId, date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: false, error: 'user_not_found' });
    }
    expect(route).toHaveBeenCalledTimes(2);
  });

  it('a User is found by identifier alone: a name given as one names nobody', async () => {
    routes();
    for (const userId of ['alice', 'Alice Rossi', 'Alice']) {
      expect(await asAdmin({ userId, date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: false, error: 'user_not_found' });
    }
  });

  it('no proposal when the users cannot be read: the refusal of the route, or a failure without one', async () => {
    routes({ status: 403, body: { error: 'forbidden', message: 'Admins only' } });
    expect(await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00' })).toEqual({ ok: false, error: 'forbidden', message: 'Admins only' });
    routes({ status: 500, body: null });
    expect(await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00' })).toEqual({ ok: false, error: 'internal_error', message: 'The users could not be read.' });
  });

  it("a User's booking never reads the users", async () => {
    await read({ date: '2026-11-24', time: '10:00' });
    expect(route).toHaveBeenCalledTimes(1);
    expect(route).not.toHaveBeenCalledWith(listUsers, expect.anything());
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('book_appointment: the two nights the clocks change (8.3)', () => {
  // Sunday 25 October 2026 in Europe/Rome: 02:00 comes at 00:00Z and again at 01:00Z.
  const BACK = view('2026-10-25', '2026-10-24T22:00:00.000Z', '2026-10-25T23:00:00.000Z', ['2026-10-24T23:00:00.000Z', '2026-10-25T00:00:00.000Z', '2026-10-25T01:00:00.000Z', '2026-10-25T02:00:00.000Z']);

  it('clocks back: a time that comes twice is not guessed, Claude is told to ask which', async () => {
    route.mockResolvedValue(BACK);
    const result = await read({ date: '2026-10-25', time: '02:00' });
    expect(result).toMatchObject({ ok: false, error: 'time_comes_twice' });
    expect(result.ok === false && result.message).toContain('"occurrence"');
    expect(route).not.toHaveBeenCalled();
  });

  it('clocks back: "first" books the earlier instant, "second" the later, and the proposal says which', async () => {
    route.mockResolvedValue(BACK);
    expect(await read({ date: '2026-10-25', time: '02:00', occurrence: 'first' })).toMatchObject({
      call: { body: { start: '2026-10-25T00:00:00.000Z' } },
      facts: { start: '02:00', end: '02:00', secondTime: false },
    });
    expect(await read({ date: '2026-10-25', time: '02:00', occurrence: 'second' })).toMatchObject({
      call: { body: { start: '2026-10-25T01:00:00.000Z' } },
      facts: { start: '02:00', end: '03:00', secondTime: true },
    });
  });

  it('clocks back: a time of that night that comes once takes "first" or nothing, never "second"', async () => {
    route.mockResolvedValue(BACK);
    expect(await read({ date: '2026-10-25', time: '01:00' })).toMatchObject({ ok: true, call: { body: { start: '2026-10-24T23:00:00.000Z' } } });
    expect(await read({ date: '2026-10-25', time: '01:00', occurrence: 'first' })).toMatchObject({ ok: true });
    expect(await read({ date: '2026-10-25', time: '03:00', occurrence: 'second' })).toMatchObject({ ok: false, error: 'time_comes_once' });
  });

  it('on any other day "second" is refused', async () => {
    expect(await read({ date: '2026-11-24', time: '10:00', occurrence: 'second' })).toMatchObject({ ok: false, error: 'time_comes_once' });
    expect(route).not.toHaveBeenCalled();
  });

  it('clocks forward (29 March 2026): a time that does not exist is an error, not moved to another', async () => {
    for (const time of ['02:00', '02:30']) {
      const result = await read({ date: '2026-03-29', time });
      expect(result).toMatchObject({ ok: false, error: 'time_does_not_exist' });
    }
    expect(route).not.toHaveBeenCalled();
  });

  it('clocks forward: the times around the gap are booked as they read', async () => {
    route.mockResolvedValue(view('2026-03-29', '2026-03-28T23:00:00.000Z', '2026-03-29T22:00:00.000Z', ['2026-03-29T00:00:00.000Z', '2026-03-29T01:00:00.000Z']));
    expect(await read({ date: '2026-03-29', time: '01:00' })).toMatchObject({ call: { body: { start: '2026-03-29T00:00:00.000Z' } }, facts: { start: '01:00', end: '03:00' } });
    expect(await read({ date: '2026-03-29', time: '03:00' })).toMatchObject({ call: { body: { start: '2026-03-29T01:00:00.000Z' } }, facts: { start: '03:00', end: '04:00' } });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('book_appointment: the words of the proposal and the result (5.5 rule 2, 8.3)', () => {
  const FACTS: BookingSummary = { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', note: 'Bring the forms', secondTime: false, person: null, over: null };

  it('the summary is the fixed text of the language, filled with the facts', () => {
    expect(tool.confirmation.summary(ASSISTANT_TEXTS_EN, FACTS)).toBe('Book an appointment on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit). Note: "Bring the forms"');
    expect(tool.confirmation.summary(ASSISTANT_TEXTS_IT, FACTS)).toBe('Prenotare un appuntamento per martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit). Nota: «Bring the forms»');
  });

  it('the summary of a booking by the Administrator names the person', () => {
    expect(tool.confirmation.summary(ASSISTANT_TEXTS_EN, { ...FACTS, person: 'Alice Rossi' })).toBe(
      'Book an appointment for Alice Rossi on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit). Note: "Bring the forms"',
    );
    expect(tool.confirmation.summary(ASSISTANT_TEXTS_IT, { ...FACTS, person: 'Alice Rossi' })).toBe(
      'Prenotare per Alice Rossi un appuntamento per martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit). Nota: «Bring the forms»',
    );
  });

  it('gives Claude the appointment as booked, in local times, with its id', () => {
    const appointment = {
      appointmentId: '01JD0000000000000000APPT01',
      date: '2026-11-24',
      start: '2026-11-24T09:00:00.000Z',
      end: '2026-11-24T10:00:00.000Z',
      typeId: TYPE,
      typeName: 'Visit',
      status: 'booked',
      note: 'Bring the forms',
      cancellableUntil: '2026-11-23T09:00:00.000Z',
    };
    const { fields } = tool.toModel(appointment, USER);
    expect(fields.appointment).toMatchObject({ id: '01JD0000000000000000APPT01', date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit' });
    // A User's own: whose it is is not said.
    expect(fields.appointment).not.toHaveProperty('user');
    expect(fields.appointment).not.toHaveProperty('userId');
    // The Administrator's: the name of the User booked for, with the identifier.
    expect(tool.toModel({ ...appointment, cancellableUntil: null, user: PEOPLE.alice }, ADMIN).fields.appointment).toMatchObject({ user: 'Alice Rossi', userId: ALICE_ID });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md; R-… rules and D…
// decisions those of docs/SHARED_CALENDAR_SPEC.md.
describe('book_appointment and the capacity of a type (8.2, R-BOOK-07, R-BOOK-12, R-BOOK-13)', () => {
  const asAdmin = (input: Record<string, unknown>) => tool.confirmation.read({ calendarId: CALENDAR, ...input }, ADMIN, route);
  // An active appointment of the day, as the Administrator's view gives it.
  // `who` is null for an appointment of an account that is gone.
  const appointment = (id: string, who: keyof typeof PEOPLE | null, start: string, end: string, status = 'booked') => ({
    appointmentId: id,
    user: who === null ? null : PEOPLE[who],
    date: '2026-11-24',
    start,
    end,
    typeId: TYPE,
    typeName: 'Swimming Pool',
    status,
  });
  // Tuesday's 10:00 (09:00Z) of a type that holds 3, with these appointments and places left.
  const pool = (placesLeft: number, appointments: unknown[]) => {
    const day = structuredClone(TUESDAY);
    day.body.days[0]!.windows[0]!.typeName = 'Swimming Pool';
    for (const slot of day.body.days[0]!.slots) Object.assign(slot, { capacity: 3, placesLeft: 3 });
    day.body.days[0]!.slots[0]!.placesLeft = placesLeft;
    day.body.appointments = appointments;
    return day;
  };
  const THREE = [
    appointment('A1', 'bob', '2026-11-24T09:00:00.000Z', '2026-11-24T10:00:00.000Z'),
    appointment('A2', 'carol', '2026-11-24T09:00:00.000Z', '2026-11-24T10:00:00.000Z'),
    appointment('A3', null, '2026-11-24T09:00:00.000Z', '2026-11-24T10:00:00.000Z'),
  ];
  const routes = (day: RouteAnswer) => route.mockImplementation((_handler, call) => Promise.resolve((call as { routeKey: string }).routeKey === USERS_ROUTE ? USERS : day));

  it('a full slot is refused without overbook, and proposed with it: the route is sent overbook, the sentence says the people it will hold', async () => {
    routes(pool(0, THREE));
    expect(await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: false, error: 'no_free_slot' });
    const result = await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook: true });
    expect(result).toMatchObject({
      ok: true,
      call: { body: { start: '2026-11-24T09:00:00.000Z', userId: ALICE_ID, overbook: true } },
      place: { slot: 'slot 2026-11-24T09:00:00.000Z', left: 0, who: ALICE_ID, overbook: true },
      facts: { type: 'Swimming Pool', over: { people: 4, capacity: 3 } },
    });
    expect(result.ok && tool.confirmation.summary(ASSISTANT_TEXTS_EN, result.facts)).toBe(
      'Book an appointment for Alice Rossi on Tuesday 24 November 2026, from 10:00 to 11:00 (Swimming Pool). Over the capacity: it will hold 4 people, its capacity is 3.',
    );
  });

  it('a time already over its capacity says its true number; cancelled appointments and touching ones are not counted', async () => {
    const more = [
      ...THREE,
      appointment('A4', null, '2026-11-24T09:30:00.000Z', '2026-11-24T10:00:00.000Z'),
      appointment('A5', 'carol', '2026-11-24T09:00:00.000Z', '2026-11-24T10:00:00.000Z', 'cancelled'),
      appointment('A6', null, '2026-11-24T10:00:00.000Z', '2026-11-24T11:00:00.000Z'),
    ];
    routes(pool(0, more));
    expect(await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook: true })).toMatchObject({ ok: true, facts: { over: { people: 5, capacity: 3 } } });
  });

  it('overbook on a slot with a place left is not an error: it is sent, and the sentence says nothing more', async () => {
    routes(pool(1, THREE.slice(0, 2)));
    const result = await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook: true });
    expect(result).toMatchObject({ ok: true, call: { body: { overbook: true } }, place: { left: 1, overbook: true }, facts: { over: null } });
    // overbook false is not sent.
    const plain = await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook: false });
    expect(plain.ok && plain.call.body).toEqual({ start: '2026-11-24T09:00:00.000Z', userId: ALICE_ID });
  });

  it('user_busy at the proposal: the User the Administrator books for holds an appointment over the time, named by its time and type, overbook or not', async () => {
    routes(pool(2, [appointment('A1', 'alice', '2026-11-24T09:30:00.000Z', '2026-11-24T10:30:00.000Z'), appointment('A2', 'alice', '2026-11-24T09:15:00.000Z', '2026-11-24T09:45:00.000Z')]));
    for (const overbook of [false, true]) {
      const result = await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00', overbook });
      expect(result).toMatchObject({ ok: false, error: 'user_busy' });
      // The earliest of the two is named.
      expect(result.ok === false && result.message).toContain('Alice Rossi already has an appointment at this time: on 2026-11-24 from 10:15 to 10:45 (Swimming Pool)');
      // Named to Claude by first and last name, never by identifier.
      expect(result.ok === false && result.message).not.toContain(ALICE_ID);
    }
  });

  it('user_busy is not met by an appointment that touches the time, a cancelled one, or another User\'s', async () => {
    routes(
      pool(2, [
        appointment('A1', 'alice', '2026-11-24T08:00:00.000Z', '2026-11-24T09:00:00.000Z'),
        appointment('A2', 'alice', '2026-11-24T10:00:00.000Z', '2026-11-24T11:00:00.000Z'),
        appointment('A3', 'alice', '2026-11-24T09:00:00.000Z', '2026-11-24T10:00:00.000Z', 'cancelled'),
        appointment('A4', 'bob', '2026-11-24T09:00:00.000Z', '2026-11-24T10:00:00.000Z'),
      ]),
    );
    expect(await asAdmin({ userId: ALICE_ID, date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: true, place: { left: 2 } });
  });

  it("a User's booking of a slot with places left takes one place, as the person asking", async () => {
    route.mockResolvedValue(pool(2, []));
    expect(await read({ date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: true, place: { slot: 'slot 2026-11-24T09:00:00.000Z', left: 2, who: '', overbook: false }, facts: { over: null } });
  });
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('book_appointment over several calendars (6.2, 11.1, K4)', () => {
  it("the Administrator of the calendar who names no User gets no proposal, and nothing is read: the schema lets it through for the person's other calendars only", async () => {
    const result = await tool.confirmation.read({ calendarId: CALENDAR, date: '2026-11-24', time: '10:00' }, ADMIN, route);
    expect(result).toMatchObject({ ok: false, error: 'invalid_input' });
    expect((result as { message: string }).message).toContain('"userId"');
    expect(route).not.toHaveBeenCalled();
  });

  it('the facts are read in the calendar named, and the booking goes to that calendar', async () => {
    const OTHER = '00000000000000000000000001';
    const result = await tool.confirmation.read({ calendarId: OTHER, date: '2026-11-24', time: '10:00' }, USER, route);
    expect(route).toHaveBeenCalledWith(getCalendar, expect.objectContaining({ path: `/calendars/${OTHER}/view`, pathParameters: { calendarId: OTHER } }));
    expect(result).toMatchObject({ ok: true, call: { path: `/calendars/${OTHER}/appointments`, pathParameters: { calendarId: OTHER } } });
  });

  it("a User's time that is taken by their own appointment in another calendar: user_busy, which says when and never where", async () => {
    // The route offers no slot over the person's busy time elsewhere: 10:00 is not among the free slots.
    const day = view('2026-11-24', '2026-11-24T08:00:00.000Z', '2026-11-24T11:00:00.000Z', ['2026-11-24T10:00:00.000Z']);
    day.body.busyElsewhere = [{ start: '2026-11-24T09:30:00.000Z', end: '2026-11-24T10:00:00.000Z' }];
    route.mockResolvedValue(day);

    const result = await read({ date: '2026-11-24', time: '10:00' });
    expect(result).toMatchObject({ ok: false, error: 'user_busy' });
    const { message } = result as { message: string };
    expect(message).toContain('in another of their calendars on 2026-11-24 at 10:00');
    expect(message).toContain('list_appointments');
    expect(message).not.toContain(CALENDAR);

    // A busy time that only touches the hour asked leaves the plain answer: there is no slot.
    day.body.busyElsewhere = [{ start: '2026-11-24T08:00:00.000Z', end: '2026-11-24T09:00:00.000Z' }];
    expect(await read({ date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: false, error: 'no_free_slot' });
  });
});
