import type { ApiErrorCode, CreateUserResponse, UserSummary } from '@shared-calendar/shared';
import type { ApiFailure, TransportFailureReason } from './api';

// The result and state types of UsersService (docs/FRONTEND_SERVICES.md section 13).

// The reason of a call the page cannot make: creating a User, sending an invitation again, changing
// a User's four facts and deleting a User have no route the service knows, so each of them answers
// this reason and sends nothing (docs/FRONTEND_SERVICES.md section 13).
export type NotAvailableReason = 'not_available';
export type NotAvailable = { status: 'failure'; reason: NotAvailableReason; message: string };

export type CreateUserFailureReason =
  | Extract<ApiErrorCode, 'forbidden' | 'invalid_json' | 'invalid_request' | 'user_exists' | 'mail_unavailable' | 'internal_error'>
  | TransportFailureReason
  | NotAvailableReason;
type UpdateUserCode = Extract<ApiErrorCode, 'forbidden' | 'invalid_json' | 'invalid_request' | 'user_not_found' | 'cannot_edit_admin' | 'internal_error'>;
export type UpdateUserFailureReason = UpdateUserCode | TransportFailureReason | NotAvailableReason;
export type UpdateUserResult = { status: 'success'; user: UserSummary } | ApiFailure<UpdateUserCode> | NotAvailable;
export type UpdateUserState = { status: 'idle' } | { status: 'pending'; username: string } | UpdateUserResult;

export type DeleteUserFailureReason =
  | Extract<ApiErrorCode, 'forbidden' | 'invalid_request' | 'cannot_delete_admin' | 'user_not_found' | 'concurrent_update' | 'internal_error'>
  | TransportFailureReason
  | NotAvailableReason;

export type CreateUserResult =
  | { status: 'success'; user: CreateUserResponse }
  | { status: 'failure'; reason: CreateUserFailureReason; message: string };
export type CreateUserState = { status: 'idle' } | { status: 'pending'; username: string } | CreateUserResult;

export type DeleteUserResult =
  | { status: 'success'; username: string }
  | { status: 'failure'; reason: DeleteUserFailureReason; message: string };
export type DeleteUserState = { status: 'idle' } | { status: 'pending'; username: string } | DeleteUserResult;

// GET /calendars/{calendarId}/users: the people invited as Users of the calendar, never its
// Administrator (docs/ARCHITECTURE.md section 4, "The Users of a calendar"), each as the week's
// book dialog and the users screen read a User (docs/FRONTEND_SERVICES.md section 13).
type ListUsersCode = Extract<ApiErrorCode, 'forbidden' | 'calendar_not_found' | 'internal_error'>;
export type ListUsersFailureReason = ListUsersCode | TransportFailureReason;
export type ListUsersResult = { status: 'success'; users: UserSummary[] } | ApiFailure<ListUsersCode>;
export type ListUsersState = { status: 'idle' } | { status: 'pending' } | ListUsersResult;

type ResendInvitationCode = Extract<
  ApiErrorCode,
  'forbidden' | 'invalid_request' | 'user_not_found' | 'not_invited' | 'cannot_edit_admin' | 'mail_unavailable' | 'internal_error'
>;
export type ResendInvitationFailureReason = ResendInvitationCode | TransportFailureReason | NotAvailableReason;
export type ResendInvitationResult = { status: 'success'; username: string } | ApiFailure<ResendInvitationCode> | NotAvailable;
export type ResendInvitationState = { status: 'idle' } | { status: 'pending'; username: string } | ResendInvitationResult;
