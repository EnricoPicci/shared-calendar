import { calendarsScreen } from './page/calendars';
import { addressOf, frame, typeAddress } from './page/frame';
import { loginScreen } from './page/login';
import { passwordScreen } from './page/password';
import { privacyNotice } from './page/privacy';
import { check, consoleIsClean } from './support/check';
import { showsAndHides } from './support/flows';
import { press, typeIn } from './support/keyboard';
import { pageScrollsSideways, withinWidth } from './support/layout';
import { becomes, gone, holds, keyboardOn, outOfUse, says, shown, usable } from './support/see';
import { PASSWORDS, addressOf as mailOf, confirmationCodeOf, useReset } from './support/stack';
import { hold, inWords, mark, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The sign-in screen" of docs/FRONTEND_WALK.md section 2: its checks 1 to 4 and those of the
// forgotten password, 4a to 4d, and of the privacy notice, 4e to 4h. One window, one person at a
// time.
describe('2. The sign-in screen', () => {
  useReset();
  useBrowser();

  let window: Window;
  beforeAll(async () => {
    window = await openWindow();
  });

  // A password the page's hints accept, for carla while her own is forgotten.
  const NEW_PASSWORD = 'Walk-Forgot-Pass-2?';

  check(1, async () => {
    const { page } = window;
    const login = loginScreen(page);
    await typeIn(page, login.email, mailOf('alice'));
    await showsAndHides(page, login.password, 'Wrong-Pass-1!');
    await typeIn(page, login.password, 'Wrong-Pass-1!');
    // Shown when "Sign in" sends it, the password is hidden again.
    await press(page, login.reveal);
    await becomes(() => login.password.getAttribute('type'), 'text');
    await press(page, login.signIn);
    await says(login.error, words.failures.reasons.invalid_credentials);
    await becomes(() => login.password.getAttribute('type'), 'password');
    await usable(login.email);
    await usable(login.password);
    await usable(login.signIn);
    await holds(login.email, mailOf('alice'));
    await says(login.emailLabel, words.html.login.email);
  });

  check(2, async () => {
    const { page } = window;
    const login = loginScreen(page);
    // The sign-in's call is held, so that the button is looked at while the call is under way.
    const release = await hold(window, '**/cognito/**', 'InitiateAuth');
    await login.password.fill(PASSWORDS.alice);
    await login.signIn.click();
    await outOfUse(login.signIn);
    await release();
    const calendars = calendarsScreen(page);
    await shown(calendars.root);
    await becomes(() => addressOf(page), '#/calendars');
    await says(calendars.heading, words.html.calendars.heading);
    await becomes(() => calendars.rows.count(), 2);
  });

  check(3, async () => {
    const { page } = window;
    const login = loginScreen(page);
    const from = mark(window);
    await press(page, frame(page).signOut);
    await shown(login.form);
    await holds(login.email, '');
    await holds(login.password, '');
    await says(login.error, '');
    // One request to Cognito sent at the press, which takes the session's tokens back.
    await becomes(() => since(window, from).filter((request) => request.path.startsWith('/cognito')).map(inWords), ['POST /cognito/ RevokeToken 200']);
  });

  check(4, async () => {
    const { page } = window;
    const login = loginScreen(page);
    const app = frame(page);
    const from = mark(window);
    await typeIn(page, login.email, ' Alice@Example.com ');
    await typeIn(page, login.password, PASSWORDS.alice);
    await press(page, login.signIn);
    await shown(app.root);
    await says(app.username, mailOf('alice'));
    // The address the page sent: trimmed and in small letters.
    const signIn = since(window, from).find((request) => request.target === 'InitiateAuth');
    expect((JSON.parse(signIn?.body ?? '{}') as { AuthParameters?: { USERNAME?: string } }).AuthParameters?.USERNAME).toBe(mailOf('alice'));
    await press(page, app.signOut);
    await shown(login.form);
  });

  check('4a', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const { ask, heading, section } = login.forgotten;
    await press(page, login.forgot);
    await shown(section);
    await says(heading, words.html.forgot.heading);
    await becomes(() => ask.fields.count(), 1);
    await says(ask.emailLabel, words.html.login.email);
    await keyboardOn(ask.email);
    await says(ask.send, words.html.forgot.send);
    await says(ask.back, words.html.forgot.back);
    await gone(login.form);
    await gone(login.language);
    await press(page, ask.back);
    await shown(login.form);
    await gone(section);
    await holds(login.email, '');
    await holds(login.password, '');
    await keyboardOn(login.email);
    await says(login.error, '');
    await says(login.notice, '');
  });

  check('4b', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const { ask, set } = login.forgotten;
    await press(page, login.forgot);
    await typeIn(page, ask.email, 'nobody@example.com');
    await press(page, ask.send);
    await shown(set.form);
    await says(set.sent, words.forgot.sent);
    await shown(set.code);
    await shown(set.next);
    await shown(set.again);
    await becomes(() => set.hints.count(), 3);
    await showsAndHides(page, set.next, NEW_PASSWORD);
    await showsAndHides(page, set.again, NEW_PASSWORD);
    await outOfUse(set.save);
    await shown(set.another);
    await shown(set.back);
    await typeIn(page, set.code, '123456');
    await typeIn(page, set.next, NEW_PASSWORD);
    await typeIn(page, set.again, NEW_PASSWORD);
    await press(page, set.save);
    await says(set.failure, words.failures.reasons.code_refused);
    await press(page, set.another);
    await shown(ask.form);
    await gone(set.form);
    await holds(ask.email, 'nobody@example.com');
  });

  check('4c', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const { ask, set } = login.forgotten;
    await typeIn(page, ask.email, mailOf('carla'));
    await press(page, ask.send);
    await shown(set.form);
    await says(set.sent, words.forgot.sent);
    await becomes(() => typeof confirmationCodeOf(mailOf('carla')), 'string');
    const code = confirmationCodeOf(mailOf('carla')) ?? '';
    await typeIn(page, set.code, code === '000000' ? '111111' : '000000');
    await typeIn(page, set.next, NEW_PASSWORD);
    await typeIn(page, set.again, NEW_PASSWORD);
    await press(page, set.save);
    await says(set.failure, words.failures.reasons.code_refused);
    await holds(set.next, NEW_PASSWORD);
    await holds(set.again, NEW_PASSWORD);
    await typeIn(page, set.code, code);
    await press(page, set.save);
    await shown(login.form);
    await says(login.notice, words.forgot.changed);
    await holds(login.email, '');
    await holds(login.password, '');
    await typeIn(page, login.email, mailOf('carla'));
    await typeIn(page, login.password, NEW_PASSWORD);
    await press(page, login.signIn);
    await shown(frame(page).root);
  });

  check('4d', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const app = frame(page);
    const password = passwordScreen(page);
    await app.link(words.frame.nav.password).click();
    await shown(password.form);
    await password.current.fill(NEW_PASSWORD);
    await password.next.fill(PASSWORDS.carla);
    await password.again.fill(PASSWORDS.carla);
    await password.submit.click();
    await shown(login.form);
    await says(login.notice, words.password.changed);
    await login.email.fill(mailOf('carla'));
    await login.password.fill(PASSWORDS.carla);
    await login.signIn.click();
    await shown(app.root);
    await app.signOut.click();
    await shown(login.form);
  });

  check('4e', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const notice = privacyNotice(page);
    const { privacy } = words.html;
    await says(notice.fromLogin, words.html.frame.privacy);
    await typeIn(page, login.email, mailOf('alice'));
    await press(page, notice.fromLogin);
    await shown(notice.root);
    await becomes(() => addressOf(page), '#/privacy');
    await says(notice.heading, privacy.heading);
    await says(notice.back, words.html.common.back);
    await becomes(() => notice.parts.allInnerTexts(), [privacy.whoHeading, privacy.dataHeading, privacy.groundHeading, privacy.seenHeading, privacy.suppliersHeading, privacy.keptHeading, privacy.rightsHeading, privacy.complaintHeading]);
    await says(notice.updated, privacy.updated);
    await keyboardOn(notice.heading);
    // Alone on the page: no sign-in form, no frame.
    await gone(login.root);
    await gone(frame(page).root);
    for (const paragraph of await notice.paragraphs.all()) expect(await withinWidth(paragraph)).toBe(true);
    expect(await pageScrollsSideways(page)).toBe(false);
  });

  check('4f', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const notice = privacyNotice(page);
    await press(page, notice.back);
    await shown(login.form);
    await gone(notice.root);
    await holds(login.email, mailOf('alice'));
    await login.email.fill('');
  });

  check('4g', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const notice = privacyNotice(page);
    const from = mark(window);
    await typeAddress(page, '#/privacy');
    await page.reload();
    await shown(notice.root);
    await says(notice.heading, words.html.privacy.heading);
    await gone(login.root);
    // Nobody is signed in, and the notice asks the server for nothing.
    expect(since(window, from).filter((request) => !request.path.startsWith('/cognito')).map(inWords)).toEqual([]);
    await press(page, notice.back);
    await shown(login.form);
    await gone(notice.root);
  });

  check('4h', async () => {
    const { page } = window;
    const login = loginScreen(page);
    const app = frame(page);
    const notice = privacyNotice(page);
    for (const who of ['alice', 'admin'] as const) {
      await login.email.fill(mailOf(who));
      await login.password.fill(PASSWORDS[who]);
      await login.signIn.click();
      await shown(app.root);
      await shown(notice.fromFrame);
      const address = await addressOf(page);
      await notice.fromFrame.click();
      await shown(notice.root);
      await gone(app.root);
      await becomes(() => addressOf(page), '#/privacy');
      await notice.back.click();
      await shown(app.root);
      await gone(notice.root);
      await becomes(() => addressOf(page), address);
      await says(app.username, mailOf(who));
      await app.signOut.click();
      await shown(login.form);
    }
  });

  // The answers the checks ask for: the wrong password of check 1, the address with no account
  // and its code of check 4b, the wrong code of check 4c.
  consoleIsClean(() => [window], [{ line: /status of 400/, times: 4 }]);
});
