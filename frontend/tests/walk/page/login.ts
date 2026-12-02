import type { Page } from 'playwright';

// The sign-in screen of frontend/index.html (`#login`), with the forgotten password that takes
// its place: each thing a check looks at or presses, named once.
export function loginScreen(page: Page) {
  const root = page.locator('#login');
  const form = root.locator('form.sign-in');
  const forgotten = root.locator('section.forgot-password');
  const ask = forgotten.locator('form.ask-code');
  const set = forgotten.locator('form.set-password');
  return {
    root,
    // What the screen says after a change of password.
    notice: root.locator('p.notice'),
    form,
    email: form.locator('input[name=email]'),
    emailLabel: form.locator('label').filter({ has: page.locator('input[name=email]') }).locator('span'),
    password: form.locator('input[name=password]'),
    // The eye beside the password, which shows it and hides it again.
    reveal: form.locator('button.reveal'),
    signIn: form.locator('button.primary'),
    error: form.locator('p.error'),
    forgot: form.locator('button.forgot'),
    title: root.locator('h1'),
    passwordLabel: form.locator('label').filter({ has: page.locator('input[name=password]') }).locator('span'),
    // The page's language: the label with its list, the label's words, the list and its choices.
    language: root.locator('label.language'),
    languageLabel: root.locator('label.language span'),
    languageList: root.locator('label.language select'),
    languages: root.locator('label.language select option'),
    forgotten: {
      section: forgotten,
      heading: forgotten.locator('h2'),
      // The first step: the address.
      ask: {
        form: ask,
        fields: ask.locator('input'),
        email: ask.locator('input[name=email]'),
        emailLabel: ask.locator('label span'),
        send: ask.locator('button.submit'),
        back: ask.locator('button.back'),
      },
      // The second step: the code and the new password twice.
      set: {
        form: set,
        sent: set.locator('p.sent'),
        code: set.locator('input[name=code]'),
        next: set.locator('input[name=next]'),
        again: set.locator('input[name=again]'),
        hints: set.locator('.hint'),
        failure: set.locator('p.failure'),
        save: set.locator('button.submit'),
        another: set.locator('button.another'),
        back: set.locator('button.back'),
      },
    },
  };
}

// The language the browser remembers for the page (its local storage), or null; and the language
// the page says it is written in (`<html lang>`).
export const rememberedLanguage = (page: Page): Promise<string | null> => page.evaluate(() => localStorage.getItem('shared-calendar.language'));
export const pageLanguage = (page: Page): Promise<string> => page.evaluate(() => document.documentElement.lang);
