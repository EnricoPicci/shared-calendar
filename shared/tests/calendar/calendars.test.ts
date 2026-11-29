import {
  ACCESS_ROLES,
  CALENDAR_STATES,
  CALENDARS_LIMITS,
  CalendarId,
  CalendarIdParam,
  CalendarName,
  calendarNameKey,
  calendarRole,
  CreateCalendarBody,
  DeleteCalendarBody,
  InviteUserBody,
  LINK_ROLES,
  LINK_STATES,
  RenameCalendarBody,
} from '../../src/index';

const ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

// Calendars and links (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 3, 7.1 and 9.1 to 9.3).
describe('the words of a link and of a calendar', () => {
  it('a link has two roles and three states; a caller is one of three on a calendar, the super-user first', () => {
    expect(LINK_ROLES).toEqual(['admin', 'user']);
    expect(LINK_STATES).toEqual(['pending', 'accepted', 'declined']);
    expect(ACCESS_ROLES).toEqual(['superuser', 'admin', 'user']);
    expect(CALENDAR_STATES).toEqual(['active', 'deleting']);
  });

  it('calendarRole: the calendar\'s rules check a super-user as its Administrator, and the two roles of a link as they are', () => {
    expect(ACCESS_ROLES.map((role) => [role, calendarRole(role)])).toEqual([
      ['superuser', 'admin'],
      ['admin', 'admin'],
      ['user', 'user'],
    ]);
  });

  it('a calendar sends at most 20 invitations a day', () => {
    expect(CALENDARS_LIMITS.invitationsPerDay).toBe(20);
  });
});

describe('CalendarId and CalendarIdParam', () => {
  it('a calendar is named by a ULID', () => {
    expect(CalendarId.safeParse(ID).success).toBe(true);
    expect(CalendarIdParam.safeParse({ calendarId: ID }).success).toBe(true);
  });

  it.each([
    ['a name', { calendarId: 'Studio Rossi' }],
    ['lower case', { calendarId: ID.toLowerCase() }],
    ['nothing', {}],
    ['another field beside it', { calendarId: ID, userId: 'x' }],
  ])('rejects %s', (_case, path) => {
    expect(CalendarIdParam.safeParse(path).success).toBe(false);
  });
});

describe('CalendarName', () => {
  it('trims, and takes 1 to 60 characters', () => {
    expect(CalendarName.parse('  Studio Rossi ')).toBe('Studio Rossi');
    expect(CalendarName.safeParse('x'.repeat(CALENDARS_LIMITS.nameLength)).success).toBe(true);
    expect(CalendarName.safeParse('x'.repeat(CALENDARS_LIMITS.nameLength + 1)).success).toBe(false);
  });

  it.each([
    ['nothing', ''],
    ['blanks alone', '   '],
    ['two lines', 'Studio\nRossi'],
    ['a tab', 'Studio\tRossi'],
    ['a number', 12],
  ])('rejects %s', (_case, name) => {
    expect(CalendarName.safeParse(name).success).toBe(false);
  });

  it('two names that differ by case alone have one key', () => {
    expect(calendarNameKey('Studio ROSSI')).toBe(calendarNameKey('studio rossi'));
    expect(calendarNameKey('Studio Rossi')).not.toBe(calendarNameKey('Studio Bianchi'));
  });
});

describe('the bodies of the calendars and of their Users', () => {
  it('a new calendar is a name and its Administrator\'s address, lower-cased', () => {
    expect(CreateCalendarBody.parse({ name: ' Studio Rossi ', administratorEmail: ' Ada@Example.COM ' })).toEqual({ name: 'Studio Rossi', administratorEmail: 'ada@example.com' });
  });

  it.each([
    ['no name', { administratorEmail: 'ada@example.com' }],
    ['no address', { name: 'Studio Rossi' }],
    ['what is not an address', { name: 'Studio Rossi', administratorEmail: 'ada' }],
    ['a field too many', { name: 'Studio Rossi', administratorEmail: 'ada@example.com', role: 'admin' }],
  ])('a new calendar with %s is refused', (_case, body) => {
    expect(CreateCalendarBody.safeParse(body).success).toBe(false);
  });

  it.each([
    ['a rename', RenameCalendarBody],
    ['a deletion', DeleteCalendarBody],
  ])('%s takes the name and nothing else', (_case, schema) => {
    expect(schema.parse({ name: ' Studio Rossi ' })).toEqual({ name: 'Studio Rossi' });
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse({ name: '' }).success).toBe(false);
    expect(schema.safeParse({ name: 'Studio Rossi', force: true }).success).toBe(false);
  });

  it('an invitation is an e-mail address and nothing else: no name, no role, no password', () => {
    expect(InviteUserBody.parse({ email: 'Grace@Example.com' })).toEqual({ email: 'grace@example.com' });
    expect(InviteUserBody.safeParse({}).success).toBe(false);
    expect(InviteUserBody.safeParse({ email: 'grace' }).success).toBe(false);
    for (const extra of [{ givenName: 'Grace' }, { role: 'admin' }, { password: 'x' }, { userId: 'x' }]) {
      expect(InviteUserBody.safeParse({ email: 'grace@example.com', ...extra }).success).toBe(false);
    }
  });
});
