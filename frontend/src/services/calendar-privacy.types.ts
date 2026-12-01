import type { ApiErrorCode } from '@shared-calendar/shared';
import type { ApiFailure, TransportFailureReason } from './api';

// The result and state types of CalendarPrivacyService (docs/FRONTEND_SERVICES.md section 29), for
// GET and PUT /calendars/{calendarId}/privacy (docs/GDPR_ANALYSIS.md section 6, G1): a calendar's
// own privacy notice, read by its people and by a person invited to it, written by its
// Administrator.

// A calendar's notice as both routes answer it: null when the calendar has none.
export type CalendarPrivacy = { calendarId: string; privacyNotice: string | null };

// The GET.
type GetCode = Extract<ApiErrorCode, 'calendar_not_found' | 'invalid_request' | 'internal_error'>;
export type CalendarPrivacyFailureReason = GetCode | TransportFailureReason;
export type CalendarPrivacyResult = ({ status: 'success' } & CalendarPrivacy) | ApiFailure<GetCode>;
export type CalendarPrivacyState = { status: 'idle' } | { status: 'pending'; calendarId: string } | CalendarPrivacyResult;

// The PUT.
type SaveCode = Extract<ApiErrorCode, 'forbidden' | 'calendar_not_found' | 'invalid_json' | 'invalid_request' | 'internal_error'>;
export type SaveCalendarPrivacyFailureReason = SaveCode | TransportFailureReason;
export type SaveCalendarPrivacyResult = ({ status: 'success' } & CalendarPrivacy) | ApiFailure<SaveCode>;
export type SaveCalendarPrivacyState = { status: 'idle' } | { status: 'pending'; calendarId: string } | SaveCalendarPrivacyResult;
