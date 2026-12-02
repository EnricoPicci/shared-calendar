import { assistantPanel } from './page/assistant';
import { firstSignIn } from './page/first';
import { addressOf, frame } from './page/frame';
import { loginScreen } from './page/login';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { makeTestUser } from './support/api';
import { check, consoleIsClean } from './support/check';
import { showsAndHides } from './support/flows';
import { ADA, TAG } from './support/days';
import { press, typeIn } from './support/keyboard';
import { pageScrollsSideways, takesTheWidth, withinWidth } from './support/layout';
import { needsOf } from './support/password';
import { becomes, gone, holds, keyboardOn, outOfUse, says, shown, usable } from './support/see';
import { signIn, signOut } from './support/session';
import { useReset } from './support/stack';
import { inWords, mark, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The first sign-in: Choose your password" of docs/FRONTEND_WALK.md section 6.1, checks 221
// to 229: a User of "Studio Ada" made by the operator's command with a temporary password
// chooses a password of their own, and is removed at the end. Check 230 of that section is
// walked at the deployed page only.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.1 The first sign-in: "Choose your password"', () => {
  useReset();
  useBrowser();

  const FIRST = `walk-${TAG}-first@example.com`;
  const SECOND = `walk-${TAG}-first-two@example.com`;
  const TEMPORARY = `Walk-${TAG}-Temp-1!`;
  const NEW = `Walk-${TAG}-First-2?`;

  let window: Window;
  beforeAll(async () => {
    makeTestUser(FIRST, ADA, TEMPORARY);
    window = await openWindow();
  });

  const toCognito = (from: number): string[] => since(window, from).filter((request) => request.path.startsWith('/cognito')).map(inWords);
  // The sign-in form filled by keyboard and "Sign in" pressed.
  const signInWith = async (email: string, password: string): Promise<void> => {
    const login = loginScreen(window.page);
    await typeIn(window.page, login.email, email);
    await typeIn(window.page, login.password, password);
    await press(window.page, login.signIn);
  };
  // The week of "Studio Ada" with the header of the new User.
  const isInTheWeek = async (): Promise<void> => {
    const app = frame(window.page);
    await weekScreen(window.page).loaded();
    await says(app.calendarName, 'Studio Ada');
    await says(app.username, FIRST);
    await says(app.role, words.frame.roles.user);
    await becomes(() => addressOf(window.page), `#/calendars/${ADA}/week`);
  };
  // As `admin`, in "Users": the row of a User made by the command, then the User removed.
  const removeInUsers = async (email: string): Promise<void> => {
    const { page } = window;
    const users = usersScreen(page);
    await signIn(window, 'admin');
    await frame(page).link(words.frame.nav.users).click();
    const row = users.row(email);
    await says(row.name, 'Test User');
    await says(row.status, words.users.status.accepted);
    await row.remove.click();
    await users.removing.remove.click();
    await gone(users.removing.dialog);
    await becomes(() => users.row(email).count(), 0);
    await signOut(window);
  };

  check(221, async () => {
    const { page } = window;
    const { choose } = firstSignIn(page);
    await page.reload();
    await shown(loginScreen(page).form);
    const from = mark(window);
    await signInWith(FIRST, TEMPORARY);
    await shown(choose.section);
    await gone(loginScreen(page).form);
    await says(choose.heading, words.html.choose.heading);
    await says(choose.about, `${words.html.choose.aboutBefore} ${FIRST} ${words.html.choose.aboutAfter}`);
    await keyboardOn(choose.next);
    await becomes(() => choose.labels.allInnerTexts(), [words.html.password.newPassword, words.html.password.newPasswordAgain]);
    await becomes(() => choose.needs.allInnerTexts(), needsOf(''));
    expect(needsOf('')).toHaveLength(5);
    await says(choose.againHint, words.password.againEmpty);
    await says(choose.submit, words.html.choose.submit);
    await outOfUse(choose.submit);
    await says(choose.cancel, words.html.common.cancel);
    await showsAndHides(page, choose.next, 'Walk-Shown-Pass-3?');
    await showsAndHides(page, choose.again, 'Walk-Shown-Pass-3?');
    // No frame, no header, no panel.
    await gone(frame(page).root);
    await gone(assistantPanel(page).heading);
    await becomes(() => toCognito(from), ['POST /cognito/ InitiateAuth 200']);
  });

  check(222, async () => {
    const { page } = window;
    const { choose } = firstSignIn(page);
    await typeIn(page, choose.next, 'walk');
    await becomes(() => choose.needs.allInnerTexts(), needsOf('walk'));
    // One character at a time: after each, the list holds what the text still misses.
    for (let length = 5; length <= NEW.length; length += 1) {
      await page.keyboard.type(NEW.charAt(length - 1));
      await becomes(() => choose.needs.allInnerTexts(), needsOf(`walk${NEW.slice(4, length)}`));
    }
    await becomes(() => choose.needs.count(), 0);
    // The password itself starts with a capital: typed whole, nothing is missed either.
    await typeIn(page, choose.next, NEW);
    await becomes(() => choose.needs.count(), 0);
    await typeIn(page, choose.again, NEW.slice(0, -1));
    await says(choose.againHint, words.password.differ);
    await outOfUse(choose.submit);
    await page.keyboard.type(NEW.slice(-1));
    await holds(choose.again, NEW);
    await says(choose.againHint, '');
    await usable(choose.submit);
  });

  check(223, async () => {
    const { page } = window;
    const { choose } = firstSignIn(page);
    const login = loginScreen(page);
    const from = mark(window);
    await press(page, choose.cancel);
    await shown(login.form);
    await gone(choose.section);
    await holds(login.email, FIRST);
    await holds(login.password, '');
    await keyboardOn(login.password);
    await says(login.error, '');
    expect(toCognito(from)).toEqual([]);
    await signInWith(FIRST, TEMPORARY);
    await shown(choose.section);
    await holds(choose.next, '');
    await holds(choose.again, '');
  });

  check(224, async () => {
    const { page } = window;
    const { choose } = firstSignIn(page);
    await typeIn(page, choose.next, 'Weak-1');
    await typeIn(page, choose.again, 'Weak-1');
    const from = mark(window);
    await page.keyboard.press('Enter');
    await becomes(() => choose.needs.allInnerTexts(), needsOf('Weak-1'));
    expect(needsOf('Weak-1').length).toBeGreaterThan(0);
    await outOfUse(choose.submit);
    await shown(choose.section);
    expect(since(window, from)).toEqual([]);
  });

  check(225, async () => {
    const { page } = window;
    const first = firstSignIn(page);
    await typeIn(page, first.choose.next, NEW);
    await typeIn(page, first.choose.again, NEW);
    const from = mark(window);
    await press(page, first.choose.submit);
    // The week at once: no "Your details" (the command gave the three), no "Calendars".
    await isInTheWeek();
    expect(toCognito(from)[0]).toBe('POST /cognito/ RespondToAuthChallenge 200');
    expect(toCognito(from).filter((request) => request.includes('RespondToAuthChallenge'))).toHaveLength(1);
    await gone(first.details.screen);
    await gone(first.choose.section);
    // Neither password, nor the session, is in the page or in its address.
    const html = await page.content();
    expect(html.includes(NEW) || html.includes(TEMPORARY) || html.includes('eyJ')).toBe(false);
    expect(page.url()).not.toContain('eyJ');
  });

  check(226, async () => {
    const { page } = window;
    const login = loginScreen(page);
    await press(page, frame(page).signOut);
    await shown(login.form);
    await signInWith(FIRST, TEMPORARY);
    await says(login.error, words.failures.reasons.invalid_credentials);
    await gone(firstSignIn(page).choose.section);
  });

  check(227, async () => {
    const { page } = window;
    await signInWith(FIRST, NEW);
    await isInTheWeek();
    await press(page, frame(page).signOut);
    await shown(loginScreen(page).form);
  });

  check(228, async () => {
    await removeInUsers(FIRST);
  });

  check(229, async () => {
    const { page } = window;
    const { choose } = firstSignIn(page);
    const login = loginScreen(page);
    // A new account made by the command, as far as the list of conditions half met.
    makeTestUser(SECOND, ADA, TEMPORARY);
    await login.email.fill(SECOND);
    await login.password.fill(TEMPORARY);
    await login.signIn.click();
    await shown(choose.section);
    await choose.next.fill('walk');
    await becomes(() => choose.needs.allInnerTexts(), needsOf('walk'));
    expect(await takesTheWidth(choose.section)).toBe(true);
    for (const thing of [choose.section, choose.about, ...(await choose.needs.all()), choose.next, choose.again, choose.submit, choose.cancel]) expect(await withinWidth(thing)).toBe(true);
    expect(await pageScrollsSideways(page)).toBe(false);
    await choose.cancel.click();
    await shown(login.form);
    await removeInUsers(SECOND);
  });

  // The browser's own lines: the sign-in with the temporary password that no longer holds, and
  // before it the sign-out of check 226, where cognito-local answers 400 to the revoking of a
  // session that began with the choice of a password (the page signs out all the same).
  consoleIsClean(() => [window], [{ line: /status of 400/, times: 2 }]);
});
