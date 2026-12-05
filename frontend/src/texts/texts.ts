import type { DateFormats, Language, LinkState, Role } from '@shared-calendar/shared';
import { PAGE_TEXTS_EN } from './texts.en';
import { PAGE_TEXTS_IT } from './texts.it';

// The type of every text of the page (docs/MULTILANGUAGE_ARCHITECTURE.md section 5.1, decision
// L8): one object per language has this type, so that a language with a text missing does not
// compile. A fixed text is a string; a text that carries a value is a function of that value, so
// that each language builds its own sentence, with its own word order and its own singular and
// plural.
//
// `html` holds the fixed texts of index.html, which holds keys instead of words
// (docs/MULTILANGUAGE_ARCHITECTURE.md decision L11): an element carries `data-text="frame.signOut"`
// for its text, or `data-label="…"` for its name read by a screen reader, and the key is the path
// under `html`. Only a string can be a key's text. The other groups hold the texts the logic layer
// puts together with data.

// The reasons of a failure that have a sentence of their own: the API's error codes and the
// services' own reasons (docs/FRONTEND_SERVICES.md section 10.2). Any other reason gets the general
// sentence.
export const FAILURE_REASONS = [
  'network',
  'server',
  'unexpected',
  'not_signed_in',
  'session_rejected',
  'forbidden',
  'invalid_request',
  'internal_error',
  'calendar_not_found',
  'invalid_json',
  'slot_taken',
  'user_busy',
  'booking_in_past',
  'booking_notice_too_short',
  'booking_beyond_horizon',
  'outside_availability',
  'appointment_limit_reached',
  'user_not_found',
  'concurrent_update',
  'appointment_not_found',
  'appointment_not_active',
  'cancellation_notice_too_short',
  'mail_limit_reached',
  'mail_unavailable',
  'invitation_not_found',
  'already_invited',
  'not_pending',
  'details_required',
  'invitation_limit_reached',
  'calendar_name_taken',
  'administrator_not_allowed',
  'name_mismatch',
  'type_name_exists',
  'type_in_use',
  'type_not_found',
  'pattern_not_found',
  'availability_overlap',
  'availability_conflict',
  'limit_reached',
  'date_in_past',
  'override_not_found',
  'window_not_found',
  'assistant_busy',
  'proposal_not_found',
  'nothing_to_continue',
  'assistant_off',
  'assistant_key_refused',
  'assistant_unavailable',
  'invalid_credentials',
  'too_many_attempts',
  'password_reset_required',
  'challenge',
  'session_expired',
  'password_refused',
  'wrong_current_password',
  'code_refused',
] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

// What went wrong, in words for the person in front of the screen: by reason, and where the same
// reason needs other words, by what was being attempted or by who attempted it.
export type FailureTexts = {
  // A reason without a sentence of its own.
  general: string;
  reasons: Record<FailureReason, string>;
  // A change refused with the reasons of a cancellation or of a booking.
  change: { cancellation_notice_too_short: string; appointment_limit_reached: string };
  // The limit met while creating a type, a weekly pattern or an extra window, with the number the
  // calendar holds.
  typeLimit: (types: number) => string;
  patternLimit: (patterns: number) => string;
  windowLimit: (windows: number) => string;
  // Going back to the weekly patterns, refused for an overlap with an extra window.
  patternsBackOverlap: string;
  // A message to the assistant refused before the request, with the longest a message may be.
  messageRefused: (length: number) => string;
  // A mail of the calendar refused before the request, with the most days it may cover.
  mailRefused: (days: number) => string;
  // `user_busy` for the Administrator, who booked for a User.
  userBusyForAdmin: string;
};

// The frame: the header, the navigation, the role in words; `superuser` is what the header says
// in the role's place for a super-user inside a calendar, who is linked to none.
export type FrameTexts = {
  roles: Record<Role, string>;
  superuser: string;
  // `calendars` is the link of the screens outside a calendar; the others are a calendar's.
  nav: { calendars: string; week: string; appointments: string; settings: string; users: string; availability: string; me: string; password: string };
};

// The password's words, which the password screen and "Choose your password" share: what a new
// password still misses, by the problems of the shared rule (shared/src/password.ts) and being the
// current password again, with the rule's own numbers and symbols; the hints of the other fields;
// and what the login says after a change.
export type PasswordTexts = {
  problems: {
    too_short: (minimum: number) => string;
    too_long: (maximum: number) => string;
    no_uppercase: string;
    no_lowercase: string;
    no_digit: string;
    no_symbol: (symbols: string) => string;
    blank: string;
    same_as_current: string;
  };
  currentEmpty: string;
  againEmpty: string;
  differ: string;
  changed: string;
};

// The words of a forgotten password that the logic layer puts on the sign-in screen
// (docs/FRONTEND_ARCHITECTURE.md section 5.1): what is said once a code was asked for, the same
// whether the address has an account or not; the hint of an empty code; and what the login says
// once the new password is set.
export type ForgotTexts = { sent: string; codeEmpty: string; changed: string };

// The week's words that come with data (docs/SHARED_CALENDAR_SPEC.md section 16.8): what a slot
// says beside its time and on its narrow tab, the Administrator's block of many appointments, the
// list of Users to book for, and a refused booking or change.
export type WeekTexts = {
  full: string;
  free: string;
  placesLeft: (left: number, capacity: number) => string;
  // The narrow tab of a slot that appointments overlap.
  tabLeft: (left: number) => string;
  people: (count: number) => string;
  loadingUsers: string;
  noUsers: string;
  // A full time, for the Administrator, who may book over the capacity.
  fullForAdmin: string;
  // `user_busy` with the appointment in the way, `what` being its time and its type.
  busyFor: (name: string, what: string) => string;
  busyYou: (what: string) => string;
};

// An appointment as the detail dialog and the lists say it: who for, who booked it and when, and
// the one sentence about what can still be done to it.
export type AppointmentTexts = {
  // The User, for a User reading about their own appointment.
  you: string;
  // The person of an appointment whose account is gone, for the Administrator.
  formerUser: string;
  // The person of an appointment whose account holds neither a first nor a last name.
  unnamedUser: string;
  // The note when there is none.
  noNote: string;
  // The one sentence of an appointment cancelled because its User was removed from the calendar,
  // or left it.
  removed: string;
  bookedBy: (by: string, when: string) => string;
  // Who booked it, when the reader did.
  byYou: string;
  // Who booked it and when, when an Administrator did.
  bookedByAdmin: (when: string) => string;
  moved: string;
  cancelled: string;
  ended: string;
  until: (when: string) => string;
  tooLate: string;
};

// The week's "E-mail…" dialog: what the mail holds, by role, and where it goes, the address
// already masked.
export type MailTexts = {
  what: Record<Role, string>;
  sentTo: (maskedAddress: string) => string;
  sentNoAddress: string;
};

// "My appointments": what became of an appointment, the list with no row, and why a period of the
// history is refused before it is asked for.
export type ListTexts = {
  status: { booked: string; ended: string; cancelled: string; changed: string; removed: string };
  emptyUpcoming: string;
  emptyHistory: string;
  bothDates: string;
  firstAfterLast: string;
  periodTooLong: (days: number) => string;
};

// A person's facts: the words of each fact's rule, with the shared rule's longest, which stand
// under a field that does not follow it; and what stands in the place of a detail not typed yet.
export type ProfileTexts = {
  givenName: (longest: number) => string;
  familyName: (longest: number) => string;
  email: (longest: number) => string;
  address: (longest: number) => string;
  notSet: string;
  // The person's language, not saved, with why.
  languageNotSaved: (why: string) => string;
};

// The users screen: the state of a person's link in words, the names a screen reader says for a
// row's buttons (whom they invite again, whom they remove), the invitation's dialog, an invitation
// the server failed, the list with no row, and the question before a removal: `removeQuestion` of
// a User who accepted, by name, `withdrawQuestion` of an invitation, by its address.
export type UsersTexts = {
  status: Record<LinkState, string>;
  resend: (who: string) => string;
  remove: (who: string) => string;
  inviteQuestion: (email: string) => string;
  invitedAnswer: (email: string) => string;
  inviteFailed: string;
  noUsers: string;
  removeQuestion: (who: string) => string;
  withdrawQuestion: (email: string) => string;
};

// "Calendars": the sentence of a person with no calendar, the names a screen reader says for a
// row's buttons, with the calendar's name, the question before the person leaves a calendar, and
// what the sign-in screen says once the account was ended with its last calendar.
export type CalendarsTexts = {
  none: string;
  openLabel: (name: string) => string;
  acceptLabel: (name: string) => string;
  declineLabel: (name: string) => string;
  // The button of an invitation that opens the calendar's own privacy notice.
  privacyLabel: (name: string) => string;
  leaveLabel: (name: string) => string;
  leaveQuestion: (name: string) => string;
  accountEnded: string;
};

// "All calendars", the super-user's screen, and the calendar's name wherever it is typed: the list
// with no row; a row's words (its Administrator's address with the state of their invitation, or
// that it has none; its number of Users; that it is being deleted); the names a screen reader says
// for a row's buttons, with the calendar's name; the last look before a calendar is created or its
// Administrator's invitation sent again, and what is said once it went; a creation the server
// failed; the question before a deletion, and before a deletion is started again; and the words of
// the name's rule, with the shared rule's longest.
// The four states of a calendar's assistant (docs/CALENDAR_KEYS_ARCHITECTURE.md section 3.2): a
// key of its own alone, its own and then the platform's, the platform's alone, neither.
export type AssistantKeys = 'own' | 'both' | 'platform' | 'off';

export type AllCalendarsTexts = {
  none: string;
  administrator: (email: string, status: string) => string;
  noAdministrator: string;
  users: (count: number) => string;
  deleting: string;
  // Which keys the calendar's assistant answers with, by the four states of a calendar
  // (docs/CALENDAR_KEYS_ARCHITECTURE.md section 3.2).
  assistant: Record<AssistantKeys, string>;
  resendLabel: (name: string) => string;
  renameLabel: (name: string) => string;
  deleteLabel: (name: string) => string;
  deleteAgainLabel: (name: string) => string;
  createQuestion: (name: string, email: string) => string;
  createdAnswer: (name: string, email: string) => string;
  createFailed: string;
  resendQuestion: (name: string, email: string) => string;
  resentAnswer: (email: string) => string;
  deleteQuestion: (name: string) => string;
  deleteAgainQuestion: (name: string) => string;
  nameRefusal: (longest: number) => string;
};

// The four settings the Administrator changes (docs/SHARED_CALENDAR_SPEC.md section 9), as
// src/logic/settings.model.ts names them.
type SettingKeys = 'cancellationNoticeHours' | 'minBookingNoticeHours' | 'bookingHorizonDays' | 'maxFutureAppointmentsPerUser';

// The settings form: when they were last saved, or that nobody did; under each field its range,
// and why a value is refused, both with the field's two ends; and the "Daily e-mail" part: the
// range of the hour, with the calendar's time zone once known, and why a typed hour is refused.
export type SettingsTexts = {
  defaults: string;
  lastSaved: (when: string) => string;
  ranges: Record<SettingKeys, (min: number, max: number) => string>;
  refusals: Record<SettingKeys, (min: number, max: number) => string>;
  daily: { range: string; rangeIn: (timeZone: string) => string; refusal: string };
  // The calendar's own privacy notice: how many characters the text holds of those it may, and
  // why a text was not sent.
  privacy: { count: (used: number, most: number) => string; refusal: (most: number) => string };
  // The part "Assistant": what the calendar's state means, in one sentence; the key that is set,
  // by its last characters and the day it was saved; what Anthropic said of it; whether the
  // platform's key may be used, in a word; why a key was not sent, with the lengths a key may
  // have, and why not without the box; and what is said after each change.
  assistant: {
    states: Record<AssistantKeys, string>;
    keySet: (ending: string, since: string) => string;
    checks: { accepted: string; refused: string; unknown: string };
    allowed: { yes: string; no: string };
    keyRefusal: (shortest: number, longest: number) => string;
    boxRefusal: string;
    keySaved: string;
    keyRemoved: string;
    globalSaved: string;
  };
};

// "Availability": the types, the weekly patterns and the refusals of a window's fields, which a
// pattern, a day's own window and an extra window share (each names its field in the words of its
// label); `what` is a pattern or a type in one line, as a row shows it.
export type AvailabilityTexts = {
  places: (capacity: number) => string;
  editLabel: (what: string) => string;
  changeLabel: (what: string) => string;
  deleteLabel: (what: string) => string;
  noTypes: string;
  typeNameHint: (longest: number) => string;
  typeCapacityHint: (min: number, max: number) => string;
  deleteType: (name: string) => string;
  noTypeYet: string;
  endNotLater: string;
  endNotWholeHours: string;
  typeNotChosen: string;
  validFromNotDate: string;
  validUntilNotDate: string;
  validUntilBefore: string;
  noPatterns: string;
  unknownType: string;
  validFrom: (date: string) => string;
  validFromTo: (from: string, to: string) => string;
  deletePattern: (what: string, validity: string) => string;
  // The appointments a change of availability would leave outside it.
  inTheWay: (count: number) => string;
};

// A single date of "Availability": why "Show" is refused, the day as it is, the windows of "this
// day only" and the questions before the day changes; `date` is the date in full words.
export type DateTexts = {
  dateNeeded: string;
  pastDate: string;
  zonePending: string;
  draftOpen: string;
  noPatternHours: string;
  patternsNotKnown: string;
  patternsApply: string;
  ownWindows: string;
  notAvailable: string;
  noExtras: string;
  deleteExtraLabel: (time: string, typeName: string) => string;
  deleteExtraQuestion: (time: string, typeName: string, date: string) => string;
  closeQuestion: (date: string) => string;
  reopenQuestion: (date: string) => string;
  draftEmpty: string;
  removeLabel: (time: string, typeName: string) => string;
  overlapsDraft: string;
  draftFull: (windows: number) => string;
};

// The assistant's panel: who wrote a message, what became of a change of a proposal, the line
// that counts the messages left, and the line of an exchange that did not finish. What the
// server words in the conversation's language is shared/'s (assistantTexts), not the page's.
export type AssistantTexts = {
  who: { person: string; assistant: string; notice: string };
  done: string;
  notDone: (why: string) => string;
  unknown: string;
  remaining: (left: number) => string;
  couldNotFinish: string;
};

// The keys of index.html, by the part of the page they belong to.
export type HtmlTexts = {
  // Words several parts of the page use.
  common: {
    cancel: string;
    close: string;
    note: string;
    change: string;
    loading: string;
    from: string;
    to: string;
    edit: string;
    save: string;
    delete: string;
    back: string;
    confirm: string;
    retry: string;
  };
  frame: {
    // The page's name: the browser's tab, the header and the sign-in screen.
    title: string;
    signOut: string;
    // The header's way back to "Calendars", while a calendar is on screen.
    calendars: string;
    // The navigation's name for a screen reader.
    screens: string;
    // The link to the privacy notice, on the sign-in screen and under every screen of the frame.
    privacy: string;
  };
  // The privacy notice of the platform, at the address #/privacy, open to anybody
  // (docs/GDPR_ANALYSIS.md section 6, G1): its heading, a first sentence, then one heading and
  // its paragraphs per matter, and the day the text was last changed.
  privacy: {
    heading: string;
    intro: string;
    whoHeading: string;
    who: string;
    // What a calendar's Administrator answers for.
    keepers: string;
    dataHeading: string;
    account: string;
    calendars: string;
    technical: string;
    groundHeading: string;
    ground: string;
    seenHeading: string;
    seen: string;
    suppliersHeading: string;
    suppliers: string;
    assistant: string;
    keptHeading: string;
    kept: string;
    rightsHeading: string;
    rights: string;
    asking: string;
    complaintHeading: string;
    complaint: string;
    updated: string;
  };
  // `email` names the sign-in's field, and the field of the users screen's form.
  login: { email: string; password: string; signIn: string; language: string };
  // "Choose your password": its sentence is two texts around the address the person signs in with.
  choose: { heading: string; aboutBefore: string; aboutAfter: string; submit: string };
  // A forgotten password, beside the login: the sign-in screen's button that opens it, its
  // heading, what the first step asks for, and the words of its buttons and of the code's field.
  // The address is named by the login's `email`, the two new fields by the password screen's.
  forgot: { open: string; heading: string; about: string; send: string; code: string; another: string; back: string };
  password: { heading: string; current: string; newPassword: string; newPasswordAgain: string; about: string; submit: string };
  // The button beside every password field, named by what a press does: it shows the password, or
  // hides it again.
  reveal: { show: string; hide: string; showKey: string; hideKey: string };
  // The week: its toolbar, the banner of a move (a sentence around the appointment moved), the
  // line of the time zone (a sentence around the zone's name), a time that is full for a User, and
  // a time the User is busy in another calendar.
  week: {
    previous: string;
    today: string;
    next: string;
    mailOpen: string;
    movingBefore: string;
    movingAfter: string;
    keep: string;
    zoneBefore: string;
    zoneAfter: string;
    busy: string;
    busyElsewhere: string;
  };
  // The book dialog, which also confirms the move of an appointment.
  book: {
    titleBooking: string;
    titleChange: string;
    from: string;
    to: string;
    forUser: string;
    start: string;
    end: string;
    hour: string;
    minute: string;
    anywayBooking: string;
    anywayChange: string;
    forceBooking: string;
    forceChange: string;
    submit: string;
  };
  mail: { title: string; send: string };
  appointments: { upcoming: string; history: string; show: string };
  // The names of a person's facts, on "Your details", "My details" and the users screen.
  profile: { givenName: string; familyName: string; email: string; address: string };
  // "Calendars": the person's calendars and the invitations that wait.
  calendars: {
    heading: string;
    retryLabel: string;
    yours: string;
    invitations: string;
    open: string;
    accept: string;
    decline: string;
    leave: string;
    leaveTitle: string;
    stay: string;
  };
  // "All calendars", the super-user's screen: its form, its rows' buttons and its dialogs. `name`
  // also heads the part of the settings that renames the calendar; `keeperEmail` names the field
  // of the Administrator's address.
  all: {
    heading: string;
    retryLabel: string;
    name: string;
    keeperEmail: string;
    create: string;
    rename: string;
    renameTitle: string;
    deleteAgain: string;
    deleteTitle: string;
    typedName: string;
  };
  // "Your details", asked before anything else while one of the three is missing.
  details: { heading: string; about: string };
  users: {
    heading: string;
    invite: string;
    retryLabel: string;
    resend: string;
    inviteTitle: string;
    remove: string;
    removeTitle: string;
    keep: string;
  };
  me: { heading: string; retryLabel: string; editTitle: string; language: string };
  // The settings form: the line of the time zone is a sentence around the zone's name.
  settings: {
    heading: string;
    retryLabel: string;
    cancellationNotice: string;
    minBookingNotice: string;
    bookingHorizon: string;
    maxUpcoming: string;
    noLimit: string;
    zoneBefore: string;
    zoneAfter: string;
    saved: string;
    // The part that renames the calendar.
    saveName: string;
    nameSaved: string;
    // The part that holds the calendar's own privacy notice.
    privacyHeading: string;
    privacyRetryLabel: string;
    privacyAbout: string;
    privacyLabel: string;
    savePrivacy: string;
    privacySaved: string;
    // The part about the calendar's assistant: its key and whether the platform's may be used.
    assistantHeading: string;
    assistantRetryLabel: string;
    assistantKeyLabel: string;
    assistantKeyHint: string;
    assistantResponsible: string;
    saveKey: string;
    replaceKey: string;
    removeKey: string;
    removeKeyQuestion: string;
    keepKey: string;
    assistantCheckNote: string;
    assistantGlobal: string;
    assistantGlobalIs: string;
    assistantGlobalOnly: string;
  };
  // A calendar's own privacy notice as its people read it: the button that opens it, under a
  // screen of the calendar and on an invitation, which is also the dialog's title, and what the
  // dialog says of a calendar that has none.
  calendarPrivacy: { open: string; none: string };
  daily: { heading: string; retryLabel: string; enabled: string; hour: string; about: string; saved: string; submit: string };
  availability: {
    heading: string;
    types: string;
    patterns: string;
    singleDate: string;
    name: string;
    capacity: string;
    weekday: string;
    validFrom: string;
    validUntil: string;
    date: string;
    noEnd: string;
    createType: string;
    createPattern: string;
    retryTypes: string;
    retryPatterns: string;
    retryDate: string;
    asPatterns: string;
    asNow: string;
    editDay: string;
    makeClosed: string;
    backToPatterns: string;
    thisDayOnly: string;
    add: string;
    discard: string;
    saveDay: string;
    extraWindows: string;
    addWindow: string;
    ended: string;
    remove: string;
    editType: string;
    changePattern: string;
    confirmTitle: string;
  };
  // `processed` is the line under the heading; `processedOwn` is that line when the conversation
  // is paid with a calendar's own key.
  assistant: { toggle: string; end: string; processed: string; processedOwn: string; message: string; send: string };
  detail: { title: string; when: string; type: string; forUser: string; saveNote: string; cancelAppointment: string };
};

export type PageTexts = {
  // The language the texts are in: no text, the order in which names are sorted in it (the
  // week's legend). The padded test language keeps it as it is.
  locale: Language;
  html: HtmlTexts;
  frame: FrameTexts;
  failures: FailureTexts;
  password: PasswordTexts;
  forgot: ForgotTexts;
  week: WeekTexts;
  appointment: AppointmentTexts;
  mail: MailTexts;
  list: ListTexts;
  profile: ProfileTexts;
  users: UsersTexts;
  calendars: CalendarsTexts;
  all: AllCalendarsTexts;
  settings: SettingsTexts;
  availability: AvailabilityTexts;
  date: DateTexts;
  assistant: AssistantTexts;
  // The ways a date is written, from shared/ (docs/MULTILANGUAGE_ARCHITECTURE.md decision L10).
  dates: DateFormats;
};

// The page texts of each language the calendar speaks: a language of shared/'s list without its
// texts does not compile (docs/MULTILANGUAGE_ARCHITECTURE.md section 5.3).
export const PAGE_TEXTS: Record<Language, PageTexts> = { en: PAGE_TEXTS_EN, it: PAGE_TEXTS_IT };

// The type of the length budgets (docs/MULTILANGUAGE_ARCHITECTURE.md section 6.3, rule 2): the
// shape of the texts, partial, with the highest number of characters where a text stands in a
// tight place. A function text is budgeted on the sample values its test gives it. The budget
// binds every real language, not the padded test language, whose job is to find the places.
export type Budgets<T> = { [K in keyof T]?: T[K] extends string | ((...args: never[]) => string) ? number : Budgets<T[K]> };

// The tight places: the header and the links of the navigation, which share one row; the buttons
// of the week's toolbar, of the dialogs, of the sign-in screen and of a row of a list, side by side; a slot's narrow tab;
// the state of a person in a row of the users, and of a calendar in a row of "All calendars".
export const PAGE_TEXT_BUDGETS: Budgets<PageTexts> = {
  html: {
    frame: { title: 24, signOut: 12, calendars: 14, privacy: 20 },
    common: { cancel: 16, close: 12, change: 14 },
    login: { signIn: 20 },
    choose: { submit: 24 },
    forgot: { open: 28, send: 20, another: 24, back: 24 },
    password: { submit: 24 },
    week: { today: 12, mailOpen: 14 },
    appointments: { upcoming: 16, history: 16 },
    calendars: { open: 12, accept: 12, decline: 12, leave: 26, stay: 12 },
    all: { create: 20, rename: 12, deleteAgain: 20 },
    users: { invite: 12, resend: 20, remove: 12, keep: 12 },
  },
  users: { status: { pending: 20, accepted: 20, declined: 20 } },
  all: { deleting: 20 },
  // A slot's narrow tab beside the appointments that overlap it.
  week: { full: 8, tabLeft: 8 },
  frame: {
    roles: { admin: 14, user: 14 },
    superuser: 14,
    nav: { calendars: 16, week: 16, appointments: 18, settings: 16, users: 16, availability: 16, me: 16, password: 16 },
  },
};
