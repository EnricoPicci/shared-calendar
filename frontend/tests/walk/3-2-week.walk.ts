import { detailDialog } from './page/detail';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, TODAY, addDays, useOneDay } from './support/days';
import { bookFor, cancelAt, readSettings, saveSettings, showWeekOf, type Settings } from './support/flows';
import { press, typeIn } from './support/keyboard';
import { frame } from './page/frame';
import { PHONE, aboveWindow, atWindowTop, daysAreLaidOut, fullWindow, insideWindow, scrollToEnd, scrollToTop, scrolledDown, shortWindow } from './support/layout';
import { becomes, gone, holds, keyboardOn, says, saysInOneLine, saysLike, shaped, shown } from './support/see';
import { windowOf } from './support/session';
import { useReset } from './support/stack';
import { hold, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The week" of docs/FRONTEND_WALK.md section 3.2, checks 9 to 31: `alice` in "Studio Ada", with
// `admin` in the second window for the checks marked [2].
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('3.2 The week', () => {
  useReset();
  useBrowser();
  useOneDay();

  let alice: Window;
  let admin: Window;
  // The four settings as the second window finds them, put back after each check that changes one.
  let found: Settings;
  beforeAll(async () => {
    alice = await windowOf('alice');
    await alice.page.goto(`${alice.page.url().split('#')[0]}#/calendars/${ADA}/week`);
    await weekScreen(alice.page).loaded();
    admin = await windowOf('admin');
    found = await readSettings(admin);
  });

  // Next week, where the seed leaves free slots on every weekday, and the week after it.
  const next = DATES.nextMonday;
  const later = addDays(next, 7);
  const tuesday = addDays(next, 1);
  const laterThursday = addDays(later, 3);
  const laterFriday = addDays(later, 4);
  const note = { one: `<b>walk-${TAG}</b> one`, two: `walk-${TAG} two`, three: `walk-${TAG} three`, elsewhere: `walk-${TAG} elsewhere` };
  // "Tue 8 Dec, 10:00–11:00 · Studio": a time as the booking's dialog and the banner name it.
  const named = (date: string, time: string): string => `${words.dates.shortDate(date)}, ${time} · Studio`;

  check(9, async () => {
    const week = weekScreen(alice.page);
    await week.shows(DATES.monday);
    await saysInOneLine(week.zone, `${words.html.week.zoneBefore} Europe/Rome${words.html.week.zoneAfter}`);
    // The seed's patterns start today, so the legend has the types whose days are still to come
    // in the week of today: Studio, Monday to Friday, until Friday; Piscina, up to Saturday, until
    // Saturday. On a Sunday it is empty.
    const legendOfToday = [...(DATES.todayIndex <= 5 ? ['Piscina'] : []), ...(DATES.todayIndex <= 4 ? ['Studio'] : [])];
    await becomes(() => week.legend.allInnerTexts(), legendOfToday);
    await becomes(() => week.days.count(), 7);
    await becomes(() => week.todayColumns.count(), 1);
    await becomes(() => week.todayColumn(TODAY).count(), 1);
    // At a phone's width, one day at a time: the week opens on today.
    if (PHONE) await becomes(week.dayOnShow, words.dates.shortDate(TODAY));
  });

  check(10, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    // The week's answer is held, so that the page is looked at while it loads.
    const release = await hold(alice, '**/api/calendars/*/view*');
    await press(page, week.next);
    await says(week.loading, words.html.common.loading);
    await becomes(week.stale, true);
    await release();
    await week.shows(next);
    await becomes(() => week.legend.allInnerTexts(), ['Piscina', 'Studio']);
    for (let weekday = 0; weekday < 5; weekday += 1) {
      await becomes(async () => (await week.windows(addDays(next, weekday)).allInnerTexts()).includes('Studio'), true);
    }
    await saysInOneLine(week.slot(tuesday, '10:00'), `10:00–11:00 ${words.week.free}`);
    const whose = await week.owners.allInnerTexts();
    expect(whose.length).toBeGreaterThan(0);
    expect(new Set(whose)).toEqual(new Set([words.appointment.you]));
  });

  check(11, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await press(page, week.previous);
    await week.shows(DATES.monday);
    // At a phone's width a week reached by "‹" or "›" opens on Monday, also the week of today.
    if (PHONE) await becomes(week.dayOnShow, words.dates.shortDate(DATES.monday));
    await press(page, week.previous);
    await week.shows(addDays(DATES.monday, -7));
    if (PHONE) await becomes(week.dayOnShow, words.dates.shortDate(addDays(DATES.monday, -7)));
    await press(page, week.today);
    await week.shows(DATES.monday);
    // "Today" opens it on today.
    if (PHONE) await becomes(week.dayOnShow, words.dates.shortDate(TODAY));
  });

  check(12, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await daysAreLaidOut(page, week.daysBox);
    // The hours scrolled, in a window shorter than the week: the top of the week stays at the
    // window's top, with today's name in it; the header and the time zone are gone.
    await shortWindow(page);
    await scrollToEnd(page);
    await becomes(() => scrolledDown(page), true);
    await becomes(() => atWindowTop(week.head), true);
    expect(await insideWindow(week.today)).toBe(true);
    expect(await insideWindow(week.nameOf(TODAY))).toBe(true);
    expect(await aboveWindow(frame(page).signOut)).toBe(true);
    expect(await aboveWindow(week.zone)).toBe(true);
    await scrollToTop(page);
    await fullWindow(page);
  });

  check(13, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await press(page, week.next);
    await week.shows(next);
    await press(page, week.slot(tuesday, '10:00'));
    await shown(week.book.dialog);
    await says(week.book.title, words.html.book.titleBooking);
    await says(week.book.what, named(tuesday, '10:00–11:00'));
    await shown(week.book.note);
    await gone(week.book.forUser);
    await gone(week.book.start);
    await gone(week.book.end);
  });

  check(14, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await typeIn(page, week.book.note, note.one);
    await press(page, week.book.submit);
    await gone(week.book.dialog);
    const booked = week.appointment(tuesday, '10:00');
    await says(booked.time, '10:00–11:00');
    await says(booked.who, words.appointment.you);
    // The note is shown as text: the letters of `<b>` are there to read.
    await says(booked.note, note.one);
  });

  check(15, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await press(page, week.slot(tuesday, '11:00'));
    await shown(week.book.dialog);
    await holds(week.book.note, '');
    await says(week.book.failure, '');
    await page.keyboard.press('Escape');
    await gone(week.book.dialog);
    await shown(week.slot(tuesday, '11:00'));
    await becomes(() => week.appointment(tuesday, '11:00').count(), 0);
  });

  check(16, async () => {
    const week = weekScreen(alice.page);
    await bookFor(admin, tuesday, '11:00', 'Alice Liddell', note.elsewhere);
    // The first window has not read the week again: the slot is still shown as free.
    await week.slot(tuesday, '11:00').click();
    await shown(week.book.dialog);
    await week.book.submit.click();
    await says(week.book.failure, words.failures.reasons.user_busy);
    await gone(week.book.anyway);
    await shown(week.book.dialog);
    // Behind the dialog the week is read again.
    await becomes(() => week.slot(tuesday, '11:00').count(), 0);
    await says(week.appointment(tuesday, '11:00').note, note.elsewhere);
    await week.book.close.click();
    await gone(week.book.dialog);
    await cancelAt(admin, tuesday, '11:00');
  });

  check(17, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    await press(page, week.appointment(tuesday, '10:00'));
    await shown(detail.dialog);
    await says(detail.title, words.html.detail.title);
    await says(detail.when, `${words.dates.shortDate(tuesday)}, 10:00–11:00`);
    await says(detail.type, 'Studio');
    await says(detail.who, words.appointment.you);
    await holds(detail.note, note.one);
    await saysLike(detail.booked, shaped((when) => words.appointment.bookedBy(words.appointment.byYou, when)));
    await saysLike(detail.hint, shaped((when) => words.appointment.until(when)));
    await says(detail.close, words.html.common.close);
    await says(detail.change, words.html.common.change);
    await says(detail.cancel, words.html.detail.cancelAppointment);
  });

  check(18, async () => {
    const { page } = alice;
    const detail = detailDialog(page);
    await typeIn(page, detail.note, note.two);
    await press(page, detail.saveNote);
    await gone(detail.dialog);
    await says(weekScreen(page).appointment(tuesday, '10:00').note, note.two);
  });

  check(19, async () => {
    const { page } = alice;
    const detail = detailDialog(page);
    const appointment = weekScreen(page).appointment(tuesday, '10:00');
    await press(page, appointment);
    await shown(detail.dialog);
    await typeIn(page, detail.note, '');
    await press(page, detail.saveNote);
    await gone(detail.dialog);
    await says(appointment.note, '');
    // Saved again unchanged: it closes, which a failure would not let it do.
    await press(page, appointment);
    await shown(detail.dialog);
    await holds(detail.note, '');
    await says(detail.failure, '');
    await press(page, detail.saveNote);
    await gone(detail.dialog);
    await press(page, appointment);
    await shown(detail.dialog);
    await typeIn(page, detail.note, note.two);
    await press(page, detail.saveNote);
    await gone(detail.dialog);
    await says(appointment.note, note.two);
  });

  check(20, async () => {
    const { page } = alice;
    const detail = detailDialog(page);
    const appointment = weekScreen(page).appointment(tuesday, '10:00');
    await press(page, appointment);
    await shown(detail.dialog);
    await page.keyboard.press('Escape');
    await gone(detail.dialog);
    await keyboardOn(appointment);
    await page.keyboard.press('Enter');
    await shown(detail.dialog);
  });

  check(21, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    await press(page, detail.change);
    await gone(detail.dialog);
    await saysInOneLine(week.moving.sentence, `${words.html.week.movingBefore} ${named(tuesday, '10:00–11:00')}${words.html.week.movingAfter}`);
    await says(week.moving.keep, words.html.week.keep);
    await becomes(() => week.pressableAppointments.count(), 0);
    expect(await week.appointments.count()).toBeGreaterThan(0);
  });

  check(22, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await press(page, week.next);
    await week.shows(later);
    await shown(week.moving.banner);
    await press(page, week.slot(laterThursday, '09:00'));
    await shown(week.book.dialog);
    await says(week.book.title, words.html.book.titleChange);
    await saysInOneLine(week.book.old, `${words.html.book.from} ${words.dates.shortDate(tuesday)}, 10:00–11:00`);
    await saysInOneLine(week.book.whatLine, `${words.html.book.to} ${named(laterThursday, '09:00–10:00')}`);
    await holds(week.book.note, note.two);
  });

  check(23, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await press(page, week.book.submit);
    await gone(week.book.dialog);
    await gone(week.moving.banner);
    await says(week.appointment(laterThursday, '09:00').note, note.two);
    await press(page, week.previous);
    await week.shows(next);
    await shown(week.slot(tuesday, '10:00'));
    await becomes(() => week.appointment(tuesday, '10:00').count(), 0);
  });

  check(24, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    const appointment = week.appointment(laterThursday, '09:00');
    await press(page, week.next);
    await week.shows(later);
    await press(page, appointment);
    await press(page, detail.change);
    await shown(week.moving.banner);
    await press(page, week.moving.keep);
    await gone(week.moving.banner);
    await says(appointment.note, note.two);
    await becomes(() => appointment.isEnabled(), true);
    // Again, as far as the confirmation, closed: the move is still on.
    await press(page, appointment);
    await press(page, detail.change);
    await shown(week.moving.banner);
    await press(page, week.slot(laterThursday, '11:00'));
    await shown(week.book.dialog);
    await press(page, week.book.close);
    await gone(week.book.dialog);
    await shown(week.moving.banner);
    await press(page, week.moving.keep);
    await gone(week.moving.banner);
  });

  check(25, async () => {
    const week = weekScreen(alice.page);
    const detail = detailDialog(alice.page);
    await week.appointment(laterThursday, '09:00').click();
    await detail.change.click();
    await shown(week.moving.banner);
    await bookFor(admin, laterFriday, '09:00', 'Alice Liddell', note.elsewhere);
    await week.slot(laterFriday, '09:00').click();
    await shown(week.book.dialog);
    await week.book.submit.click();
    await says(week.book.failure, words.failures.reasons.user_busy);
    await shown(week.book.dialog);
    await shown(week.moving.banner);
    await says(week.appointment(laterThursday, '09:00').note, note.two);
    await week.book.close.click();
    await week.moving.keep.click();
    await gone(week.moving.banner);
    await cancelAt(admin, laterFriday, '09:00');
  });

  check(26, async () => {
    const week = weekScreen(alice.page);
    await showWeekOf(alice, laterThursday);
    expect(await week.slots.count()).toBeGreaterThan(0);
    await saveSettings(admin, { minBookingNoticeHours: 720 });
    await week.slot(laterThursday, '11:00').click();
    await shown(week.book.dialog);
    await week.book.submit.click();
    await says(week.book.failure, words.failures.reasons.booking_notice_too_short);
    // Behind the dialog the week is read again: nothing is free so soon.
    await becomes(() => week.slots.count(), 0);
    await week.book.close.click();
    await gone(week.book.dialog);
    await saveSettings(admin, { minBookingNoticeHours: found.minBookingNoticeHours });
  });

  check(27, async () => {
    const week = weekScreen(alice.page);
    const detail = detailDialog(alice.page);
    await showWeekOf(alice, laterThursday);
    await week.appointment(laterThursday, '09:00').click();
    await detail.change.click();
    await shown(week.moving.banner);
    await saveSettings(admin, { minBookingNoticeHours: 720 });
    await week.slot(laterThursday, '11:00').click();
    await shown(week.book.dialog);
    await week.book.submit.click();
    await says(week.book.failure, words.failures.reasons.booking_notice_too_short);
    await shown(week.moving.banner);
    await week.book.close.click();
    await week.moving.keep.click();
    await gone(week.moving.banner);
    await saveSettings(admin, { minBookingNoticeHours: found.minBookingNoticeHours });
  });

  check(28, async () => {
    const week = weekScreen(alice.page);
    const detail = detailDialog(alice.page);
    await showWeekOf(alice, laterThursday);
    await saveSettings(admin, { cancellationNoticeHours: 720 });
    // The week is not read again: the page still believes the appointment can be cancelled.
    await week.appointment(laterThursday, '09:00').click();
    await shown(detail.dialog);
    await detail.cancel.click();
    await says(detail.failure, words.failures.reasons.cancellation_notice_too_short);
    await shown(detail.dialog);
  });

  check(29, async () => {
    const week = weekScreen(alice.page);
    const detail = detailDialog(alice.page);
    const appointment = week.appointment(laterThursday, '09:00');
    await detail.close.click();
    await showWeekOf(alice, laterThursday);
    await appointment.click();
    await shown(detail.dialog);
    await says(detail.hint, words.appointment.tooLate);
    await gone(detail.change);
    await gone(detail.cancel);
    await detail.note.fill(note.three);
    await detail.saveNote.click();
    await gone(detail.dialog);
    await says(appointment.note, note.three);
    await saveSettings(admin, { cancellationNoticeHours: found.cancellationNoticeHours });
  });

  check(30, async () => {
    const week = weekScreen(alice.page);
    const detail = detailDialog(alice.page);
    await saveSettings(admin, { maxFutureAppointmentsPerUser: 1 });
    await showWeekOf(alice, laterThursday);
    await week.appointment(laterThursday, '09:00').click();
    await detail.change.click();
    await shown(week.moving.banner);
    await week.slot(laterThursday, '11:00').click();
    await shown(week.book.dialog);
    await week.book.submit.click();
    await says(week.book.failure, words.failures.change.appointment_limit_reached);
    await week.book.close.click();
    await week.moving.keep.click();
    await gone(week.moving.banner);
    await saveSettings(admin, { maxFutureAppointmentsPerUser: found.maxFutureAppointmentsPerUser });
  });

  check(31, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    // The week loaded again, so that the page knows the appointment can be cancelled.
    await press(page, week.today);
    await week.shows(DATES.monday);
    await press(page, week.next);
    await week.shows(next);
    await press(page, week.next);
    await week.shows(later);
    await press(page, week.appointment(laterThursday, '09:00'));
    await shown(detail.dialog);
    await press(page, detail.cancel);
    await gone(detail.dialog);
    await becomes(() => week.appointment(laterThursday, '09:00').count(), 0);
    await shown(week.slot(laterThursday, '09:00'));
  });

  // The browser's own line for each refusal the checks ask for: 409 at checks 16, 25, 26, 27, 28
  // and 30.
  consoleIsClean(() => [alice, admin], [{ line: /status of 4\d\d/, times: 6 }]);
});
