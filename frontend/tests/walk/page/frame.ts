import type { Page } from 'playwright';

// The frame of a signed-in person in frontend/index.html (`#app`): the header, the navigation,
// and what belongs to no screen.
export function frame(page: Page) {
  const root = page.locator('#app');
  const header = root.locator('header.bar');
  return {
    root,
    title: header.locator('.title'),
    // The name of the calendar the person is in; empty outside one.
    calendarName: header.locator('.calendar-name'),
    toCalendars: header.locator('a.to-calendars'),
    username: header.locator('.username'),
    role: header.locator('.role'),
    signOut: header.locator('button.sign-out'),
    // The links of the navigation, in their order, and one of them by its words.
    links: root.locator('nav a.nav-link'),
    link: (name: string) => root.locator('nav a.nav-link').filter({ hasText: new RegExp(`^${escape(name)}$`) }),
    // The link of the screen on show.
    currentLink: root.locator('nav a.nav-link[aria-current]'),
    // The screens on show: one, whatever the person did.
    screensShown: root.locator('main.screen > section:not([hidden])'),
    // A dialog that is open, whichever.
    openDialogs: page.locator('dialog[open]'),
  };
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Presses "Sign out" by script, where a modal dialog keeps it out of a person's reach: it stands
// for a session that ends by itself (the mark [S] of docs/FRONTEND_WALK.md section 1).
export const endSession = (page: Page): Promise<void> => page.evaluate(() => document.querySelector<HTMLButtonElement>('#app header button.sign-out')!.click());

// Sets the part of the page's address after the #, as a person typing in the address bar does.
export const typeAddress = (page: Page, hash: string): Promise<void> => page.evaluate((to) => { location.hash = to; }, hash);

// The part of the page's address after the #: the screen on show.
export const addressOf = (page: Page): Promise<string> => page.evaluate(() => location.hash);
