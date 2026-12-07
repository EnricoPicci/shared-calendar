import { calendarLists, sameRows } from '../../../src/logic/calendars.model';
import { personOf } from '../services/fixtures';
import { useFarBrowserZone } from './zone';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';

const SCRIPT = '<script>window.hacked = true</script>';
const WORDS = PAGE_TEXTS_EN.calendars;

describe('the model of "Calendars"', () => {
  useFarBrowserZone();

  it('a calendar of a User: its name, the role in words, the way in and the leaving named after it', () => {
    expect(calendarLists(PAGE_TEXTS_EN, personOf('alice'))).toEqual({
      calendars: [{ calendarId: 'calendar-1', name: 'Studio', role: 'user', roleText: 'User', openLabel: WORDS.openLabel('Studio'), leaveLabel: WORDS.leaveLabel('Studio') }],
      invitations: [],
    });
    expect(WORDS.openLabel('Studio')).toContain('Studio');
    expect(WORDS.leaveLabel('Studio')).toContain('Studio');
  });

  it('a calendar of its Administrator offers no leaving', () => {
    const { calendars } = calendarLists(PAGE_TEXTS_EN, personOf('admin', { calendars: [{ calendarId: 'calendar-1', name: 'Studio', role: 'admin', assistant: true, assistantOwnKey: false }] }));
    expect(calendars).toMatchObject([{ role: 'admin', roleText: 'Administrator', leaveLabel: null }]);
  });

  it('an invitation that waits: the calendar, the role offered, and its two buttons named after it; the lists keep the server\'s order and hold no date', () => {
    const me = personOf('alice', {
      calendars: [
        { calendarId: 'calendar-2', name: 'Zeta', role: 'user', assistant: true, assistantOwnKey: false },
        { calendarId: 'calendar-1', name: 'Alfa', role: 'admin', assistant: true, assistantOwnKey: false },
      ],
      invitations: [
        { calendarId: 'calendar-3', name: 'Sala', role: 'user', invitedAt: '2026-11-01T10:00:00.000Z' },
        { calendarId: 'calendar-4', name: 'Aula', role: 'admin', invitedAt: '2026-11-02T10:00:00.000Z' },
      ],
    });
    const lists = calendarLists(PAGE_TEXTS_EN, me);
    expect(lists.calendars.map((row) => row.name)).toEqual(['Zeta', 'Alfa']);
    expect(lists.invitations).toEqual([
      { calendarId: 'calendar-3', name: 'Sala', roleText: 'User', acceptLabel: WORDS.acceptLabel('Sala'), declineLabel: WORDS.declineLabel('Sala'), privacyLabel: WORDS.privacyLabel('Sala') },
      { calendarId: 'calendar-4', name: 'Aula', roleText: 'Administrator', acceptLabel: WORDS.acceptLabel('Aula'), declineLabel: WORDS.declineLabel('Aula'), privacyLabel: WORDS.privacyLabel('Aula') },
    ]);
    expect(JSON.stringify(lists)).not.toContain('2026');
  });

  it('a person with nothing: two empty lists; a name with <script> is kept as text', () => {
    expect(calendarLists(PAGE_TEXTS_EN, personOf('alice', { calendars: [] }))).toEqual({ calendars: [], invitations: [] });
    expect(calendarLists(PAGE_TEXTS_EN, personOf('alice', { calendars: [{ calendarId: 'calendar-1', name: SCRIPT, role: 'user', assistant: true, assistantOwnKey: false }] })).calendars[0]!.name).toBe(SCRIPT);
  });

  it('sameRows: the same rows are the same, another name or another length is not', () => {
    const rows = () => calendarLists(PAGE_TEXTS_EN, personOf('alice')).calendars;
    expect(sameRows(rows(), rows())).toBe(true);
    expect(sameRows(rows(), [])).toBe(false);
    expect(sameRows(rows(), [{ ...rows()[0]!, name: 'Other' }])).toBe(false);
  });
});
