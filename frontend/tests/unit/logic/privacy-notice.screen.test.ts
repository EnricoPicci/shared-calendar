import { ReplaySubject } from 'rxjs';
import { PrivacyNoticeScreen, type PrivacyNoticeCalls, type PrivacyNoticeState } from '../../../src/logic/privacy-notice.screen';
import type { CalendarPrivacyResult, SaveCalendarPrivacyResult } from '../../../src/services/calendar-privacy.types';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// A fake CalendarPrivacyService: its two result streams, which replay their last value as the
// real ones do, and two spies. No network, no DOM.

const CALENDAR = 'calendar-1';
const NOTICE = 'Studio Ada keeps your appointments.\nWrite to the desk.';
const count = (used: number) => `${used} of 5000 characters`;
const START: PrivacyNoticeState = { field: { notice: '' }, loading: false, unread: null, count: '', saving: false, refusal: null, failure: null, saved: false };
const LOADING: PrivacyNoticeState = { ...START, loading: true, count: count(0) };
const READ: PrivacyNoticeState = { ...START, field: { notice: NOTICE }, count: count(NOTICE.length) };

function screenOf() {
  const privacyResult$ = new ReplaySubject<CalendarPrivacyResult>(1);
  const saveResult$ = new ReplaySubject<SaveCalendarPrivacyResult>(1);
  const getPrivacy = vi.fn<PrivacyNoticeCalls['getPrivacy']>();
  const savePrivacy = vi.fn<PrivacyNoticeCalls['savePrivacy']>();
  const screen = new PrivacyNoticeScreen({ getPrivacy, savePrivacy, privacyResult$: privacyResult$.asObservable(), saveResult$: saveResult$.asObservable() }, CALENDAR, PAGE_TEXTS_EN);
  const states: PrivacyNoticeState[] = [];
  screen.notice$.subscribe((s) => states.push(s)); // the view subscribes first
  const read = (privacyNotice: string | null) => privacyResult$.next({ status: 'success', calendarId: CALENDAR, privacyNotice });
  const unread = () => privacyResult$.next({ status: 'failure', reason: 'network', message: 'for a developer' });
  const saved = (privacyNotice: string | null) => saveResult$.next({ status: 'success', calendarId: CALENDAR, privacyNotice });
  const refused = () => saveResult$.next({ status: 'failure', reason: 'forbidden', message: 'for a developer' });
  return { screen, privacyResult$, saveResult$, getPrivacy, savePrivacy, states, read, unread, saved, refused, last: () => states.at(-1)! };
}

describe('PrivacyNoticeScreen', () => {
  it('before start(): nothing shown, no result heard, nothing sent', () => {
    const { screen, getPrivacy, savePrivacy, privacyResult$, saveResult$, states } = screenOf();
    screen.save(NOTICE);
    screen.edited(NOTICE);
    screen.retry();
    expect([getPrivacy.mock.calls.length, savePrivacy.mock.calls.length, privacyResult$.observed, saveResult$.observed]).toEqual([0, 0, false, false]);
    expect(states).toEqual([START]);
  });

  it('start() reads the notice of its calendar; results that came before are not heard; the notice read fills the field, with its count', () => {
    const { screen, getPrivacy, read, saved, last } = screenOf();
    read('An earlier notice');
    saved('An earlier save');
    screen.start();
    expect(last()).toEqual(LOADING);
    expect(getPrivacy.mock.calls).toEqual([[CALENDAR]]);
    read(NOTICE);
    expect(last()).toEqual(READ);
  });

  it('a calendar with no notice: an empty field, none of 5000 characters', () => {
    const { screen, read, last } = screenOf();
    screen.start();
    read(null);
    expect(last()).toEqual({ ...START, count: count(0) });
  });

  it('a read that failed: why, in plain words; "Try again" reads again', () => {
    const { screen, getPrivacy, unread, read, last } = screenOf();
    screen.start();
    unread();
    expect(last()).toEqual({ ...START, count: count(0), unread: PAGE_TEXTS_EN.failures.reasons.network });
    expect(JSON.stringify(last())).not.toContain('for a developer');
    screen.retry();
    expect(last()).toEqual(LOADING);
    expect(getPrivacy).toHaveBeenCalledTimes(2);
    read(NOTICE);
    expect(last()).toEqual(READ);
  });

  it('typing: the count follows the text, trimmed as the rule counts it, and "saved" goes', () => {
    const { screen, read, saved, last } = screenOf();
    screen.start();
    read(null);
    screen.save('  abc ');
    saved('abc');
    expect(last().saved).toBe(true);
    screen.edited('  abcde  ');
    expect([last().count, last().saved]).toEqual([count(5), false]);
  });

  it('a text that does not follow its rule is said under the field and nothing is sent; a right one is sent trimmed, its line ends made line feeds', () => {
    const { screen, savePrivacy, read, last } = screenOf();
    screen.start();
    read(null);
    const filled = last().field;
    for (const wrong of ['x'.repeat(5001), 'a\tb']) {
      screen.save(wrong);
      expect(last()).toEqual({ ...START, count: count(0), refusal: 'The notice has at most 5000 characters, and no tab or other special character. Leave it empty to have none.' });
    }
    expect(last().field).toBe(filled); // what was typed is left alone
    expect(savePrivacy).not.toHaveBeenCalled();
    screen.save('  first\r\nsecond ');
    expect(last()).toEqual({ ...START, count: count(0), saving: true });
    expect(savePrivacy.mock.calls).toEqual([[CALENDAR, 'first\nsecond']]);
  });

  it('an empty field takes the notice away: null is sent, and the answer empties the field', () => {
    const { screen, savePrivacy, read, saved, last } = screenOf();
    screen.start();
    read(NOTICE);
    screen.save('  \n ');
    expect(savePrivacy.mock.calls).toEqual([[CALENDAR, null]]);
    expect(last().saving).toBe(true);
    saved(null);
    expect(last()).toEqual({ ...START, count: count(0), saved: true });
  });

  it('a save that went: "saved", the field filled with the text as stored; a save under way is not followed by another', () => {
    const { screen, savePrivacy, read, saved, last } = screenOf();
    screen.start();
    read(null);
    screen.save(NOTICE);
    screen.save('another');
    expect(savePrivacy).toHaveBeenCalledTimes(1);
    saved(NOTICE);
    expect(last()).toEqual({ ...READ, saved: true });
  });

  it('a save that failed: why, in plain words, what was typed kept; the next save clears it', () => {
    const { screen, read, refused, saved, last } = screenOf();
    screen.start();
    read(null);
    const filled = last().field;
    screen.save(NOTICE);
    refused();
    expect(last()).toEqual({ ...START, count: count(0), failure: PAGE_TEXTS_EN.failures.reasons.forbidden });
    expect(last().field).toBe(filled);
    expect(JSON.stringify(last())).not.toContain('for a developer');
    screen.save(NOTICE);
    expect(last().failure).toBeNull();
    saved(NOTICE);
    expect(last()).toEqual({ ...READ, saved: true });
  });

  it('the end of the subscription forgets everything: no stream heard, nothing sent, and the next start reads again', () => {
    const { screen, getPrivacy, savePrivacy, read, privacyResult$, saveResult$, states, last } = screenOf();
    const started = screen.start();
    read(NOTICE);
    started.unsubscribe();
    expect(last()).toEqual(START);
    expect([privacyResult$.observed, saveResult$.observed]).toEqual([false, false]);
    const before = states.length;
    screen.save('Another');
    screen.edited('Another');
    screen.retry();
    expect([states.length, savePrivacy.mock.calls.length]).toEqual([before, 0]);
    screen.start();
    expect(last()).toEqual(LOADING);
    expect(getPrivacy).toHaveBeenCalledTimes(2);
  });
});
