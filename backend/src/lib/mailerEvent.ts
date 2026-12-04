import { CalendarId, Instant, KEY_ALERT_REASONS, MailCalendarBody } from '@shared-calendar/shared';
import { z } from 'zod';

// What the mailer is started with (docs/EMAIL_ARCHITECTURE.md section 6.1): the kind, the calendar
// whose appointments the mail holds (an event without one, or with one that is not a calendar's
// identifier, is refused), the person who asked (their identifier, the `sub` of their token, and
// the role the calendar's rules check them by, a super-user as `admin`), the range of local dates,
// and the id of the request that started it, for the log line. Never an address and no name: the
// mailer reads the person's
// address in Cognito itself, by the identifier, so a mail goes only to the account's own address
// (docs/EMAIL_ARCHITECTURE.md decision M10). The kind follows the role: `calendar`, the whole
// calendar, for the Administrator; `mine`, their own appointments, for a User. The range obeys the
// rules of the route's body: `from` not after `to`, at most 366 dates.
export const MailerEvent = z
  .object({
    kind: z.enum(['calendar', 'mine']),
    // The calendar of the route that asked: the mail holds its appointments and no other's.
    calendarId: CalendarId,
    sub: z.string().min(1),
    role: z.enum(['admin', 'user']),
    from: z.string(),
    to: z.string(),
    requestId: z.string().min(1),
  })
  .strict()
  .refine((e) => (e.kind === 'calendar') === (e.role === 'admin'), { message: 'the kind does not follow the role', path: ['kind'] })
  .refine((e) => MailCalendarBody.safeParse({ from: e.from, to: e.to }).success, { message: 'not a valid range', path: ['to'] });
export type MailerEvent = z.infer<typeof MailerEvent>;

/** The kind of mail a role gets on demand: the role decides, never the request (docs/EMAIL_ARCHITECTURE.md section 9.1). */
export function kindFor(role: MailerEvent['role']): MailerEvent['kind'] {
  return role === 'admin' ? 'calendar' : 'mine';
}

/**
 * The event of one calendar's daily mail (docs/EMAIL_ARCHITECTURE.md section 6.2): the kind and the
 * calendar, as the starter of the daily mail sends it, once for each calendar, with nothing about a
 * person: the mailer finds the calendar's recipient itself. It may carry `now`, a whole minute as
 * an instant, which the mailer honours only where MAIL_ALLOW_NOW is `true` (the local stack, for
 * the journeys and `npm run mail:daily`, docs/EMAIL_ARCHITECTURE.md section 14.2); anywhere else an
 * event with `now` is refused.
 */
export const DailyEvent = z.object({ kind: z.literal('daily'), calendarId: CalendarId, now: Instant.optional() }).strict();
export type DailyEvent = z.infer<typeof DailyEvent>;

/**
 * What the starter of the daily mail is started with (docs/EMAIL_ARCHITECTURE.md section 6.2):
 * `{ kind: "daily" }`, as the hourly timer sends it, with no calendar and nothing about a person:
 * the starter reads the calendars itself. It may carry `now`, under the same rule as the mailer's
 * event, and passes it on to every calendar's mail.
 */
export const DailyStartEvent = z.object({ kind: z.literal('daily'), now: Instant.optional() }).strict();
export type DailyStartEvent = z.infer<typeof DailyStartEvent>;

/** Whether an event asks for a daily mail: its kind alone decides which schema checks it. */
export function isDailyEvent(event: unknown): boolean {
  return typeof event === 'object' && event !== null && (event as { kind?: unknown }).kind === 'daily';
}

/**
 * The event of the mailer's invitation (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1): the
 * kind, the invited person's identifier and the id of the request that started it, for the log
 * line. Never an address, and no calendar: the mail names none, and the mailer reads the person's
 * address in Cognito itself, by the identifier.
 */
export const InvitationEvent = z.object({ kind: z.literal('invitation'), sub: z.string().min(1), requestId: z.string().min(1) }).strict();
export type InvitationEvent = z.infer<typeof InvitationEvent>;

/** Whether an event asks for the invitation: its kind alone decides which schema checks it. */
export function isInvitationEvent(event: unknown): boolean {
  return typeof event === 'object' && event !== null && (event as { kind?: unknown }).kind === 'invitation';
}

/**
 * The event of the closing mail of a calendar being deleted
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 2): the kind, the calendar and the id of
 * the request that asked for the deletion, for the log line. No person: the mailer finds the
 * recipients itself, the calendar's Administrator and every super-user.
 */
export const ClosingEvent = z.object({ kind: z.literal('closing'), calendarId: CalendarId, requestId: z.string().min(1) }).strict();
export type ClosingEvent = z.infer<typeof ClosingEvent>;

/** Whether an event asks for the closing mail: its kind alone decides which schema checks it. */
export function isClosingEvent(event: unknown): boolean {
  return typeof event === 'object' && event !== null && (event as { kind?: unknown }).kind === 'closing';
}

/**
 * What the mailer starts the eraser with, once the closing mail is sent
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 3): the calendar to erase and the id of
 * the request that asked for the deletion, for the log line.
 */
export const EraserEvent = z.object({ calendarId: CalendarId, requestId: z.string().min(1) }).strict();
export type EraserEvent = z.infer<typeof EraserEvent>;

/**
 * What the function `keyAlert` is started with, by the functions that ask Claude, when an
 * Anthropic API key fails (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4): the calendar whose
 * own key failed, or `null` for the platform's key, and why: `spend_limit` (its spending limit,
 * or no credit left) or `refused`. Nothing else: no person, no text, and never a key.
 */
export const KeyAlertEvent = z.object({ calendarId: CalendarId.nullable(), reason: z.enum(KEY_ALERT_REASONS) }).strict();
export type KeyAlertEvent = z.infer<typeof KeyAlertEvent>;

/**
 * The event of the mail of a failing key, as `keyAlert` sends it to the mailer
 * (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4): the kind, and what `keyAlert` was started
 * with. No person: the mailer finds the recipients itself, the calendar's Administrator and every
 * super-user.
 */
export const KeyAlertMailEvent = z.object({ kind: z.literal('key_alert'), calendarId: CalendarId.nullable(), reason: z.enum(KEY_ALERT_REASONS) }).strict();
export type KeyAlertMailEvent = z.infer<typeof KeyAlertMailEvent>;

/** Whether an event asks for the mail of a failing key: its kind alone decides which schema checks it. */
export function isKeyAlertMailEvent(event: unknown): boolean {
  return typeof event === 'object' && event !== null && (event as { kind?: unknown }).kind === 'key_alert';
}
