import type { ApiErrorCode, PersonResponse } from '@shared-calendar/shared';
import type { ApiFailure, TransportFailureReason } from './api';

// The result and state types of MeService (docs/FRONTEND_SERVICES.md section 23).

// GET /me: the person, their details and their calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md
// section 9.2).
type MeCode = Extract<ApiErrorCode, 'forbidden' | 'user_not_found' | 'internal_error'>;
export type MeFailureReason = MeCode | TransportFailureReason;
export type MeResult = { status: 'success'; me: PersonResponse } | ApiFailure<MeCode>;
export type MeState = { status: 'idle' } | { status: 'pending' } | MeResult;

// PUT /me: the person's three details, all of them. The answer is the person, as GET /me gives it.
type SaveDetailsCode = Extract<ApiErrorCode, 'invalid_json' | 'invalid_request' | 'user_not_found' | 'internal_error'>;
export type SaveDetailsFailureReason = SaveDetailsCode | TransportFailureReason;
export type SaveDetailsResult = { status: 'success'; me: PersonResponse } | ApiFailure<SaveDetailsCode>;
export type SaveDetailsState = { status: 'idle' } | { status: 'pending' } | SaveDetailsResult;

// POST /me/invitations/{calendarId}/accept and …/decline: the person's answer to an invitation.
// `details_required` is the answer to an acceptance while the account lacks one of the three
// details (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2).
export type InvitationAnswer = 'accept' | 'decline';
type AnswerInvitationCode = Extract<ApiErrorCode, 'invalid_request' | 'invitation_not_found' | 'user_not_found' | 'details_required' | 'concurrent_update' | 'internal_error'>;
export type AnswerInvitationFailureReason = AnswerInvitationCode | TransportFailureReason;
export type AnswerInvitationResult = { status: 'success'; calendarId: string; answer: InvitationAnswer; me: PersonResponse } | ApiFailure<AnswerInvitationCode>;
export type AnswerInvitationState = { status: 'idle' } | { status: 'pending'; calendarId: string; answer: InvitationAnswer } | AnswerInvitationResult;

// DELETE /me/calendars/{calendarId}: a User leaves a calendar. `me` is the person as they are
// afterwards, or null when the account was ended with its last link: the answer is then a 204
// with no body (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.4). `forbidden` is the answer to the
// calendar's Administrator, who cannot leave.
type LeaveCalendarCode = Extract<ApiErrorCode, 'invalid_request' | 'calendar_not_found' | 'forbidden' | 'concurrent_update' | 'internal_error'>;
export type LeaveCalendarFailureReason = LeaveCalendarCode | TransportFailureReason;
export type LeaveCalendarResult = { status: 'success'; calendarId: string; me: PersonResponse | null } | ApiFailure<LeaveCalendarCode>;
export type LeaveCalendarState = { status: 'idle' } | { status: 'pending'; calendarId: string } | LeaveCalendarResult;
