import { CalendarIdParam, UpdateMeBody, type ApiErrorCode, type MyCalendar, type MyInvitation, type PersonResponse } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subject, Subscription, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { apiCall, hasString, invalidRequest, unexpectedAnswer, type ApiConfig, type ApiOk } from './api';
import type {
  AnswerInvitationResult,
  AnswerInvitationState,
  InvitationAnswer,
  LeaveCalendarResult,
  LeaveCalendarState,
  MeResult,
  MeState,
  SaveDetailsResult,
  SaveDetailsState,
} from './me.types';
import type { SessionStore } from './session.store';

// The person's own routes (docs/FRONTEND_SERVICES.md section 23, docs/MULTI_CALENDAR_ARCHITECTURE.md
// section 9.2): GET /me, the person with their three details, a detail not typed yet null, their
// calendars and the invitations that wait; PUT /me, the three details saved; the answer to an
// invitation, accepted or declined; and a User's leaving of a calendar. Four pairs of streams,
// independent of each other. Every success but the leaving that ended the account carries the
// person as GET /me answers them, and `person$` gives each of them as it comes.

export const ME_CODES = ['forbidden', 'user_not_found', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const SAVE_CODES = ['invalid_json', 'invalid_request', 'user_not_found', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const ANSWER_CODES = ['invalid_request', 'invitation_not_found', 'user_not_found', 'details_required', 'concurrent_update', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const LEAVE_CODES = ['invalid_request', 'calendar_not_found', 'forbidden', 'concurrent_update', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const DETAILS = ['givenName', 'familyName', 'address'] as const;

/** What "Save" hands over: the three details, as the form holds them; null for no postal address. */
export type PersonDetails = { givenName: string; familyName: string; address: string | null };

export class MeService {
  // Pair 1: the read.
  private readonly resultSubject = new ReplaySubject<MeResult>(1);
  readonly meResult$: Observable<MeResult> = this.resultSubject.asObservable();
  private readonly stateSubject = new BehaviorSubject<MeState>({ status: 'idle' });
  readonly meState$: Observable<MeState> = this.stateSubject.asObservable();
  private pending?: Subscription;

  // Pair 2: the details saved.
  private readonly saveResultSubject = new ReplaySubject<SaveDetailsResult>(1);
  readonly saveDetailsResult$: Observable<SaveDetailsResult> = this.saveResultSubject.asObservable();
  private readonly saveStateSubject = new BehaviorSubject<SaveDetailsState>({ status: 'idle' });
  readonly saveDetailsState$: Observable<SaveDetailsState> = this.saveStateSubject.asObservable();
  private pendingSave?: Subscription;

  // Pair 3: an invitation answered.
  private readonly answerResultSubject = new ReplaySubject<AnswerInvitationResult>(1);
  readonly answerInvitationResult$: Observable<AnswerInvitationResult> = this.answerResultSubject.asObservable();
  private readonly answerStateSubject = new BehaviorSubject<AnswerInvitationState>({ status: 'idle' });
  readonly answerInvitationState$: Observable<AnswerInvitationState> = this.answerStateSubject.asObservable();
  private pendingAnswer?: Subscription;

  // Pair 4: a calendar left.
  private readonly leaveResultSubject = new ReplaySubject<LeaveCalendarResult>(1);
  readonly leaveCalendarResult$: Observable<LeaveCalendarResult> = this.leaveResultSubject.asObservable();
  private readonly leaveStateSubject = new BehaviorSubject<LeaveCalendarState>({ status: 'idle' });
  readonly leaveCalendarState$: Observable<LeaveCalendarState> = this.leaveStateSubject.asObservable();
  private pendingLeave?: Subscription;

  // The person of every success that carries one, as it comes: nothing is replayed.
  private readonly personSubject = new Subject<PersonResponse>();
  readonly person$: Observable<PersonResponse> = this.personSubject.asObservable();

  constructor(
    private readonly config: ApiConfig,
    private readonly store: SessionStore,
  ) {}

  getMe(): void {
    this.pending?.unsubscribe(); // a read asked again replaces the one under way
    this.stateSubject.next({ status: 'pending' });

    this.pending = apiCall(this.config, this.store, { method: 'GET', path: '/me', codes: ME_CODES })
      .pipe(
        map((answer): MeResult => {
          if (answer.status !== 'ok') return answer;
          const me = toPerson(answer);
          return me === null ? unexpectedAnswer(answer) : { status: 'success', me };
        }),
        tap((result) => this.stateSubject.next(result)),
      )
      // Forward `next` only: a completed subject would ignore every later call
      // (docs/FRONTEND_SERVICES.md section 3.2).
      .subscribe((result) => {
        this.resultSubject.next(result);
        if (result.status === 'success') this.personSubject.next(result.me);
      });
  }

  // The three details, checked with the shared schema before anything is sent; what is sent is the
  // schema's output, each detail trimmed.
  saveDetails(details: PersonDetails): void {
    this.pendingSave?.unsubscribe(); // cancels a pending save only
    this.saveStateSubject.next({ status: 'pending' });

    const body = UpdateMeBody.safeParse(details);
    const call: Observable<SaveDetailsResult> = body.success
      ? apiCall(this.config, this.store, { method: 'PUT', path: '/me', body: body.data, codes: SAVE_CODES }).pipe(
          map((answer): SaveDetailsResult => {
            if (answer.status !== 'ok') return answer;
            const me = toPerson(answer);
            return me === null ? unexpectedAnswer(answer) : { status: 'success', me };
          }),
        )
      : of(invalidRequest(body.error)); // no request sent

    this.pendingSave = call.pipe(tap((result) => this.saveStateSubject.next(result))).subscribe((result) => {
      this.saveResultSubject.next(result);
      if (result.status === 'success') this.personSubject.next(result.me);
    });
  }

  // "Accept" or "Decline" on the invitation to one calendar.
  answerInvitation(calendarId: string, answer: InvitationAnswer): void {
    this.pendingAnswer?.unsubscribe(); // cancels a pending answer only
    this.answerStateSubject.next({ status: 'pending', calendarId, answer });

    const id = CalendarIdParam.safeParse({ calendarId });
    const call: Observable<AnswerInvitationResult> = id.success
      ? apiCall(this.config, this.store, { method: 'POST', path: `/me/invitations/${encodeURIComponent(calendarId)}/${answer}`, codes: ANSWER_CODES }).pipe(
          map((reply): AnswerInvitationResult => {
            if (reply.status !== 'ok') return reply;
            const me = toPerson(reply);
            return me === null ? unexpectedAnswer(reply) : { status: 'success', calendarId, answer, me };
          }),
        )
      : of(invalidRequest(id.error)); // no request sent

    this.pendingAnswer = call.pipe(tap((result) => this.answerStateSubject.next(result))).subscribe((result) => {
      this.answerResultSubject.next(result);
      if (result.status === 'success') this.personSubject.next(result.me);
    });
  }

  // "Leave this calendar". A 200 carries the person without the calendar; a 204 has no body, and
  // says that the account was ended with its last link: the person is then null.
  leaveCalendar(calendarId: string): void {
    this.pendingLeave?.unsubscribe(); // cancels a pending leaving only
    this.leaveStateSubject.next({ status: 'pending', calendarId });

    const id = CalendarIdParam.safeParse({ calendarId });
    const call: Observable<LeaveCalendarResult> = id.success
      ? apiCall(this.config, this.store, { method: 'DELETE', path: `/me/calendars/${encodeURIComponent(calendarId)}`, codes: LEAVE_CODES }).pipe(
          map((reply): LeaveCalendarResult => {
            if (reply.status !== 'ok') return reply;
            if (reply.httpStatus === 204 && reply.body === undefined) return { status: 'success', calendarId, me: null };
            const me = toPerson(reply);
            return me === null ? unexpectedAnswer(reply) : { status: 'success', calendarId, me };
          }),
        )
      : of(invalidRequest(id.error)); // no request sent

    this.pendingLeave = call.pipe(tap((result) => this.leaveStateSubject.next(result))).subscribe((result) => {
      this.leaveResultSubject.next(result);
      if (result.status === 'success' && result.me !== null) this.personSubject.next(result.me);
    });
  }
}

// Whether a value is a calendar of the person, or an invitation: its identifier and its name are
// strings and its role is one of the two a calendar has.
function isLink(value: unknown): value is Pick<MyCalendar, 'calendarId' | 'name' | 'role'> {
  return hasString(value, 'calendarId') && hasString(value, 'name') && (value.role === 'admin' || value.role === 'user');
}

// Whether a value is a calendar of the person as the routes answer it: a link, with the two
// yes-or-no values of its assistant.
function isCalendar(value: unknown): boolean {
  const calendar = value as { assistant?: unknown; assistantOwnKey?: unknown };
  return isLink(value) && typeof calendar.assistant === 'boolean' && typeof calendar.assistantOwnKey === 'boolean';
}

// The person a 200 of a route under /me carries, or null when the answer is not one. It is checked field by
// field: the identifier and the address strings, each detail a string or null, `superuser` a yes
// or a no, every calendar and every invitation complete, the calendar that pays the assistant
// outside a calendar an identifier or null. Only those fields are kept.
export function toPerson(answer: ApiOk): PersonResponse | null {
  const body = (answer.body ?? {}) as Partial<Record<keyof PersonResponse, unknown>>;
  const { calendars, invitations } = body;
  const detailsOk = DETAILS.every((detail) => typeof body[detail] === 'string' || body[detail] === null);
  const listsOk =
    Array.isArray(calendars) &&
    // A calendar also says whether it has the assistant, and whether with a key of its own; an
    // invitation does not.
    calendars.every(isCalendar) &&
    Array.isArray(invitations) &&
    invitations.every((invitation) => isLink(invitation) && hasString(invitation, 'invitedAt'));
  // The calendar that pays the assistant outside a calendar: an identifier, or null for none.
  const payerOk = typeof body.assistantPayer === 'string' || body.assistantPayer === null;
  if (answer.httpStatus !== 200 || !payerOk || typeof body.id !== 'string' || typeof body.email !== 'string' || typeof body.superuser !== 'boolean' || !detailsOk || !listsOk) {
    return null;
  }
  const me = body as PersonResponse;
  return {
    id: me.id,
    email: me.email,
    givenName: me.givenName,
    familyName: me.familyName,
    address: me.address,
    superuser: me.superuser,
    calendars: (calendars as MyCalendar[]).map(({ calendarId, name, role, assistant, assistantOwnKey }) => ({ calendarId, name, role, assistant, assistantOwnKey })),
    invitations: (invitations as MyInvitation[]).map(({ calendarId, name, role, invitedAt }) => ({ calendarId, name, role, invitedAt })),
    assistantPayer: me.assistantPayer,
  };
}
