import type { ApiErrorCode, AssistantKeyState, CalendarAssistant } from '@shared-calendar/shared';
import type { ApiFailure, TransportFailureReason } from './api';

// The result and state types of AssistantSettingsService (docs/FRONTEND_SERVICES.md section 30),
// for the five routes of a calendar's assistant (docs/ARCHITECTURE.md section 4, "A calendar's
// own key"): what the calendar's assistant runs on, a key of its own saved, removed and checked,
// and whether it may use the platform's key. No result and no state ever holds a key: a pending
// state names the calendar alone, and a success says of a key only its last characters.

// What every route of a calendar may answer: the gate's two refusals, an identifier that is not
// one, and a failure of the server.
type Common = 'forbidden' | 'calendar_not_found' | 'invalid_request' | 'internal_error';

// A calendar's assistant as four of the five routes answer it.
type Answered = { status: 'success'; assistant: CalendarAssistant };
// Every method names its calendar, and nothing else, while its request is on its way.
type Pending = { status: 'pending'; calendarId: string };

// GET /calendars/{calendarId}/assistant.
type GetCode = Extract<ApiErrorCode, Common>;
export type CalendarAssistantFailureReason = GetCode | TransportFailureReason;
export type CalendarAssistantResult = Answered | ApiFailure<GetCode>;
export type CalendarAssistantState = { status: 'idle' } | Pending | CalendarAssistantResult;

// PUT /calendars/{calendarId}/assistant/key: Anthropic is asked about the key before it is saved,
// and may refuse it (`assistant_key_refused`) or not be reachable (`assistant_unavailable`);
// nothing is saved in either case.
type SaveKeyCode = Extract<ApiErrorCode, Common | 'invalid_json' | 'assistant_key_refused' | 'assistant_unavailable'>;
export type SaveAssistantKeyFailureReason = SaveKeyCode | TransportFailureReason;
export type SaveAssistantKeyResult = Answered | ApiFailure<SaveKeyCode>;
export type SaveAssistantKeyState = { status: 'idle' } | Pending | SaveAssistantKeyResult;

// DELETE /calendars/{calendarId}/assistant/key: a success also when the calendar had none.
type RemoveKeyCode = Extract<ApiErrorCode, Common>;
export type RemoveAssistantKeyFailureReason = RemoveKeyCode | TransportFailureReason;
export type RemoveAssistantKeyResult = Answered | ApiFailure<RemoveKeyCode>;
export type RemoveAssistantKeyState = { status: 'idle' } | Pending | RemoveAssistantKeyResult;

// POST /calendars/{calendarId}/assistant/key/check: what Anthropic says of the calendar's own key
// at this moment. `unknown`, Anthropic not reachable, is a success of the route too.
type CheckKeyCode = Extract<ApiErrorCode, Common>;
export type CheckAssistantKeyFailureReason = CheckKeyCode | TransportFailureReason;
export type CheckAssistantKeyResult = { status: 'success'; state: AssistantKeyState } | ApiFailure<CheckKeyCode>;
export type CheckAssistantKeyState = { status: 'idle' } | Pending | CheckAssistantKeyResult;

// PUT /calendars/{calendarId}/assistant/global-key: a super-user's alone; the calendar's
// Administrator is answered `forbidden`.
type GlobalKeyCode = Extract<ApiErrorCode, Common | 'invalid_json'>;
export type SetGlobalKeyFailureReason = GlobalKeyCode | TransportFailureReason;
export type SetGlobalKeyResult = Answered | ApiFailure<GlobalKeyCode>;
export type SetGlobalKeyState = { status: 'idle' } | (Pending & { allowed: boolean }) | SetGlobalKeyResult;
