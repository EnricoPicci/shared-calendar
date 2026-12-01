import { z } from 'zod';

// The privacy notices (docs/GDPR_ANALYSIS.md section 6, G1): the platform's, which the page shows
// to anybody, signed in or not, and a calendar's own, a text its Administrator may add.

/** The ending of the page's address that shows the platform's privacy notice. */
export const PRIVACY_HASH = '#/privacy';

/** The address of the platform's privacy notice, from the page's address: what a mail's link holds. */
export function privacyAddress(page: string): string {
  return `${page}${PRIVACY_HASH}`;
}

/** The longest notice a calendar may hold, in JavaScript string length, after trimming. */
export const PRIVACY_LIMITS = { noticeLength: 5000 } as const;

/**
 * A calendar's own privacy notice: plain text of 1 to 5 000 characters after trimming, several
 * lines allowed (a carriage return before a line feed is dropped), no other control character.
 * It is shown as text, never read as markup.
 */
export const PrivacyNotice = z
  .string()
  .overwrite((s) => s.replace(/\r\n?/g, '\n'))
  .trim()
  .refine((s) => s.length >= 1 && s.length <= PRIVACY_LIMITS.noticeLength, `1 to ${PRIVACY_LIMITS.noticeLength} characters`)
  .refine((s) => !/[^\P{Cc}\n]/u.test(s), 'no control characters except line feed');
export type PrivacyNotice = z.infer<typeof PrivacyNotice>;

/** PUT /calendars/{calendarId}/privacy: the calendar's notice, or null to take it away. An unknown field is a 400. */
export const CalendarPrivacyBody = z.object({ privacyNotice: PrivacyNotice.nullable() }).strict();
export type CalendarPrivacyBody = z.infer<typeof CalendarPrivacyBody>;

/** 200 of GET and of PUT /calendars/{calendarId}/privacy: the calendar's notice, null when it has none. */
export type CalendarPrivacyResponse = { calendarId: string; privacyNotice: string | null };
