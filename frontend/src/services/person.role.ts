import type { PersonResponse, Role } from '@shared-calendar/shared';

// The role the session holds for a person, from what GET /me answers
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2). Pure.

/**
 * The role the screens are drawn for: the Administrator's for a super-user, else the person's role
 * in the first calendar they are in, and none for a person in no calendar, who has nothing to see.
 * It stands until the page lets the person choose a calendar: the role is then the one of the
 * calendar chosen.
 */
export function roleOf(person: Pick<PersonResponse, 'superuser' | 'calendars'>): Role | null {
  if (person.superuser) return 'admin';
  return person.calendars[0]?.role ?? null;
}
