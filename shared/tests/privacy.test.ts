import { PRIVACY_HASH, privacyAddress } from '../src/privacy';

describe('the privacy notice\'s address', () => {
  it('is the page\'s address followed by #/privacy', () => {
    expect(PRIVACY_HASH).toBe('#/privacy');
    expect(privacyAddress('https://calendar.example.com')).toBe('https://calendar.example.com#/privacy');
    expect(privacyAddress('https://calendar.example.com/')).toBe('https://calendar.example.com/#/privacy');
  });
});
