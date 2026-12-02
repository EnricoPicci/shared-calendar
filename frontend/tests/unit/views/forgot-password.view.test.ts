import { BehaviorSubject } from 'rxjs';
import type { ForgotPasswordState } from '../../../src/logic/forgot-password.screen';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { mountForgotPassword, type ForgotPasswordDeps } from '../../../src/views/forgot-password.view';
import { EMPTY_NEW_HINTS, PASSWORD_PROBLEM_TEXT, PASSWORD_TEXTS } from '../logic/password.words';
import { find, submit, useRealPage } from './page';

// The DOM test of the view of the forgotten password (docs/FRONTEND_ARCHITECTURE.md section 8):
// the real index.html, and a fake ForgotPasswordScreen whose stream the test controls and whose
// methods are spies. The address, the code and the passwords are made-up texts.

const ADDRESS = 'carla@example.com';
const CODE = '483920';
const NEXT = 'Next-Password-2?';
const SENT = PAGE_TEXTS_EN.forgot.sent;
const CODE_EMPTY = PAGE_TEXTS_EN.forgot.codeEmpty;
const CLOSED: ForgotPasswordState = { step: 'closed', sent: null, codeHint: null, hints: EMPTY_NEW_HINTS, pending: false, blocked: false, failure: null, changed: false, emptied: {} };

function mounted() {
  const state$ = new BehaviorSubject<ForgotPasswordState>(CLOSED);
  const screen = {
    forgot$: state$.asObservable(),
    send: vi.fn<ForgotPasswordDeps['send']>(),
    typed: vi.fn<ForgotPasswordDeps['typed']>(),
    save: vi.fn<ForgotPasswordDeps['save']>(),
    another: vi.fn<ForgotPasswordDeps['another']>(),
    close: vi.fn<ForgotPasswordDeps['close']>(),
  };
  const subscription = mountForgotPassword(find('#login'), screen);
  const one = <T extends HTMLElement = HTMLElement>(selector: string) => find<T>(`#login .forgot-password ${selector}`);
  const field = (name: string) => one<HTMLInputElement>(`[name="${name}"]`);
  const next = (change: Partial<ForgotPasswordState>) => state$.next({ ...state$.getValue(), ...change });
  const open = () => next({ step: 'address', emptied: {} });
  // The second step, as the screen opens it once a code was asked for, the address typed before.
  const toCode = () => {
    open();
    field('email').value = ADDRESS;
    next({ step: 'code', sent: SENT, codeHint: CODE_EMPTY, blocked: true });
  };
  const fill = () => {
    field('code').value = CODE;
    field('next').value = NEXT;
    field('again').value = NEXT;
  };
  return {
    state$,
    screen,
    subscription,
    one,
    field,
    next,
    open,
    toCode,
    fill,
    values: () => ['email', 'code', 'next', 'again'].map((name) => field(name).value),
    section: find('#login .forgot-password'),
    ask: one<HTMLFormElement>('form.ask-code'),
    set: one<HTMLFormElement>('form.set-password'),
    needs: () => [...document.querySelectorAll('#login .set-password .needs li')].map((li) => li.textContent),
  };
}

describe('mountForgotPassword', () => {
  useRealPage();

  it('closed: the screen hidden', () => {
    expect(mounted().section.hidden).toBe(true);
  });

  it('opened: the first step alone, the keyboard on the address, its words in place', () => {
    const { open, section, ask, set, one, field } = mounted();
    open();
    expect([section.hidden, ask.hidden, set.hidden]).toEqual([false, false, true]);
    expect(document.activeElement).toBe(field('email'));
    expect(one('h2').textContent).toBe('Choose a new password');
    expect(one('.ask-code .submit').textContent).toBe('Send the code');
    expect(one<HTMLButtonElement>('.ask-code .submit').disabled).toBe(false);
  });

  it('"Send the code": the address to the screen, and the browser does not send the form; disabled while it is on its way', () => {
    const { open, next, ask, field, one, screen } = mounted();
    open();
    field('email').value = ADDRESS;
    expect(submit(ask).prevented).toBe(true);
    expect(screen.send).toHaveBeenCalledExactlyOnceWith(ADDRESS);
    next({ pending: true, blocked: true });
    expect(one<HTMLButtonElement>('.ask-code .submit').disabled).toBe(true);
  });

  it('a code that could not be asked for: its sentence under the first step, announced; the address kept', () => {
    const { open, next, one, field } = mounted();
    open();
    field('email').value = ADDRESS;
    next({ failure: 'Too many attempts. Please wait a few minutes and try again.' });
    const failure = one('.ask-code .failure');
    expect(failure.textContent).toBe('Too many attempts. Please wait a few minutes and try again.');
    expect(failure.getAttribute('role')).toBe('alert');
    expect(one('.set-password .failure').textContent).toBe('');
    expect(field('email').value).toBe(ADDRESS);
  });

  it('the second step: the one sentence as a status, the hints of three empty fields, the button disabled, the keyboard on the code, the address kept out of sight', () => {
    const { toCode, ask, set, one, field, needs } = mounted();
    toCode();
    expect([ask.hidden, set.hidden]).toEqual([true, false]);
    expect(one('.sent').textContent).toBe(SENT);
    expect(one('.sent').getAttribute('role')).toBe('status');
    expect(one('.code-field .hint').textContent).toBe(CODE_EMPTY);
    expect(needs()).toEqual(EMPTY_NEW_HINTS.next);
    expect(one('.again-field .hint').textContent).toBe(PASSWORD_TEXTS.againEmpty);
    expect(one<HTMLButtonElement>('.set-password .submit').disabled).toBe(true);
    expect(document.activeElement).toBe(field('code'));
    expect(field('email').value).toBe(ADDRESS);
  });

  it('every keystroke hands the three fields to the screen; the hints follow the stream, the list redrawn only when it changes', () => {
    const { toCode, fill, next, set, one, needs, screen } = mounted();
    toCode();
    fill();
    set.dispatchEvent(new Event('input', { bubbles: true }));
    expect(screen.typed).toHaveBeenCalledWith({ code: CODE, next: NEXT, again: NEXT });
    next({ hints: { next: [PASSWORD_PROBLEM_TEXT.no_digit], again: PASSWORD_TEXTS.differ } });
    const item = one('.needs li');
    next({ codeHint: null });
    expect(one('.needs li')).toBe(item);
    expect(one('.again-field .hint').textContent).toBe(PASSWORD_TEXTS.differ);
    next({ hints: { next: [], again: null }, blocked: false });
    expect(needs()).toEqual([]);
    expect(one<HTMLButtonElement>('.set-password .submit').disabled).toBe(false);
  });

  it('"Save": the address of the first step, the code and the two passwords to the screen, and the browser does not send the form', () => {
    const { toCode, fill, set, screen } = mounted();
    toCode();
    fill();
    expect(submit(set).prevented).toBe(true);
    expect(screen.save).toHaveBeenCalledExactlyOnceWith({ email: ADDRESS, code: CODE, next: NEXT, again: NEXT });
  });

  it('a refusal: its sentence under the second step, announced; the fields kept', () => {
    const { toCode, fill, next, values, one } = mounted();
    toCode();
    fill();
    next({ failure: PAGE_TEXTS_EN.failures.reasons.code_refused });
    expect(one('.set-password .failure').textContent).toBe('This code is not correct, or it has expired. Check it, or send another code.');
    expect(one('.set-password .failure').getAttribute('role')).toBe('alert');
    expect(one('.ask-code .failure').textContent).toBe('');
    expect(values()).toEqual([ADDRESS, CODE, NEXT, NEXT]);
  });

  it('"Send another code": the screen is told; back at the first step the address is kept, the code and the passwords are wiped', () => {
    const { toCode, fill, next, values, one, field, screen } = mounted();
    toCode();
    fill();
    one<HTMLButtonElement>('.set-password .another').click();
    expect(screen.another).toHaveBeenCalledOnce();
    next({ step: 'address', sent: null, blocked: false });
    expect(values()).toEqual([ADDRESS, '', '', '']);
    expect(one('.sent').textContent).toBe('');
    expect(document.activeElement).toBe(field('email'));
  });

  it('"Back to sign in", in either step: the screen is told; closed, hidden with every field emptied', () => {
    const { toCode, fill, next, values, one, section, screen } = mounted();
    toCode();
    fill();
    one<HTMLButtonElement>('.ask-code .back').click();
    one<HTMLButtonElement>('.set-password .back').click();
    expect(screen.close).toHaveBeenCalledTimes(2);
    next({ ...CLOSED, emptied: {} });
    expect(section.hidden).toBe(true);
    expect(values()).toEqual(['', '', '', '']);
  });

  it('a text with <script> is shown as text', () => {
    const { toCode, next, one } = mounted();
    toCode();
    next({ sent: '<script>x</script>', failure: '<b>no</b>', codeHint: '<s>c</s>', hints: { next: ['<i>a</i>'], again: '<u>b</u>' } });
    expect(one('.sent').textContent).toBe('<script>x</script>');
    for (const selector of ['.sent', '.set-password .failure', '.code-field .hint', '.needs li', '.again-field .hint']) expect(one(selector).children, selector).toHaveLength(0);
    next({ step: 'address', failure: '<b>no</b>' });
    expect(one('.ask-code .failure').children).toHaveLength(0);
  });

  it('left: the address, the code, the passwords and every sentence wiped, the screen hidden, nothing listened to', () => {
    const { toCode, fill, next, values, subscription, state$, section, ask, set, one, needs } = mounted();
    toCode();
    fill();
    next({ hints: { next: ['x'], again: 'y' }, failure: 'z', pending: true, blocked: true });
    subscription.unsubscribe();
    expect(state$.observed).toBe(false);
    expect([section.hidden, ask.hidden, set.hidden]).toEqual([true, false, true]);
    expect(values()).toEqual(['', '', '', '']);
    expect(needs()).toEqual([]);
    for (const selector of ['.sent', '.code-field .hint', '.again-field .hint', '.ask-code .failure', '.set-password .failure']) expect(one(selector).textContent, selector).toBe('');
    expect([one<HTMLButtonElement>('.ask-code .submit').disabled, one<HTMLButtonElement>('.set-password .submit').disabled]).toEqual([false, false]);
    for (const secret of [ADDRESS, CODE, NEXT]) expect(document.body.outerHTML).not.toContain(secret);
  });

  it('a new password shown is hidden again when the second step is sent, when it is left, and when the view ends', () => {
    const { toCode, fill, set, next, subscription, field } = mounted();
    toCode();
    const shown = () => ['next', 'again'].map((name) => field(name).type);
    const showAll = () => {
      for (const button of document.querySelectorAll<HTMLButtonElement>('#login .set-password button.reveal')) button.click();
    };
    showAll();
    expect(shown()).toEqual(['text', 'text']);
    fill();
    submit(set);
    expect(shown()).toEqual(['password', 'password']);
    showAll();
    next({ step: 'address' });
    expect(shown()).toEqual(['password', 'password']);
    toCode();
    showAll();
    subscription.unsubscribe();
    expect(shown()).toEqual(['password', 'password']);
  });
});
