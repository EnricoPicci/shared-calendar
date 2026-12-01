import { assistantPanel } from './page/assistant';
import { calendarsScreen } from './page/calendars';
import { addressOf, frame } from './page/frame';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, useOneDay } from './support/days';
import { press } from './support/keyboard';
import { becomes, gone, keyboardOn, says, shown } from './support/see';
import { windowOf } from './support/session';
import { addressOf as mailOf, useReset } from './support/stack';
import { useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Calendars", and into a calendar: docs/FRONTEND_WALK.md section 3.1, checks 5 to 8, as
// `alice`, a User of both calendars.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('3.1 "Calendars", and into a calendar', () => {
  useReset();
  useBrowser();
  useOneDay();

  let alice: Window;
  beforeAll(async () => {
    alice = await windowOf('alice');
  });

  check(5, async () => {
    const { page } = alice;
    const calendars = calendarsScreen(page);
    const app = frame(page);
    const panel = assistantPanel(page);
    await shown(calendars.root);
    await becomes(() => addressOf(page), '#/calendars');
    await says(calendars.heading, words.html.calendars.heading);
    await gone(calendars.invitations);
    await says(calendars.yoursHeading, words.html.calendars.yours);
    await becomes(() => calendars.rows.count(), 2);
    for (const name of ['Studio Ada', 'Studio Bruno']) {
      const row = calendars.row(name);
      await says(row.role, words.frame.roles.user);
      await says(row.open, words.html.calendars.open);
      await says(row.leave, words.html.calendars.leave);
    }
    await becomes(() => app.links.allInnerTexts(), [words.frame.nav.calendars, words.frame.nav.me, words.frame.nav.password]);
    await says(app.title, words.html.frame.title);
    await says(app.username, mailOf('alice'));
    await says(app.signOut, words.html.frame.signOut);
    await says(app.calendarName, '');
    await says(app.role, '');
    await gone(app.toCalendars);
    // The assistant's bar: the heading, the field and "Send", collapsed.
    await shown(panel.heading);
    await shown(panel.field);
    await shown(panel.send);
    await gone(panel.talk);
  });

  check(6, async () => {
    const { page } = alice;
    const calendars = calendarsScreen(page);
    const app = frame(page);
    const week = weekScreen(page);
    await press(page, calendars.row('Studio Ada').open);
    await week.loaded();
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await press(page, app.toCalendars);
    await shown(calendars.root);
    await becomes(() => addressOf(page), '#/calendars');
    await press(page, calendars.row('Studio Bruno').open);
    await week.loaded();
    await becomes(() => addressOf(page), `#/calendars/${BRUNO}/week`);
    await press(page, app.toCalendars);
    await shown(calendars.root);
    await press(page, calendars.row('Studio Ada').open);
    await week.loaded();
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
  });

  check(7, async () => {
    const { page } = alice;
    const app = frame(page);
    await says(app.calendarName, 'Studio Ada');
    await says(app.toCalendars, words.html.frame.calendars);
    await says(app.username, mailOf('alice'));
    await says(app.role, words.frame.roles.user);
    await becomes(() => app.links.allInnerTexts(), [words.frame.nav.week, words.frame.nav.appointments, words.frame.nav.me, words.frame.nav.password]);
    await becomes(async () => (await addressOf(page)).endsWith('/week'), true);
  });

  check(8, async () => {
    const { page } = alice;
    const calendars = calendarsScreen(page);
    const { dialog, title, question, stay } = calendars.leaving;
    await press(page, frame(page).toCalendars);
    await shown(calendars.root);
    await press(page, calendars.row('Studio Ada').leave);
    await shown(dialog);
    await says(title, words.html.calendars.leaveTitle);
    await says(question, words.calendars.leaveQuestion('Studio Ada'));
    await keyboardOn(stay);
    await page.keyboard.press('Enter');
    await gone(dialog);
    await press(page, calendars.row('Studio Ada').leave);
    await shown(dialog);
    await page.keyboard.press('Escape');
    await gone(dialog);
    await becomes(() => calendars.rows.count(), 2);
    await shown(calendars.row('Studio Ada').root);
    await shown(calendars.row('Studio Bruno').root);
  });

  consoleIsClean(() => [alice]);
});
