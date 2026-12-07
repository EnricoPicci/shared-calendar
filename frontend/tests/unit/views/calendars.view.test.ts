import { BehaviorSubject } from 'rxjs';
import { calendarLists } from '../../../src/logic/calendars.model';
import type { CalendarsState, LeaveState } from '../../../src/logic/calendars.screen';
import { mountCalendars, type CalendarsDeps } from '../../../src/views/calendars.view';
import { personOf } from '../services/fixtures';
import { find, useRealPage } from './page';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// The DOM test of the "Calendars" view (docs/FRONTEND_ARCHITECTURE.md section 8): the real
// index.html and a fake CalendarsScreen whose stream the test controls. What the rows say is
// checked in the logic layer's tests.

const SCRIPT = '<script>window.hacked = true</script><b>bold</b>';
const FAILURE = 'The server cannot be reached. Check the connection and try again.';
const ME = personOf('alice', {
  calendars: [
    { calendarId: 'calendar-1', name: 'Studio', role: 'user', assistant: true, assistantOwnKey: false },
    { calendarId: 'calendar-2', name: 'Palestra', role: 'admin', assistant: true, assistantOwnKey: false },
  ],
  invitations: [{ calendarId: 'calendar-3', name: 'Sala', role: 'user', invitedAt: '2026-11-01T10:00:00.000Z' }],
});
const LISTS = calendarLists(PAGE_TEXTS_EN, ME);
const state = (over: Partial<CalendarsState> = {}): CalendarsState => ({ loading: false, unread: null, calendars: null, none: null, invitations: null, answering: false, failure: null, leave: null, ...over });
const listed = (over: Partial<CalendarsState> = {}) => state({ ...LISTS, ...over });
const ASKING: LeaveState = { question: PAGE_TEXTS_EN.calendars.leaveQuestion('Studio'), leaving: false, failure: null };

function mounted(first: CalendarsState = state()) {
  const calendars$ = new BehaviorSubject<CalendarsState>(first);
  const screen = {
    calendars$: calendars$.asObservable(),
    retry: vi.fn<CalendarsDeps['screen']['retry']>(),
    answer: vi.fn<CalendarsDeps['screen']['answer']>(),
    askLeave: vi.fn<CalendarsDeps['screen']['askLeave']>(),
    confirmLeave: vi.fn<CalendarsDeps['screen']['confirmLeave']>(),
    closeLeave: vi.fn<CalendarsDeps['screen']['closeLeave']>(),
  };
  const root = find('#calendars');
  const privacy = vi.fn<CalendarsDeps['privacy']>();
  const subscription = mountCalendars(root, { screen, addressOf: (calendarId) => `#/calendars/${calendarId}`, privacy });
  return { calendars$, screen, root, subscription, privacy };
}

const one = <T extends HTMLElement = HTMLElement>(selector: string) => find<T>(`#calendars ${selector}`);
const yours = () => [...document.querySelectorAll<HTMLElement>('#calendars .yours .list > li')];
const waiting = () => [...document.querySelectorAll<HTMLElement>('#calendars .invitations .list > li')];
const part = <T extends HTMLElement = HTMLElement>(item: HTMLElement, selector: string) => item.querySelector<T>(selector)!;
const leave = () => one<HTMLDialogElement>('dialog.leave');
const html = () => document.documentElement.outerHTML;

describe('mountCalendars', () => {
  useRealPage();

  describe('the states of calendars$', () => {
    it('nothing yet: no part, no row, no "Loading…", no failure', () => {
      mounted();
      expect([one('.loading').hidden, one('.unread').hidden, one('.invitations').hidden, one('.yours').hidden]).toEqual([true, true, true, true]);
      expect([yours().length, waiting().length]).toEqual([0, 0]);
    });

    it('reading: "Loading…" is shown, announced', () => {
      mounted(state({ loading: true }));
      expect([one('.loading').hidden, one('.loading').getAttribute('role')]).toEqual([false, 'status']);
    });

    it('a read that failed: why, announced, with "Try again", which calls retry()', () => {
      const { screen } = mounted(state({ unread: FAILURE }));
      expect([one('.unread').hidden, one('.unread .error').textContent, one('.unread .error').getAttribute('role')]).toEqual([false, FAILURE, 'alert']);
      one('.retry').click();
      expect(screen.retry).toHaveBeenCalledTimes(1);
    });

    it('the calendars: one row each, in the order given, with the name, the role, the way in, which leads to the calendar and says which; "Leave this calendar" for a User only', () => {
      mounted(listed());
      expect(one('.yours').hidden).toBe(false);
      expect(yours().map((item) => [part(item, '.name').textContent, part(item, '.role').textContent])).toEqual([
        ['Studio', 'User'],
        ['Palestra', 'Administrator'],
      ]);
      expect(yours().map((item) => [part(item, '.open').getAttribute('href'), part(item, '.open').getAttribute('aria-label'), part(item, '.open').textContent])).toEqual([
        ['#/calendars/calendar-1', PAGE_TEXTS_EN.calendars.openLabel('Studio'), PAGE_TEXTS_EN.html.calendars.open],
        ['#/calendars/calendar-2', PAGE_TEXTS_EN.calendars.openLabel('Palestra'), PAGE_TEXTS_EN.html.calendars.open],
      ]);
      expect(yours().map((item) => [part(item, '.ask-leave').hidden, part(item, '.ask-leave').getAttribute('aria-label')])).toEqual([
        [false, PAGE_TEXTS_EN.calendars.leaveLabel('Studio')],
        [true, null],
      ]);
    });

    it('an invitation\'s "Privacy of this calendar" says which calendar, and opens that calendar\'s notice by its identifier and name', () => {
      const { privacy, screen } = mounted(listed());
      const button = part(waiting()[0]!, '.own-notice');
      expect([button.textContent, button.getAttribute('aria-label')]).toEqual(['Privacy of this calendar', PAGE_TEXTS_EN.calendars.privacyLabel('Sala')]);
      button.click();
      expect(privacy.mock.calls).toEqual([['calendar-3', 'Sala']]);
      expect(screen.answer).not.toHaveBeenCalled();
    });

    it('the invitations: one row each, with the calendar, the role offered, and "Accept" and "Decline", which say which calendar', () => {
      mounted(listed());
      expect(one('.invitations').hidden).toBe(false);
      expect(waiting().map((item) => [part(item, '.name').textContent, part(item, '.role').textContent, part(item, '.accept').getAttribute('aria-label'), part(item, '.decline').getAttribute('aria-label')])).toEqual([
        ['Sala', 'User', PAGE_TEXTS_EN.calendars.acceptLabel('Sala'), PAGE_TEXTS_EN.calendars.declineLabel('Sala')],
      ]);
    });

    it('no invitation: their part is hidden; no calendar: the sentence in their part, or no part for a person who is told nothing', () => {
      const { calendars$ } = mounted(state({ calendars: [], invitations: [], none: PAGE_TEXTS_EN.calendars.none }));
      expect([one('.invitations').hidden, one('.yours').hidden, one('.yours .empty').hidden, one('.yours .empty').textContent]).toEqual([true, false, false, PAGE_TEXTS_EN.calendars.none]);
      calendars$.next(state({ calendars: [], invitations: [] }));
      expect([one('.yours').hidden, one('.yours .empty').hidden]).toEqual([true, true]);
    });

    it('an answer under way: the invitations\' buttons are off; a failure of an answer is said in their part, also once none waits', () => {
      const { calendars$ } = mounted(listed({ answering: true }));
      const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('#calendars .invitations .list button')].map((button) => button.disabled);
      // The button of the calendar's privacy notice stays on: it answers nothing.
      expect(buttons()).toEqual([false, true, true]);
      calendars$.next(listed({ failure: FAILURE }));
      expect(buttons()).toEqual([false, false, false]);
      expect([one('.invitations .failure').textContent, one('.invitations .failure').getAttribute('role')]).toEqual([FAILURE, 'alert']);
      calendars$.next(listed({ invitations: [], failure: FAILURE }));
      expect([one('.invitations').hidden, waiting().length]).toEqual([false, 0]);
    });

    it('the rows are redrawn only when a list is another object, so the keyboard stays on a row\'s button', () => {
      const { calendars$ } = mounted(listed());
      const [first] = yours();
      const [invitation] = waiting();
      calendars$.next(listed({ loading: true }));
      expect([yours()[0], waiting()[0]]).toEqual([first, invitation]);
      calendars$.next(listed({ calendars: [...LISTS.calendars] }));
      expect(yours()[0]).not.toBe(first);
      expect(waiting()[0]).toBe(invitation);
      calendars$.next(state({ unread: FAILURE }));
      expect([yours().length, waiting().length]).toEqual([0, 0]);
    });
  });

  describe('the person\'s actions', () => {
    it('"Accept" and "Decline" call answer() with the calendar and the answer', () => {
      const { screen } = mounted(listed());
      part(waiting()[0]!, '.accept').click();
      part(waiting()[0]!, '.decline').click();
      expect(screen.answer.mock.calls).toEqual([
        ['calendar-3', 'accept'],
        ['calendar-3', 'decline'],
      ]);
    });

    it('"Leave this calendar" on a row calls askLeave() with that row, and opens nothing by itself', () => {
      const { screen } = mounted(listed());
      part(yours()[0]!, '.ask-leave').click();
      expect(screen.askLeave.mock.calls).toEqual([[LISTS.calendars[0]]]);
      expect(leave().open).toBe(false);
    });
  });

  describe('the dialog that asks before a leaving', () => {
    it('opens when the logic layer asks, with the question, which describes it; closes when the logic layer says so', () => {
      const { calendars$ } = mounted(listed());
      calendars$.next(listed({ leave: ASKING }));
      expect([leave().open, one('dialog.leave .question').textContent, leave().getAttribute('aria-describedby')]).toEqual([true, ASKING.question, one('dialog.leave .question').id]);
      calendars$.next(listed({ leave: ASKING, loading: true }));
      expect(leave().open).toBe(true);
      calendars$.next(listed());
      expect(leave().open).toBe(false);
    });

    it('"Stay" calls closeLeave(), "Leave this calendar" confirmLeave(), the Escape key closeLeave(); none changes anything by itself', () => {
      const { screen } = mounted(listed({ leave: ASKING }));
      one('dialog.leave .submit').click();
      expect(screen.confirmLeave).toHaveBeenCalledTimes(1);
      one('dialog.leave .keep').click();
      const event = new Event('cancel', { cancelable: true });
      leave().dispatchEvent(event);
      expect(screen.closeLeave).toHaveBeenCalledTimes(2);
      expect([leave().open, event.defaultPrevented]).toEqual([true, false]);
    });

    it('a leaving under way disables its button; a failure is said in the dialog, announced, which stays open', () => {
      const { calendars$ } = mounted(listed({ leave: { ...ASKING, leaving: true } }));
      expect(one<HTMLButtonElement>('dialog.leave .submit').disabled).toBe(true);
      calendars$.next(listed({ leave: { ...ASKING, failure: FAILURE } }));
      expect([one<HTMLButtonElement>('dialog.leave .submit').disabled, one('dialog.leave .error').textContent, one('dialog.leave .error').getAttribute('role'), leave().open]).toEqual([false, FAILURE, 'alert', true]);
    });
  });

  it('names and sentences with <script> are shown as text', () => {
    const evil = { ...LISTS.calendars[0]!, name: SCRIPT, roleText: SCRIPT };
    mounted(state({ calendars: [evil], invitations: [{ ...LISTS.invitations[0]!, name: SCRIPT }], none: SCRIPT, failure: SCRIPT, unread: SCRIPT, leave: { question: SCRIPT, leaving: false, failure: SCRIPT } }));
    expect([part(yours()[0]!, '.name').textContent, part(waiting()[0]!, '.name').textContent, one('dialog.leave .question').textContent, one('.yours .empty').textContent]).toEqual([SCRIPT, SCRIPT, SCRIPT, SCRIPT]);
    expect(document.querySelectorAll('#calendars script, #calendars b')).toHaveLength(0);
  });

  describe('leaving the view', () => {
    it('after unsubscribing nothing is left in the page, which is as index.html has it: no row, no name, the dialog closed and empty', () => {
      const before = html();
      const { calendars$, subscription } = mounted(listed({ loading: true, failure: FAILURE, none: 'None.' }));
      calendars$.next(listed({ unread: FAILURE, answering: true, leave: { ...ASKING, leaving: true, failure: FAILURE } }));
      expect(html()).not.toBe(before);
      subscription.unsubscribe();
      expect(leave().open).toBe(false);
      for (const gone of ['Studio', 'Palestra', 'Sala', 'calendar-1', FAILURE]) expect(html().includes(gone), gone).toBe(false);
      expect(html()).toBe(before);
    });

    it('the stream is not heard any more', () => {
      const { calendars$, subscription } = mounted(listed());
      subscription.unsubscribe();
      expect(calendars$.observed).toBe(false);
    });

    it('the view never shows or hides its own element: that is the shell\'s', () => {
      const { root, subscription } = mounted(listed());
      expect(root.hidden).toBe(true);
      subscription.unsubscribe();
      expect(root.hidden).toBe(true);
    });
  });
});
