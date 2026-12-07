import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { assistantTexts, Ulid } from '@shared-calendar/shared';
import { mockClient } from 'aws-sdk-client-mock';
import { z } from 'zod';
import { enterCalendar } from '../../../../src/lib/access';
import { getClaims } from '../../../../src/lib/auth';
import type { ToolCaller } from '../../../../src/assistant/tools/event';
import type { Calendars, KnownCalendar } from '../../../../src/assistant/tools/listMyCalendars';
import { ASSISTANT_OFF, CALENDAR_NOT_FOUND, proposeChange, runRead } from '../../../../src/assistant/tools/run';
import type { ChangeTool, ReadTool, Tool } from '../../../../src/assistant/tools/tool';
import recorded from './recorded/routes.json';

const NOW = '2026-11-21T14:05:00.000Z';
const ALICE: ToolCaller = { sub: 'sub-alice', role: 'user', superuser: false, requestId: 'req-7' };
const ADMIN: ToolCaller = { sub: 'sub-admin', role: 'admin', superuser: false, requestId: 'req-8' };
const CONTEXT = { timeZone: 'Europe/Rome' };
// The stand-ins of the first tests are about no calendar: the person's calendars are never read.
const NEVER: Calendars = () => Promise.reject(new Error('the calendars were read'));

// Stand-ins for tools: the handler is a mock, so no route runs.
const handler = vi.fn();
const fake = (name: string, over: Partial<Tool['definition']> = {}): ReadTool => ({
  definition: {
    name,
    description: 'A tool of the test.',
    kind: 'read',
    roles: ['admin', 'user'],
    noCalendar: true,
    input: () => z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
    reads: 'calendar',
    ...over,
  },
  toHandler: { handler, request: (input) => ({ routeKey: 'GET /calendar', path: '/calendar', query: input as Record<string, string> }) },
  toModel: (body) => ({ fields: { got: body } }),
});
const TOOLS = [fake('look'), fake('look_at_everyone', { roles: ['admin'], reads: 'appointments' }), fake('book', { kind: 'change' })];
const ask = (name: string, input: unknown = { from: '2026-11-23' }) => ({ id: 'toolu_1', name, input });
const answer = (statusCode: number, body: unknown) => ({ statusCode, body: typeof body === 'string' ? body : JSON.stringify(body) });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  handler.mockResolvedValue(answer(200, { days: 7 }));
});
afterEach(() => vi.useRealTimers());

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('runRead (7.4, 8.1)', () => {
  it("calls the route's handler with the person's identity and the request's id, and gives its answer as the result", async () => {
    handler.mockImplementation(() => {
      vi.advanceTimersByTime(35);
      return Promise.resolve(answer(200, { days: 7 }));
    });

    const outcome = await runRead(ask('look'), TOOLS, ALICE, CONTEXT, NOW, NEVER);

    expect(handler).toHaveBeenCalledTimes(1);
    const event = handler.mock.calls[0]?.[0];
    expect(getClaims(event)).toEqual({ ok: true, value: { sub: 'sub-alice', groups: [] } });
    expect(event).toMatchObject({ routeKey: 'GET /calendar', queryStringParameters: { from: '2026-11-23' }, requestContext: { requestId: 'req-7' } });
    expect(outcome).toEqual({
      result: { type: 'tool_result', tool_use_id: 'toolu_1', content: '{"got":{"days":7}}' },
      log: { name: 'look', status: 200, ms: 35 },
      reads: 'calendar',
    });
  });

  it('a tool that does not exist: an error result that names the tools of the role, no handler called, no made-up name in the log', async () => {
    const outcome = await runRead(ask('delete_everything'), TOOLS, ALICE, CONTEXT, NOW, NEVER);

    expect(handler).not.toHaveBeenCalled();
    expect(outcome.result).toEqual({
      type: 'tool_result',
      tool_use_id: 'toolu_1',
      content: JSON.stringify({ error: 'unknown_tool', message: 'There is no tool with this name. The tools are: look, book.' }),
      is_error: true,
    });
    expect(outcome.log).toEqual({ name: null, notRun: 'unknown_tool' });
    expect(outcome.reads).toBeNull();
  });

  it("a tool of the Administrator asked for a User: the very result of a tool that does not exist, which does not confirm the name, and no handler called", async () => {
    const outcome = await runRead(ask('look_at_everyone'), TOOLS, ALICE, CONTEXT, NOW, NEVER);

    expect(handler).not.toHaveBeenCalled();
    expect(outcome.result).toEqual((await runRead(ask('delete_everything'), TOOLS, ALICE, CONTEXT, NOW, NEVER)).result);
    expect(JSON.parse(outcome.result.content)).toEqual({ error: 'unknown_tool', message: 'There is no tool with this name. The tools are: look, book.' });
    expect(outcome.result.is_error).toBe(true);
    expect(outcome.log).toEqual({ name: 'look_at_everyone', notRun: 'not_offered' });

    const forAdmin = await runRead(ask('look_at_everyone'), TOOLS, ADMIN, CONTEXT, NOW, NEVER);
    expect(forAdmin.log).toMatchObject({ name: 'look_at_everyone', status: 200 });
    expect(forAdmin.reads).toBe('appointments');
  });

  it('a tool that changes the calendar is never run as a read', async () => {
    const outcome = await runRead(ask('book'), TOOLS, ALICE, CONTEXT, NOW, NEVER);
    expect(handler).not.toHaveBeenCalled();
    expect(outcome.result.is_error).toBe(true);
    expect(outcome.log).toEqual({ name: 'book', notRun: 'not_a_read' });
  });

  it.each([
    [{ from: 'next Monday' }, 'from: '],
    [{ from: '2026-11-23', username: 'bob' }, 'the input: '],
    [null, 'the input: '],
  ])('an input the schema refuses (%j): an error result that says what is wrong and what is expected, no handler called', async (input, where) => {
    const outcome = await runRead(ask('look', input), TOOLS, ALICE, CONTEXT, NOW, NEVER);

    expect(handler).not.toHaveBeenCalled();
    const said = JSON.parse(outcome.result.content) as { error: string; message: string };
    expect(said.error).toBe('invalid_input');
    expect(said.message).toContain(where);
    expect(said.message).toContain('"additionalProperties":false');
    expect(outcome.result.is_error).toBe(true);
    expect(outcome.log).toEqual({ name: 'look', notRun: 'invalid_input' });
  });

  it("a refusal of the route is a result: its code and its message, marked as an error", async () => {
    for (const refusal of [recorded.refusals.calendar, recorded.refusals.appointments]) {
      handler.mockResolvedValue(answer(refusal.status, refusal.body));
      const outcome = await runRead(ask('look'), TOOLS, ALICE, CONTEXT, NOW, NEVER);
      expect(outcome.result).toEqual({ type: 'tool_result', tool_use_id: 'toolu_1', content: JSON.stringify(refusal.body), is_error: true });
      expect(outcome.log).toEqual({ name: 'look', status: refusal.status, ms: 0 });
      expect(outcome.reads).toBe('calendar');
    }
  });

  it('gives of a refusal the code and the message only', async () => {
    handler.mockResolvedValue(answer(409, { error: 'slot_taken', message: 'Taken', conflicts: [{ username: 'bob' }] }));
    const outcome = await runRead(ask('look'), TOOLS, ALICE, CONTEXT, NOW, NEVER);
    expect(outcome.result.content).toBe('{"error":"slot_taken","message":"Taken"}');
  });

  it.each([
    ['answers 500 without a body', () => Promise.resolve({ statusCode: 500 }), 500],
    ['answers a body that is not JSON', () => Promise.resolve(answer(502, '<html>')), 502],
    ['answers no status at all', () => Promise.resolve({}), 500],
    ['throws', () => Promise.reject(new Error('the table is gone')), 500],
  ])('a route that %s is told to Claude as a failure, with nothing of what went wrong', async (_what, behaviour, status) => {
    handler.mockImplementation(behaviour);
    const outcome = await runRead(ask('look'), TOOLS, ALICE, CONTEXT, NOW, NEVER);
    expect(outcome.result).toEqual({
      type: 'tool_result',
      tool_use_id: 'toolu_1',
      content: '{"error":"internal_error","message":"The calendar could not be read."}',
      is_error: true,
    });
    expect(outcome.log).toMatchObject({ name: 'look', status });
  });

  // A tool whose result needs a second route: the first gives ids, the second their names.
  const second = vi.fn();
  const both: ReadTool = {
    definition: fake('look_with_names').definition,
    toHandler: { handler, request: () => ({ routeKey: 'GET /things', path: '/things' }), also: { handler: second, request: () => ({ routeKey: 'GET /names', path: '/names' }) } },
    toModel: (body, _context, also) => ({ fields: { got: body, names: also } }),
  };

  it("a tool that needs a second route calls it after the first, with the same identity, and gives both answers to the result", async () => {
    second.mockResolvedValue(answer(200, { names: 2 }));
    const outcome = await runRead(ask('look_with_names'), [both], ADMIN, CONTEXT, NOW, NEVER);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    const event = second.mock.calls[0]?.[0];
    expect(getClaims(event)).toEqual({ ok: true, value: { sub: 'sub-admin', groups: [] } });
    expect(event).toMatchObject({ routeKey: 'GET /names', requestContext: { requestId: 'req-8' } });
    expect(outcome.result.content).toBe('{"got":{"days":7},"names":{"names":2}}');
    expect(outcome.log).toEqual({ name: 'look_with_names', status: 200, ms: 0 });
  });

  it('the second route is not asked when the first refused, and its own refusal is the result', async () => {
    handler.mockResolvedValue(answer(409, { error: 'slot_taken', message: 'Taken' }));
    const refused = await runRead(ask('look_with_names'), [both], ADMIN, CONTEXT, NOW, NEVER);
    expect(second).not.toHaveBeenCalled();
    expect(refused.result.content).toBe('{"error":"slot_taken","message":"Taken"}');

    handler.mockResolvedValue(answer(200, { days: 7 }));
    second.mockResolvedValue(answer(500, { error: 'internal_error', message: 'Could not read the types' }));
    const failed = await runRead(ask('look_with_names'), [both], ADMIN, CONTEXT, NOW, NEVER);
    expect(failed.result).toMatchObject({ content: '{"error":"internal_error","message":"Could not read the types"}', is_error: true });
    expect(failed.log).toEqual({ name: 'look_with_names', status: 500, ms: 0 });
  });
});

// The calendars of the next tests. Ada's and Bruno's exist; the third exists nowhere. `MIXED` is
// the Administrator of Ada's and a User of Bruno's.
const ADA = '01JD0000000000000000000CA1';
const BRUNO = '01JD0000000000000000000CA2';
const NOWHERE = '01JD0000000000000000000CA9';
const known = (...calendars: KnownCalendar[]) => {
  const read = vi.fn(() => Promise.resolve({ ok: true as const, calendars }));
  return read satisfies Calendars;
};
const ADAS = { calendarId: ADA, name: 'Studio Ada', role: 'admin' as const, assistant: true };
const BRUNOS = { calendarId: BRUNO, name: 'Studio Bruno', role: 'user' as const, assistant: true };

// Stand-ins for the tools of a calendar: a read of both roles, a read of the Administrator alone,
// and a change of the Administrator alone. The Administrator's input of the first takes one field more.
const UserInput = z.object({ calendarId: Ulid, from: z.string() }).strict();
const AdminInput = z.object({ calendarId: Ulid, from: z.string(), userId: z.string().optional() }).strict();
const view: ReadTool = {
  definition: { name: 'view', description: 'A read of the test.', kind: 'read', roles: ['admin', 'user'], input: (role) => (role === 'admin' ? AdminInput : UserInput), reads: 'calendar' },
  toHandler: { handler, request: (input, context) => ({ routeKey: 'GET /view', path: `/calendars/${(input as { calendarId: string }).calendarId}/view`, query: { as: context.role } }) },
  toModel: (body, context) => ({ fields: { got: body, as: context.role } }),
};
const people: ReadTool = { ...view, definition: { ...view.definition, name: 'people', roles: ['admin'], input: () => UserInput, reads: 'users' } };
const factsHandler = vi.fn();
const close: ChangeTool = {
  definition: { name: 'close', description: 'A change of the test.', kind: 'change', roles: ['admin'], input: () => UserInput, reads: 'calendar' },
  confirmation: {
    read: async (input, _context, route) => {
      const { calendarId, from } = input as { calendarId: string; from: string };
      const read = await route(factsHandler, { routeKey: 'GET /facts', path: `/calendars/${calendarId}/facts` });
      if (read.status !== 200) return { ok: false, ...(read.body as { error: string; message: string }) };
      return { ok: true, call: { routeKey: 'PUT /day', path: `/calendars/${calendarId}/day` }, subjects: [`day ${from}`], place: { slot: `slot ${from}`, left: 1, who: '', overbook: false }, facts: from };
    },
    summary: (texts, facts) => `${texts.confirmLabel} ${String(facts)}.`,
  },
  toModel: () => ({ fields: {} }),
};
const book: ChangeTool = { ...close, definition: { ...close.definition, name: 'book', roles: ['admin', 'user'] } };
const OF_CALENDARS: Tool[] = [view, people, close as Tool, book as Tool];
const MIXED: ToolCaller = { sub: 'sub-mixed', role: 'admin', superuser: false, requestId: 'req-9' };
const UNKNOWN_FOR_MIXED = { error: 'unknown_tool', message: 'There is no tool with this name. The tools are: view, people, close, book.' };
const EN = assistantTexts('en');
const IT = assistantTexts('it');

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('a request names its calendar (11.1)', () => {
  it("runs the route for the calendar named, with the role the person has in that calendar: a User's tool on both of a mixed person's calendars", async () => {
    const calendars = known(ADAS, BRUNOS);
    const inAda = await runRead(ask('view', { calendarId: ADA, from: 'x', userId: 'u' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    const inBruno = await runRead(ask('view', { calendarId: BRUNO, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);

    expect(JSON.parse(inAda.result.content)).toEqual({ got: { days: 7 }, as: 'admin' });
    expect(JSON.parse(inBruno.result.content)).toEqual({ got: { days: 7 }, as: 'user' });
    expect(handler.mock.calls.map(([event]) => [event.rawPath, event.queryStringParameters])).toEqual([
      [`/calendars/${ADA}/view`, { as: 'admin' }],
      [`/calendars/${BRUNO}/view`, { as: 'user' }],
    ]);
    // The identity is the person's own, whatever the calendar: the handler asks its own gate.
    for (const [event] of handler.mock.calls) expect(getClaims(event)).toEqual({ ok: true, value: { sub: 'sub-mixed', groups: [] } });
  });

  it("the input is checked with the schema of the person's role in the calendar named, not with the one Claude was given", async () => {
    const outcome = await runRead(ask('view', { calendarId: BRUNO, from: 'x', userId: 'u' }), OF_CALENDARS, MIXED, CONTEXT, NOW, known(ADAS, BRUNOS));
    expect(handler).not.toHaveBeenCalled();
    const said = JSON.parse(outcome.result.content) as { error: string; message: string };
    expect(said.error).toBe('invalid_input');
    expect(said.message).toContain('Unrecognized key: "userId"');
    expect(said.message).not.toContain('"userId":{');
    expect(outcome.log).toEqual({ name: 'view', notRun: 'invalid_input' });
  });

  it("a calendar that is not the person's is answered as one that does not exist, word for word as the gate answers, with nothing of the calendar, and no handler is called", async () => {
    const alice = known(BRUNOS);
    const notHers = await runRead(ask('view', { calendarId: ADA, from: 'x' }), OF_CALENDARS, ALICE, CONTEXT, NOW, alice);
    const nowhere = await runRead(ask('view', { calendarId: NOWHERE, from: 'x' }), OF_CALENDARS, ALICE, CONTEXT, NOW, alice);

    expect(handler).not.toHaveBeenCalled();
    expect(notHers.result).toEqual(nowhere.result);
    expect(notHers.result).toEqual({ type: 'tool_result', tool_use_id: 'toolu_1', content: '{"error":"calendar_not_found","message":"No calendar with this identifier"}', is_error: true });
    expect(notHers.result.content).not.toContain(ADA);
    expect(notHers.result.content).not.toContain('Studio');
    expect(notHers.log).toEqual({ name: 'view', notRun: 'calendar_not_found' });
    expect(notHers.reads).toBeNull();

    // The gate itself, asked for a calendar that does not exist.
    const ddb = mockClient(DynamoDBDocumentClient);
    ddb.on(GetCommand).resolves({});
    vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
    vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
    const gate = await enterCalendar(NOWHERE, { sub: 'sub-alice', groups: [] });
    expect(gate.ok).toBe(false);
    expect(JSON.parse(notHers.result.content)).toEqual(JSON.parse((gate as { response: { body: string } }).response.body));
    expect(CALENDAR_NOT_FOUND).toEqual(JSON.parse((gate as { response: { body: string } }).response.body));
    ddb.restore();
    vi.unstubAllEnvs();
  });

  it("an Administrator's tool on a calendar where the person is a User is answered exactly as a tool that does not exist, with nothing of the calendar, and no handler is called", async () => {
    const calendars = known(ADAS, BRUNOS);
    const wrongCalendar = await runRead(ask('people', { calendarId: BRUNO, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    const noSuchTool = await runRead(ask('delete_everything', { calendarId: BRUNO }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);

    expect(handler).not.toHaveBeenCalled();
    expect(wrongCalendar.result).toEqual(noSuchTool.result);
    expect(JSON.parse(wrongCalendar.result.content)).toEqual(UNKNOWN_FOR_MIXED);
    expect(wrongCalendar.result.is_error).toBe(true);
    expect(wrongCalendar.result.content).not.toContain(BRUNO);
    expect(wrongCalendar.result.content).not.toContain('Studio');
    expect(wrongCalendar.reads).toBeNull();
    // Only the log line tells the two apart.
    expect(wrongCalendar.log).toEqual({ name: 'people', notRun: 'not_offered' });
    expect(noSuchTool.log).toEqual({ name: null, notRun: 'unknown_tool' });

    // The same tool on the calendar the person administers is run.
    const right = await runRead(ask('people', { calendarId: ADA, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(right.log).toMatchObject({ name: 'people', status: 200 });
    expect(right.reads).toBe('users');
  });

  it("an Administrator's tool on a calendar that is not the person's at all is the calendar that does not exist, not the tool", async () => {
    const outcome = await runRead(ask('people', { calendarId: NOWHERE, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, known(ADAS, BRUNOS));
    expect(JSON.parse(outcome.result.content)).toEqual(CALENDAR_NOT_FOUND);
  });

  it("a person who administers no calendar is not offered the Administrator's tool at all, and the calendars are not even read", async () => {
    const calendars = known(BRUNOS);
    const outcome = await runRead(ask('people', { calendarId: BRUNO, from: 'x' }), OF_CALENDARS, ALICE, CONTEXT, NOW, calendars);
    expect(JSON.parse(outcome.result.content)).toEqual({ error: 'unknown_tool', message: 'There is no tool with this name. The tools are: view, book.' });
    expect(calendars).not.toHaveBeenCalled();
    expect(outcome.log).toEqual({ name: 'people', notRun: 'not_offered' });
  });

  it("the handler's own 403 to an Administrator's tool, when the person stopped being the Administrator after their calendars were read, is turned into the same answer", async () => {
    handler.mockResolvedValue(answer(403, { error: 'forbidden', message: 'Not allowed for this role' }));
    const calendars = known(ADAS, BRUNOS);
    const late = await runRead(ask('people', { calendarId: ADA, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    const noSuchTool = await runRead(ask('delete_everything'), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(late.result).toEqual(noSuchTool.result);
    expect(late.log).toMatchObject({ name: 'people', status: 403 });
    expect(late.reads).toBeNull();

    // A tool of both roles keeps the refusal its route gave.
    const both = await runRead(ask('view', { calendarId: ADA, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(both.result.content).toBe('{"error":"forbidden","message":"Not allowed for this role"}');
  });

  it("the gate's own 404, when the calendar went after the person's calendars were read, is the same answer as before any call", async () => {
    handler.mockResolvedValue(answer(404, CALENDAR_NOT_FOUND));
    const calendars = known(ADAS);
    const gone = await runRead(ask('view', { calendarId: ADA, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    const never = await runRead(ask('view', { calendarId: NOWHERE, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(gone.result).toEqual(never.result);
  });

  it.each([
    [{ from: 'x' }],
    [{ calendarId: 'Studio Ada', from: 'x' }],
    [{ calendarId: `${ADA}/../${BRUNO}`, from: 'x' }],
    [null],
  ])('an input that names no calendar, or not by an identifier (%j), is refused by the schema, and the calendars are not read', async (input) => {
    const calendars = known(ADAS, BRUNOS);
    const outcome = await runRead(ask('view', input), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(handler).not.toHaveBeenCalled();
    expect(calendars).not.toHaveBeenCalled();
    expect(JSON.parse(outcome.result.content).error).toBe('invalid_input');
    expect(JSON.parse(outcome.result.content).message).toContain('"calendarId"');
  });

  it("when the person's calendars cannot be read, the request is answered with that failure and nothing of a calendar is called", async () => {
    const failed: Calendars = () => Promise.resolve({ ok: false, answer: { status: 500, body: null } });
    const outcome = await runRead(ask('view', { calendarId: ADA, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, failed);
    expect(handler).not.toHaveBeenCalled();
    expect(outcome.result).toEqual({ type: 'tool_result', tool_use_id: 'toolu_1', content: '{"error":"internal_error","message":"The calendars could not be read."}', is_error: true });
    expect(outcome.log).toEqual({ name: 'view', notRun: 'calendars_not_read', status: 500 });

    const gone: Calendars = () => Promise.resolve({ ok: false, answer: { status: 404, body: { error: 'user_not_found', message: 'No account with this identifier' } } });
    const refused = await runRead(ask('view', { calendarId: ADA, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, gone);
    expect(refused.result.content).toBe('{"error":"user_not_found","message":"No account with this identifier"}');
  });

  it("a super-user's request goes to the route a tool names for a super-user, with the super-user's group", async () => {
    const forRoot = vi.fn(() => Promise.resolve(answer(200, { all: true })));
    const tool: ReadTool = { ...fake('mine'), toHandler: { handler, request: () => ({ routeKey: 'GET /me', path: '/me' }), forSuperuser: { handler: forRoot, call: { routeKey: 'GET /calendars', path: '/calendars' } } } };
    const root: ToolCaller = { sub: 'sub-root', role: 'admin', superuser: true, requestId: 'req-1' };

    const outcome = await runRead(ask('mine'), [tool], root, CONTEXT, NOW, NEVER);
    expect(handler).not.toHaveBeenCalled();
    const event = (forRoot.mock.calls[0] as unknown[])[0] as Parameters<typeof getClaims>[0];
    expect(getClaims(event)).toEqual({ ok: true, value: { sub: 'sub-root', groups: ['superuser'] } });
    expect(event.routeKey).toBe('GET /calendars');
    expect(outcome.result.content).toBe('{"got":{"all":true}}');

    await runRead(ask('mine'), [tool], ADMIN, CONTEXT, NOW, NEVER);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(forRoot).toHaveBeenCalledTimes(1);
  });
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('proposeChange names the calendar (11.1, K21)', () => {
  beforeEach(() => factsHandler.mockResolvedValue(answer(200, {})));

  it.each([
    ['en', EN, 'In the calendar "Studio Ada": Confirm 2026-12-01.'],
    ['it', IT, 'Nel calendario «Studio Ada»: Conferma 2026-12-01.'],
  ] as const)("the sentence starts with the calendar's name as the server read it (%s), and the change keeps its calendar", async (_language, texts, sentence) => {
    const proposed = await proposeChange(ask('close', { calendarId: ADA, from: '2026-12-01' }), OF_CALENDARS, MIXED, CONTEXT, texts, NOW, known(ADAS, BRUNOS));
    expect(proposed).toMatchObject({ ok: true, tool: 'close', calendarId: ADA, summary: sentence, call: { routeKey: 'PUT /day', path: `/calendars/${ADA}/day` } });
  });

  it("what a change acts on and the slot it takes are its calendar's: two calendars never share one; the time alone is kept for the person", async () => {
    const calendars = known(ADAS, { ...BRUNOS, role: 'admin' });
    const inAda = await proposeChange(ask('close', { calendarId: ADA, from: 'd' }), OF_CALENDARS, MIXED, CONTEXT, EN, NOW, calendars);
    const inBruno = await proposeChange(ask('close', { calendarId: BRUNO, from: 'd' }), OF_CALENDARS, MIXED, CONTEXT, EN, NOW, calendars);
    expect(inAda).toMatchObject({ subjects: [`${ADA} day d`], place: { slot: `${ADA} slot d`, time: 'slot d', left: 1, who: '', overbook: false } });
    expect(inBruno).toMatchObject({ subjects: [`${BRUNO} day d`], place: { slot: `${BRUNO} slot d`, time: 'slot d' }, summary: 'In the calendar "Studio Bruno": Confirm d.' });
    // The facts of each were read in its own calendar.
    expect(factsHandler.mock.calls.map(([event]) => event.rawPath)).toEqual([`/calendars/${ADA}/facts`, `/calendars/${BRUNO}/facts`]);
  });

  it("an Administrator's change on a calendar where the person is a User: nothing is read, nothing is proposed, and the answer is the one of a tool that does not exist", async () => {
    const calendars = known(ADAS, BRUNOS);
    const proposed = await proposeChange(ask('close', { calendarId: BRUNO, from: 'd' }), OF_CALENDARS, MIXED, CONTEXT, EN, NOW, calendars);
    const noSuchTool = await runRead(ask('delete_everything'), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(factsHandler).not.toHaveBeenCalled();
    expect(proposed.ok).toBe(false);
    expect(!proposed.ok && proposed.outcome.result).toEqual(noSuchTool.result);
  });

  // Section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
  it("a calendar of the person's without the assistant (5): a read and a change are answered with words of their own, nothing of the calendar, and no handler is called; the other calendar works", async () => {
    const calendars = known(ADAS, { ...BRUNOS, assistant: false });
    const read = await runRead(ask('view', { calendarId: BRUNO, from: 'x' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    const proposed = await proposeChange(ask('book', { calendarId: BRUNO, from: 'd' }), OF_CALENDARS, MIXED, CONTEXT, EN, NOW, calendars);

    expect(handler).not.toHaveBeenCalled();
    expect(factsHandler).not.toHaveBeenCalled();
    expect(read.result).toEqual({ type: 'tool_result', tool_use_id: 'toolu_1', content: JSON.stringify(ASSISTANT_OFF), is_error: true });
    expect(ASSISTANT_OFF).toEqual({ error: 'assistant_off', message: expect.stringContaining('The assistant is not available for this calendar') });
    for (const hidden of [BRUNO, 'Studio']) expect(read.result.content).not.toContain(hidden);
    expect(read.log).toEqual({ name: 'view', notRun: 'assistant_off' });
    expect(read.reads).toBeNull();
    expect(!proposed.ok && proposed.outcome.result).toEqual(read.result);
    expect(!proposed.ok && proposed.outcome.log).toEqual({ name: 'book', notRun: 'assistant_off' });

    handler.mockResolvedValue(answer(200, {}));
    const other = await runRead(ask('view', { calendarId: ADA, from: '2026-11-23' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(other.log).toMatchObject({ name: 'view', status: 200 });
  });

  it("without the assistant (5): an Administrator's tool where the person is a User is still the tool that does not exist, an input that is not valid is not looked at, and a super-user is not checked", async () => {
    const calendars = known({ ...ADAS, assistant: false }, { ...BRUNOS, assistant: false });
    const notOffered = await runRead(ask('close', { calendarId: BRUNO, from: 'd' }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(JSON.parse(notOffered.result.content)).toEqual(UNKNOWN_FOR_MIXED);
    const invalid = await runRead(ask('view', { calendarId: ADA, from: 7 }), OF_CALENDARS, MIXED, CONTEXT, NOW, calendars);
    expect(invalid.log).toEqual({ name: 'view', notRun: 'assistant_off' });

    const root: ToolCaller = { sub: 'sub-root', role: 'admin', superuser: true, requestId: 'req-1' };
    handler.mockResolvedValue(answer(200, {}));
    const asRoot = await runRead(ask('view', { calendarId: ADA, from: '2026-11-23' }), OF_CALENDARS, root, CONTEXT, NOW, calendars);
    expect(asRoot.log).toMatchObject({ name: 'view', status: 200 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("a change on a calendar that is not the person's: nothing is read, and the answer is the one of a calendar that does not exist", async () => {
    const proposed = await proposeChange(ask('book', { calendarId: ADA, from: 'd' }), OF_CALENDARS, ALICE, CONTEXT, EN, NOW, known(BRUNOS));
    expect(factsHandler).not.toHaveBeenCalled();
    expect(!proposed.ok && JSON.parse(proposed.outcome.result.content)).toEqual(CALENDAR_NOT_FOUND);
  });

  it("the 403 of a route the facts are read through, for an Administrator's change, is turned into the answer of a tool that does not exist; any other refusal is told", async () => {
    const calendars = known(ADAS);
    factsHandler.mockResolvedValue(answer(403, { error: 'forbidden', message: 'Not allowed for this role' }));
    const late = await proposeChange(ask('close', { calendarId: ADA, from: 'd' }), OF_CALENDARS, MIXED, CONTEXT, EN, NOW, calendars);
    expect(!late.ok && JSON.parse(late.outcome.result.content)).toEqual(UNKNOWN_FOR_MIXED);
    expect(!late.ok && late.outcome.log).toMatchObject({ name: 'close', notRun: 'not_possible', status: 403 });

    const both = await proposeChange(ask('book', { calendarId: ADA, from: 'd' }), OF_CALENDARS, MIXED, CONTEXT, EN, NOW, calendars, new Map());
    expect(!both.ok && JSON.parse(both.outcome.result.content)).toEqual({ error: 'forbidden', message: 'Not allowed for this role' });
  });

  it('a change of a tool that names no calendar is worded without one', async () => {
    const plain: ChangeTool = { ...close, definition: { ...close.definition, name: 'plain', noCalendar: true, input: () => z.object({ from: z.string() }).strict() }, confirmation: { read: async () => ({ ok: true, call: { routeKey: 'PUT /x', path: '/x' }, facts: 'x' }), summary: close.confirmation.summary } };
    const proposed = await proposeChange(ask('plain', { from: 'x' }), [plain as Tool], ADMIN, CONTEXT, EN, NOW, NEVER);
    expect(proposed).toMatchObject({ ok: true, calendarId: null, summary: 'Confirm x.', subjects: [], place: null });
  });
});
