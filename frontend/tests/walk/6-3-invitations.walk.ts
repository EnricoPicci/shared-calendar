import { waitingInvitationMailText } from '@shared-calendar/shared';
import { calendarsScreen } from './page/calendars';
import { firstSignIn } from './page/first';
import { calendarPrivacy } from './page/privacy';
import { addressOf, frame } from './page/frame';
import { usersScreen } from './page/users';
import { personOfTheRun } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, TAG } from './support/days';
import { comeIn, invite } from './support/flows';
import { press } from './support/keyboard';
import { inRed } from './support/layout';
import { mailsTo } from './support/mail';
import { MODE } from './support/mode';
import { becomes, gone, keyboardOn, outOfUse, says, shown } from './support/see';
import { windowOf } from './support/session';
import { useReset } from './support/stack';
import { backToTheTab, hold, inWords, mark, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "An invitation accepted, declined, withdrawn" of docs/FRONTEND_WALK.md section 6.3, checks
// 239 to 245: one person of the run invited to "Studio Ada" and to "Studio Bruno" declines one
// invitation, accepts the other, meets one that was withdrawn, and ends with two calendars.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.3 An invitation accepted, declined, withdrawn', () => {
  useReset();
  useBrowser();

  const invited = personOfTheRun('k');
  // The address the local stack puts in a mail as the page's.
  const PAGE_IN_MAILS = 'https://example.com';

  let admin: Window;
  let bruno: Window;
  let person: Window;
  beforeAll(async () => {
    admin = await windowOf('admin');
    bruno = await windowOf('bruno');
    person = await openWindow();
    for (const window of [admin, bruno]) {
      await frame(window.page).link(words.frame.nav.users).click();
      await shown(usersScreen(window.page).root);
    }
  });

  const api = (from: number): string[] => since(person, from).filter((request) => request.path.startsWith('/api/')).map(inWords);
  // "Users" of "Studio Bruno" read again: the week and back.
  const brunoReadsAgain = async (): Promise<void> => {
    const app = frame(bruno.page);
    await app.link(words.frame.nav.week).click();
    await app.link(words.frame.nav.users).click();
    await shown(usersScreen(bruno.page).root);
  };

  check(239, async () => {
    await invite(admin, invited.email);
    await invite(bruno, invited.email);
    for (const window of [admin, bruno]) {
      const row = usersScreen(window.page).row(invited.email);
      await says(row.status, words.users.status.pending);
    }
    // The first invitation made the account and is Cognito's; the second found it and is the
    // mailer's: one mail, with the page's address, no password and no calendar's name.
    const expected = waitingInvitationMailText(MODE.language, { page: PAGE_IN_MAILS });
    await becomes(async () => (await mailsTo(invited.email)).map((mail) => mail.subject), [expected.subject]);
    const [mail] = await mailsTo(invited.email);
    expect(mail!.text).toBe(expected.text);
    expect(mail!.text).toContain(PAGE_IN_MAILS);
    for (const absent of ['Studio Ada', 'Studio Bruno', TAG.toUpperCase()]) expect(mail!.text).not.toContain(absent);
  });

  check(240, async () => {
    const { page } = person;
    const { invitations } = firstSignIn(page);
    const calendars = calendarsScreen(page);
    await comeIn(person, invited, `${TAG}-k`, 'keyboard');
    await says(invitations.heading, words.html.calendars.invitations);
    await becomes(() => invitations.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
    for (const name of ['Studio Ada', 'Studio Bruno']) {
      const row = invitations.row(name);
      await says(row.role, words.frame.roles.user);
      await says(row.privacy, words.html.calendarPrivacy.open);
      await says(row.accept, words.html.calendars.accept);
      await says(row.decline, words.html.calendars.decline);
    }
    await says(calendars.yoursHeading, words.html.calendars.yours);
    await says(calendars.none, words.calendars.none);
  });

  check('240a', async () => {
    const { page } = person;
    const { invitations } = firstSignIn(page);
    const own = calendarPrivacy(page);
    const from = mark(person);
    await press(page, invitations.row('Studio Bruno').privacy);
    await shown(own.dialog);
    await says(own.name, 'Studio Bruno');
    await says(own.none, words.html.calendarPrivacy.none);
    await becomes(() => api(from), [`GET /api/calendars/${BRUNO}/privacy 200`]);
    await press(page, own.close);
    await gone(own.dialog);
    await keyboardOn(invitations.row('Studio Bruno').privacy);
    // The two answers are drawn beside the button, in both rows.
    for (const name of ['Studio Ada', 'Studio Bruno']) {
      await shown(invitations.row(name).accept);
      await shown(invitations.row(name).decline);
    }
    await becomes(() => invitations.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
  });

  check(241, async () => {
    const { page } = person;
    const { invitations } = firstSignIn(page);
    const from = mark(person);
    // The answer is held, so that the buttons are looked at while it is under way.
    const release = await hold(person, '**/api/me/invitations/**');
    await press(page, invitations.row('Studio Bruno').decline);
    for (const button of await invitations.buttons.all()) await outOfUse(button);
    await release();
    await becomes(() => invitations.names.allInnerTexts(), ['Studio Ada']);
    await becomes(() => api(from), [`POST /api/me/invitations/${BRUNO}/decline 200`, 'GET /api/me 200']);
    // No question was asked.
    await becomes(() => frame(page).openDialogs.count(), 0);
  });

  check(242, async () => {
    const { page } = person;
    const { invitations } = firstSignIn(page);
    const calendars = calendarsScreen(page);
    const from = mark(person);
    await press(page, invitations.row('Studio Ada').accept);
    await gone(invitations.section);
    await becomes(() => api(from).filter((request) => request.startsWith('POST')), [`POST /api/me/invitations/${ADA}/accept 200`]);
    await becomes(() => calendars.names.allInnerTexts(), ['Studio Ada']);
    const row = calendars.row('Studio Ada');
    await says(row.role, words.frame.roles.user);
    await says(row.open, words.html.calendars.open);
    await says(row.leave, words.html.calendars.leave);
    await becomes(() => addressOf(page), '#/calendars');
  });

  check(243, async () => {
    const users = usersScreen(bruno.page);
    await brunoReadsAgain();
    const row = users.row(invited.email);
    await says(row.name, '');
    await says(row.address, '');
    await says(row.status, words.users.status.declined);
    expect(await inRed(row.status)).toBe(true);
    await shown(row.remove);
    await gone(row.resend);
    await invite(bruno, invited.email);
    await says(row.status, words.users.status.pending);
  });

  check(244, async () => {
    const { invitations } = firstSignIn(person.page);
    const from = mark(person);
    await backToTheTab(person);
    await becomes(() => invitations.names.allInnerTexts(), ['Studio Bruno']);
    // Read again, not loaded again: the page asked for the person only.
    expect(api(from).every((request) => request.startsWith('GET /api/'))).toBe(true);
  });

  check(245, async () => {
    const { page } = person;
    const { invitations } = firstSignIn(page);
    const calendars = calendarsScreen(page);
    const users = usersScreen(bruno.page);
    const row = users.row(invited.email);
    await row.remove.click();
    await says(users.removing.question, words.users.withdrawQuestion(invited.email));
    await users.removing.remove.click();
    await gone(users.removing.dialog);
    await becomes(() => users.row(invited.email).count(), 0);
    // The person's window still shows the invitation.
    await shown(invitations.row('Studio Bruno').accept);
    const from = mark(person);
    await invitations.row('Studio Bruno').accept.click();
    await says(invitations.failure, words.failures.reasons.invitation_not_found);
    // The lists are read again: the row is gone, the sentence stays above where it was.
    await becomes(() => invitations.rows.count(), 0);
    await becomes(() => api(from), [`POST /api/me/invitations/${BRUNO}/accept 404`, 'GET /api/me 200']);
    await becomes(() => calendars.names.allInnerTexts(), ['Studio Ada']);
    // Invited once more, and accepted.
    await invite(bruno, invited.email);
    await backToTheTab(person);
    await invitations.row('Studio Bruno').accept.click();
    await gone(invitations.section);
    await becomes(() => calendars.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
  });

  // The browser's own line for the invitation that was withdrawn.
  consoleIsClean(() => [admin, bruno, person], [{ line: /status of 404/, times: 1 }]);
});
