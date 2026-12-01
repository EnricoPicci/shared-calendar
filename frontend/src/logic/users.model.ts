import { EmailAddress, PROFILE_LIMITS, type CalendarUser, type LinkState } from '@shared-calendar/shared';
import type { ProfileTexts, UsersTexts } from '../texts/texts';

// The users screen (docs/FRONTEND_ARCHITECTURE.md section 5.1): the Users of the calendar as the
// API answers them (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.3) turned into rows ready to
// draw, and from what the address field holds to the argument of UsersService.inviteUser or to
// why not. Pure: the words are the page texts', handed in first.

// A row of the list: the person's identifier, which the buttons' calls name; the first and last
// name and the postal address, which the Administrator reads only of a person who accepted and
// are empty until then; the e-mail address; the state of the link (`pending`, `accepted`,
// `declined`) and that state in words; the names a screen reader says for its buttons, which tell
// whose invitation they send again and whom they remove; and the question asked before the
// removal. `resendLabel` is null for a person whose invitation does not wait, who is offered no
// "Send again".
export type UserRow = {
  userId: string;
  name: string;
  email: string;
  address: string;
  status: LinkState;
  statusText: string;
  resendLabel: string | null;
  removeLabel: string;
  removeQuestion: string;
};

// What a User is shown by: the first and the last name, or the e-mail address for a person who
// holds neither or has not accepted yet.
export function userName(user: CalendarUser): string {
  const name = user.status === 'accepted' ? `${user.givenName} ${user.familyName}`.trim() : '';
  return name === '' ? user.email : name;
}

// The rows, in the order the server gives: sorted by e-mail address, never the Administrator.
export function userRows(texts: UsersTexts, users: readonly CalendarUser[]): UserRow[] {
  return users.map((user) => {
    const accepted = user.status === 'accepted';
    const who = userName(user);
    return {
      userId: user.userId,
      name: accepted ? `${user.givenName} ${user.familyName}`.trim() : '',
      email: user.email,
      address: accepted ? (user.address ?? '') : '',
      status: user.status,
      statusText: texts.status[user.status],
      resendLabel: user.status === 'pending' ? texts.resend(who) : null,
      removeLabel: texts.remove(who),
      // A person who accepted may hold appointments, which the removal cancels; an invitation
      // that waits or was declined is only withdrawn.
      removeQuestion: accepted ? texts.removeQuestion(who) : texts.withdrawQuestion(user.email),
    };
  });
}

// Whether two rows show and hold the same.
export function sameRow(a: UserRow, b: UserRow): boolean {
  return a.userId === b.userId && a.status === b.status && a.name === b.name && a.email === b.email && a.address === b.address;
}

// From what the field holds to the address to invite, or to the refusal of the field. The address
// is what the shared rule makes of the text, trimmed and in lower case; the refusal is the words of
// that rule (docs/ARCHITECTURE.md section 4, "The four facts of a person"). An address invited
// already is the server's to say.
export function emailFor(texts: ProfileTexts, text: string): { email: string } | { refusal: string } {
  const checked = EmailAddress.safeParse(text);
  return checked.success ? { email: checked.data } : { refusal: texts.email(PROFILE_LIMITS.emailLength) };
}
