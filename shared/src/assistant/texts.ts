import type { ApiErrorCode } from '../api';
import type { Language } from '../language/languages';
import { ASSISTANT_TEXTS_EN } from './texts.en';
import { ASSISTANT_TEXTS_IT } from './texts.it';

// The three codes that stop the assistant without anything being wrong with the person's request
// (docs/CONVERSATIONAL_ARCHITECTURE.md section 6.1).
export type AssistantCannotAnswerCode = Extract<
  ApiErrorCode,
  'assistant_limit_reached' | 'assistant_budget_reached' | 'assistant_unavailable'
>;

// The texts the server and the screen say themselves, never the model: one object of this type
// per language, so that a language with a text missing does not compile. A text that carries a
// value is a function of that value.
export type AssistantTexts = {
  // What Claude is told of the conversation's language, in English, with the first message
  // (docs/MULTILANGUAGE_ARCHITECTURE.md section 9): the language's English name, how the person
  // is addressed in it, and the application's own words for the three sources of the opening
  // hours, which Claude uses in place of its own.
  notes: {
    name: string;
    address: string;
    words: { weeklyPattern: string; dayHours: string; extraWindow: string };
  };
  // What the person reads where the answer would have been, by the error code of the route
  // (docs/CONVERSATIONAL_ARCHITECTURE.md section 6.1). None promises a moment the server cannot
  // know, such as when a spending limit is raised.
  cannotAnswer: Record<AssistantCannotAnswerCode, string>;
  // The notice after a proposal is declined, or dropped because the person wrote instead.
  nothingChanged: string;
  // Added to an answer that reached the model's output limit (docs/CONVERSATIONAL_ARCHITECTURE.md
  // section 7.4).
  answerCutShort: string;
  // Said when one message has used all its requests to Claude
  // (docs/CONVERSATIONAL_ARCHITECTURE.md section 4.4).
  tooManySteps: string;
  // Said when Anthropic's safety filters refuse to answer; the conversation is then ended
  // (docs/CONVERSATIONAL_ARCHITECTURE.md section 7.4).
  refused: string;
  // Said when the conversation can take no more messages.
  conversationFull: string;
  // Said where the answer would have been when no calendar can pay it, the route's
  // `assistant_off` (docs/CALENDAR_KEYS_ARCHITECTURE.md section 8.3): the panel is hidden where
  // this would be answered, so it is read only after a change made meanwhile.
  assistantOff: string;
  // The opening words of a proposal's question, for the number of changes it lists.
  proposalQuestion: (changes: number) => string;
  // The labels of a proposal's two buttons.
  confirmLabel: string;
  declineLabel: string;
  // What a proposal says of each change it holds, one text per kind of change: the server's own
  // words for what will be done, filled with the facts the server read
  // (docs/CONVERSATIONAL_ARCHITECTURE.md section 5.5, rule 2).
  changes: {
    bookAppointment: (booking: BookingSummary) => string;
    cancelAppointment: (appointment: AppointmentSummary) => string;
    changeAppointment: (move: MoveSummary) => string;
    setAppointmentNote: (change: NoteSummary) => string;
    updateSettings: (change: SettingsSummary) => string;
    createType: (type: TypeSummary) => string;
    editType: (edit: TypeEditSummary) => string;
    deleteType: (type: { name: string }) => string;
    createPattern: (pattern: PatternSummary) => string;
    updatePattern: (change: { from: PatternSummary; to: PatternSummary }) => string;
    deletePattern: (pattern: PatternSummary) => string;
    setDateOverride: (change: DayChangeSummary) => string;
    deleteDateOverride: (change: DayChangeSummary) => string;
    createOneOffWindow: (window: WindowSummary) => string;
    deleteOneOffWindow: (window: WindowSummary) => string;
    sendCalendarMail: (mail: MailSummary) => string;
  };
  // A change's sentence with the name of the calendar it is for put before it, so that a calendar
  // chosen wrongly is seen before the person confirms (docs/MULTI_CALENDAR_ARCHITECTURE.md section
  // 11.1). `change` is one of the sentences of `changes`, whole.
  inCalendar: (calendar: string, change: string) => string;
  // The line of progress of a step that has none of its own.
  working: string;
  // The line of progress after a read, by what was read: the screen shows it while the next step
  // is asked for.
  reading: Record<AssistantReadKind, string>;
};

// What the proposal of a booking shows: the day as a local date, the two wall-clock times, the
// name of the type the slot belongs to and the note, as they will be sent to the route.
// `secondTime` marks the second of the two times a clock shows the same hour on the night the
// clocks go back. `person` is the first and last name of the User the appointment is for when the Administrator books it,
// and null when a User books for themself: the sentence then names nobody.
// `over` is set when the Administrator books a time that is full, over the capacity of its type
// (docs/SHARED_CALENDAR_SPEC.md R-BOOK-13); null or absent otherwise.
export type BookingSummary = { date: string; start: string; end: string; type: string; note: string | null; secondTime: boolean; person: string | null; over?: OverCapacity | null };

// A booking or a move over the capacity, as its proposal says it: how many people the time will
// hold with it, counted at their peak (docs/SHARED_CALENDAR_SPEC.md R-SLOT-02), and the capacity
// of the time's type.
export type OverCapacity = { people: number; capacity: number };

// An existing appointment as a proposal names it: its day as a local date, its two wall-clock
// times and the name of its type. `person` is whose it is, by first and last name, given only when the person asked is
// not its owner: the Administrator. For a User, whose proposals are about their own appointments,
// it is null and the sentence names nobody. It is FORMER_USER (types.ts) when no account holds the
// appointment's identifier.
export type AppointmentSummary = { date: string; start: string; end: string; type: string; person: string | null };

// What the proposal of a move shows: the appointment as it is, and the slot it would go to, with
// the type of the hours that slot lies in, which may differ from the appointment's. `secondTime`
// and `over` are as in a booking.
export type MoveSummary = { appointment: AppointmentSummary; to: { date: string; start: string; end: string; type: string; secondTime: boolean; over?: OverCapacity | null } };

// A new appointment type as its proposal names it: its name and how many people it holds at the
// same time (docs/SHARED_CALENDAR_SPEC.md R-TYPE-05).
export type TypeSummary = { name: string; capacity: number };

// What the proposal of an edited type shows: the type by the name it has, and what changes, the
// name, the capacity or both; what stays as it is is null. `bookedAbove` is true when the capacity
// is lowered below the most people already booked at one time in the type's upcoming
// appointments: nobody is cancelled (docs/SHARED_CALENDAR_SPEC.md R-TYPE-05), and the proposal
// says so.
export type TypeEditSummary = { name: string; newName: string | null; capacity: { from: number; to: number } | null; bookedAbove: boolean };

// What the proposal of a note shows: the appointment, the note as it would become (null: no note)
// and the note it has, which the new one replaces.
export type NoteSummary = { appointment: AppointmentSummary; note: string | null; previous: string | null };

// The settings the Administrator can change (docs/SHARED_CALENDAR_SPEC.md section 9), in the order
// the settings page lists them.
export const ASSISTANT_SETTING_NAMES = ['cancellationNoticeHours', 'minBookingNoticeHours', 'bookingHorizonDays', 'maxFutureAppointmentsPerUser'] as const;
export type AssistantSettingName = (typeof ASSISTANT_SETTING_NAMES)[number];

// What the proposal of a change to the settings shows: each setting that would change, with its
// value as it is and as it would become, and no setting that stays as it is. A value is a number
// of hours, of days or of appointments; null is "no limit", which only the highest number of
// future appointments can be.
export type SettingChange = { setting: AssistantSettingName; from: number | null; to: number | null };
export type SettingsSummary = { changes: SettingChange[] };

// Some open hours as a proposal names them: two wall-clock times and the name of their type. An
// end at the midnight that closes the day is "24:00".
export type HoursSummary = { start: string; end: string; type: string };

// A weekly pattern as a proposal names it (docs/SHARED_CALENDAR_SPEC.md section 6.2): its weekday,
// 1 for Monday to 7 for Sunday, its hours, the name of its type, the first date it holds on and
// the last, null when it has no end.
export type PatternSummary = HoursSummary & { weekday: number; validFrom: string; validUntil: string | null };

// The hours of one date, without its extra windows, and where they come from: the weekly patterns,
// or the hours the date has of its own, which take the patterns' place
// (docs/SHARED_CALENDAR_SPEC.md R-OVR-01). No window of its own means the day is not available.
export type DayHours = { from: 'patterns' | 'own'; windows: HoursSummary[] };

// What the proposal of a change to one date's own hours shows: the day as it is and as it would
// become. `extras` are the extra windows of the date, which such a change never touches
// (docs/SHARED_CALENDAR_SPEC.md R-OVR-03): they belong to both pictures and are said once.
export type DayChangeSummary = { date: string; now: DayHours; then: DayHours; extras: HoursSummary[] };

// An extra window of one date as a proposal names it.
export type WindowSummary = HoursSummary & { date: string };

// What the proposal of a mail on demand shows (docs/EMAIL_ARCHITECTURE.md section 7): the two local
// dates of the range, both included; what the mail holds, which the person's role decides (the
// whole calendar for the Administrator, `calendar`, their own appointments for a User, `mine`); and
// the address of the person's account, masked by `maskAddress`, never whole.
export type MailSummary = { from: string; to: string; kind: 'calendar' | 'mine'; address: string };

// What a read tool of the assistant looks at: each kind has its own line of progress
// (docs/CONVERSATIONAL_ARCHITECTURE.md section 5.1). `details` is the person's own account, which
// the proposal of a mail reads for its address; `calendars` is the list of the person's calendars
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1).
export const ASSISTANT_READ_KINDS = ['settings', 'types', 'calendar', 'appointments', 'users', 'patterns', 'details', 'calendars'] as const;
export type AssistantReadKind = (typeof ASSISTANT_READ_KINDS)[number];

const TEXTS: Record<Language, AssistantTexts> = { en: ASSISTANT_TEXTS_EN, it: ASSISTANT_TEXTS_IT };

/** The fixed texts of one language. */
export function assistantTexts(language: Language): AssistantTexts {
  return TEXTS[language];
}
