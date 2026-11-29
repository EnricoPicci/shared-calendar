import type { ApiErrorCode, CalendarSummary, InvitationResponse } from '@shared-calendar/shared';
import type { ApiFailure, TransportFailureReason } from './api';

// The result and state types of CalendarsService: the five routes of a calendar's life
// (docs/ARCHITECTURE.md section 4, "A calendar's life").

// GET /calendars: every calendar, for a super-user, each with its state, the address its
// Administrator was invited at, the state of that invitation and the number of its Users.
type ListCalendarsCode = Extract<ApiErrorCode, 'forbidden' | 'internal_error'>;
export type ListCalendarsFailureReason = ListCalendarsCode | TransportFailureReason;
export type ListCalendarsResult = { status: 'success'; calendars: CalendarSummary[] } | ApiFailure<ListCalendarsCode>;
export type ListCalendarsState = { status: 'idle' } | { status: 'pending' } | ListCalendarsResult;

// POST /calendars: a calendar created, and the person of an address invited as its Administrator.
// The answer is the same whether the address had an account or not.
type CreateCalendarCode = Extract<
  ApiErrorCode,
  'forbidden' | 'mail_unavailable' | 'invalid_request' | 'calendar_name_taken' | 'administrator_not_allowed' | 'concurrent_update' | 'internal_error'
>;
export type CreateCalendarFailureReason = CreateCalendarCode | TransportFailureReason;
export type CreateCalendarResult = { status: 'success'; calendar: CalendarSummary } | ApiFailure<CreateCalendarCode>;
export type CreateCalendarState = { status: 'idle' } | { status: 'pending'; name: string; administratorEmail: string } | CreateCalendarResult;

// PUT /calendars/{calendarId}: the calendar's new name, by its Administrator or a super-user. The
// success carries the name as the server stored it.
type RenameCalendarCode = Extract<ApiErrorCode, 'invalid_request' | 'calendar_not_found' | 'forbidden' | 'calendar_name_taken' | 'concurrent_update' | 'internal_error'>;
export type RenameCalendarFailureReason = RenameCalendarCode | TransportFailureReason;
export type RenameCalendarResult = { status: 'success'; calendarId: string; name: string } | ApiFailure<RenameCalendarCode>;
export type RenameCalendarState = { status: 'idle' } | { status: 'pending'; calendarId: string; name: string } | RenameCalendarResult;

// DELETE /calendars/{calendarId}: the deletion of a calendar started, or started again, with the
// calendar's name as the confirmation. The success says only that it goes on in the background.
type DeleteCalendarCode = Extract<ApiErrorCode, 'invalid_request' | 'calendar_not_found' | 'forbidden' | 'mail_unavailable' | 'name_mismatch' | 'internal_error'>;
export type DeleteCalendarFailureReason = DeleteCalendarCode | TransportFailureReason;
export type DeleteCalendarResult = { status: 'success'; calendarId: string; state: 'deleting' } | ApiFailure<DeleteCalendarCode>;
export type DeleteCalendarState = { status: 'idle' } | { status: 'pending'; calendarId: string } | DeleteCalendarResult;

// POST /calendars/{calendarId}/administrator/invitation: the Administrator's pending invitation
// sent again.
type ResendAdministratorCode = Extract<
  ApiErrorCode,
  'invalid_request' | 'calendar_not_found' | 'forbidden' | 'mail_unavailable' | 'not_pending' | 'invitation_limit_reached' | 'user_not_found' | 'internal_error'
>;
export type ResendAdministratorFailureReason = ResendAdministratorCode | TransportFailureReason;
export type ResendAdministratorResult = { status: 'success'; user: InvitationResponse } | ApiFailure<ResendAdministratorCode>;
export type ResendAdministratorState = { status: 'idle' } | { status: 'pending'; calendarId: string } | ResendAdministratorResult;
