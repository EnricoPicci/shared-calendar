import { INTERIM_CALENDAR_ID } from '../../lib/interimCalendar';
import type { ToolCall } from './tool';

// Where a tool's request names its calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 9.3 and 9.4):
// the one place of the assistant that puts a calendar into a path, and the only file of it that
// knows the calendar every route works on while no tool is given one
// (docs/MULTI_CALENDAR_PLAN.md decision D2).

/**
 * The request of a route under `/calendars/{calendarId}`: `method` is the HTTP method and `rest`
 * what follows the calendar in the path, starting with a slash ("/users"). It gives the route as
 * the template names it, the address with the calendar filled in, and the path parameter the
 * handler reads the calendar from.
 */
export function calendarCall(method: string, rest: string): Pick<ToolCall, 'routeKey' | 'path'> & { pathParameters: Record<string, string> } {
  return {
    routeKey: `${method} /calendars/{calendarId}${rest}`,
    path: `/calendars/${INTERIM_CALENDAR_ID}${rest}`,
    pathParameters: { calendarId: INTERIM_CALENDAR_ID },
  };
}
