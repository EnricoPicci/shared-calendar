import { PersonName, PostalAddress, PROFILE_LIMITS } from '@shared-calendar/shared';
import { anyRefused, EMPTY_FIELDS, fieldsOf, lacksDetails, NO_REFUSALS, profileRules, profileFor, profileRefusals, recheck } from '../../../src/logic/profile.model';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// The three details of docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2, as the forms hold them.
// What each rule accepts is tested in shared/tests/user.test.ts; here, what the forms do with it.

const GOOD = { givenName: 'Anna', familyName: 'Rossi', address: 'Via Po 2\n10100 Torino' };

describe('the details of a person, in a form', () => {
  useFarBrowserZone();

  it('three details that follow their rules: no refusal, and what is sent is what the shared rules make of them', () => {
    expect(profileRefusals(PAGE_TEXTS_EN.profile, GOOD)).toEqual(NO_REFUSALS);
    expect(profileFor(PAGE_TEXTS_EN.profile, { givenName: ' Anna ', familyName: 'Rossi ', address: ' Via Po 2\r\n10100 Torino ' })).toEqual({ profile: GOOD });
  });

  it.each([
    ['givenName', ''],
    ['givenName', '   '],
    ['givenName', 'a'.repeat(PROFILE_LIMITS.nameLength + 1)],
    ['givenName', 'An\nna'],
    ['familyName', ''],
    ['address', ''],
    ['address', 'x'.repeat(PROFILE_LIMITS.addressLength + 1)],
    ['address', 'Via\tPo'],
  ] as const)('%s "%s": refused with the words of its rule, nothing to send', (fact, text) => {
    const fields = { ...GOOD, [fact]: text };
    expect(profileRefusals(PAGE_TEXTS_EN.profile, fields)).toEqual({ ...NO_REFUSALS, [fact]: profileRules(PAGE_TEXTS_EN.profile)[fact] });
    expect(profileFor(PAGE_TEXTS_EN.profile, fields)).toEqual({ refusals: { ...NO_REFUSALS, [fact]: profileRules(PAGE_TEXTS_EN.profile)[fact] } });
  });

  it('the empty form: each of the three refused', () => {
    expect(anyRefused(profileRefusals(PAGE_TEXTS_EN.profile, EMPTY_FIELDS))).toBe(true);
    expect(Object.values(profileRefusals(PAGE_TEXTS_EN.profile, EMPTY_FIELDS)).every((text) => text !== null)).toBe(true);
    expect(anyRefused(NO_REFUSALS)).toBe(false);
  });

  it('the words of each rule say the lengths of the shared rules', () => {
    const fits = (schema: { safeParse: (v: string) => { success: boolean } }, text: string) => schema.safeParse(text).success;
    expect(profileRules(PAGE_TEXTS_EN.profile).givenName).toContain(`1 to ${PROFILE_LIMITS.nameLength}`);
    expect(profileRules(PAGE_TEXTS_EN.profile).familyName).toContain(`1 to ${PROFILE_LIMITS.nameLength}`);
    expect(profileRules(PAGE_TEXTS_EN.profile).address).toContain(`1 to ${PROFILE_LIMITS.addressLength}`);
    expect([fits(PersonName, 'a'.repeat(PROFILE_LIMITS.nameLength)), fits(PersonName, 'a'.repeat(PROFILE_LIMITS.nameLength + 1))]).toEqual([true, false]);
    expect([fits(PostalAddress, 'a'.repeat(PROFILE_LIMITS.addressLength)), fits(PostalAddress, 'a'.repeat(PROFILE_LIMITS.addressLength + 1))]).toEqual([true, false]);
  });

  describe('recheck, while the person types', () => {
    it('a field refused and right again: its refusal goes; one still wrong keeps it', () => {
      const shown = profileRefusals(PAGE_TEXTS_EN.profile, { ...GOOD, givenName: '', address: '' });
      expect(recheck(PAGE_TEXTS_EN.profile, { ...GOOD, address: '' }, shown)).toEqual({ ...NO_REFUSALS, address: profileRules(PAGE_TEXTS_EN.profile).address });
    });

    it('a field not refused yet is left alone, even while it is wrong', () => {
      expect(recheck(PAGE_TEXTS_EN.profile, { ...GOOD, address: '' }, NO_REFUSALS)).toEqual(NO_REFUSALS);
    });
  });

  it('fieldsOf: the details held, a detail not held yet empty', () => {
    expect(fieldsOf(GOOD)).toEqual(GOOD);
    expect(fieldsOf({ givenName: null, familyName: 'Rossi', address: null })).toEqual({ ...EMPTY_FIELDS, familyName: 'Rossi' });
  });

  it('lacksDetails: a person lacks them while one of the three is not held', () => {
    expect(lacksDetails(GOOD)).toBe(false);
    expect(lacksDetails({ ...GOOD, address: null })).toBe(true);
    expect(lacksDetails({ givenName: null, familyName: null, address: null })).toBe(true);
  });
});
