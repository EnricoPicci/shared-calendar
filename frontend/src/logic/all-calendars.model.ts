import { CALENDARS_LIMITS, CalendarName, type CalendarSummary } from '@shared-calendar/shared';
import type { AllCalendarsTexts, PageTexts } from '../texts/texts';
import { assistantKeys } from './assistant-settings.model';

// "All calendars" (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13): the calendars as GET /calendars
// answers them to a super-user (docs/ARCHITECTURE.md section 4, "A calendar's life") turned into
// rows ready to draw, and from what a name's field holds to the name to send or to why not. Pure:
// the words are the page texts', handed in first.

// A row of the list: the calendar's identifier and name, which the buttons' calls use; its
// Administrator's address, empty once their link is gone; in words, who its Administrator is with
// the state of their invitation, how many Users it has, which keys its assistant answers with
// (docs/CALENDAR_KEYS_ARCHITECTURE.md section 11), and that it is being deleted, empty while it
// is not; and the names a screen reader says for its buttons. A button whose name is null is
// not offered: no way in, no rename and no "Send again" for a calendar being deleted, which is
// offered only its deletion again (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2); "Send again"
// only while the Administrator's invitation waits.
export type AllCalendarRow = {
  calendarId: string;
  name: string;
  email: string;
  deleting: boolean;
  administratorText: string;
  usersText: string;
  keysText: string;
  statusText: string;
  openLabel: string | null;
  resendLabel: string | null;
  renameLabel: string | null;
  deleteLabel: string;
};

// The rows, in the order the server gives: by the calendar's name.
export function allCalendarRows(texts: PageTexts, calendars: readonly CalendarSummary[]): AllCalendarRow[] {
  const words = texts.all;
  return calendars.map(({ calendarId, name, state, administrator, userCount, assistant }) => {
    const deleting = state === 'deleting';
    return {
      calendarId,
      name,
      email: administrator.email,
      deleting,
      administratorText: administrator.email === '' ? words.noAdministrator : words.administrator(administrator.email, texts.users.status[administrator.status]),
      usersText: words.users(userCount),
      keysText: words.assistant[assistantKeys(assistant)],
      statusText: deleting ? words.deleting : '',
      openLabel: deleting ? null : texts.calendars.openLabel(name),
      resendLabel: !deleting && administrator.email !== '' && administrator.status === 'pending' ? words.resendLabel(name) : null,
      renameLabel: deleting ? null : words.renameLabel(name),
      deleteLabel: deleting ? words.deleteAgainLabel(name) : words.deleteLabel(name),
    };
  });
}

// From what a field holds to the calendar's name, as the shared rule makes it, trimmed; or to the
// refusal of the field, the words of that rule. A name another calendar has is the server's to say.
export function calendarNameFor(texts: AllCalendarsTexts, text: string): { name: string } | { refusal: string } {
  const checked = CalendarName.safeParse(text);
  return checked.success ? { name: checked.data } : { refusal: texts.nameRefusal(CALENDARS_LIMITS.nameLength) };
}
