import { BookBody, ChangeBody } from '@shared-calendar/shared';
import type { Moving } from '../../../src/logic/appointment.detail';
import { bookingFor, bookingText, changeFor, inTheWay, refusalOf, timeChoice, userChoice, type Asked, type BookingFields } from '../../../src/logic/booking';
import { weekModel } from '../../../src/logic/week.model';
import type { SlotBlock } from '../../../src/logic/week.model';
import { appointment, person, personId, POOL, STUDIO, view } from './fixtures';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

const z = (instant: string) => `${instant}:00.000Z`;

// A slot as the week model makes it: one day with one Studio window and one free slot in it,
// all given as instants.
function slotOf(date: string, window: [string, string], slot: [string, string], zone = 'Europe/Rome'): SlotBlock {
  const monday = new Date(Date.parse(`${date}T00:00:00Z`));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const week = view(monday.toISOString().slice(0, 10), { timeZone: zone }, [
    {
      date,
      windows: [{ start: z(window[0]), end: z(window[1]), typeId: STUDIO, typeName: 'Studio' }],
      slots: [{ start: z(slot[0]), end: z(slot[1]), typeId: STUDIO, capacity: 1, placesLeft: 1 }],
    },
  ]);
  return weekModel(PAGE_TEXTS_EN, week, 'admin').days.find((day) => day.date === date)!.slots[0]!;
}

// The identifiers of the two Users the Administrator books for.
const ALICE = personId('alice');
const BOB = personId('bob');

// Monday 23 November 2026 in Rome (UTC+1): a window 08:30–12:00, the slot 10:00–11:00.
const winter = () => slotOf('2026-11-23', ['2026-11-23T07:30', '2026-11-23T11:00'], ['2026-11-23T09:00', '2026-11-23T10:00']);
const fields = (over: Partial<BookingFields> = {}): BookingFields => ({ note: '', userId: '', start: '', end: '', ...over });
// What the Administrator's dialog holds when nothing was touched.
const untouched = (slot: SlotBlock, zone = 'Europe/Rome', over: Partial<BookingFields> = {}): BookingFields => {
  const { start, end } = timeChoice(slot, zone);
  return fields({ userId: ALICE, start, end, ...over });
};

// Test names: R-… rules are those of docs/SHARED_CALENDAR_SPEC.md.
describe('booking', () => {
  useFarBrowserZone();

  describe('bookingText', () => {
    it('says the day, the time and the type', () => {
      expect(bookingText(winter())).toBe('Mon 23 Nov, 10:00–11:00 · Studio');
    });

    it('on the night the clocks go back, the time carries its offsets as the week does', () => {
      const second = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T01:00', '2027-10-31T02:00']);
      expect(bookingText(second)).toBe('Sun 31 Oct, 02:00 +01:00 – 03:00 +01:00 · Studio');
    });
  });

  describe('timeChoice', () => {
    const hours = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => String(first + i).padStart(2, '0'));

    it('a window 08:30–12:00: the start hours 08 to 11, the end hours 08 to 12, set to the slot\'s own, the window\'s end the last', () => {
      expect(timeChoice(winter(), 'Europe/Rome')).toEqual({ starts: hours(8, 11), ends: hours(8, 12), start: '10:00', end: '11:00', last: '12:00' });
    });

    it('a window 08:05–12:00: the hours it touches, the same', () => {
      const slot = slotOf('2026-11-23', ['2026-11-23T07:05', '2026-11-23T11:00'], ['2026-11-23T08:00', '2026-11-23T09:00']);
      expect(timeChoice(slot, 'Europe/Rome')).toEqual({ starts: hours(8, 11), ends: hours(8, 12), start: '09:00', end: '10:00', last: '12:00' });
    });

    it('a window 08:00–11:55: no start hour 11 is lost, and no end hour 12 is offered', () => {
      const slot = slotOf('2026-11-23', ['2026-11-23T07:00', '2026-11-23T10:55'], ['2026-11-23T08:00', '2026-11-23T09:00']);
      expect(timeChoice(slot, 'Europe/Rome')).toMatchObject({ starts: hours(8, 11), ends: hours(8, 11), last: '11:55' });
    });

    it('a window ending at 24:00: the end hours reach 24, the start hours 23, and the last is 24:00', () => {
      // 20:00–24:00 local, the slot 23:00–24:00.
      const slot = slotOf('2026-11-23', ['2026-11-23T19:00', '2026-11-23T23:00'], ['2026-11-23T22:00', '2026-11-23T23:00']);
      expect(timeChoice(slot, 'Europe/Rome')).toEqual({ starts: hours(20, 23), ends: hours(20, 24), start: '23:00', end: '24:00', last: '24:00' });
    });

    it('in summer and in a half-hour zone the times are the calendar\'s clock', () => {
      // Rome in summer (UTC+2): 09:00–12:00 local.
      const summer = slotOf('2027-07-05', ['2027-07-05T07:00', '2027-07-05T10:00'], ['2027-07-05T08:00', '2027-07-05T09:00']);
      expect(timeChoice(summer, 'Europe/Rome')).toEqual({ starts: hours(9, 11), ends: hours(9, 12), start: '10:00', end: '11:00', last: '12:00' });
      // Kolkata (UTC+5:30): 09:00–11:00 local.
      const kolkata = slotOf('2026-11-23', ['2026-11-23T03:30', '2026-11-23T05:30'], ['2026-11-23T03:30', '2026-11-23T04:30'], 'Asia/Kolkata');
      expect(timeChoice(kolkata, 'Asia/Kolkata')).toEqual({ starts: hours(9, 10), ends: hours(9, 11), start: '09:00', end: '10:00', last: '11:00' });
    });

    it('on the night the clocks go back the repeated hour is there once: both slots at 02:00 open on 02:00–03:00', () => {
      // The window 01:00 +02:00 to 04:00 +01:00, four real hours on three of the clock.
      const first = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T00:00', '2027-10-31T01:00']);
      const second = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T01:00', '2027-10-31T02:00']);
      expect(timeChoice(first, 'Europe/Rome')).toMatchObject({ starts: hours(1, 3), ends: hours(1, 4), last: '04:00' });
      expect(timeChoice(first, 'Europe/Rome')).toMatchObject({ start: '02:00', end: '02:00' });
      expect(timeChoice(second, 'Europe/Rome')).toMatchObject({ start: '02:00', end: '03:00' });
    });

    it('on the night the clocks go forward the hours are the clock\'s, the missing hour among them (a known limit)', () => {
      // 2027-03-28 in Rome: 01:00–04:00 local, which is two real hours; 02:00 to 02:55 does not exist.
      const slot = slotOf('2027-03-28', ['2027-03-28T00:00', '2027-03-28T02:00'], ['2027-03-28T01:00', '2027-03-28T02:00']);
      expect(timeChoice(slot, 'Europe/Rome')).toEqual({ starts: hours(1, 3), ends: hours(1, 4), start: '03:00', end: '04:00', last: '04:00' });
    });
  });

  describe('userChoice', () => {
    it('before any list and while one loads: no name, not ready; loading says so', () => {
      expect(userChoice(PAGE_TEXTS_EN, { status: 'idle' })).toEqual({ users: [], message: '', ready: false });
      expect(userChoice(PAGE_TEXTS_EN, { status: 'pending' })).toEqual({ users: [], message: 'Loading the users…', ready: false });
    });

    it('a list: the names to read, each with its identifier to send, in the order received, ready', () => {
      const users = [
        { userId: ALICE, email: 'alice@example.com', invitedAt: '2026-11-01T10:00:00.000Z', status: 'accepted' as const, givenName: 'alice', familyName: '', address: 'A', acceptedAt: '2026-11-01T10:00:00.000Z' },
        { userId: BOB, email: 'bob@example.com', invitedAt: '2026-11-02T10:00:00.000Z', status: 'accepted' as const, givenName: 'bob', familyName: '', address: 'A', acceptedAt: '2026-11-02T10:00:00.000Z' },
      ];
      expect(userChoice(PAGE_TEXTS_EN, { status: 'success', users })).toEqual({
        users: [
          { value: ALICE, label: 'alice' },
          { value: BOB, label: 'bob' },
        ],
        message: '',
        ready: true,
      });
    });

    it('an empty list says that there is no User to book for', () => {
      expect(userChoice(PAGE_TEXTS_EN, { status: 'success', users: [] })).toEqual({ users: [], message: 'There is no User to book for.', ready: false });
    });

    it('a person whose invitation waits, or who declined, is no choice; a list of such people alone says that there is no User to book for', () => {
      const active = { userId: ALICE, email: 'alice@example.com', invitedAt: '2026-11-01T10:00:00.000Z', status: 'accepted' as const, givenName: 'alice', familyName: '', address: 'A', acceptedAt: '2026-11-01T10:00:00.000Z' };
      const invited = { userId: BOB, email: 'bob@example.com', invitedAt: '2026-11-02T10:00:00.000Z', status: 'pending' as const };
      const declined = { ...invited, status: 'declined' as const };
      expect(userChoice(PAGE_TEXTS_EN, { status: 'success', users: [invited, declined, active] })).toEqual({ users: [{ value: ALICE, label: 'alice' }], message: '', ready: true });
      expect(userChoice(PAGE_TEXTS_EN, { status: 'success', users: [invited, declined] })).toEqual({ users: [], message: 'There is no User to book for.', ready: false });
    });

    it('a User is read by first and last name, and by their address when they hold neither', () => {
      const named = { userId: ALICE, email: 'alice@example.com', invitedAt: '2026-11-01T10:00:00.000Z', status: 'accepted' as const, givenName: 'Alice', familyName: 'Rossi', address: 'A', acceptedAt: '2026-11-01T10:00:00.000Z' };
      const unnamed = { ...named, userId: BOB, email: 'bob@example.com', givenName: '', familyName: '' };
      expect(userChoice(PAGE_TEXTS_EN, { status: 'success', users: [named, unnamed] }).users).toEqual([
        { value: ALICE, label: 'Alice Rossi' },
        { value: BOB, label: 'bob@example.com' },
      ]);
    });

    it('a failed list is said in plain words, never with the service\'s message', () => {
      expect(userChoice(PAGE_TEXTS_EN, { status: 'failure', reason: 'network', message: 'TypeError: Failed to fetch' })).toEqual({
        users: [],
        message: 'The server cannot be reached. Check the connection and try again.',
        ready: false,
      });
    });
  });

  describe('bookingFor, a User (R-BOOK-01, R-BOOK-02)', () => {
    it('sends the slot\'s start only: no end, no person, no note', () => {
      expect(bookingFor(winter(), 'Europe/Rome', 'user', fields())).toEqual({ start: z('2026-11-23T09:00') });
    });

    it('a note is trimmed; a blank one is left out', () => {
      expect(bookingFor(winter(), 'Europe/Rome', 'user', fields({ note: '  First lesson\n ' }))).toEqual({ start: z('2026-11-23T09:00'), note: 'First lesson' });
      expect(bookingFor(winter(), 'Europe/Rome', 'user', fields({ note: ' \n\t ' }))).toEqual({ start: z('2026-11-23T09:00') });
    });

    it('whatever else the form holds is not sent', () => {
      const body = bookingFor(winter(), 'Europe/Rome', 'user', fields({ userId: BOB, start: '08:30', end: '12:00' }));
      expect(body).toEqual({ start: z('2026-11-23T09:00') });
    });

    it('each of the two slots at 02:00 of 2027-10-31 is booked by its own instant', () => {
      const first = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T00:00', '2027-10-31T01:00']);
      const second = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T01:00', '2027-10-31T02:00']);
      expect(bookingFor(first, 'Europe/Rome', 'user', fields())).toEqual({ start: z('2027-10-31T00:00') });
      expect(bookingFor(second, 'Europe/Rome', 'user', fields())).toEqual({ start: z('2027-10-31T01:00') });
    });
  });

  describe('bookingFor, the Administrator', () => {
    it('times not touched: the User, the slot\'s own start and end, the note', () => {
      const slot = winter();
      expect(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { note: ' For Alice ' }))).toEqual({
        start: z('2026-11-23T09:00'),
        end: z('2026-11-23T10:00'),
        userId: ALICE,
        note: 'For Alice',
      });
      expect(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot))).toEqual({ start: z('2026-11-23T09:00'), end: z('2026-11-23T10:00'), userId: ALICE });
    });

    it('a custom start and end in Rome in winter: 10:15–10:45 local', () => {
      const slot = winter();
      expect(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '10:15', end: '10:45' }))).toEqual({
        start: z('2026-11-23T09:15'),
        end: z('2026-11-23T09:45'),
        userId: ALICE,
      });
    });

    it('5-minute times: 10:10–10:35 and 10:10–10:15 local, each a body the shared schema accepts', () => {
      const slot = winter();
      for (const [end, utc] of [['10:35', '09:35'], ['10:15', '09:15']] as const) {
        const body = bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '10:10', end }));
        expect(body).toEqual({ start: z('2026-11-23T09:10'), end: z(`2026-11-23T${utc}`), userId: ALICE });
        expect(BookBody.safeParse(body).success).toBe(true);
      }
    });

    it('a time outside the window is handed over as chosen: whether it is allowed is the server\'s to say', () => {
      const slot = winter();
      expect(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '08:00', end: '09:00' }))).toMatchObject({ start: z('2026-11-23T07:00'), end: z('2026-11-23T08:00') });
    });

    it('only one of the two changed: both are taken from the form', () => {
      const slot = winter();
      expect(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { end: '12:00' }))).toMatchObject({ start: z('2026-11-23T09:00'), end: z('2026-11-23T11:00') });
      expect(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '08:30' }))).toMatchObject({ start: z('2026-11-23T07:30'), end: z('2026-11-23T10:00') });
    });

    it('a custom start and end in Rome in summer and in a half-hour zone', () => {
      const summer = slotOf('2027-07-05', ['2027-07-05T07:00', '2027-07-05T10:00'], ['2027-07-05T08:00', '2027-07-05T09:00']);
      expect(bookingFor(summer, 'Europe/Rome', 'admin', untouched(summer, 'Europe/Rome', { start: '09:30', end: '10:15' }))).toMatchObject({
        start: z('2027-07-05T07:30'),
        end: z('2027-07-05T08:15'),
      });
      const kolkata = slotOf('2026-11-23', ['2026-11-23T03:30', '2026-11-23T05:30'], ['2026-11-23T03:30', '2026-11-23T04:30'], 'Asia/Kolkata');
      expect(bookingFor(kolkata, 'Asia/Kolkata', 'admin', untouched(kolkata, 'Asia/Kolkata', { start: '09:15', end: '10:45' }))).toMatchObject({
        start: z('2026-11-23T03:45'),
        end: z('2026-11-23T05:15'),
      });
    });

    it('an end at 24:00 is midnight at the end of the slot\'s day', () => {
      const slot = slotOf('2026-11-23', ['2026-11-23T19:00', '2026-11-23T23:00'], ['2026-11-23T22:00', '2026-11-23T23:00']);
      expect(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '23:30' }))).toMatchObject({ start: z('2026-11-23T22:30'), end: z('2026-11-23T23:00') });
    });

    it('an end not after the start is handed over as chosen, and the shared schema refuses it', () => {
      const slot = winter();
      for (const [start, end] of [['11:00', '10:00'], ['10:30', '10:30']] as const) {
        const body = bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start, end }));
        const parsed = BookBody.safeParse(body);
        expect(parsed.success).toBe(false);
        expect(parsed.error!.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([['end', 'end must be after start']]);
      }
      // And what is handed over when the times are in order passes it.
      expect(BookBody.safeParse(bookingFor(slot, 'Europe/Rome', 'admin', untouched(slot))).success).toBe(true);
    });

    it('the two slots at 02:00 of 2027-10-31, times not touched: each by its own instants', () => {
      const first = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T00:00', '2027-10-31T01:00']);
      const second = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T01:00', '2027-10-31T02:00']);
      expect(bookingFor(first, 'Europe/Rome', 'admin', untouched(first))).toMatchObject({ start: z('2027-10-31T00:00'), end: z('2027-10-31T01:00') });
      expect(bookingFor(second, 'Europe/Rome', 'admin', untouched(second))).toMatchObject({ start: z('2027-10-31T01:00'), end: z('2027-10-31T02:00') });
    });

    it('known limit: a custom time in the repeated hour is its earlier occurrence (R-TIME-03)', () => {
      const second = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T01:00', '2027-10-31T02:00']);
      // From the later 02:00 slot, 02:15–02:45 is sent as 02:15 +02:00 to 02:45 +02:00.
      expect(bookingFor(second, 'Europe/Rome', 'admin', untouched(second, 'Europe/Rome', { start: '02:15', end: '02:45' }))).toMatchObject({
        start: z('2027-10-31T00:15'),
        end: z('2027-10-31T00:45'),
      });
    });
  });
  describe('changeFor, a User (R-CHG-01, R-CHG-03)', () => {
    it('sends the slot\'s start and the note: no end, never a person', () => {
      const body = changeFor(winter(), 'Europe/Rome', 'user', fields({ note: 'First lesson' }));
      expect(body).toEqual({ start: z('2026-11-23T09:00'), note: 'First lesson' });
      expect(Object.keys(body).sort()).toEqual(['note', 'start']);
    });

    it('whatever else the form holds is not sent', () => {
      const body = changeFor(winter(), 'Europe/Rome', 'user', fields({ note: 'x', userId: BOB, start: '08:30', end: '12:00' }));
      expect(body).toEqual({ start: z('2026-11-23T09:00'), note: 'x' });
    });

    it('the note is always there, as the field holds it: untouched, edited, emptied', () => {
      const old = 'First lesson';
      expect(changeFor(winter(), 'Europe/Rome', 'user', fields({ note: old }))).toHaveProperty('note', old);
      expect(changeFor(winter(), 'Europe/Rome', 'user', fields({ note: 'Second lesson' }))).toHaveProperty('note', 'Second lesson');
      expect(changeFor(winter(), 'Europe/Rome', 'user', fields({ note: '' }))).toHaveProperty('note', '');
      expect(changeFor(winter(), 'Europe/Rome', 'user', fields({ note: '  \n ' }))).toHaveProperty('note', '  \n ');
    });

    it('the shared schema, which the service applies, trims the note and makes a blank one null, which clears it', () => {
      const parsed = (note: string) => ChangeBody.parse(changeFor(winter(), 'Europe/Rome', 'user', fields({ note })));
      expect(parsed('')).toEqual({ start: z('2026-11-23T09:00'), note: null });
      expect(parsed('  \n ')).toEqual({ start: z('2026-11-23T09:00'), note: null });
      expect(parsed('  Second lesson ')).toEqual({ start: z('2026-11-23T09:00'), note: 'Second lesson' });
    });

    it('each of the two slots at 02:00 of 2027-10-31 is its own instant', () => {
      const second = slotOf('2027-10-31', ['2027-10-30T23:00', '2027-10-31T03:00'], ['2027-10-31T01:00', '2027-10-31T02:00']);
      expect(changeFor(second, 'Europe/Rome', 'user', fields())).toEqual({ start: z('2027-10-31T01:00'), note: '' });
    });
  });

  describe('changeFor, the Administrator', () => {
    it('times not touched: the slot\'s own start and end, the note, and no person even when the form holds one', () => {
      const slot = winter();
      const body = changeFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { note: 'For Alice' }));
      expect(body).toEqual({ start: z('2026-11-23T09:00'), end: z('2026-11-23T10:00'), note: 'For Alice' });
      expect(body).not.toHaveProperty('userId');
    });

    it('a custom start and end in Rome in winter: 10:15–10:45 local', () => {
      const slot = winter();
      expect(changeFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '10:15', end: '10:45' }))).toEqual({
        start: z('2026-11-23T09:15'),
        end: z('2026-11-23T09:45'),
        note: '',
      });
    });

    it('a custom start and end in Rome in summer and in a half-hour zone', () => {
      const summer = slotOf('2027-07-05', ['2027-07-05T07:00', '2027-07-05T10:00'], ['2027-07-05T08:00', '2027-07-05T09:00']);
      expect(changeFor(summer, 'Europe/Rome', 'admin', untouched(summer, 'Europe/Rome', { start: '09:30', end: '10:15', note: 'n' }))).toEqual({
        start: z('2027-07-05T07:30'),
        end: z('2027-07-05T08:15'),
        note: 'n',
      });
      const kolkata = slotOf('2026-11-23', ['2026-11-23T03:30', '2026-11-23T05:30'], ['2026-11-23T03:30', '2026-11-23T04:30'], 'Asia/Kolkata');
      expect(changeFor(kolkata, 'Asia/Kolkata', 'admin', untouched(kolkata, 'Asia/Kolkata', { start: '09:15', end: '10:45' }))).toEqual({
        start: z('2026-11-23T03:45'),
        end: z('2026-11-23T05:15'),
        note: '',
      });
    });

    it('only one of the two changed: both are taken from the form', () => {
      const slot = winter();
      expect(changeFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { end: '12:00' }))).toMatchObject({ start: z('2026-11-23T09:00'), end: z('2026-11-23T11:00') });
    });

    it('the note untouched, edited and emptied: the key is always there', () => {
      const slot = winter();
      for (const note of ['First lesson', 'Second lesson', '']) {
        expect(changeFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { note }))).toHaveProperty('note', note);
      }
    });

    it('an end not after the start is handed over as chosen, and the shared schema refuses it', () => {
      const slot = winter();
      const parsed = ChangeBody.safeParse(changeFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '11:00', end: '10:00' })));
      expect(parsed.success).toBe(false);
      expect(parsed.error!.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([['end', 'end must be after start']]);
      expect(ChangeBody.safeParse(changeFor(slot, 'Europe/Rome', 'admin', untouched(slot))).success).toBe(true);
    });

    it('what is handed over never fails the schema for a key it does not know', () => {
      const slot = winter();
      const body = changeFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { userId: BOB }));
      expect(ChangeBody.safeParse(body).success).toBe(true);
    });
  });
  describe('over the capacity: overbook (R-BOOK-13)', () => {
    it('the Administrator\'s "Book anyway" sends overbook: true with the same booking; otherwise the key is not there', () => {
      const slot = winter();
      const asked = untouched(slot, 'Europe/Rome', { note: 'Extra' });
      const forced = bookingFor(slot, 'Europe/Rome', 'admin', asked, true);
      expect(forced).toEqual({ ...bookingFor(slot, 'Europe/Rome', 'admin', asked), overbook: true });
      expect(BookBody.safeParse(forced).success).toBe(true);
      expect(bookingFor(slot, 'Europe/Rome', 'admin', asked, false)).not.toHaveProperty('overbook');
      expect(bookingFor(slot, 'Europe/Rome', 'admin', asked)).not.toHaveProperty('overbook');
    });

    it('"Change anyway" the same, with the change\'s own body', () => {
      const slot = winter();
      const forced = changeFor(slot, 'Europe/Rome', 'admin', untouched(slot, 'Europe/Rome', { start: '10:15' }), true);
      expect(forced).toEqual({ start: z('2026-11-23T09:15'), end: z('2026-11-23T10:00'), note: '', overbook: true });
      expect(ChangeBody.safeParse(forced).success).toBe(true);
      expect(changeFor(slot, 'Europe/Rome', 'admin', untouched(slot))).not.toHaveProperty('overbook');
    });
  });

  describe('what the dialog says when the server refuses (R-BOOK-07, R-BOOK-12, R-BOOK-13, R-CHG-01)', () => {
    // Monday 23 November 2026 in Rome: the slot 09:00–10:00 local, in a window 08:30–12:00.
    const nine = () => slotOf('2026-11-23', ['2026-11-23T07:30', '2026-11-23T11:00'], ['2026-11-23T08:00', '2026-11-23T09:00']);
    // alice's own 09:15–10:00 local, as in docs/SHARED_CALENDAR_SPEC.md AC-15; bob's 10:00–11:00, which only touches the slot.
    const ALICES = appointment({ appointmentId: 'appt-alice', start: z('2026-11-23T08:15'), end: z('2026-11-23T09:00'), date: '2026-11-23' });
    const BOBS = appointment({ appointmentId: 'appt-bob', start: z('2026-11-23T09:00'), end: z('2026-11-23T10:00'), date: '2026-11-23', user: person('bob'), typeId: POOL, typeName: 'Swimming Pool' });
    // An appointment being moved: a User's own carries no identifier, the Administrator's carries its person's.
    const moving = (appointmentId: string, who: string, userId: string | null = null): Moving => ({ appointmentId, when: 'Mon 23 Nov, 11:00–12:00', what: 'Mon 23 Nov, 11:00–12:00 · Studio', who, userId, note: '' });
    const asked = (over: Partial<Asked> = {}): Asked => {
      const slot = nine();
      return { slot, zone: 'Europe/Rome', fields: untouched(slot), moving: null, ...over };
    };
    const USERS = 'You already have an appointment at this time. To move it, change that appointment instead.';
    const ADMINS = 'This User already has an appointment at this time.';

    describe('user_busy names the appointment in the way, or says it plainly; nothing is offered', () => {
      it('a User booking over her own appointment: its time and its type, and to open it', () => {
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', asked(), 'user', [ALICES])).toEqual({
          text: 'You already have an appointment at this time (09:15–10:00 · Studio); open it to change it.',
          offer: false,
        });
      });

      it('the Administrator booking for alice over hers: her name, its time and its type', () => {
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', asked(), 'admin', [BOBS, ALICES])).toEqual({ text: 'alice already has an appointment at this time (09:15–10:00 · Studio).', offer: false });
      });

      it('none found in the week shown: the sentences without the appointment, the User\'s and the Administrator\'s', () => {
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', asked(), 'user', [])).toEqual({ text: USERS, offer: false });
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', asked(), 'admin', [])).toEqual({ text: ADMINS, offer: false });
      });

      it('the Administrator booking for bob: alice\'s appointment is not his, so none is found', () => {
        const forBob = asked({ fields: untouched(nine(), 'Europe/Rome', { userId: BOB }) });
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', forBob, 'admin', [ALICES])).toEqual({ text: ADMINS, offer: false });
      });

      it('a change leaves the appointment being moved out: alone in the way, none is found; another one is', () => {
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', asked({ moving: moving('appt-alice', 'You') }), 'user', [ALICES])).toEqual({ text: USERS, offer: false });
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', asked({ moving: moving('appt-other', 'You') }), 'user', [ALICES]).text).toBe(
          'You already have an appointment at this time (09:15–10:00 · Studio); open it to change it.',
        );
      });

      it('the Administrator\'s change: the User is the moved appointment\'s, not the one the form holds', () => {
        const change = asked({ moving: moving('appt-other', 'alice', ALICE), fields: untouched(nine(), 'Europe/Rome', { userId: '' }) });
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', change, 'admin', [ALICES]).text).toBe('alice already has an appointment at this time (09:15–10:00 · Studio).');
      });

      it('the Administrator\'s change of a former user\'s appointment: no appointment is that person\'s, so none is found', () => {
        const gone = appointment({ appointmentId: 'appt-gone', start: z('2026-11-23T08:15'), end: z('2026-11-23T09:00'), date: '2026-11-23', user: null });
        const change = asked({ moving: moving('appt-other', 'Former user'), fields: untouched(nine(), 'Europe/Rome', { userId: '' }) });
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', change, 'admin', [ALICES, gone])).toEqual({ text: ADMINS, offer: false });
      });

      it('the name in the sentence is the first and the last name of the appointment\'s person', () => {
        const rossi = appointment({ appointmentId: 'appt-rossi', start: z('2026-11-23T08:15'), end: z('2026-11-23T09:00'), date: '2026-11-23', user: { userId: ALICE, givenName: 'Alice', familyName: 'Rossi' } });
        expect(refusalOf(PAGE_TEXTS_EN, 'user_busy', asked(), 'admin', [rossi]).text).toBe('Alice Rossi already has an appointment at this time (09:15–10:00 · Studio).');
      });
    });

    describe('inTheWay', () => {
      it('the Administrator\'s own times: 10:00–10:15 local only touches alice\'s, 09:45–10:15 overlaps it', () => {
        const slot = nine();
        expect(inTheWay([ALICES], 'admin', asked({ fields: untouched(slot, 'Europe/Rome', { start: '10:00', end: '10:15' }) }))).toBeNull();
        expect(inTheWay([ALICES], 'admin', asked({ fields: untouched(slot, 'Europe/Rome', { start: '09:45', end: '10:15' }) }))).toBe(ALICES);
      });

      it('an appointment that touches the slot is not in the way; of several in the way, the earliest', () => {
        const forBob = asked({ fields: untouched(nine(), 'Europe/Rome', { userId: BOB }) });
        expect(inTheWay([BOBS], 'admin', forBob)).toBeNull();
        const early = appointment({ appointmentId: 'appt-early', start: z('2026-11-23T07:30'), end: z('2026-11-23T08:30'), date: '2026-11-23' });
        expect(inTheWay([ALICES, early], 'user', asked())).toBe(early);
      });

      it('a User\'s slot ends where the slot ends: the server takes the end as the slot\'s', () => {
        const late = appointment({ appointmentId: 'appt-late', start: z('2026-11-23T08:59'), end: z('2026-11-23T09:30'), date: '2026-11-23' });
        expect(inTheWay([late], 'user', asked())).toBe(late);
      });
    });

    describe('slot_taken: the Administrator is offered to go over the capacity; a User is not', () => {
      it('the Administrator, booking or changing: the time is full, and the offer', () => {
        expect(refusalOf(PAGE_TEXTS_EN, 'slot_taken', asked(), 'admin', [])).toEqual({ text: PAGE_TEXTS_EN.week.fullForAdmin, offer: true });
        expect(refusalOf(PAGE_TEXTS_EN, 'slot_taken', asked({ moving: moving('appt-alice', 'alice', ALICE) }), 'admin', [])).toEqual({ text: PAGE_TEXTS_EN.week.fullForAdmin, offer: true });
        expect(PAGE_TEXTS_EN.week.fullForAdmin).toBe('This time is full: there is no place left.');
      });

      it('a User: the sentence of every page, with the week read again, and no offer', () => {
        expect(refusalOf(PAGE_TEXTS_EN, 'slot_taken', asked(), 'user', [ALICES])).toEqual({
          text: 'This time is full: there is no place left. The calendar has been refreshed: please choose another time.',
          offer: false,
        });
      });
    });

    it('every other reason is failureText\'s, with what was attempted', () => {
      expect(refusalOf(PAGE_TEXTS_EN, 'cancellation_notice_too_short', asked({ moving: moving('appt-alice', 'You') }), 'user', [])).toEqual({ text: 'It is too late to change this appointment.', offer: false });
      expect(refusalOf(PAGE_TEXTS_EN, 'booking_in_past', asked(), 'admin', [ALICES])).toEqual({ text: 'This time has already passed. Please choose a later one.', offer: false });
    });
  });
});
