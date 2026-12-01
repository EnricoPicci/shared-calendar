import { availabilityScreen } from '../page/availability';
import { detailDialog } from '../page/detail';
import { frame } from '../page/frame';
import { settingsScreen, SETTINGS, type Setting } from '../page/settings';
import type { Locator } from 'playwright';
import { weekScreen } from '../page/week';
import { DATES, TODAY, addDays } from './days';
import { press, typeDate } from './keyboard';
import { becomes, gone, holds, says, shown } from './see';
import { mark, since, type Window } from './window';
import { words } from './words';

// What a person does in a window on the way to a check, where the doing is not the check: the
// other person's part in the second window, a setting changed and put back. By the pointer, each
// awaited on the page's state or on the request's answer.

// The Monday of the week a date is in.
export const mondayOf = (date: string): string => {
  const days = Math.round((Date.parse(date) - Date.parse(DATES.monday)) / 86_400_000);
  return addDays(DATES.monday, Math.floor(days / 7) * 7);
};

// Shows the week of a date, from whichever week is on show: "Today", then "›" as many times as
// it takes.
export async function showWeekOf(window: Window, date: string, by: 'pointer' | 'keyboard' = 'pointer'): Promise<void> {
  const { page } = window;
  const week = weekScreen(page);
  // A check done by keyboard only goes to the week by keyboard too.
  const use = (button: Locator): Promise<void> => (by === 'keyboard' ? press(page, button) : button.click());
  if (!(await week.root.isVisible())) await use(frame(page).link(words.frame.nav.week));
  await use(week.today);
  await week.shows(DATES.monday);
  for (let monday = DATES.monday; monday < mondayOf(date); ) {
    monday = addDays(monday, 7);
    await use(week.next);
    await week.shows(monday);
  }
}

// As the calendar's Administrator: books a free slot for a User, named as the list names them.
export async function bookFor(admin: Window, date: string, time: string, user: string, note: string): Promise<void> {
  const week = weekScreen(admin.page);
  await showWeekOf(admin, date);
  await week.slot(date, time).click();
  await shown(week.book.dialog);
  await week.book.forUser.selectOption({ label: user });
  await week.book.note.fill(note);
  await week.book.submit.click();
  await gone(week.book.dialog);
  await shown(week.appointment(date, time).first());
}

// Cancels the appointment that starts at a time of a date, in the week.
export async function cancelAt(window: Window, date: string, time: string): Promise<void> {
  const week = weekScreen(window.page);
  const detail = detailDialog(window.page);
  await showWeekOf(window, date);
  await week.appointment(date, time).first().click();
  await shown(detail.dialog);
  await detail.cancel.click();
  await gone(detail.dialog);
  await becomes(() => week.appointment(date, time).count(), 0);
}

// The four settings as the form holds them: a number each, and `null` for no limit of upcoming
// appointments.
export type Settings = Record<Setting, number | null>;

async function showSettings(admin: Window) {
  const settings = settingsScreen(admin.page);
  if (!(await settings.form.isVisible())) await frame(admin.page).link(words.frame.nav.settings).click();
  await shown(settings.form);
  return settings;
}

export async function readSettings(admin: Window): Promise<Settings> {
  const settings = await showSettings(admin);
  const out = {} as Settings;
  for (const name of SETTINGS) out[name] = Number(await settings.field(name).inputValue());
  if (await settings.noLimit.isChecked()) out.maxFutureAppointmentsPerUser = null;
  return out;
}

// As the calendar's Administrator: changes some settings and saves, and waits for the answer.
export async function saveSettings(admin: Window, changes: Partial<Settings>): Promise<void> {
  const settings = await showSettings(admin);
  for (const [name, value] of Object.entries(changes) as [Setting, number | null][]) {
    if (name === 'maxFutureAppointmentsPerUser') await settings.noLimit.setChecked(value === null);
    if (value !== null) await settings.field(name).fill(String(value));
  }
  const from = mark(admin);
  await settings.save.click();
  await becomes(() => since(admin, from).filter((request) => request.method === 'PUT').map((request) => request.status), [200]);
}

// Books a free slot for the person of the window, with a note.
export async function book(window: Window, date: string, time: string, note: string): Promise<void> {
  const week = weekScreen(window.page);
  await showWeekOf(window, date);
  await week.slot(date, time).click();
  await shown(week.book.dialog);
  await week.book.note.fill(note);
  await week.book.submit.click();
  await gone(week.book.dialog);
  await shown(week.appointment(date, time).first());
}

// Moves the appointment that starts at a time of a date to a free slot of another.
export async function move(window: Window, from: { date: string; time: string }, to: { date: string; time: string }): Promise<void> {
  const week = weekScreen(window.page);
  const detail = detailDialog(window.page);
  await showWeekOf(window, from.date);
  await week.appointment(from.date, from.time).first().click();
  await shown(detail.dialog);
  await detail.change.click();
  await shown(week.moving.banner);
  for (let monday = mondayOf(from.date); monday < mondayOf(to.date); ) {
    monday = addDays(monday, 7);
    await week.next.click();
    await week.shows(monday);
  }
  await week.slot(to.date, to.time).click();
  await shown(week.book.dialog);
  await week.book.submit.click();
  await gone(week.book.dialog);
  await gone(week.moving.banner);
  await shown(week.appointment(to.date, to.time).first());
}

// In "Availability", part "A single date": shows a date, by the pointer or by keyboard. The
// screen just opened puts today in the field once it knows the calendar's day, over anything
// typed before: with no day on show yet, that is awaited first.
export async function showDate(window: Window, date: string, by: 'pointer' | 'keyboard' = 'pointer'): Promise<void> {
  const { page } = window;
  const part = availabilityScreen(page).date;
  if (!(await part.shown.isVisible())) await holds(part.field, TODAY);
  if (by === 'keyboard') {
    await typeDate(page, part.field, date);
    await holds(part.field, date);
    await press(page, part.show);
  } else {
    await part.field.fill(date);
    await holds(part.field, date);
    await part.show.click();
  }
  await says(part.inWords, words.dates.fullDate(date));
}
