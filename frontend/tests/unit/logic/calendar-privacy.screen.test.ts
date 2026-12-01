import { ReplaySubject } from 'rxjs';
import { CalendarPrivacyScreen, type CalendarPrivacyCalls, type CalendarPrivacyDialogState } from '../../../src/logic/calendar-privacy.screen';
import type { CalendarPrivacyResult } from '../../../src/services/calendar-privacy.types';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// A fake CalendarPrivacyService: the read's result stream, which replays its last value as the
// real one does, and a spy. No network, no DOM.

const NOTICE = 'Studio Ada keeps your appointments.';
const LOADING = { name: 'Studio Ada', loading: true, notice: null, failure: null };

function screenOf() {
  const privacyResult$ = new ReplaySubject<CalendarPrivacyResult>(1);
  const getPrivacy = vi.fn<CalendarPrivacyCalls['getPrivacy']>();
  const screen = new CalendarPrivacyScreen({ getPrivacy, privacyResult$: privacyResult$.asObservable() }, PAGE_TEXTS_EN);
  const states: CalendarPrivacyDialogState[] = [];
  screen.privacy$.subscribe((s) => states.push(s)); // the view subscribes first
  const read = (calendarId: string, privacyNotice: string | null) => privacyResult$.next({ status: 'success', calendarId, privacyNotice });
  const unread = () => privacyResult$.next({ status: 'failure', reason: 'calendar_not_found', message: 'for a developer' });
  return { screen, privacyResult$, getPrivacy, states, read, unread, last: () => states.at(-1)! };
}

describe('CalendarPrivacyScreen', () => {
  it('before start(): closed, the result not heard, nothing sent', () => {
    const { screen, getPrivacy, privacyResult$, states } = screenOf();
    screen.open('calendar-1', 'Studio Ada');
    screen.close();
    expect([getPrivacy.mock.calls.length, privacyResult$.observed]).toEqual([0, false]);
    expect(states).toEqual([null]);
  });

  it('opened for a calendar: its name and the read under way, then its notice; a result that came before the start is not heard', () => {
    const { screen, getPrivacy, read, last } = screenOf();
    read('calendar-1', 'An earlier notice');
    screen.start();
    expect(last()).toBeNull();
    screen.open('calendar-1', 'Studio Ada');
    expect(last()).toEqual(LOADING);
    expect(getPrivacy.mock.calls).toEqual([['calendar-1']]);
    read('calendar-1', NOTICE);
    expect(last()).toEqual({ ...LOADING, loading: false, notice: NOTICE });
  });

  it('a calendar with no notice: read, with none', () => {
    const { screen, read, last } = screenOf();
    screen.start();
    screen.open('calendar-1', 'Studio Ada');
    read('calendar-1', null);
    expect(last()).toEqual({ ...LOADING, loading: false });
  });

  it('a read that failed: why, in plain words', () => {
    const { screen, unread, last } = screenOf();
    screen.start();
    screen.open('calendar-1', 'Studio Ada');
    unread();
    expect(last()).toEqual({ ...LOADING, loading: false, failure: PAGE_TEXTS_EN.failures.reasons.calendar_not_found });
    expect(JSON.stringify(last())).not.toContain('for a developer');
  });

  it('an answer for another calendar is not shown, nor one that comes once the dialog is closed or already read', () => {
    const { screen, read, states, last } = screenOf();
    screen.start();
    screen.open('calendar-2', 'Studio Bruno');
    read('calendar-1', NOTICE);
    expect(last()).toEqual({ ...LOADING, name: 'Studio Bruno' });
    read('calendar-2', null);
    const shown = states.length;
    read('calendar-2', NOTICE); // nothing is being read
    expect(states).toHaveLength(shown);
    screen.close();
    expect(last()).toBeNull();
    read('calendar-2', NOTICE);
    screen.close(); // closed already: nothing new to say
    expect(states).toHaveLength(shown + 1);
  });

  it('the end of the subscription closes the dialog and forgets: the stream not heard, and nothing opens', () => {
    const { screen, getPrivacy, read, privacyResult$, states, last } = screenOf();
    const started = screen.start();
    screen.open('calendar-1', 'Studio Ada');
    read('calendar-1', NOTICE);
    started.unsubscribe();
    expect([last(), privacyResult$.observed]).toEqual([null, false]);
    const before = states.length;
    screen.open('calendar-1', 'Studio Ada');
    expect([states.length, getPrivacy.mock.calls.length]).toEqual([before, 1]);
  });
});
