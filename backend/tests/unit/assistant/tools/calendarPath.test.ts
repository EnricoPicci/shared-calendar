import { CalendarIdParam } from '@shared-calendar/shared';
import { assistantCalendar, calendarCall } from '../../../../src/assistant/tools/calendarPath';
import { toolEvent } from '../../../../src/assistant/tools/event';
import { INTERIM_CALENDAR_ID } from '../../../../src/lib/interimCalendar';

const APPOINTMENT = '01JD0000000000000000APPT01';

describe('assistantCalendar', () => {
  it('is the one calendar the assistant works on while no tool and no message names one', () => {
    expect(assistantCalendar()).toBe(INTERIM_CALENDAR_ID);
    expect(CalendarIdParam.safeParse({ calendarId: assistantCalendar() }).success).toBe(true);
  });
});

// Test names: section numbers are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('calendarCall (9.3)', () => {
  it('names the route as the template does, fills the calendar into the address and gives the path parameter the handler reads', () => {
    expect(calendarCall('GET', '/users')).toEqual({
      routeKey: 'GET /calendars/{calendarId}/users',
      path: `/calendars/${INTERIM_CALENDAR_ID}/users`,
      pathParameters: { calendarId: INTERIM_CALENDAR_ID },
    });
  });

  it('holds neither a query nor a body when none is given: the keys are absent, not undefined', () => {
    expect(Object.keys(calendarCall('GET', '/types')).sort()).toEqual(['path', 'pathParameters', 'routeKey']);
    expect(Object.keys(calendarCall('GET', '/types', {})).sort()).toEqual(['path', 'pathParameters', 'routeKey']);
  });

  it('fills the other parameters of the route into the address and gives them beside the calendar', () => {
    expect(calendarCall('POST', '/appointments/{appointmentId}/cancel', { pathParameters: { appointmentId: APPOINTMENT } })).toEqual({
      routeKey: 'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel',
      path: `/calendars/${INTERIM_CALENDAR_ID}/appointments/${APPOINTMENT}/cancel`,
      pathParameters: { appointmentId: APPOINTMENT, calendarId: INTERIM_CALENDAR_ID },
    });
  });

  it('carries the query and the body as given', () => {
    expect(calendarCall('GET', '/view', { query: { from: '2026-11-23', to: '2026-11-29' } })).toEqual({
      routeKey: 'GET /calendars/{calendarId}/view',
      path: `/calendars/${INTERIM_CALENDAR_ID}/view`,
      pathParameters: { calendarId: INTERIM_CALENDAR_ID },
      query: { from: '2026-11-23', to: '2026-11-29' },
    });
    expect(calendarCall('PUT', '/overrides/{date}', { pathParameters: { date: '2026-11-24' }, body: { windows: [] } })).toEqual({
      routeKey: 'PUT /calendars/{calendarId}/overrides/{date}',
      path: `/calendars/${INTERIM_CALENDAR_ID}/overrides/2026-11-24`,
      pathParameters: { date: '2026-11-24', calendarId: INTERIM_CALENDAR_ID },
      body: { windows: [] },
    });
  });

  it('the calendar is never the one a caller of the function gives: a path parameter named calendarId is replaced', () => {
    const call = calendarCall('GET', '/types', { pathParameters: { calendarId: '01JD0000000000000000000CAL' } });
    expect(call.pathParameters).toEqual({ calendarId: INTERIM_CALENDAR_ID });
    expect(call.path).toBe(`/calendars/${INTERIM_CALENDAR_ID}/types`);
  });

  it('writes a value into the address as an address takes it, and gives the path parameter as it is', () => {
    const call = calendarCall('DELETE', '/windows/{windowId}', { pathParameters: { windowId: 'a/b c' } });
    expect(call.path).toBe(`/calendars/${INTERIM_CALENDAR_ID}/windows/a%2Fb%20c`);
    expect(call.pathParameters.windowId).toBe('a/b c');
  });

  it('throws for a parameter the route names and nobody gave: a mistake of the tool, never a request sent', () => {
    expect(() => calendarCall('DELETE', '/types/{typeId}')).toThrow('typeId');
    expect(() => calendarCall('DELETE', '/types/{typeId}', { pathParameters: { patternId: 'x' } })).toThrow('typeId');
  });

  it("gives an event whose path a route's handler accepts: the calendar is an identifier of a calendar", () => {
    const event = toolEvent(
      calendarCall('PATCH', '/appointments/{appointmentId}', { pathParameters: { appointmentId: APPOINTMENT }, body: { note: null } }),
      { sub: 'sub-admin', role: 'admin', superuser: false, requestId: 'req-1' },
      '2026-11-21T14:05:00.000Z',
    );
    expect(CalendarIdParam.safeParse({ calendarId: event.pathParameters?.calendarId }).success).toBe(true);
    expect(event.pathParameters).toEqual({ appointmentId: APPOINTMENT, calendarId: INTERIM_CALENDAR_ID });
    expect(event.routeKey).toBe('PATCH /calendars/{calendarId}/appointments/{appointmentId}');
    expect(event.requestContext.http).toMatchObject({ method: 'PATCH', path: `/calendars/${INTERIM_CALENDAR_ID}/appointments/${APPOINTMENT}` });
    expect(event.body).toBe('{"note":null}');
  });
});
