import { BehaviorSubject } from 'rxjs';
import type { CalendarPrivacyDialogState } from '../../../src/logic/calendar-privacy.screen';
import { mountCalendarPrivacy, type CalendarPrivacyDeps } from '../../../src/views/calendar-privacy.view';
import { find, useRealPage } from './page';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// The DOM test of the dialog of a calendar's own privacy notice
// (docs/FRONTEND_ARCHITECTURE.md section 8): the real index.html and a fake CalendarPrivacyScreen
// whose stream the test controls and whose method is a spy.

const SCRIPT = '<script>window.hacked = true</script><b>bold</b>';
const FAILURE = 'The server cannot be reached. Check the connection and try again.';
const NOTICE = 'Studio Ada keeps your appointments.\nWrite to the desk.';
const open = (over: Partial<NonNullable<CalendarPrivacyDialogState>> = {}): CalendarPrivacyDialogState => ({ name: 'Studio Ada', loading: false, notice: null, failure: null, ...over });

describe('mountCalendarPrivacy', () => {
  useRealPage();

  const dialog = () => find<HTMLDialogElement>('#calendar-privacy');
  const one = <T extends HTMLElement = HTMLElement>(selector: string) => find<T>(`#calendar-privacy ${selector}`);
  function mounted(first: CalendarPrivacyDialogState = null) {
    const privacy$ = new BehaviorSubject<CalendarPrivacyDialogState>(first);
    const screen = { privacy$: privacy$.asObservable(), close: vi.fn<CalendarPrivacyDeps['close']>() };
    const subscription = mountCalendarPrivacy(dialog(), screen);
    return { privacy$, screen, subscription };
  }
  const parts = () => [one('.loading').hidden, one('.notice').hidden, one('.none').hidden, one('.error').textContent];

  it('closed while the stream says nothing; its title is "Privacy of this calendar" and its button "Close"', () => {
    mounted();
    expect(dialog().open).toBe(false);
    expect([one('h3').textContent, one('.close').textContent, one('.close').getAttribute('type')]).toEqual([PAGE_TEXTS_EN.html.calendarPrivacy.open, 'Close', 'button']);
  });

  it('opened: the calendar\'s name and "Loading…"; then the notice, its lines kept, as text', () => {
    const { privacy$ } = mounted();
    privacy$.next(open({ loading: true }));
    expect(dialog().open).toBe(true);
    expect([one('.name').textContent, ...parts()]).toEqual(['Studio Ada', false, true, true, '']);
    privacy$.next(open({ notice: NOTICE }));
    expect([one('.notice').textContent, ...parts()]).toEqual([NOTICE, true, false, true, '']);
    privacy$.next(open({ name: SCRIPT, notice: SCRIPT }));
    expect([one('.name').textContent, one('.notice').textContent, one('.name').children.length, one('.notice').children.length]).toEqual([SCRIPT, SCRIPT, 0, 0]);
  });

  it('a calendar with no notice: the sentence that says so; a read that failed: why, announced', () => {
    const { privacy$ } = mounted(open());
    expect(parts()).toEqual([true, true, false, '']);
    expect(one('.none').textContent).toBe(PAGE_TEXTS_EN.html.calendarPrivacy.none);
    privacy$.next(open({ failure: FAILURE }));
    expect(parts()).toEqual([true, true, true, FAILURE]);
    expect(one('.error').getAttribute('role')).toBe('alert');
  });

  it('"Close" and the Escape key tell the logic layer, and the dialog closes when the stream says so', () => {
    const { privacy$, screen } = mounted(open({ notice: NOTICE }));
    one('.close').click();
    dialog().dispatchEvent(new Event('cancel'));
    expect(screen.close).toHaveBeenCalledTimes(2);
    expect(dialog().open).toBe(true);
    privacy$.next(null);
    expect([dialog().open, one('.name').textContent, one('.notice').textContent]).toEqual([false, '', '']);
  });

  it('leaving leaves nothing: the page as index.html has it, and the stream not heard', () => {
    const before = document.documentElement.outerHTML;
    const { privacy$, subscription } = mounted(open({ notice: NOTICE }));
    privacy$.next(open({ loading: true, failure: FAILURE }));
    expect(document.documentElement.outerHTML).not.toBe(before);
    subscription.unsubscribe();
    expect([dialog().open, privacy$.observed]).toEqual([false, false]);
    expect(document.documentElement.outerHTML).toBe(before);
  });
});
