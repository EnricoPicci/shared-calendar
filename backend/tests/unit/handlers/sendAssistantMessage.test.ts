import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler } from '../../../src/handlers/sendAssistantMessage';
import { CALENDAR_ID, gateFake, tokenOf } from '../assistant/gate';

// The core is replaced: these tests are about what the handler makes of a request and of the
// core's answer, and about its log line.
const core = vi.hoisted(() => ({ sendMessage: vi.fn() }));
vi.mock('../../../src/assistant/exchange', () => core);

// The table the gate reads: the calendar, and alice linked to it as a User unless a test says otherwise.
const gate = gateFake();

const ROUTE = 'POST /assistant/messages';
const NOW = '2026-11-21T14:05:00.000Z';
const TEXT = 'Which slots are free next week?';
const ANSWER = 'I cannot look that up here.';

// The event as API Gateway delivers it after the authorizer allowed the request.
function eventWith(lambda: Record<string, string> | undefined, body?: string): APIGatewayProxyEventV2 {
  return { routeKey: ROUTE, requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) }, body } as unknown as APIGatewayProxyEventV2;
}
const caller = (name: string, groups: string[], body: unknown = { text: TEXT }) =>
  eventWith(tokenOf(`sub-${name}`, groups), typeof body === 'string' ? body : JSON.stringify(body));

const REPLY = {
  conversationId: '01JD0000000000000000000001',
  language: 'en',
  status: 'idle',
  messages: [
    { seq: 1, from: 'person', text: TEXT, at: NOW },
    { seq: 3, from: 'assistant', text: ANSWER, at: NOW },
  ],
  activity: null,
  proposal: null,
  remainingToday: 5,
};
const STEP_LOG = {
  conversationId: '01JD0000000000000000000001',
  outcome: 'text',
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
  core.sendMessage.mockResolvedValue({ ok: true, reply: REPLY, log: STEP_LOG });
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
describe('sendAssistantMessage handler (6)', () => {
  // What the gate finds in the table decides: a super-user holds no link and converses as the
  // Administrator, and the log line says what the caller is.
  it.each([
    { is: 'user', groups: [], link: 'user', role: 'user', superuser: false },
    { is: 'admin', groups: [], link: 'admin', role: 'admin', superuser: false },
    { is: 'superuser', groups: ['superuser'], link: null, role: 'admin', superuser: true },
  ] as const)('gives the core who the gate found ($is), the trimmed text and the request\'s now, and answers its reply', async ({ is, groups, link, role, superuser }) => {
    if (link) gate.link('sub-alice', link);
    const response = await handler(caller('alice', [...groups], { text: `  ${TEXT}\n` }));

    expect(core.sendMessage).toHaveBeenCalledWith({ sub: 'sub-alice', role, superuser }, { text: TEXT }, NOW, { requestId: 'req-1', remainingMs: null });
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

  it.each([
    ['assistant_busy', 409, 'busy', 'info'],
    ['conversation_full', 409, 'conversation_full', 'info'],
    ['assistant_limit_reached', 429, 'daily_limit', 'info'],
    ['assistant_unavailable', 503, 'unavailable', 'error'],
    ['assistant_budget_reached', 503, 'budget_reached', 'error'],
  ])('answers the refusal %s with %i and logs the outcome of the step', async (refusal, status, outcome, level) => {
    core.sendMessage.mockResolvedValue({ ok: false, refusal, log: { conversationId: null, outcome, reason: 'overloaded' } });

    const response = await handler(caller('alice', []));

    expect(response.statusCode).toBe(status);
    expect(body(response)).toEqual({ error: refusal, message: expect.any(String) });
    expect(logLine()).toMatchObject({ level, userId: 'sub-alice', role: 'user', conversationId: null, outcome, reason: 'overloaded', status });
  });

  it('answers 401 without the identity of the authorizer', async () => {
    const response = await handler(eventWith(undefined, JSON.stringify({ text: TEXT })));
    expect(response.statusCode).toBe(401);
    expect(core.sendMessage).not.toHaveBeenCalled();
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
    expect(core.sendMessage).not.toHaveBeenCalled();
    const line = logLine();
    expect(line).toMatchObject({ outcome: 'not_found', userId: 'sub-mallory', calendarId: CALENDAR_ID, status: 404 });
    expect(line).not.toHaveProperty('role');
  });

  it('answers 500 when the calendar cannot be read, and the core is not called', async () => {
    gate.fails();
    const response = await handler(caller('alice', []));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(core.sendMessage).not.toHaveBeenCalled();
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', userId: 'sub-alice', status: 500, reason: { message: 'DynamoDB is down' } });
  });

  it.each([
    ['no body', undefined, 'invalid_json'],
    ['a body that is not JSON', '{ text', 'invalid_json'],
    ['an empty text', { text: '   ' }, 'invalid_request'],
    ['a text of 2 001 characters', { text: 'a'.repeat(2001) }, 'invalid_request'],
    ['a text that is not a string', { text: 7 }, 'invalid_request'],
    ['another field', { text: TEXT, locale: 'it' }, 'invalid_request'],
    ['a language not of the list', { text: TEXT, language: 'fr' }, 'invalid_request'],
    ['a language with a region', { text: TEXT, language: 'it-IT' }, 'invalid_request'],
  ])('answers 400 for %s and never reaches the core', async (_what, sent, code) => {
    const event = sent === undefined ? eventWith(tokenOf('sub-alice')) : caller('alice', [], sent);
    const response = await handler(event);

    expect(response.statusCode).toBe(400);
    expect(body(response).error).toBe(code);
    expect(core.sendMessage).not.toHaveBeenCalled();
    expect(logLine()).toMatchObject({ outcome: 'invalid_request', status: 400, userId: 'sub-alice' });
  });

  it('gives the core the page\'s language with the text', async () => {
    const response = await handler(caller('alice', [], { text: TEXT, language: 'it' }));

    expect(core.sendMessage).toHaveBeenCalledWith({ sub: 'sub-alice', role: 'user', superuser: false }, { text: TEXT, language: 'it' }, NOW, { requestId: 'req-1', remainingMs: null });
    expect(response.statusCode).toBe(200);
  });

  it('takes a text of exactly 2 000 characters', async () => {
    const response = await handler(caller('alice', [], { text: 'a'.repeat(2000) }));
    expect(response.statusCode).toBe(200);
  });

  it('answers 500 when the core throws, with the reason in the log and not in the answer', async () => {
    core.sendMessage.mockRejectedValue(new Error('ASSISTANT_MODEL is not set'));

    const response = await handler(caller('alice', []));

    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The assistant could not handle the message' });
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', status: 500, reason: { name: 'Error', message: 'ASSISTANT_MODEL is not set' } });
  });

  it("gives the core the time the function may still run, as Lambda's context says it", async () => {
    await handler(caller('alice', []), { getRemainingTimeInMillis: () => 12_345 } as never);
    const request = core.sendMessage.mock.calls[0]?.[3] as { requestId: string; remainingMs: () => number };
    expect(request.requestId).toBe('req-1');
    expect(request.remainingMs()).toBe(12_345);
  });

  it('measures the whole request', async () => {
    core.sendMessage.mockImplementation(() => {
      vi.advanceTimersByTime(2500);
      return Promise.resolve({ ok: true, reply: REPLY, log: STEP_LOG });
    });
    await handler(caller('alice', []));
    expect(logLine()).toMatchObject({ durationMs: 2500 });
  });
});
