import { calendarRole, type AccessRole, type Actor, type Role } from '@shared-calendar/shared';
import { readCalendar, readLink, type CalendarRecord } from './calendarDb';
import { error, type HttpResponse } from './http';

// The gate of every route that names a calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1):
// what the caller is on that calendar, read from the table at every request, so that a link
// removed stops working at the next request and not when the token expires.

/** The group of the user pool whose members have every power on every calendar. */
export const SUPERUSER_GROUP = 'superuser';

/** Who asks: the identifier and the groups the authorizer read in the verified token. */
export type Caller = { sub: string; groups: readonly string[] };

/** What a caller is on a calendar, with the calendar as it is stored. */
export type Access = { role: AccessRole; calendar: CalendarRecord };

/** Whether the token is a super-user's: the question of the routes that name no calendar and are the super-user's. */
export function isSuperuser(caller: Pick<Caller, 'groups'>): boolean {
  return caller.groups.includes(SUPERUSER_GROUP);
}

/**
 * What a handler may ask of the gate beside the caller's role. `deleting: true` lets a super-user
 * into a calendar being deleted: the one route that asks it is the deletion itself, which a
 * super-user may repeat (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 4).
 */
export type GateOptions = { deleting?: boolean };

/**
 * What the caller is on the calendar, or null: the handler answers null as `404
 * calendar_not_found`, the same for a calendar that does not exist and for one that is not the
 * caller's. In this order:
 * 1. the calendar does not exist: null;
 * 2. the calendar is being deleted: null for everybody, a super-user too, since nothing of it may
 *    be read or changed any more; but `superuser` for a super-user when `options.deleting` is set;
 * 3. the caller is a super-user: `superuser`;
 * 4. the person's link, one consistent read: accepted with the role `admin` or `user` gives that
 *    role; a pending or declined link, or none, gives null.
 */
export async function resolveAccess(calendarId: string, caller: Caller, options: GateOptions = {}): Promise<Access | null> {
  const calendar = await readCalendar(calendarId);
  if (!calendar) return null;
  const superuser = isSuperuser(caller);
  if (calendar.state !== 'active') return superuser && options.deleting === true ? { role: 'superuser', calendar } : null;
  if (superuser) return { role: 'superuser', calendar };
  const link = await readLink(calendarId, caller.sub);
  return link?.state === 'accepted' ? { role: link.role, calendar } : null;
}

/**
 * The calendar, for a caller who may read its privacy notice, or null: a super-user, and a person
 * whose link to it is accepted or pending, since an invited person reads the notice before they
 * answer (docs/GDPR_ANALYSIS.md section 6, G1). Null for a calendar that does not exist or is
 * being deleted, and for a person whose link is declined or who has none: the handler answers
 * null as `404 calendar_not_found`, as the gate does.
 */
export async function resolveNoticeReader(calendarId: string, caller: Caller): Promise<CalendarRecord | null> {
  const calendar = await readCalendar(calendarId);
  if (!calendar || calendar.state !== 'active') return null;
  if (isSuperuser(caller)) return calendar;
  const link = await readLink(calendarId, caller.sub);
  return link?.state === 'accepted' || link?.state === 'pending' ? calendar : null;
}

/**
 * What a handler holds once the caller is through the gate: what they are on the calendar
 * (`access`), the role the calendar's rules check them by (`role`: a super-user as the
 * Administrator), and the actor a write stores (`actor`: the identifier and the role as it is, a
 * super-user as `superuser`). Or the answer to give at once, with its outcome and fields for the
 * log line.
 */
export type Entered =
  | { ok: true; access: Access; role: Role; actor: Actor }
  | { ok: false; outcome: 'not_found' | 'error'; response: HttpResponse; fields: Record<string, unknown> };

/**
 * The gate as a handler calls it: `resolveAccess`, with its two refusals as answers. No access is
 * `404 calendar_not_found`, the same for a calendar that does not exist, for one that is not the
 * caller's (docs/MULTI_CALENDAR_ARCHITECTURE.md decision K17) and for one being deleted, whoever
 * asks; a read that fails is `500`. With `options.deleting`, the deletion's own handler lets a
 * super-user into a calendar being deleted, and reads the state in `access.calendar.state`.
 */
export async function enterCalendar(calendarId: string, caller: Caller, options: GateOptions = {}): Promise<Entered> {
  let access: Access | null;
  try {
    access = await resolveAccess(calendarId, caller, options);
  } catch (err) {
    return { ok: false, outcome: 'error', response: error(500, 'internal_error', 'Could not read the calendar'), fields: { reason: err } };
  }
  if (!access) return { ok: false, outcome: 'not_found', response: error(404, 'calendar_not_found', 'No calendar with this identifier'), fields: {} };
  return { ok: true, access, role: calendarRole(access.role), actor: { id: caller.sub, role: access.role } };
}
