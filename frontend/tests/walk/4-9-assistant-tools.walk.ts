import { assistantTexts } from '@shared-calendar/shared';
import { assistantPanel } from './page/assistant';
import { availabilityScreen } from './page/availability';
import { frame } from './page/frame';
import { settingsScreen } from './page/settings';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { addWindow, apiAs, createType, makePerson, type Person } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, TAG, TODAY, addDays, useOneDay } from './support/days';
import { readSettings, saveSettings, showDate, type Settings } from './support/flows';
import { press } from './support/keyboard';
import { MODE } from './support/mode';
import { becomes, gone, holds, says, shown } from './support/see';
import { windowOf } from './support/session';
import { useReset } from './support/stack';
import { useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The assistant's Administrator tools" of docs/FRONTEND_WALK.md section 4.9, checks 199 and
// 200, against the fake Claude. Before them the stack is given what check 200 takes away: the
// User `walk-<tag>-a` of "Studio Ada" and a type `walk-<tag> early` in each calendar, open from
// 05:00 to 07:00 on the three early days in "Studio Ada" and on the thirteenth in "Studio Bruno".
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe("4.9 The assistant's Administrator tools", () => {
  useReset();
  useBrowser();
  useOneDay();

  const EARLY = `walk-${TAG} early`;
  const earlyDays = [25, 26, 27].map((days) => addDays(TODAY, days));
  const thirteenth = addDays(TODAY, 13);
  const said = assistantTexts(MODE.language);

  let admin: Window;
  let bruno: Window | undefined;
  let user: Person;
  let found: Settings;
  beforeAll(async () => {
    const asAdmin = await apiAs('admin');
    const typeOfAda = await createType(asAdmin, ADA, EARLY);
    for (const date of earlyDays) await addWindow(asAdmin, ADA, { date, start: '05:00', end: '07:00', typeId: typeOfAda });
    const asBruno = await apiAs('bruno');
    await addWindow(asBruno, BRUNO, { date: thirteenth, start: '05:00', end: '07:00', typeId: await createType(asBruno, BRUNO, EARLY) });
    user = await makePerson('a', ADA);
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
  }, 120_000);

  check(199, async () => {
    const { page } = admin;
    const panel = assistantPanel(page);
    const settings = settingsScreen(page);
    const nav = words.frame.nav;
    // The bar on each of the Administrator's screens.
    await shown(panel.heading);
    for (const screen of [nav.users, nav.availability, nav.week, nav.settings]) {
      await frame(page).link(screen).click();
      await says(frame(page).currentLink, screen);
      await shown(panel.heading);
      await shown(panel.field);
    }
    found = await readSettings(admin);
    await panel.field.fill('fake: set the booking horizon of the settings journey');
    await panel.send.click();
    await shown(panel.proposal.confirm);
    const change = said.changes.updateSettings({ changes: [{ setting: 'bookingHorizonDays', from: found.bookingHorizonDays!, to: 57 }] });
    await becomes(() => panel.proposal.summaries.allInnerTexts(), [said.inCalendar('Studio Ada', change)]);
    await panel.proposal.confirm.click();
    await becomes(() => panel.proposal.outcomes.allInnerTexts(), [words.assistant.done]);
    // The form behind shows the new value with nothing pressed.
    await holds(settings.field('bookingHorizonDays'), '57');
    await panel.newConversation.click();
    await becomes(() => panel.messages.count(), 0);
    await panel.heading.click();
    await gone(panel.talk);
    await saveSettings(admin, { bookingHorizonDays: found.bookingHorizonDays });
    await says(settings.saved, words.html.settings.saved);
  });

  // In "A single date" each date shown and its extra window deleted, then the type, by keyboard.
  const takeEarlyAway = async (window: Window, dates: string[]): Promise<void> => {
    const { page } = window;
    const availability = availabilityScreen(page);
    const { date, confirming } = availability;
    await press(page, frame(page).link(words.frame.nav.availability));
    await shown(availability.types.row(EARLY));
    for (const day of dates) {
      await showDate(window, day, 'keyboard');
      await becomes(() => date.extras.rows.inWords(), [`05:00 – 07:00 ${EARLY}`]);
      await press(page, date.extras.rows.at('05:00 – 07:00').delete);
      await shown(confirming.dialog);
      await press(page, confirming.confirm);
      await gone(confirming.dialog);
      await says(date.extras.none, words.date.noExtras);
    }
    await press(page, availability.types.row(EARLY).delete);
    await shown(confirming.dialog);
    await press(page, confirming.confirm);
    await gone(confirming.dialog);
    await becomes(() => availability.types.row(EARLY).count(), 0);
  };

  check(200, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    await press(page, frame(page).link(words.frame.nav.users));
    await press(page, users.row(user.email).remove);
    await shown(users.removing.dialog);
    await press(page, users.removing.remove);
    await gone(users.removing.dialog);
    await becomes(() => users.row(user.email).count(), 0);
    await takeEarlyAway(admin, earlyDays);
    bruno = await windowOf('bruno');
    await weekScreen(bruno.page).loaded();
    await takeEarlyAway(bruno, [thirteenth]);
    // In both calendars the types and the patterns are the seed's, and the settings as found.
    const ada = availabilityScreen(page);
    await becomes(() => ada.types.names.allInnerTexts(), ['Piscina', 'Studio']);
    await becomes(() => ada.patterns.rows.count(), 8);
    await becomes(() => availabilityScreen(bruno!.page).types.names.allInnerTexts(), ['Sala']);
    expect(await readSettings(admin)).toEqual(found);
    // Nothing new in the console of either window.
    for (const window of [admin, bruno]) expect(window.errors.filter((line) => !/script-src|Content Security Policy|unsafe-eval/.test(line))).toEqual([]);
  });

  consoleIsClean(() => [admin, ...(bruno ? [bruno] : [])], []);
});
