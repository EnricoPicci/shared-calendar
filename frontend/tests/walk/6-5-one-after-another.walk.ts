import { availabilityScreen } from './page/availability';
import { calendarsScreen } from './page/calendars';
import { detailDialog } from './page/detail';
import { addressOf, endSession, frame, typeAddress } from './page/frame';
import { loginScreen } from './page/login';
import { meScreen } from './page/me';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { makePerson, type Person } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, DATES, TAG, addDays, useOneDay } from './support/days';
import { book, bookFor, cancelAt, showDate, showWeekOf } from './support/flows';
import { press } from './support/keyboard';
import { becomes, gone, holds, says, saysInOneLine, shown } from './support/see';
import { signIn, signOut, windowOf } from './support/session';
import { useReset } from './support/stack';
import { backToTheTab, mark, offline, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "One person after another, another tab, a reload" of docs/FRONTEND_WALK.md section 6.5,
// checks 249 to 256: `admin` and then `alice` in one window, with a second window of `admin`,
// and a person of the run, "Walk <tag>", who holds an appointment of next week's Wednesday.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.5 One person after another, another tab, a reload', () => {
  useReset();
  useBrowser();
  useOneDay();

  const wednesday = addDays(DATES.nextMonday, 2);
  const thursday = addDays(DATES.nextMonday, 3);
  const friday = addDays(DATES.nextMonday, 4);

  // The window where one person follows another, and the second window, the Administrator's.
  let shared: Window;
  let admin: Window;
  let walker: Person;
  beforeAll(async () => {
    walker = await makePerson('', ADA);
    admin = await windowOf('admin');
    await bookFor(admin, wednesday, '12:00', walker.shownAs, `walk-${TAG} wednesday`);
    shared = await openWindow();
  });

  check(249, async () => {
    const { page } = shared;
    const app = frame(page);
    const availability = availabilityScreen(page);
    const { date, confirming } = availability;
    await signIn(shared, 'admin');
    await app.link(words.frame.nav.availability).click();
    await showDate(shared, DATES.walkDate);
    // The box of "this day only" open, and over it the dialog that confirms, asked for by the
    // "Delete" of a type, which is never confirmed.
    await date.now.edit.click();
    await shown(date.draft.box);
    await availability.types.row('Studio').delete.click();
    await shown(confirming.dialog);
    await endSession(page);
    await shown(loginScreen(page).form);
    const from = mark(shared);
    await signIn(shared, 'alice');
    await weekScreen(page).loaded();
    // The address kept names her calendar, and "Availability" is not hers: the week.
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    const nav = words.frame.nav;
    await becomes(() => app.links.allInnerTexts(), [nav.week, nav.appointments, nav.me, nav.password]);
    await becomes(() => app.screensShown.count(), 1);
    await becomes(() => app.openDialogs.count(), 0);
    await gone(date.part);
    await gone(confirming.dialog);
    // Her page asks for none of the Administrator's routes.
    const asked = since(shared, from).map((request) => request.path).filter((path) => /\/(users|patterns|overrides|mail\/settings)/.test(path));
    expect(asked).toEqual([]);
  });

  check(250, async () => {
    const week = weekScreen(shared.page);
    await showWeekOf(shared, wednesday);
    const busy = week.busy(wednesday, '12:00');
    await saysInOneLine(busy, `12:00–13:00 ${words.html.week.busy}`);
    // A block, not a button: it cannot be pressed.
    expect(await busy.evaluate((block) => block.tagName)).toBe('DIV');
    await becomes(() => week.appointment(wednesday, '12:00').count(), 0);
  });

  check(251, async () => {
    const { page } = shared;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    await book(shared, thursday, '11:00', `walk-${TAG} last`);
    await week.appointment(thursday, '11:00').first().click();
    await detail.change.click();
    await shown(week.moving.banner);
    await frame(page).signOut.click();
    await shown(loginScreen(page).form);
    await signIn(shared, 'alice');
    await week.loaded();
    await week.shows(DATES.monday);
    await gone(week.moving.banner);
  });

  check(252, async () => {
    const week = weekScreen(shared.page);
    await showWeekOf(shared, friday);
    await bookFor(admin, friday, '10:00', 'Alice Liddell', `walk-${TAG} elsewhere`);
    await becomes(() => week.appointment(friday, '10:00').count(), 0);
    await backToTheTab(shared);
    await shown(week.appointment(friday, '10:00').first());
    // With a dialog open, the same: the dialog stays as it is.
    await week.slot(friday, '11:00').click();
    await shown(week.book.dialog);
    await week.book.note.fill('kept');
    await backToTheTab(shared);
    await week.loaded();
    await shown(week.book.dialog);
    await holds(week.book.note, 'kept');
    await week.book.close.click();
    await gone(week.book.dialog);
    await cancelAt(shared, thursday, '11:00');
    await cancelAt(shared, friday, '10:00');
  });

  check(253, async () => {
    const week = weekScreen(shared.page);
    await week.shows(DATES.nextMonday);
    await offline(shared, true);
    await week.next.click();
    await says(week.failure, words.failures.reasons.network);
    // The days that were on screen are still there, under a label that names the week asked for.
    await shown(week.day(wednesday));
    await shown(week.busy(wednesday, '12:00'));
    await becomes(() => week.days.count(), 7);
    await offline(shared, false);
    await week.today.click();
    await week.shows(DATES.monday);
    await says(week.failure, '');
  });

  check(254, async () => {
    const { page } = shared;
    const calendars = calendarsScreen(page);
    await typeAddress(page, `#/calendars/${ADA}/nonsense`);
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await shown(weekScreen(page).root);
    await page.goBack();
    await shown(frame(page).root);
    expect(await addressOf(page)).not.toContain('nonsense');
    // With two calendars, an address that names nothing is the landing.
    await typeAddress(page, '#/nonsense');
    await becomes(() => addressOf(page), '#/calendars');
    await shown(calendars.root);
    await becomes(() => calendars.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
    // A calendar that is not hers: 26 other characters in the identifier's place.
    const NOT_HERS = 'Z'.repeat(26);
    const from = mark(shared);
    await typeAddress(page, `#/calendars/${NOT_HERS}/week`);
    await becomes(() => addressOf(page), '#/calendars');
    await shown(calendars.root);
    expect(since(shared, from).filter((request) => request.path.includes(NOT_HERS))).toEqual([]);
  });

  check(255, async () => {
    const { page } = shared;
    const me = meScreen(page);
    await typeAddress(page, `#/calendars/${BRUNO}/me`);
    await shown(me.root);
    await page.reload();
    await shown(loginScreen(page).form);
    // The address is kept: after the sign-in the same calendar and screen are on show.
    await signIn(shared, 'alice');
    await shown(me.root);
    await becomes(() => addressOf(page), `#/calendars/${BRUNO}/me`);
    await says(frame(page).calendarName, 'Studio Bruno');
  });

  check(256, async () => {
    const { page } = admin;
    const users = usersScreen(page);
    const week = weekScreen(page);
    const app = frame(page);
    await press(page, app.link(words.frame.nav.users));
    await press(page, users.row(walker.shownAs).remove);
    await press(page, users.removing.remove);
    await gone(users.removing.dialog);
    await becomes(() => users.names.allInnerTexts(), ['Alice Liddell', 'Carla Fracci']);
    // Its appointment of Wednesday went with it.
    await showWeekOf(admin, wednesday, 'keyboard');
    await becomes(() => week.appointment(wednesday, '12:00').count(), 0);
    await shown(week.slot(wednesday, '12:00'));
    await signOut(admin);
  });

  // The browser's own line for the week asked with no network.
  consoleIsClean(() => [shared, admin], [{ line: /ERR_INTERNET_DISCONNECTED/, times: 1 }]);
});
