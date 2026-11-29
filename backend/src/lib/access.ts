import type { AccessRole } from '@shared-calendar/shared';
import { readCalendar, readLink, type CalendarRecord } from './calendarDb';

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
 * What the caller is on the calendar, or null: the handler answers null as `404
 * calendar_not_found`, the same for a calendar that does not exist and for one that is not the
 * caller's. In this order:
 * 1. the calendar does not exist: null;
 * 2. the caller is a super-user: `superuser`, also on a calendar being deleted;
 * 3. the calendar is being deleted: null;
 * 4. the person's link, one consistent read: accepted with the role `admin` or `user` gives that
 *    role; a pending or declined link, or none, gives null.
 */
export async function resolveAccess(calendarId: string, caller: Caller): Promise<Access | null> {
  const calendar = await readCalendar(calendarId);
  if (!calendar) return null;
  if (isSuperuser(caller)) return { role: 'superuser', calendar };
  if (calendar.state === 'deleting') return null;
  const link = await readLink(calendarId, caller.sub);
  return link?.state === 'accepted' ? { role: link.role, calendar } : null;
}
