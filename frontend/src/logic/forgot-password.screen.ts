import { BehaviorSubject, type Observable, Subscription } from 'rxjs';
import type { ForgotPasswordService } from '../services/forgot-password.service';
import type { ConfirmPasswordState, RequestCodeState } from '../services/forgot-password.types';
import type { PageTexts } from '../texts/texts';
import { emptyNewHints, newHintStands, newPasswordHints, problemTexts, type NewPasswordFields, type NewPasswordHints } from './password.model';
import { failureText } from './texts';

// The forgotten password of the sign-in screen (docs/FRONTEND_ARCHITECTURE.md section 5.1), shown
// in place of the login in two steps: the address, to which Cognito e-mails a code when it has an
// account; then the code and the new password twice, with the hints of "Choose your password".
// After the new password is set the screen closes and says so, and the login asks the person to
// sign in. Shaped like a service: one public stream, `void` methods, nothing started by the
// constructor.
//
// Nothing here says whether an address has an account: once a code was asked for, the second
// step and its sentence are the same for every address. And nothing typed is kept here: each
// method receives the fields as the forms hold them and passes them straight on
// (docs/FRONTEND_SERVICES.md section 2, rule 6).

// The second step's fields as its form holds them, and the address of the first step's form.
export type CodeFields = NewPasswordFields & { code: string };
export type SaveFields = CodeFields & { email: string };

// What the view shows.
// - `step`: `closed` while the sign-in form is on show, `address` for the first step, `code` for
//   the second.
// - `sent` is the sentence above the code, the same for every address.
// - `codeHint` and `hints` stand under the second step's three fields; `failure` under the form
//   of the step on show, until the next attempt.
// - `blocked` disables the step's button: a request is on its way, or in the second step a hint
//   stands.
// - `changed` is true once the new password is set, until the screen is opened again: the login
//   then says so.
// - `emptied` is another object each time the view must empty every field: when the screen
//   opens and when it closes (docs/FRONTEND_ARCHITECTURE.md section 3, rule 9).
export type ForgotPasswordState = {
  step: 'closed' | 'address' | 'code';
  sent: string | null;
  codeHint: string | null;
  hints: NewPasswordHints;
  pending: boolean;
  blocked: boolean;
  failure: string | null;
  changed: boolean;
  emptied: object;
};

// What the screen uses of the ForgotPasswordService: the states of its two requests, the two
// requests, and reset() at each opening and closing.
export type ForgotPasswordCalls = Pick<ForgotPasswordService, 'requestCodeState$' | 'confirmPasswordState$' | 'requestCode' | 'confirmPassword' | 'reset'>;

function nothing(texts: PageTexts): ForgotPasswordState {
  return { step: 'closed', sent: null, codeHint: null, hints: emptyNewHints(texts.password), pending: false, blocked: false, failure: null, changed: false, emptied: {} };
}

export class ForgotPasswordScreen {
  private started = false;
  private readonly state: BehaviorSubject<ForgotPasswordState>;
  readonly forgot$: Observable<ForgotPasswordState>;

  // `textsOf` gives the page texts of the language in use. The screen lives as long as the page,
  // and the language may be chosen on the sign-in screen before it opens; it is never chosen
  // while the screen is on show, so every sentence of one opening is in one language.
  constructor(
    private readonly service: ForgotPasswordCalls,
    private readonly textsOf: () => PageTexts,
  ) {
    this.state = new BehaviorSubject(nothing(textsOf()));
    this.forgot$ = this.state.asObservable();
  }

  // The page texts of the language in use at this moment.
  private get texts(): PageTexts {
    return this.textsOf();
  }

  // Called once the view has subscribed (docs/FRONTEND_ARCHITECTURE.md section 5, rule 5): from
  // then on the screen follows the service's two states, until the subscription returned ends,
  // which forgets everything, a request on its way included.
  start(): Subscription {
    this.service.reset();
    const subscription = new Subscription();
    subscription.add(this.service.requestCodeState$.subscribe((state) => this.requested(state)));
    subscription.add(this.service.confirmPasswordState$.subscribe((state) => this.confirmed(state)));
    subscription.add(() => {
      this.started = false;
      this.service.reset();
      this.state.next(nothing(this.texts));
    });
    this.started = true;
    return subscription;
  }

  // "Forgot your password?": the first step, with empty fields.
  open(): void {
    if (!this.started) return;
    this.service.reset();
    this.state.next({ ...nothing(this.texts), step: 'address' });
  }

  // "Back to sign in": closed, nothing changed at Cognito; a code already sent stays good.
  close(): void {
    if (!this.started) return;
    this.service.reset();
    this.state.next(nothing(this.texts));
  }

  // "Send the code": Cognito is asked, unless a request is on its way.
  send(email: string): void {
    const { step, pending } = this.state.getValue();
    if (!this.started || step !== 'address' || pending) return;
    this.patch({ failure: null });
    this.service.requestCode(email);
  }

  // "Send another code": back to the first step, where the view kept the address.
  another(): void {
    if (!this.started || this.state.getValue().step !== 'code') return;
    this.service.reset();
    this.patch({ step: 'address', sent: null, pending: false, failure: null });
  }

  // At every change of a field of the second step: the hints of what the three hold.
  typed(fields: CodeFields): void {
    if (this.started && this.state.getValue().step === 'code') this.patch(this.hintsOf(fields));
  }

  // "Save": the code and the new password are sent only when no hint stands and none is on its way.
  save(fields: SaveFields): void {
    if (!this.started || this.state.getValue().step !== 'code') return;
    this.patch(this.hintsOf(fields));
    const { blocked } = this.state.getValue();
    if (blocked) return;
    this.patch({ failure: null });
    this.service.confirmPassword(fields.email, fields.code, fields.next);
  }

  private hintsOf({ code, next, again }: CodeFields): Pick<ForgotPasswordState, 'codeHint' | 'hints'> {
    return { codeHint: code.trim() === '' ? this.texts.forgot.codeEmpty : null, hints: newPasswordHints(this.texts.password, { next, again }) };
  }

  // The request of a code: asked, the second step opens with the one sentence, whatever the
  // address; a failure is said under the first step's form.
  private requested(state: RequestCodeState): void {
    if (this.state.getValue().step !== 'address') return;
    if (state.status === 'pending') return this.patch({ pending: true });
    if (state.status === 'failure') return this.patch({ pending: false, failure: failureText(this.texts.failures, state.reason) });
    if (state.status === 'success') this.patch({ step: 'code', pending: false, sent: this.texts.forgot.sent, ...this.hintsOf({ code: '', next: '', again: '' }) });
  }

  // The new password: set, the screen closes and says so; the shared rule's refusal shows as the
  // new field's hints, any other refusal under the second step's form.
  private confirmed(state: ConfirmPasswordState): void {
    if (this.state.getValue().step !== 'code') return;
    if (state.status === 'pending') return this.patch({ pending: true });
    if (state.status === 'success') {
      this.service.reset();
      return this.state.next({ ...nothing(this.texts), changed: true });
    }
    if (state.status !== 'failure') return;
    if (state.reason === 'new_password_refused') this.patch({ pending: false, hints: { ...this.state.getValue().hints, next: problemTexts(this.texts.password, state.problems) } });
    else this.patch({ pending: false, failure: failureText(this.texts.failures, state.reason) });
  }

  private patch(change: Partial<ForgotPasswordState>): void {
    const next = { ...this.state.getValue(), ...change };
    const hinted = next.step === 'code' && (next.codeHint !== null || newHintStands(next.hints));
    this.state.next({ ...next, blocked: next.pending || hinted });
  }
}
