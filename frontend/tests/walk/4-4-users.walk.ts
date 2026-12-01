import { calendarsScreen } from './page/calendars';
import { firstSignIn } from './page/first';
import { addressOf, frame } from './page/frame';
import { loginScreen } from './page/login';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { makePerson, personOfTheRun, setTemporaryPassword } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, addDays, useOneDay } from './support/days';
import { collapsePanel, showWeekOf } from './support/flows';
import { choose, press, tabTo, typeIn } from './support/keyboard';
import { inBlue, inRed, inside, pageScrollsSideways, withinWidth } from './support/layout';
import { becomes, gone, holds, keyboardOn, says, shown } from './support/see';
import { signIn, windowOf } from './support/session';
import { seeded, useReset } from './support/stack';
import { inWords, mark, offline, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Users" of docs/FRONTEND_WALK.md section 4.4, checks 113 to 126, as `admin`, with a second
// window for the people of the run. One invitation is walked through the page to its end, the
// first sign-in included (checks 116 to 119); the two other people the checks need are made
// straight in the stack. Before the first check the User `walk-<tag>-a` is made, whom the
// list shows.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.4 "Users"', () => {
  useReset();
  useBrowser();
  useOneDay();

  const monday = DATES.nextMonday;
  const wednesday = addDays(monday, 2);
  const invited = personOfTheRun('');
  const waiting = personOfTheRun('s');
  const offlineOne = personOfTheRun('c');
  const TEMPORARY = `Walk-${TAG}-Temp-1!`;
  const POSTAL = 'Via di Prova 1\n00100 Roma';

  let admin: Window;
  let second: Window;
  beforeAll(async () => {
    await makePerson('a', ADA);
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
    second = await openWindow();
  }, 120_000);

  const usersRequests = (from: number): string[] => since(admin, from).filter((request) => request.path.includes('/users')).map(inWords);
  // An address typed and the invitation confirmed and closed, by keyboard.
  const invite = async (email: string): Promise<void> => {
    const { page } = admin;
    const users = usersScreen(page);
    await typeIn(page, users.email, email);
    await press(page, users.invite);
    await shown(users.inviting.dialog);
    await press(page, users.inviting.confirm);
    await says(users.inviting.answer, words.users.invitedAnswer(email));
    await press(page, users.inviting.close);
    await gone(users.inviting.dialog);
    await says(users.row(email).status, words.users.status.pending);
  };

  check(113, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const from = mark(admin);
    await press(page, frame(page).link(words.frame.nav.users));
    await shown(users.root);
    await becomes(() => users.fields.count(), 1);
    await says(users.emailLabel, words.html.login.email);
    await says(users.invite, words.html.users.invite);
    // The people of the calendar and not its Administrator.
    await becomes(() => users.names.allInnerTexts(), ['Alice Liddell', 'Carla Fracci', `Walk ${TAG}-a`]);
    for (const who of ['alice', 'carla'] as const) {
      const hers = await seeded(who);
      const row = users.row(`${hers.givenName} ${hers.familyName}`);
      await says(row.email, hers.email);
      await says(row.address, hers.address);
      await says(row.status, words.users.status.accepted);
      await says(row.remove, words.html.users.remove);
    }
    await becomes(() => usersRequests(from), [`GET /api/calendars/${ADA}/users 200`]);
  });

  check(114, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const from = mark(admin);
    await typeIn(page, users.email, 'not-an-address');
    await press(page, users.invite);
    await says(users.refusal, words.profile.email(254));
    expect(await inRed(users.refusal)).toBe(true);
    await gone(users.inviting.dialog);
    expect(since(admin, from)).toEqual([]);
    // The refusal goes as the last key of a right address is typed.
    await tabTo(page, users.email);
    await page.keyboard.press('End');
    await page.keyboard.type('@');
    await says(users.refusal, words.profile.email(254));
    await page.keyboard.type('example.com');
    await says(users.refusal, '');
  });

  check(115, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    await typeIn(page, users.email, 'alice@example.com');
    await press(page, users.invite);
    await shown(users.inviting.dialog);
    await press(page, users.inviting.confirm);
    await says(users.inviting.failure, words.failures.reasons.already_invited);
    await shown(users.inviting.back);
    await shown(users.inviting.confirm);
    await becomes(() => users.emailIsMarked(), false);
    await press(page, users.inviting.back);
    await gone(users.inviting.dialog);
  });

  check(116, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const from = mark(admin);
    await typeIn(page, users.email, ` Walk-${TAG}@Example.com `);
    await press(page, users.invite);
    await shown(users.inviting.dialog);
    await says(users.inviting.title, words.html.users.inviteTitle);
    await says(users.inviting.question, words.users.inviteQuestion(invited.email));
    await says(users.inviting.back, words.html.common.back);
    await says(users.inviting.confirm, words.html.common.confirm);
    await keyboardOn(users.inviting.back);
    expect(since(admin, from)).toEqual([]);
  });

  check(117, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const { inviting } = users;
    let from = mark(admin);
    await press(page, inviting.back);
    await gone(inviting.dialog);
    // What was typed, less the spaces around it, which a field for an address does not keep.
    await holds(users.email, `Walk-${TAG}@Example.com`);
    expect(since(admin, from)).toEqual([]);
    await press(page, users.invite);
    await shown(inviting.dialog);
    from = mark(admin);
    await press(page, inviting.confirm);
    await says(inviting.answer, words.users.invitedAnswer(invited.email));
    await gone(inviting.title);
    await gone(inviting.back);
    await gone(inviting.confirm);
    await says(inviting.close, words.html.common.close);
    await keyboardOn(inviting.close);
    // One POST, answered 202 with the person's identifier, the address and `pending`: no password.
    await becomes(() => usersRequests(from)[0], `POST /api/calendars/${ADA}/users 202`);
    const sent = since(admin, from).find((request) => request.method === 'POST')!;
    await becomes(() => sent.answer !== undefined, true);
    const answer = JSON.parse(sent.answer!) as Record<string, unknown>;
    expect(Object.keys(answer).sort()).toEqual(['email', 'status', 'userId']);
    expect(answer).toMatchObject({ email: invited.email, status: 'pending' });
    // Behind the dialog: the form empty, and the address alone in the list, "invited" in blue.
    await holds(users.email, '');
    const row = users.row(invited.email);
    await says(row.name, '');
    await says(row.address, '');
    await says(row.status, words.users.status.pending);
    expect(await inBlue(row.status)).toBe(true);
    await says(row.resend, words.html.users.resend);
    await says(row.remove, words.html.users.remove);
  });

  check(118, async () => {
    const { page } = second;
    const first = firstSignIn(page);
    const calendars = calendarsScreen(page);
    // The temporary password is the walk's own, set at cognito-local as an invitation sets one.
    await setTemporaryPassword(invited.email, TEMPORARY);
    const login = loginScreen(page);
    await login.email.fill(invited.email);
    await login.password.fill(TEMPORARY);
    await login.signIn.click();
    await shown(first.choose.section);
    await says(first.choose.heading, words.html.choose.heading);
    await says(first.choose.account, invited.email);
    await first.choose.next.fill(invited.password);
    await first.choose.again.fill(invited.password);
    await first.choose.submit.click();
    await shown(first.details.screen);
    await says(first.details.heading, words.html.details.heading);
    await first.details.givenName.fill('Walk');
    await first.details.familyName.fill(TAG);
    await first.details.address.fill(POSTAL);
    await first.details.save.click();
    await shown(calendars.root);
    const invitation = first.invitations.row('Studio Ada');
    await says(invitation.role, words.frame.roles.user);
    await invitation.accept.click();
    await gone(first.invitations.section);
    await says(calendars.row('Studio Ada').role, words.frame.roles.user);
    await frame(page).signOut.click();
    await shown(login.form);
  });

  check(119, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    await press(page, users.inviting.close);
    await gone(users.inviting.dialog);
    await press(page, frame(page).link(words.frame.nav.week));
    await weekScreen(page).loaded();
    await press(page, frame(page).link(words.frame.nav.users));
    const row = users.row(invited.email);
    await says(row.name, invited.shownAs);
    await says(row.address, POSTAL);
    await says(row.status, words.users.status.accepted);
    await gone(row.resend);
    // No password anywhere in the page or the address.
    const whole = page.url() + (await page.content());
    for (const password of [TEMPORARY, invited.password]) expect(whole.includes(password)).toBe(false);
  });

  check(120, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const { inviting } = users;
    await invite(waiting.email);
    await press(page, users.row(waiting.email).resend);
    await shown(inviting.dialog);
    await says(inviting.question, words.users.inviteQuestion(waiting.email));
    await press(page, inviting.confirm);
    // cognito-local cannot send again the invitation of a person who never signed in.
    await says(inviting.failure, words.failures.reasons.internal_error);
    await press(page, inviting.back);
    await gone(inviting.dialog);
    await gone(users.row('Alice Liddell').resend);
  });

  check(121, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const { removing } = users;
    const from = mark(admin);
    await press(page, users.row(waiting.email).remove);
    await shown(removing.dialog);
    await says(removing.title, words.html.users.removeTitle);
    await says(removing.question, words.users.withdrawQuestion(waiting.email));
    await keyboardOn(removing.keep);
    await press(page, removing.remove);
    await gone(removing.dialog);
    await becomes(() => users.row(waiting.email).count(), 0);
    await becomes(() => since(admin, from).filter((request) => request.method === 'DELETE').map((request) => `${request.method} ${request.path.replace(/users\/.+$/, 'users/<userId>')} ${request.status}`), [
      `DELETE /api/calendars/${ADA}/users/<userId> 204`,
    ]);
  });

  check(122, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const { book } = week;
    await makePerson('b', ADA);
    await invite(waiting.email);
    await showWeekOf(admin, monday, 'keyboard');
    await press(page, week.slot(monday, '09:00'));
    await shown(book.dialog);
    // The people who accepted, by name, and nobody whose invitation waits.
    await becomes(async () => (await book.people.allInnerTexts()).filter((name) => name !== '').sort(), ['Alice Liddell', 'Carla Fracci', `Walk ${TAG}`, `Walk ${TAG}-a`, `Walk ${TAG}-b`].sort());
    await choose(page, book.forUser, `Walk ${TAG}-b`);
    await press(page, book.submit);
    await gone(book.dialog);
    await says(week.appointment(monday, '09:00').who, `Walk ${TAG}-b`);
    await press(page, week.slot(wednesday, '12:00'));
    await shown(book.dialog);
    await choose(page, book.forUser, `Walk ${TAG}`);
    await press(page, book.submit);
    await gone(book.dialog);
    await says(week.appointment(wednesday, '12:00').who, `Walk ${TAG}`);
  });

  check(123, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const { removing } = users;
    const week = weekScreen(page);
    const name = `Walk ${TAG}-b`;
    const row = users.row(personOfTheRun('b').email);
    await press(page, frame(page).link(words.frame.nav.users));
    await press(page, row.remove);
    await shown(removing.dialog);
    await says(removing.question, words.users.removeQuestion(name));
    await keyboardOn(removing.keep);
    // Enter is on "Keep": nothing is removed.
    await page.keyboard.press('Enter');
    await gone(removing.dialog);
    await says(row.name, name);
    await press(page, row.remove);
    await shown(removing.dialog);
    await press(page, removing.remove);
    await gone(removing.dialog);
    await becomes(() => row.count(), 0);
    await showWeekOf(admin, monday, 'keyboard');
    await becomes(() => week.appointment(monday, '09:00').count(), 0);
    await shown(week.slot(monday, '09:00'));
    // The account ended with its only calendar.
    const login = loginScreen(second.page);
    const gone_ = personOfTheRun('b');
    await typeIn(second.page, login.email, gone_.email);
    await typeIn(second.page, login.password, gone_.password);
    await press(second.page, login.signIn);
    await says(login.error, words.failures.reasons.invalid_credentials);
  });

  check(124, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const { removing } = users;
    // The keyboard of check 123 opened the panel on its way.
    await collapsePanel(admin);
    await frame(page).link(words.frame.nav.users).click();
    await users.email.fill(offlineOne.email);
    await users.invite.click();
    await users.inviting.confirm.click();
    await users.inviting.close.click();
    const row = users.row(offlineOne.email);
    await shown(row);
    await offline(admin, true);
    await row.remove.click();
    await removing.remove.click();
    await says(removing.failure, words.failures.reasons.network);
    await shown(removing.dialog);
    await offline(admin, false);
    await removing.remove.click();
    await gone(removing.dialog);
    await becomes(() => row.count(), 0);
  });

  check(125, async () => {
    const week = weekScreen(admin.page);
    const { book } = week;
    await makePerson('d', ADA);
    await showWeekOf(admin, monday);
    await week.slot(monday, '09:00').click();
    await shown(book.dialog);
    await book.forUser.selectOption({ label: `Walk ${TAG}-d` });
    // In the second window, as `admin` too, the person is removed while the dialog is open.
    await signIn(second, 'admin');
    const theirs = usersScreen(second.page);
    // The window kept the address of "Calendars", where the person before it was.
    await calendarsScreen(second.page).row('Studio Ada').open.click();
    await frame(second.page).link(words.frame.nav.users).click();
    await theirs.row(personOfTheRun('d').email).remove.click();
    await theirs.removing.remove.click();
    await gone(theirs.removing.dialog);
    await book.submit.click();
    await says(book.failure, words.failures.reasons.user_not_found);
    await book.close.click();
    await gone(book.dialog);
  });

  check(126, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    await frame(page).link(words.frame.nav.users).click();
    await shown(users.row('Alice Liddell'));
    // A row stays inside the list, its buttons at its right end; the page does not scroll sideways.
    for (const name of ['alice@example.com', invited.email]) {
      const row = users.row(name);
      for (const part of [row.name, row.email, row.address, row.status, row.remove]) {
        expect(await withinWidth(part)).toBe(true);
        expect(await inside(part, row)).toBe(true);
      }
    }
    // The dialog's sentence with a long address wraps inside the dialog.
    const long = `walk-${TAG}-${'long'.repeat(12)}@example.com`;
    await users.email.fill(long);
    await users.invite.click();
    await says(users.inviting.question, words.users.inviteQuestion(long));
    expect(await inside(users.inviting.question, users.inviting.dialog)).toBe(true);
    expect(await withinWidth(users.inviting.dialog)).toBe(true);
    await users.inviting.back.click();
    expect(await pageScrollsSideways(page)).toBe(false);
    await becomes(() => addressOf(page), `#/calendars/${ADA}/users`);
  });

  // The browser's own lines: the address invited already (409), the invitation cognito-local
  // cannot send again (500), the removal with no network and the list read after it, the booking
  // for a person removed (404), the sign-in of an account that ended (400), and the sign-out
  // after the first sign-in, whose token cognito-local does not know to revoke (400): the page
  // signs out all the same.
  consoleIsClean(() => [admin, second], [
    { line: /status of 409/, times: 1 },
    { line: /status of 500/, times: 1 },
    { line: /ERR_INTERNET_DISCONNECTED/, times: 2 },
    { line: /status of 404/, times: 1 },
    { line: /status of 400/, times: 2 },
  ]);
});
