import { Ulid } from '@shared-calendar/shared';
import type { ToolCall } from './tool';

// Where a tool's request names its calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 9.3,
// 9.4 and 11.1): the one place of the assistant that puts a calendar into a path. The calendar is
// the one Claude named in the tool's input, trusted for nothing: the route's handler asks its gate
// what the person is on it.

// The field every tool of a calendar takes first: the calendar it is about, by its identifier.
export const CALENDAR_ID = Ulid.describe(
  'The "calendarId" of the calendar this is about, exactly as list_my_calendars gives it, or as the application\'s line gives it for the calendar on the person\'s screen. Never a name, and never a guess.',
);

// What a request holds besides its route: the path parameters that follow the calendar, the query
// and the body. Each is left out of the request when it is not given.
export type CallParts = { pathParameters?: Record<string, string>; query?: Record<string, string>; body?: unknown };

// A request of a route under `/calendars/{calendarId}`: it always holds its path parameters, the
// calendar among them.
export type CalendarCall = ToolCall & { pathParameters: Record<string, string> };

/**
 * The request of a route under `/calendars/{calendarId}`, for the calendar given: `method` is the
 * HTTP method and `rest` what follows the calendar in the route as the template names it, starting
 * with a slash ("/users", "/appointments/{appointmentId}/cancel"). It gives the route as the
 * template names it, the address with the calendar and every other parameter of
 * `parts.pathParameters` filled in, the path parameters the handler reads, the calendar first, and
 * the query and the body when given. A parameter the route names and `parts` does not give is a
 * mistake of the tool's file, and throws.
 */
export function calendarCall(calendarId: string, method: string, rest: string, parts: CallParts = {}): CalendarCall {
  const others = parts.pathParameters ?? {};
  const filled = rest.replace(/\{(\w+)\}/g, (_whole, name: string) => {
    const value = others[name];
    if (value === undefined) throw new Error(`calendarCall: no value for the path parameter ${name}`);
    return encodeURIComponent(value);
  });
  return {
    routeKey: `${method} /calendars/{calendarId}${rest}`,
    path: `/calendars/${encodeURIComponent(calendarId)}${filled}`,
    pathParameters: { ...others, calendarId },
    ...(parts.query !== undefined && { query: parts.query }),
    ...(parts.body !== undefined && { body: parts.body }),
  };
}
