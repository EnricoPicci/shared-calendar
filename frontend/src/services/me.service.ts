import type { ApiErrorCode, MyCalendar, MyInvitation, PersonResponse } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { apiCall, hasString, unexpectedAnswer, type ApiConfig, type ApiOk } from './api';
import type { MeResult, MeState } from './me.types';
import type { SessionStore } from './session.store';

// Calls GET /me as the signed-in person (docs/FRONTEND_SERVICES.md section 23): the person, their
// three details, a detail not typed yet null, and the calendars they are in
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2).

export const ME_CODES = ['forbidden', 'user_not_found', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const DETAILS = ['givenName', 'familyName', 'address'] as const;

export class MeService {
  private readonly resultSubject = new ReplaySubject<MeResult>(1);
  readonly meResult$: Observable<MeResult> = this.resultSubject.asObservable();
  private readonly stateSubject = new BehaviorSubject<MeState>({ status: 'idle' });
  readonly meState$: Observable<MeState> = this.stateSubject.asObservable();
  private pending?: Subscription;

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
      .subscribe((result) => this.resultSubject.next(result));
  }
}

// Whether a value is a calendar of the person, or an invitation: its identifier and its name are
// strings and its role is one of the two a calendar has.
function isLink(value: unknown): value is MyCalendar {
  return hasString(value, 'calendarId') && hasString(value, 'name') && (value.role === 'admin' || value.role === 'user');
}

// The person a 200 of GET /me carries, or null when the answer is not one. It is checked field by
// field: the identifier and the address strings, each detail a string or null, `superuser` a yes
// or a no, every calendar and every invitation complete. Only those fields are kept.
export function toPerson(answer: ApiOk): PersonResponse | null {
  const body = (answer.body ?? {}) as Partial<Record<keyof PersonResponse, unknown>>;
  const { calendars, invitations } = body;
  const detailsOk = DETAILS.every((detail) => typeof body[detail] === 'string' || body[detail] === null);
  const listsOk =
    Array.isArray(calendars) &&
    calendars.every(isLink) &&
    Array.isArray(invitations) &&
    invitations.every((invitation) => isLink(invitation) && hasString(invitation, 'invitedAt'));
  if (answer.httpStatus !== 200 || typeof body.id !== 'string' || typeof body.email !== 'string' || typeof body.superuser !== 'boolean' || !detailsOk || !listsOk) {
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
    calendars: (calendars as MyCalendar[]).map(({ calendarId, name, role }) => ({ calendarId, name, role })),
    invitations: (invitations as MyInvitation[]).map(({ calendarId, name, role, invitedAt }) => ({ calendarId, name, role, invitedAt })),
  };
}
