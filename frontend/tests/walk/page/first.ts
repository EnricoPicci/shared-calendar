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
      about: choose.locator('p.about'),
      account: choose.locator('.account'),
      labels: choose.locator('label span'),
      needs: choose.locator('ul.needs li'),
      againHint: choose.locator('.again-field p.hint'),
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
      labels: details.locator('label span'),
      fields: details.locator('input, textarea'),
      refusals: details.locator('p.refusal'),
      givenNameRefusal: details.locator('.given-name-field p.refusal'),
      familyNameRefusal: details.locator('.family-name-field p.refusal'),
      addressRefusal: details.locator('.address-field p.refusal'),
      // How many of the three fields are marked as in fault.
      marked: details.locator('[aria-invalid=true]'),
      save: details.locator('button.submit'),
    },
    invitations: {
      section: invitations,
      heading: invitations.locator('h3'),
      failure: invitations.locator('p.failure'),
      rows: invitations.locator('li.calendar-row'),
      names: invitations.locator('li.calendar-row .name'),
      // The buttons that answer an invitation: "Accept" and "Decline" of every row.
      buttons: invitations.locator('li.calendar-row button:not(.own-notice)'),
      // The invitation to a calendar, by its name.
      row: (name: string) => {
        const row = invitations.locator('li.calendar-row').filter({ hasText: name });
        return Object.assign(row, { name: row.locator('.name'), role: row.locator('.role'), privacy: row.locator('button.own-notice'), accept: row.locator('button.accept'), decline: row.locator('button.decline') });
      },
    },
  };
}
