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
    signIn: form.locator('button.primary'),
    error: form.locator('p.error'),
    forgot: form.locator('button.forgot'),
    language: root.locator('label.language'),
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
