import type { CalendarAssistant } from '@shared-calendar/shared';
import { ReplaySubject } from 'rxjs';
import { AssistantSettingsScreen, type AssistantSettingsCalls, type AssistantSettingsState } from '../../../src/logic/assistant-settings.screen';
import type { CalendarAssistantResult, CheckAssistantKeyResult, RemoveAssistantKeyResult, SaveAssistantKeyResult, SetGlobalKeyResult } from '../../../src/services/assistant-settings.types';
import type { SettingsResult as CalendarSettingsResult } from '../../../src/services/calendar-settings.types';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { useFarBrowserZone } from './zone';

// A fake AssistantSettingsService: its five result streams, which replay their last value as the
// real ones do, and five spies; and the stream of the calendar's settings. No network, no DOM.

const CALENDAR = 'calendar-1';
const KEY = `sk-ant-${'a1B2_c3-'.repeat(4)}abcd`;
const WORDS = PAGE_TEXTS_EN.settings.assistant;
const of = (ownKey: boolean, globalKeyAllowed: boolean): CalendarAssistant => ({
  calendarId: CALENDAR,
  globalKeyAllowed,
  ownKey: ownKey ? { endsWith: 'abcd', setAt: '2026-12-03T23:30:00.000Z' } : null,
  available: ownKey || globalKeyAllowed,
});
const START: AssistantSettingsState = {
  loading: false,
  unread: null,
  shown: null,
  check: null,
  entering: false,
  replacing: false,
  asking: false,
  superuser: false,
  busy: false,
  refusal: null,
  boxRefusal: null,
  failure: null,
  notice: null,
  emptied: 0,
};
const PLATFORM = { meaning: WORDS.states.platform, off: false, keySet: null, allowed: true, allowedWords: 'yes' };
const BOTH = { meaning: WORDS.states.both, off: false, keySet: 'A key is set, ending in …abcd, since 3 December 2026.', allowed: true, allowedWords: 'yes' };
const ACCEPTED = { words: WORDS.checks.accepted, tone: 'good' };
const UNKNOWN = { words: WORDS.checks.unknown, tone: 'unknown' };
const failed = { status: 'failure', reason: 'network', message: 'for a developer' } as const;

function screenOf(superuser = false) {
  const assistantResult$ = new ReplaySubject<CalendarAssistantResult>(1);
  const saveKeyResult$ = new ReplaySubject<SaveAssistantKeyResult>(1);
  const removeKeyResult$ = new ReplaySubject<RemoveAssistantKeyResult>(1);
  const checkKeyResult$ = new ReplaySubject<CheckAssistantKeyResult>(1);
  const globalKeyResult$ = new ReplaySubject<SetGlobalKeyResult>(1);
  const settingsResult$ = new ReplaySubject<CalendarSettingsResult>(1);
  const calls = {
    getAssistant: vi.fn<AssistantSettingsCalls['getAssistant']>(),
    saveKey: vi.fn<AssistantSettingsCalls['saveKey']>(),
    removeKey: vi.fn<AssistantSettingsCalls['removeKey']>(),
    checkKey: vi.fn<AssistantSettingsCalls['checkKey']>(),
    setGlobalKey: vi.fn<AssistantSettingsCalls['setGlobalKey']>(),
  };
  const screen = new AssistantSettingsScreen(
    { ...calls, assistantResult$, saveKeyResult$, removeKeyResult$, checkKeyResult$, globalKeyResult$ },
    { settingsResult$ },
    CALENDAR,
    superuser,
    PAGE_TEXTS_EN,
  );
  const states: AssistantSettingsState[] = [];
  screen.settings$.subscribe((s) => states.push(s)); // the view subscribes first
  let changes = 0;
  screen.changed$.subscribe(() => changes++);
  const read = (assistant: CalendarAssistant) => assistantResult$.next({ status: 'success', assistant });
  const zone = (timeZone: string) => settingsResult$.next({ status: 'success', settings: { timeZone } } as CalendarSettingsResult);
  const asked = () => Object.fromEntries(Object.entries(calls).map(([name, spy]) => [name, spy.mock.calls.length]));
  return { screen, calls, states, read, zone, asked, assistantResult$, saveKeyResult$, removeKeyResult$, checkKeyResult$, globalKeyResult$, settingsResult$, last: () => states.at(-1)!, changes: () => changes };
}
const NONE_ASKED = { getAssistant: 0, saveKey: 0, removeKey: 0, checkKey: 0, setGlobalKey: 0 };

// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('AssistantSettingsScreen', () => {
  useFarBrowserZone();

  it('before start(): nothing shown, no result heard, nothing sent', () => {
    const { screen, asked, states, assistantResult$, saveKeyResult$ } = screenOf();
    screen.save(KEY, true);
    screen.edited();
    screen.retry();
    screen.replace();
    screen.cancel();
    screen.askRemove();
    screen.keep();
    screen.remove();
    screen.setGlobal(true);
    expect(asked()).toEqual(NONE_ASKED);
    expect([assistantResult$.observed, saveKeyResult$.observed]).toEqual([false, false]);
    expect(states).toEqual([START]);
  });

  it('start() reads the assistant of its calendar; results that came before are not heard; a calendar without a key shows the form and asks Anthropic nothing', () => {
    const { screen, calls, read, saveKeyResult$, last, asked } = screenOf();
    read(of(true, true));
    saveKeyResult$.next({ status: 'success', assistant: of(true, true) });
    screen.start();
    expect(last()).toEqual({ ...START, loading: true });
    expect(calls.getAssistant.mock.calls).toEqual([[CALENDAR]]);
    read(of(false, true));
    expect(last()).toEqual({ ...START, shown: PLATFORM, entering: true });
    expect(asked()).toEqual({ ...NONE_ASKED, getAssistant: 1 });
  });

  it('a calendar with a key: the key by its ending and its day, no form, and Anthropic is asked about it each time the part is opened (6.3)', () => {
    const { screen, calls, read, checkKeyResult$, last } = screenOf();
    const first = screen.start();
    read(of(true, true));
    expect(last()).toEqual({ ...START, shown: BOTH });
    expect(calls.checkKey.mock.calls).toEqual([[CALENDAR]]);
    checkKeyResult$.next({ status: 'success', state: 'accepted' });
    expect(last()).toEqual({ ...START, shown: BOTH, check: ACCEPTED });
    first.unsubscribe();
    expect(last()).toEqual(START);
    screen.start();
    // The answer of the first opening is not heard by the second.
    expect(last()).toEqual({ ...START, loading: true });
    read(of(true, true));
    expect(calls.checkKey).toHaveBeenCalledTimes(2);
    checkKeyResult$.next({ status: 'success', state: 'refused' });
    expect(last().check).toEqual({ words: WORDS.checks.refused, tone: 'bad' });
  });

  it('a check that could not be asked says what a check that could not be made says; a key gone meanwhile says nothing', () => {
    const { screen, read, checkKeyResult$, last } = screenOf();
    screen.start();
    read(of(true, true));
    checkKeyResult$.next(failed);
    expect(last().check).toEqual(UNKNOWN);
    expect(JSON.stringify(last())).not.toContain('for a developer');
    checkKeyResult$.next({ status: 'success', state: 'unknown' });
    expect(last().check).toEqual(UNKNOWN);
    checkKeyResult$.next({ status: 'success', state: 'none' });
    expect(last().check).toBeNull();
  });

  it('the day a key was saved is said in the calendar\'s time zone, known before the read or after it', () => {
    const before = screenOf();
    before.zone('Europe/Rome');
    before.screen.start();
    // A read of the settings that fails leaves the zone as it was known.
    before.settingsResult$.next({ status: 'failure', reason: 'network', message: 'for a developer' });
    before.read(of(true, true));
    expect(before.last().shown!.keySet).toBe('A key is set, ending in …abcd, since 4 December 2026.');
    const after = screenOf();
    after.screen.start();
    after.zone('Europe/Rome');
    expect(after.last().shown).toBeNull();
    after.read(of(true, true));
    after.zone('America/New_York');
    expect(after.last().shown!.keySet).toBe('A key is set, ending in …abcd, since 3 December 2026.');
  });

  it('a read that failed: why, in plain words; "Try again" reads again', () => {
    const { screen, calls, assistantResult$, read, last } = screenOf();
    screen.start();
    assistantResult$.next(failed);
    expect(last()).toEqual({ ...START, unread: PAGE_TEXTS_EN.failures.reasons.network });
    screen.save(KEY, true);
    expect(calls.saveKey).not.toHaveBeenCalled();
    screen.retry();
    expect(last()).toEqual({ ...START, loading: true });
    expect(calls.getAssistant).toHaveBeenCalledTimes(2);
    read(of(false, true));
    expect(last()).toEqual({ ...START, shown: PLATFORM, entering: true });
  });

  it('"Save the key": a text that is not a key and a box not ticked are each said in their place, nothing sent; typing takes the words away', () => {
    const { screen, calls, read, last } = screenOf();
    screen.start();
    read(of(false, true));
    screen.save('not a key', false);
    expect([last().refusal, last().boxRefusal, last().busy]).toEqual([WORDS.keyRefusal(20, 300), WORDS.boxRefusal, false]);
    screen.save(KEY, false);
    expect([last().refusal, last().boxRefusal]).toEqual([null, WORDS.boxRefusal]);
    screen.save('not a key', true);
    expect([last().refusal, last().boxRefusal]).toEqual([WORDS.keyRefusal(20, 300), null]);
    screen.edited();
    expect([last().refusal, last().boxRefusal]).toEqual([null, null]);
    expect(calls.saveKey).not.toHaveBeenCalled();
  });

  it('"Save the key": the key goes once, trimmed, with the box; saved, the calendar has it, Anthropic accepts it, the form is emptied and gone, and the change is told; no state ever holds the key', () => {
    const { screen, calls, read, saveKeyResult$, states, last, changes } = screenOf();
    screen.start();
    read(of(false, true));
    screen.save(` ${KEY} `, true);
    screen.save(KEY, true);
    expect(calls.saveKey.mock.calls).toEqual([[CALENDAR, KEY, true]]);
    expect(last()).toEqual({ ...START, shown: PLATFORM, entering: true, busy: true });
    saveKeyResult$.next({ status: 'success', assistant: of(true, true) });
    expect(last()).toEqual({ ...START, shown: BOTH, check: ACCEPTED, notice: 'Key saved.', emptied: 1 });
    expect(calls.checkKey).not.toHaveBeenCalled();
    expect(changes()).toBe(1);
    expect(JSON.stringify(states)).not.toContain('sk-ant-');
  });

  it('a key Anthropic refuses is said under the field (8.3); any other failure on its own line; the form stays, nothing is told', () => {
    const { screen, read, saveKeyResult$, last, changes } = screenOf();
    screen.start();
    read(of(false, false));
    screen.save(KEY, true);
    saveKeyResult$.next({ status: 'failure', reason: 'assistant_key_refused', message: 'for a developer' });
    expect([last().refusal, last().failure, last().busy, last().entering]).toEqual(['Anthropic does not accept this key. Check that you copied all of it.', null, false, true]);
    screen.save(KEY, true);
    expect(last().refusal).toBeNull();
    saveKeyResult$.next({ status: 'failure', reason: 'assistant_unavailable', message: 'for a developer' });
    expect([last().refusal, last().failure, last().busy]).toEqual([null, 'Anthropic could not be reached, so the key was not saved. Please try again in a moment.', false]);
    expect(changes()).toBe(0);
  });

  it('"Replace" shows the form over the key that is set; "Cancel" takes it away, emptied; "Cancel" means nothing in the form of a calendar without a key', () => {
    const { screen, read, checkKeyResult$, last } = screenOf();
    screen.start();
    read(of(true, true));
    checkKeyResult$.next({ status: 'success', state: 'accepted' });
    screen.replace();
    expect(last()).toEqual({ ...START, shown: BOTH, check: ACCEPTED, entering: true, replacing: true });
    screen.save('not a key', true);
    screen.cancel();
    expect(last()).toEqual({ ...START, shown: BOTH, check: ACCEPTED, emptied: 1 });
    read(of(false, true));
    screen.cancel();
    expect([last().entering, last().emptied]).toEqual([true, 1]);
  });

  it('"Remove" asks once: the answer that keeps removes nothing; the other removes, the form comes back, and the change is told', () => {
    const { screen, calls, read, removeKeyResult$, last, changes } = screenOf();
    screen.start();
    read(of(true, true));
    screen.remove();
    expect(calls.removeKey).not.toHaveBeenCalled();
    screen.askRemove();
    expect(last().asking).toBe(true);
    screen.keep();
    expect(last().asking).toBe(false);
    screen.askRemove();
    screen.remove();
    screen.remove();
    expect(calls.removeKey.mock.calls).toEqual([[CALENDAR]]);
    expect([last().busy, last().asking]).toEqual([true, true]);
    removeKeyResult$.next({ status: 'success', assistant: of(false, true) });
    expect(last()).toEqual({ ...START, shown: PLATFORM, entering: true, notice: 'Key removed.' });
    expect(changes()).toBe(1);
  });

  it('a removal that failed: why, the question gone, the key still said', () => {
    const { screen, read, removeKeyResult$, last, changes } = screenOf();
    screen.start();
    read(of(true, true));
    screen.askRemove();
    screen.remove();
    removeKeyResult$.next(failed);
    expect(last()).toEqual({ ...START, shown: BOTH, failure: PAGE_TEXTS_EN.failures.reasons.network });
    expect(changes()).toBe(0);
  });

  it('the switch (3.2): a super-user changes it, the sentence follows, a form being filled stays, the change is told; a failure is said; anybody else cannot', () => {
    const admin = screenOf();
    admin.screen.start();
    admin.read(of(false, true));
    admin.screen.setGlobal(false);
    expect(admin.calls.setGlobalKey).not.toHaveBeenCalled();

    const { screen, calls, read, globalKeyResult$, last, changes } = screenOf(true);
    screen.start();
    read(of(true, true));
    screen.replace();
    screen.setGlobal(false);
    screen.setGlobal(true);
    expect(calls.setGlobalKey.mock.calls).toEqual([[CALENDAR, false]]);
    expect([last().superuser, last().busy]).toEqual([true, true]);
    globalKeyResult$.next({ status: 'success', assistant: of(true, false) });
    expect(last()).toEqual({
      ...START,
      superuser: true,
      shown: { ...BOTH, meaning: WORDS.states.own, allowed: false, allowedWords: 'no' },
      entering: true,
      replacing: true,
      notice: 'Saved.',
    });
    expect(changes()).toBe(1);
    screen.setGlobal(true);
    globalKeyResult$.next(failed);
    expect([last().busy, last().failure, last().notice]).toEqual([false, PAGE_TEXTS_EN.failures.reasons.network, null]);
    expect(changes()).toBe(1);
  });

  it('the end of the subscription forgets everything, and nothing is heard or sent after it', () => {
    const { screen, read, saveKeyResult$, last, asked } = screenOf(true);
    const started = screen.start();
    read(of(true, true));
    started.unsubscribe();
    expect(last()).toEqual({ ...START, superuser: true });
    const before = asked();
    saveKeyResult$.next({ status: 'success', assistant: of(true, true) });
    screen.replace();
    screen.setGlobal(false);
    expect(last()).toEqual({ ...START, superuser: true });
    expect(asked()).toEqual(before);
  });
});
