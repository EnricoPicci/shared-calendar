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
  const group = root.locator('dialog.group');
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
    // The first hour of the scale at the side of the days: "05:00".
    firstHour: async (): Promise<string> => (await root.locator('ol.hours li').first().innerText()).trim(),
    days,
    // The days' names as the eye reads them, in the top of the week: "Mon 7 Dec".
    dayNames: root.locator('.day-names .day-name'),
    // The top of the week, which stays at the window's top while the hours scroll: the toolbar,
    // the banner of a move, the days' names.
    head: root.locator('.week-head'),
    // The name above a column, in the top of the week, by the column's date.
    nameOf: (date: string): Locator => root.locator('.day-names .day-name', { hasText: new RegExp(`^${escape(words.dates.shortDate(date))}$`) }),
    daysBox: root.locator('.days'),
    // The heading of the day most on show in the days' box: on a phone, the one day seen.
    dayOnShow: (): Promise<string> =>
      root.locator('.days').evaluate((box) => {
        const seen = box.getBoundingClientRect();
        const width = (day: Element) => {
          const place = day.getBoundingClientRect();
          return Math.min(place.right, seen.right) - Math.max(place.left, seen.left);
        };
        const most = [...box.querySelectorAll('section.day')].sort((a, b) => width(b) - width(a))[0];
        return most?.querySelector('h3')?.textContent ?? '';
      }),
    todayColumns: root.locator('.days section.day.today'),
    // The column of a date, when it is the one marked as today.
    todayColumn: (date: string) => day(date).and(root.locator('section.day.today')),
    day,
    // What a day shows: its windows by their type's name, a free slot, an appointment, a time
    // taken in another calendar, each by the hour it starts at ("10:00").
    windows: (date: string) => day(date).locator('.block.window'),
    slots: root.locator('.days button.slot'),
    slotsOf: (date: string) => day(date).locator('button.slot'),
    // The slots of a day that no appointment touches, by their times ("11:05–12:05").
    freeSlotsOf: (date: string) => day(date).locator('button.slot:not(.tab) .time'),
    // The appointments of a day too short for an hour's look, drawn a quarter of an hour tall.
    shortOnesOf: (date: string) => day(date).locator('button.appointment.short'),
    // The narrow tabs beside the appointments, each the slot its appointment fills.
    tabs: root.locator('.days button.slot.tab'),
    stripes: root.locator('.days .block.busy.elsewhere'),
    // The tabs of a day, and the one of a time; a tab of a time with no place left is "full".
    tabsOf: (date: string) => day(date).locator('button.slot.tab'),
    tab: (date: string, time: string) => {
      const tab = day(date).locator('button.slot.tab').filter({ has: startsAt(time) });
      return Object.assign(tab, { places: tab.locator('.places') });
    },
    fullTabs: root.locator('.days button.slot.tab.full'),
    // What each tab on show says: "Full", "1 left".
    tabPlaces: root.locator('.days button.slot.tab .places'),
    // The times of every slot a day offers, and whose each of its appointments is.
    slotTimesOf: (date: string) => day(date).locator('button.slot .time'),
    ownersOf: (date: string) => day(date).locator('button.appointment .who'),
    // What a free slot says of its places: "free", "2 of 3 places left".
    placesOf: (date: string, time: string) => day(date).locator('button.slot').filter({ has: startsAt(time) }).locator('.places'),
    // A time that is full, as a User sees it: "09:00–10:00 busy".
    busy: (date: string, time: string) => day(date).locator('.block.busy:not(.elsewhere)').filter({ has: startsAt(time) }),
    // Every block of a day, of any kind.
    blocksOf: (date: string) => day(date).locator('.block'),
    // The appointments of one time that are over its type's capacity, as one block; and the
    // list it opens, one row per appointment.
    group: (date: string, time: string) => day(date).locator('button.appointment.group').filter({ has: startsAt(time) }),
    grouped: {
      dialog: group,
      what: group.locator('.what'),
      when: group.locator('.when'),
      rows: group.locator('ul.people button.person'),
      times: group.locator('ul.people button.person .time'),
      names: group.locator('ul.people button.person .who'),
      close: group.locator('button.close'),
    },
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
      // The people the list "For" offers, by name.
      people: book.locator('select[name=userId] option'),
      start: book.locator('select[name=start-hour]'),
      end: book.locator('select[name=end-hour]'),
      startMinute: book.locator('select[name=start-minute]'),
      endMinute: book.locator('select[name=end-minute]'),
      minutes: book.locator('select[name=start-minute] option'),
      startHours: book.locator('select[name=start-hour] option'),
      endHours: book.locator('select[name=end-hour] option'),
      endMinutes: book.locator('select[name=end-minute] option'),
      // The start and the end as the four lists hold them: "09:00", "10:00".
      times: async (): Promise<string[]> => {
        const value = (name: string): Promise<string> => book.locator(`select[name=${name}]`).inputValue();
        return [`${await value('start-hour')}:${await value('start-minute')}`, `${await value('end-hour')}:${await value('end-minute')}`];
      },
      note: book.locator('textarea[name=note]'),
      failure: book.locator('p.error'),
      anyway: book.locator('.anyway'),
      anywayQuestion: book.locator('.anyway p span:not([hidden])'),
      force: book.locator('.anyway button.force'),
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
