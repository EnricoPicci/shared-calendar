import { appointmentsScreen } from './page/appointments';
import { detailDialog } from './page/detail';
import { addressOf, endSession, frame, typeAddress } from './page/frame';
import { loginScreen } from './page/login';
import { weekScreen } from './page/week';
import { idOf, writeEndedAppointment } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, TODAY, addDays, dateWritten, useOneDay } from './support/days';
import { book, cancelAt, move } from './support/flows';
import { press, typeDate, typeIn } from './support/keyboard';
import { becomes, gone, holds, says, saysInOneLine, shown } from './support/see';
import { signIn, windowOf } from './support/session';
import { addressOf as mailOf, useReset } from './support/stack';
import { mark, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "My appointments" of docs/FRONTEND_WALK.md section 3.4, checks 33 to 44, as `alice` in "Studio
// Ada". Before them she books two appointments, and one more that she moves and then cancels,
// and an appointment of hers that ended yesterday is written straight in the table, so that the
// history has a row of each kind.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('3.4 "My appointments"', () => {
  useReset();
  useBrowser();
  useOneDay();

  const next = DATES.nextMonday;
  const tuesday = addDays(next, 1);
  const wednesday = addDays(next, 2);
  const thursday = addDays(next, 3);
  const note = { list: `walk-${TAG} list`, listed: `walk-${TAG} listed`, gone: `walk-${TAG} gone`, moved: `walk-${TAG} moved`, ended: `walk-${TAG} ended` };
  const yesterday = addDays(TODAY, -1);
  // The appointments the seed gives `alice` in "Studio Ada": five, two of them without a note.
  // One may be today's, and so past by the hour of the walk: `seeded` is the notes of those
  // still to come, read from the list before she books.
  const SEEDED = 5;
  let seeded: string[];

  let alice: Window;
  beforeAll(async () => {
    await writeEndedAppointment(ADA, await idOf(mailOf('alice')), { date: yesterday, time: '09:00', typeName: 'Studio', note: note.ended });
    alice = await windowOf('alice');
    await alice.page.goto(`${alice.page.url().split('#')[0]}#/calendars/${ADA}/week`);
    await weekScreen(alice.page).loaded();
    const list = appointmentsScreen(alice.page);
    await frame(alice.page).link(words.frame.nav.appointments).click();
    await shown(list.row(0));
    await gone(list.loading);
    seeded = await list.notes.allInnerTexts();
    await book(alice, wednesday, '10:00', note.list);
    await book(alice, wednesday, '11:00', note.gone);
    await book(alice, tuesday, '10:00', note.moved);
    await move(alice, { date: tuesday, time: '10:00' }, { date: thursday, time: '09:00' });
    await cancelAt(alice, thursday, '09:00');
  }, 120_000);

  check(33, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    const from = mark(alice);
    await press(page, frame(page).link(words.frame.nav.appointments));
    await shown(list.root);
    await becomes(list.chosen, 'upcoming');
    // Hers of this calendar, the seed's and the two just booked; not the one of "Studio Bruno".
    expect(seeded).toContain('Bring the forms');
    await becomes(async () => (await list.notes.allInnerTexts()).sort(), [...seeded, note.list, note.gone].sort());
    await becomes(async () => new Set(await list.statuses.allInnerTexts()), new Set([words.list.status.booked]));
    const count = await list.rows.count();
    const moments: string[] = [];
    for (let index = 0; index < count; index += 1) {
      const row = list.row(index);
      moments.push(`${dateWritten(await row.date.innerText(), words.dates.shortDate)} ${await row.time.innerText()}`);
      expect(['Studio', 'Piscina']).toContain(await row.type.innerText());
    }
    expect(moments).toEqual([...moments].sort());
    // The settings, then the list, both of this calendar, and nothing else.
    await becomes(
      () => since(alice, from).map((request) => `${request.method} ${request.path.split('?')[0]} ${request.status}`),
      [`GET /api/calendars/${ADA}/settings 200`, `GET /api/calendars/${ADA}/appointments 200`],
    );
  });

  check(34, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    await press(page, list.history);
    await shown(list.period.form);
    await holds(list.period.from, addDays(TODAY, -29));
    await holds(list.period.to, TODAY);
    await gone(list.loading);
    // Only what lies in the 30 days that end today: the appointment that ended yesterday, the
    // seed's appointment of today when it gives one, and nothing booked for a later day.
    await says(list.rowWithNote(note.ended).date, words.dates.shortDate(yesterday));
    const dates = (await list.dates.allInnerTexts()).map((text) => dateWritten(text, words.dates.shortDate));
    expect([[yesterday], [yesterday, TODAY]]).toContainEqual(dates);
  });

  check(35, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    await typeDate(page, list.period.to, addDays(TODAY, 60));
    await holds(list.period.to, addDays(TODAY, 60));
    await press(page, list.period.show);
    // The one cancelled, at the time it was moved to; a row at its old time that says "Changed".
    const cancelled = list.rowsThatSay(words.list.status.cancelled);
    const changed = list.rowsThatSay(words.list.status.changed);
    await becomes(() => cancelled.count(), 1);
    await says(cancelled.date, words.dates.shortDate(thursday));
    await says(cancelled.time, '09:00–10:00');
    await says(cancelled.note, note.moved);
    await becomes(() => changed.count(), 1);
    await says(changed.date, words.dates.shortDate(tuesday));
    await says(changed.time, '10:00–11:00');
    // The seed's five and the two just booked: booked, or ended when today's is already past.
    // With them the one that ended yesterday.
    await becomes(async () => (await list.rowsThatSay(words.list.status.booked).count()) + (await list.rowsThatSay(words.list.status.ended).count()), SEEDED + 3);
  });

  check(36, async () => {
    const list = appointmentsScreen(alice.page);
    const rows = await list.rows.count();
    const from = mark(alice);
    await list.period.from.fill('');
    await list.period.show.click();
    await says(list.period.refusal, words.list.bothDates);
    await list.period.from.fill(addDays(TODAY, 61));
    await list.period.show.click();
    await says(list.period.refusal, words.list.firstAfterLast);
    await list.period.from.fill(addDays(TODAY, -40));
    await list.period.show.click();
    await says(list.period.refusal, words.list.periodTooLong(92));
    expect(since(alice, from)).toEqual([]);
    await becomes(() => list.rows.count(), rows);
  });

  check(37, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    const detail = detailDialog(page);
    await press(page, list.rowsThatSay(words.list.status.changed));
    await shown(detail.dialog);
    await says(detail.hint, words.appointment.moved);
    await gone(detail.note);
    await gone(detail.change);
    await gone(detail.cancel);
    await press(page, detail.close);
    await gone(detail.dialog);
    await press(page, list.rowsThatSay(words.list.status.cancelled));
    await shown(detail.dialog);
    await says(detail.hint, words.appointment.cancelled);
    await gone(detail.note);
    await gone(detail.change);
    await gone(detail.cancel);
    await press(page, detail.close);
    await gone(detail.dialog);
  });

  check('37a', async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    const detail = detailDialog(page);
    const ended = list.rowWithNote(note.ended);
    await says(ended.status, words.list.status.ended);
    await says(ended.date, words.dates.shortDate(yesterday));
    await says(ended.time, '09:00–10:00');
    await press(page, ended);
    await shown(detail.dialog);
    await says(detail.hint, words.appointment.ended);
    // The note is there to read, with no field to change it, and no action.
    await says(detail.noteShown, note.ended);
    await gone(detail.note);
    await gone(detail.change);
    await gone(detail.cancel);
    await press(page, detail.close);
    await gone(detail.dialog);
  });

  check(38, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    const detail = detailDialog(page);
    await press(page, list.upcoming);
    await becomes(list.chosen, 'upcoming');
    await press(page, list.rowWithNote(note.list));
    await shown(detail.dialog);
    await typeIn(page, detail.note, note.listed);
    await press(page, detail.saveNote);
    await gone(detail.dialog);
    await shown(list.rowWithNote(note.listed));
    await becomes(() => list.rowWithNote(note.list).count(), 0);
  });

  check(39, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    const detail = detailDialog(page);
    const week = weekScreen(page);
    await press(page, list.rowWithNote(note.listed));
    await shown(detail.dialog);
    await press(page, detail.change);
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await week.shows(next);
    await saysInOneLine(week.moving.sentence, `${words.html.week.movingBefore} ${words.dates.shortDate(wednesday)}, 10:00–11:00 · Studio${words.html.week.movingAfter}`);
  });

  check(40, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    const week = weekScreen(page);
    await press(page, frame(page).link(words.frame.nav.appointments));
    await shown(list.root);
    await becomes(list.chosen, 'upcoming');
    await becomes(() => list.rows.count(), seeded.length + 2);
    await press(page, frame(page).link(words.frame.nav.week));
    await week.loaded();
    await gone(week.moving.banner);
    await becomes(() => week.pressableAppointments.count().then((count) => count > 0), true);
  });

  check(41, async () => {
    const { page } = alice;
    const list = appointmentsScreen(page);
    const detail = detailDialog(page);
    await press(page, frame(page).link(words.frame.nav.appointments));
    await press(page, list.rowWithNote(note.gone));
    await shown(detail.dialog);
    await press(page, detail.cancel);
    await gone(detail.dialog);
    await becomes(() => list.rowWithNote(note.gone).count(), 0);
    await becomes(() => list.rows.count(), seeded.length + 1);
  });

  check(42, async () => {
    const { page } = alice;
    const app = frame(page);
    const list = appointmentsScreen(page);
    const week = weekScreen(page);
    // One screen, with one week of seven days and no banner, or one list with each row once.
    const oneWeek = async (): Promise<void> => {
      await week.loaded();
      await becomes(async () => [await app.screensShown.count(), await week.root.isVisible(), await week.days.count(), await week.moving.banner.isVisible()], [1, true, 7, false]);
    };
    const oneList = async (): Promise<void> => {
      await becomes(async () => [await app.screensShown.count(), await list.root.isVisible(), await list.rows.count()], [1, true, seeded.length + 1]);
    };
    await oneList();
    for (let turn = 0; turn < 2; turn += 1) {
      await app.link(words.frame.nav.week).click();
      await oneWeek();
      await app.link(words.frame.nav.appointments).click();
      await oneList();
    }
    await page.goBack();
    await oneWeek();
    await page.goBack();
    await oneList();
  });

  check(43, async () => {
    const { page } = alice;
    const app = frame(page);
    const week = weekScreen(page);
    for (const ending of ['settings', 'users', 'availability']) {
      await typeAddress(page, `#/calendars/${ADA}/${ending}`);
      await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
      await week.loaded();
      await becomes(() => app.screensShown.count(), 1);
    }
    await becomes(() => app.links.allInnerTexts(), [words.frame.nav.week, words.frame.nav.appointments, words.frame.nav.me, words.frame.nav.password]);
  });

  check(44, async () => {
    const { page } = alice;
    const app = frame(page);
    const list = appointmentsScreen(page);
    const detail = detailDialog(page);
    await app.link(words.frame.nav.appointments).click();
    await list.row(0).click();
    await shown(detail.dialog);
    await endSession(page);
    await shown(loginScreen(page).form);
    await gone(detail.dialog);
    await signIn(alice, 'alice');
    await shown(list.root);
    await becomes(() => app.openDialogs.count(), 0);
    await gone(detail.dialog);
  });

  consoleIsClean(() => [alice]);
});
