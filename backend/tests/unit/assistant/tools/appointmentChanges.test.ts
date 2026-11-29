import { ASSISTANT_TEXTS_EN, ASSISTANT_TEXTS_IT, FORMER_USER, type AppointmentSummary, type MoveSummary, type NoteSummary } from '@shared-calendar/shared';
import { cancelAppointment, cancelAppointmentDefinition } from '../../../../src/assistant/tools/cancelAppointment';
import { changeAppointment, changeAppointmentDefinition } from '../../../../src/assistant/tools/changeAppointment';
import { setAppointmentNote, setAppointmentNoteDefinition } from '../../../../src/assistant/tools/setAppointmentNote';
import { forClaude, isChange, type ChangeTool, type RouteAnswer, type ToolCall, type ToolContext } from '../../../../src/assistant/tools/tool';
import { handler as getCalendar } from '../../../../src/handlers/getCalendar';
import { handler as listAppointments } from '../../../../src/handlers/listAppointments';

// The calendar every input of these tests names.
const CALENDAR = '00000000000000000000000000';

// The two routes the three tools read their facts through are replaced by `route`, the function
// a confirmation is given to call a route with: no handler runs and nothing is read. The
// calendar's zone is Europe/Rome.
const USER: ToolContext = { timeZone: 'Europe/Rome', role: 'user' };
const ADMIN: ToolContext = { timeZone: 'Europe/Rome', role: 'admin' };
const route = vi.fn<(handler: unknown, call: ToolCall) => Promise<RouteAnswer>>();

const VISIT = '01JD00000000000000000TYPE1';
const CHECKUP = '01JD00000000000000000TYPE2';
const TUESDAY = '01JD0000000000000000APPT01';
const WEDNESDAY = '01JD0000000000000000APPT02';
const CANCELLED = '01JD0000000000000000APPT03';
const UNKNOWN = '01JD0000000000000000APPT99';

// The appointments GET /calendars/{calendarId}/appointments answers the person, those that have not ended,
// cancelled ones included: Tuesday 24 November 2026 at 10:00 with a note, Wednesday at 11:00
// without, and one cancelled. As a User is answered them: whose each is is not said.
const appointment = (appointmentId: string, day: number, hourUtc: string, over: Record<string, unknown> = {}) => ({
  appointmentId,
  date: `2026-11-${day}`,
  start: `2026-11-${day}T${hourUtc}:00:00.000Z`,
  end: `2026-11-${day}T${String(Number(hourUtc) + 1).padStart(2, '0')}:00:00.000Z`,
  typeId: VISIT,
  typeName: 'Visit',
  note: null,
  status: 'booked',
  cancellableUntil: `2026-11-${day - 1}T${hourUtc}:00:00.000Z`,
  ...over,
});
const LIST = { status: 200, body: { appointments: [appointment(TUESDAY, 24, '09', { note: 'First visit' }), appointment(WEDNESDAY, 25, '10'), appointment(CANCELLED, 26, '09', { status: 'cancelled', cancellableUntil: null })] } };
// Thursday 26 November 2026, open 09:00-12:00 local under the type "Checkup", 09:00 and 11:00 free.
const THURSDAY = {
  status: 200,
  body: {
    days: [
      {
        date: '2026-11-26',
        weekday: 4,
        windows: [{ start: '2026-11-26T08:00:00.000Z', end: '2026-11-26T11:00:00.000Z', typeId: CHECKUP, typeName: 'Checkup' }],
        slots: ['08', '10'].map((hour) => ({ start: `2026-11-26T${hour}:00:00.000Z`, end: `2026-11-26T${String(Number(hour) + 1).padStart(2, '0')}:00:00.000Z`, typeId: CHECKUP, capacity: 1, placesLeft: 1 })),
        busy: [],
      },
    ],
    appointments: [] as unknown[],
    busyElsewhere: [] as { start: string; end: string }[],
  },
};
// Whose an appointment is, as the Administrator is answered it: the identifier and the names, or
// null for an account that is gone.
const ALICE = { userId: 'sub-alice', givenName: 'Alice', familyName: 'Rossi' };
const BOB = { userId: 'sub-bob', givenName: 'Bob', familyName: 'Bianchi' };
const CAROL = { userId: 'sub-carol', givenName: 'Carol', familyName: 'Verdi' };
const ofUser = (user: typeof ALICE | null, list = LIST) => ({ status: 200, body: { appointments: list.body.appointments.map((one) => ({ ...one, user, cancellableUntil: null })) } });
// The route as it answers the Administrator: the same appointments, each with its User, alice.
const asAdmin = (user: typeof ALICE | null = ALICE, day: RouteAnswer = THURSDAY) => route.mockImplementation((_handler, call) => Promise.resolve(call.routeKey === 'GET /calendars/{calendarId}/view' ? day : ofUser(user)));
const LIST_CALL = { routeKey: 'GET /calendars/{calendarId}/appointments', path: `/calendars/${CALENDAR}/appointments`, pathParameters: { calendarId: CALENDAR }, query: { upcoming: 'true', status: 'all' } };

const cancel = cancelAppointment as ChangeTool<Record<string, unknown>, AppointmentSummary>;
const move = changeAppointment as ChangeTool<Record<string, unknown>, MoveSummary>;
const note = setAppointmentNote as ChangeTool<Record<string, unknown>, NoteSummary>;
const DEFINITIONS = [cancelAppointmentDefinition, changeAppointmentDefinition, setAppointmentNoteDefinition];
// One valid input of each tool about the appointment with this id.
const inputs = (appointmentId: string): [ChangeTool<Record<string, unknown>, unknown>, Record<string, unknown>][] => [
  [cancel as never, { appointmentId }],
  [move as never, { appointmentId, date: '2026-11-26', time: '09:00' }],
  [note as never, { appointmentId, note: 'Bring the forms' }],
];

beforeEach(() => {
  vi.resetAllMocks();
  route.mockImplementation((_handler, call) => Promise.resolve(call.routeKey === 'GET /calendars/{calendarId}/view' ? THURSDAY : LIST));
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('cancel_appointment, change_appointment and set_appointment_note: what Claude is given (3, 8.2)', () => {
  it('each is a change, offered to both roles, and holds no handler of its route', () => {
    expect(DEFINITIONS.map((definition) => definition.name)).toEqual(['cancel_appointment', 'change_appointment', 'set_appointment_note']);
    for (const definition of DEFINITIONS) expect(definition).toMatchObject({ kind: 'change', roles: ['admin', 'user'] });
    for (const tool of [cancelAppointment, changeAppointment, setAppointmentNote]) {
      expect(isChange(tool)).toBe(true);
      expect(tool).not.toHaveProperty('toHandler');
    }
  });

  it('each description says that calling the tool changes nothing by itself', () => {
    for (const definition of DEFINITIONS) {
      expect(definition.description).toMatch(/Calling this tool \w+ nothing by itself/);
      expect(definition.description).toContain('presses the confirm button');
    }
  });

  it("the schemas are the same for both roles, but for the Administrator's overbook of a move: an appointment is named by its id, never by a date", () => {
    for (const definition of [cancelAppointmentDefinition, setAppointmentNoteDefinition]) expect(forClaude(definition, 'admin')).toEqual(forClaude(definition, 'user'));
    const forAdmin = forClaude(changeAppointmentDefinition, 'admin');
    expect(Object.keys(forAdmin.input_schema.properties as object)).toEqual(['calendarId', 'appointmentId', 'date', 'time', 'occurrence', 'overbook']);
    expect(forAdmin.description).toContain('"overbook": true');
    expect(forClaude(changeAppointmentDefinition, 'user').description).not.toContain('overbook');
    expect(changeAppointmentDefinition.input('user').safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, date: '2026-11-26', time: '09:00', overbook: true }).success).toBe(false);
    expect(changeAppointmentDefinition.input('admin').safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, date: '2026-11-26', time: '09:00', overbook: true }).success).toBe(true);
    expect(forClaude(cancelAppointmentDefinition, 'user').input_schema).toEqual({
      type: 'object',
      properties: {
        calendarId: { type: 'string', pattern: expect.any(String), description: expect.stringContaining('list_my_calendars') },
        appointmentId: { type: 'string', pattern: expect.any(String), description: expect.stringContaining('The id of the appointment') },
      },
      required: ['calendarId', 'appointmentId'],
      additionalProperties: false,
    });
    const moving = forClaude(changeAppointmentDefinition, 'user').input_schema;
    expect(Object.keys(moving.properties as object)).toEqual(['calendarId', 'appointmentId', 'date', 'time', 'occurrence']);
    expect(moving.required).toEqual(['calendarId', 'appointmentId', 'date', 'time']);
    const noting = forClaude(setAppointmentNoteDefinition, 'user').input_schema;
    expect(Object.keys(noting.properties as object)).toEqual(['calendarId', 'appointmentId', 'note']);
    expect(noting.required).toEqual(['calendarId', 'appointmentId', 'note']);
    // A text or null: the schema says so to Claude.
    expect((noting.properties as Record<string, unknown>).note).toMatchObject({ type: ['string', 'null'] });
  });

  it('refuse an id that is not one, a missing id and a field they do not have', () => {
    for (const [tool, input] of inputs(TUESDAY)) {
      const schema = tool.definition.input('user');
      expect(schema.safeParse({ calendarId: CALENDAR, ...input }).success).toBe(true);
      expect(schema.safeParse({ calendarId: CALENDAR, ...input, appointmentId: 'tuesday-at-ten' }).success).toBe(false);
      expect(schema.safeParse({ calendarId: CALENDAR, ...input, appointmentId: undefined }).success).toBe(false);
      expect(schema.safeParse({ calendarId: CALENDAR, ...input, username: 'bob' }).success).toBe(false);
      expect(schema.safeParse({ calendarId: CALENDAR, ...input, userId: '11111111-1111-4111-8111-111111111111' }).success).toBe(false);
    }
  });

  it('a move takes no note, no end and no type; a note must be said: a text, or null to remove it, never an empty text or nothing', () => {
    const moving = changeAppointmentDefinition.input('user');
    for (const extra of [{ note: 'x' }, { end: '11:00' }, { typeId: VISIT }]) expect(moving.safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, date: '2026-11-26', time: '09:00', ...extra }).success).toBe(false);
    expect(moving.safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, date: '2026-11-26', time: '09:00', occurrence: 'second' }).success).toBe(true);
    const noting = setAppointmentNoteDefinition.input('admin');
    expect(noting.safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, note: null }).success).toBe(true);
    expect(noting.safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY }).success).toBe(false);
    expect(noting.safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, note: '' }).success).toBe(false);
    expect(noting.safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, note: '  \n ' }).success).toBe(false);
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md, and the R-… rules
// are those of docs/SHARED_CALENDAR_SPEC.md.
describe('the appointment an id stands for (5.5 rule 2)', () => {
  it('is looked for among the appointments that have not ended, cancelled ones included, as GET /calendars/{calendarId}/appointments answers the person', async () => {
    for (const [tool, input] of inputs(TUESDAY)) {
      route.mockClear();
      expect(await tool.confirmation.read({ calendarId: CALENDAR, ...input }, USER, route)).toMatchObject({ ok: true });
      expect(route).toHaveBeenCalledWith(listAppointments, LIST_CALL);
    }
  });

  it('an id that is not in that list gives no proposal: unknown, ended, or another person\'s for a User, whose list holds their own only (R-PERM-01)', async () => {
    for (const [tool, input] of inputs(UNKNOWN)) {
      const result = await tool.confirmation.read({ calendarId: CALENDAR, ...input }, USER, route);
      expect(result).toMatchObject({ ok: false, error: 'appointment_not_found' });
      expect(result.ok === false && result.message).toContain('list_appointments');
    }
    // The day a move would go to is not read for an appointment that is not found.
    expect(route).not.toHaveBeenCalledWith(getCalendar, expect.anything());
  });

  it('a cancelled appointment gives no proposal, with the code its routes answer (R-CAN-02)', async () => {
    for (const [tool, input] of inputs(CANCELLED)) expect(await tool.confirmation.read({ calendarId: CALENDAR, ...input }, USER, route)).toMatchObject({ ok: false, error: 'appointment_not_active' });
  });

  it('no proposal when the appointments cannot be read: the refusal of the route, or a failure without one', async () => {
    route.mockResolvedValue({ status: 403, body: { error: 'forbidden', message: 'Not allowed for this account' } });
    expect(await cancel.confirmation.read({ calendarId: CALENDAR, appointmentId: TUESDAY }, USER, route)).toEqual({ ok: false, error: 'forbidden', message: 'Not allowed for this account' });
    route.mockResolvedValue({ status: 500, body: null });
    expect(await cancel.confirmation.read({ calendarId: CALENDAR, appointmentId: TUESDAY }, USER, route)).toEqual({ ok: false, error: 'internal_error', message: 'The appointments could not be read.' });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('cancel_appointment: the facts, the words and the result (5.5 rule 2, 8.3)', () => {
  it("gives what the route will be sent, no body, and the appointment's day, times and type; whose it is for the Administrator only", async () => {
    expect(await cancel.confirmation.read({ calendarId: CALENDAR, appointmentId: TUESDAY }, USER, route)).toEqual({
      ok: true,
      call: { routeKey: 'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel', path: `/calendars/${CALENDAR}/appointments/${TUESDAY}/cancel`, pathParameters: { appointmentId: TUESDAY, calendarId: CALENDAR } },
      subjects: [`appointment ${TUESDAY}`],
      facts: { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', person: null },
    });
    asAdmin();
    expect(await cancel.confirmation.read({ calendarId: CALENDAR, appointmentId: TUESDAY }, ADMIN, route)).toMatchObject({ facts: { date: '2026-11-24', start: '10:00', person: 'Alice Rossi' } });
  });

  it('for the Administrator, an appointment of an account that is gone is of a former user: the facts hold the mark, the sentence the words of the language', async () => {
    asAdmin(null);
    const result = await cancel.confirmation.read({ calendarId: CALENDAR, appointmentId: TUESDAY }, ADMIN, route);
    expect(result).toMatchObject({ ok: true, facts: { person: FORMER_USER } });
    expect(result.ok && cancel.confirmation.summary(ASSISTANT_TEXTS_EN, result.facts)).toBe('Cancel the appointment of a former user on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit).');
    expect(result.ok && cancel.confirmation.summary(ASSISTANT_TEXTS_IT, result.facts)).toBe("Annullare l'appuntamento di un ex utente di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit).");
  });

  it('the summary is the fixed text of the language, for a User and for the Administrator', () => {
    const own: AppointmentSummary = { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', person: null };
    expect(cancel.confirmation.summary(ASSISTANT_TEXTS_EN, own)).toBe('Cancel the appointment on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit).');
    expect(cancel.confirmation.summary(ASSISTANT_TEXTS_IT, own)).toBe("Annullare l'appuntamento di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit).");
    expect(cancel.confirmation.summary(ASSISTANT_TEXTS_EN, { ...own, person: 'Alice Rossi' })).toBe('Cancel the appointment of Alice Rossi on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit).');
    expect(cancel.confirmation.summary(ASSISTANT_TEXTS_IT, { ...own, person: 'Alice Rossi' })).toBe("Annullare l'appuntamento di Alice Rossi di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit).");
  });

  it('gives Claude the appointment as the calendar now holds it: cancelled, in local times', () => {
    const { fields } = cancel.toModel(appointment(TUESDAY, 24, '09', { status: 'cancelled', cancellableUntil: null }), USER);
    expect(fields).toEqual({ appointment: { id: TUESDAY, date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', note: null, status: 'cancelled' } });
  });

  it('gives Claude whose it was for the Administrator only: the name with the identifier, or a former user with none', () => {
    const cancelled = appointment(TUESDAY, 24, '09', { status: 'cancelled', cancellableUntil: null });
    expect(cancel.toModel({ ...cancelled, user: ALICE }, ADMIN).fields).toEqual({
      appointment: { id: TUESDAY, date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', user: 'Alice Rossi', userId: 'sub-alice', note: null, status: 'cancelled' },
    });
    expect(cancel.toModel({ ...cancelled, user: null }, ADMIN).fields).toEqual({
      appointment: { id: TUESDAY, date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', user: 'a former user', userId: null, note: null, status: 'cancelled' },
    });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md, and the R-… rules
// are those of docs/SHARED_CALENDAR_SPEC.md.
describe('change_appointment: the facts, the words and the result (5.5 rule 2, 8.3)', () => {
  const read = (input: Record<string, unknown>, context = USER) => move.confirmation.read({ calendarId: CALENDAR, ...input }, context, route);

  it('reads the appointment and the day it goes to, and gives the old time, the new slot with its end and its type, and a request with the new start alone (R-CHG-03: the note is kept)', async () => {
    const result = await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' });

    expect(route).toHaveBeenCalledTimes(2);
    expect(route).toHaveBeenCalledWith(listAppointments, LIST_CALL);
    expect(route).toHaveBeenCalledWith(getCalendar, { routeKey: 'GET /calendars/{calendarId}/view', path: `/calendars/${CALENDAR}/view`, pathParameters: { calendarId: CALENDAR }, query: { from: '2026-11-26', to: '2026-11-26' } });
    expect(result).toEqual({
      ok: true,
      call: {
        routeKey: 'POST /calendars/{calendarId}/appointments/{appointmentId}/change',
        path: `/calendars/${CALENDAR}/appointments/${TUESDAY}/change`,
        pathParameters: { appointmentId: TUESDAY, calendarId: CALENDAR },
        body: { start: '2026-11-26T08:00:00.000Z' },
      },
      subjects: [`appointment ${TUESDAY}`],
      place: { slot: 'slot 2026-11-26T08:00:00.000Z', left: 1, who: '', overbook: false },
      facts: {
        appointment: { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', person: null },
        to: { date: '2026-11-26', start: '09:00', end: '10:00', type: 'Checkup', secondTime: false, over: null },
      },
    });
  });

  it('names whose appointment it is for the Administrator: the name in the facts, the identifier in the place', async () => {
    asAdmin();
    expect(await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' }, ADMIN)).toMatchObject({ facts: { appointment: { person: 'Alice Rossi' } }, place: { who: 'sub-alice' } });
  });

  it("the Administrator's move of an appointment of an account that is gone: a former user, nobody's place, and no appointment of another counts as theirs", async () => {
    // Another appointment over the new time, of an account that is gone too: it is not the same person's.
    asAdmin(null, pool(2, [at('B1', null, '08:30', '09:30')]));
    const result = await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' }, ADMIN);
    expect(result).toMatchObject({ ok: true, facts: { appointment: { person: FORMER_USER } }, place: { who: '', left: 2 } });
    expect(result.ok && move.confirmation.summary(ASSISTANT_TEXTS_EN, result.facts)).toContain('Move the appointment of a former user on Tuesday');
    expect(result.ok && move.confirmation.summary(ASSISTANT_TEXTS_IT, result.facts)).toContain("Spostare l'appuntamento di un ex utente di martedì");
  });

  // Thursday's 09:00 (08:00Z) of a type that holds 3, with these appointments of the day and these
  // places left, as the Administrator's view gives them.
  const pool = (placesLeft: number, appointments: unknown[]) => {
    const day = structuredClone(THURSDAY);
    day.body.days[0]!.windows[0]!.typeName = 'Swimming Pool';
    Object.assign(day.body.days[0]!.slots[0]!, { capacity: 3, placesLeft });
    day.body.appointments = appointments;
    return day;
  };
  const on = (day: RouteAnswer) => route.mockImplementation((_handler, call) => Promise.resolve(call.routeKey === 'GET /calendars/{calendarId}/view' ? day : LIST));
  // An appointment of the day: with its User as the Administrator's view gives it, or `undefined`
  // for a User's view, which says of nobody whose an appointment is.
  const at = (appointmentId: string, user: typeof ALICE | null | undefined, startUtc: string, endUtc: string, status = 'booked') => ({
    ...appointment(appointmentId, 26, '08', { ...(user !== undefined && { user }), status, typeName: 'Swimming Pool' }),
    start: `2026-11-26T${startUtc}:00.000Z`,
    end: `2026-11-26T${endUtc}:00.000Z`,
  });
  const FULL = [at('B1', BOB, '08:00', '09:00'), at('B2', CAROL, '08:00', '09:00'), at('B3', null, '08:00', '09:00')];

  it("the Administrator's move into a full slot: refused without overbook, proposed with it, the route sent overbook and the sentence the people", async () => {
    asAdmin(ALICE, pool(0, FULL));
    expect(await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' }, ADMIN)).toMatchObject({ ok: false, error: 'no_free_slot' });
    const result = await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00', overbook: true }, ADMIN);
    expect(result).toMatchObject({
      ok: true,
      call: { body: { start: '2026-11-26T08:00:00.000Z', overbook: true } },
      place: { left: 0, who: 'sub-alice', overbook: true },
      facts: { to: { type: 'Swimming Pool', over: { people: 4, capacity: 3 } } },
    });
    expect(result.ok && move.confirmation.summary(ASSISTANT_TEXTS_EN, result.facts)).toBe(
      'Move the appointment of Alice Rossi on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit), to Thursday 26 November 2026, from 09:00 to 10:00 (Swimming Pool). Over the capacity: it will hold 4 people, its capacity is 3.',
    );
  });

  it("user_busy at the proposal of the Administrator's move: another appointment of the same User over the new time, the moved one left out", async () => {
    asAdmin(ALICE, pool(2, [at('B0', BOB, '08:00', '09:00'), at('B1', ALICE, '08:30', '09:30')]));
    const result = await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' }, ADMIN);
    expect(result).toMatchObject({ ok: false, error: 'user_busy' });
    // The person is named to Claude by first and last name, never by identifier.
    expect(result.ok === false && result.message).not.toContain('sub-alice');
    expect(result.ok === false && result.message).toContain('Alice Rossi already has an appointment at this time: on 2026-11-26 from 09:30 to 10:30 (Swimming Pool)');
    // The moved appointment itself over the time is no refusal, and frees its place: with it
    // left out, two people of three are there.
    asAdmin(ALICE, pool(0, [{ ...at(TUESDAY, ALICE, '08:30', '09:30') }, at('B2', BOB, '08:00', '09:00'), at('B3', CAROL, '08:00', '09:00')]));
    expect(await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' }, ADMIN)).toMatchObject({ ok: true, place: { left: 1 }, facts: { to: { over: null } } });
  });

  it("a User's move never looks for user_busy: the route offers a User no slot over the User's own", async () => {
    on(pool(2, [at('B1', undefined, '08:30', '09:30')]));
    expect(await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' })).toMatchObject({ ok: true, place: { left: 2, who: '' } });
  });

  it.each([
    ['a slot that is not free', '10:00'],
    ['a time outside the open hours', '15:00'],
    ['a time on the 5-minute step that is no whole hour, inside the open hours', '09:10'],
  ])('no proposal for %s: Claude is told there is no free slot', async (_what, time) => {
    expect(changeAppointmentDefinition.input('user').safeParse({ calendarId: CALENDAR, appointmentId: TUESDAY, date: '2026-11-26', time }).success).toBe(true);
    const result = await read({ appointmentId: TUESDAY, date: '2026-11-26', time });
    expect(result).toMatchObject({ ok: false, error: 'no_free_slot' });
    expect(result.ok === false && result.message).toContain('get_calendar');
  });

  it('no proposal for the time the appointment already has, and the calendar is not read for it', async () => {
    expect(await read({ appointmentId: TUESDAY, date: '2026-11-24', time: '10:00' })).toMatchObject({ ok: false, error: 'same_time' });
    expect(route).not.toHaveBeenCalledWith(getCalendar, expect.anything());
  });

  it('no proposal when the day cannot be read', async () => {
    route.mockImplementation((_handler, call) => Promise.resolve(call.routeKey === 'GET /calendars/{calendarId}/view' ? { status: 500, body: null } : LIST));
    expect(await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00' })).toEqual({ ok: false, error: 'internal_error', message: 'The calendar could not be read.' });
  });

  it('the two nights the clocks change are told as in a booking, before anything is read', async () => {
    expect(await read({ appointmentId: TUESDAY, date: '2026-03-29', time: '02:00' })).toMatchObject({ ok: false, error: 'time_does_not_exist' });
    expect(await read({ appointmentId: TUESDAY, date: '2026-10-25', time: '02:00' })).toMatchObject({ ok: false, error: 'time_comes_twice' });
    expect(await read({ appointmentId: TUESDAY, date: '2026-11-26', time: '09:00', occurrence: 'second' })).toMatchObject({ ok: false, error: 'time_comes_once' });
    expect(route).not.toHaveBeenCalled();
  });

  it('the second of two equal times is the later instant, and the proposal says which', async () => {
    const night = structuredClone(THURSDAY);
    night.body.days[0]!.date = '2026-10-25';
    night.body.days[0]!.windows[0] = { start: '2026-10-24T22:00:00.000Z', end: '2026-10-25T23:00:00.000Z', typeId: CHECKUP, typeName: 'Checkup' };
    night.body.days[0]!.slots = [{ start: '2026-10-25T01:00:00.000Z', end: '2026-10-25T02:00:00.000Z', typeId: CHECKUP, capacity: 1, placesLeft: 1 }];
    route.mockImplementation((_handler, call) => Promise.resolve(call.routeKey === 'GET /calendars/{calendarId}/view' ? night : LIST));
    expect(await read({ appointmentId: TUESDAY, date: '2026-10-25', time: '02:00', occurrence: 'second' })).toMatchObject({
      call: { body: { start: '2026-10-25T01:00:00.000Z' } },
      facts: { to: { start: '02:00', end: '03:00', secondTime: true } },
    });
  });

  it('the summary is the fixed text of the language, for a User and for the Administrator', () => {
    const facts: MoveSummary = {
      appointment: { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', person: null },
      to: { date: '2026-11-26', start: '09:00', end: '10:00', type: 'Checkup', secondTime: false, over: null },
    };
    const ofAlice = { ...facts, appointment: { ...facts.appointment, person: 'Alice Rossi' } };
    expect(move.confirmation.summary(ASSISTANT_TEXTS_EN, facts)).toBe(
      'Move the appointment on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit), to Thursday 26 November 2026, from 09:00 to 10:00 (Checkup).',
    );
    expect(move.confirmation.summary(ASSISTANT_TEXTS_IT, facts)).toBe(
      "Spostare l'appuntamento di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit), a giovedì 26 novembre 2026, dalle 09:00 alle 10:00 (Checkup).",
    );
    expect(move.confirmation.summary(ASSISTANT_TEXTS_EN, ofAlice)).toBe(
      'Move the appointment of Alice Rossi on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit), to Thursday 26 November 2026, from 09:00 to 10:00 (Checkup).',
    );
    expect(move.confirmation.summary(ASSISTANT_TEXTS_IT, ofAlice)).toBe(
      "Spostare l'appuntamento di Alice Rossi di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit), a giovedì 26 novembre 2026, dalle 09:00 alle 10:00 (Checkup).",
    );
  });

  it('gives Claude the new appointment with its id, and which one it replaces', () => {
    const cancelled = appointment(TUESDAY, 24, '09', { status: 'cancelled', cancellableUntil: null, note: 'First visit' });
    const booked = appointment(WEDNESDAY, 26, '08', { typeName: 'Checkup', note: 'First visit' });
    expect(move.toModel({ cancelled, booked }, USER).fields).toEqual({
      appointment: { id: WEDNESDAY, date: '2026-11-26', start: '09:00', end: '10:00', type: 'Checkup', note: 'First visit', status: 'booked', cancellableUntil: '2026-11-25 09:00' },
      replaced: { id: TUESDAY, date: '2026-11-24', start: '10:00', end: '11:00', status: 'cancelled' },
    });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('set_appointment_note: the facts, the words and the result (5.5 rule 2, 8.3)', () => {
  const read = (input: Record<string, unknown>, context = USER) => note.confirmation.read({ calendarId: CALENDAR, ...input }, context, route);
  const call = (appointmentId: string, body: unknown) => ({ routeKey: 'PATCH /calendars/{calendarId}/appointments/{appointmentId}', path: `/calendars/${CALENDAR}/appointments/${appointmentId}`, pathParameters: { appointmentId, calendarId: CALENDAR }, body });

  it('gives the note as it would become, trimmed as the route takes it, and the note it replaces', async () => {
    expect(await read({ appointmentId: TUESDAY, note: '  Bring the forms \n' })).toEqual({
      ok: true,
      call: call(TUESDAY, { note: 'Bring the forms' }),
      subjects: [`appointment ${TUESDAY}`],
      facts: { appointment: { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', person: null }, note: 'Bring the forms', previous: 'First visit' },
    });
    asAdmin();
    expect(await read({ appointmentId: WEDNESDAY, note: 'Bring the forms' }, ADMIN)).toMatchObject({
      facts: { appointment: { date: '2026-11-25', start: '11:00', end: '12:00', person: 'Alice Rossi' }, note: 'Bring the forms', previous: null },
    });
  });

  it('null removes the note: the route is sent null, and the proposal shows the note that goes', async () => {
    expect(await read({ appointmentId: TUESDAY, note: null })).toMatchObject({ ok: true, call: call(TUESDAY, { note: null }), facts: { note: null, previous: 'First visit' } });
  });

  it('a note that changes nothing is not proposed: the same text, or nothing to remove', async () => {
    const same = await read({ appointmentId: TUESDAY, note: ' First visit ' });
    expect(same).toMatchObject({ ok: false, error: 'note_unchanged' });
    expect(same.ok === false && same.message).toContain('already has exactly this note');
    const none = await read({ appointmentId: WEDNESDAY, note: null });
    expect(none).toMatchObject({ ok: false, error: 'note_unchanged' });
    expect(none.ok === false && none.message).toContain('nothing to remove');
  });

  it('a note the route would refuse is refused here, and nothing is read', async () => {
    expect(await read({ appointmentId: TUESDAY, note: 'x'.repeat(501) })).toMatchObject({ ok: false, error: 'invalid_note' });
    expect(await read({ appointmentId: TUESDAY, note: 'a\u0007b' })).toMatchObject({ ok: false, error: 'invalid_note' });
    expect(route).not.toHaveBeenCalled();
  });

  it('the summary is the fixed text of the language: a note set, set over another, and removed', () => {
    const own = { date: '2026-11-24', start: '10:00', end: '11:00', type: 'Visit', person: null };
    const set: NoteSummary = { appointment: own, note: 'Bring the forms', previous: null };
    const replaced: NoteSummary = { appointment: { ...own, person: 'Alice Rossi' }, note: 'Bring the forms', previous: 'First visit' };
    const removed: NoteSummary = { appointment: own, note: null, previous: 'First visit' };
    expect(note.confirmation.summary(ASSISTANT_TEXTS_EN, set)).toBe('Set the note of the appointment on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit), to: "Bring the forms"');
    expect(note.confirmation.summary(ASSISTANT_TEXTS_IT, set)).toBe("Impostare la nota dell'appuntamento di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit): «Bring the forms»");
    expect(note.confirmation.summary(ASSISTANT_TEXTS_EN, replaced)).toBe(
      'Set the note of the appointment of Alice Rossi on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit), to: "Bring the forms" It replaces the note: "First visit"',
    );
    expect(note.confirmation.summary(ASSISTANT_TEXTS_IT, replaced)).toBe(
      "Impostare la nota dell'appuntamento di Alice Rossi di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit): «Bring the forms» Sostituisce la nota: «First visit»",
    );
    expect(note.confirmation.summary(ASSISTANT_TEXTS_EN, removed)).toBe('Remove the note of the appointment on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit). The note is: "First visit"');
    expect(note.confirmation.summary(ASSISTANT_TEXTS_IT, removed)).toBe("Togliere la nota dell'appuntamento di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit). La nota è: «First visit»");
  });

  it('gives Claude the appointment with its note as saved', () => {
    expect(note.toModel(appointment(TUESDAY, 24, '09', { note: 'Bring the forms' }), USER).fields).toMatchObject({ appointment: { id: TUESDAY, note: 'Bring the forms', status: 'booked' } });
  });
});
