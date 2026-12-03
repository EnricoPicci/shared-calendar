import type { CalendarSummary, ListCalendarsResponse } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { isSuperuser } from '../lib/access';
import { getClaims } from '../lib/auth';
import { assistantOf } from '../lib/calendarAssistant';
import { calendarConfig, linksOfCalendar, listCalendars } from '../lib/calendarDb';
import { peopleByIds } from '../lib/cognito';
import { error, ok, type HttpResponse } from '../lib/http';
import { log } from '../lib/logger';

// The name of a failure only, for the log line: a message of Cognito's could quote an address.
const nameOf = (err: unknown) => {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === 'string' ? name : 'Error';
};

// GET /calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.1): every calendar there is, for a
// super-user, the ones being deleted too, sorted by name without case. Each with its state, the
// address its Administrator was invited at and the state of that invitation, and the number of
// its links with the role `user`, whatever their state.
//
// The route names no calendar and asks no gate: the checks are the identity, the calendar's
// configuration, and the group `superuser` in the token, `403 forbidden` for anybody else, an
// Administrator too, before anything is read.
//
// What is read: the calendars, one read; the links of each calendar; the account of each
// Administrator in Cognito, once a person. An Administrator whose account is gone is answered
// with the address `''`. A calendar being deleted whose Administrator's link the eraser has
// already removed is answered with the address `''` and the status `declined`: the one state of a
// link that gives nobody the calendar and has no invitation waiting.
//
// One log line per request (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.5): the caller's
// identifier, the number of calendars and the outcome; never a calendar's name or an address.
export const handler = async (event: APIGatewayProxyEventV2): Promise<HttpResponse> => {
  const started = Date.now();
  const requestId = event.requestContext?.requestId ?? 'unknown';
  const route = event.routeKey;
  const done = (outcome: string, response: HttpResponse, fields: Record<string, unknown> = {}): HttpResponse => {
    const level = (response.statusCode ?? 500) >= 500 ? 'error' : 'info';
    log(level, { requestId, route, ...fields, outcome, status: response.statusCode, durationMs: Date.now() - started });
    return response;
  };

  const claims = getClaims(event);
  if (!claims.ok) return done('unauthorized', claims.response);
  const userId = claims.value.sub;

  // A broken CalendarTimeZone answers 500 to every request, whoever asks
  // (docs/SHARED_CALENDAR_SPEC.md R-TIME-01).
  try {
    calendarConfig();
  } catch (err) {
    return done('error', error(500, 'internal_error', 'The calendar is not configured'), { userId, reason: err });
  }

  if (!isSuperuser(claims.value)) return done('forbidden', error(403, 'forbidden', 'Not allowed for this account'), { userId });

  try {
    const calendars = await listCalendars();
    const [links, people] = await Promise.all([
      Promise.all(calendars.map((calendar) => linksOfCalendar(calendar.calendarId))),
      peopleByIds(new Set(calendars.map((calendar) => calendar.administratorId))),
    ]);
    const summaries = calendars
      .map((calendar, index) => {
        const ofCalendar = links[index]!;
        const administrator = ofCalendar.find((link) => link.personId === calendar.administratorId && link.role === 'admin');
        const summary: CalendarSummary = {
          calendarId: calendar.calendarId,
          name: calendar.name,
          state: calendar.state,
          createdAt: calendar.createdAt,
          administrator: administrator
            ? { email: people.get(calendar.administratorId)?.email ?? '', status: administrator.state }
            : { email: '', status: 'declined' },
          userCount: ofCalendar.filter((link) => link.role === 'user').length,
          assistant: assistantOf(calendar),
        };
        return { key: calendar.nameKey, summary };
      })
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .map(({ summary }) => summary);
    return done('ok', ok(200, { calendars: summaries } satisfies ListCalendarsResponse), { userId, calendarCount: summaries.length });
  } catch (err) {
    return done('error', error(500, 'internal_error', 'Could not read the calendars'), { userId, reason: nameOf(err) });
  }
};
