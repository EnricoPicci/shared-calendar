import { CalendarIdParam } from '@shared-calendar/shared';
import { CALENDAR_ID, calendarCall } from '../../../../src/assistant/tools/calendarPath';
import { toolEvent } from '../../../../src/assistant/tools/event';

const APPOINTMENT = '01JD0000000000000000APPT01';

// Two calendars of the test: the request names the one it is given, and no other.
const CALENDAR = '01JD0000000000000000000CA1';
const OTHER = '01JD0000000000000000000CA2';

describe('CALENDAR_ID', () => {
  it("is the identifier of a calendar, as a route's path takes it, and nothing else", () => {
    expect(CALENDAR_ID.safeParse(CALENDAR).success).toBe(true);
    expect(CalendarIdParam.safeParse({ calendarId: CALENDAR_ID.parse(CALENDAR) }).success).toBe(true);
    for (const wrong of ['Studio Ada', '', '../users', `${CALENDAR}/types`, null, undefined, 7]) expect(CALENDAR_ID.safeParse(wrong).success).toBe(false);
    expect(CALENDAR_ID.description).toContain('list_my_calendars');
  });
});

// Test names: section numbers are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('calendarCall (9.3)', () => {
  it('names the route as the template does, fills the calendar into the address and gives the path parameter the handler reads', () => {
    expect(calendarCall(CALENDAR, 'GET', '/users')).toEqual({
      routeKey: 'GET /calendars/{calendarId}/users',
      path: `/calendars/${CALENDAR}/users`,
      pathParameters: { calendarId: CALENDAR },
    });
  });

  it('holds neither a query nor a body when none is given: the keys are absent, not undefined', () => {
    expect(Object.keys(calendarCall(CALENDAR, 'GET', '/types')).sort()).toEqual(['path', 'pathParameters', 'routeKey']);
    expect(Object.keys(calendarCall(CALENDAR, 'GET', '/types', {})).sort()).toEqual(['path', 'pathParameters', 'routeKey']);
  });

  it('fills the other parameters of the route into the address and gives them beside the calendar', () => {
    expect(calendarCall(CALENDAR, 'POST', '/appointments/{appointmentId}/cancel', { pathParameters: { appointmentId: APPOINTMENT } })).toEqual({
      routeKey: 'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel',
      path: `/calendars/${CALENDAR}/appointments/${APPOINTMENT}/cancel`,
      pathParameters: { appointmentId: APPOINTMENT, calendarId: CALENDAR },
    });
  });

  it('carries the query and the body as given', () => {
    expect(calendarCall(CALENDAR, 'GET', '/view', { query: { from: '2026-11-23', to: '2026-11-29' } })).toEqual({
      routeKey: 'GET /calendars/{calendarId}/view',
      path: `/calendars/${CALENDAR}/view`,
      pathParameters: { calendarId: CALENDAR },
      query: { from: '2026-11-23', to: '2026-11-29' },
    });
    expect(calendarCall(CALENDAR, 'PUT', '/overrides/{date}', { pathParameters: { date: '2026-11-24' }, body: { windows: [] } })).toEqual({
      routeKey: 'PUT /calendars/{calendarId}/overrides/{date}',
      path: `/calendars/${CALENDAR}/overrides/2026-11-24`,
      pathParameters: { date: '2026-11-24', calendarId: CALENDAR },
      body: { windows: [] },
    });
  });

  it('the calendar is the one given, each time: two calendars give two addresses, and a path parameter named calendarId never takes its place', () => {
    expect(calendarCall(OTHER, 'GET', '/types').path).toBe(`/calendars/${OTHER}/types`);
    expect(calendarCall(OTHER, 'GET', '/types').pathParameters).toEqual({ calendarId: OTHER });
    const call = calendarCall(CALENDAR, 'GET', '/types', { pathParameters: { calendarId: OTHER } });
    expect(call.pathParameters).toEqual({ calendarId: CALENDAR });
    expect(call.path).toBe(`/calendars/${CALENDAR}/types`);
  });

  it('a calendar that is not an identifier cannot leave its place in the address', () => {
    expect(calendarCall('a/../b', 'GET', '/types').path).toBe('/calendars/a%2F..%2Fb/types');
  });

  it('writes a value into the address as an address takes it, and gives the path parameter as it is', () => {
    const call = calendarCall(CALENDAR, 'DELETE', '/windows/{windowId}', { pathParameters: { windowId: 'a/b c' } });
    expect(call.path).toBe(`/calendars/${CALENDAR}/windows/a%2Fb%20c`);
    expect(call.pathParameters.windowId).toBe('a/b c');
  });

  it('throws for a parameter the route names and nobody gave: a mistake of the tool, never a request sent', () => {
    expect(() => calendarCall(CALENDAR, 'DELETE', '/types/{typeId}')).toThrow('typeId');
    expect(() => calendarCall(CALENDAR, 'DELETE', '/types/{typeId}', { pathParameters: { patternId: 'x' } })).toThrow('typeId');
  });

  it("gives an event whose path a route's handler accepts: the calendar is an identifier of a calendar", () => {
    const event = toolEvent(
      calendarCall(CALENDAR, 'PATCH', '/appointments/{appointmentId}', { pathParameters: { appointmentId: APPOINTMENT }, body: { note: null } }),
      { sub: 'sub-admin', role: 'admin', superuser: false, requestId: 'req-1' },
      '2026-11-21T14:05:00.000Z',
    );
    expect(CalendarIdParam.safeParse({ calendarId: event.pathParameters?.calendarId }).success).toBe(true);
    expect(event.pathParameters).toEqual({ appointmentId: APPOINTMENT, calendarId: CALENDAR });
    expect(event.routeKey).toBe('PATCH /calendars/{calendarId}/appointments/{appointmentId}');
    expect(event.requestContext.http).toMatchObject({ method: 'PATCH', path: `/calendars/${CALENDAR}/appointments/${APPOINTMENT}` });
    expect(event.body).toBe('{"note":null}');
  });
});
