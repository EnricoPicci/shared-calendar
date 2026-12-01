import { addressOf, frame } from './page/frame';
import { loginScreen } from './page/login';
import { meScreen } from './page/me';
import { passwordScreen } from './page/password';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, TAG } from './support/days';
import { press, typeIn } from './support/keyboard';
import { MODE } from './support/mode';
import { becomes, gone, holds, outOfUse, says, shown, usable } from './support/see';
import { signIn, signOut, windowOf } from './support/session';
import { PASSWORDS, addressOf as mailOf, seeded, useReset, type Seeded } from './support/stack';
import { inWords, mark, since, useBrowser, type Window } from './support/window';
import { LANGUAGE_NAMES, words } from './support/words';

// "My details" and "Password" as the Administrator: docs/FRONTEND_WALK.md section 4.10, checks
// 201 and 202, as `admin`. It leaves her details and her password as it found them.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.10 "My details" and "Password"', () => {
  useReset();
  useBrowser();

  const OLD = PASSWORDS.admin;
  const NEW = `Walk-${TAG}-Admin-1!`;

  let admin: Window;
  let hers: Seeded;
  beforeAll(async () => {
    hers = await seeded('admin');
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
  });

  check(201, async () => {
    const { page } = admin;
    const me = meScreen(page);
    await press(page, frame(page).link(words.frame.nav.me));
    await shown(me.root);
    await becomes(() => addressOf(page), `#/calendars/${ADA}/me`);
    const detailsAreHers = async (familyName: string): Promise<void> => {
      await becomes(() => me.terms.allInnerTexts(), [words.html.profile.email, words.html.profile.givenName, words.html.profile.familyName, words.html.profile.address]);
      await says(me.email, mailOf('admin'));
      await says(me.givenName, hers.givenName);
      await says(me.familyName, familyName);
      await says(me.address, hers.address);
    };
    await detailsAreHers(hers.familyName);
    await says(me.askEdit, words.html.common.edit);
    await says(me.languageLabel, words.html.me.language);
    await becomes(() => me.languages.allInnerTexts(), [LANGUAGE_NAMES.en, LANGUAGE_NAMES.it]);
    await holds(me.language, MODE.language);
    // "Edit" saves with one PUT, then one GET, and the screen shows what was saved.
    for (const familyName of [`${hers.familyName}-Walk`, hers.familyName]) {
      await press(page, me.askEdit);
      await shown(me.edit.dialog);
      await typeIn(page, me.edit.familyName, familyName);
      const from = mark(admin);
      await press(page, me.edit.save);
      await gone(me.edit.dialog);
      await becomes(() => since(admin, from).filter((request) => request.path === '/api/me').map(inWords), ['PUT /api/me 200', 'GET /api/me 200']);
      await detailsAreHers(familyName);
    }
  });

  check(202, async () => {
    const { page } = admin;
    const app = frame(page);
    const password = passwordScreen(page);
    const login = loginScreen(page);
    const toCognito = (from: number): string[] => since(admin, from).filter((request) => request.path.startsWith('/cognito')).map(inWords);
    const isEmpty = async (): Promise<void> => {
      await shown(password.form);
      await becomes(() => password.labels.allInnerTexts(), [words.html.password.current, words.html.password.newPassword, words.html.password.newPasswordAgain]);
      for (const field of [password.current, password.next, password.again]) await holds(field, '');
      await says(password.currentHint, words.password.currentEmpty);
      await says(password.againHint, words.password.againEmpty);
      await outOfUse(password.submit);
    };
    const change = async (current: string, next: string): Promise<void> => {
      await typeIn(page, password.current, current);
      await typeIn(page, password.next, next);
      await typeIn(page, password.again, next);
      await usable(password.submit);
      await press(page, password.submit);
    };
    // The screen, with "Password" after "My details", the last two of the navigation.
    let from = mark(admin);
    expect((await app.links.allInnerTexts()).slice(-2)).toEqual([words.frame.nav.me, words.frame.nav.password]);
    await press(page, app.links.last());
    await becomes(() => addressOf(page), `#/calendars/${ADA}/password`);
    await says(app.currentLink, words.frame.nav.password);
    await isEmpty();
    expect(toCognito(from)).toEqual([]);
    // A wrong current password: refused under its field, the three fields emptied, still signed in.
    from = mark(admin);
    await change('Wrong-Pass-1!', NEW);
    await says(password.currentRefusal, words.failures.reasons.wrong_current_password);
    await becomes(() => password.currentIsMarked(), true);
    for (const field of [password.current, password.next, password.again]) await holds(field, '');
    await shown(app.root);
    await becomes(() => toCognito(from), ['POST /cognito/ ChangePassword 400']);
    // The change: signed out, the sign-in screen says so, and no password is in the page.
    from = mark(admin);
    await change(OLD, NEW);
    await shown(login.form);
    await says(login.notice, words.password.changed);
    await holds(login.email, '');
    await holds(login.password, '');
    await becomes(() => toCognito(from), ['POST /cognito/ ChangePassword 200']);
    const whole = page.url() + (await page.content());
    expect(whole.includes(NEW) || whole.includes(OLD)).toBe(false);
    // The old password no longer signs in; the new one does, back on the screen left.
    await typeIn(page, login.email, mailOf('admin'));
    await typeIn(page, login.password, OLD);
    await press(page, login.signIn);
    await says(login.error, words.failures.reasons.invalid_credentials);
    await says(login.notice, '');
    await typeIn(page, login.email, mailOf('admin'));
    await typeIn(page, login.password, NEW);
    await press(page, login.signIn);
    await shown(app.root);
    await says(app.calendarName, 'Studio Ada');
    await becomes(() => addressOf(page), `#/calendars/${ADA}/password`);
    await isEmpty();
    // Back to the seed's password, which signs in again.
    await change(NEW, OLD);
    await shown(login.form);
    await says(login.notice, words.password.changed);
    await signIn(admin, 'admin', OLD);
    await gone(login.form);
    await signOut(admin);
  });

  // The browser's own lines for the wrong current password and the old password at the sign-in.
  consoleIsClean(() => [admin], [{ line: /status of 400/, times: 2 }]);
});
