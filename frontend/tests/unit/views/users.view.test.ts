import type { CalendarUser } from '@shared-calendar/shared';
import { BehaviorSubject } from 'rxjs';
import { userRows } from '../../../src/logic/users.model';
import type { InviteState, UsersState } from '../../../src/logic/users.screen';
import type { RemoveUserState } from '../../../src/services/users.types';
import { mountUsers, type UsersDeps } from '../../../src/views/users.view';
import { find, submit, useRealPage } from './page';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// The DOM test of the users view (docs/FRONTEND_ARCHITECTURE.md section 8): the real
// index.html, a fake UsersScreen whose stream the test controls, and the part of the
// UsersService the view uses, with the removal's state stream, which keeps its last value, as the
// real one does. What an address is and the words of a refusal are checked in the logic layer's
// tests.

const SCRIPT = '<script>window.hacked = true</script><b>bold</b>';
const FAILURE = 'The server cannot be reached. Check the connection and try again.';
const AT = '2026-11-01T10:00:00.000Z';

// The field's object stays the same from one state to the next unless a test brings another:
// another object is what tells the view to fill the field again.
const FIELD = { email: '' };
const state = (over: Partial<UsersState> = {}): UsersState => ({ loading: false, unread: null, rows: null, empty: null, field: FIELD, refusal: null, invite: null, ...over });
// A person's invitation waits when their name starts with "new", was declined when it starts
// with "no"; the others accepted, each with details made from the name.
const user = (name: string): CalendarUser => {
  const waiting = { userId: `id-${name}`, email: `${name}@example.com`, invitedAt: AT };
  if (name.startsWith('new')) return { ...waiting, status: 'pending' };
  if (name.startsWith('no')) return { ...waiting, status: 'declined' };
  return { ...waiting, status: 'accepted', givenName: `Given-${name}`, familyName: `Family-${name}`, address: `Street of ${name}\nTown`, acceptedAt: AT };
};
const rows = (...names: string[]) => userRows(PAGE_TEXTS_EN.users, names.map(user));
const TWO = rows('alice', 'bob');
const listed = (over: Partial<UsersState> = {}) => state({ rows: TWO, ...over });
// The invitation's dialog as the logic layer describes it: asking, sending, gone, failed.
const ASKING: InviteState = { question: PAGE_TEXTS_EN.users.inviteQuestion('carol@example.com'), sending: false, answer: null, failure: null };
const SENDING: InviteState = { ...ASKING, sending: true };
const WENT: InviteState = { ...ASKING, answer: PAGE_TEXTS_EN.users.invitedAnswer('carol@example.com') };
const FAILED: InviteState = { ...ASKING, failure: FAILURE };

function mounted(first: UsersState = state(), removal: RemoveUserState = { status: 'idle' }) {
  const users$ = new BehaviorSubject<UsersState>(first);
  const removeUserState$ = new BehaviorSubject<RemoveUserState>(removal);
  const screen = {
    users$: users$.asObservable(),
    invite: vi.fn<UsersDeps['screen']['invite']>(),
    typed: vi.fn<UsersDeps['screen']['typed']>(),
    retry: vi.fn<UsersDeps['screen']['retry']>(),
    resend: vi.fn<UsersDeps['screen']['resend']>(),
    confirm: vi.fn<UsersDeps['screen']['confirm']>(),
    closeInvite: vi.fn<UsersDeps['screen']['closeInvite']>(),
  };
  const users = { removeUser: vi.fn<UsersDeps['users']['removeUser']>(), removeUserState$: removeUserState$.asObservable() };
  const root = find('#users');
  const subscription = mountUsers(root, { screen, users, texts: PAGE_TEXTS_EN });
  return { users$, removeUserState$, screen, users, root, subscription };
}

const one = <T extends HTMLElement = HTMLElement>(selector: string) => find<T>(`#users ${selector}`);
const form = () => one<HTMLFormElement>('form.create');
const field = () => one<HTMLInputElement>('[name="email"]');
const refusal = () => one('.email-field .refusal');
const items = () => [...document.querySelectorAll<HTMLElement>('#users .list > li')];
const textsOf = (item: HTMLElement) => ['name', 'email', 'address', 'status'].map((part) => item.querySelector(`.${part}`)!.textContent);
const rowOf = (name: string) => items().find((item) => item.querySelector('.email')!.textContent === `${name}@example.com`)!;
const removeOf = (name: string) => rowOf(name).querySelector<HTMLButtonElement>('.ask-remove')!;
const resendOf = (name: string) => rowOf(name).querySelector<HTMLButtonElement>('.ask-resend')!;
const invite = () => one<HTMLDialogElement>('dialog.invite');
const inviteButton = (name: string) => one<HTMLButtonElement>(`dialog.invite .${name}`);
// Which of the dialog's three buttons are offered.
const offered = () => ['back', 'submit', 'done'].filter((name) => !inviteButton(name).hidden);
const remove = () => one<HTMLDialogElement>('dialog.delete');
const removeSubmit = () => one<HTMLButtonElement>('dialog.delete .submit');
const html = () => document.documentElement.outerHTML;
// Whether a text is anywhere in the page: in its source, attributes included, in what a field
// holds, or in the address.
const anywhere = (text: string) =>
  html().includes(text) ||
  [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select')].some((held) => held.value.includes(text)) ||
  window.location.href.includes(text) ||
  document.title.includes(text);
// Types an address and presses "Invite".
const ask = (text: string) => {
  field().value = text;
  return submit(form());
};

describe('mountUsers', () => {
  useRealPage();

  describe('the states of users$', () => {
    it('nothing yet: the form, usable; no row, no "Loading…", no failure', () => {
      mounted();
      expect([one('.loading').hidden, one('.unread').hidden, one('.empty').hidden]).toEqual([true, true, true]);
      expect(items()).toHaveLength(0);
      expect([field().value, field().hasAttribute('aria-invalid'), refusal().textContent, one<HTMLButtonElement>('form.create .submit').disabled]).toEqual(['', false, '', false]);
      expect(one('form.create .submit').textContent).toBe('Invite');
    });

    it('reading: "Loading…" is shown, announced', () => {
      mounted(state({ loading: true }));
      expect([one('.loading').hidden, one('.loading').getAttribute('role')]).toEqual([false, 'status']);
    });

    it('a read that failed: why, announced, in the place of the list, with "Try again"; the form stays usable', () => {
      mounted(state({ unread: FAILURE }));
      expect([one('.unread').hidden, one('.unread .error').textContent, one('.unread .error').getAttribute('role')]).toEqual([false, FAILURE, 'alert']);
      expect(items()).toHaveLength(0);
      expect(one<HTMLButtonElement>('form.create .submit').disabled).toBe(false);
    });

    it('the list: one row per person, in the order given; one who accepted with the name, the e-mail, the postal address and the state; one invited or who declined with the e-mail and the state alone', () => {
      mounted(state({ rows: rows('alice', 'newbob', 'nocarol') }));
      expect(items().map(textsOf)).toEqual([
        ['Given-alice Family-alice', 'alice@example.com', 'Street of alice\nTown', 'accepted'],
        ['', 'newbob@example.com', '', 'invited'],
        ['', 'nocarol@example.com', '', 'declined'],
      ]);
      expect(items().map((item) => item.className)).toEqual(['user-row is-accepted', 'user-row is-pending', 'user-row is-declined']);
    });

    it('"Send again" is offered on an invitation that waits only; each button says whom it is about', () => {
      mounted(state({ rows: rows('alice', 'newbob', 'nocarol') }));
      expect(['alice', 'newbob', 'nocarol'].map((name) => resendOf(name).hidden)).toEqual([true, false, true]);
      expect(resendOf('newbob').getAttribute('aria-label')).toBe('Send the invitation to newbob@example.com again');
      expect(resendOf('alice').hasAttribute('aria-label')).toBe(false);
      expect(['alice', 'newbob'].map((name) => removeOf(name).getAttribute('aria-label'))).toEqual(['Remove Given-alice Family-alice', 'Remove newbob@example.com']);
      expect([removeOf('alice').textContent, resendOf('newbob').textContent]).toEqual(['Remove', 'Send again']);
    });

    it('an empty list: its sentence, and no row', () => {
      mounted(state({ rows: [], empty: PAGE_TEXTS_EN.users.noUsers }));
      expect([one('.empty').hidden, one('.empty').textContent]).toEqual([false, PAGE_TEXTS_EN.users.noUsers]);
      expect(items()).toHaveLength(0);
    });

    it('an invitation under way: "Invite" and "Confirm" are disabled, and what is typed stays', () => {
      const { users$ } = mounted(listed());
      field().value = 'carol@example.com';
      users$.next(listed({ invite: SENDING }));
      expect([one<HTMLButtonElement>('form.create .submit').disabled, inviteButton('submit').disabled, field().value]).toEqual([true, true, 'carol@example.com']);
      users$.next(listed({ invite: ASKING }));
      expect([one<HTMLButtonElement>('form.create .submit').disabled, inviteButton('submit').disabled]).toEqual([false, false]);
    });
  });

  describe('the address field in fault', () => {
    it('its sentence is under it, announced, and the field is marked; it goes when the stream says so, and what was typed stays', () => {
      const { users$ } = mounted();
      field().value = 'carol';
      users$.next(state({ refusal: 'Not an address.' }));
      expect([refusal().textContent, refusal().getAttribute('role'), field().getAttribute('aria-invalid'), field().value]).toEqual(['Not an address.', 'alert', 'true', 'carol']);
      users$.next(state());
      expect([refusal().textContent, field().hasAttribute('aria-invalid'), field().value]).toEqual(['', false, 'carol']);
    });
  });

  describe('"Invite"', () => {
    it('calls invite() with the field\'s text as it is, once, and changes nothing on screen by itself; the browser does not send the form', () => {
      const { screen } = mounted(listed());
      const before = one('.list').innerHTML;
      expect(ask('Carol@Example.com').prevented).toBe(true);
      expect(screen.invite.mock.calls).toEqual([['Carol@Example.com']]);
      expect([one('.list').innerHTML, field().value, invite().open]).toEqual([before, 'Carol@Example.com', false]);
    });

    it('an empty field goes as an empty text: the view checks nothing', () => {
      const { screen } = mounted();
      ask('');
      expect(screen.invite).toHaveBeenCalledWith('');
    });

    it('typing calls typed() with the field\'s text', () => {
      const { screen } = mounted();
      field().value = 'car';
      form().dispatchEvent(new Event('input', { bubbles: true }));
      expect(screen.typed.mock.calls).toEqual([['car']]);
    });

    it('the field is emptied only when the stream brings another object for it', () => {
      const { users$ } = mounted(listed());
      field().value = 'carol@example.com';
      users$.next(listed({ loading: true }));
      expect(field().value).toBe('carol@example.com');
      users$.next(listed({ field: { email: '' } }));
      expect(field().value).toBe('');
    });

    it('"Try again" calls retry(), once, and nothing else', () => {
      const { screen } = mounted(state({ unread: FAILURE }));
      one('.retry').click();
      expect(screen.retry).toHaveBeenCalledTimes(1);
      expect(screen.invite).not.toHaveBeenCalled();
    });
  });

  describe('the invitation\'s dialog', () => {
    it('opens when the logic layer asks: the address in its question, which describes it; "Back" and "Confirm" offered; no answer, no failure', () => {
      const { users$ } = mounted(listed());
      expect(invite().open).toBe(false);
      users$.next(listed({ invite: ASKING }));
      expect(invite().open).toBe(true);
      expect(one('dialog.invite .question').textContent).toBe(ASKING.question);
      expect(invite().getAttribute('aria-describedby')).toBe(one('dialog.invite .question').id);
      expect(offered()).toEqual(['back', 'submit']);
      expect([one('dialog.invite h3').textContent, one('dialog.invite h3').hidden]).toEqual([PAGE_TEXTS_EN.html.users.inviteTitle, false]);
      expect([one('dialog.invite .answer').textContent, one('dialog.invite .error').textContent]).toEqual(['', '']);
    });

    it('"Confirm" calls confirm(), once; "Back" calls closeInvite(); neither changes anything by itself', () => {
      const { screen } = mounted(listed({ invite: ASKING }));
      inviteButton('submit').click();
      expect(screen.confirm).toHaveBeenCalledTimes(1);
      expect(invite().open).toBe(true);
      inviteButton('back').click();
      expect(screen.closeInvite).toHaveBeenCalledTimes(1);
      expect(invite().open).toBe(true);
    });

    it('the Escape key tells the logic layer: the cancel event calls closeInvite(), and is not refused', () => {
      const { screen } = mounted(listed({ invite: ASKING }));
      const event = new Event('cancel', { cancelable: true });
      invite().dispatchEvent(event);
      expect(screen.closeInvite).toHaveBeenCalledTimes(1);
      expect(event.defaultPrevented).toBe(false);
    });

    it('closes when the logic layer says so, and opens again at the next asking', () => {
      const { users$ } = mounted(listed({ invite: ASKING }));
      users$.next(listed());
      expect(invite().open).toBe(false);
      users$.next(listed({ invite: ASKING }));
      expect(invite().open).toBe(true);
    });

    it('a failure: its sentence, announced, the dialog still open with "Back" and "Confirm"', () => {
      mounted(listed({ invite: FAILED }));
      expect([one('dialog.invite .error').textContent, one('dialog.invite .error').getAttribute('role'), invite().open]).toEqual([FAILURE, 'alert', true]);
      expect(offered()).toEqual(['back', 'submit']);
    });

    it('the invitation went: where, as a status, in the place of the title and the question; "Close" alone, which has the keyboard and calls closeInvite()', () => {
      const { users$, screen } = mounted(listed({ invite: SENDING }));
      users$.next(listed({ invite: WENT }));
      expect([one('dialog.invite .answer').textContent, one('dialog.invite .answer').getAttribute('role'), one('dialog.invite .question').hidden]).toEqual([WENT.answer, 'status', true]);
      expect(offered()).toEqual(['done']);
      expect(one('dialog.invite h3').hidden).toBe(true);
      expect(document.activeElement).toBe(inviteButton('done'));
      // The next notification leaves the keyboard where the person put it since.
      inviteButton('back').focus();
      users$.next(listed({ invite: WENT, loading: true }));
      expect(document.activeElement).not.toBe(inviteButton('done'));
      inviteButton('done').click();
      expect(screen.closeInvite).toHaveBeenCalledTimes(1);
      // Asked again, the dialog is as at its first opening.
      users$.next(listed());
      users$.next(listed({ invite: ASKING }));
      expect(offered()).toEqual(['back', 'submit']);
      expect(one('dialog.invite .question').hidden).toBe(false);
    });

    it('a row\'s "Send again" calls resend() with that row, and opens nothing by itself', () => {
      const list = rows('alice', 'newbob');
      const { screen } = mounted(state({ rows: list }));
      resendOf('newbob').click();
      expect(screen.resend.mock.calls).toEqual([[list[1]]]);
      expect(invite().open).toBe(false);
      resendOf('alice').click();
      expect(screen.resend).toHaveBeenCalledTimes(1);
    });

    it('a list that arrives behind the open dialog redraws the rows and leaves the dialog as it is', () => {
      const { users$ } = mounted(listed({ invite: ASKING }));
      users$.next(state({ rows: rows('alice'), invite: ASKING }));
      expect(items()).toHaveLength(1);
      expect([invite().open, one('dialog.invite .question').textContent]).toEqual([true, ASKING.question]);
    });
  });

  describe('the dialog that removes', () => {
    it('a row\'s "Remove" opens it with that person\'s question, which describes it, and calls nothing; the question of an invitation only withdraws', () => {
      const { users } = mounted(state({ rows: rows('alice', 'newbob') }));
      removeOf('alice').click();
      expect(remove().open).toBe(true);
      expect(one('dialog.delete .question').textContent).toBe(PAGE_TEXTS_EN.users.removeQuestion('Given-alice Family-alice'));
      expect(one('dialog.delete .question').textContent).toContain('cancelled');
      expect(remove().getAttribute('aria-describedby')).toBe(one('dialog.delete .question').id);
      expect(users.removeUser).not.toHaveBeenCalled();
      remove().close();
      removeOf('newbob').click();
      expect(one('dialog.delete .question').textContent).toBe(PAGE_TEXTS_EN.users.withdrawQuestion('newbob@example.com'));
    });

    it('"Keep" closes it with no call; so does the Escape key', () => {
      const { users } = mounted(listed());
      removeOf('alice').click();
      one('dialog.delete .keep').click();
      expect(remove().open).toBe(false);
      removeOf('alice').click();
      remove().close();
      expect(users.removeUser).not.toHaveBeenCalled();
    });

    it('"Remove" calls removeUser() with the person the dialog is about, once, and changes nothing by itself', () => {
      const { users } = mounted(listed());
      removeOf('bob').click();
      removeSubmit().click();
      expect(users.removeUser.mock.calls).toEqual([['id-bob']]);
      expect([remove().open, items().length]).toEqual([true, 2]);
    });

    it('while a removal is under way "Remove" is disabled, and the dialog stays open; a failure is said in it, in plain words, and it can be asked again', () => {
      const { users, removeUserState$ } = mounted(listed());
      removeOf('bob').click();
      removeSubmit().click();
      removeUserState$.next({ status: 'pending', userId: 'id-bob' });
      expect([removeSubmit().disabled, remove().open]).toEqual([true, true]);
      removeUserState$.next({ status: 'failure', reason: 'network', message: 'for a developer' });
      expect([removeSubmit().disabled, remove().open, one('dialog.delete .error').textContent]).toEqual([false, true, FAILURE]);
      removeSubmit().click();
      expect(users.removeUser).toHaveBeenCalledTimes(2);
      removeUserState$.next({ status: 'pending', userId: 'id-bob' });
      expect(one('dialog.delete .error').textContent).toBe('');
    });

    it('its success closes it; the row goes when the stream brings the list without it', () => {
      const { users$, removeUserState$ } = mounted(listed());
      removeOf('bob').click();
      removeSubmit().click();
      removeUserState$.next({ status: 'success', userId: 'id-bob' });
      expect([remove().open, items().length]).toEqual([false, 2]);
      users$.next(state({ rows: rows('alice') }));
      expect(items()).toHaveLength(1);
    });

    it('a result of a removal this dialog did not ask for changes nothing in it: one that was there at the mount, one of an earlier opening', () => {
      const { removeUserState$ } = mounted(listed(), { status: 'failure', reason: 'network', message: 'x' });
      removeOf('alice').click();
      expect([remove().open, one('dialog.delete .error').textContent]).toEqual([true, '']);
      removeSubmit().click();
      removeUserState$.next({ status: 'failure', reason: 'forbidden', message: 'x' });
      remove().close();
      removeOf('bob').click();
      expect(one('dialog.delete .error').textContent).toBe('');
      removeUserState$.next({ status: 'success', userId: 'id-alice' });
      expect(remove().open).toBe(true);
    });

    it('a close event that arrives late, after the dialog was opened again, changes nothing: it still removes the person it names and closes on its success', () => {
      const { users, removeUserState$ } = mounted(listed());
      removeOf('alice').click();
      remove().close();
      removeOf('bob').click();
      remove().dispatchEvent(new Event('close'));
      removeSubmit().click();
      expect(users.removeUser).toHaveBeenCalledWith('id-bob');
      removeUserState$.next({ status: 'success', userId: 'id-bob' });
      expect(remove().open).toBe(false);
    });

    it('a list that arrives behind the open dialog leaves it as it is, and it still removes the person it named', () => {
      const { users$, users } = mounted(listed());
      removeOf('bob').click();
      users$.next(state({ rows: rows('alice') }));
      expect(remove().open).toBe(true);
      removeSubmit().click();
      expect(users.removeUser).toHaveBeenCalledWith('id-bob');
    });
  });

  describe('drawing the rows', () => {
    it('the rows are redrawn only when the list is another object: a notification that brings nothing new leaves the elements, and the keyboard, where they are', () => {
      const { users$ } = mounted(listed());
      const first = items()[0];
      removeOf('alice').focus();
      users$.next(listed({ loading: true }));
      expect(items()[0]).toBe(first);
      expect(document.activeElement).toBe(removeOf('alice'));
      users$.next(state({ rows: rows('alice', 'bob') }));
      expect(items()[0]).not.toBe(first);
    });

    it('no list any more: the rows go', () => {
      const { users$ } = mounted(listed());
      users$.next(state({ unread: FAILURE }));
      expect(items()).toHaveLength(0);
    });
  });

  it('a name, an address and the sentences containing <script> are shown as text, in the row, in its buttons\' names and in the dialogs', () => {
    const [row] = rows('alice');
    const evil = { ...row!, name: SCRIPT, email: SCRIPT, address: SCRIPT, statusText: SCRIPT, removeLabel: SCRIPT, removeQuestion: SCRIPT };
    mounted(state({ rows: [evil], unread: SCRIPT, empty: SCRIPT, refusal: SCRIPT, invite: { question: SCRIPT, sending: false, answer: null, failure: SCRIPT } }));
    expect(textsOf(items()[0]!)).toEqual([SCRIPT, SCRIPT, SCRIPT, SCRIPT]);
    items()[0]!.querySelector<HTMLElement>('.ask-remove')!.click();
    expect([one('dialog.delete .question').textContent, one('dialog.invite .question').textContent, one('dialog.invite .error').textContent, refusal().textContent]).toEqual([SCRIPT, SCRIPT, SCRIPT, SCRIPT]);
    expect(document.querySelectorAll('#users script, #users b')).toHaveLength(0);
  });

  describe('leaving the view', () => {
    it('after unsubscribing nothing is left in the page, which is as index.html has it: no row, no name, both dialogs closed and empty, the field emptied and not in fault', () => {
      const before = html();
      const { users$, removeUserState$, subscription } = mounted(listed({ loading: true }));
      field().value = 'carol@example.com';
      removeOf('alice').click();
      removeSubmit().click();
      removeUserState$.next({ status: 'failure', reason: 'network', message: 'x' });
      removeUserState$.next({ status: 'pending', userId: 'id-alice' });
      users$.next(listed({ refusal: 'Not an address.', invite: SENDING }));
      expect(html()).not.toBe(before);
      subscription.unsubscribe();
      expect([invite().open, remove().open, field().value]).toEqual([false, false, '']);
      for (const gone of ['alice@example.com', 'Given-alice', 'Street of', 'carol@example.com', 'Not an address.']) expect(anywhere(gone), gone).toBe(false);
      expect(html()).toBe(before);
    });

    it('after unsubscribing with the invitation answered: the question and the buttons are as index.html has them', () => {
      const before = html();
      const { users$, subscription } = mounted(listed({ invite: SENDING }));
      users$.next(listed({ invite: WENT }));
      subscription.unsubscribe();
      expect(html()).toBe(before);
    });

    it('after a read that failed and after an empty list: the sentences are gone', () => {
      const before = html();
      const { users$, subscription } = mounted(state({ unread: FAILURE }));
      users$.next(state({ rows: [], empty: PAGE_TEXTS_EN.users.noUsers }));
      subscription.unsubscribe();
      expect(html()).toBe(before);
    });

    it('the streams are not heard any more: a state that arrives later opens nothing', () => {
      const { users$, removeUserState$, subscription } = mounted(listed());
      subscription.unsubscribe();
      expect([users$.observed, removeUserState$.observed]).toEqual([false, false]);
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
      const second = mounted(state({ rows: rows('zoe') }));
      ask('dan@example.com');
      one('.retry').click();
      expect([first.screen.invite.mock.calls.length, first.screen.retry.mock.calls.length]).toEqual([0, 0]);
      expect([second.screen.invite.mock.calls.length, second.screen.retry.mock.calls.length]).toEqual([1, 1]);
      expect(items()).toHaveLength(1);
    });
  });
});
