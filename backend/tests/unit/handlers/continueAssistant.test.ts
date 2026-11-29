import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler } from '../../../src/handlers/continueAssistant';
import { CALENDAR_ID, gateFake, tokenOf } from '../assistant/gate';

// The core is replaced: these tests are about what the handler makes of a request and of the
// core's answer, and about its log line.
const core = vi.hoisted(() => ({ continueExchange: vi.fn() }));
vi.mock('../../../src/assistant/exchange', () => core);

// The table the gate reads: the calendar, and alice linked to it as a User unless a test says otherwise.
const gate = gateFake();

const ROUTE = 'POST /assistant/continue';
const NOW = '2026-11-21T14:05:00.000Z';
const TEXT = 'Which slots are free next week?';
const ANSWER = 'I cannot look that up here.';

// The event as API Gateway delivers it after the authorizer allowed the request.
function eventWith(lambda: Record<string, string> | undefined, body?: string): APIGatewayProxyEventV2 {
  return { routeKey: ROUTE, requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) }, body } as unknown as APIGatewayProxyEventV2;
}
const caller = (name: string, groups: string[], body?: string) => eventWith(tokenOf(`sub-${name}`, groups), body);

const REPLY = {
  conversationId: '01JD0000000000000000000001',
  language: 'en',
  status: 'idle',
  messages: [
    { seq: 3, from: 'assistant', text: ANSWER, at: NOW },
  ],
  activity: null,
  proposal: null,
  remainingToday: 5,
};
const STEP_LOG = {
  conversationId: '01JD0000000000000000000001',
  outcome: 'text',
  steps: 2,
  model: 'claude-sonnet-5-5',
  modelMs: 2300,
  usage: { input: 100, output: 40, cacheRead: 6000, cacheWrite: 300 },
  newConversation: true,
  tools: [],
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
  core.continueExchange.mockResolvedValue({ ok: true, reply: REPLY, log: STEP_LOG });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const logLines = () => output.map((line) => JSON.parse(line) as Record<string, unknown>);
const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
// The one log line, which must hold no text of the person or of Claude.
const logLine = () => {
  expect(output).toHaveLength(1);
  expect(output[0]).not.toContain(TEXT);
  expect(output[0]).not.toContain(ANSWER);
  return logLines()[0];
};

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('continueAssistant handler (5.1, 6)', () => {
  // What the gate finds in the table decides: a super-user holds no link and converses as the
  // Administrator, and the log line says what the caller is.
  it.each([
    { is: 'user', groups: [], link: 'user', role: 'user', superuser: false },
    { is: 'admin', groups: [], link: 'admin', role: 'admin', superuser: false },
    { is: 'superuser', groups: ['superuser'], link: null, role: 'admin', superuser: true },
  ] as const)("gives the core who the gate found ($is), the request's now and its id, and answers its reply", async ({ is, groups, link, role, superuser }) => {
    if (link) gate.link('sub-alice', link);
    const response = await handler(caller('alice', [...groups]));

    expect(core.continueExchange).toHaveBeenCalledWith({ sub: 'sub-alice', role, superuser }, NOW, { requestId: 'req-1', remainingMs: null });
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    expect(body(response)).toEqual(REPLY);
    expect(logLine()).toEqual({
      timestamp: NOW,
      level: 'info',
      requestId: 'req-1',
      route: ROUTE,
      userId: 'sub-alice',
      calendarId: CALENDAR_ID,
      role: is,
      ...STEP_LOG,
      status: 200,
      durationMs: 0,
    });
  });

  it.each([undefined, '', '{ not json', JSON.stringify({ text: TEXT })])('takes no body: whatever is sent (%j) is not read', async (sent) => {
    const response = await handler(caller('alice', [], sent));
    expect(response.statusCode).toBe(200);
    expect(core.continueExchange).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['nothing_to_continue', 409, 'nothing_to_continue', 'info'],
    ['assistant_busy', 409, 'lost_the_race', 'info'],
    ['assistant_unavailable', 503, 'unavailable', 'error'],
    ['assistant_budget_reached', 503, 'budget_reached', 'error'],
  ])('answers the refusal %s with %i and logs the outcome of the step', async (refusal, status, outcome, level) => {
    core.continueExchange.mockResolvedValue({ ok: false, refusal, log: { conversationId: null, outcome, reason: 'overloaded' } });

    const response = await handler(caller('alice', []));

    expect(response.statusCode).toBe(status);
    expect(body(response)).toEqual({ error: refusal, message: expect.any(String) });
    expect(logLine()).toMatchObject({ level, userId: 'sub-alice', role: 'user', conversationId: null, outcome, reason: 'overloaded', status });
  });

  it('answers 401 without the identity of the authorizer', async () => {
    const response = await handler(eventWith(undefined));
    expect(response.statusCode).toBe(401);
    expect(core.continueExchange).not.toHaveBeenCalled();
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
    expect(core.continueExchange).not.toHaveBeenCalled();
    const line = logLine();
    expect(line).toMatchObject({ outcome: 'not_found', userId: 'sub-mallory', calendarId: CALENDAR_ID, status: 404 });
    expect(line).not.toHaveProperty('role');
  });

  it('answers 500 when the calendar cannot be read, and the core is not called', async () => {
    gate.fails();
    const response = await handler(caller('alice', []));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(core.continueExchange).not.toHaveBeenCalled();
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', userId: 'sub-alice', status: 500, reason: { message: 'DynamoDB is down' } });
  });

  it('answers 500 when the core throws, with the reason in the log and not in the answer', async () => {
    core.continueExchange.mockRejectedValue(new Error('ASSISTANT_MODEL is not set'));

    const response = await handler(caller('alice', []));

    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The assistant could not go on' });
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', status: 500, reason: { name: 'Error', message: 'ASSISTANT_MODEL is not set' } });
  });

  it('measures the whole request', async () => {
    core.continueExchange.mockImplementation(() => {
      vi.advanceTimersByTime(2500);
      return Promise.resolve({ ok: true, reply: REPLY, log: STEP_LOG });
    });
    await handler(caller('alice', []));
    expect(logLine()).toMatchObject({ durationMs: 2500 });
  });
});
