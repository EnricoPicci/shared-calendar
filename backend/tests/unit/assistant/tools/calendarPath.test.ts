import { CalendarIdParam } from '@shared-calendar/shared';
import { calendarCall } from '../../../../src/assistant/tools/calendarPath';
import { toolEvent } from '../../../../src/assistant/tools/event';
import { INTERIM_CALENDAR_ID } from '../../../../src/lib/interimCalendar';

// Test names: section numbers are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('calendarCall (9.3)', () => {
  it('names the route as the template does, fills the calendar into the address and gives the path parameter the handler reads', () => {
    expect(calendarCall('GET', '/users')).toEqual({
      routeKey: 'GET /calendars/{calendarId}/users',
      path: `/calendars/${INTERIM_CALENDAR_ID}/users`,
      pathParameters: { calendarId: INTERIM_CALENDAR_ID },
    });
  });

  it("gives an event whose path a route's handler accepts: the calendar is an identifier of a calendar", () => {
    const event = toolEvent(calendarCall('GET', '/users'), { sub: 'sub-admin', role: 'admin', superuser: false, requestId: 'req-1' }, '2026-11-21T14:05:00.000Z');
    expect(CalendarIdParam.safeParse(event.pathParameters).success).toBe(true);
    expect(event.requestContext.http).toMatchObject({ method: 'GET', path: `/calendars/${INTERIM_CALENDAR_ID}/users` });
  });
});
