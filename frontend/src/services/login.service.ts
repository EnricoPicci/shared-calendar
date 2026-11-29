import { EmailAddress, passwordProblems } from '@shared-calendar/shared';
import { BehaviorSubject, Observable, ReplaySubject, Subscription, of } from 'rxjs';
import { catchError, filter, map, switchMap, tap } from 'rxjs/operators';
import { roleOf } from './person.role';
import { apiRequest, type ApiConfig, type ApiFailure, type ApiOk } from './api';
import {
  describe,
  initiateAuth,
  respondToNewPassword,
  toChallengeOutcome,
  toSignInOutcome,
  type AuthOutcome,
  type ChallengeOutcome,
  type CognitoConfig,
  type SignInOutcome,
} from './cognito';
import type { LoginFailureReason, LoginResult, LoginState, NewPasswordRefusal, Tokens } from './login.types';
import { ME_CODES, toPerson } from './me.service';
import type { SessionStore } from './session.store';

// Signs in (docs/FRONTEND_SERVICES.md sections 4 and 10.1) by a direct call to Cognito's
// InitiateAuth with USER_PASSWORD_AUTH, as in docs/ARCHITECTURE.md sections 3.1 and 6.2; there is
// no login endpoint in the API. An account whose password is temporary gets the challenge
// NEW_PASSWORD_REQUIRED instead of tokens; the service then waits for a new password, answers the
// challenge, and signs the person in as a sign-in does (docs/FRONTEND_SERVICES.md section 4.9).
// The person signs in with their e-mail address. Cognito's tokens say nothing of what the person
// may do, so with them the service asks the API's GET /me before anybody is signed in: the answer
// gives the address and the role of the session (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2).

export type LoginConfig = CognitoConfig & ApiConfig;

export class LoginService {
  // Pure reactive stream: outcomes only, replayed to late subscribers. The buffer of one cannot
  // be emptied, so reset() overwrites it: `undefined` takes the place of the last outcome and
  // is never passed on.
  private readonly resultSubject = new ReplaySubject<LoginResult | undefined>(1);
  readonly loginResult$: Observable<LoginResult> = this.resultSubject.pipe(
    filter((result): result is LoginResult => result !== undefined),
  );

  // State machine: idle → pending → success | failure | new_password_required → pending → …;
  // new_password_required → answering → success | failure | new_password_required (refused).
  private readonly stateSubject = new BehaviorSubject<LoginState>({ status: 'idle' });
  readonly loginState$: Observable<LoginState> = this.stateSubject.asObservable();

  // The attempt in flight, so that a new attempt can cancel it.
  private pending?: Subscription;

  // The open challenge NEW_PASSWORD_REQUIRED: the address typed and Cognito's session for it. The
  // session is a secret for its 3 minutes, so it stays here, like a password in an argument: never
  // in a state, a result or a log. The service keeps no clock: Cognito says when it is over.
  private challenge?: { username: string; session: string };

  constructor(
    private readonly config: LoginConfig,
    private readonly store: SessionStore,
  ) {}

  // `email` is what the person typed as their e-mail address: it goes to Cognito as the shared
  // rule reads it, without the spaces around it and in lower case, and a text that is no address
  // is not sent: it fails as a wrong address or password does. The password lives only in this
  // argument and in the request body: never stored, never logged.
  login(email: string, password: string): void {
    this.pending?.unsubscribe(); // aborts the previous fetch; its answer is discarded
    this.challenge = undefined; // a new sign-in forgets an open challenge
    const address = EmailAddress.safeParse(email);
    const username = address.success ? address.data : email;
    this.stateSubject.next({ status: 'pending', username });

    const attempt: Observable<LoginResult> = address.success
      ? initiateAuth(this.config, 'USER_PASSWORD_AUTH', { USERNAME: username, PASSWORD: password }).pipe(
          switchMap(({ status, text }) => this.signedIn(username, toSignInOutcome(status, text))),
          catchError((err: unknown) => of(failure('network', describe(err)))),
        )
      : of(failure('invalid_credentials', 'This is not an e-mail address'));
    this.pending = attempt
      .pipe(tap((result) => this.stateSubject.next(result)))
      // Forward `next` only, never `subscribe(this.resultSubject)`: the HTTP observable completes
      // after one value, and a completed (or errored) subject ignores every later `next`, so the
      // second login would reach no one (docs/FRONTEND_SERVICES.md section 3.2).
      .subscribe((result) => this.resultSubject.next(result));
  }

  // The new password for the open challenge, checked with the shared rule before it is sent: a
  // password the rule refuses is never sent, and the challenge stays open. Accepted, the person is
  // signed in exactly as by login(); a session Cognito no longer takes is the failure
  // `session_expired`, and the challenge is forgotten. Without an open challenge nothing happens.
  // The password lives only in this argument and in the request body.
  choosePassword(newPassword: string): void {
    const challenge = this.challenge;
    if (challenge === undefined) return;
    this.pending?.unsubscribe(); // aborts a previous answer; its outcome is discarded
    const { username } = challenge;
    this.stateSubject.next({ status: 'answering', username });

    const problems = passwordProblems(newPassword);
    const answer: Observable<LoginResult> =
      problems.length > 0
        ? of(stillRequired(username, { reason: 'new_password_refused', problems }))
        : respondToNewPassword(this.config, username, newPassword, challenge.session).pipe(
            switchMap(({ status, text }) => this.answered(username, toChallengeOutcome(status, text))),
            catchError((err: unknown) => of(stillRequired(username, { reason: 'network', message: describe(err) }))),
          );
    this.pending = answer.pipe(tap((result) => this.stateSubject.next(result))).subscribe((result) => this.resultSubject.next(result));
  }

  // Back to the first state, as when the service was created: no attempt in flight, no open
  // challenge, `idle`, and no outcome to replay. "Cancel" on the screen that asks for a new
  // password calls it too: nothing is changed at Cognito, and the temporary password still signs
  // in the next time. The service lives as long as the page and its last outcome names a
  // person, so a sign-out calls this (docs/FRONTEND_SERVICES.md section 4.4 and section 8,
  // decision 53). The store is not touched.
  reset(): void {
    this.pending?.unsubscribe(); // an attempt in flight is aborted and never reports
    this.pending = undefined;
    this.challenge = undefined;
    this.resultSubject.next(undefined);
    this.stateSubject.next({ status: 'idle' });
  }

  // The sign-in's answer: the challenge of a temporary password is kept, with its session, and
  // only the address typed goes on; anything else is settled as usual.
  private signedIn(username: string, outcome: SignInOutcome): Observable<LoginResult> {
    if (outcome.status !== 'new_password_required') return this.settle(outcome);
    this.challenge = { username, session: outcome.session };
    return of({ status: 'new_password_required', username });
  }

  // The answer to the challenge: tokens settle as a sign-in's and close the challenge; a session
  // Cognito no longer takes closes it too; any other refusal leaves it open.
  private answered(username: string, outcome: ChallengeOutcome): Observable<LoginResult> {
    if (outcome.status === 'refused') return of(stillRequired(username, { reason: outcome.reason, message: outcome.message }));
    this.challenge = undefined;
    if (outcome.status === 'expired') return of(failure('session_expired', outcome.message));
    return this.settle(outcome);
  }

  // With Cognito's tokens, asks GET /me who the person is, then settles on its answer.
  private settle(outcome: AuthOutcome): Observable<LoginResult> {
    if (outcome.status === 'success') {
      const { tokens } = outcome;
      return apiRequest(this.config, tokens.accessToken, { method: 'GET', path: '/me', codes: ME_CODES }).pipe(map((answer) => this.entered(tokens, answer)));
    }
    // For a login, Cognito's "not authorized" is a wrong address or password.
    if (outcome.reason === 'not_authorized') return of(failure('invalid_credentials', outcome.message));
    return of(failure(outcome.reason, outcome.message)); // every other reason is also a LoginFailureReason
  }

  // The answer of GET /me to the tokens of a sign-in. A person with a role is signed in: the
  // session is written to the store first (docs/FRONTEND_SERVICES.md section 9.4), then the outcome
  // is returned for the streams, without any token (docs/FRONTEND_SERVICES.md section 2, rule 9).
  // A person who is no super-user and in no calendar has nothing to see: `no_role`. An API that
  // cannot be reached or fails is `network` or `server`; any other answer is `unexpected`. Nobody
  // is signed in then, and the tokens are dropped.
  private entered(tokens: Tokens, answer: ApiOk | ApiFailure<(typeof ME_CODES)[number]>): LoginResult {
    if (answer.status === 'failure') {
      if (answer.reason === 'network') return failure('network', answer.message);
      return failure(answer.reason === 'server' || answer.reason === 'internal_error' ? 'server' : 'unexpected', answer.message);
    }
    const person = toPerson(answer);
    if (person === null) return failure('unexpected', `API answered ${answer.httpStatus} with an unexpected body`);
    const role = roleOf(person);
    if (role === null) return failure('no_role', 'This account is in no calendar: it has nothing to show');
    this.store.set({ ...tokens, email: person.email, role });
    return { status: 'success', email: person.email, role, expiresAt: tokens.expiresAt };
  }
}

function stillRequired(username: string, refusal: NewPasswordRefusal): LoginResult {
  return { status: 'new_password_required', username, refusal };
}

function failure(reason: LoginFailureReason, message: string): LoginResult {
  return { status: 'failure', reason, message };
}
