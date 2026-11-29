// The two roles inside a calendar, which its rules are written for: its Administrator and a User
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 3.1). What a caller is on a calendar, the
// super-user included, is `AccessRole` of calendar/calendars.ts.
export type Role = 'admin' | 'user';

// The role of a list of groups named `admin` and `user`: admin wins over user, and neither means
// no role.
export function resolveRole(groups: readonly string[]): Role | null {
  if (groups.includes('admin')) return 'admin';
  if (groups.includes('user')) return 'user';
  return null;
}
