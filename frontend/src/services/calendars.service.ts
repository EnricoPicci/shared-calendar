import {
  CALENDAR_STATES,
  CalendarId,
  CreateCalendarBody,
  DeleteCalendarBody,
  LINK_STATES,
  RenameCalendarBody,
  type ApiErrorCode,
  type CalendarSummary,
} from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { apiCall, apiFailure, calendarPath, hasString, invalidRequest, unexpectedAnswer, type ApiConfig, type ApiFailure, type ApiOk } from './api';
import type {
  CreateCalendarResult,
  CreateCalendarState,
  DeleteCalendarResult,
  DeleteCalendarState,
  ListCalendarsResult,
  ListCalendarsState,
  RenameCalendarResult,
  RenameCalendarState,
  ResendAdministratorResult,
  ResendAdministratorState,
} from './calendars.types';
import type { SessionStore } from './session.store';

// A calendar's life (docs/ARCHITECTURE.md section 4, "A calendar's life";
// docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.1): every calendar listed, a calendar created with
// its Administrator invited, a calendar renamed, its deletion started, and its Administrator's
// pending invitation sent again. All but the rename are a super-user's. The service belongs to no
// calendar: each call that works on one names it. Five pairs of streams, independent of each other.

const LIST_CODES = ['forbidden', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const CREATE_CODES = [
  'forbidden',
  'mail_unavailable',
  'invalid_request',
  'calendar_name_taken',
  'administrator_not_allowed',
  'concurrent_update',
  'internal_error',
] as const satisfies readonly ApiErrorCode[];
const RENAME_CODES = ['invalid_request', 'calendar_not_found', 'forbidden', 'calendar_name_taken', 'concurrent_update', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const DELETE_CODES = ['invalid_request', 'calendar_not_found', 'forbidden', 'mail_unavailable', 'name_mismatch', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const RESEND_CODES = [
  'invalid_request',
  'calendar_not_found',
  'forbidden',
  'mail_unavailable',
  'not_pending',
  'invitation_limit_reached',
  'user_not_found',
  'internal_error',
] as const satisfies readonly ApiErrorCode[];

export class CalendarsService {
  // Pair 1: list.
  private readonly listResultSubject = new ReplaySubject<ListCalendarsResult>(1);
  readonly listCalendarsResult$: Observable<ListCalendarsResult> = this.listResultSubject.asObservable();
  private readonly listStateSubject = new BehaviorSubject<ListCalendarsState>({ status: 'idle' });
  readonly listCalendarsState$: Observable<ListCalendarsState> = this.listStateSubject.asObservable();
  private pendingList?: Subscription;

  // Pair 2: create.
  private readonly createResultSubject = new ReplaySubject<CreateCalendarResult>(1);
  readonly createCalendarResult$: Observable<CreateCalendarResult> = this.createResultSubject.asObservable();
  private readonly createStateSubject = new BehaviorSubject<CreateCalendarState>({ status: 'idle' });
  readonly createCalendarState$: Observable<CreateCalendarState> = this.createStateSubject.asObservable();
  private pendingCreate?: Subscription;

  // Pair 3: rename.
  private readonly renameResultSubject = new ReplaySubject<RenameCalendarResult>(1);
  readonly renameCalendarResult$: Observable<RenameCalendarResult> = this.renameResultSubject.asObservable();
  private readonly renameStateSubject = new BehaviorSubject<RenameCalendarState>({ status: 'idle' });
  readonly renameCalendarState$: Observable<RenameCalendarState> = this.renameStateSubject.asObservable();
  private pendingRename?: Subscription;

  // Pair 4: delete.
  private readonly deleteResultSubject = new ReplaySubject<DeleteCalendarResult>(1);
  readonly deleteCalendarResult$: Observable<DeleteCalendarResult> = this.deleteResultSubject.asObservable();
  private readonly deleteStateSubject = new BehaviorSubject<DeleteCalendarState>({ status: 'idle' });
  readonly deleteCalendarState$: Observable<DeleteCalendarState> = this.deleteStateSubject.asObservable();
  private pendingDelete?: Subscription;

  // Pair 5: the Administrator's invitation sent again.
  private readonly resendResultSubject = new ReplaySubject<ResendAdministratorResult>(1);
  readonly resendAdministratorResult$: Observable<ResendAdministratorResult> = this.resendResultSubject.asObservable();
  private readonly resendStateSubject = new BehaviorSubject<ResendAdministratorState>({ status: 'idle' });
  readonly resendAdministratorState$: Observable<ResendAdministratorState> = this.resendStateSubject.asObservable();
  private pendingResend?: Subscription;

  constructor(
    private readonly config: ApiConfig,
    private readonly store: SessionStore,
  ) {}

  listCalendars(): void {
    this.pendingList?.unsubscribe(); // cancels a pending list only
    this.listStateSubject.next({ status: 'pending' });

    this.pendingList = apiCall(this.config, this.store, { method: 'GET', path: '/calendars', codes: LIST_CODES })
      .pipe(
        map((answer): ListCalendarsResult => (answer.status === 'ok' ? toListResult(answer) : answer)),
        tap((result) => this.listStateSubject.next(result)),
      )
      // Forward `next` only: a completed subject would ignore every later call
      // (docs/FRONTEND_SERVICES.md section 3.2).
      .subscribe((result) => this.listResultSubject.next(result));
  }

  // Creates a calendar and invites the person of an address as its Administrator. Both are checked
  // with the shared schema, and its output is what is sent: the name trimmed, the address trimmed
  // and in lower case.
  createCalendar(name: string, administratorEmail: string): void {
    this.pendingCreate?.unsubscribe(); // cancels a pending creation only
    this.createStateSubject.next({ status: 'pending', name, administratorEmail });

    const body = CreateCalendarBody.safeParse({ name, administratorEmail });
    const call: Observable<CreateCalendarResult> = body.success
      ? apiCall(this.config, this.store, { method: 'POST', path: '/calendars', body: body.data, codes: CREATE_CODES }).pipe(
          map((answer): CreateCalendarResult => {
            if (answer.status !== 'ok') return answer;
            return answer.httpStatus === 201 && isCalendarSummary(answer.body) ? { status: 'success', calendar: toSummary(answer.body) } : unexpectedAnswer(answer);
          }),
        )
      : of(invalidRequest(body.error)); // no request sent

    this.pendingCreate = call.pipe(tap((result) => this.createStateSubject.next(result))).subscribe((result) => this.createResultSubject.next(result));
  }

  // Gives a calendar another name, trimmed by the shared schema before it is sent.
  renameCalendar(calendarId: string, name: string): void {
    this.pendingRename?.unsubscribe(); // cancels a pending rename only
    this.renameStateSubject.next({ status: 'pending', calendarId, name });

    const body = RenameCalendarBody.safeParse({ name });
    const call: Observable<RenameCalendarResult> = !CalendarId.safeParse(calendarId).success
      ? of(notACalendar()) // no request sent
      : !body.success
        ? of(invalidRequest(body.error)) // no request sent
        : apiCall(this.config, this.store, { method: 'PUT', path: calendarPath(calendarId, ''), body: body.data, codes: RENAME_CODES }).pipe(
            map((answer): RenameCalendarResult => {
              if (answer.status !== 'ok') return answer;
              const answered = answer.body;
              return answer.httpStatus === 200 && hasString(answered, 'calendarId') && hasString(answered, 'name')
                ? { status: 'success', calendarId: answered['calendarId'] as string, name: answered['name'] as string }
                : unexpectedAnswer(answer);
            }),
          );

    this.pendingRename = call.pipe(tap((result) => this.renameStateSubject.next(result))).subscribe((result) => this.renameResultSubject.next(result));
  }

  // Starts the deletion of a calendar, or starts it again for one that is being deleted. `name` is
  // the calendar's name as the person typed it, the confirmation the server compares with the
  // stored one (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2), sent as the request's body.
  deleteCalendar(calendarId: string, name: string): void {
    this.pendingDelete?.unsubscribe(); // cancels a pending deletion only
    this.deleteStateSubject.next({ status: 'pending', calendarId });

    const body = DeleteCalendarBody.safeParse({ name });
    const call: Observable<DeleteCalendarResult> = !CalendarId.safeParse(calendarId).success
      ? of(notACalendar()) // no request sent
      : !body.success
        ? of(invalidRequest(body.error)) // no request sent
        : apiCall(this.config, this.store, { method: 'DELETE', path: calendarPath(calendarId, ''), body: body.data, codes: DELETE_CODES }).pipe(
            map((answer): DeleteCalendarResult => {
              if (answer.status !== 'ok') return answer;
              const answered = answer.body as { state?: unknown } | undefined;
              return answer.httpStatus === 202 && answered?.state === 'deleting' ? { status: 'success', calendarId, state: 'deleting' } : unexpectedAnswer(answer);
            }),
          );

    this.pendingDelete = call.pipe(tap((result) => this.deleteStateSubject.next(result))).subscribe((result) => this.deleteResultSubject.next(result));
  }

  // Sends the pending invitation of a calendar's Administrator again.
  resendAdministratorInvitation(calendarId: string): void {
    this.pendingResend?.unsubscribe(); // cancels a pending resend only
    this.resendStateSubject.next({ status: 'pending', calendarId });

    const call: Observable<ResendAdministratorResult> = CalendarId.safeParse(calendarId).success
      ? apiCall(this.config, this.store, { method: 'POST', path: calendarPath(calendarId, '/administrator/invitation'), codes: RESEND_CODES }).pipe(
          map((answer): ResendAdministratorResult => {
            if (answer.status !== 'ok') return answer;
            const answered = answer.body;
            return answer.httpStatus === 202 && hasString(answered, 'userId') && hasString(answered, 'email') && answered['status'] === 'pending'
              ? { status: 'success', user: { userId: answered['userId'] as string, email: answered['email'] as string, status: 'pending' } }
              : unexpectedAnswer(answer);
          }),
        )
      : of(notACalendar()); // no request sent

    this.pendingResend = call.pipe(tap((result) => this.resendStateSubject.next(result))).subscribe((result) => this.resendResultSubject.next(result));
  }
}

// The failure for an identifier that is not a calendar's, answered without sending a request.
function notACalendar(): ApiFailure<'invalid_request'> {
  return apiFailure('invalid_request', 'calendarId: expected a calendar identifier');
}

// Whether a value is one calendar as the routes answer it (docs/ARCHITECTURE.md section 4, "A
// calendar's life"): the identifier, the name, the state, when it was created, the Administrator's
// address, which is empty once their link is gone, with the state of their invitation, the
// number of Users, and what its assistant runs on: a key of its own, the platform's, both or
// neither (docs/ARCHITECTURE.md section 4, "A calendar's own key").
function isCalendarSummary(value: unknown): value is CalendarSummary {
  if (!hasString(value, 'calendarId') || !hasString(value, 'name') || !hasString(value, 'createdAt')) return false;
  if (!CALENDAR_STATES.some((state) => state === value['state']) || typeof value['userCount'] !== 'number') return false;
  const administrator = value['administrator'];
  const assistant = value['assistant'] as { ownKey?: unknown; globalKeyAllowed?: unknown } | null | undefined;
  if (typeof assistant?.ownKey !== 'boolean' || typeof assistant.globalKeyAllowed !== 'boolean') return false;
  return hasString(administrator, 'email') && LINK_STATES.some((state) => state === administrator['status']);
}

// One calendar with the fields of the contract and no other.
function toSummary({ calendarId, name, state, createdAt, administrator, userCount, assistant }: CalendarSummary): CalendarSummary {
  return {
    calendarId,
    name,
    state,
    createdAt,
    administrator: { email: administrator.email, status: administrator.status },
    userCount,
    assistant: { ownKey: assistant.ownKey, globalKeyAllowed: assistant.globalKeyAllowed },
  };
}

// A success is checked for its status, the array under `calendars` and each of its elements.
function toListResult(answer: ApiOk): ListCalendarsResult {
  const body = answer.body as { calendars?: unknown } | undefined;
  if (answer.httpStatus === 200 && Array.isArray(body?.calendars) && body.calendars.every(isCalendarSummary)) {
    const calendars: CalendarSummary[] = body.calendars;
    return { status: 'success', calendars: calendars.map(toSummary) };
  }
  return unexpectedAnswer(answer);
}
