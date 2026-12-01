import { availabilityScreen } from './page/availability';
import { frame } from './page/frame';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, TODAY, addDays, useOneDay } from './support/days';
import { bookFor, cancelAt, mondayOf, showDate, showWeekOf } from './support/flows';
import { choose, press, typeDate, typeIn } from './support/keyboard';
import { becomes, gone, holds, keyboardOn, says, saysInOneLine, shown } from './support/see';
import { signIn, windowOf } from './support/session';
import { useReset } from './support/stack';
import { inWords, mark, offline, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Availability" of docs/FRONTEND_WALK.md section 4.5, checks 127 to 155, as `admin`: the types
// and the weekly patterns, then a single date. It leaves the two lists as the seed made them
// and the walk's date with nothing of its own.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.5 "Availability"', () => {
  useReset();
  useBrowser();
  useOneDay();

  const T = `walk-${TAG}`;
  const T2 = `walk-${TAG} two`;
  const sunday = DATES.nextSunday;
  const SUNDAY = words.dates.weekdayName(7);
  const year = TODAY.slice(0, 4);

  let admin: Window;
  beforeAll(async () => {
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
  });

  // The form of a new pattern filled by keyboard and sent.
  const createPattern = async (pattern: { start: string; end: string; validFrom?: string; validUntil?: string }): Promise<void> => {
    const { page } = admin;
    const { create } = availabilityScreen(page).patterns;
    await choose(page, create.weekday, SUNDAY);
    await choose(page, create.start, pattern.start);
    await choose(page, create.end, pattern.end);
    await choose(page, create.type, T2);
    if (pattern.validFrom) await typeDate(page, create.validFrom, pattern.validFrom);
    if (pattern.validUntil) await typeDate(page, create.validUntil, pattern.validUntil);
    await press(page, create.submit);
  };
  const theSundayPattern = () => availabilityScreen(admin.page).patterns.row(SUNDAY, '05:00 – 07:00');

  check(127, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    const html = words.html.availability;
    const from = mark(admin);
    await press(page, frame(page).link(words.frame.nav.availability));
    await shown(availability.types.row('Studio'));
    await becomes(() => availability.parts.allInnerTexts(), [html.types, html.patterns, html.singleDate]);
    // The seed's two types, each with its two buttons and no places beside the name.
    await becomes(() => availability.types.names.allInnerTexts(), ['Piscina', 'Studio']);
    for (const name of ['Piscina', 'Studio']) {
      const row = availability.types.row(name);
      await says(row.places, '');
      await says(row.edit, words.html.common.edit);
      await says(row.delete, words.html.common.delete);
    }
    const { create } = availability.types;
    await says(create.nameLabel, html.name);
    await says(create.capacityLabel, html.capacity);
    await holds(create.capacity, '1');
    // The seed's eight patterns, under Monday to Saturday, each with its hours, type and validity.
    await becomes(() => availability.patterns.rows.count(), 8);
    await becomes(() => availability.patterns.weekdays.allInnerTexts(), [1, 2, 3, 4, 5, 6].map((weekday) => words.dates.weekdayName(weekday)));
    const monday = availability.patterns.of(words.dates.weekdayName(1)).first();
    await saysInOneLine(monday, `09:00 – 13:00 Studio ${await availability.patterns.row(words.dates.weekdayName(1), '09:00 – 13:00').validity.innerText()} ${words.html.common.change} ${words.html.common.delete}`);
    for (const validity of await availability.patterns.validities.allInnerTexts()) expect(validity).toMatch(/\b20\d\d\b/);
    await becomes(() => since(admin, from).map(inWords).sort(), [`GET /api/calendars/${ADA}/patterns 200`, `GET /api/calendars/${ADA}/settings 200`, `GET /api/calendars/${ADA}/types 200`]);
  });

  check(128, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).types;
    const hint = words.availability.typeNameHint(40);
    await says(create.nameHint, hint);
    const from = mark(admin);
    await typeIn(page, create.name, '');
    await press(page, create.submit);
    await says(create.nameRefusal, hint);
    await typeIn(page, create.name, 'a'.repeat(41));
    await press(page, create.submit);
    await says(create.nameRefusal, hint);
    expect(since(admin, from)).toEqual([]);
  });

  check(129, async () => {
    const { page } = admin;
    const { create } = availabilityScreen(page).types;
    await typeIn(page, create.name, 'studio');
    await press(page, create.submit);
    await says(create.failure, words.failures.reasons.type_name_exists);
  });

  check(130, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    await typeIn(page, availability.types.create.name, T);
    await press(page, availability.types.create.submit);
    await shown(availability.types.row(T));
    await holds(availability.types.create.name, '');
    await says(availability.types.create.failure, '');
  });

  check(131, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    const { editing } = availability;
    await press(page, availability.types.row(T).edit);
    await shown(editing.dialog);
    await says(editing.title, words.html.availability.editType);
    await holds(editing.name, T);
    await holds(editing.capacity, '1');
    await keyboardOn(editing.name);
    await typeIn(page, editing.name, T2);
    await press(page, editing.save);
    await gone(editing.dialog);
    await shown(availability.types.row(T2));
    await becomes(() => availability.types.row(T).count(), 0);
  });

  check(132, async () => {
    await createPattern({ start: '05', end: '07', validUntil: sunday });
    const row = theSundayPattern();
    await says(row.type, T2);
    await says(row.validity, words.availability.validFromTo(words.dates.longDate(TODAY), words.dates.longDate(sunday)));
    await becomes(() => availabilityScreen(admin.page).patterns.of(SUNDAY).count(), 1);
  });

  check(133, async () => {
    const week = weekScreen(admin.page);
    const from = mark(admin);
    await frame(admin.page).link(words.frame.nav.week).click();
    await week.loaded();
    await week.next.click();
    await week.shows(DATES.nextMonday);
    // Sunday has the new type's window, two free slots, and the legend names the type.
    await becomes(() => week.windows(sunday).allInnerTexts(), [T2]);
    await becomes(() => week.slotTimesOf(sunday).allInnerTexts(), ['05:00–06:00', '06:00–07:00']);
    expect(await week.legend.allInnerTexts()).toContain(T2);
    // The hours of the week start at 05:00: its first hour is the window's.
    await becomes(() => week.firstHour(), '05:00');
    // No reload: the person was not read again.
    expect(since(admin, from).filter((request) => request.path === '/api/me')).toEqual([]);
  });

  check(134, async () => {
    const { create } = availabilityScreen(admin.page).patterns;
    // The form of a page just loaded has no type chosen: the page is loaded again.
    await admin.page.reload();
    await signIn(admin, 'admin');
    await frame(admin.page).link(words.frame.nav.availability).click();
    await shown(availabilityScreen(admin.page).types.row(T2));
    await holds(create.type, '');
    const from = mark(admin);
    await create.validFrom.fill('');
    await create.submit.click();
    await becomes(() => create.refusals.allInnerTexts(), [words.availability.typeNotChosen, words.availability.validFromNotDate]);
    await becomes(() => create.marked.count(), 2);
    await create.type.selectOption({ label: T2 });
    await create.validFrom.fill(sunday);
    await create.validUntil.fill(TODAY);
    await create.submit.click();
    await becomes(() => create.refusals.allInnerTexts(), [words.availability.validUntilBefore]);
    await becomes(() => create.marked.count(), 1);
    expect(since(admin, from)).toEqual([]);
    await create.validFrom.fill(TODAY);
    await create.validUntil.fill(sunday);
  });

  check(135, async () => {
    const { create } = availabilityScreen(admin.page).patterns;
    await createPattern({ start: '06', end: '08' });
    await says(create.failure, words.failures.reasons.availability_overlap);
    await becomes(() => availabilityScreen(admin.page).patterns.of(SUNDAY).count(), 1);
  });

  check(136, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    const { confirming } = availability;
    await press(page, availability.types.row(T2).delete);
    await shown(confirming.dialog);
    await says(confirming.title, words.html.availability.confirmTitle);
    await says(confirming.question, words.availability.deleteType(T2));
    await press(page, confirming.confirm);
    await says(confirming.failure, words.failures.reasons.type_in_use);
    await press(page, confirming.keep);
    await gone(confirming.dialog);
    await shown(availability.types.row(T2));
  });

  check(137, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    const { changing } = availability;
    await press(page, theSundayPattern().change);
    await shown(changing.dialog);
    await says(changing.title, words.html.availability.changePattern);
    await becomes(changing.times, ['05:00', '07:00']);
    await holds(changing.validFrom, TODAY);
    await holds(changing.validUntil, sunday);
    await choose(page, changing.end, '24');
    // The end of a day has no minutes past it.
    await becomes(() => changing.endMinutes.allInnerTexts(), ['00']);
    await press(page, changing.submit);
    await gone(changing.dialog);
    const whole = availability.patterns.row(SUNDAY, '05:00 – 24:00');
    await shown(whole);
    await press(page, whole.change);
    await shown(changing.dialog);
    await choose(page, changing.end, '07');
    await press(page, changing.submit);
    await gone(changing.dialog);
    await shown(theSundayPattern());
  });

  check(138, async () => {
    const { page } = admin;
    const availability = availabilityScreen(page);
    const { confirming } = availability;
    // A pattern whose validity is over: last January, or the one before in a walk of January.
    const past = TODAY.slice(5, 7) === '01' ? String(Number(year) - 1) : year;
    await createPattern({ start: '01', end: '02', validFrom: `${past}-01-01`, validUntil: `${past}-01-31` });
    const ended = availability.patterns.row(SUNDAY, '01:00 – 02:00');
    await shown(ended.ended);
    await says(ended.ended, words.html.availability.ended);
    // A quieter look than a pattern in force.
    expect(await ended.evaluate((row) => Number(getComputedStyle(row).opacity) < 1 || row.classList.length > 1)).toBe(true);
    await gone(theSundayPattern().ended);
    await press(page, ended.delete);
    await shown(confirming.dialog);
    await press(page, confirming.confirm);
    await gone(confirming.dialog);
    await becomes(() => ended.count(), 0);
  });

  check(139, async () => {
    const availability = availabilityScreen(admin.page);
    const { changing } = availability;
    await bookFor(admin, sunday, '05:00', 'Alice Liddell', `${T} way`);
    await frame(admin.page).link(words.frame.nav.availability).click();
    await theSundayPattern().change.click();
    await shown(changing.dialog);
    await changing.start.selectOption('06');
    await changing.end.selectOption('07');
    await changing.submit.click();
    await says(changing.failure, words.failures.reasons.availability_conflict);
    await says(changing.conflicts.count, words.availability.inTheWay(1));
    // Its date and its time, and nobody's name.
    await becomes(() => changing.conflicts.rows.count(), 1);
    await saysInOneLine(changing.conflicts.rows, `${words.dates.shortDate(sunday)} 05:00–06:00`);
    await changing.close.click();
    await gone(changing.dialog);
    await shown(theSundayPattern());
  });

  check(140, async () => {
    const { page } = admin;
    const { confirming } = availabilityScreen(page);
    await press(page, theSundayPattern().delete);
    await shown(confirming.dialog);
    await press(page, confirming.confirm);
    await says(confirming.failure, words.failures.reasons.availability_conflict);
    await says(confirming.conflicts.count, words.availability.inTheWay(1));
    await saysInOneLine(confirming.conflicts.rows, `${words.dates.shortDate(sunday)} 05:00–06:00`);
    await press(page, confirming.keep);
    await gone(confirming.dialog);
  });

  check(141, async () => {
    const availability = availabilityScreen(admin.page);
    const { confirming } = availability;
    await cancelAt(admin, sunday, '05:00');
    await frame(admin.page).link(words.frame.nav.availability).click();
    await theSundayPattern().delete.click();
    await shown(confirming.dialog);
    await confirming.confirm.click();
    await gone(confirming.dialog);
    await becomes(() => availability.patterns.of(SUNDAY).count(), 0);
    await becomes(() => availability.patterns.rows.count(), 8);
  });

  check(142, async () => {
    const availability = availabilityScreen(admin.page);
    const { create } = availability.types;
    const { confirming } = availability;
    const name = `${T} off`;
    await offline(admin, true);
    await create.name.fill(name);
    await create.submit.click();
    await says(create.failure, words.failures.reasons.network);
    await holds(create.name, name);
    await offline(admin, false);
    await create.submit.click();
    await shown(availability.types.row(name));
    await availability.types.row(name).delete.click();
    await shown(confirming.dialog);
    await confirming.confirm.click();
    await gone(confirming.dialog);
    await becomes(() => availability.types.row(name).count(), 0);
  });

  // A single date: the walk's date, a Wednesday the seed's patterns give Studio 09:00-13:00.
  const walk = DATES.walkDate;
  const theDay = () => availabilityScreen(admin.page).date;
  const showTheDate = (): Promise<void> => showDate(admin, walk);
  const conflictOf = (time: string): string => `${words.dates.shortDate(walk)} ${time}`;

  check(143, async () => {
    const date = theDay();
    await frame(admin.page).link(words.frame.nav.week).click();
    await weekScreen(admin.page).loaded();
    const from = mark(admin);
    await frame(admin.page).link(words.frame.nav.availability).click();
    await shown(availabilityScreen(admin.page).types.row('Studio'));
    await holds(date.field, TODAY);
    await gone(date.shown);
    // The settings, the types and the patterns, and nothing about a date.
    await becomes(() => since(admin, from).length, 3);
    expect(since(admin, from).filter((request) => /overrides|windows|dates/.test(request.path))).toEqual([]);
  });

  check(144, async () => {
    const { page } = admin;
    const date = theDay();
    const html = words.html.availability;
    const from = mark(admin);
    await typeDate(page, date.field, walk);
    await holds(date.field, walk);
    await page.keyboard.press('Enter');
    await shown(date.shown);
    await says(date.inWords, words.dates.fullDate(walk));
    await becomes(() => date.given.inWords(), ['09:00 – 13:00 Studio']);
    await says(date.now.which, words.date.patternsApply);
    await says(date.now.edit, html.editDay);
    await says(date.now.close, html.makeClosed);
    await gone(date.now.back);
    await says(date.extras.none, words.date.noExtras);
    await becomes(() => since(admin, from).length, 1);
    expect(since(admin, from)[0]).toMatchObject({ method: 'GET', status: 200 });
  });

  check(145, async () => {
    const date = theDay();
    const from = mark(admin);
    await date.field.fill('');
    await date.show.click();
    await says(date.refusal, words.date.dateNeeded);
    await date.field.fill(addDays(TODAY, -1));
    await date.show.click();
    await says(date.refusal, words.date.pastDate);
    expect(since(admin, from)).toEqual([]);
    // The day on show stays.
    await says(date.inWords, words.dates.fullDate(walk));
    await showTheDate();
    await says(date.refusal, '');
  });

  check(146, async () => {
    const { page } = admin;
    const date = theDay();
    await press(page, date.now.edit);
    await shown(date.draft.box);
    await says(date.draft.heading, words.html.availability.thisDayOnly);
    await becomes(() => date.draft.rows.inWords(), ['09:00 – 13:00 Studio']);
    await says(date.draft.rows.at('09:00 – 13:00').remove, words.html.availability.remove);
    await gone(date.now.edit);
    await gone(date.now.close);
  });

  check(147, async () => {
    const { page } = admin;
    const { draft } = theDay();
    await holds(draft.type, '');
    await press(page, draft.add);
    await becomes(() => draft.refusals.allInnerTexts(), [words.availability.typeNotChosen]);
    await choose(page, draft.start, '14');
    await becomes(draft.times, ['14:00', '15:00']);
    await choose(page, draft.type, T2);
    await press(page, draft.add);
    // A second row, in the order of the hours; the form is back as it opens.
    await becomes(() => draft.rows.inWords(), ['09:00 – 13:00 Studio', `14:00 – 15:00 ${T2}`]);
    await becomes(draft.times, ['09:00', '10:00']);
    await holds(draft.type, '');
  });

  check(148, async () => {
    const { page } = admin;
    const { draft } = theDay();
    await choose(page, draft.start, '12');
    await choose(page, draft.end, '14');
    await choose(page, draft.type, 'Studio');
    await press(page, draft.add);
    // The sentence stands once, under "Start"; "Start" and "End" are both marked.
    await becomes(() => draft.refusals.allInnerTexts(), [words.date.overlapsDraft]);
    await says(draft.startRefusal, words.date.overlapsDraft);
    await becomes(async () => (await draft.marked.count()) >= 2, true);
    await becomes(() => draft.rows.count(), 2);
    // 13:00 to 14:00 only touches the two others.
    await choose(page, draft.start, '13');
    await choose(page, draft.end, '14');
    await choose(page, draft.type, 'Studio');
    await press(page, draft.add);
    await becomes(() => draft.rows.inWords(), ['09:00 – 13:00 Studio', '13:00 – 14:00 Studio', `14:00 – 15:00 ${T2}`]);
  });

  check(149, async () => {
    const { draft } = theDay();
    await press(admin.page, draft.rows.at('13:00 – 14:00').remove);
    await becomes(() => draft.rows.inWords(), ['09:00 – 13:00 Studio', `14:00 – 15:00 ${T2}`]);
  });

  check(150, async () => {
    const date = theDay();
    const from = mark(admin);
    await date.show.click();
    await says(date.refusal, words.date.draftOpen);
    expect(since(admin, from)).toEqual([]);
    await shown(date.draft.box);
  });

  check(151, async () => {
    const { page } = admin;
    const date = theDay();
    const week = weekScreen(page);
    const from = mark(admin);
    await press(page, date.draft.save);
    await gone(date.draft.box);
    await says(date.now.which, words.date.ownWindows);
    await becomes(() => date.now.rows.inWords(), ['09:00 – 13:00 Studio', `14:00 – 15:00 ${T2}`]);
    await says(date.now.back, words.html.availability.backToPatterns);
    // One write, then the date is read again.
    await becomes(() => since(admin, from).map(inWords)[0], `PUT /api/calendars/${ADA}/overrides/${walk} 200`);
    await becomes(() => since(admin, from).map((request) => request.method), ['PUT', 'GET']);
    // In the week that day has the two windows; the same weekday a week later is as before.
    await showWeekOf(admin, walk, 'keyboard');
    await becomes(() => week.windows(walk).allInnerTexts(), ['Studio', T2]);
    await press(page, week.next);
    await week.shows(addDays(mondayOf(walk), 7));
    await becomes(() => week.windows(addDays(walk, 7)).allInnerTexts(), ['Studio']);
  });

  check(152, async () => {
    const { page } = admin;
    const date = theDay();
    const { draft, extras } = date;
    await press(page, frame(page).link(words.frame.nav.availability));
    await showDate(admin, walk, 'keyboard');
    await says(date.now.which, words.date.ownWindows);
    await press(page, date.now.edit);
    await shown(draft.box);
    await press(page, draft.rows.at('09:00 – 13:00').remove);
    await becomes(() => draft.rows.count(), 1);
    await press(page, draft.discard);
    await gone(draft.box);
    // The day is as it was saved.
    await becomes(() => date.now.rows.inWords(), ['09:00 – 13:00 Studio', `14:00 – 15:00 ${T2}`]);
    await choose(page, extras.start, '16');
    await choose(page, extras.end, '17');
    await choose(page, extras.type, 'Studio');
    await says(extras.add, words.html.availability.addWindow);
    await press(page, extras.add);
    await becomes(() => extras.rows.inWords(), ['16:00 – 17:00 Studio']);
    await says(extras.rows.at('16:00 – 17:00').delete, words.html.common.delete);
    // 14:30 to 15:30 covers part of the day's own 14:00 to 15:00: the server refuses.
    await choose(page, extras.start, '14');
    await choose(page, extras.startMinute, '30');
    await choose(page, extras.end, '15');
    await choose(page, extras.endMinute, '30');
    await choose(page, extras.type, 'Studio');
    await press(page, extras.add);
    await says(extras.failure, words.failures.reasons.availability_overlap);
    await becomes(() => extras.rows.count(), 1);
    await showWeekOf(admin, walk, 'keyboard');
    await becomes(() => weekScreen(page).windows(walk).allInnerTexts(), ['Studio', T2, 'Studio']);
  });

  check(153, async () => {
    const { page } = admin;
    const date = theDay();
    const { draft } = date;
    const { confirming } = availabilityScreen(page);
    const way = [conflictOf('14:00–15:00')];
    await bookFor(admin, walk, '14:00', 'Alice Liddell', `${T} own`);
    await bookFor(admin, walk, '16:00', 'Alice Liddell', `${T} extra`);
    await frame(page).link(words.frame.nav.availability).click();
    await showTheDate();
    // The day's own window removed: refused under the rows.
    await press(page, date.now.edit);
    await press(page, draft.rows.at('14:00 – 15:00').remove);
    await press(page, draft.save);
    await says(draft.failure, words.failures.reasons.availability_conflict);
    await says(draft.conflicts.count, words.availability.inTheWay(1));
    await becomes(async () => (await draft.conflicts.rows.allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim()), way);
    await press(page, draft.discard);
    await gone(draft.box);
    // Each of the three other ways to take the hours away is refused in the dialog, with the list.
    const refusedInTheDialog = async (question: string, conflicts: string[]): Promise<void> => {
      await shown(confirming.dialog);
      await says(confirming.question, question);
      await press(page, confirming.confirm);
      await says(confirming.failure, words.failures.reasons.availability_conflict);
      await says(confirming.conflicts.count, words.availability.inTheWay(conflicts.length));
      await becomes(async () => (await confirming.conflicts.rows.allInnerTexts()).map((row) => row.replace(/\s+/g, ' ').trim()), conflicts);
      await press(page, confirming.keep);
      await gone(confirming.dialog);
    };
    const inWords = words.dates.fullDate(walk);
    await press(page, date.now.close);
    // The question says that the extra windows stay.
    await refusedInTheDialog(words.date.closeQuestion(inWords), way);
    await date.now.back.click();
    await refusedInTheDialog(words.date.reopenQuestion(inWords), way);
    await date.extras.rows.at('16:00 – 17:00').delete.click();
    await refusedInTheDialog(words.date.deleteExtraQuestion('16:00 – 17:00', 'Studio', inWords), [conflictOf('16:00–17:00')]);
  });

  check(154, async () => {
    const { page } = admin;
    const date = theDay();
    const week = weekScreen(page);
    const { confirming } = availabilityScreen(page);
    await cancelAt(admin, walk, '14:00');
    await cancelAt(admin, walk, '16:00');
    await press(page, frame(page).link(words.frame.nav.availability));
    await showDate(admin, walk, 'keyboard');
    await says(date.inWords, words.dates.fullDate(walk));
    await press(page, date.now.close);
    await press(page, confirming.confirm);
    await gone(confirming.dialog);
    await says(date.now.which, words.date.notAvailable);
    // The week shows only the extra window that day.
    await showWeekOf(admin, walk, 'keyboard');
    await becomes(() => week.windows(walk).allInnerTexts(), ['Studio']);
    await becomes(() => week.slotTimesOf(walk).allInnerTexts(), ['16:00–17:00']);
    await press(page, frame(page).link(words.frame.nav.availability));
    await showDate(admin, walk, 'keyboard');
    await says(date.now.which, words.date.notAvailable);
    await press(page, date.now.back);
    await press(page, confirming.confirm);
    await gone(confirming.dialog);
    await says(date.now.which, words.date.patternsApply);
    // With no network the failure is said in the dialog, which stays.
    await offline(admin, true);
    await press(page, date.extras.rows.at('16:00 – 17:00').delete);
    await press(page, confirming.confirm);
    await says(confirming.failure, words.failures.reasons.network);
    await shown(confirming.dialog);
    await offline(admin, false);
    await press(page, confirming.confirm);
    await gone(confirming.dialog);
    await says(date.extras.none, words.date.noExtras);
  });

  check(155, async () => {
    const availability = availabilityScreen(admin.page);
    const date = theDay();
    const { create } = availability.patterns;
    const { confirming } = availability;
    const weekday = words.dates.weekdayName(3);
    await create.weekday.selectOption({ label: weekday });
    await create.start.selectOption('19');
    await create.end.selectOption('20');
    await create.type.selectOption({ label: T2 });
    await create.validFrom.fill(TODAY);
    await create.validUntil.fill('');
    await create.submit.click();
    // The date on show gains the hours with no "Show" pressed.
    await becomes(() => date.given.inWords(), ['09:00 – 13:00 Studio', `19:00 – 20:00 ${T2}`]);
    await availability.patterns.row(weekday, '19:00 – 20:00').delete.click();
    await confirming.confirm.click();
    await gone(confirming.dialog);
    await becomes(() => date.given.inWords(), ['09:00 – 13:00 Studio']);
    await availability.types.row(T2).delete.click();
    await confirming.confirm.click();
    await gone(confirming.dialog);
    // The two lists are the seed's again.
    await becomes(() => availability.types.names.allInnerTexts(), ['Piscina', 'Studio']);
    await becomes(() => availability.patterns.rows.count(), 8);
  });

  // The browser's own lines. The ten refusals of the server: a name that exists, hours that
  // overlap (a pattern's, an extra window's), a type in use, and an appointment in the way six
  // times. And the two writes with no network, each with the reading the page tries after it.
  consoleIsClean(() => [admin], [{ line: /status of 409/, times: 10 }, { line: /ERR_INTERNET_DISCONNECTED/, times: 4 }]);
});
