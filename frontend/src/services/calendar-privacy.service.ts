import { CalendarIdParam, CalendarPrivacyBody, type ApiErrorCode } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { apiCall, calendarPath, invalidRequest, unexpectedAnswer, type ApiConfig, type ApiFailure, type ApiOk } from './api';
import type { CalendarPrivacy, CalendarPrivacyResult, CalendarPrivacyState, SaveCalendarPrivacyResult, SaveCalendarPrivacyState } from './calendar-privacy.types';
import type { SessionStore } from './session.store';

// A calendar's own privacy notice (docs/FRONTEND_SERVICES.md section 29): GET and PUT
// /calendars/{calendarId}/privacy (docs/GDPR_ANALYSIS.md section 6, G1), two pairs of streams,
// independent of each other. The calendar is an argument of each method, since the notice of a
// calendar is also read from outside it, by a person invited to it.

const GET_CODES = ['calendar_not_found', 'invalid_request', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const SAVE_CODES = ['forbidden', 'calendar_not_found', 'invalid_json', 'invalid_request', 'internal_error'] as const satisfies readonly ApiErrorCode[];

export class CalendarPrivacyService {
  // Pair 1: the read.
  private readonly privacyResultSubject = new ReplaySubject<CalendarPrivacyResult>(1);
  readonly privacyResult$: Observable<CalendarPrivacyResult> = this.privacyResultSubject.asObservable();
  private readonly privacyStateSubject = new BehaviorSubject<CalendarPrivacyState>({ status: 'idle' });
  readonly privacyState$: Observable<CalendarPrivacyState> = this.privacyStateSubject.asObservable();
  private pendingGet?: Subscription;

  // Pair 2: the save.
  private readonly saveResultSubject = new ReplaySubject<SaveCalendarPrivacyResult>(1);
  readonly saveResult$: Observable<SaveCalendarPrivacyResult> = this.saveResultSubject.asObservable();
  private readonly saveStateSubject = new BehaviorSubject<SaveCalendarPrivacyState>({ status: 'idle' });
  readonly saveState$: Observable<SaveCalendarPrivacyState> = this.saveStateSubject.asObservable();
  private pendingSave?: Subscription;

  constructor(
    private readonly config: ApiConfig,
    private readonly store: SessionStore,
  ) {}

  getPrivacy(calendarId: string): void {
    this.pendingGet?.unsubscribe(); // cancels a pending read only, never a save
    this.privacyStateSubject.next({ status: 'pending', calendarId });

    // An identifier that is not a calendar's is refused before any request, as the API would.
    const id = CalendarIdParam.safeParse({ calendarId });
    const call: Observable<CalendarPrivacyResult> = id.success
      ? apiCall(this.config, this.store, { method: 'GET', path: calendarPath(calendarId, '/privacy'), codes: GET_CODES }).pipe(
          map((answer): CalendarPrivacyResult => (answer.status === 'ok' ? toPrivacyResult(answer, calendarId) : answer)),
        )
      : of(invalidRequest(id.error)); // no request sent

    this.pendingGet = call
      .pipe(tap((result) => this.privacyStateSubject.next(result)))
      // Forward `next` only: a completed subject would ignore every later call
      // (docs/FRONTEND_SERVICES.md section 3.2).
      .subscribe((result) => this.privacyResultSubject.next(result));
  }

  // The notice as typed, or null to take it away.
  savePrivacy(calendarId: string, privacyNotice: string | null): void {
    this.pendingSave?.unsubscribe(); // cancels a pending save only, never a read
    this.saveStateSubject.next({ status: 'pending', calendarId });

    // Checked with the shared rules, so the front end refuses exactly what the API refuses: the
    // calendar's identifier, and a text of 1 to 5 000 characters, trimmed, or null.
    const id = CalendarIdParam.safeParse({ calendarId });
    const body = CalendarPrivacyBody.safeParse({ privacyNotice });
    const call: Observable<SaveCalendarPrivacyResult> = !id.success
      ? of(invalidRequest(id.error))
      : !body.success
        ? of(invalidRequest(body.error)) // no request sent
        : apiCall(this.config, this.store, { method: 'PUT', path: calendarPath(calendarId, '/privacy'), body: body.data, codes: SAVE_CODES }).pipe(
            map((answer): SaveCalendarPrivacyResult => (answer.status === 'ok' ? toPrivacyResult(answer, calendarId) : answer)),
          );

    this.pendingSave = call
      .pipe(tap((result) => this.saveStateSubject.next(result)))
      // Forward `next` only: a completed subject would ignore every later call
      // (docs/FRONTEND_SERVICES.md section 3.2).
      .subscribe((result) => this.saveResultSubject.next(result));
  }
}

// Both routes answer 200 with the calendar asked for and its notice, a text or null.
function toPrivacyResult(answer: ApiOk, calendarId: string): ({ status: 'success' } & CalendarPrivacy) | ApiFailure<never> {
  const body = answer.body as { calendarId?: unknown; privacyNotice?: unknown } | null | undefined;
  if (answer.httpStatus === 200 && body?.calendarId === calendarId && (body.privacyNotice === null || typeof body.privacyNotice === 'string')) {
    return { status: 'success', calendarId, privacyNotice: body.privacyNotice };
  }
  return unexpectedAnswer(answer);
}
