import { EmailAddress, PROFILE_LIMITS, type CalendarUser } from '@shared-calendar/shared';
import { emailFor, sameRow, userName, userRows } from '../../../src/logic/users.model';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

const SCRIPT = '<script>window.hacked = true</script>';
const AT = '2026-11-01T10:00:00.000Z';
const DETAILS: { givenName: string; familyName: string; address: string | null } = { givenName: 'Anna', familyName: 'Rossi', address: 'Via Po 2\n10100 Torino' };
const accepted = (name: string, details = DETAILS): CalendarUser => ({ userId: `id-${name}`, email: `${name}@example.com`, invitedAt: AT, status: 'accepted', ...details, acceptedAt: AT });
const waiting = (name: string, status: 'pending' | 'declined' = 'pending'): CalendarUser => ({ userId: `id-${name}`, email: `${name}@example.com`, invitedAt: AT, status });
const TEXTS = PAGE_TEXTS_EN.users;

describe('the users screen\'s model', () => {
  useFarBrowserZone();

  describe('userRows', () => {
    it('a person who accepted and gave no postal address: the row shows none', () => {
      expect(userRows(TEXTS, [accepted('anna', { ...DETAILS, address: null })])[0]).toMatchObject({ name: 'Anna Rossi', address: '' });
    });

    it('a person who accepted: the name, the e-mail and the postal address, the state in words, no "Send again", and a removal that says the appointments are cancelled', () => {
      expect(userRows(TEXTS, [accepted('anna')])).toEqual([
        {
          userId: 'id-anna',
          name: 'Anna Rossi',
          email: 'anna@example.com',
          address: DETAILS.address,
          status: 'accepted',
          statusText: 'accepted',
          resendLabel: null,
          removeLabel: 'Remove Anna Rossi',
          removeQuestion: 'Remove Anna Rossi from this calendar? Their appointments still to come will be cancelled. This cannot be undone.',
        },
      ]);
    });

    it('a person whose invitation waits: the e-mail alone, "Send again", and a removal that only withdraws the invitation', () => {
      expect(userRows(TEXTS, [waiting('bob')])).toEqual([
        {
          userId: 'id-bob',
          name: '',
          email: 'bob@example.com',
          address: '',
          status: 'pending',
          statusText: 'invited',
          resendLabel: 'Send the invitation to bob@example.com again',
          removeLabel: 'Remove bob@example.com',
          removeQuestion: 'Withdraw the invitation of bob@example.com?',
        },
      ]);
    });

    it('a person who declined: the e-mail alone, the state in words, no "Send again"', () => {
      const [row] = userRows(TEXTS, [waiting('carol', 'declined')]);
      expect(row).toMatchObject({ name: '', address: '', status: 'declined', statusText: 'declined', resendLabel: null, removeQuestion: 'Withdraw the invitation of carol@example.com?' });
    });

    it('the rows keep the server\'s order, and hold nothing of a date', () => {
      const rows = userRows(TEXTS, [accepted('zoe'), waiting('alice')]);
      expect(rows.map((row) => row.email)).toEqual(['zoe@example.com', 'alice@example.com']);
      expect(JSON.stringify(rows)).not.toContain('2026');
    });

    it('no user: no row; the sentence of an empty list is a sentence', () => {
      expect(userRows(TEXTS, [])).toEqual([]);
      expect(TEXTS.noUsers).not.toBe('');
    });

    it('a name containing <script> is kept as text, as it is', () => {
      expect(userRows(TEXTS, [accepted('anna', { ...DETAILS, givenName: SCRIPT })])[0]!.name).toBe(`${SCRIPT} Rossi`);
    });
  });

  describe('userName', () => {
    it('the first and the last name of a person who accepted; the e-mail of one with no name or who has not accepted', () => {
      expect(userName(accepted('anna'))).toBe('Anna Rossi');
      expect(userName(accepted('anna', { ...DETAILS, givenName: '', familyName: '' }))).toBe('anna@example.com');
      expect(userName(accepted('anna', { ...DETAILS, givenName: '' }))).toBe('Rossi');
      expect(userName(waiting('bob'))).toBe('bob@example.com');
    });
  });

  describe('sameRow', () => {
    const [a] = userRows(TEXTS, [accepted('anna')]);
    it('the same person with the same details: the same row', () => {
      expect(sameRow(a!, userRows(TEXTS, [accepted('anna')])[0]!)).toBe(true);
    });
    it.each([
      ['another person', accepted('bob')],
      ['another first name', accepted('anna', { ...DETAILS, givenName: 'Anne' })],
      ['another address', accepted('anna', { ...DETAILS, address: 'Via Po 3' })],
      ['another e-mail', { ...accepted('anna'), email: 'a@example.com' }],
      ['another state', waiting('anna')],
    ])('%s: another row', (_name, other) => {
      expect(sameRow(a!, userRows(TEXTS, [other])[0]!)).toBe(false);
    });
  });

  it('the invitation\'s question and answer name the address', () => {
    expect(TEXTS.inviteQuestion('anna@example.com')).toBe('An invitation will be sent to anna@example.com.');
    expect(TEXTS.invitedAnswer('anna@example.com')).toBe('An invitation was sent to anna@example.com.');
  });

  describe('emailFor', () => {
    it.each([
      ['anna@example.com', 'anna@example.com'],
      [' Anna@Example.com ', 'anna@example.com'],
    ])('"%s" is accepted and sent as "%s", which the shared rule accepts too', (text, email) => {
      expect(emailFor(PAGE_TEXTS_EN.profile, text)).toEqual({ email });
      expect(EmailAddress.safeParse(email).success).toBe(true);
    });

    it.each([[''], ['   '], ['anna'], ['anna@'], [`${'a'.repeat(250)}@example.com`], [SCRIPT]])('"%s" is refused with the words of the rule, and nothing to send', (text) => {
      expect(emailFor(PAGE_TEXTS_EN.profile, text)).toEqual({ refusal: PAGE_TEXTS_EN.profile.email(PROFILE_LIMITS.emailLength) });
    });
  });
});
