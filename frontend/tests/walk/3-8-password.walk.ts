import { PASSWORD_POLICY, PASSWORD_SYMBOLS, passwordProblems } from '@shared-calendar/shared';
import { calendarsScreen } from './page/calendars';
import { addressOf, frame } from './page/frame';
import { loginScreen } from './page/login';
import { passwordScreen } from './page/password';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, TAG } from './support/days';
import { press, typeIn } from './support/keyboard';
import { becomes, gone, holds, outOfUse, says, shown, usable } from './support/see';
import { signIn, signOut, windowOf } from './support/session';
import { PASSWORDS, addressOf as mailOf, useReset } from './support/stack';
import { hold, inWords, mark, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Password" of docs/FRONTEND_WALK.md section 3.8, checks 82 to 91: `alice` changes her password
// to the walk's and then back, so that the file leaves the account as it found it.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('3.8 "Password"', () => {
  useReset();
  useBrowser();

  const OLD = PASSWORDS.alice;
  const NEW = `Walk-${TAG}-Alice-1!`;

  let alice: Window;
  beforeAll(async () => {
    alice = await windowOf('alice');
    await calendarsScreen(alice.page).row('Studio Ada').open.click();
    await weekScreen(alice.page).loaded();
  });

  const toCognito = (from: number): string[] => since(alice, from).filter((request) => request.path.startsWith('/cognito')).map(inWords);
  // The conditions a text still misses, in the words of the list under "New password".
  const needsOf = (text: string): string[] =>
    passwordProblems(text).map((problem) => {
      const sentence = words.password.problems[problem];
      if (problem === 'too_short') return words.password.problems.too_short(PASSWORD_POLICY.minimumLength);
      if (problem === 'too_long') return words.password.problems.too_long(PASSWORD_POLICY.maximumLength);
      if (problem === 'no_symbol') return words.password.problems.no_symbol([...PASSWORD_SYMBOLS].join(' '));
      return sentence as string;
    });
  // The form as it is before anything is typed: three empty fields, their hints, the button out of use.
  const isEmptyWithItsHints = async (): Promise<void> => {
    const password = passwordScreen(alice.page);
    await shown(password.form);
    await becomes(() => password.labels.allInnerTexts(), [words.html.password.current, words.html.password.newPassword, words.html.password.newPasswordAgain]);
    await holds(password.current, '');
    await holds(password.next, '');
    await holds(password.again, '');
    await says(password.currentHint, words.password.currentEmpty);
    await becomes(() => password.needs.allInnerTexts(), needsOf(''));
    await says(password.againHint, words.password.againEmpty);
    await says(password.about, words.html.password.about);
    await says(password.submit, words.html.password.submit);
    await outOfUse(password.submit);
  };
  // The three fields filled and the form sent, by keyboard.
  const change = async (current: string, next: string): Promise<void> => {
    const { page } = alice;
    const password = passwordScreen(page);
    await typeIn(page, password.current, current);
    await typeIn(page, password.next, next);
    await typeIn(page, password.again, next);
    await usable(password.submit);
    await press(page, password.submit);
  };
  // The sign-in by keyboard, with one password or the other.
  const typeSignIn = async (password: string): Promise<void> => {
    const { page } = alice;
    const login = loginScreen(page);
    await typeIn(page, login.email, mailOf('alice'));
    await typeIn(page, login.password, password);
    await press(page, login.signIn);
  };

  check(82, async () => {
    const { page } = alice;
    const app = frame(page);
    const from = mark(alice);
    expect((await app.links.allInnerTexts()).at(-1)).toBe(words.frame.nav.password);
    await press(page, app.links.last());
    await becomes(() => addressOf(page), `#/calendars/${ADA}/password`);
    await says(app.currentLink, words.frame.nav.password);
    await isEmptyWithItsHints();
    // The five conditions, the last with the 32 symbols.
    expect(needsOf('')).toHaveLength(5);
    expect(PASSWORD_SYMBOLS).toHaveLength(32);
    expect(toCognito(from)).toEqual([]);
  });

  check(83, async () => {
    const { page } = alice;
    const password = passwordScreen(page);
    await typeIn(page, password.next, 'walk');
    await becomes(() => password.needs.allInnerTexts(), needsOf('walk'));
    // One character at a time: each condition goes from the list as soon as it is met.
    await page.keyboard.press('Home');
    await page.keyboard.press('Delete');
    await page.keyboard.type('W');
    await page.keyboard.press('End');
    for (let length = 5; length <= NEW.length; length += 1) {
      await page.keyboard.type(NEW[length - 1]!);
      await becomes(() => password.needs.allInnerTexts(), needsOf(NEW.slice(0, length)));
    }
    await holds(password.next, NEW);
    await becomes(() => password.needs.count(), 0);
    await page.keyboard.type(' ');
    await becomes(() => password.needs.allInnerTexts(), [words.password.problems.blank]);
    await page.keyboard.press('Backspace');
    await becomes(() => password.needs.count(), 0);
  });

  check(84, async () => {
    const { page } = alice;
    const password = passwordScreen(page);
    await typeIn(page, password.again, NEW.slice(0, -1));
    await says(password.againHint, words.password.differ);
    await page.keyboard.type(NEW.slice(-1));
    await holds(password.again, NEW);
    await says(password.againHint, '');
    await typeIn(page, password.current, NEW);
    await becomes(() => password.needs.allInnerTexts(), [words.password.problems.same_as_current]);
    await outOfUse(password.submit);
  });

  check(85, async () => {
    const { page } = alice;
    const password = passwordScreen(page);
    const from = mark(alice);
    await change('Wrong-Pass-1!', NEW);
    await says(password.currentRefusal, words.failures.reasons.wrong_current_password);
    await becomes(() => password.currentIsMarked(), true);
    await holds(password.current, '');
    await holds(password.next, '');
    await holds(password.again, '');
    await shown(frame(page).root);
    await becomes(() => addressOf(page), `#/calendars/${ADA}/password`);
    await becomes(() => toCognito(from), ['POST /cognito/ ChangePassword 400']);
  });

  check(86, async () => {
    const { page } = alice;
    const password = passwordScreen(page);
    const login = loginScreen(page);
    const from = mark(alice);
    // The call is held, so that the button is looked at while it is under way.
    const release = await hold(alice, '**/cognito/**', 'ChangePassword');
    await password.current.fill(OLD);
    await password.next.fill(NEW);
    await password.again.fill(NEW);
    await password.submit.click();
    await outOfUse(password.submit);
    await release();
    await shown(login.form);
    await says(login.notice, words.password.changed);
    await holds(login.email, '');
    await holds(login.password, '');
    await becomes(() => toCognito(from), ['POST /cognito/ ChangePassword 200']);
    // No password in the address, nor anywhere in the page.
    const whole = page.url() + (await page.content());
    expect(whole.includes(NEW) || whole.includes(OLD)).toBe(false);
  });

  check(87, async () => {
    const login = loginScreen(alice.page);
    await typeSignIn(OLD);
    await says(login.error, words.failures.reasons.invalid_credentials);
    await says(login.notice, '');
  });

  check(88, async () => {
    const { page } = alice;
    const app = frame(page);
    const login = loginScreen(page);
    await typeSignIn(NEW);
    await shown(app.root);
    await says(app.calendarName, 'Studio Ada');
    await becomes(() => addressOf(page), `#/calendars/${ADA}/password`);
    await isEmptyWithItsHints();
    await press(page, app.signOut);
    await shown(login.form);
    await says(login.notice, '');
  });

  check(89, async () => {
    const { page } = alice;
    const app = frame(page);
    const password = passwordScreen(page);
    await signIn(alice, 'alice', NEW);
    await shown(password.form);
    await password.current.fill('x');
    await password.next.fill('y');
    await password.again.fill('z');
    await app.link(words.frame.nav.week).click();
    await weekScreen(page).loaded();
    await app.link(words.frame.nav.password).click();
    await isEmptyWithItsHints();
    await app.toCalendars.click();
    await shown(calendarsScreen(page).root);
    await app.link(words.frame.nav.password).click();
    await becomes(() => addressOf(page), '#/password');
    await isEmptyWithItsHints();
    await says(app.calendarName, '');
  });

  check(90, async () => {
    const { page } = alice;
    const password = passwordScreen(page);
    const login = loginScreen(page);
    await password.current.fill(NEW);
    await password.next.fill(OLD);
    await password.again.fill(OLD);
    await password.submit.click();
    await shown(login.form);
    await says(login.notice, words.password.changed);
    // The seeded password signs in again.
    await signIn(alice, 'alice', OLD);
    await gone(login.form);
    await signOut(alice);
  });

  check(91, async () => {
    // No password and no token in any line of the console.
    for (const line of alice.errors) {
      expect(line.includes(NEW) || line.includes(OLD)).toBe(false);
      expect(line).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
    }
  });

  // The browser's own lines for the wrong current password and the refused sign-in.
  consoleIsClean(() => [alice], [{ line: /status of 400/, times: 2 }]);
});
