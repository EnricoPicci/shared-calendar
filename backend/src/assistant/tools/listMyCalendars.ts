import type { ListCalendarsResponse, PersonResponse, Role } from '@shared-calendar/shared';
import { z } from 'zod';
import { handler as getMe } from '../../handlers/getMe';
import { handler as listCalendars } from '../../handlers/listCalendars';
import type { CallRoute, ReadTool, RouteAnswer, ToolCall, ToolDefinition } from './tool';

// The tool that lists the person's calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1):
// the name and the identifier of each calendar and what the person is in it. It is the handler of
// GET /me for a person, which answers the calendars they hold an accepted link to, and the handler
// of GET /calendars for a super-user, who holds no link: every calendar that is not being deleted,
// each with the Administrator's role. It is the one tool that names no calendar. The same reading
// tells the core, at every step, which calendars a request may name and what the person is in
// each, so this file holds both.
//
// A calendar that does not have the assistant (neither an Anthropic key of its own nor the
// platform's allowed) is listed all the same, with the mark `"assistant": false`, which the
// others do not carry: the person sees
// it on their screen, and Claude must be able to say why it does nothing there
// (docs/CALENDAR_KEYS_ARCHITECTURE.md section 5). Its name and identifier go to Claude, nothing
// it holds does. A super-user is not limited: every calendar is given as one that has it.

const Input = z.object({}).strict();

export const listMyCalendarsDefinition: ToolDefinition = {
  name: 'list_my_calendars',
  description:
    'Lists the calendars of the person, each with its name, its "calendarId", which every other tool takes, what the person is in it ("role": "admin" for its Administrator, "user" for a User), ' +
    'and "assistant": false when the assistant is not available for that calendar: no tool reads or changes such a calendar. ' +
    'Use it whenever you do not know the "calendarId" of the calendar a request is about, when the person asks which calendars they have, and before a question about all of them.',
  kind: 'read',
  roles: ['admin', 'user'],
  noCalendar: true,
  input: () => Input,
  reads: 'calendars',
};

// A calendar the person may name, as the core and Claude know it: nothing else of a calendar, and
// nothing of a person. `assistant` is whether the assistant may read and change it for this person.
export type KnownCalendar = { calendarId: string; name: string; role: Role; assistant: boolean };

/**
 * The calendars in the answer of either route. GET /me answers the person's accepted links, each
 * with its role and whether it has the assistant. GET /calendars answers a super-user every
 * calendar with its state and its Administrator's address: the ones being deleted are left out,
 * each of the others is given with the role of the Administrator, as one the assistant works on
 * whatever its keys, and the address goes no further.
 */
export function calendarsIn(body: unknown): KnownCalendar[] {
  if ('superuser' in (body as object)) {
    return (body as PersonResponse).calendars.map(({ calendarId, name, role, assistant }) => ({ calendarId, name, role, assistant }));
  }
  return (body as ListCalendarsResponse).calendars.flatMap(({ calendarId, name, state }) => (state === 'active' ? [{ calendarId, name, role: 'admin' as const, assistant: true }] : []));
}

const ME: ToolCall = { routeKey: 'GET /me', path: '/me' };
const CALENDARS: ToolCall = { routeKey: 'GET /calendars', path: '/calendars' };

const parts: ReadTool<z.infer<typeof Input>> = {
  definition: listMyCalendarsDefinition,
  toHandler: { handler: getMe, request: () => ME, forSuperuser: { handler: listCalendars, call: CALENDARS } },
  // The mark is given only where the assistant is not available: a calendar without it has it.
  toModel: (body) => ({
    fields: {},
    list: { name: 'calendars', items: calendarsIn(body).map(({ assistant, ...calendar }) => (assistant ? calendar : { ...calendar, assistant: false })) },
  }),
};
export const listMyCalendars = parts as ReadTool;

// What reading the person's calendars gave: the calendars, or the answer of the route that failed.
export type CalendarsRead = { ok: true; calendars: KnownCalendar[] } | { ok: false; answer: RouteAnswer };

// The person's calendars as the requests of one step ask for them: read at the first request that
// names a calendar, once for the step.
export type Calendars = () => Promise<CalendarsRead>;

/**
 * The reading of the person's calendars for one step, through the same two routes as the tool and
 * with the person's identity, which `route` carries. Nothing is read until a request asks, and the
 * routes are then called once for all the requests of the step.
 */
export function calendarsOf(route: CallRoute, superuser: boolean): Calendars {
  let read: Promise<CalendarsRead> | undefined;
  return () => {
    read ??= (superuser ? route(listCalendars, CALENDARS) : route(getMe, ME)).then((answer) =>
      answer.status === 200 ? { ok: true, calendars: calendarsIn(answer.body) } : { ok: false, answer },
    );
    return read;
  };
}
