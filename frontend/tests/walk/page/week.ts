import type { Locator, Page } from 'playwright';
import { addDays } from '../../../../shared/src/calendar/time.ts';
import { eventually } from '../support/see';
import { words } from '../support/words';

// The screen "Week" of frontend/index.html (`#week`): its toolbar, the seven days with their
// blocks, the banner of a move, and its dialogs (a booking or a change, the mail of two dates, a
// time shared by several people). A day is named by its date, a block by the hour it starts at.
export function weekScreen(page: Page) {
  const root = page.locator('#week');
  const days = root.locator('.days section.day');
  const book = root.locator('dialog.book');
  const mail = root.locator('dialog.mail');
  const moving = root.locator('.moving');
  // The column of a date: its heading is the date as the page writes it ("Tue 8 Dec").
  const day = (date: string): Locator => days.filter({ has: page.locator('h3', { hasText: new RegExp(`^${escape(words.dates.shortDate(date))}$`) }) });
  const startsAt = (time: string): Locator => page.locator('.time', { hasText: new RegExp(`^${time}`) });
  const stale = (): Promise<boolean> => root.locator('.week.stale').count().then((count) => count > 0);
  // The week is read whole: seven days, nothing loading, nothing dimmed.
  const loaded = (): Promise<void> =>
    eventually(async () => expect([await days.count(), await root.locator('.toolbar .loading').isVisible(), await stale()]).toEqual([7, false, false]));
  return {
    root,
    loaded,
    // The week on show is the one that starts on `monday`, read whole. The label changes at the
    // press and the days when the week has come, so the first day's heading is what is awaited.
    shows: async (monday: string): Promise<void> => {
      await eventually(async () => expect(await root.locator('.week-label').innerText()).toBe(weekLabel(monday)));
      await eventually(async () => expect(await days.first().locator('h3').innerText()).toBe(words.dates.shortDate(monday)));
      await loaded();
    },
    previous: root.locator('button.previous'),
    today: root.locator('button.today'),
    next: root.locator('button.next'),
    mailOpen: root.locator('button.mail-open'),
    label: root.locator('.week-label'),
    loading: root.locator('.toolbar .loading'),
    // Whether the days on show are dimmed, as they are while another week is read.
    stale,
    failure: root.locator('p.failure'),
    zone: root.locator('p.zone'),
    legend: root.locator('ul.legend li'),
    days,
    daysBox: root.locator('.days'),
    todayColumns: root.locator('.days section.day.today'),
    // The column of a date, when it is the one marked as today.
    todayColumn: (date: string) => day(date).and(root.locator('section.day.today')),
    day,
    // What a day shows: its windows by their type's name, a free slot, an appointment, a time
    // taken in another calendar, each by the hour it starts at ("10:00").
    windows: (date: string) => day(date).locator('.block.window'),
    slots: root.locator('.days button.slot'),
    slotsOf: (date: string) => day(date).locator('button.slot'),
    slot: (date: string, time: string) => day(date).locator('button.slot').filter({ has: startsAt(time) }),
    appointments: root.locator('.days button.appointment'),
    // Whose each appointment on show is.
    owners: root.locator('.days button.appointment .who'),
    // The appointments that can be pressed: none while one is being moved.
    pressableAppointments: root.locator('.days button.appointment:not([disabled])'),
    appointmentsOf: (date: string) => day(date).locator('button.appointment'),
    appointment: (date: string, time: string) => {
      const block = day(date).locator('button.appointment').filter({ has: startsAt(time) });
      return Object.assign(block, { time: block.locator('.time'), who: block.locator('.who'), note: block.locator('.note') });
    },
    elsewhere: (date: string, time: string) => day(date).locator('.block.busy.elsewhere').filter({ has: startsAt(time) }),
    // The banner of an appointment being moved.
    moving: { banner: moving, sentence: moving.locator('p'), keep: moving.locator('button.keep') },
    // The dialog of a booking, which is also the one of a change.
    book: {
      dialog: book,
      title: book.locator('h3 span:not([hidden])'),
      // "From:" and the old time, shown in a change only.
      old: book.locator('p.in-change'),
      what: book.locator('.what'),
      // The line of the new time: in a change it starts with "To:".
      whatLine: book.locator('p').filter({ has: page.locator('.what') }),
      forUser: book.locator('select[name=userId]'),
      start: book.locator('select[name=start-hour]'),
      end: book.locator('select[name=end-hour]'),
      note: book.locator('textarea[name=note]'),
      failure: book.locator('p.error'),
      anyway: book.locator('.anyway'),
      close: book.locator('button.close'),
      submit: book.locator('button.submit'),
    },
    // The dialog "E-mail the appointments".
    mail: {
      dialog: mail,
      title: mail.locator('h3'),
      what: mail.locator('.mail-what'),
      dates: mail.locator('.dates'),
      from: mail.locator('input[name=from]'),
      to: mail.locator('input[name=to]'),
      sent: mail.locator('.mail-sent'),
      failure: mail.locator('p.error'),
      close: mail.locator('button.close'),
      send: mail.locator('button.submit'),
    },
  };
}

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The label of the week that starts on a Monday, as the page writes it.
export const weekLabel = (monday: string): string => words.dates.weekLabel(monday, addDays(monday, 6));
