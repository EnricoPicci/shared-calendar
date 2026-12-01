import { detailDialog } from './page/detail';
import { weekScreen } from './page/week';
import { apiAs, makePerson, removePerson, writeEndedAppointment } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, TODAY, addDays, useOneDay } from './support/days';
import { mondayOf, showWeekOf } from './support/flows';
import { choose, press, typeIn } from './support/keyboard';
import { becomes, gone, says, shown } from './support/see';
import { windowOf } from './support/session';
import { useReset } from './support/stack';
import { useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The week" of an Administrator, docs/FRONTEND_WALK.md section 4.2, checks 93 to 98a: `admin`
// in next week of "Studio Ada". Before them an appointment that ended yesterday is written
// straight in the table for a person of the run, who is then removed from the calendar: an
// appointment of a person whose account is gone.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.2 The week', () => {
  useReset();
  useBrowser();
  useOneDay();

  const monday = DATES.nextMonday;
  const tuesday = addDays(monday, 1);
  const yesterday = addDays(TODAY, -1);
  const note = { admin: `walk-${TAG} admin`, custom: `walk-${TAG} custom`, former: `walk-${TAG} former` };

  let admin: Window;
  beforeAll(async () => {
    const person = await makePerson('f', ADA);
    await writeEndedAppointment(ADA, person.id, { date: yesterday, time: '09:00', typeName: 'Studio', note: note.former });
    await removePerson(await apiAs('admin'), ADA, person.id);
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
    await showWeekOf(admin, monday);
  }, 120_000);

  check(93, async () => {
    const week = weekScreen(admin.page);
    // Every appointment carries its User's name, and none says "You".
    const whose = await week.owners.allInnerTexts();
    expect(whose.length).toBeGreaterThan(0);
    expect(new Set(whose)).toEqual(new Set(['Alice Liddell']));
    // Beside each, a narrow tab "Full": the slot its appointment fills.
    await becomes(() => week.tabs.count(), whose.length);
    expect(new Set(await week.tabPlaces.allInnerTexts())).toEqual(new Set([words.week.full]));
  });

  check(94, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const { book } = week;
    await press(page, week.slot(monday, '09:00'));
    await shown(book.dialog);
    // "For" holds the people who accepted, by name.
    await becomes(async () => (await book.people.allInnerTexts()).filter((name) => name !== '').sort(), ['Alice Liddell', 'Carla Fracci']);
    await becomes(book.times, ['09:00', '10:00']);
    // The minutes are 5 apart: twelve to the hour.
    await becomes(() => book.minutes.allInnerTexts(), Array.from({ length: 12 }, (_, step) => String(step * 5).padStart(2, '0')));
    await choose(page, book.forUser, 'Alice Liddell');
    await typeIn(page, book.note, note.admin);
    await press(page, book.submit);
    await gone(book.dialog);
    const made = week.appointment(monday, '09:00');
    await says(made.who, 'Alice Liddell');
    await says(made.note, note.admin);
  });

  check(95, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const { book } = week;
    await press(page, week.slot(monday, '10:00'));
    await shown(book.dialog);
    await choose(page, book.startMinute, '10');
    // The end follows the start, an hour later.
    await becomes(book.times, ['10:10', '11:10']);
    await choose(page, book.end, '10');
    await choose(page, book.endMinute, '40');
    await becomes(book.times, ['10:10', '10:40']);
    await choose(page, book.forUser, 'Alice Liddell');
    await typeIn(page, book.note, note.custom);
    await press(page, book.submit);
    await gone(book.dialog);
    const made = week.appointment(monday, '10:10');
    await says(made.time, '10:10–10:40');
    await says(made.who, 'Alice Liddell');
  });

  check(96, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    await press(page, week.appointment(monday, '09:00'));
    await shown(detail.dialog);
    // No sentence about until when: an Administrator has no notice to keep.
    await says(detail.hint, '');
    await says(detail.change, words.html.common.change);
    await says(detail.cancel, words.html.detail.cancelAppointment);
    await press(page, detail.cancel);
    await gone(detail.dialog);
    await becomes(() => week.appointment(monday, '09:00').count(), 0);
    await shown(week.slot(monday, '09:00'));
  });

  check(97, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const { book } = week;
    const detail = detailDialog(page);
    await press(page, week.appointment(monday, '10:10'));
    await shown(detail.dialog);
    await press(page, detail.change);
    await shown(week.moving.banner);
    await press(page, week.slot(monday, '12:00'));
    await shown(book.dialog);
    // The confirmation has the times, and no "For": the appointment stays its person's.
    await gone(book.forUser);
    await becomes(book.times, ['12:00', '13:00']);
    await choose(page, book.startMinute, '05');
    await choose(page, book.end, '12');
    await choose(page, book.endMinute, '50');
    await becomes(book.times, ['12:05', '12:50']);
    await press(page, book.submit);
    await gone(book.dialog);
    await gone(week.moving.banner);
    const moved = week.appointment(monday, '12:05');
    await says(moved.time, '12:05–12:50');
    await says(moved.who, 'Alice Liddell');
    await says(moved.note, note.custom);
    await press(page, moved);
    await shown(detail.dialog);
    await press(page, detail.cancel);
    await gone(detail.dialog);
    await becomes(() => week.appointment(monday, '12:05').count(), 0);
  });

  check(98, async () => {
    const week = weekScreen(admin.page);
    // Where `alice` is busy in "Studio Bruno" an Administrator sees a free slot and no stripes.
    await shown(week.slot(tuesday, '09:00'));
    await becomes(() => week.stripes.count(), 0);
  });

  check('98a', async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    await press(page, week.today);
    await week.shows(DATES.monday);
    if (mondayOf(yesterday) !== DATES.monday) {
      await press(page, week.previous);
      await week.shows(mondayOf(yesterday));
    }
    const ended = week.appointment(yesterday, '09:00');
    await says(ended.who, words.appointment.formerUser);
    await says(ended.note, note.former);
    await press(page, ended);
    await shown(detail.dialog);
    await says(detail.who, words.appointment.formerUser);
    await says(detail.hint, words.appointment.ended);
    await gone(detail.change);
    await gone(detail.cancel);
    await press(page, detail.close);
    await gone(detail.dialog);
  });

  consoleIsClean(() => [admin]);
});
