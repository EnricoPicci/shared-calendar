import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler } from '../../../src/handlers/getConversation';
import { CALENDAR_ID, gateFake, tokenOf } from '../assistant/gate';

// The core is replaced: these tests are about the handler and its log line.
const core = vi.hoisted(() => ({ showConversation: vi.fn() }));
vi.mock('../../../src/assistant/conversation', () => core);

// The table the gate reads: the calendar, and alice linked to it as a User unless a test says otherwise.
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
  // What the gate finds in the table decides: a super-user holds no link and converses as the
  // Administrator, and the log line says what the caller is.
  it.each([
    { is: 'user', groups: [], link: 'user', role: 'user', superuser: false },
    { is: 'admin', groups: [], link: 'admin', role: 'admin', superuser: false },
    { is: 'superuser', groups: ['superuser'], link: null, role: 'admin', superuser: true },
  ] as const)("answers the caller's own conversation to $is, found by the token's sub", async ({ is, groups, link, role, superuser }) => {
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
      calendarId: CALENDAR_ID,
      role: is,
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

  // A calendar that is not the caller's is answered as one that does not exist
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md decision K17).
  it.each([
    ['no link to the calendar', () => undefined],
    ['an invitation not accepted yet', () => gate.link('sub-mallory', 'user', 'pending')],
    ['an invitation declined', () => gate.link('sub-mallory', 'admin', 'declined')],
    ['a calendar that is not there', () => gate.calendarIs(null)],
    ['a calendar being deleted', () => gate.calendarIs('deleting')],
  ])('answers 404 calendar_not_found to a person with %s, and the core is not called', async (_what, given) => {
    given();
    const response = await handler(caller('mallory', []));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(core.showConversation).not.toHaveBeenCalled();
    const line = logLine();
    expect(line).toMatchObject({ outcome: 'not_found', userId: 'sub-mallory', calendarId: CALENDAR_ID, status: 404 });
    expect(line).not.toHaveProperty('role');
  });

  it('answers 500 when the calendar cannot be read, and the core is not called', async () => {
    gate.fails();
    const response = await handler(caller('alice', []));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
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
