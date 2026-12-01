import { calendarsScreen } from './page/calendars';
import { addressOf, frame, typeAddress } from './page/frame';
import { loginScreen } from './page/login';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { makePerson, type Person } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO } from './support/days';
import { press, typeIn } from './support/keyboard';
import { inGreen } from './support/layout';
import { becomes, gone, says, shown } from './support/see';
import { signIn, signOut } from './support/session';
import { useReset } from './support/stack';
import { inWords, mark, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "A calendar left, and an account ended" of docs/FRONTEND_WALK.md section 6.4, checks 246 to
// 248: a person of the run, a User of "Studio Ada" and of "Studio Bruno", leaves one calendar,
// then the other, and the account ends with the last.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.4 A calendar left, and an account ended', () => {
  useReset();
  useBrowser();

  let leaver: Person;
  let window: Window;
  beforeAll(async () => {
    leaver = await makePerson('k', ADA, BRUNO);
    window = await openWindow();
    await signIn(window, leaver);
    await shown(calendarsScreen(window.page).root);
  });

  const api = (from: number): string[] => since(window, from).filter((request) => request.path.startsWith('/api/')).map(inWords);
  // "Leave this calendar" on a row, then in the dialog, by keyboard.
  const leave = async (name: string): Promise<void> => {
    const calendars = calendarsScreen(window.page);
    await press(window.page, calendars.row(name).leave);
    await says(calendars.leaving.question, words.calendars.leaveQuestion(name));
    await press(window.page, calendars.leaving.leave);
  };

  check(246, async () => {
    const { page } = window;
    const calendars = calendarsScreen(page);
    await becomes(() => calendars.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
    const from = mark(window);
    await leave('Studio Ada');
    await gone(calendars.leaving.dialog);
    await becomes(() => calendars.names.allInnerTexts(), ['Studio Bruno']);
    await becomes(() => api(from).filter((request) => request.startsWith('DELETE')), [`DELETE /api/me/calendars/${ADA} 200`]);
    // Still signed in.
    await shown(frame(page).signOut);
    await says(frame(page).username, leaver.email);
  });

  check(247, async () => {
    const { page } = window;
    const app = frame(page);
    await typeAddress(page, `#/calendars/${ADA}/week`);
    await weekScreen(page).loaded();
    await becomes(() => addressOf(page), `#/calendars/${BRUNO}/week`);
    await says(app.calendarName, 'Studio Bruno');
    await press(page, app.toCalendars);
    await shown(calendarsScreen(page).root);
  });

  check(248, async () => {
    const { page } = window;
    const login = loginScreen(page);
    const from = mark(window);
    await leave('Studio Bruno');
    await shown(login.form);
    await becomes(() => api(from).filter((request) => request.startsWith('DELETE')), [`DELETE /api/me/calendars/${BRUNO} 204`]);
    await says(login.notice, words.calendars.accountEnded);
    expect(await inGreen(login.notice)).toBe(true);
    await typeIn(page, login.email, leaver.email);
    await typeIn(page, login.password, leaver.password);
    await press(page, login.signIn);
    await says(login.error, words.failures.reasons.invalid_credentials);
    await says(login.notice, '');
    // Neither calendar lists the person any more.
    // The address typed before the sign-in is kept by it.
    for (const [administrator, calendar] of [['admin', ADA], ['bruno', BRUNO]] as const) {
      await typeAddress(page, `#/calendars/${calendar}/users`);
      await signIn(window, administrator);
      const users = usersScreen(page);
      await shown(users.root);
      await becomes(async () => (await users.rows.count()) > 0, true);
      await becomes(() => users.row(leaver.email).count(), 0);
      await signOut(window);
    }
  });

  // The browser's own lines: the session of the account that ended, which Cognito no longer
  // knows when the page signs it out, and the sign-in tried after it.
  consoleIsClean(() => [window], [{ line: /status of 400/, times: 2 }]);
});
