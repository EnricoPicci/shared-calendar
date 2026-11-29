import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler } from '../../../src/handlers/getConversation';
import { CALENDAR_ID, OTHER_CALENDAR_ID, gateFake, tokenOf } from '../assistant/gate';

// The core is replaced: these tests are about the handler and its log line.
const core = vi.hoisted(() => ({ showConversation: vi.fn() }));
vi.mock('../../../src/assistant/conversation', () => core);

// The table the handler reads: two calendars, and alice linked to the first as a User unless a test says otherwise.
const gate = gateFake();

const ROUTE = 'GET /assistant/conversation';
const NOW = '2026-11-21T14:05:00.000Z';
const TEXT = 'Which slots are free next week?';

function eventWith(lambda?: Record<string, string>): APIGatewayProxyEventV2 {
  return { routeKey: ROUTE, requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) } } as unknown as APIGatewayProxyEventV2;
}
const caller = (name: string, groups: string[]) => eventWith(tokenOf(`sub-${name}`, groups));

const REPLY = {
  conversationId: '01JD0000000000000000000001',
  language: 'en',
  status: 'idle',
  messages: [{ seq: 1, from: 'person', text: TEXT, at: NOW }],
  activity: null,
  proposal: null,
  remainingToday: 9,
};

let output: string[];
beforeEach(() => {
  vi.resetAllMocks();
  gate.reset();
  gate.link('sub-alice', 'user');
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  core.showConversation.mockResolvedValue({ reply: REPLY, log: { conversationId: REPLY.conversationId, outcome: 'shown' } });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
const logLine = () => {
  expect(output).toHaveLength(1);
  expect(output[0]).not.toContain(TEXT);
  return JSON.parse(output[0] as string) as Record<string, unknown>;
};

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('getConversation handler (6)', () => {
  // The person's links decide which tools they are offered: a super-user holds no link and is
  // offered the Administrator's, and the log line says what the caller is offered.
  it.each([
    { is: 'user', groups: [], link: 'user', role: 'user', superuser: false },
    { is: 'admin', groups: [], link: 'admin', role: 'admin', superuser: false },
    { is: 'superuser', groups: ['superuser'], link: null, role: 'admin', superuser: true },
  ] as const)("answers the caller's own conversation to $is, found by the token's sub", async ({ groups, link, role, superuser }) => {
    if (link) gate.link('sub-alice', link);
    const response = await handler(caller('alice', [...groups]));

    expect(core.showConversation).toHaveBeenCalledWith({ sub: 'sub-alice', role, superuser }, NOW);
    expect(response.statusCode).toBe(200);
    expect(body(response)).toEqual(REPLY);
    expect(logLine()).toEqual({
      timestamp: NOW,
      level: 'info',
      requestId: 'req-1',
      route: ROUTE,
      userId: 'sub-alice',
      superuser,
      offered: role,
      conversationId: REPLY.conversationId,
      outcome: 'shown',
      status: 200,
      durationMs: 0,
    });
  });

  it('answers 401 without the identity of the authorizer', async () => {
    expect((await handler(eventWith())).statusCode).toBe(401);
    expect(core.showConversation).not.toHaveBeenCalled();
    expect(logLine()).toMatchObject({ outcome: 'unauthorized', status: 401 });
  });

  // The route names no calendar, so nobody is refused for a calendar they lack
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1): a person who administers none is offered
  // the User's tools alone, whatever else the table holds of them.
  it.each([
    ['no calendar at all', () => undefined],
    ['an invitation as Administrator not accepted yet', () => gate.link('sub-mallory', 'admin', 'pending')],
    ['an invitation as Administrator declined', () => gate.link('sub-mallory', 'admin', 'declined')],
    ['a calendar of their own that is not there', () => (gate.link('sub-mallory', 'admin'), gate.calendarIs(null))],
    ['a calendar of their own being deleted', () => (gate.link('sub-mallory', 'admin'), gate.calendarIs('deleting'))],
    ['two calendars, a User in both', () => (gate.link('sub-mallory', 'user'), gate.link('sub-mallory', 'user', 'accepted', OTHER_CALENDAR_ID))],
  ])("serves a person with %s as one offered the User's tools alone", async (_what, given) => {
    given();
    const response = await handler(caller('mallory', []));
    expect(response.statusCode).toBe(200);
    expect(core.showConversation.mock.calls[0]?.[0]).toEqual({ sub: 'sub-mallory', role: 'user', superuser: false });
    expect(logLine()).toMatchObject({ userId: 'sub-mallory', superuser: false, offered: 'user', status: 200 });
  });

  it("offers the Administrator's tools too to a person who administers one calendar and is a User of another, and reads nothing of the table for a super-user", async () => {
    gate.link('sub-alice', 'admin', 'accepted', OTHER_CALENDAR_ID);
    await handler(caller('alice', []));
    expect(core.showConversation.mock.calls[0]?.[0]).toEqual({ sub: 'sub-alice', role: 'admin', superuser: false });
    expect(logLine()).toMatchObject({ userId: 'sub-alice', superuser: false, offered: 'admin' });
    expect(output.join('')).not.toContain(CALENDAR_ID);
    expect(output.join('')).not.toContain('Studio');

    output.length = 0;
    const before = gate.reads();
    await handler(caller('root', ['superuser']));
    expect(core.showConversation.mock.calls[1]?.[0]).toEqual({ sub: 'sub-root', role: 'admin', superuser: true });
    expect(gate.reads()).toBe(before);
  });

  it('answers 500 when the calendars cannot be read, and the core is not called', async () => {
    gate.fails();
    const response = await handler(caller('alice', []));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendars' });
    expect(core.showConversation).not.toHaveBeenCalled();
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', userId: 'sub-alice', status: 500, reason: { message: 'DynamoDB is down' } });
  });

  it('answers 500 when the conversation cannot be read', async () => {
    core.showConversation.mockRejectedValue(new Error('ASSISTANT_TABLE is not set'));
    const response = await handler(caller('alice', []));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the conversation' });
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', status: 500, reason: { message: 'ASSISTANT_TABLE is not set' } });
  });
});
