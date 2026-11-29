import type { PersonResponse } from '@shared-calendar/shared';
import { ReplaySubject, Subject } from 'rxjs';
import { calendarLists } from '../../../src/logic/calendars.model';
import { CalendarsScreen, type AnswerOutcome, type CalendarsCalls, type CalendarsState, type LeaveOutcome } from '../../../src/logic/calendars.screen';
import type { MeResult } from '../../../src/services/me.types';
import { personOf } from '../services/fixtures';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// A fake MeService: three result streams that replay their last value, as the real ones do, and
// three spies. No network, no DOM.

const UNREACHABLE = 'The server cannot be reached. Check the connection and try again.';
const START: CalendarsState = { loading: false, unread: null, calendars: null, none: null, invitations: null, answering: false, failure: null, leave: null };
const SALA = { calendarId: 'calendar-3', name: 'Sala', role: 'user' as const, invitedAt: '2026-11-01T10:00:00.000Z' };
const ALICE = personOf('alice');
const INVITED = personOf('alice', { invitations: [SALA] });
const NOWHERE = personOf('alice', { calendars: [] });
const ROOT = personOf('root', { superuser: true, calendars: [] });
const rowsOf = (me: PersonResponse) => calendarLists(PAGE_TEXTS_EN, me);
const STUDIO = rowsOf(ALICE).calendars[0]!;
const ASKING = { question: PAGE_TEXTS_EN.calendars.leaveQuestion('Studio'), leaving: false, failure: null };

function screenOf() {
  const meResult$ = new ReplaySubject<MeResult>(1);
  const answerInvitationResult$ = new ReplaySubject<AnswerOutcome>(1);
  const leaveCalendarResult$ = new ReplaySubject<LeaveOutcome>(1);
  const visible$ = new Subject<void>();
  const getMe = vi.fn<CalendarsCalls['getMe']>();
  const answerInvitation = vi.fn<CalendarsCalls['answerInvitation']>();
  const leaveCalendar = vi.fn<CalendarsCalls['leaveCalendar']>();
  const screen = new CalendarsScreen(
    { getMe, answerInvitation, leaveCalendar, meResult$: meResult$.asObservable(), answerInvitationResult$: answerInvitationResult$.asObservable(), leaveCalendarResult$: leaveCalendarResult$.asObservable() },
    visible$,
    PAGE_TEXTS_EN,
  );
  const states: CalendarsState[] = [];
  screen.calendars$.subscribe((s) => states.push(s)); // the view subscribes first
  const read = (me: PersonResponse) => meResult$.next({ status: 'success', me });
  const unread = (reason: 'network' | 'internal_error' = 'network') => meResult$.next({ status: 'failure', reason, message: 'for a developer' });
  const shown = (me: PersonResponse) => {
    const started = screen.start();
    read(me);
    return started;
  };
  return { screen, meResult$, answerInvitationResult$, leaveCalendarResult$, visible$, getMe, answerInvitation, leaveCalendar, states, read, unread, shown, last: () => states.at(-1)! };
}

describe('CalendarsScreen', () => {
  useFarBrowserZone();

  it('before start(): nothing read, no stream heard, nothing done', () => {
    const { screen, getMe, answerInvitation, leaveCalendar, meResult$, answerInvitationResult$, leaveCalendarResult$, visible$, states } = screenOf();
    screen.retry();
    screen.answer('calendar-3', 'accept');
    screen.askLeave(STUDIO);
    screen.confirmLeave();
    screen.closeLeave();
    expect([getMe.mock.calls.length, answerInvitation.mock.calls.length, leaveCalendar.mock.calls.length]).toEqual([0, 0, 0]);
    expect([meResult$.observed, answerInvitationResult$.observed, leaveCalendarResult$.observed, visible$.observed]).toEqual([false, false, false, false]);
    expect(states).toEqual([START]);
  });

  describe('reading', () => {
    it('start() reads, once, and says it is loading; the lists arrive as rows', () => {
      const { screen, getMe, read, last } = screenOf();
      screen.start();
      expect(getMe).toHaveBeenCalledTimes(1);
      expect(last()).toEqual({ ...START, loading: true });
      read(INVITED);
      expect(last()).toEqual({ ...START, ...rowsOf(INVITED) });
    });

    it('a person with no calendar is told so; a super-user, who is linked to none, is not', () => {
      const one = screenOf();
      one.shown(NOWHERE);
      expect(one.last()).toEqual({ ...START, calendars: [], invitations: [], none: PAGE_TEXTS_EN.calendars.none });
      const root = screenOf();
      root.shown(ROOT);
      expect(root.last()).toEqual({ ...START, calendars: [], invitations: [] });
    });

    it('a failed read: why, in plain words, and no list; retry() reads again', () => {
      const { screen, getMe, shown, unread, read, last } = screenOf();
      shown(NOWHERE);
      screen.retry();
      unread();
      expect(last()).toEqual({ ...START, unread: UNREACHABLE });
      expect(JSON.stringify(last())).not.toContain('for a developer');
      screen.retry();
      expect(getMe).toHaveBeenCalledTimes(3);
      read(ALICE);
      expect(last()).toEqual({ ...START, ...rowsOf(ALICE) });
    });

    it('the page becomes visible: read again; the same lists keep the same objects, other lists are other objects', () => {
      const { shown, read, visible$, getMe, last } = screenOf();
      shown(INVITED);
      const { calendars, invitations } = last();
      visible$.next();
      expect(getMe).toHaveBeenCalledTimes(2);
      read(INVITED);
      expect(last().calendars).toBe(calendars);
      expect(last().invitations).toBe(invitations);
      read(ALICE);
      expect(last().calendars).toBe(calendars);
      expect(last().invitations).not.toBe(invitations);
      read(NOWHERE);
      expect(last().calendars).not.toBe(calendars);
    });

    it('a result from before start() is not this start\'s', () => {
      const { screen, read, last } = screenOf();
      read(ALICE);
      screen.start();
      expect(last()).toEqual({ ...START, loading: true });
    });
  });

  describe('an invitation answered', () => {
    it.each(['accept', 'decline'] as const)('%s: sent at once, the buttons off meanwhile, no second answer; at its success the lists are read again', (answer) => {
      const { screen, answerInvitation, answerInvitationResult$, getMe, shown, last } = screenOf();
      shown(INVITED);
      screen.answer('calendar-3', answer);
      screen.answer('calendar-3', 'accept');
      expect(answerInvitation.mock.calls).toEqual([['calendar-3', answer]]);
      expect(last()).toMatchObject({ answering: true, failure: null });
      answerInvitationResult$.next({ status: 'success' });
      expect(last()).toMatchObject({ answering: false, failure: null, loading: true });
      expect(getMe).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['details_required', PAGE_TEXTS_EN.failures.reasons.details_required],
      ['invitation_not_found', PAGE_TEXTS_EN.failures.reasons.invitation_not_found],
      ['network', UNREACHABLE],
    ] as const)('an answer that fails with %s: its sentence, the lists read again all the same; it goes at the next answer', (reason, sentence) => {
      const { screen, answerInvitationResult$, getMe, shown, last } = screenOf();
      shown(INVITED);
      screen.answer('calendar-3', 'accept');
      answerInvitationResult$.next({ status: 'failure', reason });
      expect(sentence).not.toBe('');
      expect(last()).toMatchObject({ answering: false, failure: sentence });
      expect(getMe).toHaveBeenCalledTimes(2);
      screen.answer('calendar-3', 'decline');
      expect(last().failure).toBeNull();
    });

    it('an answer from before start(), or not asked for here, is not heard', () => {
      const { screen, answerInvitationResult$, getMe } = screenOf();
      answerInvitationResult$.next({ status: 'success' });
      screen.start();
      answerInvitationResult$.next({ status: 'success' });
      expect(getMe).toHaveBeenCalledTimes(1);
    });
  });

  describe('a calendar left', () => {
    it('askLeave() opens the dialog with the question; nothing is sent before confirmLeave(), which sends once', () => {
      const { screen, leaveCalendar, shown, last } = screenOf();
      shown(ALICE);
      screen.askLeave(STUDIO);
      expect(last().leave).toEqual(ASKING);
      expect(leaveCalendar).not.toHaveBeenCalled();
      screen.confirmLeave();
      screen.confirmLeave();
      expect(leaveCalendar.mock.calls).toEqual([['calendar-1']]);
      expect(last().leave).toEqual({ ...ASKING, leaving: true });
    });

    it('the calendar\'s Administrator is asked nothing', () => {
      const { screen, shown, last } = screenOf();
      shown(ALICE);
      screen.askLeave({ ...STUDIO, leaveLabel: null });
      expect(last().leave).toBeNull();
    });

    it('closeLeave() before the confirmation: the dialog closes and nothing is sent', () => {
      const { screen, leaveCalendar, shown, last } = screenOf();
      shown(ALICE);
      screen.askLeave(STUDIO);
      screen.closeLeave();
      screen.confirmLeave();
      expect(leaveCalendar).not.toHaveBeenCalled();
      expect(last().leave).toBeNull();
    });

    it('a leaving that succeeds: the dialog closes and the lists are read again', () => {
      const { screen, leaveCalendarResult$, getMe, shown, last } = screenOf();
      shown(ALICE);
      screen.askLeave(STUDIO);
      screen.confirmLeave();
      leaveCalendarResult$.next({ status: 'success', me: NOWHERE });
      expect(last()).toMatchObject({ leave: null, loading: true });
      expect(getMe).toHaveBeenCalledTimes(2);
    });

    it('a leaving that ended the account: the dialog closes and nothing is read', () => {
      const { screen, leaveCalendarResult$, getMe, shown, last } = screenOf();
      shown(ALICE);
      screen.askLeave(STUDIO);
      screen.confirmLeave();
      leaveCalendarResult$.next({ status: 'success', me: null });
      expect(last()).toMatchObject({ leave: null, loading: false });
      expect(getMe).toHaveBeenCalledTimes(1);
    });

    it('a leaving that fails: its sentence in the dialog, which stays open; the lists read again; it can be confirmed again', () => {
      const { screen, leaveCalendar, leaveCalendarResult$, getMe, shown, last } = screenOf();
      shown(ALICE);
      screen.askLeave(STUDIO);
      screen.confirmLeave();
      leaveCalendarResult$.next({ status: 'failure', reason: 'forbidden' });
      expect(last().leave).toEqual({ ...ASKING, failure: 'Your account is not allowed to do this.' });
      expect(getMe).toHaveBeenCalledTimes(2);
      screen.confirmLeave();
      expect(leaveCalendar).toHaveBeenCalledTimes(2);
      expect(last().leave).toEqual({ ...ASKING, leaving: true });
    });

    it('closed while the leaving is under way: a failure does not open it again, and the lists are read', () => {
      const { screen, leaveCalendarResult$, getMe, shown, last } = screenOf();
      shown(ALICE);
      screen.askLeave(STUDIO);
      screen.confirmLeave();
      screen.closeLeave();
      leaveCalendarResult$.next({ status: 'failure', reason: 'network' });
      expect(last().leave).toBeNull();
      expect(getMe).toHaveBeenCalledTimes(2);
    });

    it('a leaving from before start(), or not asked for here, is not heard', () => {
      const { screen, leaveCalendarResult$, getMe } = screenOf();
      leaveCalendarResult$.next({ status: 'success', me: NOWHERE });
      screen.start();
      leaveCalendarResult$.next({ status: 'success', me: NOWHERE });
      expect(getMe).toHaveBeenCalledTimes(1);
    });
  });

  it('after the subscription of start() ends: everything forgotten, no stream heard, nothing done', () => {
    const { screen, meResult$, answerInvitationResult$, leaveCalendarResult$, visible$, getMe, leaveCalendar, shown, last } = screenOf();
    const started = shown(ALICE);
    screen.askLeave(STUDIO);
    started.unsubscribe();
    expect(last()).toEqual(START);
    expect([meResult$.observed, answerInvitationResult$.observed, leaveCalendarResult$.observed, visible$.observed]).toEqual([false, false, false, false]);
    screen.confirmLeave();
    screen.retry();
    expect([getMe.mock.calls.length, leaveCalendar.mock.calls.length]).toEqual([1, 0]);
  });
});
