import { ASSISTANT_KEY_STATES, CalendarIdParam, SetAssistantKeyBody, SetGlobalKeyAllowedBody, type ApiErrorCode, type CalendarAssistant } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription, of } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { apiCall, calendarPath, hasString, invalidRequest, unexpectedAnswer, type ApiConfig, type ApiFailure, type ApiOk } from './api';
import type {
  CalendarAssistantResult,
  CalendarAssistantState,
  CheckAssistantKeyResult,
  CheckAssistantKeyState,
  RemoveAssistantKeyResult,
  RemoveAssistantKeyState,
  SaveAssistantKeyResult,
  SaveAssistantKeyState,
  SetGlobalKeyResult,
  SetGlobalKeyState,
} from './assistant-settings.types';
import type { SessionStore } from './session.store';

// The assistant of one calendar (docs/FRONTEND_SERVICES.md section 30): the five routes under
// /calendars/{calendarId}/assistant (docs/ARCHITECTURE.md section 4, "A calendar's own key"),
// five pairs of streams, independent of each other. The calendar is an argument of each method:
// a super-user sets the platform's key for a calendar from the list of all of them.
//
// The key a person types is held for the one request that saves it and nowhere else: no field of
// the service, no state and no result carries it, and no route answers it.

const COMMON = ['forbidden', 'calendar_not_found', 'invalid_request', 'internal_error'] as const satisfies readonly ApiErrorCode[];
const SAVE_KEY_CODES = [...COMMON, 'invalid_json', 'assistant_key_refused', 'assistant_unavailable'] as const satisfies readonly ApiErrorCode[];
const GLOBAL_KEY_CODES = [...COMMON, 'invalid_json'] as const satisfies readonly ApiErrorCode[];

export class AssistantSettingsService {
  // Pair 1: the read.
  private readonly assistantResultSubject = new ReplaySubject<CalendarAssistantResult>(1);
  readonly assistantResult$: Observable<CalendarAssistantResult> = this.assistantResultSubject.asObservable();
  private readonly assistantStateSubject = new BehaviorSubject<CalendarAssistantState>({ status: 'idle' });
  readonly assistantState$: Observable<CalendarAssistantState> = this.assistantStateSubject.asObservable();
  private pendingGet?: Subscription;

  // Pair 2: a key of the calendar's own, saved.
  private readonly saveKeyResultSubject = new ReplaySubject<SaveAssistantKeyResult>(1);
  readonly saveKeyResult$: Observable<SaveAssistantKeyResult> = this.saveKeyResultSubject.asObservable();
  private readonly saveKeyStateSubject = new BehaviorSubject<SaveAssistantKeyState>({ status: 'idle' });
  readonly saveKeyState$: Observable<SaveAssistantKeyState> = this.saveKeyStateSubject.asObservable();
  private pendingSaveKey?: Subscription;

  // Pair 3: the key removed.
  private readonly removeKeyResultSubject = new ReplaySubject<RemoveAssistantKeyResult>(1);
  readonly removeKeyResult$: Observable<RemoveAssistantKeyResult> = this.removeKeyResultSubject.asObservable();
  private readonly removeKeyStateSubject = new BehaviorSubject<RemoveAssistantKeyState>({ status: 'idle' });
  readonly removeKeyState$: Observable<RemoveAssistantKeyState> = this.removeKeyStateSubject.asObservable();
  private pendingRemoveKey?: Subscription;

  // Pair 4: the key checked.
  private readonly checkKeyResultSubject = new ReplaySubject<CheckAssistantKeyResult>(1);
  readonly checkKeyResult$: Observable<CheckAssistantKeyResult> = this.checkKeyResultSubject.asObservable();
  private readonly checkKeyStateSubject = new BehaviorSubject<CheckAssistantKeyState>({ status: 'idle' });
  readonly checkKeyState$: Observable<CheckAssistantKeyState> = this.checkKeyStateSubject.asObservable();
  private pendingCheckKey?: Subscription;

  // Pair 5: the platform's key, allowed or not.
  private readonly globalKeyResultSubject = new ReplaySubject<SetGlobalKeyResult>(1);
  readonly globalKeyResult$: Observable<SetGlobalKeyResult> = this.globalKeyResultSubject.asObservable();
  private readonly globalKeyStateSubject = new BehaviorSubject<SetGlobalKeyState>({ status: 'idle' });
  readonly globalKeyState$: Observable<SetGlobalKeyState> = this.globalKeyStateSubject.asObservable();
  private pendingGlobalKey?: Subscription;

  constructor(
    private readonly config: ApiConfig,
    private readonly store: SessionStore,
  ) {}

  // What the calendar's assistant runs on: its Administrator's and a super-user's to read.
  getAssistant(calendarId: string): void {
    this.pendingGet?.unsubscribe(); // cancels a pending read only
    this.assistantStateSubject.next({ status: 'pending', calendarId });

    // An identifier that is not a calendar's is refused before any request, as the API would.
    const id = CalendarIdParam.safeParse({ calendarId });
    const call: Observable<CalendarAssistantResult> = id.success
      ? apiCall(this.config, this.store, { method: 'GET', path: calendarPath(calendarId, '/assistant'), codes: COMMON }).pipe(
          map((answer): CalendarAssistantResult => (answer.status === 'ok' ? toAssistantResult(answer, calendarId) : answer)),
        )
      : of(invalidRequest(id.error)); // no request sent

    this.pendingGet = call
      .pipe(tap((result) => this.assistantStateSubject.next(result)))
      // Forward `next` only: a completed subject would ignore every later call
      // (docs/FRONTEND_SERVICES.md section 3.2).
      .subscribe((result) => this.assistantResultSubject.next(result));
  }

  // Saves a key of the calendar's own, in the place of the one it has. `responsible` is the box
  // the person ticked: the key's Anthropic account is theirs to answer for. The key and the box
  // are checked with the shared rule before any request: a text that is not shaped like a key,
  // or a box not ticked, is answered here.
  saveKey(calendarId: string, key: string, responsible: boolean): void {
    this.pendingSaveKey?.unsubscribe(); // cancels a pending save only
    this.saveKeyStateSubject.next({ status: 'pending', calendarId }); // never the key

    const id = CalendarIdParam.safeParse({ calendarId });
    const body = SetAssistantKeyBody.safeParse({ key, responsible });
    const call: Observable<SaveAssistantKeyResult> = !id.success
      ? of(invalidRequest(id.error))
      : !body.success
        ? of(invalidRequest(body.error)) // no request sent
        : apiCall(this.config, this.store, { method: 'PUT', path: calendarPath(calendarId, '/assistant/key'), body: body.data, codes: SAVE_KEY_CODES }).pipe(
            map((answer): SaveAssistantKeyResult => (answer.status === 'ok' ? toAssistantResult(answer, calendarId) : answer)),
          );

    this.pendingSaveKey = call
      .pipe(tap((result) => this.saveKeyStateSubject.next(result)))
      .subscribe((result) => this.saveKeyResultSubject.next(result)); // `next` only, as above
  }

  // Removes the calendar's own key: a success also when it had none.
  removeKey(calendarId: string): void {
    this.pendingRemoveKey?.unsubscribe(); // cancels a pending removal only
    this.removeKeyStateSubject.next({ status: 'pending', calendarId });

    const id = CalendarIdParam.safeParse({ calendarId });
    const call: Observable<RemoveAssistantKeyResult> = id.success
      ? apiCall(this.config, this.store, { method: 'DELETE', path: calendarPath(calendarId, '/assistant/key'), codes: COMMON }).pipe(
          map((answer): RemoveAssistantKeyResult => (answer.status === 'ok' ? toAssistantResult(answer, calendarId) : answer)),
        )
      : of(invalidRequest(id.error)); // no request sent

    this.pendingRemoveKey = call
      .pipe(tap((result) => this.removeKeyStateSubject.next(result)))
      .subscribe((result) => this.removeKeyResultSubject.next(result)); // `next` only, as above
  }

  // Asks Anthropic about the calendar's own key, now: accepted, refused, not known because
  // Anthropic could not be asked, or none when the calendar has no key.
  checkKey(calendarId: string): void {
    this.pendingCheckKey?.unsubscribe(); // cancels a pending check only
    this.checkKeyStateSubject.next({ status: 'pending', calendarId });

    const id = CalendarIdParam.safeParse({ calendarId });
    const call: Observable<CheckAssistantKeyResult> = id.success
      ? apiCall(this.config, this.store, { method: 'POST', path: calendarPath(calendarId, '/assistant/key/check'), codes: COMMON }).pipe(
          map((answer): CheckAssistantKeyResult => (answer.status === 'ok' ? toCheckResult(answer) : answer)),
        )
      : of(invalidRequest(id.error)); // no request sent

    this.pendingCheckKey = call
      .pipe(tap((result) => this.checkKeyStateSubject.next(result)))
      .subscribe((result) => this.checkKeyResultSubject.next(result)); // `next` only, as above
  }

  // Says whether the calendar may use the platform's key: a super-user's alone.
  setGlobalKey(calendarId: string, allowed: boolean): void {
    this.pendingGlobalKey?.unsubscribe(); // cancels a pending change of the setting only
    this.globalKeyStateSubject.next({ status: 'pending', calendarId, allowed });

    const id = CalendarIdParam.safeParse({ calendarId });
    const body = SetGlobalKeyAllowedBody.safeParse({ allowed });
    const call: Observable<SetGlobalKeyResult> = !id.success
      ? of(invalidRequest(id.error))
      : !body.success
        ? of(invalidRequest(body.error)) // no request sent
        : apiCall(this.config, this.store, { method: 'PUT', path: calendarPath(calendarId, '/assistant/global-key'), body: body.data, codes: GLOBAL_KEY_CODES }).pipe(
            map((answer): SetGlobalKeyResult => (answer.status === 'ok' ? toAssistantResult(answer, calendarId) : answer)),
          );

    this.pendingGlobalKey = call
      .pipe(tap((result) => this.globalKeyStateSubject.next(result)))
      .subscribe((result) => this.globalKeyResultSubject.next(result)); // `next` only, as above
  }
}

// What an answer says of the calendar's own key: null, or its last characters and when it was
// saved. Undefined when it is neither.
function ownKeyOf(value: unknown): CalendarAssistant['ownKey'] | undefined {
  if (value === null) return null;
  return hasString(value, 'endsWith') && hasString(value, 'setAt') ? { endsWith: value['endsWith'] as string, setAt: value['setAt'] as string } : undefined;
}

// Four of the routes answer 200 with the assistant of the calendar asked for. Only the fields of
// the contract are kept: whatever else an answer carried goes no further.
function toAssistantResult(answer: ApiOk, calendarId: string): { status: 'success'; assistant: CalendarAssistant } | ApiFailure<never> {
  const body = answer.body as Partial<Record<keyof CalendarAssistant, unknown>> | null | undefined;
  const ownKey = ownKeyOf(body?.ownKey);
  if (answer.httpStatus === 200 && body?.calendarId === calendarId && typeof body.globalKeyAllowed === 'boolean' && typeof body.available === 'boolean' && ownKey !== undefined) {
    return { status: 'success', assistant: { calendarId, globalKeyAllowed: body.globalKeyAllowed, ownKey, available: body.available } };
  }
  return unexpectedAnswer(answer);
}

// The check answers 200 with one of the four states.
function toCheckResult(answer: ApiOk): CheckAssistantKeyResult {
  const state = (answer.body as { state?: unknown } | null | undefined)?.state;
  const known = ASSISTANT_KEY_STATES.find((candidate) => candidate === state);
  return answer.httpStatus === 200 && known !== undefined ? { status: 'success', state: known } : unexpectedAnswer(answer);
}
