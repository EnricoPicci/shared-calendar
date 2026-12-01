import { handler as resendInvitation } from '../handlers/resendInvitation';
import { handler as inviteAdministrator } from '../handlers/inviteAdministrator';
import { handler as sendCalendarMail } from '../handlers/sendCalendarMail';
import { handler as updateMailSettings } from '../handlers/updateMailSettings';
import { byRoute } from '../lib/routes';

// The function "mailStart": the routes that send an invitation again, ask for a calendar's mail or
// set the daily mail (docs/ARCHITECTURE.md section 7.1). Its role reads the calendar table and
// writes none of it: it counts a mail and saves the settings in the table mail, has Cognito send
// an invitation again, and starts the mailer. Each route is answered by its own handler.
export const handler = byRoute({
  'POST /calendars/{calendarId}/users/{userId}/invitation': resendInvitation,
  'POST /calendars/{calendarId}/administrator/invitation': inviteAdministrator,
  'POST /calendars/{calendarId}/mail': sendCalendarMail,
  'PUT /calendars/{calendarId}/mail/settings': updateMailSettings,
});
