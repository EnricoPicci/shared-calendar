import { InviteUserBody, PersonId, type ApiErrorCode, type CalendarUser, type InvitationResponse } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { apiCall, apiFailure, calendarPath, hasString, invalidRequest, unexpectedAnswer, type ApiConfig, type ApiFailure, type ApiOk } from './api';
import type { SessionStore } from './session.store';
import type {
  InviteUserResult,
  InviteUserState,
  ListUsersResult,
  ListUsersState,
  RemoveUserResult,
  RemoveUserState,
  ResendInvitationResult,
  ResendInvitationState,
} from './users.types';

// The Users of one calendar (docs/FRONTEND_SERVICES.md section 13, docs/MULTI_CALENDAR_ARCHITECTURE.md
// section 9.3): the list, a person invited by their e-mail address, a pending invitation sent
// again, and a User removed or an invitation withdrawn. Four pairs of streams, independent of
// each other.

const LIST_CODES = ['forbidden', 'calendar_not_found', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const INVITE_CODES = [
  'forbidden',
  'calendar_not_found',
  'invalid_json',
  'invalid_request',
  'mail_unavailable',
  'already_invited',
  'invitation_limit_reached',
  'concurrent_update',
  'internal_error',
] as const satisfies readonly ApiErrorCode[];
const RESEND_CODES = [
  'forbidden',
  'calendar_not_found',
  'invalid_request',
  'mail_unavailable',
  'user_not_found',
  'not_pending',
  'invitation_limit_reached',
  'internal_error',
] as const satisfies readonly ApiErrorCode[];
const REMOVE_CODES = ['forbidden', 'calendar_not_found', 'invalid_request', 'user_not_found', 'concurrent_update', 'internal_error'] as const satisfies readonly ApiErrorCode[];

export class UsersService {
  // Pair 1: list.
  private readonly listUsersResultSubject = new ReplaySubject<ListUsersResult>(1);
  readonly listUsersResult$: Observable<ListUsersResult> = this.listUsersResultSubject.asObservable();
  private readonly listUsersStateSubject = new BehaviorSubject<ListUsersState>({ status: 'idle' });
  readonly listUsersState$: Observable<ListUsersState> = this.listUsersStateSubject.asObservable();
  private pendingList?: Subscription;

  // Pair 2: invite.
  private readonly inviteResultSubject = new ReplaySubject<InviteUserResult>(1);
  readonly inviteUserResult$: Observable<InviteUserResult> = this.inviteResultSubject.asObservable();
  private readonly inviteStateSubject = new BehaviorSubject<InviteUserState>({ status: 'idle' });
  readonly inviteUserState$: Observable<InviteUserState> = this.inviteStateSubject.asObservable();
  private pendingInvite?: Subscription;

  // Pair 3: the invitation sent again.
  private readonly resendResultSubject = new ReplaySubject<ResendInvitationResult>(1);
  readonly resendInvitationResult$: Observable<ResendInvitationResult> = this.resendResultSubject.asObservable();
  private readonly resendStateSubject = new BehaviorSubject<ResendInvitationState>({ status: 'idle' });
  readonly resendInvitationState$: Observable<ResendInvitationState> = this.resendStateSubject.asObservable();
  private pendingResend?: Subscription;

  // Pair 4: remove.
  private readonly removeResultSubject = new ReplaySubject<RemoveUserResult>(1);
  readonly removeUserResult$: Observable<RemoveUserResult> = this.removeResultSubject.asObservable();
  private readonly removeStateSubject = new BehaviorSubject<RemoveUserState>({ status: 'idle' });
  readonly removeUserState$: Observable<RemoveUserState> = this.removeStateSubject.asObservable();
  private pendingRemove?: Subscription;

  constructor(
    private readonly config: ApiConfig,
    private readonly store: SessionStore,
    private readonly calendarId: string,
  ) {}

  listUsers(): void {
    this.pendingList?.unsubscribe(); // cancels a pending list only
    this.listUsersStateSubject.next({ status: 'pending' });

    this.pendingList = apiCall(this.config, this.store, { method: 'GET', path: calendarPath(this.calendarId, '/users'), codes: LIST_CODES })
      .pipe(
        map((answer): ListUsersResult => (answer.status === 'ok' ? toListResult(answer) : answer)),
        tap((result) => this.listUsersStateSubject.next(result)),
      )
      // Forward `next` only: a completed subject would ignore every later call
      // (docs/FRONTEND_SERVICES.md section 3.2).
      .subscribe((result) => this.listUsersResultSubject.next(result));
  }

  // Invites the person of an e-mail address as a User. The address is checked with the shared
  // schema, and its output, trimmed and in lower case, is what is sent.
  inviteUser(email: string): void {
    this.pendingInvite?.unsubscribe(); // cancels a pending invitation only
    this.inviteStateSubject.next({ status: 'pending', email });

    const body = InviteUserBody.safeParse({ email });
    const call: Observable<InviteUserResult> = body.success
      ? apiCall(this.config, this.store, { method: 'POST', path: calendarPath(this.calendarId, '/users'), body: body.data, codes: INVITE_CODES }).pipe(
          map((answer): InviteUserResult => (answer.status === 'ok' ? toInvited(answer) : answer)),
        )
      : of(invalidRequest(body.error)); // no request sent

    this.pendingInvite = call.pipe(tap((result) => this.inviteStateSubject.next(result))).subscribe((result) => this.inviteResultSubject.next(result));
  }

  // Sends the pending invitation of one person again.
  resendInvitation(userId: string): void {
    this.pendingResend?.unsubscribe(); // cancels a pending resend only
    this.resendStateSubject.next({ status: 'pending', userId });

    const call: Observable<ResendInvitationResult> = PersonId.safeParse(userId).success
      ? apiCall(this.config, this.store, { method: 'POST', path: calendarPath(this.calendarId, `/users/${encodeURIComponent(userId)}/invitation`), codes: RESEND_CODES }).pipe(
          map((answer): ResendInvitationResult => (answer.status === 'ok' ? toInvited(answer) : answer)),
        )
      : of(notAPerson()); // no request sent

    this.pendingResend = call.pipe(tap((result) => this.resendStateSubject.next(result))).subscribe((result) => this.resendResultSubject.next(result));
  }

  // Removes one person's link to the calendar, whatever its state: a User who accepted, whose
  // appointments still to come are cancelled by the server, or an invitation that waits or was
  // declined.
  removeUser(userId: string): void {
    this.pendingRemove?.unsubscribe(); // cancels a pending removal only
    this.removeStateSubject.next({ status: 'pending', userId });

    const call: Observable<RemoveUserResult> = PersonId.safeParse(userId).success
      ? apiCall(this.config, this.store, { method: 'DELETE', path: calendarPath(this.calendarId, `/users/${encodeURIComponent(userId)}`), codes: REMOVE_CODES }).pipe(
          map((answer): RemoveUserResult => {
            if (answer.status !== 'ok') return answer;
            return answer.httpStatus === 204 ? { status: 'success', userId } : unexpectedAnswer(answer);
          }),
        )
      : of(notAPerson()); // no request sent

    this.pendingRemove = call.pipe(tap((result) => this.removeStateSubject.next(result))).subscribe((result) => this.removeResultSubject.next(result));
  }
}

// The failure for an identifier that is not a person's, answered without sending a request.
function notAPerson(): ApiFailure<'invalid_request'> {
  return apiFailure('invalid_request', 'userId: expected a person identifier');
}

// Whether a value is one User as the route answers it (docs/ARCHITECTURE.md section 4, "The Users
// of a calendar"): the identifier, the address, the state of the link and when it was made, and for a person who has
// accepted the three details and when they accepted too; the postal address is null for a person
// who gave none.
function isCalendarUser(value: unknown): value is CalendarUser {
  if (!hasString(value, 'userId') || !hasString(value, 'email') || !hasString(value, 'invitedAt')) return false;
  if (value['status'] === 'pending' || value['status'] === 'declined') return true;
  if (value['status'] !== 'accepted' || !(['givenName', 'familyName', 'acceptedAt'] as const).every((key) => hasString(value, key))) return false;
  return value['address'] === null || hasString(value, 'address');
}

// One User with the fields of the contract and no other.
function toUser(user: CalendarUser): CalendarUser {
  const { userId, email, invitedAt } = user;
  if (user.status !== 'accepted') return { userId, email, invitedAt, status: user.status };
  const { givenName, familyName, address, acceptedAt } = user;
  return { userId, email, invitedAt, status: 'accepted', givenName, familyName, address, acceptedAt };
}

// A success is checked for its status, the array under `users` and each of its elements.
function toListResult(answer: ApiOk): ListUsersResult {
  const body = answer.body as { users?: unknown } | undefined;
  if (answer.httpStatus === 200 && Array.isArray(body?.users) && body.users.every(isCalendarUser)) {
    const users: CalendarUser[] = body.users;
    return { status: 'success', users: users.map(toUser) };
  }
  return unexpectedAnswer(answer);
}

// The 202 of an invitation and of its resend: the person's identifier, the address, and `pending`.
function toInvited(answer: ApiOk): { status: 'success'; user: InvitationResponse } | ApiFailure<never> {
  const body = answer.body;
  if (answer.httpStatus === 202 && hasString(body, 'userId') && hasString(body, 'email') && body['status'] === 'pending') {
    return { status: 'success', user: { userId: body['userId'] as string, email: body['email'] as string, status: 'pending' } };
  }
  return unexpectedAnswer(answer);
}
