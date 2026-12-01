import { ForgotPasswordService } from '../../src/services/forgot-password.service';
import type { ConfirmPasswordResult, RequestCodeResult } from '../../src/services/forgot-password.types';
import type { SessionStore } from '../../src/services/session.store';
import { confirmationCodeOf } from '../walk/support/stack';
import { addressOf, cognito, createPerson, outcome, removePerson, signIn } from './local';

// The forgotten password of docs/FRONTEND_SERVICES.md section 28: ForgotPasswordService against
// the back end's local stack, straight at the Cognito emulator, as the page does it
// (docs/ARCHITECTURE.md section 6.11). Runs only with RUN_INTEGRATION=1.
//
// It plays a throw-away person of its own, `fe-forgot`, an account in no calendar made straight
// in cognito-local and removed before and after, so that a run that failed half-way, leaving the
// account with another password, is repeated without a step by hand. No seeded account asks for
// a code or changes its password here.
//
// The emulator differs from Cognito in two ways that bear on this file (docs/ARCHITECTURE.md
// section 8): it sends no mail, so the code is read where it keeps it, in the pool's file under
// backend/.cognito/db; and it answers an address with no account with UserNotFoundException,
// which the service reads as a code sent.
//
// Secrets: the passwords and the code stay in variables; no assertion prints one.

const NAME = 'fe-forgot';
const THROWAWAY = addressOf(NAME);
// An address no account has.
const NOBODY = addressOf('fe-forgot-nobody');
// A new password the pool's rule accepts.
const NEW_PASSWORD = 'Fe-Forgot-New-2?';

let firstPassword = ''; // the password the account is made with
let code = ''; // the code the emulator made for the account
const stores: SessionStore[] = [];
// One service for the whole story, as the page has one.
let service: ForgotPasswordService;

const request = (email: string): Promise<RequestCodeResult> => outcome(service.requestCodeResult$, () => service.requestCode(email));
const confirm = (email: string, typed: string, password: string): Promise<ConfirmPasswordResult> =>
  outcome(service.confirmPasswordResult$, () => service.confirmPassword(email, typed, password));

// A sign-in into a store of its own, kept for the clean-up.
async function signInAs(password: string) {
  const signed = await signIn(THROWAWAY, password);
  stores.push(signed.store);
  return signed.result;
}

// Explained in simple words in docs/journeys/frontend/forgot-password.md.
describe('forgotten password', () => {
  beforeAll(async () => {
    await removePerson(NAME);
    firstPassword = (await createPerson(NAME, null)).password;
    service = new ForgotPasswordService(cognito());
  });

  afterAll(async () => {
    await removePerson(NAME);
    for (const store of stores) store.clear(); // stops the expiry timers
  });

  it('1. an address with no account is answered as one that has it: a code "sent", and any code then refused as a wrong one', async () => {
    expect(await request(NOBODY)).toEqual({ status: 'success' });
    expect(confirmationCodeOf(NOBODY)).toBeUndefined();
    expect(await confirm(NOBODY, '123456', NEW_PASSWORD)).toMatchObject({ status: 'failure', reason: 'code_refused' });
  });

  it('2. the address of an account, typed with capitals and spaces: the same answer, and the emulator holds a code for it', async () => {
    expect(await request(`  ${THROWAWAY.toUpperCase()} `)).toEqual({ status: 'success' });
    code = confirmationCodeOf(THROWAWAY) ?? '';
    expect(code).toMatch(/^\d{6}$/);
  });

  it('3. a wrong code is refused with the reason of test 1, and the old password still signs in', async () => {
    const wrong = code === '000000' ? '111111' : '000000';
    expect(await confirm(THROWAWAY, wrong, NEW_PASSWORD)).toMatchObject({ status: 'failure', reason: 'code_refused' });
    expect(await signInAs(firstPassword)).toMatchObject({ status: 'success', email: THROWAWAY });
  });

  it('4. a new password the rule refuses sends nothing, even with the right code', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      expect(await confirm(THROWAWAY, code, 'short')).toMatchObject({
        status: 'failure',
        reason: 'new_password_refused',
        problems: ['too_short', 'no_uppercase', 'no_digit', 'no_symbol'],
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('5. the right code, with the spaces a copy brings, sets the new password: it signs in, the old one no longer does, and nobody was signed in by the change', async () => {
    expect(await confirm(THROWAWAY, ` ${code} `, NEW_PASSWORD)).toEqual({ status: 'success' });
    expect(await signInAs(NEW_PASSWORD)).toMatchObject({ status: 'success', email: THROWAWAY });
    expect(await signInAs(firstPassword)).toMatchObject({ status: 'failure', reason: 'invalid_credentials' });
  });

  it('6. the code is spent: the same code again is refused, and the password stays the new one', async () => {
    expect(await confirm(THROWAWAY, code, firstPassword)).toMatchObject({ status: 'failure', reason: 'code_refused' });
    expect(await signInAs(NEW_PASSWORD)).toMatchObject({ status: 'success', email: THROWAWAY });
  });
});
