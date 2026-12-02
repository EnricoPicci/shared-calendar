import { readLanguage } from '@shared-calendar/shared';
import { combineLatest, of, type Observable, type Subscription } from 'rxjs';
import type { ForgotPasswordScreen, ForgotPasswordState } from '../logic/forgot-password.screen';
import type { PageLanguage } from '../logic/language';
import { failureText } from '../logic/texts';
import type { LoginService } from '../services/login.service';
import type { PageTexts } from '../texts/texts';
import { fillLanguages } from './page-texts';
import { revealPasswords } from './reveal.parts';

// What the login view uses of the LoginService: one method and one stream.
export type LoginDeps = Pick<LoginService, 'login' | 'loginState$'>;

// What the login view uses of the page's language: the language in use, and the person's choice.
export type LoginLanguage = Pick<PageLanguage, 'state$' | 'choose'>;

// What the login view uses of the forgotten password: whether it stands in place of the sign-in
// form and whether it has just set a new password, and its opening.
export type LoginForgot = { forgot$: Observable<Pick<ForgotPasswordState, 'step' | 'changed'>>; open: ForgotPasswordScreen['open'] };

// Without the forgotten password, as a test of the login alone mounts it: never open, and its
// button does nothing.
const NO_FORGOT: LoginForgot = { forgot$: of({ step: 'closed', changed: false }), open: () => undefined };

// The login view (docs/FRONTEND_ARCHITECTURE.md section 4): wires the element #login of
// index.html. The password is read from the form at submit and goes straight into the call's
// argument (docs/FRONTEND_SERVICES.md section 2, rule 6). `notice` is what the shell has the login
// say when it is shown, in the words of the language in use: "Password changed" after a change of
// password and nothing otherwise (docs/FRONTEND_ARCHITECTURE.md section 6); it stays until the
// next "Sign in". The choice of language, each language under its own name, changes the page's
// language: the shell fills the page's fixed texts again, and this view words its notice and its
// failure line again, keeping what was typed (docs/MULTILANGUAGE_PLAN.md finding F4). It is not
// offered while "Choose your password" or the forgotten password stands in place of the form.
// "Forgot your password?" opens the forgotten password, when `forgot` is given; once that has set
// a new password, the notice says so and asks to sign in, until the next "Sign in".
export function mountLogin(
  root: HTMLElement,
  login: LoginDeps,
  language: LoginLanguage,
  notice: (texts: PageTexts) => string = () => '',
  forgot: LoginForgot = NO_FORGOT,
): Subscription {
  // 1. Find the elements, once.
  const form = root.querySelector<HTMLFormElement>('form.sign-in')!;
  const button = form.querySelector<HTMLButtonElement>('button.primary')!;
  const error = form.querySelector('.error')!;
  const email = form.querySelector<HTMLInputElement>('[name="email"]')!;
  const password = form.querySelector<HTMLInputElement>('[name="password"]')!;
  const forgotten = form.querySelector<HTMLButtonElement>('button.forgot')!;
  const said = root.querySelector('.notice')!;
  const choice = root.querySelector<HTMLElement>('label.language')!;
  const languages = choice.querySelector('select')!;
  // What the notice says, and whether it is still said: until the next "Sign in".
  let saying = notice;
  let noticed = true;
  // The password's button that shows it; the password is hidden again when the form is sent, when
  // another screen stands in place of the form, and when the view ends.
  const reveal = revealPasswords(form);
  forgotten.onclick = () => forgot.open();
  fillLanguages(languages);
  languages.onchange = () => {
    const chosen = readLanguage(languages.value);
    if (chosen !== null) language.choose(chosen);
  };

  // 2. The user's action becomes a call. Without preventDefault the browser would send the form
  // itself and load the page again.
  form.onsubmit = (event) => {
    event.preventDefault();
    reveal.hide();
    noticed = false;
    said.textContent = '';
    const data = new FormData(form);
    login.login(String(data.get('email')), String(data.get('password')));
  };

  // 3. The stream's notifications fill the elements. A failure is shown in plain words, by its
  // reason: the service's own message is written for a developer. While a new password is asked
  // for, "Choose your password" stands in place of the form (docs/FRONTEND_ARCHITECTURE.md section
  // 4): the temporary password is wiped from its field, and the e-mail address stays for the way back,
  // where the keyboard is put on the password. The forgotten password stands in place of the form
  // in the same way: whatever password was typed is wiped, and on the way back the keyboard is
  // put on the e-mail address.
  let choosing = false;
  let recovering = false;
  let changed = false;
  const subscription = combineLatest([login.loginState$, language.state$, forgot.forgot$]).subscribe(([state, { language: code, texts }, recovery]) => {
    languages.value = code;
    // A new password just set through the forgotten password: said from then on.
    if (recovery.changed && !changed) {
      saying = (words) => words.forgot.changed;
      noticed = true;
    }
    changed = recovery.changed;
    said.textContent = noticed ? saying(texts) : '';
    const asking = state.status === 'new_password_required' || state.status === 'answering';
    const away = recovery.step !== 'closed';
    if ((asking && !choosing) || (away && !recovering)) {
      password.value = '';
      reveal.hide();
    }
    const back = !asking && choosing;
    const returned = !away && recovering;
    choosing = asking;
    recovering = away;
    form.hidden = asking || away;
    choice.hidden = asking || away;
    // The form is shown first: a browser gives no keyboard to a field of a hidden form.
    if (back) password.focus();
    if (returned) email.focus();
    button.disabled = state.status === 'pending';
    error.textContent = state.status === 'failure' ? failureText(texts.failures, state.reason) : '';
  });

  // 4. Leaving the view: the element stays in the page, only hidden, so what was typed and the
  // last failure are wiped (docs/FRONTEND_ARCHITECTURE.md section 3, rule 9).
  subscription.add(() => {
    form.reset();
    reveal.end();
    form.hidden = false;
    choice.hidden = false;
    languages.onchange = null;
    forgotten.onclick = null;
    languages.replaceChildren();
    error.textContent = '';
    said.textContent = '';
  });
  return subscription;
}
