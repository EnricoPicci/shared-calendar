import { availabilityScreen } from './page/availability';
import { detailDialog } from './page/detail';
import { frame } from './page/frame';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { makePerson, personOfTheRun, type Person } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, useOneDay } from './support/days';
import { book, cancelAt, showWeekOf } from './support/flows';
import { choose, press, tabTo, typeIn } from './support/keyboard';
import { covered, doubleBorder, evenlyBeside, greyAndHatched, pageScrollsSideways, withinWidth } from './support/layout';
import { becomes, gone, holds, says, saysInOneLine, saysLike, shown, usable } from './support/see';
import { signIn, windowOf } from './support/session';
import { useReset } from './support/stack';
import { mark, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The capacity of a type" of docs/FRONTEND_WALK.md section 4.6, checks 156 to 178: `admin`,
// `alice` and three people of the run, in next week's Sunday, which the seed leaves empty.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.6 The capacity of a type', () => {
  useReset();
  useBrowser();
  useOneDay();

  const G = `walk-${TAG} group`;
  const sunday = DATES.nextSunday;
  const SUNDAY = words.dates.weekdayName(7);
  const nine = '09:00–10:00';
  const named = { p: `Walk ${TAG}-p`, q: `Walk ${TAG}-q`, r: `Walk ${TAG}-r` };

  let admin: Window;
  let alice: Window;
  let p: Window;
  let q: Window;
  let r: Window;
  let late: Window | undefined;
  const windows = (): Window[] => [admin, alice, p, q, r, ...(late ? [late] : [])];
  // A window of a person of the run, who has one calendar and so lands on its week.
  const windowFor = async (person: Person): Promise<Window> => {
    const window = await openWindow();
    await signIn(window, person);
    await weekScreen(window.page).loaded();
    return window;
  };
  let people: Record<'p' | 'q' | 'r', Person>;
  beforeAll(async () => {
    people = { p: await makePerson('p', ADA), q: await makePerson('q', ADA), r: await makePerson('r', ADA) };
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
    alice = await windowOf('alice');
    await alice.page.goto(`${alice.page.url().split('#')[0]}#/calendars/${ADA}/week`);
    await weekScreen(alice.page).loaded();
    p = await windowFor(people.p);
    q = await windowFor(people.q);
    r = await windowFor(people.r);
  });

  // The week of next Sunday read again, in a window that shows a week.
  const readAgain = async (window: Window): Promise<void> => {
    const week = weekScreen(window.page);
    await week.today.click();
    await week.shows(DATES.monday);
    await showWeekOf(window, sunday);
  };
  const theType = () => availabilityScreen(admin.page).types.row(G);
  const places = (count: number): string => `· ${words.availability.places(count)}`;

  check(156, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).types;
    await press(page, frame(page).link(words.frame.nav.availability));
    await shown(availabilityScreen(page).types.row('Studio'));
    await typeIn(page, create.name, G);
    const from = mark(admin);
    for (const capacity of ['0', '101', '2.5', '']) {
      await typeIn(page, create.capacity, capacity);
      await holds(create.capacity, capacity);
      await press(page, create.submit);
      await says(create.capacityRefusal, words.availability.typeCapacityHint(1, 100));
    }
    // Nothing was sent, so none of the four was taken: the type is not in the list.
    expect(since(admin, from)).toEqual([]);
    expect(await theType().count()).toBe(0);
  });

  check(157, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).types;
    await typeIn(page, create.capacity, '3');
    await press(page, create.submit);
    await shown(theType());
    await says(theType().places, places(3));
    await holds(create.name, '');
    await holds(create.capacity, '1');
  });

  check(158, async () => {
    const { page } = admin;
    const { editing } = availabilityScreen(page);
    const setCapacity = async (from: string, to: string): Promise<void> => {
      await press(page, theType().edit);
      await shown(editing.dialog);
      await says(editing.title, words.html.availability.editType);
      await holds(editing.name, G);
      await holds(editing.capacity, from);
      await typeIn(page, editing.capacity, to);
      await press(page, editing.save);
      await gone(editing.dialog);
      await says(theType().places, places(Number(to)));
    };
    await setCapacity('3', '2');
    await setCapacity('2', '3');
  });

  check(159, async () => {
    const availability = availabilityScreen(admin.page);
    const { create } = availability.patterns;
    await create.weekday.selectOption({ label: SUNDAY });
    await create.start.selectOption('09');
    await create.end.selectOption('12');
    await create.type.selectOption({ label: G });
    await create.validFrom.fill(sunday);
    await create.validUntil.fill(sunday);
    await create.submit.click();
    const row = availability.patterns.row(SUNDAY, '09:00 – 12:00');
    await shown(row);
    await says(row.type, G);
  });

  check(160, async () => {
    const week = weekScreen(alice.page);
    await showWeekOf(alice, sunday);
    await says(week.placesOf(sunday, '09:00'), words.week.placesLeft(3, 3));
    await book(alice, sunday, '09:00', `walk-${TAG} one`);
    await says(week.appointment(sunday, '09:00').who, words.appointment.you);
  });

  check(161, async () => {
    await showWeekOf(p, sunday);
    await says(weekScreen(p.page).placesOf(sunday, '09:00'), words.week.placesLeft(2, 3));
    // The third window shows next week and is left so, with the slot on offer.
    await showWeekOf(r, sunday);
    await shown(weekScreen(r.page).slot(sunday, '09:00'));
    await book(p, sunday, '09:00', '');
  });

  check(162, async () => {
    const week = weekScreen(admin.page);
    await showWeekOf(admin, sunday);
    const two = week.appointment(sunday, '09:00');
    await becomes(async () => (await two.who.allInnerTexts()).sort(), ['Alice Liddell', named.p]);
    const tab = week.tab(sunday, '09:00');
    await says(tab.places, words.week.tabLeft(1));
    // Side by side, half the width each, the narrow tab at their right.
    expect(await evenlyBeside(two, tab)).toBe(true);
    const narrow = (await tab.boundingBox())!.width < (await two.first().boundingBox())!.width / 2;
    expect(narrow).toBe(true);
    await tab.click();
    await shown(week.book.dialog);
    await saysLike(week.book.what, new RegExp(nine));
    await week.book.close.click();
    await gone(week.book.dialog);
  });

  check(163, async () => {
    await showWeekOf(q, sunday);
    await says(weekScreen(q.page).placesOf(sunday, '09:00'), words.week.placesLeft(1, 3));
    await book(q, sunday, '09:00', '');
  });

  check(164, async () => {
    late = await windowFor(people.r);
    const week = weekScreen(late.page);
    await showWeekOf(late, sunday);
    await becomes(() => week.slot(sunday, '09:00').count(), 0);
    await saysInOneLine(week.busy(sunday, '09:00'), `${nine} ${words.html.week.busy}`);
    await late.page.close();
  });

  check(165, async () => {
    const week = weekScreen(admin.page);
    await readAgain(admin);
    const three = week.appointment(sunday, '09:00');
    await becomes(async () => (await three.who.allInnerTexts()).sort(), ['Alice Liddell', named.p, named.q]);
    const tab = week.tab(sunday, '09:00');
    await says(tab.places, words.week.full);
    // A third of the width each; the tab grey and hatched, in front of what is under it.
    expect(await evenlyBeside(three, tab)).toBe(true);
    expect(await greyAndHatched(tab)).toBe(true);
    expect(await covered(tab)).toBe(false);
    expect(await tab.getAttribute('aria-label')).toBe(`${words.dates.shortDate(sunday)} ${nine} ${words.week.full}`);
    expect(await pageScrollsSideways(admin.page)).toBe(false);
  });

  check(166, async () => {
    const week = weekScreen(r.page);
    await week.slot(sunday, '09:00').click();
    await shown(week.book.dialog);
    await week.book.submit.click();
    await says(week.book.failure, words.failures.reasons.slot_taken);
    await gone(week.book.anyway);
    // Behind the dialog the slot is gone.
    await becomes(() => week.slot(sunday, '09:00').count(), 0);
    await week.book.close.click();
    await gone(week.book.dialog);
  });

  check(167, async () => {
    const { page } = admin;
    const { book: dialog } = weekScreen(page);
    await press(page, weekScreen(page).tab(sunday, '09:00'));
    await shown(dialog.dialog);
    await saysLike(dialog.what, new RegExp(nine));
    await choose(page, dialog.forUser, named.r);
    await typeIn(page, dialog.note, `walk-${TAG}`);
    await press(page, dialog.submit);
    await says(dialog.failure, words.week.fullForAdmin);
    await shown(dialog.anyway);
    await says(dialog.anywayQuestion, words.html.book.anywayBooking);
    await saysInOneLine(dialog.force, words.html.book.forceBooking);
    await shown(dialog.dialog);
  });

  check(168, async () => {
    const { page } = admin;
    const { book: dialog } = weekScreen(page);
    await tabTo(page, dialog.note);
    await page.keyboard.press('End');
    await page.keyboard.type('x');
    await gone(dialog.anyway);
    await says(dialog.failure, words.week.fullForAdmin);
    await page.keyboard.press('Backspace');
    await holds(dialog.note, `walk-${TAG}`);
    await press(page, dialog.submit);
    await shown(dialog.anyway);
  });

  check(169, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    await press(page, week.book.force);
    await gone(week.book.dialog);
    const block = week.group(sunday, '09:00');
    await saysInOneLine(block, `${nine} ${words.week.people(4)} · ${G}`);
    expect(await doubleBorder(block)).toBe(true);
    await becomes(() => week.appointment(sunday, '09:00').count(), 1);
    await says(week.tab(sunday, '09:00').places, words.week.full);
  });

  const four = (): string[] => ['Alice Liddell', named.p, named.q, named.r];

  check(170, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    await press(page, week.group(sunday, '09:00'));
    await shown(week.grouped.dialog);
    await says(week.grouped.what, `${words.week.people(4)} · ${G}`);
    await saysLike(week.grouped.when, new RegExp(`${words.dates.weekdayName(7).slice(0, 3)}.*${nine}`));
    await becomes(async () => (await week.grouped.names.allInnerTexts()).sort(), four());
    await becomes(() => week.grouped.times.allInnerTexts(), [nine, nine, nine, nine]);
  });

  check(171, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    const seen: string[] = [];
    for (let row = 0; row < 4; row += 1) {
      if (row > 0) await press(page, week.group(sunday, '09:00'));
      await shown(week.grouped.dialog);
      const name = await week.grouped.names.nth(row).innerText();
      await press(page, week.grouped.rows.nth(row));
      // The list closes and the appointment's detail opens, with that User.
      await gone(week.grouped.dialog);
      await shown(detail.dialog);
      await says(detail.who, name);
      seen.push(name);
      await press(page, detail.close);
      await gone(detail.dialog);
    }
    expect(seen.sort()).toEqual(four());
  });

  check(172, async () => {
    const week = weekScreen(admin.page);
    // The seed's appointments of `alice` in this week: the Studio hour under each is a tab "Full".
    const monday = week.tabsOf(DATES.nextMonday);
    await becomes(async () => (await monday.count()) >= 1, true);
    const others = (await week.fullTabs.count()) - 1;
    expect(others).toBeGreaterThanOrEqual(3);
    for (const places of await week.tabPlaces.allInnerTexts()) expect(places).toBe(words.week.full);
    await monday.first().click();
    await shown(week.book.dialog);
    await week.book.close.click();
    await gone(week.book.dialog);
  });

  check(173, async () => {
    const week = weekScreen(alice.page);
    await readAgain(alice);
    await becomes(() => week.slot(sunday, '09:00').count(), 0);
    await becomes(() => week.appointment(sunday, '09:00').count(), 1);
    await says(week.appointment(sunday, '09:00').who, words.appointment.you);
  });

  check(174, async () => {
    const week = weekScreen(admin.page);
    const { book: dialog } = week;
    await week.slot(sunday, '10:00').click();
    await shown(dialog.dialog);
    await dialog.forUser.selectOption({ label: 'Alice Liddell' });
    await dialog.start.selectOption('09');
    await dialog.startMinute.selectOption('30');
    await dialog.end.selectOption('10');
    await becomes(dialog.times, ['09:30', '10:30']);
    await dialog.submit.click();
    await says(dialog.failure, words.week.busyFor('Alice Liddell', `${nine} · ${G}`));
    await gone(dialog.anyway);
    await shown(dialog.dialog);
    await dialog.close.click();
    await gone(dialog.dialog);
  });

  check(175, async () => {
    const week = weekScreen(alice.page);
    const detail = detailDialog(alice.page);
    await book(alice, sunday, '10:00', `walk-${TAG} two`);
    await week.appointment(sunday, '09:00').click();
    await shown(detail.dialog);
    await detail.change.click();
    await shown(week.moving.banner);
    // Her other appointment's time is not offered to her; the hour after it is.
    await shown(week.slot(sunday, '11:00'));
    await becomes(() => week.slot(sunday, '10:00').count(), 0);
    await week.moving.keep.click();
    await gone(week.moving.banner);
  });

  check(176, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    await readAgain(admin);
    // The block of four and the tabs can be pressed: each is whole inside the page and in use.
    const block = week.group(sunday, '09:00');
    for (const thing of [block, ...(await week.tabs.all())]) {
      await usable(thing);
      // At a phone's width the days scroll sideways in their box: the thing is brought in.
      await thing.scrollIntoViewIfNeeded();
      expect(await withinWidth(thing)).toBe(true);
      expect(await covered(thing)).toBe(false);
    }
    await block.click();
    await shown(week.grouped.dialog);
    for (const row of await week.grouped.rows.all()) {
      await usable(row);
      expect(await withinWidth(row)).toBe(true);
    }
    await week.grouped.close.click();
    await gone(week.grouped.dialog);
    expect(await pageScrollsSideways(page)).toBe(false);
  });

  // The browser's own line for each answer 409: the slot that was full for the third window,
  // the two tries over the capacity, and the person who has an appointment at that time.
  const refused = [{ line: /status of 409/, times: 4 }];

  check(177, async () => {
    const lines = windows()
      .flatMap((window) => window.errors)
      .filter((line) => !/script-src|Content Security Policy|unsafe-eval/.test(line));
    expect(lines.filter((line) => !/status of 409/.test(line))).toEqual([]);
    expect(lines.length).toBe(4);
    expect(r.errors.filter((line) => /status of 409/.test(line)).length).toBe(1);
  });

  check(178, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    const users = usersScreen(page);
    await frame(page).link(words.frame.nav.users).click();
    for (const letter of ['p', 'q', 'r']) {
      const row = users.row(personOfTheRun(letter).email);
      await row.remove.click();
      await shown(users.removing.dialog);
      await users.removing.remove.click();
      await gone(users.removing.dialog);
      await becomes(() => row.count(), 0);
    }
    await cancelAt(alice, sunday, '09:00');
    await cancelAt(alice, sunday, '10:00');
    await frame(page).link(words.frame.nav.availability).click();
    for (const thing of [availability.patterns.row(SUNDAY, '09:00 – 12:00'), theType()]) {
      await thing.delete.click();
      await shown(availability.confirming.dialog);
      await availability.confirming.confirm.click();
      await gone(availability.confirming.dialog);
      await becomes(() => thing.count(), 0);
    }
    await becomes(() => availability.types.names.allInnerTexts(), ['Piscina', 'Studio']);
    // Next week's Sunday is empty again.
    await showWeekOf(admin, sunday);
    await becomes(() => weekScreen(page).blocksOf(sunday).count(), 0);
  });

  consoleIsClean(windows, refused);
});
