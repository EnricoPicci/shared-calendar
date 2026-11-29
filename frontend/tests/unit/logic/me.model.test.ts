import { meDetails, meFields } from '../../../src/logic/me.model';
import { personOf } from '../services/fixtures';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// "My details": GET /me's answer in the screen's words.

const DETAILS = { givenName: 'Alice', familyName: 'Liddell', address: 'Via Po 2\n10100 Torino' };
const ALICE = personOf('alice', DETAILS);
const BARE_ADMIN = personOf('admin');

describe('the model of "My details"', () => {
  useFarBrowserZone();

  it('a User with the three details: each as it is, the address they sign in with, the role in words', () => {
    expect(meDetails(PAGE_TEXTS_EN, ALICE, 'user')).toEqual({ ...DETAILS, email: 'alice@example.com', role: 'User' });
    expect(meFields(ALICE)).toEqual({ ...DETAILS, email: 'alice@example.com' });
  });

  it('an Administrator without details yet: each one "Not set", and the Edit dialog empty but for the address', () => {
    const NOT_SET = PAGE_TEXTS_EN.profile.notSet;
    expect(meDetails(PAGE_TEXTS_EN, BARE_ADMIN, 'admin')).toEqual({ role: 'Administrator', givenName: NOT_SET, familyName: NOT_SET, email: 'admin@example.com', address: NOT_SET });
    expect(NOT_SET).toBe('Not set');
    expect(meFields(BARE_ADMIN)).toEqual({ givenName: '', familyName: '', email: 'admin@example.com', address: '' });
  });

  it('a text with <script> is kept as text', () => {
    expect(meDetails(PAGE_TEXTS_EN, { ...ALICE, givenName: '<script>x</script>' }, 'user').givenName).toBe('<script>x</script>');
  });
});
