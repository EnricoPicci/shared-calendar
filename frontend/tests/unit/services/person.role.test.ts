import { roleOf } from '../../../src/services/person.role';

// The role the screens are drawn for, from the answer of GET /me.

describe('roleOf', () => {
  it('a super-user, who is in no calendar: the Administrator\'s', () => {
    expect(roleOf({ superuser: true, calendars: [] })).toBe('admin');
  });

  it('a person in calendars: the role in the first one', () => {
    const studio = { calendarId: 'calendar-1', name: 'Studio' };
    const other = { calendarId: 'calendar-2', name: 'Other' };
    expect(roleOf({ superuser: false, calendars: [{ ...studio, role: 'user' }, { ...other, role: 'admin' }] })).toBe('user');
    expect(roleOf({ superuser: false, calendars: [{ ...studio, role: 'admin' }, { ...other, role: 'user' }] })).toBe('admin');
  });

  it('a person in no calendar: none', () => {
    expect(roleOf({ superuser: false, calendars: [] })).toBeNull();
  });
});
