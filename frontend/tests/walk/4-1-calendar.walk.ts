import { calendarsScreen } from './page/calendars';
import { addressOf, frame, typeAddress } from './page/frame';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA } from './support/days';
import { press } from './support/keyboard';
import { becomes, gone, says, shown } from './support/see';
import { windowOf } from './support/session';
import { addressOf as mailOf, useReset } from './support/stack';
import { useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Into the one calendar" of docs/FRONTEND_WALK.md section 4.1, check 92: `admin`, the
// Administrator of "Studio Ada" and of no other calendar, signs in on a window that kept no
// address.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.1 Into the one calendar', () => {
  useReset();
  useBrowser();

  let admin: Window;
  beforeAll(async () => {
    admin = await windowOf('admin');
  });

  check(92, async () => {
    const { page } = admin;
    const app = frame(page);
    const week = weekScreen(page);
    const calendars = calendarsScreen(page);
    // One calendar and no invitation: the week at once, "Calendars" not shown first.
    await week.loaded();
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await says(app.calendarName, 'Studio Ada');
    await says(app.toCalendars, words.html.frame.calendars);
    await says(app.username, mailOf('admin'));
    await says(app.role, words.frame.roles.admin);
    const nav = words.frame.nav;
    await becomes(() => app.links.allInnerTexts(), [nav.week, nav.settings, nav.users, nav.availability, nav.me, nav.password]);
    // "My appointments" is no screen of an Administrator: its address shows the week.
    await typeAddress(page, `#/calendars/${ADA}/appointments`);
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await week.loaded();
    await press(page, app.toCalendars);
    await shown(calendars.root);
    await becomes(() => calendars.rows.count(), 1);
    const row = calendars.row('Studio Ada');
    await says(row.name, 'Studio Ada');
    await says(row.role, words.frame.roles.admin);
    await says(row.open, words.html.calendars.open);
    await gone(row.leave);
    await press(page, row.open);
    await week.loaded();
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
  });

  consoleIsClean(() => [admin]);
});
