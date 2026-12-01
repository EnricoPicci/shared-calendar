import { PersonId, UpdateMeBody, PROFILE_LIMITS } from '../src/index';

// The person's identifier and the body of PUT /me (docs/MULTI_CALENDAR_ARCHITECTURE.md sections
// 4.2 and 9.2).
describe('PersonId', () => {
  it('accepts the identifier Cognito makes', () => {
    expect(PersonId.safeParse('90ac4962-a071-70f4-5a7e-5f0a1b2c3d4e').success).toBe(true);
  });

  it.each([
    ['an e-mail address', 'person@example.com'],
    ['a username', 'alice'],
    ['capitals', '90AC4962-A071-70F4-5A7E-5F0A1B2C3D4E'],
    ['a ULID', '01ARZ3NDEKTSV4RRFFQ69G5FAV'],
    ['nothing', ''],
    ['a number', 7],
  ])('rejects %s', (_case, value) => {
    expect(PersonId.safeParse(value).success).toBe(false);
  });
});

describe('UpdateMeBody', () => {
  const DETAILS = { givenName: 'Ada', familyName: 'Lovelace', address: '12 St James Square\nLondon' };

  it('takes the three details, trimmed', () => {
    expect(UpdateMeBody.parse({ ...DETAILS, givenName: '  Ada ' })).toEqual(DETAILS);
  });

  it('takes no postal address, said with null: the address is optional', () => {
    expect(UpdateMeBody.parse({ ...DETAILS, address: null })).toEqual({ ...DETAILS, address: null });
    expect(UpdateMeBody.safeParse({ ...DETAILS, address: '' }).success).toBe(false);
    expect(UpdateMeBody.safeParse({ givenName: null, familyName: 'Lovelace', address: null }).success).toBe(false);
  });

  it.each(['givenName', 'familyName', 'address'] as const)('refuses a body without %s', (field) => {
    expect(UpdateMeBody.safeParse({ ...DETAILS, [field]: undefined }).success).toBe(false);
  });

  it.each([
    ['an e-mail address', { email: 'ada@example.com' }],
    ['a language', { language: 'it' }],
    ['a role', { role: 'admin' }],
  ])('refuses %s beside them', (_case, extra) => {
    expect(UpdateMeBody.safeParse({ ...DETAILS, ...extra }).success).toBe(false);
  });

  it('holds each detail to the rule of the four facts', () => {
    expect(UpdateMeBody.safeParse({ ...DETAILS, givenName: ' ' }).success).toBe(false);
    expect(UpdateMeBody.safeParse({ ...DETAILS, familyName: 'x'.repeat(PROFILE_LIMITS.nameLength + 1) }).success).toBe(false);
    expect(UpdateMeBody.safeParse({ ...DETAILS, address: 'x'.repeat(PROFILE_LIMITS.addressLength + 1) }).success).toBe(false);
  });
});
