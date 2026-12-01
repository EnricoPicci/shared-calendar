import type { Locator } from 'playwright';
import { availabilityScreen } from './page/availability';
import { detailDialog } from './page/detail';
import { frame } from './page/frame';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TODAY, useOneDay } from './support/days';
import { cancelAt, showDate, showWeekOf } from './support/flows';
import { choose, press, typeDate, whereKeyboardIs } from './support/keyboard';
import { endsInDots, evenlyBeside, heightOf, onOneLine, pageScrollsSideways, showsItsValue, sideBySide } from './support/layout';
import { becomes, gone, says, saysLike, shown } from './support/see';
import { windowOf } from './support/session';
import { useReset } from './support/stack';
import { useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Times on 5-minute steps" of docs/FRONTEND_WALK.md section 4.7, checks 179 to 192: `admin` and
// `alice`, in next week's Sunday, which the seed leaves empty.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.7 Times on 5-minute steps', () => {
  useReset();
  useBrowser();
  useOneDay();

  const sunday = DATES.nextSunday;
  const SUNDAY = words.dates.weekdayName(7);
  const fiveApart = Array.from({ length: 12 }, (_, step) => String(step * 5).padStart(2, '0'));
  const hours = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, hour) => String(from + hour).padStart(2, '0'));

  let admin: Window;
  let alice: Window;
  beforeAll(async () => {
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
    alice = await windowOf('alice');
    await alice.page.goto(`${alice.page.url().split('#')[0]}#/calendars/${ADA}/week`);
    await weekScreen(alice.page).loaded();
  });

  type Clock = { start: Locator; startMinute: Locator; end: Locator; endMinute: Locator };
  // A time chosen by keyboard in the two lists of a start. An end is chosen minute first: the
  // end's hours follow the start, and its minute can be set at any hour.
  const chooseStart = async (clock: Clock, time: string): Promise<void> => {
    await choose(admin.page, clock.start, time.slice(0, 2));
    await choose(admin.page, clock.startMinute, time.slice(3));
  };
  const chooseEnd = async (clock: Clock, time: string): Promise<void> => {
    await choose(admin.page, clock.endMinute, time.slice(3));
    await choose(admin.page, clock.end, time.slice(0, 2));
  };
  const thePattern = () => availabilityScreen(admin.page).patterns.row(SUNDAY, '08:05 – 12:05');

  check(179, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).patterns;
    await press(page, frame(page).link(words.frame.nav.availability));
    await shown(availabilityScreen(page).types.row('Studio'));
    // Two lists side by side with a colon between them, for the start and for the end.
    expect(await sideBySide(create.start, create.startMinute)).toBe(true);
    expect(await sideBySide(create.end, create.endMinute)).toBe(true);
    await becomes(() => create.colons.allInnerTexts(), [':', ':']);
    // Tab goes from the start's hour to its minute, then to the end's hour and minute.
    const lists = { 'start hour': create.start, 'start minute': create.startMinute, 'end hour': create.end, 'end minute': create.endMinute };
    const order: string[] = [];
    await choose(page, create.start, '09');
    for (let stop = 0; stop < 3; stop += 1) {
      await page.keyboard.press('Tab');
      order.push(await whereKeyboardIs(lists));
    }
    expect(order).toEqual(['start minute', 'end hour', 'end minute']);
    // What a screen reader is told: "Hour" and "Minute", in the group "Start" or "End".
    const told = await create.form.ariaSnapshot();
    for (const group of [words.html.book.start, words.html.book.end]) expect(told).toContain(`group "${group}"`);
    expect(told).toContain(`combobox "${words.html.book.hour}"`);
    expect(told).toContain(`combobox "${words.html.book.minute}"`);
    await becomes(() => create.startMinutes.allInnerTexts(), fiveApart);
    // The end's minute is the start's: shown, and not a choice.
    await becomes(() => create.endMinutes.allInnerTexts(), ['00']);
  });

  check(180, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).patterns;
    await chooseStart(create, '08:05');
    await becomes(create.times, ['08:05', '09:05']);
    await becomes(() => create.endHours.allInnerTexts(), hours(9, 23));
    await becomes(() => create.endMinutes.allInnerTexts(), ['05']);
    await choose(page, create.end, '12');
    await becomes(create.times, ['08:05', '12:05']);
    // The end keeps its hour when the start's minute changes.
    await choose(page, create.startMinute, '30');
    await becomes(create.times, ['08:30', '12:30']);
  });

  check(181, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).patterns;
    await choose(page, create.start, '23');
    await becomes(() => create.startMinutes.allInnerTexts(), ['00']);
    await becomes(create.times, ['23:00', '24:00']);
    await becomes(() => create.endHours.allInnerTexts(), ['24']);
    await choose(page, create.start, '08');
    await becomes(create.times, ['08:00', '09:00']);
    await becomes(() => create.endHours.allInnerTexts(), hours(9, 24));
  });

  check(182, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).patterns;
    await choose(page, create.weekday, SUNDAY);
    await chooseStart(create, '08:05');
    await choose(page, create.end, '12');
    await becomes(create.times, ['08:05', '12:05']);
    await choose(page, create.type, 'Studio');
    await typeDate(page, create.validFrom, TODAY);
    await press(page, create.submit);
    await shown(thePattern());
    await says(thePattern().type, 'Studio');
    await becomes(create.times, ['09:00', '10:00']);
  });

  check(183, async () => {
    const { page } = admin;
    const { changing } = availabilityScreen(page);
    await press(page, thePattern().change);
    await shown(changing.dialog);
    await becomes(changing.times, ['08:05', '12:05']);
    // A new hour of the start puts the end an hour after it.
    await choose(page, changing.start, '10');
    await becomes(changing.times, ['10:05', '11:05']);
    await press(page, changing.close);
    await gone(changing.dialog);
    await shown(thePattern());
  });

  check(184, async () => {
    const { page } = admin;
    const { date } = availabilityScreen(page);
    await showDate(admin, sunday, 'keyboard');
    await press(page, date.now.edit);
    await shown(date.draft.box);
    await choose(page, date.draft.start, '14');
    await becomes(date.draft.times, ['14:00', '15:00']);
    await chooseStart(date.extras, '16:40');
    await becomes(date.extras.times, ['16:40', '17:40']);
    await becomes(() => date.extras.endMinutes.allInnerTexts(), ['40']);
    await press(page, date.draft.discard);
    await gone(date.draft.box);
  });

  const four = ['08:05–09:05', '09:05–10:05', '10:05–11:05', '11:05–12:05'];

  check(185, async () => {
    const week = weekScreen(admin.page);
    await showWeekOf(admin, sunday);
    await becomes(() => week.windows(sunday).allInnerTexts(), ['Studio']);
    await becomes(() => week.freeSlotsOf(sunday).allInnerTexts(), four);
  });

  check(186, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    const { book } = week;
    await press(page, week.slot(sunday, '10:05'));
    await shown(book.dialog);
    await becomes(book.times, ['10:05', '11:05']);
    await becomes(() => book.startHours.allInnerTexts(), hours(8, 12));
    await becomes(() => book.endHours.allInnerTexts(), hours(8, 12));
    await becomes(() => book.minutes.allInnerTexts(), fiveApart);
    await becomes(() => book.endMinutes.allInnerTexts(), fiveApart);
    await choose(page, book.startMinute, '10');
    await becomes(book.times, ['10:10', '11:10']);
    await chooseEnd(book, '10:35');
    await becomes(book.times, ['10:10', '10:35']);
    await choose(page, book.forUser, 'Alice Liddell');
    await press(page, book.submit);
    await gone(book.dialog);
    // Her appointment, and the slot a tab "Full" beside it.
    const hers = week.appointment(sunday, '10:10');
    await says(hers.who, 'Alice Liddell');
    await says(hers.time, '10:10–10:35');
    await says(week.tab(sunday, '10:05').places, words.week.full);
    await press(page, hers);
    await shown(detail.dialog);
    await saysLike(detail.when, /10:10–10:35/);
    await press(page, detail.cancel);
    await gone(detail.dialog);
    await becomes(() => week.freeSlotsOf(sunday).allInnerTexts(), four);
  });

  check(187, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const { book } = week;
    await press(page, week.slot(sunday, '09:05'));
    await shown(book.dialog);
    // A start before the window.
    await chooseStart(book, '08:00');
    await becomes(book.times, ['08:00', '09:00']);
    await choose(page, book.forUser, 'Alice Liddell');
    await press(page, book.submit);
    await says(book.failure, words.failures.reasons.outside_availability);
    await shown(book.dialog);
    // An end that would pass the window's stops at it.
    await chooseStart(book, '11:40');
    await becomes(book.times, ['11:40', '12:05']);
    await press(page, book.close);
    await gone(book.dialog);
  });

  const short = [
    { slot: '08:05', from: '08:05', to: '08:10' },
    { slot: '09:05', from: '09:05', to: '09:20' },
    { slot: '09:05', from: '09:30', to: '09:40' },
    { slot: '10:05', from: '10:10', to: '10:15' },
    { slot: '10:05', from: '10:15', to: '11:05' },
  ];

  check(188, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const { book } = week;
    for (const { slot, from, to } of short) {
      await press(page, week.slot(sunday, slot));
      await shown(book.dialog);
      await chooseStart(book, from);
      await chooseEnd(book, to);
      await becomes(book.times, [from, to]);
      await choose(page, book.forUser, 'Alice Liddell');
      await press(page, book.submit);
      await gone(book.dialog);
      await shown(week.appointment(sunday, from));
    }
    await becomes(() => week.freeSlotsOf(sunday).allInnerTexts(), ['11:05–12:05']);
  });

  // The five of check 188 as a week draws them, for whoever looks: the four short ones a quarter
  // of an hour tall with their words on one line, the two of 10:10 and 10:15 side by side.
  const drawnAsFive = async (window: Window, who: string): Promise<void> => {
    const week = weekScreen(window.page);
    await becomes(() => week.appointmentsOf(sunday).count(), 5);
    await becomes(async () => [...new Set(await week.ownersOf(sunday).allInnerTexts())], [who]);
    await becomes(() => week.shortOnesOf(sunday).count(), 4);
    const hour = await heightOf(week.appointment(sunday, '10:15'));
    for (const block of await week.shortOnesOf(sunday).all()) {
      expect(Math.abs((await heightOf(block)) - (hour * 60) / 50 / 4)).toBeLessThanOrEqual(3);
      expect(await onOneLine(block)).toBe(true);
    }
    const narrow = week.appointment(sunday, '10:10');
    const beside = week.appointment(sunday, '10:15');
    // Half the width each, the tab at their right; the short one says its start alone, and a
    // name too long for it ends in "…".
    expect(await sideBySide(narrow, beside)).toBe(true);
    const widths = [(await narrow.boundingBox())!.width, (await beside.boundingBox())!.width];
    expect(Math.abs(widths[0]! - widths[1]!)).toBeLessThanOrEqual(2);
    await says(narrow.time, '10:10');
    await says(narrow.who, who);
    expect(await endsInDots(narrow.who)).toBe(true);
    // The others take the whole width, less the room of the tab.
    for (const time of ['08:05', '09:05', '09:30']) {
      const block = week.appointment(sunday, time);
      expect((await block.boundingBox())!.width).toBeGreaterThan(widths[0]! * 1.8);
      await says(block.time, short.filter((one) => one.from === time).map((one) => `${one.from}–${one.to}`)[0]!);
    }
  };

  check(189, async () => {
    const week = weekScreen(admin.page);
    const detail = detailDialog(admin.page);
    await drawnAsFive(admin, 'Alice Liddell');
    for (const time of ['08:05', '09:05']) expect(await evenlyBeside(week.appointment(sunday, time), week.tab(sunday, time))).toBe(true);
    await says(week.tab(sunday, '10:05').places, words.week.full);
    await week.appointment(sunday, '10:10').click();
    await shown(detail.dialog);
    await saysLike(detail.when, /10:10–10:15/);
    await detail.close.click();
    await gone(detail.dialog);
  });

  check(190, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await showWeekOf(alice, sunday);
    await drawnAsFive(alice, words.appointment.you);
    // Sunday offers the one slot left free.
    await becomes(() => week.slotTimesOf(sunday).allInnerTexts(), ['11:05–12:05']);
    await press(page, week.slot(sunday, '11:05'));
    await shown(week.book.dialog);
    await press(page, week.book.submit);
    await gone(week.book.dialog);
    const last = week.appointment(sunday, '11:05');
    await says(last.time, '11:05–12:05');
    await says(last.who, words.appointment.you);
    await becomes(() => week.slotsOf(sunday).count(), 0);
  });

  check(191, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    const week = weekScreen(page);
    // The two lists of a time fit beside each other, each showing its whole value, in the
    // book dialog, in the forms of "Availability" and in the dialog of a pattern.
    const fits = async (clock: Clock): Promise<void> => {
      expect(await sideBySide(clock.start, clock.startMinute)).toBe(true);
      expect(await sideBySide(clock.end, clock.endMinute)).toBe(true);
      for (const list of [clock.start, clock.startMinute, clock.end, clock.endMinute]) expect(await showsItsValue(list)).toBe(true);
    };
    await week.slot(sunday, '08:05').click();
    await shown(week.book.dialog);
    await fits(week.book);
    await week.book.close.click();
    await gone(week.book.dialog);
    expect(await pageScrollsSideways(page)).toBe(false);
    await frame(page).link(words.frame.nav.availability).click();
    await shown(thePattern());
    await fits(availability.patterns.create);
    await showDate(admin, sunday);
    await fits(availability.date.extras);
    await availability.date.now.edit.click();
    await shown(availability.date.draft.box);
    await fits(availability.date.draft);
    await availability.date.draft.discard.click();
    await thePattern().change.click();
    await shown(availability.changing.dialog);
    await fits(availability.changing);
    await availability.changing.close.click();
    await gone(availability.changing.dialog);
    expect(await pageScrollsSideways(page)).toBe(false);
  });

  check(192, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    for (const time of [...short.map((one) => one.from), '11:05']) await cancelAt(admin, sunday, time);
    await frame(page).link(words.frame.nav.availability).click();
    await thePattern().delete.click();
    await shown(availability.confirming.dialog);
    await availability.confirming.confirm.click();
    await gone(availability.confirming.dialog);
    await becomes(() => availability.patterns.rows.count(), 8);
    // Sunday is empty again.
    await showWeekOf(admin, sunday);
    await becomes(() => weekScreen(page).blocksOf(sunday).count(), 0);
  });

  // The browser's own line for the booking outside the window's hours.
  consoleIsClean(() => [admin, alice], [{ line: /status of 409/, times: 1 }]);
});
