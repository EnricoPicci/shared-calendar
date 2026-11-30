import type { PasswordProblem } from '@shared-calendar/shared';
import type { CognitoConfig } from './cognito';

// The types of ForgotPasswordService (docs/FRONTEND_SERVICES.md section 28.3).

// Where the two requests are posted, and the app client they name.
export type ForgotPasswordConfig = CognitoConfig;

// Why a code could not be asked for. That an address has no account, or one that cannot be
// recovered, is not among the reasons: Cognito's answer for those is read as a code sent, so that
// no value of the service says whether an address has an account (docs/FRONTEND_SERVICES.md
// section 28.5).
export type RequestCodeFailureReason =
  | 'too_many_attempts' // LimitExceededException, TooManyRequestsException
  | 'network' // fetch rejected: offline, DNS, CORS, refused
  | 'server' // 5xx, or a failure whose body is not JSON
  | 'unexpected'; // any other answer

// The success says that Cognito was asked, never that a mail left. No value holds the address.
export type RequestCodeResult = { status: 'success' } | { status: 'failure'; reason: RequestCodeFailureReason; message: string };

// `pending` carries nothing: the argument is an address.
export type RequestCodeState = { status: 'idle' } | { status: 'pending' } | RequestCodeResult;

export type ConfirmPasswordFailureReason =
  | 'new_password_refused' // the shared rule refuses it: no request
  // The code is not the one sent, was used, is older than its hour, or none was asked for:
  // CodeMismatchException, ExpiredCodeException, and the answers that would tell an account
  // apart (docs/FRONTEND_SERVICES.md section 28.5).
  | 'code_refused'
  | 'password_refused' // InvalidPasswordException: Cognito's own refusal of the new password
  | 'too_many_attempts' // LimitExceededException, TooManyRequestsException, TooManyFailedAttemptsException
  | 'network'
  | 'server'
  | 'unexpected';

// No value holds the address, the code or the password (docs/FRONTEND_SERVICES.md section 2,
// rule 6); `message` is a text for a developer, written by the service.
export type ConfirmPasswordResult =
  | { status: 'success' }
  | { status: 'failure'; reason: 'new_password_refused'; message: string; problems: PasswordProblem[] }
  | { status: 'failure'; reason: Exclude<ConfirmPasswordFailureReason, 'new_password_refused'>; message: string };

// `pending` carries nothing: the arguments are an address, a code and a password.
export type ConfirmPasswordState = { status: 'idle' } | { status: 'pending' } | ConfirmPasswordResult;
