import { ClosingEvent, DailyEvent, DailyStartEvent, EraserEvent, InvitationEvent, isClosingEvent, isDailyEvent, isInvitationEvent, kindFor, MailerEvent } from '../../../src/lib/mailerEvent';

// The mailer's event (docs/EMAIL_ARCHITECTURE.md section 6.1).
const CALENDAR_ID = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const MINE = { kind: 'mine', calendarId: CALENDAR_ID, sub: 'sub-alice', role: 'user', from: '2026-12-01', to: '2026-12-07', requestId: 'req-1' };
const issues = (value: unknown) => {
  const parsed = MailerEvent.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join('.'));
};

describe('MailerEvent', () => {
  it('accepts a User asking for their own and the Administrator for the calendar', () => {
    expect(issues(MINE)).toEqual([]);
    expect(issues({ ...MINE, kind: 'calendar', role: 'admin' })).toEqual([]);
  });

  it('refuses a kind that does not follow the role', () => {
    expect(issues({ ...MINE, kind: 'calendar' })).toEqual(['kind']);
    expect(issues({ ...MINE, role: 'admin' })).toEqual(['kind']);
  });

  it('refuses an event that names no calendar, or one that is no identifier of a calendar, of either kind', () => {
    for (const event of [MINE, { ...MINE, kind: 'calendar', role: 'admin' }]) {
      const without = Object.fromEntries(Object.entries(event).filter(([field]) => field !== 'calendarId'));
      expect(issues(without)).toEqual(['calendarId']);
      for (const wrong of ['', 'studio', CALENDAR_ID.toLowerCase(), `${CALENDAR_ID}0`, CALENDAR_ID.slice(1), 7, null]) expect(issues({ ...event, calendarId: wrong })).toEqual(['calendarId']);
    }
    expect(issues({ ...MINE, calendarId: '00000000000000000000000000' })).toEqual([]);
  });

  it('refuses a range the route would refuse: reversed, longer than 366 days, not dates', () => {
    expect(issues({ ...MINE, from: '2026-12-08' })).toEqual(['to']);
    expect(issues({ ...MINE, to: '2027-12-02' })).toEqual(['to']);
    expect(issues({ ...MINE, to: '2027-12-01' })).toEqual([]);
    expect(issues({ ...MINE, from: 'today' })).toEqual(['to']);
  });

  it('refuses an address, a username, or any field it does not know, a missing request id, and a role that is not the calendar\'s', () => {
    expect(issues({ ...MINE, email: 'someone@example.com' })).toEqual(['']);
    expect(issues({ ...MINE, username: 'alice' })).toEqual(['']);
    const withoutId: Partial<typeof MINE> = { ...MINE };
    delete withoutId.requestId;
    expect(issues(withoutId)).toEqual(['requestId']);
    expect(issues({ ...MINE, sub: '' })).toEqual(['sub']);
    expect(issues({ ...MINE, kind: 'calendar', role: 'superuser' })).toContain('role');
  });
});

describe('kindFor', () => {
  it('gives the Administrator the calendar and a User their own', () => {
    expect(kindFor('admin')).toBe('calendar');
    expect(kindFor('user')).toBe('mine');
  });
});

describe('DailyEvent', () => {
  it('accepts the kind and the calendar, as the starter sends it, and with a whole-minute instant', () => {
    expect(DailyEvent.safeParse({ kind: 'daily', calendarId: CALENDAR_ID }).success).toBe(true);
    expect(DailyEvent.safeParse({ kind: 'daily', calendarId: CALENDAR_ID, now: '2026-12-01T06:00:00.000Z' }).success).toBe(true);
  });

  it('refuses an event that names no calendar, or one that is no identifier of a calendar', () => {
    expect(DailyEvent.safeParse({ kind: 'daily' }).success).toBe(false);
    expect(DailyEvent.safeParse({ kind: 'daily', calendarId: 'studio' }).success).toBe(false);
  });

  it('refuses anything about a person, and a now that is not an instant', () => {
    expect(DailyEvent.safeParse({ kind: 'daily', calendarId: CALENDAR_ID, username: 'admin' }).success).toBe(false);
    expect(DailyEvent.safeParse({ kind: 'daily', calendarId: CALENDAR_ID, now: 'tomorrow' }).success).toBe(false);
  });
});

describe('DailyStartEvent', () => {
  it('accepts the kind alone, as the timer sends it, and with a whole-minute instant', () => {
    expect(DailyStartEvent.safeParse({ kind: 'daily' }).success).toBe(true);
    expect(DailyStartEvent.safeParse({ kind: 'daily', now: '2026-12-01T06:00:00.000Z' }).success).toBe(true);
  });

  it('refuses a calendar, anything about a person, another kind, and a now that is not an instant', () => {
    expect(DailyStartEvent.safeParse({ kind: 'daily', calendarId: CALENDAR_ID }).success).toBe(false);
    expect(DailyStartEvent.safeParse({ kind: 'daily', username: 'admin' }).success).toBe(false);
    expect(DailyStartEvent.safeParse({ kind: 'closing' }).success).toBe(false);
    expect(DailyStartEvent.safeParse({ kind: 'daily', now: 'tomorrow' }).success).toBe(false);
  });
});

describe('isDailyEvent', () => {
  it('is true for the kind daily only', () => {
    expect(isDailyEvent({ kind: 'daily', anything: 1 })).toBe(true);
    expect(isDailyEvent(MINE)).toBe(false);
    expect(isDailyEvent(null)).toBe(false);
    expect(isDailyEvent('daily')).toBe(false);
  });
});

// The event of the mailer's invitation (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1).
describe('InvitationEvent', () => {
  const INVITATION = { kind: 'invitation', sub: 'sub-alice', requestId: 'req-1' };

  it('accepts the kind, the identifier and the request id, and nothing else', () => {
    expect(InvitationEvent.safeParse(INVITATION).success).toBe(true);
    expect(InvitationEvent.safeParse({ ...INVITATION, email: 'someone@example.com' }).success).toBe(false);
    expect(InvitationEvent.safeParse({ ...INVITATION, calendarId: '00000000000000000000000000' }).success).toBe(false);
    expect(InvitationEvent.safeParse({ ...INVITATION, sub: '' }).success).toBe(false);
    expect(InvitationEvent.safeParse({ kind: 'invitation', sub: 'sub-alice' }).success).toBe(false);
    expect(InvitationEvent.safeParse({ ...INVITATION, kind: 'mine' }).success).toBe(false);
  });

  it('is no mail on demand, and a mail on demand is no invitation', () => {
    expect(MailerEvent.safeParse(INVITATION).success).toBe(false);
    expect(isInvitationEvent(INVITATION)).toBe(true);
    expect(isInvitationEvent({ kind: 'invitation', anything: 1 })).toBe(true);
    expect(isInvitationEvent(MINE)).toBe(false);
    expect(isInvitationEvent(null)).toBe(false);
    expect(isInvitationEvent('invitation')).toBe(false);
    expect(isDailyEvent(INVITATION)).toBe(false);
  });
});

// The closing mail's event and the eraser's (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2).
describe('ClosingEvent and EraserEvent', () => {
  const CLOSING = { kind: 'closing', calendarId: CALENDAR_ID, requestId: 'req-1' };
  const ERASE = { calendarId: CALENDAR_ID, requestId: 'req-1' };

  it('the closing event: the kind, the calendar and the request id, and nothing else', () => {
    expect(ClosingEvent.safeParse(CLOSING).success).toBe(true);
    for (const wrong of [{ ...CLOSING, calendarId: 'studio' }, { ...CLOSING, requestId: '' }, { ...CLOSING, sub: 'sub-alice' }, { kind: 'closing', requestId: 'req-1' }, { ...CLOSING, kind: 'daily' }]) {
      expect(ClosingEvent.safeParse(wrong).success).toBe(false);
    }
  });

  it('the kind alone says that an event asks for the closing mail', () => {
    expect(isClosingEvent(CLOSING)).toBe(true);
    expect(isClosingEvent({ kind: 'closing' })).toBe(true);
    for (const other of [MINE, { kind: 'daily' }, null, 'closing', undefined]) expect(isClosingEvent(other)).toBe(false);
  });

  it("the eraser's event: the calendar and the request id, and nothing else", () => {
    expect(EraserEvent.safeParse(ERASE).success).toBe(true);
    for (const wrong of [{ ...ERASE, calendarId: CALENDAR_ID.toLowerCase() }, { calendarId: CALENDAR_ID }, { ...ERASE, kind: 'closing' }, null]) expect(EraserEvent.safeParse(wrong).success).toBe(false);
  });
});
