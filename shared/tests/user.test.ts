import { EmailAddress, PersonName, PostalAddress, PROFILE_LIMITS } from '../src/index';

describe('PersonName', () => {
  it.each([['one character', 'A'], ['the longest', 'a'.repeat(PROFILE_LIMITS.nameLength)], ['accents and an apostrophe', "Niccolò D'Ambrosio"]])('accepts %s', (_case, name) => {
    expect(PersonName.safeParse(name).success).toBe(true);
  });

  it.each([
    ['empty', ''],
    ['only blanks', '   '],
    ['one too long', 'a'.repeat(PROFILE_LIMITS.nameLength + 1)],
    ['a line break', 'Anna\nMaria'],
    ['a non-string', 7],
  ])('rejects %s', (_case, name) => {
    expect(PersonName.safeParse(name).success).toBe(false);
  });

  it('counts the length after trimming', () => {
    expect(PersonName.safeParse(` ${'a'.repeat(PROFILE_LIMITS.nameLength)} `).success).toBe(true);
  });
});

describe('EmailAddress', () => {
  it('accepts an address, lower-cased', () => {
    expect(EmailAddress.parse('A.Rossi+cal@Mail.Example.IT')).toBe('a.rossi+cal@mail.example.it');
  });

  it('accepts the longest address and refuses one more character', () => {
    const domain = '@example.com';
    const labels = (n: number) => Array.from({ length: Math.ceil(n / 60) }, (_, i) => 'a'.repeat(Math.min(60, n - i * 60))).join('.');
    const longest = labels(PROFILE_LIMITS.emailLength - domain.length - 4) + domain;
    expect(longest.length).toBeLessThanOrEqual(PROFILE_LIMITS.emailLength);
    expect(EmailAddress.safeParse('x'.repeat(PROFILE_LIMITS.emailLength - longest.length) + longest).success).toBe(true);
    expect(EmailAddress.safeParse('x'.repeat(PROFILE_LIMITS.emailLength - longest.length + 1) + longest).success).toBe(false);
  });

  it.each([['no domain', 'anna.rossi@'], ['a space', 'anna rossi@x.it'], ['no @', 'anna.example.com'], ['empty', ''], ['two @', 'a@b@example.com']])('rejects %s', (_case, email) => {
    expect(EmailAddress.safeParse(email).success).toBe(false);
  });
});

describe('PostalAddress', () => {
  it('accepts several lines, a carriage return dropped', () => {
    expect(PostalAddress.parse('Via Roma 1\r\n00100 Roma\rItalia')).toBe('Via Roma 1\n00100 Roma\nItalia');
  });

  it('accepts the longest and refuses one more character', () => {
    expect(PostalAddress.safeParse('a'.repeat(PROFILE_LIMITS.addressLength)).success).toBe(true);
    expect(PostalAddress.safeParse('a'.repeat(PROFILE_LIMITS.addressLength + 1)).success).toBe(false);
  });

  it.each([['empty', ''], ['only blank lines', '\n \n'], ['a tab', 'Via\tRoma'], ['a control character', 'Via Roma\u0007']])('rejects %s', (_case, address) => {
    expect(PostalAddress.safeParse(address).success).toBe(false);
  });
});
