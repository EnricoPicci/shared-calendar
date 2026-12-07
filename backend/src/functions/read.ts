import { handler as getMe } from '../handlers/getMe';
import { handler as listCalendars } from '../handlers/listCalendars';
import { handler as getCalendarSettings } from '../handlers/getCalendarSettings';
import { handler as listAvailabilityTypes } from '../handlers/listAvailabilityTypes';
import { handler as listPatterns } from '../handlers/listPatterns';
import { handler as getCalendar } from '../handlers/getCalendar';
import { handler as listAppointments } from '../handlers/listAppointments';
import { handler as listCalendarUsers } from '../handlers/listCalendarUsers';
import { handler as getMailSettings } from '../handlers/getMailSettings';
import { handler as getCalendarAssistant } from '../handlers/getCalendarAssistant';
import { handler as getCalendarPrivacy } from '../handlers/getCalendarPrivacy';
import { byRoute } from '../lib/routes';

// The function "read": the ten routes that only read, whose role can write and delete nothing,
// anywhere (docs/ARCHITECTURE.md section 7.1). Each route is answered by its own handler.
export const handler = byRoute({
  'GET /me': getMe,
  'GET /calendars': listCalendars,
  'GET /calendars/{calendarId}/settings': getCalendarSettings,
  'GET /calendars/{calendarId}/types': listAvailabilityTypes,
  'GET /calendars/{calendarId}/patterns': listPatterns,
  'GET /calendars/{calendarId}/view': getCalendar,
  'GET /calendars/{calendarId}/appointments': listAppointments,
  'GET /calendars/{calendarId}/users': listCalendarUsers,
  'GET /calendars/{calendarId}/mail/settings': getMailSettings,
  'GET /calendars/{calendarId}/privacy': getCalendarPrivacy,
  'GET /calendars/{calendarId}/assistant': getCalendarAssistant,
});
