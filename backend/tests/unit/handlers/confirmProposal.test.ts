import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { handler } from '../../../src/handlers/confirmProposal';
import { CALENDAR_ID, gateFake, tokenOf } from '../assistant/gate';

// The core is replaced: these tests are about what the handler makes of a request and of the
// core's answer, and about its log line.
const core = vi.hoisted(() => ({ confirmProposal: vi.fn() }));
vi.mock('../../../src/assistant/confirm', () => core);

// The table the gate reads: the calendar, and alice linked to it as a User unless a test says otherwise.
const gate = gateFake();

const ROUTE = 'POST /assistant/proposals/{proposalId}/confirm';
const NOW = '2026-11-21T14:05:00.000Z';
const PROPOSAL = '01JD00000000000000000PR0P1';
const NOTE = 'Bring the forms';
const SUMMARY = `Book an appointment on Tuesday 24 November 2026, from 10:00 to 11:00 (Visit). Note: "${NOTE}"`;

// The event as API Gateway delivers it after the authorizer allowed the request.
function eventWith(lambda: Record<string, string> | undefined, proposalId: string | null = PROPOSAL, body?: string): APIGatewayProxyEventV2 {
  return {
    routeKey: ROUTE,
    requestContext: { requestId: 'req-1', ...(lambda && { authorizer: { lambda } }) },
    pathParameters: proposalId === null ? undefined : { proposalId },
    body,
  } as unknown as APIGatewayProxyEventV2;
}
const caller = (name: string, groups: string[], proposalId: string | null = PROPOSAL, body?: string) =>
  eventWith(tokenOf(`sub-${name}`, groups), proposalId, body);

// What the core answers: the reply holds the proposal in the server's words, the log line must not.
const REPLY = {
  conversationId: '01JD0000000000000000000001',
  language: 'en',
  status: 'idle',
  messages: [{ seq: 8, from: 'assistant', text: 'Done.', at: NOW }],
  activity: null,
  proposal: { proposalId: PROPOSAL, question: 'Shall I?', confirmLabel: 'Confirm', declineLabel: "Don't", actions: [{ summary: SUMMARY, outcome: 'done', error: null }] },
  remainingToday: 5,
};
const CORE_LOG = { conversationId: '01JD0000000000000000000001', outcome: 'text', proposalId: PROPOSAL, changes: [{ name: 'book_appointment', status: 201, ms: 40 }] };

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
  core.confirmProposal.mockResolvedValue({ ok: true, reply: REPLY, log: CORE_LOG });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const body = (response: Awaited<ReturnType<typeof handler>>) => JSON.parse(response.body ?? '') as Record<string, unknown>;
// The one log line, which must hold nothing of the proposal's wording, the note among it.
const logLine = () => {
  expect(output).toHaveLength(1);
  for (const text of [NOTE, 'Visit', 'Tuesday', 'Done.', 'Shall I?']) expect(output[0]).not.toContain(text);
  return JSON.parse(output[0] ?? '') as Record<string, unknown>;
};

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('confirmProposal handler (5.5, 6)', () => {
  // What the gate finds in the table decides: a super-user holds no link and converses as the
  // Administrator, and the log line says what the caller is.
  it.each([
    { is: 'user', groups: [], link: 'user', role: 'user', superuser: false },
    { is: 'admin', groups: [], link: 'admin', role: 'admin', superuser: false },
    { is: 'superuser', groups: ['superuser'], link: null, role: 'admin', superuser: true },
  ] as const)("gives the core who the gate found ($is), the proposal's id and the request's now, and answers its reply", async ({ is, groups, link, role, superuser }) => {
    if (link) gate.link('sub-alice', link);
    const response = await handler(caller('alice', [...groups]));

    expect(core.confirmProposal).toHaveBeenCalledWith({ sub: 'sub-alice', role, superuser }, PROPOSAL, NOW, { requestId: 'req-1', remainingMs: null });
    expect(response.statusCode).toBe(200);
    expect(response.headers).toEqual({ 'content-type': 'application/json' });
    expect(body(response)).toEqual(REPLY);
    expect(logLine()).toEqual({ timestamp: NOW, level: 'info', requestId: 'req-1', route: ROUTE, userId: 'sub-alice', calendarId: CALENDAR_ID, role: is, ...CORE_LOG, status: 200, durationMs: 0 });
  });

  it('tells the core how long the function may still run, so that the closing words can be left to `continue`', async () => {
    await handler(caller('alice', []), { getRemainingTimeInMillis: () => 12_345 } as Context);
    const request = core.confirmProposal.mock.calls[0]?.[3] as { requestId: string; remainingMs: () => number };
    expect(request.requestId).toBe('req-1');
    expect(request.remainingMs()).toBe(12_345);
  });

  it.each([undefined, '', '{ not json', JSON.stringify({ confirm: true, note: NOTE })])('takes no body: whatever is sent (%j) is not read', async (sent) => {
    const response = await handler(caller('alice', [], PROPOSAL, sent));
    expect(response.statusCode).toBe(200);
    expect(core.confirmProposal).toHaveBeenCalledTimes(1);
  });

  it.each([null, '', 'yes', '01jd00000000000000000pr0p1', `${PROPOSAL}0`, '../conversation'])('answers 400 invalid_request to a proposal id that is not a ULID (%j), and the core is not called', async (proposalId) => {
    const response = await handler(eventWith(tokenOf('sub-alice'), proposalId));
    expect(response.statusCode).toBe(400);
    expect(body(response)).toEqual({ error: 'invalid_request', message: 'Invalid input: proposalId' });
    expect(core.confirmProposal).not.toHaveBeenCalled();
    expect(logLine()).toMatchObject({ outcome: 'invalid_request', userId: 'sub-alice', role: 'user', status: 400 });
  });

  it.each([
    ['proposal_not_found', 404, 'proposal_not_found', 'info'],
    ['assistant_busy', 409, 'outcome_not_saved', 'info'],
    ['assistant_unavailable', 503, 'unavailable', 'error'],
    ['assistant_budget_reached', 503, 'budget_reached', 'error'],
  ])('answers the refusal %s with %i and logs the outcome', async (refusal, status, outcome, level) => {
    core.confirmProposal.mockResolvedValue({ ok: false, refusal, log: { conversationId: null, outcome, proposalId: PROPOSAL } });

    const response = await handler(caller('alice', []));

    expect(response.statusCode).toBe(status);
    expect(body(response)).toEqual({ error: refusal, message: expect.any(String) });
    expect(logLine()).toMatchObject({ level, userId: 'sub-alice', role: 'user', conversationId: null, outcome, proposalId: PROPOSAL, status });
  });

  it('answers 401 without the identity of the authorizer', async () => {
    const response = await handler(eventWith(undefined));
    expect(response.statusCode).toBe(401);
    expect(core.confirmProposal).not.toHaveBeenCalled();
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
  ])('answers 404 calendar_not_found to a person with %s, before anything else of the request is looked at, and the core is not called', async (_what, given) => {
    given();
    const response = await handler(caller('mallory', [], 'not-a-ulid'));
    expect(response.statusCode).toBe(404);
    expect(body(response)).toEqual({ error: 'calendar_not_found', message: 'No calendar with this identifier' });
    expect(core.confirmProposal).not.toHaveBeenCalled();
    const line = logLine();
    expect(line).toMatchObject({ outcome: 'not_found', userId: 'sub-mallory', calendarId: CALENDAR_ID, status: 404 });
    expect(line).not.toHaveProperty('role');
  });

  it('answers 500 when the calendar cannot be read, and the core is not called', async () => {
    gate.fails();
    const response = await handler(caller('alice', [], 'not-a-ulid'));
    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'Could not read the calendar' });
    expect(core.confirmProposal).not.toHaveBeenCalled();
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', userId: 'sub-alice', status: 500, reason: { message: 'DynamoDB is down' } });
  });

  it('answers 500 when the core throws, with the reason in the log and not in the answer', async () => {
    core.confirmProposal.mockRejectedValue(new Error('ASSISTANT_TABLE is not set'));

    const response = await handler(caller('alice', []));

    expect(response.statusCode).toBe(500);
    expect(body(response)).toEqual({ error: 'internal_error', message: 'The assistant could not confirm' });
    expect(logLine()).toMatchObject({ level: 'error', outcome: 'error', status: 500, reason: { name: 'Error', message: 'ASSISTANT_TABLE is not set' } });
  });
});
