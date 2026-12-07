import { handler as updateCalendarSettings } from '../handlers/updateCalendarSettings';
import { handler as createAvailabilityType } from '../handlers/createAvailabilityType';
import { handler as renameAvailabilityType } from '../handlers/renameAvailabilityType';
import { handler as deleteAvailabilityType } from '../handlers/deleteAvailabilityType';
import { handler as createPattern } from '../handlers/createPattern';
import { handler as updatePattern } from '../handlers/updatePattern';
import { handler as deletePattern } from '../handlers/deletePattern';
import { handler as setOverride } from '../handlers/setOverride';
import { handler as deleteOverride } from '../handlers/deleteOverride';
import { handler as createOneOffWindow } from '../handlers/createOneOffWindow';
import { handler as deleteOneOffWindow } from '../handlers/deleteOneOffWindow';
import { handler as renameCalendar } from '../handlers/renameCalendar';
import { handler as setCalendarPrivacy } from '../handlers/setCalendarPrivacy';
import { handler as setGlobalKeyAllowed } from '../handlers/setGlobalKeyAllowed';
import { handler as bookAppointment } from '../handlers/bookAppointment';
import { handler as updateAppointmentNote } from '../handlers/updateAppointmentNote';
import { handler as cancelAppointment } from '../handlers/cancelAppointment';
import { handler as changeAppointment } from '../handlers/changeAppointment';
import { handler as acceptInvitation } from '../handlers/acceptInvitation';
import { handler as declineInvitation } from '../handlers/declineInvitation';
import { byRoute } from '../lib/routes';

// The function "calendarWrite": the routes that write inside one calendar, and the caller's answer
// to an invitation (docs/ARCHITECTURE.md section 7.1). Its role holds the four sets of the
// calendar table and reads an account, nothing more: no table mail, no mailer, no account made,
// changed or ended. Each route is answered by its own handler.
export const handler = byRoute({
  'PUT /calendars/{calendarId}/settings': updateCalendarSettings,
  'POST /calendars/{calendarId}/types': createAvailabilityType,
  'PUT /calendars/{calendarId}/types/{typeId}': renameAvailabilityType,
  'DELETE /calendars/{calendarId}/types/{typeId}': deleteAvailabilityType,
  'POST /calendars/{calendarId}/patterns': createPattern,
  'PUT /calendars/{calendarId}/patterns/{patternId}': updatePattern,
  'DELETE /calendars/{calendarId}/patterns/{patternId}': deletePattern,
  'PUT /calendars/{calendarId}/overrides/{date}': setOverride,
  'DELETE /calendars/{calendarId}/overrides/{date}': deleteOverride,
  'POST /calendars/{calendarId}/windows': createOneOffWindow,
  'DELETE /calendars/{calendarId}/windows/{windowId}': deleteOneOffWindow,
  'PUT /calendars/{calendarId}': renameCalendar,
  'PUT /calendars/{calendarId}/privacy': setCalendarPrivacy,
  'PUT /calendars/{calendarId}/assistant/global-key': setGlobalKeyAllowed,
  'POST /calendars/{calendarId}/appointments': bookAppointment,
  'PATCH /calendars/{calendarId}/appointments/{appointmentId}': updateAppointmentNote,
  'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel': cancelAppointment,
  'POST /calendars/{calendarId}/appointments/{appointmentId}/change': changeAppointment,
  'POST /me/invitations/{calendarId}/accept': acceptInvitation,
  'POST /me/invitations/{calendarId}/decline': declineInvitation,
});
