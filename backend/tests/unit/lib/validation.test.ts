import { CalendarIdParam, UpdateMeBody } from '@shared-calendar/shared';
import { validate } from '../../../src/lib/validation';

// What a person's details accept and reject is tested in shared/tests/user.test.ts and
// shared/tests/person.test.ts; this file tests the API's answer: the value on success, a 400 that
// names the fields (never the values).
const DETAILS = { givenName: 'Bob', familyName: 'Bianchi', address: 'Via Po 2' };

describe('validate with UpdateMeBody', () => {
  it('returns the parsed value', () => {
    expect(validate(UpdateMeBody, DETAILS)).toEqual({ ok: true, value: DETAILS });
  });

  it('answers 400 invalid_request naming the field', () => {
    const result = validate(UpdateMeBody, { ...DETAILS, givenName: '' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.statusCode).toBe(400);
    expect(JSON.parse(result.response.body as string)).toEqual({
      error: 'invalid_request',
      message: 'Invalid input: givenName',
    });
  });

  it('rejects unknown fields, naming each one but not its value', () => {
    const result = validate(UpdateMeBody, { ...DETAILS, group: 'admin', role: 'admin' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.statusCode).toBe(400);
    expect(JSON.parse(result.response.body as string)).toEqual({
      error: 'invalid_request',
      message: 'Invalid input: group, role',
    });
  });

  it('names an unknown field together with an invalid one', () => {
    const result = validate(UpdateMeBody, { ...DETAILS, givenName: '', group: 'admin' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(JSON.parse(result.response.body as string).message).toBe('Invalid input: givenName, group');
  });

  it('rejects a body that is not an object, naming the root', () => {
    const result = validate(UpdateMeBody, ['bob']);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(JSON.parse(result.response.body as string).message).toBe('Invalid input: (root)');
  });

  it('never echoes the rejected value', () => {
    const result = validate(UpdateMeBody, { ...DETAILS, givenName: 'SECRET\u0007', email: 'SECRET@' });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.body).not.toContain('SECRET');
  });
});

describe('validate with CalendarIdParam', () => {
  it.each([['studio-ada'], ['0000000000000000000000000'], [undefined]])('rejects %s and names the field', (value) => {
    const result = validate(CalendarIdParam, { calendarId: value });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(JSON.parse(result.response.body ?? '')).toEqual({ error: 'invalid_request', message: 'Invalid input: calendarId' });
  });
});
