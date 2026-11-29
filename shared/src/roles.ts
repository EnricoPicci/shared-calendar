// The two roles inside a calendar, which its rules are written for: its Administrator and a User
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 3.1). What a caller is on a calendar, the
// super-user included, is `AccessRole` of calendar/calendars.ts.
export type Role = 'admin' | 'user';
