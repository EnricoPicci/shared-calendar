import type { Page } from 'playwright';

// The frame of a signed-in person in frontend/index.html (`#app`): the header, the navigation,
// and the screens that belong to no calendar.
export function frame(page: Page) {
  const root = page.locator('#app');
  return {
    root,
    username: root.locator('header .username'),
    signOut: root.locator('header button.sign-out'),
    // A link of the navigation, by its words.
    link: (name: string) => root.locator('nav a.nav-link').filter({ hasText: name }),
    calendars: root.locator('#calendars'),
    calendarsHeading: root.locator('#calendars h2'),
    // The calendars the person is in, one row each.
    yourCalendars: root.locator('#calendars section.yours li.calendar-row'),
  };
}

// The part of the page's address after the #: the screen on show.
export const addressOf = (page: Page): Promise<string> => page.evaluate(() => location.hash);
