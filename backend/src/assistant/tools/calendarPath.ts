import { INTERIM_CALENDAR_ID } from '../../lib/interimCalendar';
import type { ToolCall } from './tool';

// Where a tool's request names its calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 9.3 and 9.4):
// the one place of the assistant that puts a calendar into a path, and the only file of it that
// knows the calendar the assistant works on while no tool is given one
// (docs/MULTI_CALENDAR_PLAN.md decision D2).

/**
 * The calendar the assistant works on while no tool and no message names one
 * (docs/MULTI_CALENDAR_PLAN.md decision D2): the calendar every tool's request is sent to, and the
 * one the assistant's own routes, which name no calendar, ask the gate about to learn the role the
 * conversation runs with.
 */
export function assistantCalendar(): string {
  return INTERIM_CALENDAR_ID;
}

// What a request holds besides its route: the path parameters that follow the calendar, the query
// and the body. Each is left out of the request when it is not given.
export type CallParts = { pathParameters?: Record<string, string>; query?: Record<string, string>; body?: unknown };

// A request of a route under `/calendars/{calendarId}`: it always holds its path parameters, the
// calendar among them.
export type CalendarCall = ToolCall & { pathParameters: Record<string, string> };

/**
 * The request of a route under `/calendars/{calendarId}`: `method` is the HTTP method and `rest`
 * what follows the calendar in the route as the template names it, starting with a slash
 * ("/users", "/appointments/{appointmentId}/cancel"). It gives the route as the template names it,
 * the address with the calendar and every other parameter of `parts.pathParameters` filled in, the
 * path parameters the handler reads, the calendar first, and the query and the body when given. A
 * parameter the route names and `parts` does not give is a mistake of the tool's file, and throws.
 */
export function calendarCall(method: string, rest: string, parts: CallParts = {}): CalendarCall {
  const calendarId = assistantCalendar();
  const others = parts.pathParameters ?? {};
  const filled = rest.replace(/\{(\w+)\}/g, (_whole, name: string) => {
    const value = others[name];
    if (value === undefined) throw new Error(`calendarCall: no value for the path parameter ${name}`);
    return encodeURIComponent(value);
  });
  return {
    routeKey: `${method} /calendars/{calendarId}${rest}`,
    path: `/calendars/${calendarId}${filled}`,
    pathParameters: { ...others, calendarId },
    ...(parts.query !== undefined && { query: parts.query }),
    ...(parts.body !== undefined && { body: parts.body }),
  };
}
