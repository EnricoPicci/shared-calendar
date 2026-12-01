import { handler as createCalendar } from '../handlers/createCalendar';
import { handler as inviteUser } from '../handlers/inviteUser';
import { handler as removeUser } from '../handlers/removeUser';
import { handler as leaveCalendar } from '../handlers/leaveCalendar';
import { byRoute } from '../lib/routes';

// The function "accounts": the routes that may make or end an account, the creation of a
// calendar, the invitation of a User, the removal of a User and the leaving of a calendar
// (docs/ARCHITECTURE.md section 7.1). Its role holds the four sets of the calendar table, makes
// and ends accounts, counts an invitation and starts the mailer; it puts no account in a group and
// sets no password. Each route is answered by its own handler.
export const handler = byRoute({
  'POST /calendars': createCalendar,
  'POST /calendars/{calendarId}/users': inviteUser,
  'DELETE /calendars/{calendarId}/users/{userId}': removeUser,
  'DELETE /me/calendars/{calendarId}': leaveCalendar,
});
