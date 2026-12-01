import { CalendarPrivacyBody, PRIVACY_HASH, PRIVACY_LIMITS, PrivacyNotice, privacyAddress } from '../src/privacy';

describe('the privacy notice\'s address', () => {
  it('is the page\'s address followed by #/privacy', () => {
    expect(PRIVACY_HASH).toBe('#/privacy');
    expect(privacyAddress('https://calendar.example.com')).toBe('https://calendar.example.com#/privacy');
    expect(privacyAddress('https://calendar.example.com/')).toBe('https://calendar.example.com/#/privacy');
  });
});

describe('a calendar\'s own notice', () => {
  it('is trimmed, keeps its lines, and turns every line end into a line feed', () => {
    expect(PrivacyNotice.parse('  Studio Ada keeps your data.\r\nWrite to us.\rThanks.  ')).toBe('Studio Ada keeps your data.\nWrite to us.\nThanks.');
    expect(PrivacyNotice.parse('<b>bold</b>')).toBe('<b>bold</b>');
  });

  it('holds 1 to 5 000 characters after trimming', () => {
    expect(PRIVACY_LIMITS.noticeLength).toBe(5000);
    expect(PrivacyNotice.safeParse('x'.repeat(5000)).success).toBe(true);
    expect(PrivacyNotice.safeParse(` ${'x'.repeat(5000)} `).success).toBe(true);
    expect(PrivacyNotice.safeParse('x'.repeat(5001)).success).toBe(false);
    expect(PrivacyNotice.safeParse('').success).toBe(false);
    expect(PrivacyNotice.safeParse('  \n ').success).toBe(false);
  });

  it('refuses a control character other than a line feed, and what is no text', () => {
    expect(PrivacyNotice.safeParse('a\tb').success).toBe(false);
    expect(PrivacyNotice.safeParse('a\u0000b').success).toBe(false);
    expect(PrivacyNotice.safeParse(5).success).toBe(false);
  });

  it('the body of the write carries the notice or null, and nothing else', () => {
    expect(CalendarPrivacyBody.parse({ privacyNotice: ' A notice ' })).toEqual({ privacyNotice: 'A notice' });
    expect(CalendarPrivacyBody.parse({ privacyNotice: null })).toEqual({ privacyNotice: null });
    expect(CalendarPrivacyBody.safeParse({}).success).toBe(false);
    expect(CalendarPrivacyBody.safeParse({ privacyNotice: '' }).success).toBe(false);
    expect(CalendarPrivacyBody.safeParse({ privacyNotice: 'A', name: 'B' }).success).toBe(false);
  });
});
