import { CalendarIdParam, toInstant } from '@shared-calendar/shared';
import { z } from 'zod';
import { toolEvent } from '../../../../src/assistant/tools/event';
import { TOOLS } from '../../../../src/assistant/tools/list';
import { isChange, type ReadTool, type RouteAnswer, type ToolCall } from '../../../../src/assistant/tools/tool';

// Every tool of the assistant, one after the other, with one input its schema accepts and a
// calendar in which its change can be proposed: each request a tool makes of a route of the
// calendar or of e-mail, the reads of its facts and the request its proposal stores, names the
// calendar. The routes are replaced by `route`, which answers by the route's name: no handler runs.
// "Now" is Saturday 21 November 2026 in Europe/Rome.
const ZONE = 'Europe/Rome';
// The calendar every input of the test names, and the one no request may name.
const CALENDAR = '01JD0000000000000000000CA1';
const ADMIN = { timeZone: ZONE, role: 'admin' as const };
const NOW = '2026-11-21T14:05:00.000Z';
const STAMP = '2026-11-01T10:00:00.000Z';
const DAY = '2026-11-24';
const OWN_HOURS_DAY = '2026-11-25';

const VISIT = '01JD00000000000000000TYPE1';
const CALL = '01JD00000000000000000TYPE2';
const UNUSED = '01JD00000000000000000TYPE3';
const MORNING = '01JD000000000000000000PAT1';
const EXTRA = '01JD000000000000000000W1ND';
const BOOKED = '01JD0000000000000000APPT01';
const ALICE_ID = '11111111-1111-4111-8111-111111111111';
const ALICE = { userId: ALICE_ID, givenName: 'Alice', familyName: 'Rossi' };

const type = (typeId: string, name: string) => ({ typeId, name, capacity: 1, createdAt: STAMP, updatedAt: STAMP });
const window = (date: string, start: string, end: string, source: string, sourceId: string, typeId = VISIT) => ({
  start: toInstant(date, start, ZONE),
  end: toInstant(date, end, ZONE),
  typeId,
  typeName: typeId === VISIT ? 'Visit' : 'Phone call',
  source,
  sourceId,
});
// One day of the view: the morning of the weekly pattern, or hours of its own on the day that has
// them, an extra window in the evening, and the slot of nine o'clock free.
const dayOf = (date: string) => {
  const own = date === OWN_HOURS_DAY;
  const slot = { start: toInstant(date, '09:00', ZONE), end: toInstant(date, '10:00', ZONE), typeId: VISIT, capacity: 1, placesLeft: 1 };
  const windows = [window(date, '09:00', '12:00', own ? 'override' : 'pattern', own ? date : MORNING), window(date, '19:00', '20:00', 'one_off', EXTRA, CALL)];
  return { date, weekday: 2, windows, slots: [slot], busy: [], hasOverride: own };
};
const appointment = {
  appointmentId: BOOKED,
  date: '2026-11-26',
  start: toInstant('2026-11-26', '10:00', ZONE),
  end: toInstant('2026-11-26', '11:00', ZONE),
  typeId: VISIT,
  typeName: 'Visit',
  note: null,
  status: 'booked',
  cancellableUntil: null,
  user: ALICE,
};

// What each route answers, by what follows the calendar in its name.
const ANSWERS: Record<string, (call: ToolCall) => unknown> = {
  'GET /calendars/{calendarId}/view': (call) => ({ timeZone: ZONE, from: call.query?.from, to: call.query?.to, generatedAt: NOW, days: [dayOf(call.query?.from ?? DAY)], appointments: [], busyElsewhere: [] }),
  'GET /calendars/{calendarId}/appointments': () => ({ appointments: [appointment] }),
  'GET /calendars/{calendarId}/types': () => ({ types: [type(CALL, 'Phone call'), type(UNUSED, 'Unused'), type(VISIT, 'Visit')] }),
  'GET /calendars/{calendarId}/patterns': () => ({
    patterns: [{ patternId: MORNING, weekday: 2, start: '09:00', end: '12:00', typeId: VISIT, validFrom: '2026-11-02', validUntil: null, createdAt: STAMP, updatedAt: STAMP }],
  }),
  'GET /calendars/{calendarId}/settings': () => ({ timeZone: ZONE, cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null, updatedAt: null, updatedBy: null }),
  'GET /calendars/{calendarId}/users': () => ({ users: [{ ...ALICE, email: 'alice@example.com', invitedAt: STAMP, status: 'accepted', address: 'Via Roma 1', acceptedAt: STAMP }] }),
  'GET /me': () => ({ id: ALICE_ID, email: 'alice@example.com', givenName: 'Alice', familyName: 'Rossi', address: 'Via Roma 1', superuser: false, calendars: [], invitations: [] }),
};

// One input of each tool, by its name, without its calendar.
const WITHOUT_CALENDAR: Record<string, Record<string, unknown>> = {
  list_my_calendars: {},
  get_settings: {},
  list_types: {},
  get_calendar: { from: DAY, to: DAY },
  list_appointments: {},
  book_appointment: { date: DAY, time: '09:00', userId: ALICE_ID },
  cancel_appointment: { appointmentId: BOOKED },
  change_appointment: { appointmentId: BOOKED, date: DAY, time: '09:00' },
  set_appointment_note: { appointmentId: BOOKED, note: 'Bring the forms' },
  send_calendar_mail: { from: DAY, to: DAY },
  list_users: {},
  list_patterns: {},
  update_settings: { cancellationNoticeHours: 12 },
  create_type: { name: 'Yoga' },
  edit_type: { typeId: VISIT, name: 'Check-up' },
  delete_type: { typeId: UNUSED },
  create_pattern: { weekday: 'Wednesday', start: '09:00', end: '12:00', typeId: VISIT, validFrom: '2026-12-01' },
  update_pattern: { patternId: MORNING, weekday: 'Tuesday', start: '10:00', end: '12:00', typeId: VISIT, validFrom: '2026-11-02', validUntil: null },
  delete_pattern: { patternId: MORNING },
  set_date_override: { date: DAY, windows: [{ start: '10:00', end: '12:00', typeId: VISIT }] },
  delete_date_override: { date: OWN_HOURS_DAY },
  create_one_off_window: { date: DAY, start: '14:00', end: '15:00', typeId: VISIT },
  delete_one_off_window: { date: DAY, windowId: EXTRA },
};
// The one tool that is about no calendar.
const NO_CALENDAR = 'list_my_calendars';
const INPUTS = Object.fromEntries(Object.entries(WITHOUT_CALENDAR).map(([name, input]) => [name, name === NO_CALENDAR ? input : { calendarId: CALENDAR, ...input }]));

// The requests one tool makes: those its facts are read with, and the one it gives to be run.
async function callsOf(name: string): Promise<{ read: ToolCall[]; own: ToolCall }> {
  const tool = TOOLS.find((candidate) => candidate.definition.name === name)!;
  const input = tool.definition.input('admin').parse(INPUTS[name]) as Record<string, unknown>;
  if (!isChange(tool)) {
    const { request, also } = (tool as ReadTool<Record<string, unknown>>).toHandler;
    return { read: also ? [also.request(input, ADMIN)] : [], own: request(input, ADMIN) };
  }
  const read: ToolCall[] = [];
  const route = (_handler: unknown, call: ToolCall): Promise<RouteAnswer> => {
    read.push(call);
    return Promise.resolve({ status: 200, body: ANSWERS[call.routeKey]?.(call) ?? null });
  };
  const facts = await tool.confirmation.read(input, ADMIN, route);
  if (!facts.ok) throw new Error(`${name} could not be proposed: ${facts.error}`);
  return { read, own: facts.call };
}

// The address a route's name gives once each of its parameters is filled in.
const filled = (call: ToolCall) => call.routeKey.slice(call.routeKey.indexOf(' ') + 1).replace(/\{(\w+)\}/g, (_whole, parameter: string) => call.pathParameters?.[parameter] ?? '?');

beforeEach(() => {
  vi.stubEnv('MAIL_STAGE', 'on');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Test names: section numbers are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('every tool names its calendar (9.4)', () => {
  it('there is an input here for each tool of the list, and for nothing else', () => {
    expect(Object.keys(INPUTS).sort()).toEqual(TOOLS.map((tool) => tool.definition.name).sort());
  });

  it('every tool but the one that lists the calendars takes a calendarId, required, first in its input, for either role; that one takes none', () => {
    for (const { definition } of TOOLS) {
      for (const role of ['admin', 'user'] as const) {
        const schema = z.toJSONSchema(definition.input(role)) as { properties: Record<string, unknown>; required?: string[] };
        if (definition.name === NO_CALENDAR) {
          expect(definition.noCalendar).toBe(true);
          expect(schema.properties).toEqual({});
          continue;
        }
        expect(definition.noCalendar).toBeUndefined();
        expect(Object.keys(schema.properties)[0]).toBe('calendarId');
        expect(schema.required).toContain('calendarId');
        expect(definition.input(role).safeParse(WITHOUT_CALENDAR[definition.name]).success).toBe(false);
        expect(definition.input(role).safeParse({ ...WITHOUT_CALENDAR[definition.name], calendarId: 'Studio Ada' }).success).toBe(false);
      }
    }
  });

  it('the tool that lists the calendars asks the person\'s own route, or the super-user\'s, and neither names a calendar', () => {
    const { toHandler } = TOOLS.find((tool) => tool.definition.name === NO_CALENDAR) as ReadTool;
    expect(toHandler.request({}, ADMIN)).toEqual({ routeKey: 'GET /me', path: '/me' });
    expect(toHandler.forSuperuser?.call).toEqual({ routeKey: 'GET /calendars', path: '/calendars' });
  });

  it.each(TOOLS.map((tool) => tool.definition.name).filter((name) => name !== NO_CALENDAR))('%s: every request of a route of the calendar carries the calendar, in its name, its address and its path parameters', async (name) => {
    const { read, own } = await callsOf(name);
    // The request the tool gives to be run is always one of the calendar's; of the reads, only
    // the person's own details are not.
    expect(own.routeKey).toMatch(/^[A-Z]+ \/calendars\/\{calendarId\}\/\w/);
    for (const call of [own, ...read]) {
      if (call.routeKey === 'GET /me') {
        expect(call).toEqual({ routeKey: 'GET /me', path: '/me' });
        continue;
      }
      expect(call.routeKey).toMatch(/^[A-Z]+ \/calendars\/\{calendarId\}\/\w/);
      expect(call.pathParameters?.calendarId).toBe(CALENDAR);
      expect(call.path.startsWith(`/calendars/${CALENDAR}/`)).toBe(true);
      expect(call.path).toBe(filled(call));
      // What the route's handler reads the calendar from, in the event it is called with.
      const event = toolEvent(call, { sub: 'sub-admin', role: 'admin', superuser: false, requestId: 'req-1' }, NOW);
      expect(CalendarIdParam.safeParse({ calendarId: event.pathParameters?.calendarId }).success).toBe(true);
    }
  });

  it('the changes read their facts through the routes of the same calendar, and the mail reads the person through GET /me alone', async () => {
    expect((await callsOf('book_appointment')).read.map((call) => call.routeKey)).toEqual(['GET /calendars/{calendarId}/users', 'GET /calendars/{calendarId}/view']);
    expect((await callsOf('send_calendar_mail')).read.map((call) => call.routeKey)).toEqual(['GET /me']);
  });
});
