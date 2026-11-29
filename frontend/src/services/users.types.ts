import type { ApiErrorCode, CalendarUser, InvitationResponse } from '@shared-calendar/shared';
import type { ApiFailure, TransportFailureReason } from './api';

// The result and state types of UsersService (docs/FRONTEND_SERVICES.md section 13).

// GET /calendars/{calendarId}/users: the people invited as Users of the calendar, never its
// Administrator, each with the state of their link; one who has accepted also with their three
// details (docs/ARCHITECTURE.md section 4, "The Users of a calendar").
type ListUsersCode = Extract<ApiErrorCode, 'forbidden' | 'calendar_not_found' | 'internal_error'>;
export type ListUsersFailureReason = ListUsersCode | TransportFailureReason;
export type ListUsersResult = { status: 'success'; users: CalendarUser[] } | ApiFailure<ListUsersCode>;
export type ListUsersState = { status: 'idle' } | { status: 'pending' } | ListUsersResult;

// POST /calendars/{calendarId}/users: a person invited by their e-mail address. The answer is the
// same whether the address had an account or not (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.4).
type InviteUserCode = Extract<
  ApiErrorCode,
  'forbidden' | 'calendar_not_found' | 'invalid_json' | 'invalid_request' | 'mail_unavailable' | 'already_invited' | 'invitation_limit_reached' | 'concurrent_update' | 'internal_error'
>;
export type InviteUserFailureReason = InviteUserCode | TransportFailureReason;
export type InviteUserResult = { status: 'success'; user: InvitationResponse } | ApiFailure<InviteUserCode>;
export type InviteUserState = { status: 'idle' } | { status: 'pending'; email: string } | InviteUserResult;

// POST /calendars/{calendarId}/users/{userId}/invitation: a pending invitation sent again.
type ResendInvitationCode = Extract<
  ApiErrorCode,
  'forbidden' | 'calendar_not_found' | 'invalid_request' | 'mail_unavailable' | 'user_not_found' | 'not_pending' | 'invitation_limit_reached' | 'internal_error'
>;
export type ResendInvitationFailureReason = ResendInvitationCode | TransportFailureReason;
export type ResendInvitationResult = { status: 'success'; user: InvitationResponse } | ApiFailure<ResendInvitationCode>;
export type ResendInvitationState = { status: 'idle' } | { status: 'pending'; userId: string } | ResendInvitationResult;

// DELETE /calendars/{calendarId}/users/{userId}: a User removed from the calendar, or an
// invitation withdrawn. `forbidden` is also the answer for the Administrator's own link.
type RemoveUserCode = Extract<ApiErrorCode, 'forbidden' | 'calendar_not_found' | 'invalid_request' | 'user_not_found' | 'concurrent_update' | 'internal_error'>;
export type RemoveUserFailureReason = RemoveUserCode | TransportFailureReason;
export type RemoveUserResult = { status: 'success'; userId: string } | ApiFailure<RemoveUserCode>;
export type RemoveUserState = { status: 'idle' } | { status: 'pending'; userId: string } | RemoveUserResult;
