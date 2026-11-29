import { meDetails, meFields } from '../../../src/logic/me.model';
import { personOf } from '../services/fixtures';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

// "My details": GET /me's answer in the screen's words.

const DETAILS = { givenName: 'Alice', familyName: 'Liddell', address: 'Via Po 2\n10100 Torino' };
const ALICE = personOf('alice', DETAILS);
const BARE = personOf('root', { superuser: true, calendars: [] });

describe('the model of "My details"', () => {
  useFarBrowserZone();

  it('a person with the three details: each as it is, and the address they sign in with; the Edit dialog holds the three, never the address', () => {
    expect(meDetails(PAGE_TEXTS_EN, ALICE)).toEqual({ ...DETAILS, email: 'alice@example.com' });
    expect(meFields(ALICE)).toEqual(DETAILS);
  });

  it('a person without details yet: each one "Not set", and the Edit dialog empty', () => {
    const NOT_SET = PAGE_TEXTS_EN.profile.notSet;
    expect(meDetails(PAGE_TEXTS_EN, BARE)).toEqual({ givenName: NOT_SET, familyName: NOT_SET, email: 'root@example.com', address: NOT_SET });
    expect(NOT_SET).toBe('Not set');
    expect(meFields(BARE)).toEqual({ givenName: '', familyName: '', address: '' });
  });

  it('a text with <script> is kept as text', () => {
    expect(meDetails(PAGE_TEXTS_EN, { ...ALICE, givenName: '<script>x</script>' }).givenName).toBe('<script>x</script>');
  });
});
