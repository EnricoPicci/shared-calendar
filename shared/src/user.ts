import { z } from 'zod';

// The rules of the four facts of a person: the e-mail address, which names the account, and the
// three details, first name, last name and postal address (docs/ARCHITECTURE.md section 4, "The
// four facts of a person").

// The lengths of the four facts (docs/ARCHITECTURE.md section 4), in JavaScript string
// length (UTF-16 code units, what a text field's maxlength counts), after trimming.
export const PROFILE_LIMITS = { nameLength: 100, emailLength: 254, addressLength: 300 } as const;

/** A first or last name: 1–100 characters after trimming, on one line, no control characters. */
export const PersonName = z
  .string()
  .trim()
  .refine((s) => s.length >= 1 && s.length <= PROFILE_LIMITS.nameLength, `1 to ${PROFILE_LIMITS.nameLength} characters`)
  .refine((s) => !/\p{Cc}/u.test(s), 'no control characters');

/**
 * An e-mail address: trimmed and lower-cased before it is checked, at most 254 characters, the
 * syntax of an address.
 */
export const EmailAddress = z
  .string()
  .trim()
  .toLowerCase()
  .refine((s) => s.length <= PROFILE_LIMITS.emailLength, `at most ${PROFILE_LIMITS.emailLength} characters`)
  .pipe(z.email('not an e-mail address'));

/**
 * A postal address: free text of 1–300 characters after trimming, several lines allowed (a
 * carriage return before a line feed is dropped), no other control character. It is never
 * checked against a real address.
 */
export const PostalAddress = z
  .string()
  .overwrite((s) => s.replace(/\r\n?/g, '\n'))
  .trim()
  .refine((s) => s.length >= 1 && s.length <= PROFILE_LIMITS.addressLength, `1 to ${PROFILE_LIMITS.addressLength} characters`)
  .refine((s) => !/[^\P{Cc}\n]/u.test(s), 'no control characters except line feed');
