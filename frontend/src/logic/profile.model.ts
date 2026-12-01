import { PersonName, PostalAddress, PROFILE_LIMITS, type UpdateMeBody } from '@shared-calendar/shared';
import type { ProfileTexts } from '../texts/texts';

// The three details a person types about themself (docs/MULTI_CALENDAR_ARCHITECTURE.md section
// 4.2) as the forms of "Your details" and of "My details" hold them, checked by the shared rules
// before anything is sent, with the words of each refusal, from the page texts handed in. The
// postal address is optional: its field left empty is right, and is sent as no address. Pure.

/** The three fields as typed. */
export type ProfileFields = { givenName: string; familyName: string; address: string };

/** Why each field is refused, or null for a field that is right. */
export type ProfileRefusals = { [Fact in keyof ProfileFields]: string | null };

// What a form of the three details shows of its save. `refusals` stand under its fields, `failure`
// under the form, both until the next save or, in a dialog, the next opening; `saving` while a
// save is under way; `saved` is another object each time a save asked for from the form
// succeeded, at which a dialog closes.
export type EditState = { saving: boolean; refusals: ProfileRefusals; failure: string | null; saved: object | null };

export const FACTS = ['givenName', 'familyName', 'address'] as const satisfies readonly (keyof ProfileFields)[];

export const EMPTY_FIELDS: ProfileFields = { givenName: '', familyName: '', address: '' };
export const NO_REFUSALS: ProfileRefusals = { givenName: null, familyName: null, address: null };
export const NO_EDIT: EditState = { saving: false, refusals: NO_REFUSALS, failure: null, saved: null };

// The words of each detail's rule, with the shared rule's longest. They stand under a field that
// does not follow it; what decides is the shared schema of the same detail, which the test of this
// file holds them to.
export function profileRules(texts: ProfileTexts): Record<keyof ProfileFields, string> {
  return {
    givenName: texts.givenName(PROFILE_LIMITS.nameLength),
    familyName: texts.familyName(PROFILE_LIMITS.nameLength),
    address: texts.address(PROFILE_LIMITS.addressLength),
  };
}

const SCHEMAS = { givenName: PersonName, familyName: PersonName, address: PostalAddress };

// Whether the field of the postal address holds none: nothing, or only spaces and line ends.
function noAddress(text: string): boolean {
  return text.trim() === '';
}

// Why one field is refused, or null. No postal address is right.
function refusalOf(rules: Record<keyof ProfileFields, string>, fact: keyof ProfileFields, text: string): string | null {
  if (fact === 'address' && noAddress(text)) return null;
  return SCHEMAS[fact].safeParse(text).success ? null : rules[fact];
}

/** The refusal of each field. */
export function profileRefusals(texts: ProfileTexts, fields: ProfileFields): ProfileRefusals {
  const rules = profileRules(texts);
  return {
    givenName: refusalOf(rules, 'givenName', fields.givenName),
    familyName: refusalOf(rules, 'familyName', fields.familyName),
    address: refusalOf(rules, 'address', fields.address),
  };
}

/**
 * While the person types: the fields already refused are checked again, so that a refusal goes
 * as soon as the field is right; a field not refused yet is left alone until the form is sent.
 */
export function recheck(texts: ProfileTexts, fields: ProfileFields, shown: ProfileRefusals): ProfileRefusals {
  const now = profileRefusals(texts, fields);
  return { givenName: shown.givenName && now.givenName, familyName: shown.familyName && now.familyName, address: shown.address && now.address };
}

/** Whether a refusal stands. */
export function anyRefused(refusals: ProfileRefusals): boolean {
  return FACTS.some((fact) => refusals[fact] !== null);
}

/** The details to send, as the shared rules make them (trimmed; null for no postal address), or the refusals. */
export function profileFor(texts: ProfileTexts, fields: ProfileFields): { profile: UpdateMeBody } | { refusals: ProfileRefusals } {
  const refusals = profileRefusals(texts, fields);
  if (anyRefused(refusals)) return { refusals };
  return { profile: { givenName: PersonName.parse(fields.givenName), familyName: PersonName.parse(fields.familyName), address: noAddress(fields.address) ? null : PostalAddress.parse(fields.address) } };
}

/** The fields filled with the details held, a detail not typed yet empty. */
export function fieldsOf(facts: { [Fact in keyof ProfileFields]: string | null }): ProfileFields {
  return { givenName: facts.givenName ?? '', familyName: facts.familyName ?? '', address: facts.address ?? '' };
}

/** Whether a person still lacks their first or their last name; the postal address is optional. */
export function lacksDetails(facts: { [Fact in keyof ProfileFields]: string | null }): boolean {
  return facts.givenName === null || facts.familyName === null;
}
