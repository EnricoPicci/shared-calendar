import type { CalendarUser } from '@shared-calendar/shared';
import { ReplaySubject, Subject } from 'rxjs';
import { userRows } from '../../../src/logic/users.model';
import { UsersScreen, type InviteOutcome, type ResendOutcome, type UsersCalls, type UsersState } from '../../../src/logic/users.screen';
import type { ListUsersResult, RemoveUserResult } from '../../../src/services/users.types';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// A fake UsersService: four result streams that replay their last value, as the real ones do,
// and three spies. No network, no DOM. An invitation's and a resend's success are given as the
// screen reads them, with nothing else.

const UNREACHABLE = 'The server cannot be reached. Check the connection and try again.';
const START: UsersState = { loading: false, unread: null, rows: null, empty: null, field: { email: '' }, refusal: null, invite: null };
const REFUSAL = PAGE_TEXTS_EN.profile.email(254);
const AT = '2026-11-01T10:00:00.000Z';
// A person's invitation waits when their name starts with "new"; the others accepted.
const user = (name: string): CalendarUser =>
  name.startsWith('new')
    ? { userId: `id-${name}`, email: `${name}@example.com`, invitedAt: AT, status: 'pending' }
    : { userId: `id-${name}`, email: `${name}@example.com`, invitedAt: AT, status: 'accepted', givenName: 'Anna', familyName: 'Rossi', address: 'Via Po 2', acceptedAt: AT };
const row = (name: string) => userRows(PAGE_TEXTS_EN.users, [user(name)])[0]!;
const CAROL = 'carol@example.com';
// The invitation's dialog as it opens, as it waits, and after its answer.
const ASKING = { question: PAGE_TEXTS_EN.users.inviteQuestion(CAROL), sending: false, answer: null, failure: null };
const SENDING = { ...ASKING, sending: true };
const WENT = { ...ASKING, answer: PAGE_TEXTS_EN.users.invitedAnswer(CAROL) };

function screenOf() {
  const listUsersResult$ = new ReplaySubject<ListUsersResult>(1);
  const inviteUserResult$ = new ReplaySubject<InviteOutcome>(1);
  const removeUserResult$ = new ReplaySubject<RemoveUserResult>(1);
  const resendInvitationResult$ = new ReplaySubject<ResendOutcome>(1);
  const visible$ = new Subject<void>();
  const listUsers = vi.fn<UsersCalls['listUsers']>();
  const inviteUser = vi.fn<UsersCalls['inviteUser']>();
  const resendInvitation = vi.fn<UsersCalls['resendInvitation']>();
  const screen = new UsersScreen(
    {
      listUsers,
      inviteUser,
      resendInvitation,
      listUsersResult$: listUsersResult$.asObservable(),
      inviteUserResult$: inviteUserResult$.asObservable(),
      resendInvitationResult$: resendInvitationResult$.asObservable(),
      removeUserResult$: removeUserResult$.asObservable(),
    },
    visible$,
    PAGE_TEXTS_EN,
  );
  const states: UsersState[] = [];
  screen.users$.subscribe((s) => states.push(s)); // the view subscribes first
  const listed = (...names: string[]) => listUsersResult$.next({ status: 'success', users: names.map(user) });
  const unread = (reason: 'network' | 'forbidden' | 'internal_error' = 'network') => listUsersResult$.next({ status: 'failure', reason, message: 'for a developer' });
  const invited = () => inviteUserResult$.next({ status: 'success' });
  const notInvited = (reason: Extract<InviteOutcome, { status: 'failure' }>['reason']) => inviteUserResult$.next({ status: 'failure', reason });
  const resent = () => resendInvitationResult$.next({ status: 'success' });
  const notResent = (reason: Extract<ResendOutcome, { status: 'failure' }>['reason']) => resendInvitationResult$.next({ status: 'failure', reason });
  // "Invite" with a good address, then "Confirm".
  const confirmed = (email = CAROL) => {
    screen.invite(email);
    screen.confirm();
  };
  // Started, with the list read.
  const shown = (...names: string[]) => {
    const started = screen.start();
    listed(...names);
    return started;
  };
  const streams = { listUsersResult$, inviteUserResult$, resendInvitationResult$, removeUserResult$, visible$ };
  return { screen, ...streams, listUsers, inviteUser, resendInvitation, states, listed, unread, invited, notInvited, resent, notResent, confirmed, shown, last: () => states.at(-1)! };
}

describe('UsersScreen', () => {
  useFarBrowserZone();

  describe('before start()', () => {
    it('nothing is read, no stream is listened to, and the state is empty', () => {
      const { listUsers, states, listUsersResult$, inviteUserResult$, resendInvitationResult$, removeUserResult$, visible$ } = screenOf();
      expect(listUsers).not.toHaveBeenCalled();
      expect([listUsersResult$.observed, inviteUserResult$.observed, resendInvitationResult$.observed, removeUserResult$.observed, visible$.observed]).toEqual([false, false, false, false, false]);
      expect(states).toEqual([START]);
    });

    it('invite(), typed(), retry() and the invitation\'s three do nothing', () => {
      const { screen, listUsers, inviteUser, resendInvitation, states } = screenOf();
      screen.invite(CAROL);
      screen.confirm();
      screen.resend(row('newbie'));
      screen.closeInvite();
      screen.invite('no address');
      screen.typed(CAROL);
      screen.retry();
      expect([listUsers.mock.calls.length, inviteUser.mock.calls.length, resendInvitation.mock.calls.length, states.length]).toEqual([0, 0, 0, 1]);
    });
  });

  describe('reading the list', () => {
    it('start() reads the list, once, and says it is loading, with no row yet', () => {
      const { screen, listUsers, last } = screenOf();
      screen.start();
      expect(listUsers).toHaveBeenCalledTimes(1);
      expect(last()).toEqual({ ...START, loading: true });
    });

    it('the list arrives: its rows, in the server\'s order', () => {
      const { shown, last } = screenOf();
      shown('alice', 'newbob');
      expect(last()).toEqual({ ...START, rows: [row('alice'), row('newbob')] });
    });

    it('an empty list: no row, and its sentence', () => {
      const { shown, last } = screenOf();
      shown();
      expect(last()).toEqual({ ...START, rows: [], empty: PAGE_TEXTS_EN.users.noUsers });
    });

    it('a failed read: why, in plain words, never the service\'s message, and no list', () => {
      const { screen, unread, last } = screenOf();
      screen.start();
      unread('network');
      expect(last()).toEqual({ ...START, unread: UNREACHABLE });
      expect(JSON.stringify(last())).not.toContain('for a developer');
    });

    it('retry() reads again; the failure stays while it is under way, and goes when the list arrives', () => {
      const { screen, listUsers, unread, listed, last } = screenOf();
      screen.start();
      unread('internal_error');
      screen.retry();
      expect(listUsers).toHaveBeenCalledTimes(2);
      expect(last()).toEqual({ ...START, loading: true, unread: 'Something went wrong on the server. Please try again in a moment.' });
      unread('forbidden');
      expect(last()).toEqual({ ...START, unread: 'Your account is not allowed to do this.' });
      screen.retry();
      listed('alice');
      expect(last()).toEqual({ ...START, rows: [row('alice')] });
    });

    it('a read that fails with a list on show takes the list away: it is not known to be true any more', () => {
      const { shown, unread, last, visible$ } = screenOf();
      shown('alice');
      visible$.next();
      unread('network');
      expect(last()).toEqual({ ...START, unread: UNREACHABLE });
    });

    it('a failed read leaves the form usable: an invitation still goes', () => {
      const { screen, inviteUser, unread, confirmed, last } = screenOf();
      screen.start();
      unread();
      confirmed();
      expect(inviteUser).toHaveBeenCalledWith(CAROL);
      expect(last()).toMatchObject({ invite: SENDING, unread: UNREACHABLE });
    });

    it('a list that was already answered before start() is not this start\'s: the read is made and waited for', () => {
      const { screen, listUsers, listed, last } = screenOf();
      listed('zoe'); // asked for by the book dialog of the week, earlier
      screen.start();
      expect(listUsers).toHaveBeenCalledTimes(1);
      expect(last()).toEqual({ ...START, loading: true });
      listed('alice');
      expect(last().rows).toEqual([row('alice')]);
    });

    it('the same users read again keep the same rows object; other users are another object', () => {
      const { shown, listed, last, visible$ } = screenOf();
      shown('alice', 'bob');
      const first = last().rows;
      visible$.next();
      expect(last()).toMatchObject({ loading: true });
      expect(last().rows).toBe(first);
      listed('alice', 'bob');
      expect(last().rows).toBe(first);
      expect(last().loading).toBe(false);
      for (const others of [['alice'], ['alice', 'carol'], ['alice', 'bob', 'carol'], []]) {
        listed(...others);
        expect(last().rows).not.toBe(first);
        expect(last().rows).toEqual(others.map(row));
      }
      expect(last().empty).toBe(PAGE_TEXTS_EN.users.noUsers);
      listed('alice');
      expect(last().empty).toBeNull();
    });
  });

  describe('invite(text), the last look, and confirm()', () => {
    it('a good address: nothing is sent yet; the invitation\'s dialog opens with the address the shared rule makes', () => {
      const { screen, inviteUser, listUsers, shown, last } = screenOf();
      shown('alice');
      const { rows, field } = last();
      screen.invite(' Carol@Example.com ');
      expect(inviteUser).not.toHaveBeenCalled();
      expect(listUsers).toHaveBeenCalledTimes(1);
      expect(last()).toEqual({ ...START, rows, invite: ASKING });
      expect(last().field).toBe(field); // what was typed stays
    });

    it('confirm(): the address goes to the service, once, and the dialog says it is under way; a second press sends nothing', () => {
      const { screen, inviteUser, listUsers, shown, confirmed, last } = screenOf();
      shown('alice');
      confirmed(' Carol@Example.com ');
      expect(inviteUser.mock.calls).toEqual([[CAROL]]);
      expect(listUsers).toHaveBeenCalledTimes(1);
      expect(last().invite).toEqual(SENDING);
      screen.confirm();
      expect(inviteUser).toHaveBeenCalledTimes(1);
    });

    it('closeInvite() before confirm(): the dialog closes, nothing is sent, what was typed stays', () => {
      const { screen, inviteUser, shown, last } = screenOf();
      shown();
      screen.invite(CAROL);
      const { field } = last();
      screen.closeInvite();
      screen.confirm();
      expect(inviteUser).not.toHaveBeenCalled();
      expect(last().invite).toBeNull();
      expect(last().field).toBe(field);
    });

    it.each(['', 'carol', 'carol@', 'a b@example.com'])('"%s" is refused by the check: the refusal, no dialog, no call, the list kept and not read again', (text) => {
      const { screen, inviteUser, listUsers, shown, states, last } = screenOf();
      shown('alice');
      const before = last();
      screen.invite(text);
      screen.confirm();
      expect(inviteUser).not.toHaveBeenCalled();
      expect(listUsers).toHaveBeenCalledTimes(1);
      expect(last()).toEqual({ ...before, refusal: REFUSAL });
      expect(last().rows).toBe(before.rows);
      expect(last().field).toBe(before.field); // what was typed stays
      expect(states.filter((s) => s.invite !== null)).toHaveLength(0);
    });

    it('while typing, a refused address that becomes right loses its refusal; one not refused yet is left alone', () => {
      const { screen, shown, states, last } = screenOf();
      shown();
      const before = states.length;
      screen.typed('carol');
      expect(states).toHaveLength(before);
      screen.invite('carol');
      screen.typed('carol@');
      expect(last().refusal).toBe(REFUSAL);
      screen.typed(CAROL);
      expect(last().refusal).toBeNull();
    });

    it('the refusal goes at the next invitation whose address is good', () => {
      const { screen, shown, last } = screenOf();
      shown();
      screen.invite('carol');
      screen.invite(CAROL);
      expect(last()).toMatchObject({ refusal: null, invite: ASKING });
    });

    it('an invitation that goes: where it went, in the dialog; the field to empty, and the list read again', () => {
      const { listUsers, shown, invited, confirmed, listed, last } = screenOf();
      shown('alice');
      const { rows, field } = last();
      confirmed();
      invited();
      expect(last()).toEqual({ ...START, rows, loading: true, invite: WENT });
      expect(last().field).not.toBe(field); // another object: the view empties the field
      expect(last().field).toEqual({ email: '' });
      expect(listUsers).toHaveBeenCalledTimes(2);
      const emptied = last().field;
      listed('alice', 'newcarol');
      expect(last()).toEqual({ ...START, rows: [row('alice'), row('newcarol')], invite: WENT });
      expect(last().field).toBe(emptied); // the read fills nothing
    });

    it('after the answer, confirm() sends nothing more and closeInvite() closes the dialog', () => {
      const { screen, inviteUser, shown, invited, confirmed, last } = screenOf();
      shown();
      confirmed();
      invited();
      screen.confirm();
      expect(inviteUser).toHaveBeenCalledTimes(1);
      screen.closeInvite();
      expect(last().invite).toBeNull();
    });

    it('no state of the stream has a place for a password', () => {
      const { shown, invited, confirmed, listed, states } = screenOf();
      shown('alice');
      confirmed();
      invited();
      listed('alice', 'newcarol');
      const keys = new Set(states.flatMap((s) => Object.keys(s)));
      expect([...keys].sort()).toEqual(['empty', 'field', 'invite', 'loading', 'refusal', 'rows', 'unread']);
      expect(JSON.stringify(states)).not.toMatch(/password/i);
    });

    it.each([
      ['already_invited', PAGE_TEXTS_EN.failures.reasons.already_invited],
      ['invitation_limit_reached', PAGE_TEXTS_EN.failures.reasons.invitation_limit_reached],
      ['mail_unavailable', PAGE_TEXTS_EN.failures.reasons.mail_unavailable],
      ['network', UNREACHABLE],
      ['forbidden', 'Your account is not allowed to do this.'],
      ['internal_error', PAGE_TEXTS_EN.users.inviteFailed],
    ] as const)('an invitation that fails with %s: its sentence in the dialog, which stays open, the field not emptied, the list read again all the same, and Confirm can be pressed again', (reason, sentence) => {
      const { screen, inviteUser, listUsers, shown, notInvited, invited, confirmed, listed, last } = screenOf();
      shown('alice');
      const { field } = last();
      confirmed();
      notInvited(reason);
      expect(sentence).not.toBe('');
      expect(last()).toMatchObject({ invite: { ...ASKING, failure: sentence }, refusal: null, loading: true });
      expect(last().field).toBe(field);
      expect(listUsers).toHaveBeenCalledTimes(2);
      // The server had applied it: the list says so, and the failure stays said.
      listed('alice', 'newcarol');
      expect(last()).toMatchObject({ rows: [row('alice'), row('newcarol')], invite: { failure: sentence } });

      screen.confirm();
      expect(inviteUser).toHaveBeenCalledTimes(2);
      expect(last().invite).toEqual(SENDING);
      invited();
      expect(last().invite).toEqual(WENT);
    });

    it('closed while the invitation is under way: the call goes on and the list is read at its answer, but the dialog does not open again', () => {
      const { screen, listUsers, shown, invited, confirmed, last } = screenOf();
      shown();
      confirmed();
      screen.closeInvite();
      invited();
      expect(last().invite).toBeNull();
      expect(listUsers).toHaveBeenCalledTimes(2);
    });

    it('an invitation answered before start() is not this start\'s: nothing is said and nothing read for it', () => {
      const { screen, listUsers, invited, listed, last } = screenOf();
      invited();
      screen.start();
      listed('alice');
      expect(listUsers).toHaveBeenCalledTimes(1);
      expect(last()).toEqual({ ...START, rows: [row('alice')] });
    });
  });

  describe('resend(row): the invitation sent again', () => {
    const NEW = { question: PAGE_TEXTS_EN.users.inviteQuestion('newbie@example.com'), sending: false, answer: null, failure: null };

    it('a person whose invitation waits: the dialog opens with their address; confirm() sends the resend, once', () => {
      const { screen, resendInvitation, inviteUser, shown, last } = screenOf();
      shown('newbie');
      screen.resend(row('newbie'));
      expect(last().invite).toEqual(NEW);
      expect(resendInvitation).not.toHaveBeenCalled();
      screen.confirm();
      screen.confirm();
      expect(resendInvitation.mock.calls).toEqual([['id-newbie']]);
      expect(inviteUser).not.toHaveBeenCalled();
      expect(last().invite).toEqual({ ...NEW, sending: true });
    });

    it('a person who accepted is offered no resend: nothing opens', () => {
      const { screen, shown, last } = screenOf();
      shown('alice');
      screen.resend(row('alice'));
      expect(last().invite).toBeNull();
    });

    it('a resend that succeeds: where it went, and the list read again', () => {
      const { screen, listUsers, shown, resent, last } = screenOf();
      shown('newbie');
      screen.resend(row('newbie'));
      screen.confirm();
      resent();
      expect(last().invite).toEqual({ ...NEW, answer: PAGE_TEXTS_EN.users.invitedAnswer('newbie@example.com') });
      expect(listUsers).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['not_pending', PAGE_TEXTS_EN.failures.reasons.not_pending],
      ['invitation_limit_reached', PAGE_TEXTS_EN.failures.reasons.invitation_limit_reached],
      ['internal_error', 'Something went wrong on the server. Please try again in a moment.'],
    ] as const)('a resend that fails with %s: its sentence in the dialog, and the list read again', (reason, sentence) => {
      const { screen, listUsers, shown, notResent, last } = screenOf();
      shown('newbie');
      screen.resend(row('newbie'));
      screen.confirm();
      notResent(reason);
      expect(last().invite).toEqual({ ...NEW, failure: sentence });
      expect(listUsers).toHaveBeenCalledTimes(2);
    });

    it('an invitation\'s answer is not shown in a resend\'s dialog, nor a resend\'s in an invitation\'s', () => {
      const { screen, shown, invited, resent, confirmed, last } = screenOf();
      shown('newbie');
      screen.resend(row('newbie'));
      screen.confirm();
      invited();
      expect(last().invite).toEqual({ ...NEW, sending: true });
      screen.closeInvite();
      confirmed();
      resent();
      expect(last().invite).toEqual(SENDING);
    });

    it('a resend answered before start() is not this start\'s: nothing is read for it', () => {
      const { screen, listUsers, resent } = screenOf();
      resent();
      screen.start();
      expect(listUsers).toHaveBeenCalledTimes(1);
    });
  });

  describe('after a removal', () => {
    it('a removal that succeeds, or fails: the list is read again, and the row goes with the list that arrives', () => {
      const { listUsers, shown, listed, removeUserResult$, last } = screenOf();
      shown('alice', 'bob');
      removeUserResult$.next({ status: 'success', userId: 'id-bob' });
      expect(listUsers).toHaveBeenCalledTimes(2);
      expect(last().rows).toEqual([row('alice'), row('bob')]);
      listed('alice');
      expect(last().rows).toEqual([row('alice')]);
      removeUserResult$.next({ status: 'failure', reason: 'user_not_found', message: 'for a developer' });
      expect(listUsers).toHaveBeenCalledTimes(3);
    });

    it('a removal answered before start() is not this start\'s: nothing is read for it', () => {
      const { screen, listUsers, removeUserResult$ } = screenOf();
      removeUserResult$.next({ status: 'success', userId: 'id-bob' });
      screen.start();
      expect(listUsers).toHaveBeenCalledTimes(1);
    });
  });

  describe('the page becomes visible', () => {
    it('the list is read again, each time, and what the form says stays', () => {
      const { screen, listUsers, shown, visible$, last } = screenOf();
      shown('alice');
      screen.invite('carol');
      visible$.next();
      visible$.next();
      expect(listUsers).toHaveBeenCalledTimes(3);
      expect(last()).toMatchObject({ refusal: REFUSAL, loading: true });
    });
  });

  describe('after the subscription of start() ends', () => {
    it('everything is forgotten, no stream is heard, and nothing is read or sent', () => {
      const { screen, listUsers, inviteUser, shown, last, listUsersResult$, inviteUserResult$, resendInvitationResult$, removeUserResult$, visible$ } = screenOf();
      const started = shown('alice');
      screen.invite(CAROL);
      started.unsubscribe();
      expect(last()).toEqual(START);
      expect([listUsersResult$.observed, inviteUserResult$.observed, resendInvitationResult$.observed, removeUserResult$.observed, visible$.observed]).toEqual([false, false, false, false, false]);
      screen.confirm();
      screen.retry();
      expect(listUsers).toHaveBeenCalledTimes(1);
      expect(inviteUser).not.toHaveBeenCalled();
    });

    it('started again, the list is read again', () => {
      const { screen, listUsers, shown, listed, last } = screenOf();
      shown('alice').unsubscribe();
      screen.start();
      expect(listUsers).toHaveBeenCalledTimes(2);
      expect(last()).toEqual({ ...START, loading: true });
      listed('bob');
      expect(last().rows).toEqual([row('bob')]);
    });

    it('left while an invitation was under way, its late answer is not the next start\'s', () => {
      const { screen, listUsers, shown, confirmed, invited, last } = screenOf();
      const started = shown();
      confirmed();
      started.unsubscribe();
      invited();
      screen.start();
      expect(listUsers).toHaveBeenCalledTimes(2);
      expect(last().invite).toBeNull();
    });
  });

  it('a late subscriber gets the current state at once', () => {
    const { screen, shown } = screenOf();
    shown('alice');
    const seen: UsersState[] = [];
    screen.users$.subscribe((s) => seen.push(s));
    expect(seen).toEqual([{ ...START, rows: [row('alice')] }]);
  });
});
