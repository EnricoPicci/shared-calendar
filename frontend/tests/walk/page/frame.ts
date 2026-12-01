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

// Watches the frame from now on: every role and every first link of the navigation it shows
// while it is on screen is kept, so that a check can say whether the frame ever showed the words
// of another language, even for a moment. `framesSeen` answers what was kept, each once.
export const watchFrame = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const seen = new Set<string>();
    Reflect.set(globalThis, 'walkFrames', seen);
    const app = document.querySelector<HTMLElement>('#app')!;
    const note = (): void => {
      if (app.hidden) return;
      for (const selector of ['header.bar .role', 'nav a.nav-link']) {
        const text = (app.querySelector(selector)?.textContent ?? '').trim();
        if (text !== '') seen.add(text);
      }
    };
    new MutationObserver(note).observe(app, { subtree: true, childList: true, characterData: true, attributes: true });
    note();
  });
export const framesSeen = (page: Page): Promise<string[]> => page.evaluate(() => [...(Reflect.get(globalThis, 'walkFrames') as Set<string>)]);

// The pieces of the header that show something, by name.
export function headerPieces(page: Page) {
  const { title, calendarName, toCalendars, username, role, signOut } = frame(page);
  return { title, calendarName, toCalendars, username, role, signOut };
}
