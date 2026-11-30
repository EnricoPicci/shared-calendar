import { BehaviorSubject } from 'rxjs';
import { ForgotPasswordScreen, type ForgotPasswordCalls, type ForgotPasswordState } from '../../../src/logic/forgot-password.screen';
import type { ConfirmPasswordState, RequestCodeState } from '../../../src/services/forgot-password.types';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { EMPTY_NEW_HINTS, PASSWORD_PROBLEM_TEXT, PASSWORD_TEXTS } from './password.words';
import { useFarBrowserZone } from './zone';

// The forgotten password of the sign-in screen, with a fake ForgotPasswordService: two state
// streams that give their present value, as the real ones do, and spies; its reset() puts both
// back to idle, as the real one does. No network, no DOM. The address, the code and the password
// are made-up texts, and no state the screen emits may hold one.

const ADDRESS = 'carla@example.com';
const CODE = '483920';
const NEXT = 'Next-Password-2?';
const RIGHT = { code: CODE, next: NEXT, again: NEXT };
const TEXTS = PAGE_TEXTS_EN;

function screenOf() {
  const requestCodeState$ = new BehaviorSubject<RequestCodeState>({ status: 'idle' });
  const confirmPasswordState$ = new BehaviorSubject<ConfirmPasswordState>({ status: 'idle' });
  const requestCode = vi.fn<ForgotPasswordCalls['requestCode']>();
  const confirmPassword = vi.fn<ForgotPasswordCalls['confirmPassword']>();
  const reset = vi.fn<ForgotPasswordCalls['reset']>(() => {
    requestCodeState$.next({ status: 'idle' });
    confirmPasswordState$.next({ status: 'idle' });
  });
  const screen = new ForgotPasswordScreen({ requestCodeState$, confirmPasswordState$, requestCode, confirmPassword, reset }, () => TEXTS);
  const states: ForgotPasswordState[] = [];
  screen.forgot$.subscribe((s) => states.push(s)); // the view subscribes first
  return { screen, requestCodeState$, confirmPasswordState$, requestCode, confirmPassword, reset, states, last: () => states.at(-1)! };
}

// A screen started, opened, and with a code asked for: at the second step.
function atCode() {
  const made = screenOf();
  made.screen.start();
  made.screen.open();
  made.screen.send(ADDRESS);
  made.requestCodeState$.next({ status: 'pending' });
  made.requestCodeState$.next({ status: 'success' });
  return made;
}

describe('ForgotPasswordScreen', () => {
  useFarBrowserZone();

  it('before start(): the service is not listened to, and no method does anything', () => {
    const { screen, requestCodeState$, requestCode, confirmPassword, reset, states } = screenOf();
    expect(requestCodeState$.observed).toBe(false);
    screen.open();
    screen.send(ADDRESS);
    screen.typed(RIGHT);
    screen.save({ ...RIGHT, email: ADDRESS });
    screen.another();
    screen.close();
    expect([requestCode, confirmPassword, reset].map((spy) => spy.mock.calls.length)).toEqual([0, 0, 0]);
    expect(states).toEqual([expect.objectContaining({ step: 'closed', sent: null, failure: null, changed: false, blocked: false })]);
  });

  it('start() puts the service back to its first state; closed, nothing is sent, typed or saved', () => {
    const { screen, requestCode, confirmPassword, reset, states } = screenOf();
    screen.start();
    expect(reset).toHaveBeenCalledTimes(1);
    screen.send(ADDRESS);
    screen.typed(RIGHT);
    screen.save({ ...RIGHT, email: ADDRESS });
    screen.another();
    expect(requestCode).not.toHaveBeenCalled();
    expect(confirmPassword).not.toHaveBeenCalled();
    expect(states).toHaveLength(1);
  });

  it('"Forgot your password?": the first step, the fields emptied, the service reset', () => {
    const { screen, reset, last } = screenOf();
    screen.start();
    const before = last().emptied;
    screen.open();
    expect(last()).toMatchObject({ step: 'address', sent: null, pending: false, blocked: false, failure: null, changed: false });
    expect(last().emptied).not.toBe(before);
    expect(reset).toHaveBeenCalledTimes(2);
  });

  it('"Send the code": the address goes to the service once; while it is on its way the button is disabled and a second press does nothing', () => {
    const { screen, requestCodeState$, requestCode, last } = screenOf();
    screen.start();
    screen.open();
    screen.send(ADDRESS);
    expect(requestCode).toHaveBeenCalledExactlyOnceWith(ADDRESS);
    requestCodeState$.next({ status: 'pending' });
    expect(last()).toMatchObject({ step: 'address', pending: true, blocked: true });
    screen.send(ADDRESS);
    expect(requestCode).toHaveBeenCalledTimes(1);
  });

  it('the code asked for: the second step with the one sentence, the hints of three empty fields, the button disabled, and no state holds the address', () => {
    const { states, last } = atCode();
    expect(last()).toMatchObject({ step: 'code', sent: TEXTS.forgot.sent, codeHint: TEXTS.forgot.codeEmpty, hints: EMPTY_NEW_HINTS, pending: false, blocked: true, failure: null });
    expect(TEXTS.forgot.sent).toContain('If this address has an account');
    expect(JSON.stringify(states)).not.toContain('carla');
  });

  it.each([
    ['too_many_attempts', TEXTS.failures.reasons.too_many_attempts],
    ['network', TEXTS.failures.reasons.network],
    ['server', TEXTS.failures.reasons.server],
    ['unexpected', TEXTS.failures.reasons.unexpected],
  ] as const)('a code that could not be asked for (%s): its sentence under the first step, which stays; the next attempt wipes it', (reason, sentence) => {
    const { screen, requestCodeState$, last } = screenOf();
    screen.start();
    screen.open();
    screen.send(ADDRESS);
    requestCodeState$.next({ status: 'pending' });
    requestCodeState$.next({ status: 'failure', reason, message: 'for a developer' });
    expect(last()).toMatchObject({ step: 'address', pending: false, blocked: false, failure: sentence });
    screen.send(ADDRESS);
    expect(last().failure).toBeNull();
  });

  it('the hints follow the three fields; the button is enabled only when none stands', () => {
    const { screen, last } = atCode();
    screen.typed({ code: ' ', next: 'Next', again: '' });
    expect(last().codeHint).toBe(TEXTS.forgot.codeEmpty);
    expect(last().hints.next).toContain(PASSWORD_PROBLEM_TEXT.too_short);
    expect(last().hints.again).toBe(PASSWORD_TEXTS.againEmpty);
    expect(last().blocked).toBe(true);
    screen.typed({ code: CODE, next: NEXT, again: 'Next' });
    expect(last()).toMatchObject({ codeHint: null, blocked: true });
    expect(last().hints.again).toBe(PASSWORD_TEXTS.differ);
    screen.typed(RIGHT);
    expect(last()).toMatchObject({ codeHint: null, hints: { next: [], again: null }, blocked: false });
  });

  it('"Save" with a hint standing sends nothing and shows the hints; without one, the address, the code and the new password go to the service once', () => {
    const { screen, confirmPasswordState$, confirmPassword, states, last } = atCode();
    screen.save({ code: '', next: NEXT, again: NEXT, email: ADDRESS });
    expect(confirmPassword).not.toHaveBeenCalled();
    expect(last().codeHint).toBe(TEXTS.forgot.codeEmpty);
    screen.save({ ...RIGHT, email: ADDRESS });
    expect(confirmPassword).toHaveBeenCalledExactlyOnceWith(ADDRESS, CODE, NEXT);
    confirmPasswordState$.next({ status: 'pending' });
    expect(last()).toMatchObject({ pending: true, blocked: true });
    screen.save({ ...RIGHT, email: ADDRESS });
    expect(confirmPassword).toHaveBeenCalledTimes(1);
    for (const secret of ['carla', CODE, NEXT]) expect(JSON.stringify(states)).not.toContain(secret);
  });

  it('the new password set: closed, the fields emptied, the service reset, and `changed` until the screen is opened again', () => {
    const { screen, confirmPasswordState$, reset, last } = atCode();
    screen.save({ ...RIGHT, email: ADDRESS });
    const before = last().emptied;
    const resets = reset.mock.calls.length;
    confirmPasswordState$.next({ status: 'pending' });
    confirmPasswordState$.next({ status: 'success' });
    expect(last()).toMatchObject({ step: 'closed', changed: true, sent: null, failure: null, pending: false });
    expect(last().emptied).not.toBe(before);
    expect(reset).toHaveBeenCalledTimes(resets + 1);
    screen.open();
    expect(last()).toMatchObject({ step: 'address', changed: false });
  });

  it("the shared rule's refusal shows as the new field's hints; any other refusal under the form, wiped by the next attempt", () => {
    const { screen, confirmPasswordState$, last } = atCode();
    screen.save({ ...RIGHT, email: ADDRESS });
    confirmPasswordState$.next({ status: 'failure', reason: 'new_password_refused', message: 'm', problems: ['no_digit'] });
    expect(last()).toMatchObject({ step: 'code', pending: false, failure: null, blocked: true });
    expect(last().hints.next).toEqual([PASSWORD_PROBLEM_TEXT.no_digit]);
    screen.typed(RIGHT);
    screen.save({ ...RIGHT, email: ADDRESS });
    confirmPasswordState$.next({ status: 'failure', reason: 'code_refused', message: 'm' });
    expect(last()).toMatchObject({ step: 'code', pending: false, blocked: false, failure: TEXTS.failures.reasons.code_refused });
    screen.save({ ...RIGHT, email: ADDRESS });
    expect(last().failure).toBeNull();
    confirmPasswordState$.next({ status: 'failure', reason: 'password_refused', message: 'm' });
    expect(last().failure).toBe(TEXTS.failures.reasons.password_refused);
  });

  it('"Send another code": back to the first step, without its sentence and without emptying the address; the service reset', () => {
    const { screen, confirmPasswordState$, reset, last } = atCode();
    screen.save({ ...RIGHT, email: ADDRESS });
    confirmPasswordState$.next({ status: 'failure', reason: 'code_refused', message: 'm' });
    const { emptied } = last();
    const resets = reset.mock.calls.length;
    screen.another();
    expect(last()).toMatchObject({ step: 'address', sent: null, pending: false, blocked: false, failure: null });
    expect(last().emptied).toBe(emptied);
    expect(reset).toHaveBeenCalledTimes(resets + 1);
  });

  it('"Back to sign in": closed, the fields emptied, the service reset', () => {
    const { screen, reset, last } = atCode();
    const { emptied } = last();
    const resets = reset.mock.calls.length;
    screen.close();
    expect(last()).toMatchObject({ step: 'closed', changed: false, sent: null });
    expect(last().emptied).not.toBe(emptied);
    expect(reset).toHaveBeenCalledTimes(resets + 1);
  });

  it('the end of the subscription: closed, the service reset and no longer listened to, and no method does anything', () => {
    const { screen, requestCodeState$, confirmPasswordState$, reset, last } = screenOf();
    const subscription = screen.start();
    screen.open();
    const resets = reset.mock.calls.length;
    subscription.unsubscribe();
    expect(last().step).toBe('closed');
    expect(reset).toHaveBeenCalledTimes(resets + 1);
    expect([requestCodeState$.observed, confirmPasswordState$.observed]).toEqual([false, false]);
    screen.open();
    expect(last().step).toBe('closed');
  });
});
