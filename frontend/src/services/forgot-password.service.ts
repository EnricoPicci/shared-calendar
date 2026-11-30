import { EmailAddress, passwordProblems } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription, of } from 'rxjs';
import { catchError, filter, map, tap } from 'rxjs/operators';
import { cognitoRequest, describe, readCognitoBody, readCognitoError } from './cognito';
import type {
  ConfirmPasswordFailureReason,
  ConfirmPasswordResult,
  ConfirmPasswordState,
  ForgotPasswordConfig,
  RequestCodeFailureReason,
  RequestCodeResult,
  RequestCodeState,
} from './forgot-password.types';

// A person who forgot their password gets back in alone (docs/ARCHITECTURE.md section 6.11,
// docs/FRONTEND_SERVICES.md section 28), by two calls straight to Cognito, with no token and no
// route of the API: ForgotPassword, at which Cognito e-mails a code to the address when it has an
// account that can be recovered, and ConfirmForgotPassword, which sets a new password with that
// code. Nobody is signed in by either: the person signs in afterwards with the new password.
//
// The service never says whether an address has an account: every answer of Cognito that would
// tell it apart is read as the answer an unknown address gets. The address, the code and the
// password live only in the arguments and in the request body: never stored, never put in a
// stream, a state or a message (docs/FRONTEND_SERVICES.md section 2, rule 6).

// Cognito's answers to ForgotPassword that are read as "a code was sent": an address with no
// account, which the real Cognito answers with a made-up destination and the local emulator with
// UserNotFoundException; an account that never signed in or is disabled (NotAuthorizedException);
// one with no address to send to (InvalidParameterException).
const SILENT_REQUEST_TYPES = new Set(['UserNotFoundException', 'NotAuthorizedException', 'InvalidParameterException']);

// How the other refusals of either request read. A Map, so that only a type written here is found.
const REASON_BY_TYPE = new Map<string, 'code_refused' | 'password_refused' | 'too_many_attempts'>([
  ['CodeMismatchException', 'code_refused'],
  ['ExpiredCodeException', 'code_refused'],
  // What an address with no account, or with an account that cannot be recovered, answers to a
  // code: the same as a wrong code.
  ['UserNotFoundException', 'code_refused'],
  ['NotAuthorizedException', 'code_refused'],
  // A code Cognito does not take as one, such as a text with a space inside.
  ['InvalidParameterException', 'code_refused'],
  ['InvalidPasswordException', 'password_refused'],
  ['LimitExceededException', 'too_many_attempts'],
  ['TooManyRequestsException', 'too_many_attempts'],
  ['TooManyFailedAttemptsException', 'too_many_attempts'],
]);

export class ForgotPasswordService {
  // Pure reactive streams: outcomes only, replayed to late subscribers. The buffer of one cannot
  // be emptied, so reset() overwrites it: `undefined` takes the place of the last outcome and is
  // never passed on.
  private readonly requestSubject = new ReplaySubject<RequestCodeResult | undefined>(1);
  readonly requestCodeResult$: Observable<RequestCodeResult> = this.requestSubject.pipe(filter((result): result is RequestCodeResult => result !== undefined));
  private readonly confirmSubject = new ReplaySubject<ConfirmPasswordResult | undefined>(1);
  readonly confirmPasswordResult$: Observable<ConfirmPasswordResult> = this.confirmSubject.pipe(filter((result): result is ConfirmPasswordResult => result !== undefined));

  // State machines: idle → pending → success | failure → pending → …
  private readonly requestState = new BehaviorSubject<RequestCodeState>({ status: 'idle' });
  readonly requestCodeState$: Observable<RequestCodeState> = this.requestState.asObservable();
  private readonly confirmState = new BehaviorSubject<ConfirmPasswordState>({ status: 'idle' });
  readonly confirmPasswordState$: Observable<ConfirmPasswordState> = this.confirmState.asObservable();

  // The request in flight of each method, so that a new call can abandon it.
  private requesting?: Subscription;
  private confirming?: Subscription;

  constructor(private readonly config: ForgotPasswordConfig) {}

  // Asks Cognito to e-mail a code to `email`, which goes as the sign-in sends it: without the
  // spaces around it and in lower case. A text that is no address has no account: it is not sent,
  // and answers as an unknown address does.
  requestCode(email: string): void {
    this.requesting?.unsubscribe(); // aborts the previous request; its answer is discarded
    this.requestState.next({ status: 'pending' });
    const address = EmailAddress.safeParse(email);
    const call: Observable<RequestCodeResult> = address.success
      ? cognitoRequest(this.config, 'ForgotPassword', { ClientId: this.config.clientId, Username: address.data }).pipe(
          map(({ status, text }) => toRequestResult(status, text)),
          catchError((err: unknown) => of<RequestCodeResult>({ status: 'failure', reason: 'network', message: describe(err) })),
        )
      : of({ status: 'success' });
    // Forward `next` only: a completed or errored subject would ignore every later call
    // (docs/FRONTEND_SERVICES.md section 3.2).
    this.requesting = call.pipe(tap((result) => this.requestState.next(result))).subscribe((result) => this.requestSubject.next(result));
  }

  // Sets `newPassword` as the password of the account of `email`, with the code Cognito e-mailed.
  // The password is checked with the shared rule first: one the rule refuses is never sent. The
  // code goes without the spaces around it, which a copy from a mail brings along.
  confirmPassword(email: string, code: string, newPassword: string): void {
    this.confirming?.unsubscribe(); // aborts the previous request; its answer is discarded
    this.confirmState.next({ status: 'pending' });
    const problems = passwordProblems(newPassword);
    const address = EmailAddress.safeParse(email);
    let call: Observable<ConfirmPasswordResult>;
    if (problems.length > 0) {
      call = of({ status: 'failure', reason: 'new_password_refused', message: 'The new password does not meet the rule', problems });
    } else if (!address.success) {
      call = of(refusal('code_refused', 'This is not an e-mail address')); // no account, so no code is its own
    } else {
      call = cognitoRequest(this.config, 'ConfirmForgotPassword', {
        ClientId: this.config.clientId,
        Username: address.data,
        ConfirmationCode: code.trim(),
        Password: newPassword,
      }).pipe(
        map(({ status, text }) => toConfirmResult(status, text)),
        catchError((err: unknown) => of(refusal('network', describe(err)))),
      );
    }
    this.confirming = call.pipe(tap((result) => this.confirmState.next(result))).subscribe((result) => this.confirmSubject.next(result));
  }

  // Back to the first state, as when the service was created: no request in flight, both states
  // `idle`, no outcome to replay. The service lives as long as the page, so the screen calls this
  // when it opens and when it closes.
  reset(): void {
    this.requesting?.unsubscribe();
    this.confirming?.unsubscribe();
    this.requesting = undefined;
    this.confirming = undefined;
    this.requestSubject.next(undefined);
    this.confirmSubject.next(undefined);
    this.requestState.next({ status: 'idle' });
    this.confirmState.next({ status: 'idle' });
  }
}

function refusal(reason: Exclude<ConfirmPasswordFailureReason, 'new_password_refused'>, message: string): ConfirmPasswordResult {
  return { status: 'failure', reason, message };
}

// What a failed answer is, as far as the list above knows its type. The message is written here,
// from the status and from a type of the lists of this file: Cognito's own message is never
// copied, since it can quote the address it refuses.
function readFailure(status: number, text: string): { type: string; known: ReturnType<typeof REASON_BY_TYPE.get>; fallback: 'server' | 'unexpected'; message: string } {
  const body = readCognitoBody(text);
  if (body === undefined) return { type: '', known: undefined, fallback: 'server', message: `Cognito answered ${status} without JSON` };
  const { type } = readCognitoError(body);
  const named = REASON_BY_TYPE.has(type) || SILENT_REQUEST_TYPES.has(type);
  return { type, known: REASON_BY_TYPE.get(type), fallback: status >= 500 ? 'server' : 'unexpected', message: named ? `Cognito answered ${status} ${type}` : `Cognito answered ${status}` };
}

// Reads Cognito's answer to ForgotPassword (docs/FRONTEND_SERVICES.md section 28.5). A 200 is a
// success whatever its body: where the code went is not read.
export function toRequestResult(status: number, text: string): RequestCodeResult {
  if (status === 200) return { status: 'success' };
  const { type, known, fallback, message } = readFailure(status, text);
  if (SILENT_REQUEST_TYPES.has(type)) return { status: 'success' };
  const reason: RequestCodeFailureReason = known === 'too_many_attempts' ? known : fallback;
  return { status: 'failure', reason, message };
}

// Reads Cognito's answer to ConfirmForgotPassword (docs/FRONTEND_SERVICES.md section 28.5). A 200
// is a success whatever its body.
export function toConfirmResult(status: number, text: string): ConfirmPasswordResult {
  if (status === 200) return { status: 'success' };
  const { known, fallback, message } = readFailure(status, text);
  return refusal(known ?? fallback, message);
}
