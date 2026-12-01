import { calendarsScreen } from './page/calendars';
import { frame } from './page/frame';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, addDays, useOneDay } from './support/days';
import { showWeekOf } from './support/flows';
import { becomes, says, saysInOneLine } from './support/see';
import { windowOf } from './support/session';
import { useReset } from './support/stack';
import { useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The time busy in the other calendar" of docs/FRONTEND_WALK.md section 3.3, check 32: `alice`
// holds an appointment in "Studio Bruno" on next week's Tuesday at 09:00.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('3.3 The time busy in the other calendar', () => {
  useReset();
  useBrowser();
  useOneDay();

  let alice: Window;
  beforeAll(async () => {
    alice = await windowOf('alice');
    await calendarsScreen(alice.page).row('Studio Ada').open.click();
    await weekScreen(alice.page).loaded();
  });

  const tuesday = addDays(DATES.nextMonday, 1);

  check(32, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const calendars = calendarsScreen(page);
    await showWeekOf(alice, tuesday);
    // A striped block in the place of a free slot: no button, and no calendar's name.
    const block = week.elsewhere(tuesday, '09:00');
    await saysInOneLine(block, `09:00–10:00 ${words.html.week.busyElsewhere}`);
    await becomes(() => block.evaluate((element) => element.tagName), 'DIV');
    await becomes(() => week.slot(tuesday, '09:00').count(), 0);
    // Her own appointments of this calendar are drawn as always.
    expect(await week.owners.allInnerTexts()).toContain(words.appointment.you);
    await frame(page).toCalendars.click();
    await calendars.row('Studio Bruno').open.click();
    await week.loaded();
    await showWeekOf(alice, tuesday);
    const hers = week.appointment(tuesday, '09:00');
    await says(hers.who, words.appointment.you);
    await says(hers.note, 'In the other calendar');
    await becomes(() => week.elsewhere(tuesday, '09:00').count(), 0);
    await becomes(() => week.legend.allInnerTexts(), ['Sala']);
    await frame(page).toCalendars.click();
    await calendars.row('Studio Ada').open.click();
    await week.loaded();
    await says(frame(page).calendarName, 'Studio Ada');
    await becomes(async () => (await page.evaluate(() => location.hash)).includes(ADA), true);
  });

  consoleIsClean(() => [alice]);
});
