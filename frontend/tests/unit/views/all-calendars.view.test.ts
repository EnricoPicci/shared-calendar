import type { CalendarSummary } from '@shared-calendar/shared';
import { BehaviorSubject } from 'rxjs';
import { allCalendarRows } from '../../../src/logic/all-calendars.model';
import type { AllCalendarsState, DeleteState, LookState, RenameState } from '../../../src/logic/all-calendars.screen';
import { mountAllCalendars, type AllCalendarsDeps } from '../../../src/views/all-calendars.view';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { find, submit, useRealPage } from './page';

// The DOM test of the "All calendars" view (docs/FRONTEND_ARCHITECTURE.md section 8): the real
// index.html and a fake AllCalendarsScreen whose stream the test controls and whose methods are
// spies. What the rows say, and what is accepted, are checked in the logic layer's tests.

const SCRIPT = '<script>window.hacked = true</script><b>bold</b>';
const FAILURE = 'The server cannot be reached. Check the connection and try again.';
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
const ROWS = allCalendarRows(PAGE_TEXTS_EN, [
  calendar('calendar-1', 'Studio Ada'),
  calendar('calendar-2', 'Studio Nuovo', { administrator: { email: 'nuova@example.com', status: 'pending' }, userCount: 0 }),
  calendar('calendar-3', 'Studio Vecchio', { state: 'deleting', administrator: { email: '', status: 'declined' }, userCount: 1 }),
]);
const state = (over: Partial<AllCalendarsState> = {}): AllCalendarsState => ({
  loading: false,
  unread: null,
  rows: null,
  empty: null,
  fields: { name: '', email: '' },
  refusals: { name: null, email: null },
  look: null,
  rename: null,
  remove: null,
  ...over,
});
const listed = (over: Partial<AllCalendarsState> = {}) => state({ rows: ROWS, ...over });
const LOOK: LookState = { question: PAGE_TEXTS_EN.all.createQuestion('Studio Sala', 'sala@example.com'), sending: false, answer: null, failure: null };
const WENT: LookState = { ...LOOK, answer: PAGE_TEXTS_EN.all.createdAnswer('Studio Sala', 'sala@example.com') };
const RENAME: RenameState = { name: 'Studio Ada', saving: false, refusal: null, failure: null };
const DELETE: DeleteState = { question: PAGE_TEXTS_EN.all.deleteQuestion('Studio Ada'), deleting: false, failure: null };

function mounted(first: AllCalendarsState = state()) {
  const all$ = new BehaviorSubject<AllCalendarsState>(first);
  const screen = {
    all$: all$.asObservable(),
    retry: vi.fn<AllCalendarsDeps['screen']['retry']>(),
    typed: vi.fn<AllCalendarsDeps['screen']['typed']>(),
    create: vi.fn<AllCalendarsDeps['screen']['create']>(),
    resend: vi.fn<AllCalendarsDeps['screen']['resend']>(),
    confirm: vi.fn<AllCalendarsDeps['screen']['confirm']>(),
    closeLook: vi.fn<AllCalendarsDeps['screen']['closeLook']>(),
    askRename: vi.fn<AllCalendarsDeps['screen']['askRename']>(),
    rename: vi.fn<AllCalendarsDeps['screen']['rename']>(),
    closeRename: vi.fn<AllCalendarsDeps['screen']['closeRename']>(),
    askDelete: vi.fn<AllCalendarsDeps['screen']['askDelete']>(),
    confirmDelete: vi.fn<AllCalendarsDeps['screen']['confirmDelete']>(),
    closeDelete: vi.fn<AllCalendarsDeps['screen']['closeDelete']>(),
  };
  const root = find('#all-calendars');
  const subscription = mountAllCalendars(root, { screen, addressOf: (calendarId) => `#/calendars/${calendarId}` });
  return { all$, screen, root, subscription };
}

const one = <T extends HTMLElement = HTMLElement>(selector: string) => find<T>(`#all-calendars ${selector}`);
const items = () => [...document.querySelectorAll<HTMLElement>('#all-calendars .list > li')];
const part = <T extends HTMLElement = HTMLElement>(item: HTMLElement, selector: string) => item.querySelector<T>(selector)!;
const field = (name: string) => one<HTMLInputElement>(`[name="${name}"]`);
const dialog = (name: string) => one<HTMLDialogElement>(`dialog.${name}`);
const html = () => document.documentElement.outerHTML;
const BUTTONS = ['.open', '.ask-resend', '.ask-rename', '.ask-delete', '.ask-delete-again'];

describe('mountAllCalendars', () => {
  useRealPage();

  describe('the states of all$', () => {
    it('nothing yet: no row, no "Loading…", no failure, no sentence, every dialog closed, the form empty', () => {
      mounted();
      expect([one('.loading').hidden, one('.unread').hidden, one('.empty').hidden, items().length]).toEqual([true, true, true, 0]);
      expect(['look', 'rename', 'delete'].map((name) => dialog(name).open)).toEqual([false, false, false]);
      expect([field('name').value, field('keeperEmail').value]).toEqual(['', '']);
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

    it('no calendar: the sentence of an empty list', () => {
      mounted(state({ rows: [], empty: PAGE_TEXTS_EN.all.none }));
      expect([one('.empty').hidden, one('.empty').textContent, items().length]).toEqual([false, 'There are no calendars yet.', 0]);
    });

    it('the calendars: one row each, in the order given, with the name, the Administrator, the Users, the keys of its assistant and "being deleted" when it is', () => {
      mounted(listed());
      expect(items().map((item) => ['.name', '.keeper', '.users', '.keys', '.status'].map((selector) => part(item, selector).textContent))).toEqual([
        ['Studio Ada', 'Administrator: ada@example.com (accepted)', '2 users', "Assistant: the platform's key", ''],
        ['Studio Nuovo', 'Administrator: nuova@example.com (invited)', '0 users', "Assistant: the platform's key", ''],
        ['Studio Vecchio', 'No Administrator', '1 user', "Assistant: the platform's key", 'being deleted'],
      ]);
    });

    it('a row offers what its calendar can do: the way in, "Send again" while the invitation waits, "Rename" and "Delete"; a calendar being deleted only "Delete again"', () => {
      mounted(listed());
      expect(items().map((item) => BUTTONS.map((selector) => !part(item, selector).hidden))).toEqual([
        [true, false, true, true, false],
        [true, true, true, true, false],
        [false, false, false, false, true],
      ]);
      const [ada, , going] = items() as [HTMLElement, HTMLElement, HTMLElement];
      expect([part(ada, '.open').getAttribute('href'), part(ada, '.open').getAttribute('aria-label'), part(ada, '.open').textContent]).toEqual(['#/calendars/calendar-1', 'Open Studio Ada', 'Open']);
      expect([part(ada, '.ask-rename').getAttribute('aria-label'), part(ada, '.ask-delete').getAttribute('aria-label')]).toEqual(['Rename Studio Ada', 'Delete Studio Ada']);
      expect([part(going, '.open').hasAttribute('href'), part(going, '.ask-delete-again').getAttribute('aria-label'), part(going, '.ask-delete-again').textContent]).toEqual([false, 'Start the deletion of Studio Vecchio again', 'Delete again']);
    });

    it('the same rows again redraw nothing; other rows are drawn', () => {
      const { all$ } = mounted(listed());
      const first = items()[0];
      all$.next(listed({ loading: true }));
      expect(items()[0]).toBe(first);
      all$.next(listed({ rows: ROWS.slice(1) }));
      expect(items().map((item) => part(item, '.name').textContent)).toEqual(['Studio Nuovo', 'Studio Vecchio']);
    });

    it('a name and an address with markup are shown as text', () => {
      const rows = allCalendarRows(PAGE_TEXTS_EN, [calendar('calendar-9', SCRIPT, { administrator: { email: SCRIPT, status: 'pending' } })]);
      mounted(state({ rows, look: { ...LOOK, question: SCRIPT }, remove: { ...DELETE, question: SCRIPT } }));
      expect(part(items()[0]!, '.name').textContent).toBe(SCRIPT);
      expect(part(items()[0]!, '.keeper').textContent).toContain(SCRIPT);
      expect([one('dialog.look .question').textContent, one('dialog.delete .question').textContent]).toEqual([SCRIPT, SCRIPT]);
      expect(document.querySelector('#all-calendars script, #all-calendars b')).toBeNull();
    });
  });

  describe('the form', () => {
    it('"New calendar" sends both fields as they are, and the page is not loaded again; every change of the form is told', () => {
      const { screen } = mounted(listed());
      field('name').value = ' Studio Sala ';
      field('keeperEmail').value = 'Sala@Example.com';
      one<HTMLFormElement>('form.create').dispatchEvent(new Event('input', { bubbles: true }));
      expect(screen.typed.mock.calls).toEqual([[' Studio Sala ', 'Sala@Example.com']]);
      expect(submit(one<HTMLFormElement>('form.create')).prevented).toBe(true);
      expect(screen.create.mock.calls).toEqual([[' Studio Sala ', 'Sala@Example.com']]);
    });

    it('a field in fault: its sentence under it, announced, and the field marked; right again, both go', () => {
      const { all$ } = mounted(listed({ refusals: { name: 'A name is needed.', email: 'An address is needed.' } }));
      expect([one('.name-field .refusal').textContent, one('.email-field .refusal').textContent]).toEqual(['A name is needed.', 'An address is needed.']);
      expect([field('name').getAttribute('aria-invalid'), field('keeperEmail').getAttribute('aria-invalid'), one('.name-field .refusal').getAttribute('role')]).toEqual(['true', 'true', 'alert']);
      all$.next(listed());
      expect([one('.name-field .refusal').textContent, field('name').hasAttribute('aria-invalid'), field('keeperEmail').hasAttribute('aria-invalid')]).toEqual(['', false, false]);
    });

    it('what is being typed is left alone by a notification; the form is filled only when the stream brings other fields', () => {
      const first = listed();
      const { all$ } = mounted(first);
      field('name').value = 'Studio Sa';
      all$.next({ ...first, loading: true });
      expect(field('name').value).toBe('Studio Sa');
      all$.next(listed({ fields: { name: '', email: '' } }));
      expect(field('name').value).toBe('');
    });
  });

  describe('the last look', () => {
    it('opens with the question, "Back" and "Confirm"; "Confirm" calls confirm(), "Back" and the Escape key closeLook()', () => {
      const { screen } = mounted(listed({ look: LOOK }));
      expect([dialog('look').open, one('dialog.look .question').textContent, one('dialog.look .back').hidden, one('dialog.look .submit').hidden, one('dialog.look .done').hidden]).toEqual([true, LOOK.question, false, false, true]);
      expect([one('dialog.look h3').textContent, one('dialog.look h3').hidden]).toEqual([PAGE_TEXTS_EN.html.availability.confirmTitle, false]);
      one('dialog.look .submit').click();
      expect(screen.confirm).toHaveBeenCalledTimes(1);
      one('dialog.look .back').click();
      dialog('look').dispatchEvent(new Event('cancel'));
      expect(screen.closeLook).toHaveBeenCalledTimes(2);
    });

    it('under way: "Confirm" and "New calendar" are off', () => {
      mounted(listed({ look: { ...LOOK, sending: true } }));
      expect([one<HTMLButtonElement>('dialog.look .submit').disabled, one<HTMLButtonElement>('form.create .submit').disabled]).toEqual([true, true]);
    });

    it('it went: the answer takes the place of the title and the question, announced when the reader is free, and "Close" alone stays, with the keyboard on it', () => {
      const { all$, screen } = mounted(listed({ look: LOOK }));
      all$.next(listed({ look: WENT }));
      expect([one('dialog.look .answer').textContent, one('dialog.look .answer').getAttribute('role'), one('dialog.look .question').hidden]).toEqual([WENT.answer, 'status', true]);
      expect([one('dialog.look .back').hidden, one('dialog.look .submit').hidden, one('dialog.look .done').hidden]).toEqual([true, true, false]);
      expect(one('dialog.look h3').hidden).toBe(true);
      expect(document.activeElement).toBe(one('dialog.look .done'));
      all$.next(listed({ look: WENT, loading: true })); // the keyboard is not taken again
      one('dialog.look .done').click();
      expect(screen.closeLook).toHaveBeenCalledTimes(1);
    });

    it('a failure is said in the dialog, which stays open; closed by the logic layer, it closes', () => {
      const { all$ } = mounted(listed({ look: { ...LOOK, failure: FAILURE } }));
      expect([dialog('look').open, one('dialog.look .error').textContent, one('dialog.look h3').hidden]).toEqual([true, FAILURE, false]);
      all$.next(listed());
      expect([dialog('look').open, one('dialog.look .error').textContent]).toEqual([false, '']);
    });
  });

  describe('a row\'s buttons and their dialogs', () => {
    it('"Send again", "Rename", "Delete" and "Delete again" tell the logic layer which row', () => {
      const { screen } = mounted(listed());
      const [ada, fresh, going] = items() as [HTMLElement, HTMLElement, HTMLElement];
      part(fresh, '.ask-resend').click();
      part(ada, '.ask-rename').click();
      part(ada, '.ask-delete').click();
      part(going, '.ask-delete-again').click();
      expect([screen.resend.mock.calls, screen.askRename.mock.calls, screen.askDelete.mock.calls]).toEqual([[[ROWS[1]]], [[ROWS[0]]], [[ROWS[0]], [ROWS[2]]]]);
    });

    it('the dialog that renames opens with the calendar\'s name in its field; "Save" sends what the field holds, "Cancel" and the Escape key close', () => {
      const { all$, screen } = mounted(listed({ rename: RENAME }));
      expect([dialog('rename').open, field('newName').value]).toEqual([true, 'Studio Ada']);
      field('newName').value = 'Studio Ada Due';
      all$.next(listed({ rename: RENAME, loading: true })); // what is being typed is left alone
      expect(field('newName').value).toBe('Studio Ada Due');
      expect(submit(one<HTMLFormElement>('dialog.rename form')).prevented).toBe(true);
      expect(screen.rename.mock.calls).toEqual([['Studio Ada Due']]);
      one('dialog.rename .cancel').click();
      dialog('rename').dispatchEvent(new Event('cancel'));
      expect(screen.closeRename).toHaveBeenCalledTimes(2);
    });

    it('a rename refused, under way, failed and done: the refusal under the field, "Save" off, the failure, then the dialog closed', () => {
      const { all$ } = mounted(listed({ rename: { ...RENAME, refusal: 'A name is needed.' } }));
      expect([one('dialog.rename .refusal').textContent, field('newName').getAttribute('aria-invalid')]).toEqual(['A name is needed.', 'true']);
      all$.next(listed({ rename: { ...RENAME, saving: true } }));
      expect([one<HTMLButtonElement>('dialog.rename .submit').disabled, field('newName').hasAttribute('aria-invalid')]).toEqual([true, false]);
      all$.next(listed({ rename: { ...RENAME, failure: FAILURE } }));
      expect([one('dialog.rename .failure').textContent, one<HTMLButtonElement>('dialog.rename .submit').disabled]).toEqual([FAILURE, false]);
      all$.next(listed());
      expect(dialog('rename').open).toBe(false);
    });

    it('the dialog that deletes opens with its question and an empty field, each time; "Delete" sends the name typed, "Keep" and the Escape key close', () => {
      const { all$, screen } = mounted(listed({ remove: DELETE }));
      expect([dialog('delete').open, one('dialog.delete .question').textContent, field('typedName').value]).toEqual([true, DELETE.question, '']);
      expect(dialog('delete').getAttribute('aria-describedby')).toBe(one('dialog.delete .question').id);
      field('typedName').value = 'Studio Ada';
      expect(submit(one<HTMLFormElement>('dialog.delete form')).prevented).toBe(true);
      expect(screen.confirmDelete.mock.calls).toEqual([['Studio Ada']]);
      one('dialog.delete .keep').click();
      dialog('delete').dispatchEvent(new Event('cancel'));
      expect(screen.closeDelete).toHaveBeenCalledTimes(2);
      all$.next(listed());
      all$.next(listed({ remove: DELETE }));
      expect(field('typedName').value).toBe('');
    });

    it('a deletion under way and refused: "Delete" off, then why, in the dialog, which stays open', () => {
      const { all$ } = mounted(listed({ remove: { ...DELETE, deleting: true } }));
      expect(one<HTMLButtonElement>('dialog.delete .submit').disabled).toBe(true);
      all$.next(listed({ remove: { ...DELETE, failure: PAGE_TEXTS_EN.failures.reasons.name_mismatch } }));
      expect([dialog('delete').open, one('dialog.delete .error').textContent, one<HTMLButtonElement>('dialog.delete .submit').disabled]).toEqual([true, PAGE_TEXTS_EN.failures.reasons.name_mismatch, false]);
    });
  });

  describe('leaving the view', () => {
    it('nothing is left in the page: no row, no name, no address, every dialog closed and empty, the forms as index.html has them', () => {
      const before = html();
      const { all$, subscription } = mounted(listed({ loading: true, refusals: { name: 'A name is needed.', email: 'An address is needed.' }, look: { ...LOOK, sending: true }, rename: { ...RENAME, saving: true, refusal: 'Refused.', failure: FAILURE }, remove: { ...DELETE, deleting: true, failure: FAILURE } }));
      field('name').value = 'Studio Sala';
      field('keeperEmail').value = 'sala@example.com';
      field('typedName').value = 'Studio Ada';
      all$.next(listed({ look: WENT, unread: FAILURE, empty: 'Nothing.' }));
      expect(html()).not.toBe(before);
      subscription.unsubscribe();
      expect(['look', 'rename', 'delete'].map((name) => dialog(name).open)).toEqual([false, false, false]);
      expect(['name', 'keeperEmail', 'newName', 'typedName'].map((name) => field(name).value)).toEqual(['', '', '', '']);
      for (const gone of ['Studio Ada', 'ada@example.com', 'Studio Sala', 'sala@example.com', 'A name is needed.']) expect(html().includes(gone), gone).toBe(false);
      expect(html()).toBe(before);
    });

    it('the stream is not heard any more', () => {
      const { all$, subscription } = mounted(listed());
      subscription.unsubscribe();
      expect(all$.observed).toBe(false);
    });

    it('the view never shows or hides its own element: that is the shell\'s', () => {
      const { root, subscription } = mounted(listed());
      expect(root.hidden).toBe(true);
      subscription.unsubscribe();
      expect(root.hidden).toBe(true);
    });

    it('mounted again on the same element, it listens to the new objects only', () => {
      const first = mounted(listed());
      first.subscription.unsubscribe();
      const second = mounted(listed({ rows: ROWS.slice(0, 1) }));
      one('.retry').click();
      submit(one<HTMLFormElement>('form.create'));
      expect([first.screen.retry.mock.calls.length, first.screen.create.mock.calls.length]).toEqual([0, 0]);
      expect([second.screen.retry.mock.calls.length, second.screen.create.mock.calls.length]).toEqual([1, 1]);
      expect(items()).toHaveLength(1);
    });
  });
});
