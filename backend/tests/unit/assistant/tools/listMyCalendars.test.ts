import { calendarsIn, calendarsOf, listMyCalendars, listMyCalendarsDefinition } from '../../../../src/assistant/tools/listMyCalendars';
import { cappedJson } from '../../../../src/assistant/tools/result';
import { forClaude, type RouteAnswer, type RouteHandler, type ToolCall } from '../../../../src/assistant/tools/tool';
import { handler as getMe } from '../../../../src/handlers/getMe';
import { handler as listCalendars } from '../../../../src/handlers/listCalendars';

const ADA = '00000000000000000000000000';
const BRUNO = '00000000000000000000000001';
const CLOSING = '00000000000000000000000002';
const STAMP = '2026-11-01T10:00:00.000Z';
const CONTEXT = { timeZone: 'Europe/Rome', role: 'user' as const };

// GET /me as it answers a person: the account, the calendars they hold an accepted link to, and
// the invitations that wait.
const me = (mine: { calendarId: string; name: string; role: 'admin' | 'user'; assistant?: boolean }[], invitations: unknown[] = []) => ({
  id: 'sub-alice',
  email: 'alice@example.com',
  givenName: 'Alice',
  familyName: 'Rossi',
  address: 'Via Roma 1',
  superuser: false,
  // Each calendar has the assistant unless the test says otherwise.
  calendars: mine.map((calendar) => ({ assistant: true, ...calendar })),
  invitations,
});
// GET /calendars as it answers a super-user: every calendar, with its state and its Administrator's address.
const all = {
  calendars: [
    { calendarId: ADA, name: 'Studio Ada', state: 'active', createdAt: STAMP, administrator: { email: 'admin@example.com', status: 'accepted' }, userCount: 2 },
    { calendarId: CLOSING, name: 'Studio Chiuso', state: 'deleting', createdAt: STAMP, administrator: { email: '', status: 'declined' }, userCount: 0 },
    { calendarId: BRUNO, name: 'Studio Bruno', state: 'active', createdAt: STAMP, administrator: { email: 'bruno@example.com', status: 'pending' }, userCount: 1 },
  ],
};
const result = (body: unknown) => cappedJson(listMyCalendars.toModel(body, CONTEXT));

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('list_my_calendars (11.1, K21)', () => {
  it('is a read for both roles that names no calendar and takes no input; Claude is told it gives the calendarId the other tools take', () => {
    expect(listMyCalendarsDefinition).toMatchObject({ name: 'list_my_calendars', kind: 'read', roles: ['admin', 'user'], noCalendar: true, reads: 'calendars' });
    const forUser = forClaude(listMyCalendarsDefinition, 'user');
    expect(forUser).toEqual(forClaude(listMyCalendarsDefinition, 'admin'));
    expect(forUser.input_schema).toEqual({ type: 'object', properties: {}, additionalProperties: false });
    expect(forUser.description).toContain('"calendarId"');
    expect(listMyCalendarsDefinition.input('user').safeParse({ calendarId: ADA }).success).toBe(false);
  });

  it("is the handler of GET /me for a person and of GET /calendars for a super-user, and neither request names a calendar", () => {
    expect(listMyCalendars.toHandler.handler).toBe(getMe);
    expect(listMyCalendars.toHandler.request({}, CONTEXT)).toEqual({ routeKey: 'GET /me', path: '/me' });
    expect(listMyCalendars.toHandler.forSuperuser).toEqual({ handler: listCalendars, call: { routeKey: 'GET /calendars', path: '/calendars' } });
    expect(listMyCalendars.toHandler.also).toBeUndefined();
  });

  it('a person who administers one calendar and is a User of another: both, each with its name, its identifier and the role, and nothing else', () => {
    const body = me([{ calendarId: ADA, name: 'Studio Ada', role: 'admin' }, { calendarId: BRUNO, name: 'Studio Bruno', role: 'user' }], [{ calendarId: CLOSING, name: 'Studio Invito', role: 'user', invitedAt: STAMP }]);
    expect(JSON.parse(result(body))).toEqual({
      calendars: [
        { calendarId: ADA, name: 'Studio Ada', role: 'admin' },
        { calendarId: BRUNO, name: 'Studio Bruno', role: 'user' },
      ],
    });
  });

  it('a User of one calendar, and a person with no calendar: the one, and an empty list', () => {
    expect(JSON.parse(result(me([{ calendarId: BRUNO, name: 'Studio Bruno', role: 'user' }])))).toEqual({ calendars: [{ calendarId: BRUNO, name: 'Studio Bruno', role: 'user' }] });
    expect(JSON.parse(result(me([])))).toEqual({ calendars: [] });
  });

  // Section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
  it('a calendar without the assistant (5) is listed with its name, its identifier, the role and the mark, which the others do not carry; Claude is told what the mark means', () => {
    const body = me([{ calendarId: ADA, name: 'Studio Ada', role: 'admin' }, { calendarId: BRUNO, name: 'Studio Bruno', role: 'user', assistant: false }]);
    expect(JSON.parse(result(body))).toEqual({
      calendars: [
        { calendarId: ADA, name: 'Studio Ada', role: 'admin' },
        { calendarId: BRUNO, name: 'Studio Bruno', role: 'user', assistant: false },
      ],
    });
    expect(calendarsIn(body)).toEqual([
      { calendarId: ADA, name: 'Studio Ada', role: 'admin', assistant: true },
      { calendarId: BRUNO, name: 'Studio Bruno', role: 'user', assistant: false },
    ]);
    expect(forClaude(listMyCalendarsDefinition, 'user').description).toContain('"assistant": false when the assistant is not available for that calendar: no tool reads or changes such a calendar.');
  });

  it('a super-user is not limited (5): every calendar is one the assistant works on, whatever its keys, and none carries the mark', () => {
    expect(calendarsIn(all).every((calendar) => calendar.assistant)).toBe(true);
    expect(result(all)).not.toContain('assistant');
  });

  it('a super-user: every calendar that is not being deleted, each as its Administrator', () => {
    expect(JSON.parse(result(all))).toEqual({
      calendars: [
        { calendarId: ADA, name: 'Studio Ada', role: 'admin' },
        { calendarId: BRUNO, name: 'Studio Bruno', role: 'admin' },
      ],
    });
  });

  it("gives Claude no address and no person's name, whoever asks: not the person's own, not an Administrator's, not an invitation", () => {
    const forPerson = result(me([{ calendarId: ADA, name: 'Studio Ada', role: 'admin' }], [{ calendarId: BRUNO, name: 'Studio Invito', role: 'user', invitedAt: STAMP }]));
    const forRoot = result(all);
    for (const text of [forPerson, forRoot]) {
      for (const hidden of ['@', 'example.com', 'Alice', 'Rossi', 'Via Roma', 'sub-alice', 'Invito', 'Chiuso', CLOSING, 'userCount', 'state', 'pending']) expect(text).not.toContain(hidden);
    }
  });
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe("calendarsOf: the person's calendars for one step (11.1)", () => {
  const answers = (body: unknown, status = 200) => vi.fn<(handler: RouteHandler, call: ToolCall) => Promise<RouteAnswer>>(() => Promise.resolve({ status, body }));

  it("reads nothing until asked, then the person's own route once for all the requests of the step", async () => {
    const route = answers(me([{ calendarId: BRUNO, name: 'Studio Bruno', role: 'user' }]));
    const calendars = calendarsOf(route, false);
    expect(route).not.toHaveBeenCalled();

    const [first, second] = await Promise.all([calendars(), calendars()]);
    expect(first).toEqual({ ok: true, calendars: [{ calendarId: BRUNO, name: 'Studio Bruno', role: 'user', assistant: true }] });
    expect(second).toBe(first);
    expect(await calendars()).toBe(first);
    expect(route.mock.calls).toEqual([[getMe, { routeKey: 'GET /me', path: '/me' }]]);
  });

  it("a super-user's are read through the super-user's route", async () => {
    const route = answers(all);
    expect(await calendarsOf(route, true)()).toEqual({ ok: true, calendars: calendarsIn(all) });
    expect(route.mock.calls).toEqual([[listCalendars, { routeKey: 'GET /calendars', path: '/calendars' }]]);
  });

  it('a route that refuses or fails is given as it answered, and no calendar is known', async () => {
    const gone = { error: 'user_not_found', message: 'No account with this identifier' };
    expect(await calendarsOf(answers(gone, 404), false)()).toEqual({ ok: false, answer: { status: 404, body: gone } });
    expect(await calendarsOf(answers(null, 500), true)()).toEqual({ ok: false, answer: { status: 500, body: null } });
  });
});
