import type { CalendarSummary } from '@shared-calendar/shared';
import { allCalendarRows, calendarNameFor } from '../../../src/logic/all-calendars.model';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { PAGE_TEXTS_IT } from '../../../src/texts/texts.it';
import { useFarBrowserZone } from './zone';

// The calendars as GET /calendars answers them: one whose Administrator accepted, one whose
// invitation waits, one who declined, and one being deleted whose Administrator's link is gone.
const calendar = (calendarId: string, name: string, over: Partial<CalendarSummary> = {}): CalendarSummary => ({
  calendarId,
  name,
  state: 'active',
  createdAt: '2026-11-01T09:00:00.000Z',
  administrator: { email: 'ada@example.com', status: 'accepted' },
  userCount: 2,
  assistant: { ownKey: false, globalKeyAllowed: true },
  ...over,
});
const ADA = calendar('calendar-1', 'Studio Ada');
const NEW = calendar('calendar-2', 'Studio Nuovo', { administrator: { email: 'nuova@example.com', status: 'pending' }, userCount: 0 });
const DECLINED = calendar('calendar-3', 'Studio Rifiutato', { administrator: { email: 'no@example.com', status: 'declined' }, userCount: 1 });
const GOING = calendar('calendar-4', 'Studio Vecchio', { state: 'deleting', administrator: { email: '', status: 'declined' }, userCount: 0 });
const HALF = calendar('calendar-5', 'Studio A Metà', { state: 'deleting', administrator: { email: 'meta@example.com', status: 'pending' } });

describe('allCalendarRows', () => {
  useFarBrowserZone();
  const words = PAGE_TEXTS_EN.all;

  it('a calendar whose Administrator accepted: its words, a way in, a rename and a deletion, no "Send again"', () => {
    expect(allCalendarRows(PAGE_TEXTS_EN, [ADA])).toEqual([
      {
        calendarId: 'calendar-1',
        name: 'Studio Ada',
        email: 'ada@example.com',
        deleting: false,
        administratorText: 'Administrator: ada@example.com (accepted)',
        usersText: '2 users',
        keysText: "Assistant: the platform's key",
        statusText: '',
        openLabel: 'Open Studio Ada',
        resendLabel: null,
        renameLabel: 'Rename Studio Ada',
        deleteLabel: 'Delete Studio Ada',
      },
    ]);
  });

  it('"Send again" only while the Administrator\'s invitation waits; one User is said in the singular', () => {
    const rows = allCalendarRows(PAGE_TEXTS_EN, [ADA, NEW, DECLINED]);
    expect(rows.map((row) => row.resendLabel)).toEqual([null, words.resendLabel('Studio Nuovo'), null]);
    expect(rows.map((row) => [row.administratorText, row.usersText])).toEqual([
      ['Administrator: ada@example.com (accepted)', '2 users'],
      ['Administrator: nuova@example.com (invited)', '0 users'],
      ['Administrator: no@example.com (declined)', '1 user'],
    ]);
  });

  it('a calendar being deleted says so and offers its deletion again, nothing else, whatever its Administrator\'s state; one with no Administrator left says that', () => {
    const rows = allCalendarRows(PAGE_TEXTS_EN, [GOING, HALF]);
    expect(rows.map((row) => [row.deleting, row.statusText, row.openLabel, row.resendLabel, row.renameLabel, row.deleteLabel])).toEqual([
      [true, 'being deleted', null, null, null, 'Start the deletion of Studio Vecchio again'],
      [true, 'being deleted', null, null, null, 'Start the deletion of Studio A Metà again'],
    ]);
    expect(rows.map((row) => [row.administratorText, row.email])).toEqual([
      ['No Administrator', ''],
      ['Administrator: meta@example.com (invited)', 'meta@example.com'],
    ]);
  });

  it('the rows are in the order given, and in the words of the language handed in', () => {
    expect(allCalendarRows(PAGE_TEXTS_IT, [NEW, ADA]).map((row) => [row.name, row.administratorText, row.usersText])).toEqual([
      ['Studio Nuovo', 'Amministratore: nuova@example.com (invito in attesa)', '0 utenti'],
      ['Studio Ada', 'Amministratore: ada@example.com (ha accettato)', '2 utenti'],
    ]);
    expect(PAGE_TEXTS_IT.all.users(1)).toBe('1 utente');
  });

  it('which keys the assistant answers with, one of four, in the words of the language', () => {
    const keyed = (ownKey: boolean, globalKeyAllowed: boolean) => calendar('calendar-6', 'Studio Chiavi', { assistant: { ownKey, globalKeyAllowed } });
    const four = [keyed(true, false), keyed(true, true), keyed(false, true), keyed(false, false)];
    expect(allCalendarRows(PAGE_TEXTS_EN, four).map((row) => row.keysText)).toEqual(['Assistant: own key', "Assistant: own key, then the platform's", "Assistant: the platform's key", 'Assistant: off']);
    expect(allCalendarRows(PAGE_TEXTS_IT, four).map((row) => row.keysText)).toEqual([
      'Assistente: chiave propria',
      'Assistente: chiave propria, poi della piattaforma',
      'Assistente: chiave della piattaforma',
      'Assistente: spento',
    ]);
  });
});

describe('calendarNameFor', () => {
  it('a name is trimmed; an empty one, one too long and one on two lines are refused in the words of the rule, with its longest', () => {
    expect(calendarNameFor(PAGE_TEXTS_EN.all, '  Studio Ada ')).toEqual({ name: 'Studio Ada' });
    expect(calendarNameFor(PAGE_TEXTS_EN.all, 'x'.repeat(60))).toEqual({ name: 'x'.repeat(60) });
    const refusal = { refusal: "A calendar's name has 1 to 60 characters, on one line." };
    for (const wrong of ['', '   ', 'x'.repeat(61), 'Studio\nAda']) expect(calendarNameFor(PAGE_TEXTS_EN.all, wrong), JSON.stringify(wrong)).toEqual(refusal);
  });
});
