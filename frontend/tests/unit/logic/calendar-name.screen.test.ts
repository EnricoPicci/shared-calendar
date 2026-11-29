import { ReplaySubject } from 'rxjs';
import { CalendarNameScreen, type CalendarNameCalls, type CalendarNameState } from '../../../src/logic/calendar-name.screen';
import type { RenameCalendarResult } from '../../../src/services/calendars.types';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { useFarBrowserZone } from './zone';

// A fake CalendarsService: the rename's result stream, which replays its last value as the real
// one does, and a spy. No network, no DOM.

const CALENDAR = { calendarId: 'calendar-1', name: 'Studio Ada' };
const START: CalendarNameState = { field: { name: '' }, saving: false, refusal: null, failure: null, saved: false };
const SHOWN: CalendarNameState = { ...START, field: { name: 'Studio Ada' } };
const REFUSAL = "A calendar's name has 1 to 60 characters, on one line.";

function screenOf() {
  const renameCalendarResult$ = new ReplaySubject<RenameCalendarResult>(1);
  const renameCalendar = vi.fn<CalendarNameCalls['renameCalendar']>();
  const screen = new CalendarNameScreen({ renameCalendar, renameCalendarResult$: renameCalendarResult$.asObservable() }, CALENDAR, PAGE_TEXTS_EN);
  const states: CalendarNameState[] = [];
  screen.name$.subscribe((s) => states.push(s)); // the view subscribes first
  const renamed = (name: string) => renameCalendarResult$.next({ status: 'success', calendarId: CALENDAR.calendarId, name });
  const refused = (reason: 'calendar_name_taken' | 'network') => renameCalendarResult$.next({ status: 'failure', reason, message: 'for a developer' });
  return { screen, renameCalendarResult$, renameCalendar, states, renamed, refused, last: () => states.at(-1)! };
}

describe('CalendarNameScreen', () => {
  useFarBrowserZone();

  it('before start(): nothing shown, the result not heard, nothing sent', () => {
    const { screen, renameCalendar, renameCalendarResult$, states } = screenOf();
    screen.save('Studio Nuovo');
    screen.edited();
    expect([renameCalendar.mock.calls.length, renameCalendarResult$.observed]).toEqual([0, false]);
    expect(states).toEqual([START]);
  });

  it('start() fills the field with the calendar\'s name and sends nothing; a result that came before is not heard', () => {
    const { screen, renameCalendar, renamed, last } = screenOf();
    renamed('An earlier name');
    screen.start();
    expect(last()).toEqual(SHOWN);
    expect(renameCalendar).not.toHaveBeenCalled();
  });

  it('a name that does not follow its rule is said under the field and nothing is sent; a right one clears it', () => {
    const { screen, renameCalendar, last } = screenOf();
    screen.start();
    const filled = last().field;
    screen.save('   ');
    expect(last()).toEqual({ ...SHOWN, refusal: REFUSAL });
    expect(last().field).toBe(filled); // what was typed is left alone
    expect(renameCalendar).not.toHaveBeenCalled();
    screen.save('  Studio Nuovo ');
    expect(last()).toEqual({ ...SHOWN, saving: true });
    expect(renameCalendar.mock.calls).toEqual([['calendar-1', 'Studio Nuovo']]);
  });

  it('a save that went: "saved", the field filled with the name as stored, until the next edit; a save under way is not followed by another', () => {
    const { screen, renameCalendar, renamed, last } = screenOf();
    screen.start();
    screen.save('studio nuovo');
    screen.save('another');
    expect(renameCalendar).toHaveBeenCalledTimes(1);
    renamed('Studio Nuovo');
    expect(last()).toEqual({ ...START, field: { name: 'Studio Nuovo' }, saved: true });
    screen.edited();
    expect(last().saved).toBe(false);
    const states = last();
    screen.edited();
    expect(last()).toBe(states); // nothing new to say
  });

  it('a save that failed: why, in plain words, what was typed kept; the next save clears it', () => {
    const { screen, refused, renamed, last } = screenOf();
    screen.start();
    const filled = last().field;
    screen.save('Studio Bruno');
    refused('calendar_name_taken');
    expect(last()).toEqual({ ...SHOWN, failure: PAGE_TEXTS_EN.failures.reasons.calendar_name_taken });
    expect(last().field).toBe(filled);
    expect(JSON.stringify(last())).not.toContain('for a developer');
    screen.save('Studio Carlo');
    expect(last().failure).toBeNull();
    renamed('Studio Carlo');
    expect(last()).toEqual({ ...START, field: { name: 'Studio Carlo' }, saved: true });
  });

  it('the end of the subscription forgets everything but the name: the next start shows the name of the last save', () => {
    const { screen, renamed, renameCalendarResult$, states, last } = screenOf();
    const started = screen.start();
    screen.save('Studio Nuovo');
    renamed('Studio Nuovo');
    started.unsubscribe();
    expect(last()).toEqual(START);
    expect(renameCalendarResult$.observed).toBe(false);
    const before = states.length;
    screen.save('Studio Altro');
    expect(states).toHaveLength(before);
    screen.start();
    expect(last()).toEqual({ ...START, field: { name: 'Studio Nuovo' } });
  });
});
