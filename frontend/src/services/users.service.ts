import type { ApiErrorCode, CalendarUser, UserProfile, UserSummary } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { apiCall, calendarPath, hasString, unexpectedAnswer, type ApiConfig, type ApiOk } from './api';
import type { SessionStore } from './session.store';
import type {
  CreateUserResult,
  CreateUserState,
  DeleteUserResult,
  DeleteUserState,
  ListUsersResult,
  ListUsersState,
  NotAvailable,
  ResendInvitationResult,
  ResendInvitationState,
  UpdateUserResult,
  UpdateUserState,
} from './users.types';

// The Users of one calendar (docs/FRONTEND_SERVICES.md section 13): the list, read with
// GET /calendars/{calendarId}/users, and four calls that send nothing and answer `not_available`,
// since the service knows no route for them: creating a User, deleting one, changing a User's four
// facts and sending an invitation again. Five pairs of streams, independent of each other.

const LIST_CODES = ['forbidden', 'calendar_not_found', 'internal_error'] as const satisfies readonly ApiErrorCode[];

/** What "Create user" hands over: the username and the four facts, as the form holds them. */
export type NewUser = { username: string } & UserProfile;

// The answer of the four calls that send nothing. The message is for a developer: the page says
// the sentence of the reason.
const NOT_AVAILABLE: NotAvailable = { status: 'failure', reason: 'not_available', message: 'The page cannot do this' };

export class UsersService {
  // Pair 1: create.
  private readonly createResultSubject = new ReplaySubject<CreateUserResult>(1);
  readonly createUserResult$: Observable<CreateUserResult> = this.createResultSubject.asObservable();
  private readonly createStateSubject = new BehaviorSubject<CreateUserState>({ status: 'idle' });
  readonly createUserState$: Observable<CreateUserState> = this.createStateSubject.asObservable();

  // Pair 2: delete.
  private readonly deleteResultSubject = new ReplaySubject<DeleteUserResult>(1);
  readonly deleteUserResult$: Observable<DeleteUserResult> = this.deleteResultSubject.asObservable();
  private readonly deleteStateSubject = new BehaviorSubject<DeleteUserState>({ status: 'idle' });
  readonly deleteUserState$: Observable<DeleteUserState> = this.deleteStateSubject.asObservable();

  // Pair 3: list.
  private readonly listUsersResultSubject = new ReplaySubject<ListUsersResult>(1);
  readonly listUsersResult$: Observable<ListUsersResult> = this.listUsersResultSubject.asObservable();
  private readonly listUsersStateSubject = new BehaviorSubject<ListUsersState>({ status: 'idle' });
  readonly listUsersState$: Observable<ListUsersState> = this.listUsersStateSubject.asObservable();
  private pendingList?: Subscription;

  // Pair 4: update.
  private readonly updateResultSubject = new ReplaySubject<UpdateUserResult>(1);
  readonly updateUserResult$: Observable<UpdateUserResult> = this.updateResultSubject.asObservable();
  private readonly updateStateSubject = new BehaviorSubject<UpdateUserState>({ status: 'idle' });
  readonly updateUserState$: Observable<UpdateUserState> = this.updateStateSubject.asObservable();

  // Pair 5: the invitation sent again.
  private readonly resendResultSubject = new ReplaySubject<ResendInvitationResult>(1);
  readonly resendInvitationResult$: Observable<ResendInvitationResult> = this.resendResultSubject.asObservable();
  private readonly resendStateSubject = new BehaviorSubject<ResendInvitationState>({ status: 'idle' });
  readonly resendInvitationState$: Observable<ResendInvitationState> = this.resendStateSubject.asObservable();

  constructor(
    private readonly config: ApiConfig,
    private readonly store: SessionStore,
    private readonly calendarId: string,
  ) {}

  // Sends nothing: `pending`, then `not_available`, at once.
  createUser(user: NewUser): void {
    this.createStateSubject.next({ status: 'pending', username: user.username });
    this.createStateSubject.next(NOT_AVAILABLE);
    this.createResultSubject.next(NOT_AVAILABLE);
  }

  // Sends nothing: `pending`, then `not_available`, at once.
  deleteUser(username: string): void {
    this.deleteStateSubject.next({ status: 'pending', username });
    this.deleteStateSubject.next(NOT_AVAILABLE);
    this.deleteResultSubject.next(NOT_AVAILABLE);
  }

  // Sends nothing: `pending`, then `not_available`, at once. The facts are not read.
  updateUser(username: string, _profile: UserProfile): void {
    this.updateStateSubject.next({ status: 'pending', username });
    this.updateStateSubject.next(NOT_AVAILABLE);
    this.updateResultSubject.next(NOT_AVAILABLE);
  }

  // Sends nothing: `pending`, then `not_available`, at once.
  resendInvitation(username: string): void {
    this.resendStateSubject.next({ status: 'pending', username });
    this.resendStateSubject.next(NOT_AVAILABLE);
    this.resendResultSubject.next(NOT_AVAILABLE);
  }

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
}

// Whether a value is one User as the route answers it (docs/ARCHITECTURE.md section 4, "The Users
// of a calendar"): the identifier, the address, the state of the link and when it was made, and for a person who has
// accepted the three details too.
function isCalendarUser(value: unknown): value is CalendarUser {
  if (!hasString(value, 'userId') || !hasString(value, 'email') || !hasString(value, 'invitedAt')) return false;
  if (value['status'] === 'pending' || value['status'] === 'declined') return true;
  return value['status'] === 'accepted' && (['givenName', 'familyName', 'address'] as const).every((key) => hasString(value, key));
}

// One User of the route as the page reads a User (docs/FRONTEND_SERVICES.md section 13).
// - `username` is what the page shows the person by: the first and the last name, or the address
//   for a person who has none, which is everybody who has not accepted yet.
// - `status` is `active` for a person who has accepted, who alone can be booked for, and
//   `invited` for one whose invitation waits.
function toSummary(user: CalendarUser): UserSummary {
  const { userId, email, invitedAt: createdAt } = user;
  if (user.status !== 'accepted') return { userId, username: email, createdAt, status: 'invited', givenName: '', familyName: '', email, address: '' };
  const { givenName, familyName, address } = user;
  return { userId, username: `${givenName} ${familyName}`.trim() || email, createdAt, status: 'active', givenName, familyName, email, address };
}

// A success is checked for its status, the array under `users` and each of its elements. A person
// who declined is left out: the page has no word for that state.
function toListResult(answer: ApiOk): ListUsersResult {
  const body = answer.body as { users?: unknown } | undefined;
  if (answer.httpStatus === 200 && Array.isArray(body?.users) && body.users.every(isCalendarUser)) {
    const users: CalendarUser[] = body.users;
    return { status: 'success', users: users.filter((user) => user.status !== 'declined').map(toSummary) };
  }
  return unexpectedAnswer(answer);
}
