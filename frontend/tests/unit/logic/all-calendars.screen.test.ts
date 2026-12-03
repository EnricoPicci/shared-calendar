import type { CalendarSummary } from '@shared-calendar/shared';
import { ReplaySubject, Subject } from 'rxjs';
import { allCalendarRows } from '../../../src/logic/all-calendars.model';
import {
  AllCalendarsScreen,
  type AllCalendarsCalls,
  type AllCalendarsState,
  type CreateOutcome,
  type DeleteOutcome,
  type RenameOutcome,
  type ResendOutcome,
} from '../../../src/logic/all-calendars.screen';
import type { ListCalendarsResult } from '../../../src/services/calendars.types';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { useFarBrowserZone } from './zone';

// A fake CalendarsService: five result streams that replay their last value, as the real ones do,
// and five spies. No network, no DOM.

const UNREACHABLE = 'The server cannot be reached. Check the connection and try again.';
const NAME_RULE = "A calendar's name has 1 to 60 characters, on one line.";
const EMAIL_RULE = PAGE_TEXTS_EN.profile.email(254);
const words = PAGE_TEXTS_EN.all;
const START: AllCalendarsState = { loading: false, unread: null, rows: null, empty: null, fields: { name: '', email: '' }, refusals: { name: null, email: null }, look: null, rename: null, remove: null };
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
const GOING = calendar('calendar-3', 'Studio Vecchio', { state: 'deleting' });
const ALL = [ADA, NEW, GOING];
const ROWS = allCalendarRows(PAGE_TEXTS_EN, ALL);
const [ADA_ROW, NEW_ROW, GOING_ROW] = ROWS as [(typeof ROWS)[number], (typeof ROWS)[number], (typeof ROWS)[number]];
const CREATE_LOOK = { question: words.createQuestion('Studio Sala', 'sala@example.com'), sending: false, answer: null, failure: null };
const RESEND_LOOK = { question: words.resendQuestion('Studio Nuovo', 'nuova@example.com'), sending: false, answer: null, failure: null };

function screenOf() {
  const listCalendarsResult$ = new ReplaySubject<ListCalendarsResult>(1);
  const createCalendarResult$ = new ReplaySubject<CreateOutcome>(1);
  const resendAdministratorResult$ = new ReplaySubject<ResendOutcome>(1);
  const renameCalendarResult$ = new ReplaySubject<RenameOutcome>(1);
  const deleteCalendarResult$ = new ReplaySubject<DeleteOutcome>(1);
  const again$ = new Subject<void>();
  const listCalendars = vi.fn<AllCalendarsCalls['listCalendars']>();
  const createCalendar = vi.fn<AllCalendarsCalls['createCalendar']>();
  const renameCalendar = vi.fn<AllCalendarsCalls['renameCalendar']>();
  const deleteCalendar = vi.fn<AllCalendarsCalls['deleteCalendar']>();
  const resendAdministratorInvitation = vi.fn<AllCalendarsCalls['resendAdministratorInvitation']>();
  const screen = new AllCalendarsScreen(
    {
      listCalendars,
      createCalendar,
      renameCalendar,
      deleteCalendar,
      resendAdministratorInvitation,
      listCalendarsResult$: listCalendarsResult$.asObservable(),
      createCalendarResult$: createCalendarResult$.asObservable(),
      resendAdministratorResult$: resendAdministratorResult$.asObservable(),
      renameCalendarResult$: renameCalendarResult$.asObservable(),
      deleteCalendarResult$: deleteCalendarResult$.asObservable(),
    },
    again$,
    PAGE_TEXTS_EN,
  );
  const states: AllCalendarsState[] = [];
  screen.all$.subscribe((s) => states.push(s)); // the view subscribes first
  const read = (calendars: CalendarSummary[] = ALL) => listCalendarsResult$.next({ status: 'success', calendars });
  const unread = () => listCalendarsResult$.next({ status: 'failure', reason: 'network', message: 'for a developer' });
  const shown = (calendars: CalendarSummary[] = ALL) => {
    const started = screen.start();
    read(calendars);
    return started;
  };
  return {
    screen,
    streams: [listCalendarsResult$, createCalendarResult$, resendAdministratorResult$, renameCalendarResult$, deleteCalendarResult$, again$],
    createCalendarResult$,
    resendAdministratorResult$,
    renameCalendarResult$,
    deleteCalendarResult$,
    again$,
    listCalendars,
    createCalendar,
    renameCalendar,
    deleteCalendar,
    resendAdministratorInvitation,
    states,
    read,
    unread,
    shown,
    last: () => states.at(-1)!,
  };
}

describe('AllCalendarsScreen', () => {
  useFarBrowserZone();

  it('before start(): nothing read, no stream heard, nothing done', () => {
    const { screen, streams, listCalendars, createCalendar, renameCalendar, deleteCalendar, resendAdministratorInvitation, states } = screenOf();
    screen.retry();
    screen.typed('', '');
    screen.create('Studio Sala', 'sala@example.com');
    screen.resend(NEW_ROW);
    screen.confirm();
    screen.closeLook();
    screen.askRename(ADA_ROW);
    screen.rename('Studio');
    screen.closeRename();
    screen.askDelete(ADA_ROW);
    screen.confirmDelete('Studio Ada');
    screen.closeDelete();
    expect([listCalendars, createCalendar, renameCalendar, deleteCalendar, resendAdministratorInvitation].map((spy) => spy.mock.calls.length)).toEqual([0, 0, 0, 0, 0]);
    expect(streams.map((stream) => stream.observed)).toEqual([false, false, false, false, false, false]);
    expect(states).toEqual([START]);
  });

  describe('reading', () => {
    it('start() reads, once, and says it is loading; the list arrives as rows', () => {
      const { screen, listCalendars, read, last } = screenOf();
      screen.start();
      expect(listCalendars).toHaveBeenCalledTimes(1);
      expect(last()).toEqual({ ...START, loading: true });
      read();
      expect(last()).toEqual({ ...START, rows: ROWS });
    });

    it('no calendar: the sentence of an empty list', () => {
      const { shown, last } = screenOf();
      shown([]);
      expect(last()).toEqual({ ...START, rows: [], empty: 'There are no calendars yet.' });
    });

    it('a failed read: why, in plain words, and no list; retry() reads again', () => {
      const { screen, listCalendars, shown, unread, read, last } = screenOf();
      shown();
      screen.retry();
      unread();
      expect(last()).toEqual({ ...START, unread: UNREACHABLE });
      expect(JSON.stringify(last())).not.toContain('for a developer');
      screen.retry();
      expect(last().loading).toBe(true);
      read();
      expect(last()).toEqual({ ...START, rows: ROWS });
      expect(listCalendars).toHaveBeenCalledTimes(3);
    });

    it('the same list read again keeps the same rows; another list brings other rows', () => {
      const { shown, again$, read, listCalendars, last } = screenOf();
      shown();
      const first = last().rows;
      again$.next();
      expect(listCalendars).toHaveBeenCalledTimes(2);
      read([...ALL]);
      expect(last().rows).toBe(first);
      read([ADA]);
      expect(last().rows).toEqual([ADA_ROW]);
    });

    it('a result that came before start() is not heard, of any stream', () => {
      const { screen, read, createCalendarResult$, resendAdministratorResult$, renameCalendarResult$, deleteCalendarResult$, listCalendars, last } = screenOf();
      read();
      createCalendarResult$.next({ status: 'success' });
      resendAdministratorResult$.next({ status: 'success' });
      renameCalendarResult$.next({ status: 'success' });
      deleteCalendarResult$.next({ status: 'success' });
      screen.start();
      expect(last()).toEqual({ ...START, loading: true });
      expect(listCalendars).toHaveBeenCalledTimes(1);
    });

    it('the end of the subscription forgets everything and hears nothing more', () => {
      const { screen, shown, streams, again$, listCalendars, last } = screenOf();
      const started = shown();
      screen.create('Studio Sala', 'sala@example.com');
      screen.askRename(ADA_ROW);
      screen.askDelete(ADA_ROW);
      started.unsubscribe();
      expect(last()).toEqual(START);
      expect(streams.map((stream) => stream.observed)).toEqual([false, false, false, false, false, false]);
      again$.next();
      screen.confirm();
      screen.rename('Studio');
      screen.confirmDelete('Studio Ada');
      expect(listCalendars).toHaveBeenCalledTimes(1);
      expect(last()).toEqual(START);
    });
  });

  describe('a new calendar', () => {
    it('a field that does not follow its rule is said under it and nothing opens; typing checks a refused field again, and leaves one that was not refused', () => {
      const { screen, shown, last } = screenOf();
      shown();
      screen.typed('', ''); // nothing was refused: nothing to say
      expect(last().refusals).toEqual({ name: null, email: null });
      screen.create('', 'sala');
      expect(last().refusals).toEqual({ name: NAME_RULE, email: EMAIL_RULE });
      expect(last().look).toBeNull();
      screen.typed('Studio Sala', 'sala');
      expect(last().refusals).toEqual({ name: null, email: EMAIL_RULE });
      screen.typed('', 'sala@example.com'); // the name was no longer refused: it is not said again
      expect(last().refusals).toEqual({ name: null, email: null });
      screen.create('Studio Sala', '');
      expect(last().refusals).toEqual({ name: null, email: EMAIL_RULE });
      screen.typed('', '');
      expect(last().refusals).toEqual({ name: null, email: EMAIL_RULE });
    });

    it('"New calendar" opens the last look with the name trimmed and the address in lower case; "Confirm" creates it, once', () => {
      const { screen, shown, createCalendar, last } = screenOf();
      shown();
      screen.create('  Studio Sala ', ' Sala@Example.com ');
      expect(last().look).toEqual(CREATE_LOOK);
      expect(createCalendar).not.toHaveBeenCalled();
      screen.confirm();
      screen.confirm();
      expect(last().look).toEqual({ ...CREATE_LOOK, sending: true });
      expect(createCalendar.mock.calls).toEqual([['Studio Sala', 'sala@example.com']]);
    });

    it('created: the dialog says so, the form is emptied and the list read again; "Confirm" then does nothing', () => {
      const { screen, shown, createCalendarResult$, createCalendar, listCalendars, last } = screenOf();
      shown();
      const typed = last().fields;
      screen.create('Studio Sala', 'sala@example.com');
      screen.confirm();
      createCalendarResult$.next({ status: 'success' });
      expect(last().look).toEqual({ ...CREATE_LOOK, answer: words.createdAnswer('Studio Sala', 'sala@example.com') });
      expect(last().fields).toEqual({ name: '', email: '' });
      expect(last().fields).not.toBe(typed);
      expect(listCalendars).toHaveBeenCalledTimes(2);
      screen.confirm();
      expect(createCalendar).toHaveBeenCalledTimes(1);
      screen.closeLook();
      expect(last().look).toBeNull();
    });

    it.each([
      ['calendar_name_taken', PAGE_TEXTS_EN.failures.reasons.calendar_name_taken],
      ['administrator_not_allowed', PAGE_TEXTS_EN.failures.reasons.administrator_not_allowed],
      ['mail_unavailable', PAGE_TEXTS_EN.failures.reasons.mail_unavailable],
      ['internal_error', words.createFailed],
    ] as const)('refused with %s: its sentence in the dialog, which stays open; what was typed stays, and the list is read again', (reason, sentence) => {
      const { screen, shown, createCalendarResult$, listCalendars, last } = screenOf();
      shown();
      const typed = last().fields;
      screen.create('Studio Sala', 'sala@example.com');
      screen.confirm();
      createCalendarResult$.next({ status: 'failure', reason });
      expect(last().look).toEqual({ ...CREATE_LOOK, failure: sentence });
      expect(last().fields).toBe(typed);
      expect(listCalendars).toHaveBeenCalledTimes(2);
      // "Confirm" again tries again, and the failure goes.
      screen.confirm();
      expect(last().look).toEqual({ ...CREATE_LOOK, sending: true });
    });

    it('the dialog closed before the answer: the creation goes on, the list is read again, and the dialog stays closed', () => {
      const { screen, shown, createCalendarResult$, listCalendars, last } = screenOf();
      shown();
      screen.create('Studio Sala', 'sala@example.com');
      screen.confirm();
      screen.closeLook();
      createCalendarResult$.next({ status: 'success' });
      expect(last().look).toBeNull();
      expect(listCalendars).toHaveBeenCalledTimes(2);
    });
  });

  describe('the Administrator\'s invitation again', () => {
    it('"Send again" on a row whose invitation waits opens the last look; on any other row nothing', () => {
      const { screen, shown, last } = screenOf();
      shown();
      screen.resend(ADA_ROW);
      screen.resend(GOING_ROW);
      expect(last().look).toBeNull();
      screen.resend(NEW_ROW);
      expect(last().look).toEqual(RESEND_LOOK);
    });

    it('"Confirm" sends it again; sent: the dialog says where, and the list is read again', () => {
      const { screen, shown, resendAdministratorInvitation, resendAdministratorResult$, createCalendar, listCalendars, last } = screenOf();
      shown();
      screen.resend(NEW_ROW);
      screen.confirm();
      expect(resendAdministratorInvitation.mock.calls).toEqual([['calendar-2']]);
      expect(createCalendar).not.toHaveBeenCalled();
      resendAdministratorResult$.next({ status: 'success' });
      expect(last().look).toEqual({ ...RESEND_LOOK, answer: words.resentAnswer('nuova@example.com') });
      expect(listCalendars).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['not_pending', PAGE_TEXTS_EN.failures.reasons.not_pending],
      ['invitation_limit_reached', PAGE_TEXTS_EN.failures.reasons.invitation_limit_reached],
      ['user_not_found', PAGE_TEXTS_EN.failures.reasons.user_not_found],
      ['internal_error', PAGE_TEXTS_EN.failures.reasons.internal_error],
    ] as const)('refused with %s: its sentence in the dialog', (reason, sentence) => {
      const { screen, shown, resendAdministratorResult$, last } = screenOf();
      shown();
      screen.resend(NEW_ROW);
      screen.confirm();
      resendAdministratorResult$.next({ status: 'failure', reason });
      expect(last().look).toEqual({ ...RESEND_LOOK, failure: sentence });
    });

    it('the result of the call that was not sent from the open dialog is not shown in it', () => {
      const { screen, shown, createCalendarResult$, resendAdministratorResult$, last } = screenOf();
      shown();
      screen.resend(NEW_ROW);
      screen.confirm();
      createCalendarResult$.next({ status: 'success' }); // a creation sent from an earlier opening
      expect(last().look).toEqual({ ...RESEND_LOOK, sending: true });
      resendAdministratorResult$.next({ status: 'success' });
      expect(last().look!.answer).toBe(words.resentAnswer('nuova@example.com'));
    });
  });

  describe('a rename', () => {
    const OPEN = { name: 'Studio Ada', saving: false, refusal: null, failure: null };

    it('"Rename" opens the dialog with the calendar\'s name; not for a calendar being deleted', () => {
      const { screen, shown, last } = screenOf();
      shown();
      screen.askRename(GOING_ROW);
      expect(last().rename).toBeNull();
      screen.askRename(ADA_ROW);
      expect(last().rename).toEqual(OPEN);
    });

    it('a name that does not follow its rule is said and nothing is sent; a right one is sent, trimmed, once', () => {
      const { screen, shown, renameCalendar, last } = screenOf();
      shown();
      screen.askRename(ADA_ROW);
      screen.rename(' ');
      expect(last().rename).toEqual({ ...OPEN, refusal: NAME_RULE });
      expect(renameCalendar).not.toHaveBeenCalled();
      screen.rename(' Studio Ada Due ');
      screen.rename('Studio Tre');
      expect(last().rename).toEqual({ ...OPEN, saving: true });
      expect(renameCalendar.mock.calls).toEqual([['calendar-1', 'Studio Ada Due']]);
    });

    it('renamed: the dialog closes and the list is read again', () => {
      const { screen, shown, renameCalendarResult$, listCalendars, last } = screenOf();
      shown();
      screen.askRename(ADA_ROW);
      screen.rename('Studio Ada Due');
      renameCalendarResult$.next({ status: 'success' });
      expect(last().rename).toBeNull();
      expect(listCalendars).toHaveBeenCalledTimes(2);
    });

    it('refused: why, in the dialog, which stays open; "Cancel" closes it', () => {
      const { screen, shown, renameCalendarResult$, listCalendars, last } = screenOf();
      shown();
      screen.askRename(ADA_ROW);
      screen.rename('Studio Nuovo');
      renameCalendarResult$.next({ status: 'failure', reason: 'calendar_name_taken' });
      expect(last().rename).toEqual({ ...OPEN, failure: PAGE_TEXTS_EN.failures.reasons.calendar_name_taken });
      expect(listCalendars).toHaveBeenCalledTimes(2);
      screen.closeRename();
      expect(last().rename).toBeNull();
    });

    it('a result that was not asked from the open dialog, or that comes after it closed, only reads the list again', () => {
      const { screen, shown, renameCalendarResult$, listCalendars, last } = screenOf();
      shown();
      screen.askRename(ADA_ROW);
      renameCalendarResult$.next({ status: 'failure', reason: 'network' });
      expect(last().rename).toEqual(OPEN);
      screen.rename('Studio Ada Due');
      screen.closeRename();
      renameCalendarResult$.next({ status: 'failure', reason: 'network' });
      expect(last().rename).toBeNull();
      expect(listCalendars).toHaveBeenCalledTimes(3);
    });
  });

  describe('a deletion', () => {
    const ASKING = { question: words.deleteQuestion('Studio Ada'), deleting: false, failure: null };

    it('"Delete" opens the dialog with what the deletion does: the Users are not told, a last backup is e-mailed', () => {
      const { screen, shown, last } = screenOf();
      shown();
      screen.askDelete(ADA_ROW);
      expect(last().remove).toEqual(ASKING);
      expect(ASKING.question).toContain('Its Users are not told.');
      expect(ASKING.question).toContain('A last backup of its appointments is e-mailed');
    });

    it('"Delete again" on a calendar being deleted asks to start its deletion again, and sends the same call', () => {
      const { screen, shown, deleteCalendar, last } = screenOf();
      shown();
      screen.askDelete(GOING_ROW);
      expect(last().remove).toEqual({ question: words.deleteAgainQuestion('Studio Vecchio'), deleting: false, failure: null });
      screen.confirmDelete('Studio Vecchio');
      expect(deleteCalendar.mock.calls).toEqual([['calendar-3', 'Studio Vecchio']]);
    });

    it('no name typed: said as a wrong name is, and nothing is sent; a name typed is sent as typed, trimmed, once', () => {
      const { screen, shown, deleteCalendar, last } = screenOf();
      shown();
      screen.askDelete(ADA_ROW);
      screen.confirmDelete('  ');
      expect(last().remove).toEqual({ ...ASKING, failure: PAGE_TEXTS_EN.failures.reasons.name_mismatch });
      expect(deleteCalendar).not.toHaveBeenCalled();
      screen.confirmDelete(' studio ada ');
      screen.confirmDelete('studio ada');
      expect(last().remove).toEqual({ ...ASKING, deleting: true });
      expect(deleteCalendar.mock.calls).toEqual([['calendar-1', 'studio ada']]);
    });

    it('started: the dialog closes and the list is read again', () => {
      const { screen, shown, deleteCalendarResult$, listCalendars, last } = screenOf();
      shown();
      screen.askDelete(ADA_ROW);
      screen.confirmDelete('Studio Ada');
      deleteCalendarResult$.next({ status: 'success' });
      expect(last().remove).toBeNull();
      expect(listCalendars).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['name_mismatch', PAGE_TEXTS_EN.failures.reasons.name_mismatch],
      ['mail_unavailable', PAGE_TEXTS_EN.failures.reasons.mail_unavailable],
      ['calendar_not_found', PAGE_TEXTS_EN.failures.reasons.calendar_not_found],
    ] as const)('refused with %s: its sentence in the dialog, which stays open; "Keep" closes it', (reason, sentence) => {
      const { screen, shown, deleteCalendarResult$, last } = screenOf();
      shown();
      screen.askDelete(ADA_ROW);
      screen.confirmDelete('Studio');
      deleteCalendarResult$.next({ status: 'failure', reason });
      expect(last().remove).toEqual({ ...ASKING, failure: sentence });
      screen.closeDelete();
      expect(last().remove).toBeNull();
    });

    it('a result that was not asked from the open dialog, or that comes after it closed, only reads the list again', () => {
      const { screen, shown, deleteCalendarResult$, listCalendars, last } = screenOf();
      shown();
      screen.askDelete(ADA_ROW);
      deleteCalendarResult$.next({ status: 'success' });
      expect(last().remove).toEqual(ASKING);
      screen.confirmDelete('Studio Ada');
      screen.closeDelete();
      deleteCalendarResult$.next({ status: 'success' });
      expect(last().remove).toBeNull();
      expect(listCalendars).toHaveBeenCalledTimes(3);
    });
  });
});
