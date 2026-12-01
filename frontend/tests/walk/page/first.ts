import type { Page } from 'playwright';

// The two screens of a first sign-in in frontend/index.html: "Choose your password"
// (`#login section.first-password`) and "Your details" (`#details`); and the invitations that
// wait on "Calendars" (`#calendars section.invitations`).
export function firstSignIn(page: Page) {
  const choose = page.locator('#login section.first-password');
  const details = page.locator('#details');
  const invitations = page.locator('#calendars section.invitations');
  return {
    choose: {
      section: choose,
      heading: choose.locator('h2'),
      account: choose.locator('.account'),
      next: choose.locator('input[name=next]'),
      again: choose.locator('input[name=again]'),
      failure: choose.locator('p.failure'),
      submit: choose.locator('button.submit'),
      cancel: choose.locator('button.cancel'),
    },
    details: {
      screen: details,
      heading: details.locator('h2'),
      about: details.locator('p.about'),
      givenName: details.locator('input[name=givenName]'),
      familyName: details.locator('input[name=familyName]'),
      address: details.locator('textarea[name=address]'),
      refusals: details.locator('p.refusal'),
      save: details.locator('button.submit'),
    },
    invitations: {
      section: invitations,
      heading: invitations.locator('h3'),
      failure: invitations.locator('p.failure'),
      rows: invitations.locator('li.calendar-row'),
      // The invitation to a calendar, by its name.
      row: (name: string) => {
        const row = invitations.locator('li.calendar-row').filter({ hasText: name });
        return Object.assign(row, { name: row.locator('.name'), role: row.locator('.role'), accept: row.locator('button.accept'), decline: row.locator('button.decline') });
      },
    },
  };
}
