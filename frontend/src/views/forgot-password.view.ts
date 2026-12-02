import type { Subscription } from 'rxjs';
import type { CodeFields, ForgotPasswordScreen } from '../logic/forgot-password.screen';
import { revealPasswords } from './reveal.parts';

// What the view uses of the ForgotPasswordScreen: its stream and its calls, but the opening,
// which is the login view's button.
export type ForgotPasswordDeps = Pick<ForgotPasswordScreen, 'forgot$' | 'send' | 'typed' | 'save' | 'another' | 'close'>;

// The view of the forgotten password (docs/FRONTEND_ARCHITECTURE.md sections 3 and 4): wires the
// element .forgot-password inside #login of index.html, shown in place of the sign-in form in two
// steps, one form each: the address, then the code and the new password twice. The address, the
// code and the two passwords stay in their fields: they are read at each keystroke and at each
// button and go straight into the call's argument, never into an attribute, a text of the page,
// a log, the browser's storage or the address (docs/FRONTEND_SERVICES.md section 2, rule 6).
export function mountForgotPassword(root: HTMLElement, screen: ForgotPasswordDeps): Subscription {
  // 1. Find the elements, once.
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const section = find('.forgot-password');
  const ask = find<HTMLFormElement>('form.ask-code');
  const email = find<HTMLInputElement>('form.ask-code [name="email"]');
  const askFailure = find('form.ask-code .failure');
  const askSubmit = find<HTMLButtonElement>('form.ask-code .submit');
  const set = find<HTMLFormElement>('form.set-password');
  const sent = find('form.set-password .sent');
  const code = find<HTMLInputElement>('form.set-password [name="code"]');
  const next = find<HTMLInputElement>('form.set-password [name="next"]');
  const again = find<HTMLInputElement>('form.set-password [name="again"]');
  const codeHint = find('form.set-password .code-field .hint');
  const needs = find('form.set-password .needs');
  const againHint = find('form.set-password .again-field .hint');
  const setFailure = find('form.set-password .failure');
  const setSubmit = find<HTMLButtonElement>('form.set-password .submit');
  const needTemplate = find<HTMLTemplateElement>('#tpl-forgot-password-need');
  const backs = [find<HTMLButtonElement>('form.ask-code .back'), find<HTMLButtonElement>('form.set-password .back')];

  // The two new passwords' buttons that show them; hidden again whenever the second step is sent
  // or left, and when the view ends.
  const reveal = revealPasswords(set);

  const fields = (): CodeFields => ({ code: code.value, next: next.value, again: again.value });

  // 2. The user's actions become calls: what follows on screen comes from the stream. Without
  // preventDefault the browser would send the form itself and load the page again.
  ask.onsubmit = (event) => {
    event.preventDefault();
    screen.send(email.value);
  };
  set.oninput = () => screen.typed(fields());
  set.onsubmit = (event) => {
    event.preventDefault();
    reveal.hide();
    screen.save({ ...fields(), email: email.value });
  };
  find<HTMLButtonElement>('form.set-password .another').onclick = () => screen.another();
  for (const back of backs) back.onclick = () => screen.close();

  // 3. The stream's notifications fill the elements. Every field is emptied when the stream
  // brings another object for it, when the screen opens and when it closes; the code and the two
  // passwords also whenever the second step is left, so that "Send another code" keeps only the
  // address. The keyboard goes to the first field of a step when the step comes on show. The list
  // of what the new password misses is redrawn only when it changes.
  let drawn: readonly string[] | null = null;
  let emptied: object | null = null;
  let step = 'closed';
  const subscription = screen.forgot$.subscribe((state) => {
    if (emptied !== null && state.emptied !== emptied) ask.reset();
    emptied = state.emptied;
    if (state.step !== 'code') {
      set.reset();
      reveal.hide();
    }
    section.hidden = state.step === 'closed';
    ask.hidden = state.step !== 'address';
    set.hidden = state.step !== 'code';
    sent.textContent = state.sent ?? '';
    codeHint.textContent = state.codeHint ?? '';
    if (state.hints.next !== drawn) {
      drawn = state.hints.next;
      needs.replaceChildren(
        ...drawn.map((text) => {
          const item = needTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
          item.textContent = text;
          return item;
        }),
      );
    }
    againHint.textContent = state.hints.again ?? '';
    const failure = state.failure ?? '';
    askFailure.textContent = state.step === 'address' ? failure : '';
    setFailure.textContent = state.step === 'code' ? failure : '';
    askSubmit.disabled = state.step === 'address' && state.blocked;
    setSubmit.disabled = state.step === 'code' && state.blocked;
    // The form is shown first: a browser gives no keyboard to a field of a hidden form.
    if (state.step !== step) {
      if (state.step === 'address') email.focus();
      if (state.step === 'code') code.focus();
    }
    step = state.step;
  });

  // 4. Leaving the view: the element stays in the page, only hidden, so the address, the code,
  // the two passwords and every sentence are removed (docs/FRONTEND_ARCHITECTURE.md section 3,
  // rule 9).
  subscription.add(() => {
    ask.reset();
    set.reset();
    reveal.end();
    section.hidden = true;
    ask.hidden = false;
    set.hidden = true;
    needs.replaceChildren();
    askSubmit.disabled = false;
    setSubmit.disabled = false;
    for (const element of [sent, codeHint, againHint, askFailure, setFailure]) element.textContent = '';
  });
  return subscription;
}
