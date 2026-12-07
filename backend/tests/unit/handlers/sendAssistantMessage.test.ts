import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler } from '../../../src/handlers/sendAssistantMessage';
import { CALENDAR_ID, OTHER_CALENDAR_ID, gateFake, tokenOf } from '../assistant/gate';

// The core is replaced: these tests are about what the handler makes of a request and of the
// core's answer, and about its log line.
const core = vi.hoisted(() => ({ sendMessage: vi.fn() }));
vi.mock('../../../src/assistant/exchange', () => core);

// The table the handler reads: two calendars, and alice linked to the first as a User unless a test says otherwise.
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
  // The person's links decide which tools they are offered: a super-user holds no link and is
  // offered the Administrator's, and the log line says what the caller is offered.
  it.each([
    { is: 'user', groups: [], link: 'user', role: 'user', superuser: false },
    { is: 'admin', groups: [], link: 'admin', role: 'admin', superuser: false },
    { is: 'superuser', groups: ['superuser'], link: null, role: 'admin', superuser: true },
  ] as const)('gives the core who the person is ($is), the trimmed text and the request\'s now, and answers its reply', async ({ groups, link, role, superuser }) => {
    if (link) gate.link('sub-alice', link);
    const response = await handler(caller('alice', [...groups], { text: `  ${TEXT}\n` }));

    // The calendars the person joined go to the core, which chooses who pays among them; a
    // super-user is linked to none.
    const joined = superuser ? [] : [{ calendarId: CALENDAR_ID, acceptedAt: expect.any(String), ownKey: null, globalKeyAllowed: true }];
    expect(core.sendMessage).toHaveBeenCalledWith({ sub: 'sub-alice', role, superuser }, { text: TEXT }, NOW, { requestId: 'req-1', remainingMs: null, screen: null, joined });
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    expect(body(response)).toEqual(REPLY);
    expect(logLine()).toEqual({
      timestamp: NOW,
      level: 'info',
      requestId: 'req-1',
      route: ROUTE,
      userId: 'sub-alice',
      superuser,
      offered: role,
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
    expect(logLine()).toMatchObject({ level, userId: 'sub-alice', offered: 'user', conversationId: null, outcome, reason: 'overloaded', status });
  });

  it('answers 401 without the identity of the authorizer', async () => {
    const response = await handler(eventWith(undefined, JSON.stringify({ text: TEXT })));
    expect(response.statusCode).toBe(401);
    expect(core.sendMessage).not.toHaveBeenCalled();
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
    expect(core.sendMessage.mock.calls[0]?.[0]).toEqual({ sub: 'sub-mallory', role: 'user', superuser: false });
    expect(logLine()).toMatchObject({ userId: 'sub-mallory', superuser: false, offered: 'user', status: 200 });
  });

  it("offers the Administrator's tools too to a person who administers one calendar and is a User of another, and reads nothing of the table for a super-user", async () => {
    gate.link('sub-alice', 'admin', 'accepted', OTHER_CALENDAR_ID);
    await handler(caller('alice', []));
    expect(core.sendMessage.mock.calls[0]?.[0]).toEqual({ sub: 'sub-alice', role: 'admin', superuser: false });
    expect(logLine()).toMatchObject({ userId: 'sub-alice', superuser: false, offered: 'admin' });
    expect(output.join('')).not.toContain(CALENDAR_ID);
    expect(output.join('')).not.toContain('Studio');

    output.length = 0;
    const before = gate.reads();
    await handler(caller('root', ['superuser']));
    expect(core.sendMessage.mock.calls[1]?.[0]).toEqual({ sub: 'sub-root', role: 'admin', superuser: true });
    expect(gate.reads()).toBe(before);
  });

  it('answers 500 when the calendars cannot be read, and the core is not called', async () => {
    gate.fails();
    const response = await handler(caller('alice', []));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendars' });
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

    expect(core.sendMessage).toHaveBeenCalledWith({ sub: 'sub-alice', role: 'user', superuser: false }, { text: TEXT, language: 'it' }, NOW, { requestId: 'req-1', remainingMs: null, screen: null, joined: expect.any(Array) });
    expect(response.statusCode).toBe(200);
  });

  // Test names from here to the end of the calendar on the screen: section numbers and decisions
  // are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
  it.each([
    ['a User', 'user', [], CALENDAR_ID, 'Studio Ada'],
    ['the Administrator', 'admin', [], OTHER_CALENDAR_ID, 'Studio Bruno'],
    ['a super-user, who holds no link', 'admin', ['superuser'], OTHER_CALENDAR_ID, 'Studio Bruno'],
  ] as const)("the calendar on the screen, when the person is %s of it, reaches the core with its name and the person's role in it (9.4, 11.1)", async (_what, role, groups, calendarId, name) => {
    gate.link('sub-alice', 'admin', 'accepted', OTHER_CALENDAR_ID);
    const response = await handler(caller('alice', [...groups], { text: TEXT, calendarId }));

    expect(response.statusCode).toBe(200);
    expect(core.sendMessage.mock.calls[0]?.slice(1)).toEqual([{ text: TEXT }, NOW, { requestId: 'req-1', remainingMs: null, screen: { calendarId, name, role }, joined: expect.any(Array) }]);
    // The calendar is the request's and not the conversation's: the log line says nothing of it.
    expect(output.join('')).not.toContain(calendarId);
    expect(output.join('')).not.toContain(name);
  });

  it.each([
    ['a calendar the person has no link to', () => undefined],
    ['a calendar the person is invited to and has not accepted', () => gate.link('sub-alice', 'user', 'pending', OTHER_CALENDAR_ID)],
    ['a calendar the person declined', () => gate.link('sub-alice', 'user', 'declined', OTHER_CALENDAR_ID)],
    ['a calendar of theirs being deleted', () => (gate.link('sub-alice', 'user', 'accepted', OTHER_CALENDAR_ID), gate.calendarIs('deleting', OTHER_CALENDAR_ID))],
    ['a calendar that is not there', () => gate.calendarIs(null, OTHER_CALENDAR_ID)],
  ])('%s on the screen is left out: the same answer, the same call of the core and the same log line as with none (K17, K21)', async (_what, given) => {
    given();
    const without = await handler(caller('alice', [], { text: TEXT }));
    const [plainCall] = core.sendMessage.mock.calls;
    const [plainLine] = output;

    core.sendMessage.mockClear();
    output.length = 0;
    const withIt = await handler(caller('alice', [], { text: TEXT, calendarId: OTHER_CALENDAR_ID }));

    expect(withIt).toEqual(without);
    expect(core.sendMessage.mock.calls).toEqual([plainCall]);
    expect(plainCall?.slice(1)).toEqual([{ text: TEXT }, NOW, { requestId: 'req-1', remainingMs: null, screen: null, joined: expect.any(Array) }]);
    expect(JSON.stringify(core.sendMessage.mock.calls)).not.toContain(OTHER_CALENDAR_ID);
    expect(output).toEqual([plainLine]);
  });

  it('answers 400 for a calendar on the screen that is no identifier, and never reaches the core', async () => {
    const response = await handler(caller('alice', [], { text: TEXT, calendarId: 'Studio Ada' }));
    expect(response.statusCode).toBe(400);
    expect(core.sendMessage).not.toHaveBeenCalled();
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
