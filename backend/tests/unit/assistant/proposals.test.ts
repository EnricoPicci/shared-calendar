import { assistantTexts } from '@shared-calendar/shared';
import { z } from 'zod';
import type { Proposal } from '../../../src/assistant/proposal';
import { toolsForClaude, type ChangeTool, type ReadTool, type RouteHandler, type Tool } from '../../../src/assistant/tools/tool';
import type { Conversation, StoredMessage } from '../../../src/lib/assistantDb';
import { getClaims } from '../../../src/lib/auth';

// Claude and the table are replaced, and so is every route of the calendar: the tools given to
// the core are stand-ins whose handlers are mocks. Nothing reaches a network. The core reads its
// configuration once per container, so each test loads a fresh copy.
const db = vi.hoisted(() => {
  class AssistantBusyError extends Error {}
  return {
    AssistantBusyError,
    readConversation: vi.fn(),
    readDailyUse: vi.fn(),
    startConversation: vi.fn(),
    saveStep: vi.fn(),
    takeProposal: vi.fn(),
    endConversation: vi.fn(),
  };
});
const claude = vi.hoisted(() => ({ askStep: vi.fn(), askLanguage: vi.fn(), assistantModel: vi.fn(), assistantEffort: vi.fn(), STEP_TIMEOUT_MS: 22_000 }));
// The routes the real tools read through, for the tests that give the core the tools of the
// deployment.
const readRoutes = vi.hoisted(() => ({ getMe: vi.fn(), listAppointments: vi.fn(), getCalendar: vi.fn(), getSettings: vi.fn(), listTypes: vi.fn(), listUsers: vi.fn(), listPatterns: vi.fn() }));
vi.mock('../../../src/handlers/getMe', () => ({ handler: readRoutes.getMe }));
vi.mock('../../../src/handlers/listAppointments', () => ({ handler: readRoutes.listAppointments }));
vi.mock('../../../src/handlers/getCalendar', () => ({ handler: readRoutes.getCalendar }));
vi.mock('../../../src/handlers/getCalendarSettings', () => ({ handler: readRoutes.getSettings }));
vi.mock('../../../src/handlers/listAvailabilityTypes', () => ({ handler: readRoutes.listTypes }));
vi.mock('../../../src/handlers/listCalendarUsers', () => ({ handler: readRoutes.listUsers }));
vi.mock('../../../src/handlers/listPatterns', () => ({ handler: readRoutes.listPatterns }));
vi.mock('../../../src/lib/assistantDb', () => db);
vi.mock('../../../src/lib/anthropic', () => claude);

let exchange: typeof import('../../../src/assistant/exchange');
let confirm: typeof import('../../../src/assistant/confirm');
let decline: typeof import('../../../src/assistant/decline');
let conversations: typeof import('../../../src/assistant/conversation');
let prompt: typeof import('../../../src/assistant/prompt');

// The one calendar of the tests that give the core the tools of the deployment: alice is a User
// of it and the Administrator its Administrator, as GET /me answers each of them.
const CALENDAR = '00000000000000000000000000';
const CALENDAR_NAME = 'Studio Ada';
const IN_CALENDAR = `Nel calendario «${CALENDAR_NAME}»: `;
// The sentences of the changes without the calendar's name that opens each of them, and which each must carry.
const inCalendar = (changes: Proposal['changes']) =>
  changes.map((change) => {
    expect(change.calendarId).toBe(CALENDAR);
    expect(change.summary.startsWith(IN_CALENDAR)).toBe(true);
    return change.summary.slice(IN_CALENDAR.length);
  });
const NOW = '2026-11-21T14:05:00.000Z';
const AT = '2026-11-21T13:00:00.000Z';
const ALICE = { sub: 'sub-alice', role: 'user' as const, superuser: false };
const ADMIN = { sub: 'sub-admin', role: 'admin' as const, superuser: false };
const ID = '01JD0000000000000000000001';
const PROPOSAL = '01JD00000000000000000PR0P1';
const TEXT = 'Book me Tuesday at 10';
const NOTE = 'Bring the forms';
const CLAUDE_SAID = 'I will book Wednesday at noon for you.';
const DONE = 'Done: Tuesday 24 November at 10:00.';
const USAGE = { inputTokens: 100, outputTokens: 40, cacheReadTokens: 6000, cacheWriteTokens: 300 };
// The one calendar the person joined, which may use the platform's key: it pays.
const JOINED = [{ calendarId: 'cal-paying', acceptedAt: '2026-01-01T00:00:00.000Z', ownKey: null, globalKeyAllowed: true }];
const REQUEST = { requestId: 'req-9', remainingMs: null, joined: JOINED };
const IT = assistantTexts('it');
const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

// The stand-ins. `calendar` is a read. `book` is a change offered to Users: its confirmation
// reads its facts through the route `factsHandler`, and its change route is `bookHandler`, which
// only the confirmation is given. `block` is a change of the Administrator.
const calendarHandler = vi.fn();
const factsHandler = vi.fn();
const bookHandler = vi.fn();
const blockHandler = vi.fn();
const calendar: ReadTool = {
  definition: { name: 'calendar', description: 'The calendar of the test.', kind: 'read', roles: ['admin', 'user'], noCalendar: true, input: () => z.object({ from: z.string() }).strict(), reads: 'calendar' },
  toHandler: { handler: calendarHandler, request: (input) => ({ routeKey: 'GET /calendar', path: '/calendar', query: input as Record<string, string> }) },
  toModel: (body) => ({ fields: body as Record<string, unknown> }),
};
const change = (name: string, roles: Tool['definition']['roles']): ChangeTool => ({
  definition: { name, description: `The ${name} of the test.`, kind: 'change', roles, noCalendar: true, input: () => z.object({ date: z.string(), note: z.string().optional() }).strict(), reads: 'calendar' },
  confirmation: {
    read: async (input, _context, route) => {
      const { date, note } = input as { date: string; note?: string };
      const answer = await route(factsHandler, { routeKey: 'GET /facts', path: '/facts', query: { date } });
      if (answer.status !== 200) return { ok: false, error: 'no_free_slot', message: 'There is no free slot then.' };
      return { ok: true, call: { routeKey: `POST /${name}`, path: `/${name}`, body: { start: date, ...(note && { note }) } }, subjects: [`slot ${date}`], facts: { type: (answer.body as { type: string }).type, date, note: note ?? null } };
    },
    summary: (texts, facts) => {
      const { type, date, note } = facts as { type: string; date: string; note: string | null };
      return `${texts.confirmLabel}: ${date} (${type})${note ? ` ${note}` : ''}`;
    },
  },
  toModel: (body) => ({ fields: { booked: body } }),
});
const TOOLS: Tool[] = [calendar, change('book', ['user']), change('block', ['admin'])];
const HANDLERS: Record<string, RouteHandler> = { book: bookHandler, block: blockHandler };

const markFor = (person: typeof ALICE | typeof ADMIN = ALICE) =>
  prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(person, 'Europe/Rome'), toolsForClaude(TOOLS.map((tool) => tool.definition), person.role));

const conversation = (over: Partial<Conversation> = {}): Conversation => ({
  conversationId: ID,
  language: 'it',
  status: 'idle',
  startedAt: AT,
  lastActivityAt: AT,
  messageCount: 1,
  storedBytes: 300,
  nextSeq: 4,
  promptVersion: markFor(),
  proposal: null,
  executing: null,
  version: 3,
  expiresAt: 1795400000,
  ...over,
});

const use = (id: string, name: string, input: unknown) => ({ type: 'tool_use', id, name, input });
const BOOK = use('toolu_book', 'book', { date: '2026-11-24', note: NOTE });
const LOOK = use('toolu_look', 'calendar', { from: '2026-11-24' });
// An answer of Claude that asks for tools, as the door to Claude gives it.
const asksFor = (...blocks: ReturnType<typeof use>[]) => ({
  kind: 'tool_requests',
  content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: CLAUDE_SAID }, ...blocks],
  requests: blocks.map(({ id, name, input }) => ({ id, name, input })),
  usage: USAGE,
});
const says = (text: string) => ({ kind: 'text', content: [{ type: 'text', text, citations: null }], text, usage: USAGE });
const routeAnswer = (body: unknown, statusCode = 200) => Promise.resolve({ statusCode, body: JSON.stringify(body) });

const EARLIER: StoredMessage[] = [
  { seq: 1, at: AT, kind: 'model', content: { role: 'user', content: 'Buongiorno.' } },
  { seq: 2, at: AT, kind: 'model', content: { role: 'system', content: 'A line of the application.' } },
  { seq: 3, at: AT, kind: 'model', content: { role: 'assistant', content: [{ type: 'text', text: 'Buongiorno.' }] } },
];
// An idle conversation of the person.
const idle = (person: typeof ALICE | typeof ADMIN = ALICE) =>
  db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: markFor(person) }), messages: EARLIER });

const SUMMARY = `${IT.confirmLabel}: 2026-11-24 (Visit) ${NOTE}`;
const KEPT = { type: 'tool_result' as const, tool_use_id: 'toolu_look', content: '{"days":1}' };
const STORED_PROPOSAL: Proposal = {
  proposalId: PROPOSAL,
  changes: [{ toolUseId: 'toolu_book', tool: 'book', calendarId: null, call: { routeKey: 'POST /book', path: '/book', body: { start: '2026-11-24', note: NOTE } }, summary: SUMMARY, outcome: null, error: null }],
  keptBack: [KEPT],
};
const WAITING_MESSAGES: StoredMessage[] = [
  ...EARLIER,
  { seq: 4, at: AT, kind: 'model', content: { role: 'user', content: TEXT } },
  { seq: 5, at: AT, kind: 'model', content: { role: 'system', content: 'A line of the application.' } },
  { seq: 6, at: AT, kind: 'model', content: { role: 'assistant', content: [{ type: 'text', text: CLAUDE_SAID }, LOOK, BOOK] as never } },
];
// A conversation whose proposal waits for the person: Claude asked to look and to book in one
// answer, the look was run and its result kept back. `taken` ms ago a confirmation took it.
const waiting = (over: Partial<Conversation> = {}, taken?: number) => {
  const executing = taken === undefined ? null : { proposalId: PROPOSAL, at: new Date(Date.parse(NOW) - taken).toISOString() };
  const read = conversation({ status: 'awaiting_confirmation', proposal: STORED_PROPOSAL, executing, messageCount: 2, nextSeq: 7, ...over });
  db.readConversation.mockResolvedValue({ version: read.version, conversation: read, messages: WAITING_MESSAGES });
  return read;
};

const steps = () => db.saveStep.mock.calls.map((call) => call[2] as { messages: { kind: string; content: unknown; fromPerson?: boolean }[]; status: string; proposal: Proposal | null });
const entriesGiven = () => (claude.askStep.mock.calls[0]?.[0] as { conversation: unknown[] }).conversation;
const untouched = () => {
  expect(claude.askStep).not.toHaveBeenCalled();
  expect(db.saveStep).not.toHaveBeenCalled();
  expect(db.takeProposal).not.toHaveBeenCalled();
};
const noChangeRun = () => {
  expect(bookHandler).not.toHaveBeenCalled();
  expect(blockHandler).not.toHaveBeenCalled();
};

beforeEach(async () => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('ASSISTANT_DAILY_MESSAGE_LIMIT', '10');
  vi.resetModules();
  exchange = await import('../../../src/assistant/exchange');
  confirm = await import('../../../src/assistant/confirm');
  decline = await import('../../../src/assistant/decline');
  conversations = await import('../../../src/assistant/conversation');
  prompt = await import('../../../src/assistant/prompt');
  claude.assistantModel.mockReturnValue('claude-sonnet-5-5');
  claude.assistantEffort.mockReturnValue('low');
  claude.askStep.mockResolvedValue(says(DONE));
  db.readDailyUse.mockResolvedValue({ messages: 4, inputTokens: 0, outputTokens: 0 });
  db.saveStep.mockImplementation((_sub, read: Conversation, step: { messages: unknown[]; status: Conversation['status']; proposal: Proposal | null }) =>
    Promise.resolve({ ...read, status: step.status, proposal: step.proposal, executing: null, nextSeq: read.nextSeq + step.messages.length, version: read.version + 1 }),
  );
  db.takeProposal.mockImplementation((_sub, read: Conversation, proposalId: string, now: string) =>
    Promise.resolve(read.proposal?.proposalId === proposalId && read.executing === null ? { ...read, executing: { proposalId, at: now }, version: read.version + 1 } : null),
  );
  readRoutes.getMe.mockImplementation((event: { requestContext: { authorizer: { lambda: { sub: string } } } }) =>
    routeAnswer({
      id: event.requestContext.authorizer.lambda.sub,
      email: 'person@example.com',
      givenName: null,
      familyName: null,
      address: null,
      superuser: false,
      calendars: [{ calendarId: CALENDAR, name: CALENDAR_NAME, role: event.requestContext.authorizer.lambda.sub === ADMIN.sub ? 'admin' : 'user', assistant: true }],
      invitations: [],
    }),
  );
  calendarHandler.mockImplementation(() => routeAnswer({ days: 1 }));
  factsHandler.mockImplementation(() => routeAnswer({ type: 'Visit' }));
  bookHandler.mockImplementation(() => routeAnswer({ appointmentId: 'appt-1' }, 201));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// What must never be in a log line: a note, the wording of a proposal, a text of the person or of
// Claude, what a route was sent or answered.
const expectNoText = (log: unknown) => {
  const line = JSON.stringify(log);
  for (const text of [NOTE, 'Visit', TEXT, CLAUDE_SAID, DONE, '2026-11-24', 'appt-1', IT.confirmLabel]) expect(line).not.toContain(text);
};

// Test names: the rules are those of docs/CONVERSATIONAL_ARCHITECTURE.md section 5.5, and the
// other section numbers are those of the same document.
describe('the rules of a proposal (5.5)', () => {
  it('rule 1, the model cannot make a change: a change Claude asks for is not run, it is saved as a proposal and the conversation waits', async () => {
    idle();
    const answer = asksFor(BOOK);
    claude.askStep.mockResolvedValue(answer);

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    noChangeRun();
    // Claude's answer exactly as given and the proposal, in one write; no entry of results yet.
    expect(db.saveStep).toHaveBeenCalledTimes(1);
    const [step] = steps();
    expect(step?.status).toBe('awaiting_confirmation');
    expect(step?.messages).toEqual([
      { kind: 'model', content: { role: 'user', content: TEXT }, fromPerson: true },
      { kind: 'model', content: { role: 'system', content: expect.any(String) } },
      { kind: 'model', content: { role: 'assistant', content: answer.content } },
    ]);
    expect((step?.messages[2] as { content: { content: unknown } }).content.content).toBe(answer.content);
    expect(step?.proposal).toEqual({ ...STORED_PROPOSAL, proposalId: expect.stringMatching(ULID), keptBack: [] });
    expect(result).toMatchObject({
      ok: true,
      reply: {
        status: 'awaiting_confirmation',
        activity: null,
        proposal: {
          proposalId: step?.proposal?.proposalId,
          question: IT.proposalQuestion(1),
          confirmLabel: IT.confirmLabel,
          declineLabel: IT.declineLabel,
          actions: [{ summary: SUMMARY, outcome: null, error: null }],
        },
      },
    });
  });

  it('rule 1: no sentence typed by anybody is a confirmation, a typed "yes" runs nothing', async () => {
    waiting();
    await exchange.sendMessage(ALICE, { text: 'yes' }, NOW, REQUEST, TOOLS);
    noChangeRun();
    expect(db.takeProposal).not.toHaveBeenCalled();
  });

  it('rule 1: `continue` runs nothing either, a proposal that waits has nothing to continue', async () => {
    waiting();
    expect(await exchange.continueExchange(ALICE, NOW, REQUEST, TOOLS)).toEqual({ ok: false, refusal: 'nothing_to_continue', log: { conversationId: ID, outcome: 'nothing_to_continue' } });
    noChangeRun();
    untouched();
  });

  it("rule 2, the confirmation is written by the server: its words come from the checked input and from facts read with the person's identity, never from Claude's text", async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(BOOK));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    expect(factsHandler).toHaveBeenCalledTimes(1);
    const event = factsHandler.mock.calls[0]?.[0];
    expect(getClaims(event)).toEqual({ ok: true, value: { sub: 'sub-alice', groups: [] } });
    expect(event).toMatchObject({ routeKey: 'GET /facts', queryStringParameters: { date: '2026-11-24' }, requestContext: { requestId: 'req-9' } });
    const proposal = result.ok ? result.reply.proposal : null;
    expect(proposal?.actions[0]?.summary).toBe(SUMMARY);
    expect(JSON.stringify(proposal)).not.toContain('Wednesday');
    // What will be run is stored with the proposal, exactly.
    expect(steps()[0]?.proposal?.changes[0]?.call).toEqual({ routeKey: 'POST /book', path: '/book', body: { start: '2026-11-24', note: NOTE } });
  });

  it('rule 2: when the facts cannot be read there is no proposal, Claude gets the reason and the step goes on like a read', async () => {
    idle();
    factsHandler.mockImplementation(() => routeAnswer({ error: 'x', message: 'y' }, 409));
    claude.askStep.mockResolvedValue(asksFor(BOOK));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    noChangeRun();
    const [step] = steps();
    expect(step?.status).toBe('working');
    expect(step?.proposal).toBeNull();
    expect(step?.messages[3]).toEqual({
      kind: 'model',
      content: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_book', content: '{"error":"no_free_slot","message":"There is no free slot then."}', is_error: true }] },
    });
    expect(result).toMatchObject({ ok: true, reply: { status: 'working', proposal: null }, log: { outcome: 'tool_requests', tools: [{ name: 'book', notRun: 'not_possible', status: 409, ms: 0 }] } });
    expect(result.log).not.toHaveProperty('proposed');
  });

  it('rule 3, confirming does not skip a check: the route runs again at that moment, and its refusal is the outcome shown', async () => {
    waiting();
    bookHandler.mockImplementation(() => routeAnswer({ error: 'slot_taken', message: 'That slot was taken' }, 409));

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    expect(bookHandler).toHaveBeenCalledTimes(1);
    const [outcome] = steps();
    expect(outcome?.proposal?.changes[0]).toMatchObject({ outcome: 'refused', error: 'slot_taken' });
    expect((outcome?.messages[0]?.content as { content: unknown[] }).content[0]).toEqual({
      type: 'tool_result',
      tool_use_id: 'toolu_book',
      content: '{"error":"slot_taken","message":"That slot was taken"}',
      is_error: true,
    });
    expect(result).toMatchObject({ ok: true, reply: { status: 'idle', proposal: { proposalId: PROPOSAL, actions: [{ summary: SUMMARY, outcome: 'refused', error: 'slot_taken' }] } } });
  });

  it('rule 4, one proposal at a time: the stored proposal is a list of changes, and the reads of the same answer are run at once and kept back', async () => {
    idle();
    const answer = asksFor(LOOK, BOOK);
    claude.askStep.mockResolvedValue(answer);

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    expect(calendarHandler).toHaveBeenCalledTimes(1);
    const [step] = steps();
    expect(Array.isArray(step?.proposal?.changes)).toBe(true);
    expect(step?.proposal?.changes).toHaveLength(1);
    expect(step?.proposal?.keptBack).toEqual([KEPT]);
    // The result of the read is not in the conversation yet: Claude's answer is its last entry.
    expect(step?.messages).toHaveLength(3);
    expect(step?.messages[2]?.content).toEqual({ role: 'assistant', content: answer.content });
    expect(result).toMatchObject({
      log: {
        outcome: 'proposal',
        proposed: ['book'],
        tools: [
          { name: 'calendar', status: 200, ms: 0 },
          { name: 'book', status: 200, ms: 0, proposed: true },
        ],
      },
    });
  });

  // The request for a booking on a day of November 2026, each with its own id.
  const bookOn = (day: number) => use(`toolu_book${day}`, 'book', { date: `2026-11-${day}` });
  const resultsOf = (step: ReturnType<typeof steps>[number] | undefined) => (step?.messages[3]?.content as { content: { tool_use_id: string; content: string; is_error?: boolean }[] }).content;

  it('rule 4: several changes asked for in one answer make one proposal, listed in the order asked, each with its own summary, on one reading of the facts each', async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(bookOn(24), LOOK, bookOn(25)));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    noChangeRun();
    expect(factsHandler).toHaveBeenCalledTimes(2);
    const [step] = steps();
    expect(step?.status).toBe('awaiting_confirmation');
    expect(step?.messages).toHaveLength(3);
    expect(step?.proposal?.changes.map((change) => [change.toolUseId, change.call.body, change.outcome])).toEqual([
      ['toolu_book24', { start: '2026-11-24' }, null],
      ['toolu_book25', { start: '2026-11-25' }, null],
    ]);
    expect(step?.proposal?.keptBack).toEqual([KEPT]);
    expect(result).toMatchObject({
      ok: true,
      reply: {
        status: 'awaiting_confirmation',
        proposal: {
          question: IT.proposalQuestion(2),
          actions: [
            { summary: `${IT.confirmLabel}: 2026-11-24 (Visit)`, outcome: null, error: null },
            { summary: `${IT.confirmLabel}: 2026-11-25 (Visit)`, outcome: null, error: null },
          ],
        },
      },
      log: { outcome: 'proposal', proposed: ['book', 'book'], tools: [{ name: 'book', proposed: true }, { name: 'calendar', status: 200 }, { name: 'book', proposed: true }] },
    });
  });

  it('rule 4: five changes are one proposal of five', async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(...[20, 21, 22, 23, 24].map(bookOn)));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    expect(steps()[0]?.proposal?.changes.map((change) => change.toolUseId)).toEqual(['toolu_book20', 'toolu_book21', 'toolu_book22', 'toolu_book23', 'toolu_book24']);
    expect(result).toMatchObject({ ok: true, reply: { status: 'awaiting_confirmation', proposal: { question: IT.proposalQuestion(5) } } });
    expect(result.ok && result.reply.proposal?.actions).toHaveLength(5);
  });

  it('rule 4: a sixth change is one too many, none is proposed, no fact is read, each is told to ask for five at most, and the step goes on', async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(...[20, 21, 22].map(bookOn), LOOK, ...[23, 24, 25].map(bookOn)));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    noChangeRun();
    expect(factsHandler).not.toHaveBeenCalled();
    const [step] = steps();
    expect(step?.status).toBe('working');
    expect(step?.proposal).toBeNull();
    const results = resultsOf(step);
    expect(results.map((one) => one.tool_use_id)).toEqual(['toolu_book20', 'toolu_book21', 'toolu_book22', 'toolu_look', 'toolu_book23', 'toolu_book24', 'toolu_book25']);
    for (const refused of results.filter((one) => one.tool_use_id !== 'toolu_look')) {
      expect(JSON.parse(refused.content)).toEqual({ error: 'too_many_changes', message: expect.stringContaining('at most 5 changes') });
      expect(refused.is_error).toBe(true);
    }
    expect(results[3]).toEqual(KEPT);
    expect(result).toMatchObject({ ok: true, reply: { status: 'working', proposal: null } });
    expect((result.log.tools as { notRun?: string }[]).map((tool) => tool.notRun)).toEqual(['too_many_changes', 'too_many_changes', 'too_many_changes', undefined, 'too_many_changes', 'too_many_changes', 'too_many_changes']);
  });

  it('rule 4: when one change of an answer cannot be proposed, none is: it gets its reason, the others are told why, and the step goes on', async () => {
    idle();
    // The facts of the second day cannot be read.
    factsHandler.mockImplementation((event: { queryStringParameters: { date: string } }) => (event.queryStringParameters.date === '2026-11-25' ? routeAnswer({ error: 'x', message: 'y' }, 409) : routeAnswer({ type: 'Visit' })));
    claude.askStep.mockResolvedValue(asksFor(bookOn(24), bookOn(25), LOOK, bookOn(26)));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    noChangeRun();
    const [step] = steps();
    expect(step?.status).toBe('working');
    expect(step?.proposal).toBeNull();
    const results = resultsOf(step);
    expect(results.map((one) => [one.tool_use_id, one.is_error === true ? (JSON.parse(one.content) as { error: string }).error : 'ok'])).toEqual([
      ['toolu_book24', 'not_proposed'],
      ['toolu_book25', 'no_free_slot'],
      ['toolu_look', 'ok'],
      ['toolu_book26', 'not_proposed'],
    ]);
    expect(JSON.parse(results[0]!.content)).toMatchObject({ message: expect.stringContaining('another change asked for in the same answer could not be proposed') });
    expect(result).toMatchObject({
      ok: true,
      reply: { status: 'working', proposal: null },
      log: { outcome: 'tool_requests', tools: [{ name: 'book', notRun: 'not_proposed' }, { name: 'book', notRun: 'not_possible', status: 409 }, { name: 'calendar', status: 200 }, { name: 'book', notRun: 'not_proposed' }] },
    });
    expect(result.log).not.toHaveProperty('proposed');
  });

  it('rule 4: a change whose input is refused stops the proposal of the others of its answer too', async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(bookOn(24), use('toolu_bad', 'book', { date: '2026-11-25', end: '11:00' })));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
    expect(result.log).toMatchObject({ tools: [{ name: 'book', notRun: 'not_proposed' }, { name: 'book', notRun: 'invalid_input' }] });
  });

  it('rule 4: two changes of one answer about the same thing are not proposed: the second would be refused once the first was made', async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(bookOn(24), use('toolu_again', 'book', { date: '2026-11-24' })));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    noChangeRun();
    // The same route asked the same thing by two changes of one answer is called once.
    expect(factsHandler).toHaveBeenCalledTimes(1);
    const [step] = steps();
    expect(step).toMatchObject({ status: 'working', proposal: null });
    expect(resultsOf(step).map((one) => (JSON.parse(one.content) as { error: string }).error)).toEqual(['not_proposed', 'same_thing_twice']);
    expect(result.log).toMatchObject({ tools: [{ name: 'book', notRun: 'not_proposed' }, { name: 'book', notRun: 'same_thing_twice' }] });
  });

  it('rule 5, writing instead of pressing drops the proposal: Claude is told nothing was changed and reads the new message, in one write and one request', async () => {
    waiting();
    claude.askStep.mockResolvedValue(says('At eleven, then?'));

    const result = await exchange.sendMessage(ALICE, { text: 'no, at eleven' }, NOW, REQUEST, TOOLS);

    noChangeRun();
    expect(claude.askStep).toHaveBeenCalledTimes(1);
    expect(db.saveStep).toHaveBeenCalledTimes(1);
    const [step] = steps();
    expect(step?.status).toBe('idle');
    expect(step?.proposal).toBeNull();
    const dropped = { type: 'tool_result', tool_use_id: 'toolu_book', content: expect.stringContaining('nothing was changed') };
    expect(step?.messages).toEqual([
      { kind: 'model', content: { role: 'user', content: [dropped, KEPT] } },
      { kind: 'model', content: { role: 'user', content: 'no, at eleven' }, fromPerson: true },
      { kind: 'model', content: { role: 'system', content: expect.any(String) } },
      { kind: 'model', content: { role: 'assistant', content: expect.any(Array) } },
    ]);
    expect(JSON.parse((step?.messages[0]?.content as { content: { content: string }[] }).content[0]!.content)).toMatchObject({ outcome: 'not_confirmed', message: expect.stringContaining('No text the person writes is a confirmation') });
    // Claude is given the stored conversation, then the results, the message and the line.
    expect(entriesGiven().slice(-4, -1)).toEqual([WAITING_MESSAGES[5]!.content, { role: 'user', content: [dropped, KEPT] }, { role: 'user', content: 'no, at eleven' }]);
    // It is a message of the day.
    expect(result).toMatchObject({ ok: true, reply: { status: 'idle', proposal: null, remainingToday: 5, messages: [{ from: 'person', text: 'no, at eleven' }, { from: 'assistant', text: 'At eleven, then?' }] }, log: { droppedProposal: true } });
  });

  it('rule 5: after a typed "yes" Claude can only propose again, and the buttons are shown again', async () => {
    waiting();
    claude.askStep.mockResolvedValue(asksFor(use('toolu_again', 'book', { date: '2026-11-24', note: NOTE })));

    const result = await exchange.sendMessage(ALICE, { text: 'yes' }, NOW, REQUEST, TOOLS);

    noChangeRun();
    const [step] = steps();
    expect(step?.status).toBe('awaiting_confirmation');
    expect(step?.proposal?.proposalId).not.toBe(PROPOSAL);
    expect(step?.proposal?.changes[0]?.toolUseId).toBe('toolu_again');
    expect(result).toMatchObject({ ok: true, reply: { status: 'awaiting_confirmation', proposal: { actions: [{ outcome: null }] } } });
  });

  it('rule 6, a confirmation runs once: of two at the same moment, the one that does not take the proposal finds none and runs nothing', async () => {
    waiting();
    db.takeProposal.mockResolvedValue(null);

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    expect(result).toEqual({ ok: false, refusal: 'proposal_not_found', log: { conversationId: ID, outcome: 'proposal_not_found' } });
    noChangeRun();
    expect(db.saveStep).not.toHaveBeenCalled();
    expect(claude.askStep).not.toHaveBeenCalled();
  });

  it('rule 6: taken and never finished, the next step records "outcome unknown" and Claude is told to read the calendar before saying anything', async () => {
    waiting({}, 31_000);

    const result = await exchange.continueExchange(ALICE, NOW, REQUEST, TOOLS);

    noChangeRun();
    const [step] = steps();
    const told = (step?.messages[0]?.content as { content: { tool_use_id: string; content: string }[] }).content;
    expect(told[0]?.tool_use_id).toBe('toolu_book');
    expect(JSON.parse(told[0]!.content)).toEqual({ outcome: 'unknown', message: expect.stringContaining('Read the calendar with a tool before saying anything about it') });
    expect(told[1]).toEqual(KEPT);
    expect(step?.proposal?.changes[0]).toMatchObject({ outcome: 'unknown', error: null });
    expect(claude.askStep).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: true, reply: { status: 'idle', proposal: { actions: [{ outcome: 'unknown', error: null }] } }, log: { settledUnknown: true } });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the step: Claude asks for a change (5.4, 7.4)', () => {
  it("a change of the other role is answered like a tool that does not exist, and nothing is proposed", async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(use('toolu_block', 'block', { date: '2026-11-24' })));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    noChangeRun();
    expect(factsHandler).not.toHaveBeenCalled();
    expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
    expect(result.log).toMatchObject({ tools: [{ name: 'block', notRun: 'not_offered' }] });
  });

  it('a change with an input its schema refuses is answered with what is expected, and nothing is proposed', async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(use('toolu_book', 'book', { date: '2026-11-24', end: '11:00' })));

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    expect(factsHandler).not.toHaveBeenCalled();
    expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
    expect(result.log).toMatchObject({ tools: [{ name: 'book', notRun: 'invalid_input' }] });
  });

  it('the Administrator is proposed the change of the Administrator, worded in the language of the conversation', async () => {
    idle(ADMIN);
    claude.askStep.mockResolvedValue(asksFor(use('toolu_block', 'block', { date: '2026-11-24' })));

    const result = await exchange.sendMessage(ADMIN, { text: TEXT }, NOW, REQUEST, TOOLS);

    expect(getClaims(factsHandler.mock.calls[0]?.[0])).toEqual({ ok: true, value: { sub: 'sub-admin', groups: [] } });
    expect(result).toMatchObject({ ok: true, reply: { proposal: { actions: [{ summary: `${IT.confirmLabel}: 2026-11-24 (Visit)` }] } }, log: { proposed: ['block'] } });
  });

  it('a proposal at the first message of a conversation is started with it, in one write', async () => {
    db.readConversation.mockResolvedValue({ version: 0, conversation: null, messages: [] });
    claude.askLanguage.mockResolvedValue({ kind: 'language', language: 'en', usage: USAGE });
    claude.askStep.mockResolvedValue(asksFor(BOOK));
    db.startConversation.mockImplementation((_sub, _version, _start, step: { messages: unknown[]; status: Conversation['status'] }) =>
      Promise.resolve(conversation({ language: 'en', status: step.status, nextSeq: 1 + step.messages.length, version: 1 })),
    );

    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);

    expect(db.startConversation.mock.calls[0]?.[3]).toMatchObject({ status: 'awaiting_confirmation', proposal: { changes: [{ tool: 'book' }] } });
    expect(result).toMatchObject({ ok: true, reply: { status: 'awaiting_confirmation', proposal: { confirmLabel: assistantTexts('en').confirmLabel } } });
  });

  it('the count of requests for a message is unchanged: the eighth answer may still make a proposal', async () => {
    const messages: StoredMessage[] = [...EARLIER, { seq: 4, at: AT, kind: 'model', content: { role: 'user', content: TEXT } }];
    for (let i = 0; i < 7; i++) {
      messages.push({ seq: 5 + 2 * i, at: AT, kind: 'model', content: { role: 'assistant', content: [use(`toolu_${i}`, 'calendar', {})] as never } });
      messages.push({ seq: 6 + 2 * i, at: AT, kind: 'model', content: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `toolu_${i}`, content: '{}' }] } });
    }
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ status: 'working', nextSeq: 19 }), messages });
    claude.askStep.mockResolvedValue(asksFor(BOOK));

    const result = await exchange.continueExchange(ALICE, NOW, REQUEST, TOOLS);

    expect(result).toMatchObject({ ok: true, reply: { status: 'awaiting_confirmation' }, log: { steps: 8, outcome: 'proposal' } });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the tools and the roles (3, 7.4)', () => {
  const ADMIN_ONLY = [
    'list_users',
    'list_patterns',
    'update_settings',
    'create_type',
    'edit_type',
    'delete_type',
    'create_pattern',
    'update_pattern',
    'delete_pattern',
    'set_date_override',
    'delete_date_override',
    'create_one_off_window',
    'delete_one_off_window',
  ];

  it("a User's request to Claude names none of the Administrator's tools, the Administrator's names them all, and each has its own book_appointment", async () => {
    const { DEFINITIONS } = await import('../../../src/assistant/tools/list');
    const real = (person: typeof ALICE | typeof ADMIN) => prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(person, 'Europe/Rome'), toolsForClaude(DEFINITIONS, person.role));
    const given = () => (claude.askStep.mock.calls.at(-1)?.[0] as { tools: { name: string; description: string; input_schema: { properties: object } }[] }).tools;

    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: real(ALICE) }), messages: EARLIER });
    await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST);
    const forUser = given();
    expect(forUser.map((tool) => tool.name)).toEqual(['list_my_calendars', 'get_settings', 'list_types', 'get_calendar', 'list_appointments', 'book_appointment', 'cancel_appointment', 'change_appointment', 'set_appointment_note', 'send_calendar_mail']);
    expect(JSON.stringify(forUser)).not.toContain('list_users');
    expect(Object.keys(forUser[5]!.input_schema.properties)).not.toContain('userId');
    expect(JSON.stringify(forUser)).not.toContain('username');

    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: real(ADMIN) }), messages: EARLIER });
    await exchange.sendMessage(ADMIN, { text: 'Book alice on Tuesday at 10' }, NOW, REQUEST);
    const forAdmin = given();
    expect(forAdmin.map((tool) => tool.name)).toEqual([...forUser.map((tool) => tool.name), ...ADMIN_ONLY]);
    expect(Object.keys(forAdmin[5]!.input_schema.properties)).toContain('userId');
    expect(Object.keys(forAdmin[5]!.input_schema.properties)).not.toContain('username');
  });

  it.each([
    ['list_users', {}],
    ['list_patterns', {}],
    ['update_settings', { cancellationNoticeHours: 1 }],
    ['create_type', { name: 'Phone call' }],
    ['edit_type', { typeId: '01JD00000000000000000TYPE1', name: 'Phone call' }],
    ['delete_type', { typeId: '01JD00000000000000000TYPE1' }],
  ])("%s asked for by Claude for a User is answered as a tool that does not exist: no handler is called, nothing is read, no proposal", async (name, input) => {
    const { DEFINITIONS, TOOLS: deployed } = await import('../../../src/assistant/tools/list');
    const mark = prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(ALICE, 'Europe/Rome'), toolsForClaude(DEFINITIONS, 'user'));
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: mark }), messages: EARLIER });
    claude.askStep.mockResolvedValue(asksFor(use('toolu_admin', name, { calendarId: CALENDAR, ...input })));

    const result = await exchange.sendMessage(ALICE, { text: 'Change the cancellation notice to 1 hour' }, NOW, REQUEST, deployed);

    for (const handler of Object.values(readRoutes)) expect(handler).not.toHaveBeenCalled();
    expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
    const results = (steps()[0]?.messages.at(-1)?.content as { content: { content: string; is_error?: boolean }[] }).content;
    expect(results).toHaveLength(1);
    expect(results[0]?.is_error).toBe(true);
    // The very words a made-up name gets: the list of the tools of a User, which names none of the Administrator's.
    expect(JSON.parse(results[0]!.content)).toEqual({
      error: 'unknown_tool',
      message: 'There is no tool with this name. The tools are: list_my_calendars, get_settings, list_types, get_calendar, list_appointments, book_appointment, cancel_appointment, change_appointment, set_appointment_note, send_calendar_mail.',
    });
    expect(result).toMatchObject({ ok: true, reply: { proposal: null }, log: { tools: [{ name, notRun: 'not_offered' }] } });
  });

  it("an Administrator who asks to book without naming the User is refused before anything of the calendar is read: only the person's calendars are, and there is no proposal", async () => {
    const { DEFINITIONS, TOOLS: deployed } = await import('../../../src/assistant/tools/list');
    const mark = prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(ADMIN, 'Europe/Rome'), toolsForClaude(DEFINITIONS, 'admin'));
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: mark }), messages: EARLIER });
    claude.askStep.mockResolvedValue(asksFor(use('toolu_book', 'book_appointment', { calendarId: CALENDAR, date: '2026-11-24', time: '10:00' })));

    const result = await exchange.sendMessage(ADMIN, { text: 'Book Tuesday at 10' }, NOW, REQUEST, deployed);

    const { getMe, ...ofCalendar } = readRoutes;
    expect(getMe).toHaveBeenCalledTimes(1);
    for (const handler of Object.values(ofCalendar)) expect(handler).not.toHaveBeenCalled();
    expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
    expect(result).toMatchObject({ ok: true, reply: { proposal: null }, log: { tools: [{ name: 'book_appointment', notRun: 'not_possible' }] } });
    const told = (steps()[0]?.messages.at(-1)?.content as { content: { content: string }[] }).content[0]!.content;
    expect(JSON.parse(told)).toMatchObject({ error: 'invalid_input' });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a message while a proposal waits (5.5 rule 5, 6)', () => {
  it.each([
    ['the daily limit is reached', () => db.readDailyUse.mockResolvedValue({ messages: 10, inputTokens: 0, outputTokens: 0 }), {}, 'assistant_limit_reached'],
    ['the conversation is full of messages', () => undefined, { messageCount: 60 }, 'conversation_full'],
  ])('refused because %s: nothing is saved and the proposal keeps waiting', async (_why, arrange, over, refusal) => {
    waiting(over);
    arrange();
    expect(await exchange.sendMessage(ALICE, { text: 'no, at eleven' }, NOW, REQUEST, TOOLS)).toMatchObject({ ok: false, refusal });
    untouched();
    noChangeRun();
  });

  it('Claude cannot be asked: the proposal is dropped all the same, the message kept, and the step left to continue', async () => {
    waiting();
    claude.askStep.mockResolvedValue({ kind: 'unavailable', reason: 'timeout' });

    const result = await exchange.sendMessage(ALICE, { text: 'no, at eleven' }, NOW, REQUEST, TOOLS);

    expect(result).toMatchObject({ ok: false, refusal: 'assistant_unavailable' });
    expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
    expect(steps()[0]?.messages).toHaveLength(3);
  });

  it('a confirmation took the proposal less than 31 seconds ago: the conversation is busy and nothing is written', async () => {
    waiting({}, 30_999);
    expect(await exchange.sendMessage(ALICE, { text: 'and now?' }, NOW, REQUEST, TOOLS)).toEqual({ ok: false, refusal: 'assistant_busy', log: { conversationId: ID, outcome: 'busy' } });
    untouched();
  });

  it('a confirmation took it 31 seconds ago or more and never finished: the message settles it with the outcome unknown, then is read', async () => {
    waiting({}, 31_000);

    const result = await exchange.sendMessage(ALICE, { text: 'and now?' }, NOW, REQUEST, TOOLS);

    noChangeRun();
    const [step] = steps();
    expect(JSON.parse((step?.messages[0]?.content as { content: { content: string }[] }).content[0]!.content)).toMatchObject({ outcome: 'unknown' });
    expect(step?.messages[1]).toEqual({ kind: 'model', content: { role: 'user', content: 'and now?' }, fromPerson: true });
    expect(step?.proposal).toBeNull();
    expect(result).toMatchObject({ ok: true, reply: { proposal: null } });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('continue and a proposal (5.5 rule 6, 6)', () => {
  it('a confirmation took the proposal less than 31 seconds ago: busy, nothing asked and nothing written', async () => {
    waiting({}, 30_999);
    expect(await exchange.continueExchange(ALICE, NOW, REQUEST, TOOLS)).toEqual({ ok: false, refusal: 'assistant_busy', log: { conversationId: ID, outcome: 'busy' } });
    untouched();
  });

  it('after a confirmation whose closing words are still owed, it asks Claude and the settled proposal stays shown', async () => {
    const settled: Proposal = { ...STORED_PROPOSAL, changes: [{ ...STORED_PROPOSAL.changes[0]!, outcome: 'done' }] };
    const read = conversation({ status: 'working', proposal: settled, nextSeq: 8 });
    db.readConversation.mockResolvedValue({ version: 3, conversation: read, messages: WAITING_MESSAGES });

    const result = await exchange.continueExchange(ALICE, NOW, REQUEST, TOOLS);

    expect(steps()[0]?.proposal).toEqual(settled);
    expect(result).toMatchObject({ ok: true, reply: { status: 'idle', proposal: { actions: [{ outcome: 'done' }] }, messages: [{ from: 'assistant', text: DONE }] } });
    expect(result.log).not.toHaveProperty('proposed');
  });

  it("a settled proposal stops being shown at the person's next message", async () => {
    const settled: Proposal = { ...STORED_PROPOSAL, changes: [{ ...STORED_PROPOSAL.changes[0]!, outcome: 'done' }] };
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ proposal: settled }), messages: EARLIER });

    const result = await exchange.sendMessage(ALICE, { text: 'Thank you' }, NOW, REQUEST, TOOLS);

    expect(steps()[0]?.proposal).toBeNull();
    expect(result).toMatchObject({ ok: true, reply: { proposal: null }, log: {} });
    expect(result.log).not.toHaveProperty('droppedProposal');
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('confirmProposal (POST /assistant/proposals/{proposalId}/confirm, 5.4, 6)', () => {
  it("takes the proposal, runs the change with the identity of this request and exactly what was stored, saves the outcome, then asks Claude for the closing words", async () => {
    const read = waiting();
    bookHandler.mockImplementation(() => {
      vi.advanceTimersByTime(40);
      return routeAnswer({ appointmentId: 'appt-1' }, 201);
    });

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    expect(db.takeProposal).toHaveBeenCalledWith('sub-alice', read, PROPOSAL, NOW);
    expect(bookHandler).toHaveBeenCalledTimes(1);
    const event = bookHandler.mock.calls[0]?.[0];
    expect(getClaims(event)).toEqual({ ok: true, value: { sub: 'sub-alice', groups: [] } });
    expect(event).toMatchObject({ routeKey: 'POST /book', body: JSON.stringify({ start: '2026-11-24', note: NOTE }), requestContext: { requestId: 'req-9' } });

    // Two writes: the outcome, on the conversation as taken, then the closing words.
    expect(db.saveStep).toHaveBeenCalledTimes(2);
    const [outcome, closing] = steps();
    expect(db.saveStep.mock.calls[0]?.[1]).toMatchObject({ executing: { proposalId: PROPOSAL, at: NOW }, version: 4 });
    expect(outcome).toEqual({
      messages: [{ kind: 'model', content: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_book', content: JSON.stringify({ outcome: 'done', message: 'The person pressed the confirm button and the change was made. This is what the calendar now holds.', booked: { appointmentId: 'appt-1' } }) }, KEPT] } }],
      status: 'working',
      proposal: { ...STORED_PROPOSAL, changes: [{ ...STORED_PROPOSAL.changes[0], outcome: 'done', error: null }] },
      timeZone: 'Europe/Rome',
    });
    expect(closing).toMatchObject({ status: 'idle', proposal: { changes: [{ outcome: 'done' }] } });
    expect(closing?.messages).toEqual([{ kind: 'model', content: { role: 'assistant', content: says(DONE).content } }]);
    // Claude is given the conversation with the outcome as its last entry, and nothing added.
    expect(entriesGiven().at(-1)).toEqual(outcome?.messages[0]?.content);
    expect(entriesGiven()).toHaveLength(WAITING_MESSAGES.length + 1);

    expect(result).toEqual({
      ok: true,
      reply: {
        conversationId: ID,
        language: 'it',
        status: 'idle',
        messages: [{ seq: 8, from: 'assistant', text: DONE, at: NOW }],
        activity: null,
        proposal: { proposalId: PROPOSAL, question: IT.proposalQuestion(1), confirmLabel: IT.confirmLabel, declineLabel: IT.declineLabel, actions: [{ summary: SUMMARY, outcome: 'done', error: null }] },
        // Not a message of the day: nothing was counted.
        remainingToday: 6,
      },
      log: expect.objectContaining({ conversationId: ID, outcome: 'text', proposalId: PROPOSAL, changes: [{ name: 'book', status: 201, ms: 40 }] }),
    });
  });

  it('saves the outcome before Claude is asked', async () => {
    waiting();
    await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);
    const order = (mock: { mock: { invocationCallOrder: number[] } }, call = 0) => mock.mock.invocationCallOrder[call] ?? 0;
    expect(order(db.takeProposal)).toBeLessThan(order(bookHandler));
    expect(order(bookHandler)).toBeLessThan(order(db.saveStep));
    expect(order(db.saveStep)).toBeLessThan(order(claude.askStep));
    expect(order(claude.askStep)).toBeLessThan(order(db.saveStep, 1));
  });

  it.each([
    ['assistant_unavailable', { kind: 'unavailable', reason: 'timeout' }],
    ['assistant_budget_reached', { kind: 'budget_reached' }],
  ])('503 %s at the closing words: the change stays made and saved, and the conversation waits for `continue`', async (refusal, answer) => {
    waiting();
    claude.askStep.mockResolvedValue(answer);

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    expect(bookHandler).toHaveBeenCalledTimes(1);
    const [outcome, closing] = steps();
    expect(outcome).toMatchObject({ status: 'working', proposal: { changes: [{ outcome: 'done' }] } });
    expect(closing).toMatchObject({ status: 'working', messages: [], proposal: { changes: [{ outcome: 'done' }] } });
    expect(result).toMatchObject({ ok: false, refusal, log: { proposalId: PROPOSAL, changes: [{ name: 'book', status: 201 }] } });
  });

  it('with too little time left for a step, Claude is not asked: the outcome is saved and the answer says `working`', async () => {
    waiting();

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, { requestId: 'req-9', remainingMs: () => 23_999, joined: JOINED }, TOOLS, HANDLERS);

    expect(claude.askStep).not.toHaveBeenCalled();
    expect(db.saveStep).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: true,
      reply: expect.objectContaining({ status: 'working', activity: IT.reading.calendar, messages: [], proposal: expect.objectContaining({ actions: [{ summary: SUMMARY, outcome: 'done', error: null }] }) }),
      log: { conversationId: ID, proposalId: PROPOSAL, changes: [{ name: 'book', status: 201, ms: 0 }], outcome: 'closing_words_left_to_continue' },
    });
  });

  it.each([
    ['is no longer the person’s', { payerCalendarId: 'cal-gone' }, JOINED],
    ['no longer has the assistant', { payerCalendarId: 'cal-paying' }, JOINED.map((calendar) => ({ ...calendar, globalKeyAllowed: false }))],
  ])('the calendar that pays %s: the changes are made all the same, Claude is not asked, and the closing words are left to continue (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4.3)', async (_what, over, joined) => {
    waiting(over);

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, { requestId: 'req-9', remainingMs: null, joined }, TOOLS, HANDLERS);

    expect(claude.askStep).not.toHaveBeenCalled();
    expect(db.saveStep).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      ok: true,
      reply: { status: 'working', proposal: { actions: [{ summary: SUMMARY, outcome: 'done', error: null }] } },
      log: { changes: [{ name: 'book', status: 201 }], outcome: 'closing_words_left_to_continue', payerGone: true },
    });
  });

  it('the closing words are paid by the calendar the conversation names', async () => {
    waiting({ payerCalendarId: 'cal-paying' });

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    expect(claude.askStep.mock.calls[0]?.[2]).toEqual({ own: null, global: true, secondTry: expect.any(Function) });
    expect(result.log).toMatchObject({ payer: 'cal-paying', key: 'global' });
  });

  it('with exactly the time a step may take, Claude is asked', async () => {
    waiting();
    await confirm.confirmProposal(ALICE, PROPOSAL, NOW, { requestId: 'req-9', remainingMs: () => 24_000, joined: JOINED }, TOOLS, HANDLERS);
    expect(claude.askStep).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the person has no conversation', () => db.readConversation.mockResolvedValue({ version: 0, conversation: null, messages: [] })],
    ['the conversation waits for no confirmation', () => idle()],
    ['the proposal was settled and the conversation waits for its closing words', () => waiting({ status: 'working' })],
    ['another proposal is the one waiting', () => waiting({ proposal: { ...STORED_PROPOSAL, proposalId: '01JD00000000000000000THER1' } })],
    ['a confirmation has taken it already, a moment ago', () => waiting({}, 1_000)],
    ['a confirmation took it long ago and never finished', () => waiting({}, 60_000)],
    ['the conversation started under other tools', () => waiting({ promptVersion: 'another-deployment' })],
  ])('404 proposal_not_found when %s: nothing is run and nothing is written', async (_when, arrange) => {
    arrange();
    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);
    expect(result).toMatchObject({ ok: false, refusal: 'proposal_not_found' });
    noChangeRun();
    expect(db.saveStep).not.toHaveBeenCalled();
    expect(claude.askStep).not.toHaveBeenCalled();
  });

  it.each([
    ['answers 500', () => routeAnswer({ error: 'internal_error', message: 'Something broke' }, 500)],
    ['throws', () => Promise.reject(new Error('the table is gone'))],
  ])('a change route that %s: whether the change was made is not known, and Claude is told to read the calendar', async (_what, behaviour) => {
    waiting();
    bookHandler.mockImplementation(behaviour);

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    const [outcome] = steps();
    expect(outcome?.proposal?.changes[0]).toMatchObject({ outcome: 'unknown', error: null });
    expect(JSON.parse((outcome?.messages[0]?.content as { content: { content: string }[] }).content[0]!.content)).toMatchObject({ outcome: 'unknown' });
    expect(result).toMatchObject({ ok: true, reply: { proposal: { actions: [{ outcome: 'unknown', error: null }] } }, log: { changes: [{ name: 'book', status: 500 }] } });
  });

  it('a stored change whose tool has no change route in this deployment is not run: its outcome is unknown', async () => {
    waiting();
    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, {});
    noChangeRun();
    expect(result).toMatchObject({ ok: true, reply: { proposal: { actions: [{ outcome: 'unknown' }] } } });
  });

  it('a refusal of the route without a code of its own is shown as an internal error', async () => {
    waiting();
    bookHandler.mockImplementation(() => Promise.resolve({ statusCode: 403, body: '{"message":"Forbidden"}' }));
    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);
    expect(result).toMatchObject({ ok: true, reply: { proposal: { actions: [{ outcome: 'refused', error: 'internal_error' }] } } });
  });

  it('the conversation was ended while the change ran: the change was run, there is nowhere to save it, and the answer is busy', async () => {
    waiting();
    db.saveStep.mockRejectedValue(new db.AssistantBusyError());

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    expect(bookHandler).toHaveBeenCalledTimes(1);
    expect(claude.askStep).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, refusal: 'assistant_busy', log: { conversationId: ID, proposalId: PROPOSAL, changes: [{ name: 'book', status: 201, ms: 0 }], outcome: 'outcome_not_saved' } });
  });

  it('any other failure of the table is thrown', async () => {
    waiting();
    db.saveStep.mockRejectedValue(new Error('DynamoDB is down'));
    await expect(confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS)).rejects.toThrow('DynamoDB is down');
  });

  it('the deployment has a change route for each change tool, and for nothing else', async () => {
    const { CHANGE_HANDLERS } = await import('../../../src/assistant/tools/changeHandlers');
    const { TOOLS: deployed } = await import('../../../src/assistant/tools/list');
    expect(CHANGE_HANDLERS).toEqual({
      book_appointment: (await import('../../../src/handlers/bookAppointment')).handler,
      cancel_appointment: (await import('../../../src/handlers/cancelAppointment')).handler,
      change_appointment: (await import('../../../src/handlers/changeAppointment')).handler,
      set_appointment_note: (await import('../../../src/handlers/updateAppointmentNote')).handler,
      send_calendar_mail: (await import('../../../src/handlers/sendCalendarMail')).handler,
      update_settings: (await import('../../../src/handlers/updateCalendarSettings')).handler,
      create_type: (await import('../../../src/handlers/createAvailabilityType')).handler,
      edit_type: (await import('../../../src/handlers/renameAvailabilityType')).handler,
      delete_type: (await import('../../../src/handlers/deleteAvailabilityType')).handler,
      create_pattern: (await import('../../../src/handlers/createPattern')).handler,
      update_pattern: (await import('../../../src/handlers/updatePattern')).handler,
      delete_pattern: (await import('../../../src/handlers/deletePattern')).handler,
      set_date_override: (await import('../../../src/handlers/setOverride')).handler,
      delete_date_override: (await import('../../../src/handlers/deleteOverride')).handler,
      create_one_off_window: (await import('../../../src/handlers/createOneOffWindow')).handler,
      delete_one_off_window: (await import('../../../src/handlers/deleteOneOffWindow')).handler,
    });
    expect(Object.keys(CHANGE_HANDLERS)).toEqual(deployed.filter((tool) => tool.definition.kind === 'change').map((tool) => tool.definition.name));
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('confirming a proposal of several changes (5.5 rule 4, 5.4)', () => {
  const call = (day: number) => ({ routeKey: 'POST /book', path: '/book', body: { start: `2026-11-${day}` } });
  const SEVERAL: Proposal = {
    proposalId: PROPOSAL,
    changes: [22, 23, 24].map((day) => ({ toolUseId: `toolu_book${day}`, tool: 'book', call: call(day), summary: `Summary of ${day}`, calendarId: null, outcome: null, error: null })),
    keptBack: [KEPT],
  };
  const started = (event: { body: string }) => (JSON.parse(event.body) as { start: string }).start;

  it('runs every change in order, each with what was stored; one refused and one that failed do not stop the others; each has its own outcome and its own result', async () => {
    waiting({ proposal: SEVERAL });
    bookHandler.mockImplementation((event: { body: string }) => {
      vi.advanceTimersByTime(10);
      if (started(event) === '2026-11-22') return routeAnswer({ error: 'cancellation_notice_too_short', message: 'Too late' }, 403);
      if (started(event) === '2026-11-23') return Promise.reject(new Error('the table is gone'));
      return routeAnswer({ appointmentId: 'appt-3' }, 201);
    });

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);

    expect(bookHandler.mock.calls.map(([event]) => started(event as { body: string }))).toEqual(['2026-11-22', '2026-11-23', '2026-11-24']);
    // One write holds the three outcomes, then the closing words.
    expect(db.saveStep).toHaveBeenCalledTimes(2);
    const [outcome] = steps();
    expect(outcome?.proposal?.changes.map((change) => [change.toolUseId, change.outcome, change.error])).toEqual([
      ['toolu_book22', 'refused', 'cancellation_notice_too_short'],
      ['toolu_book23', 'unknown', null],
      ['toolu_book24', 'done', null],
    ]);
    const told = (outcome?.messages[0]?.content as { content: { tool_use_id: string; content: string; is_error?: boolean }[] }).content;
    expect(told.map((one) => one.tool_use_id)).toEqual(['toolu_book22', 'toolu_book23', 'toolu_book24', 'toolu_look']);
    expect(told[0]).toMatchObject({ is_error: true, content: '{"error":"cancellation_notice_too_short","message":"Too late"}' });
    expect(JSON.parse(told[1]!.content)).toMatchObject({ outcome: 'unknown' });
    expect(JSON.parse(told[2]!.content)).toMatchObject({ outcome: 'done', message: expect.stringContaining('pressed the confirm button'), booked: { appointmentId: 'appt-3' } });
    expect(result).toMatchObject({
      ok: true,
      reply: {
        status: 'idle',
        proposal: {
          question: IT.proposalQuestion(3),
          actions: [
            { summary: 'Summary of 22', outcome: 'refused', error: 'cancellation_notice_too_short' },
            { summary: 'Summary of 23', outcome: 'unknown', error: null },
            { summary: 'Summary of 24', outcome: 'done', error: null },
          ],
        },
      },
      log: { proposalId: PROPOSAL, changes: [{ name: 'book', status: 403, ms: 10 }, { name: 'book', status: 500, ms: 10 }, { name: 'book', status: 201, ms: 10 }] },
    });
  });

  it('when the changes took so long that a step no longer fits, Claude is not asked: the outcomes are saved and the answer says `working`', async () => {
    waiting({ proposal: SEVERAL });
    let left = 29_000;
    bookHandler.mockImplementation(() => {
      left -= 2_000;
      return routeAnswer({ appointmentId: 'appt' }, 201);
    });

    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, { requestId: 'req-9', remainingMs: () => left, joined: JOINED }, TOOLS, HANDLERS);

    expect(bookHandler).toHaveBeenCalledTimes(3);
    expect(claude.askStep).not.toHaveBeenCalled();
    expect(steps()[0]?.proposal?.changes.map((change) => change.outcome)).toEqual(['done', 'done', 'done']);
    expect(result).toMatchObject({ ok: true, reply: { status: 'working', messages: [] }, log: { outcome: 'closing_words_left_to_continue' } });
  });

  it('taken and left by a function that stopped half-way: every change is recorded as unknown, the ones that may have been made included', async () => {
    waiting({ proposal: SEVERAL }, 31_000);

    const result = await exchange.continueExchange(ALICE, NOW, REQUEST, TOOLS);

    noChangeRun();
    const [step] = steps();
    const told = (step?.messages[0]?.content as { content: { tool_use_id: string; content: string }[] }).content;
    expect(told.map((one) => one.tool_use_id)).toEqual(['toolu_book22', 'toolu_book23', 'toolu_book24', 'toolu_look']);
    for (const one of told.slice(0, 3)) expect(JSON.parse(one.content)).toMatchObject({ outcome: 'unknown', message: expect.stringContaining('Read the calendar') });
    expect(result).toMatchObject({ ok: true, reply: { proposal: { actions: [{ outcome: 'unknown' }, { outcome: 'unknown' }, { outcome: 'unknown' }] } }, log: { settledUnknown: true } });
  });

  it('declined or dropped, each change is answered and nothing is run', async () => {
    waiting({ proposal: SEVERAL });
    await decline.declineProposal(ALICE, PROPOSAL, NOW, TOOLS.map((tool) => tool.definition));
    waiting({ proposal: SEVERAL });
    await exchange.sendMessage(ALICE, { text: 'no' }, NOW, REQUEST, TOOLS);

    noChangeRun();
    const outcomes = steps().map((step) => (step.messages[0]?.content as { content: { content: string }[] }).content.slice(0, 3).map((one) => (JSON.parse(one.content) as { outcome: string }).outcome));
    expect(outcomes).toEqual([['declined', 'declined', 'declined'], ['not_confirmed', 'not_confirmed', 'not_confirmed']]);
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('declineProposal (POST /assistant/proposals/{proposalId}/decline, 5.5, 6)', () => {
  const definitions = TOOLS.map((tool) => tool.definition);

  it('answers Claude\'s request with "declined, nothing was changed" and the results kept back, adds the fixed sentence, and leaves the conversation idle', async () => {
    const read = waiting();

    const result = await decline.declineProposal(ALICE, PROPOSAL, NOW, definitions);

    noChangeRun();
    expect(claude.askStep).not.toHaveBeenCalled();
    expect(db.takeProposal).not.toHaveBeenCalled();
    expect(db.saveStep).toHaveBeenCalledTimes(1);
    expect(db.saveStep).toHaveBeenCalledWith(
      'sub-alice',
      read,
      {
        messages: [
          { kind: 'model', content: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_book', content: JSON.stringify({ outcome: 'declined', message: 'The person pressed the button to decline: nothing was changed.' }) }, KEPT] } },
          { kind: 'notice', content: IT.nothingChanged },
        ],
        status: 'idle',
        proposal: null,
        timeZone: 'Europe/Rome',
      },
      NOW,
    );
    expect(result).toEqual({
      ok: true,
      reply: { conversationId: ID, language: 'it', status: 'idle', messages: [{ seq: 8, from: 'notice', text: IT.nothingChanged, at: NOW }], activity: null, proposal: null, remainingToday: 6 },
      log: { conversationId: ID, outcome: 'declined', proposalId: PROPOSAL },
    });
  });

  it.each([
    ['the person has no conversation', () => db.readConversation.mockResolvedValue({ version: 0, conversation: null, messages: [] })],
    ['the conversation waits for no confirmation', () => idle()],
    ['the proposal was settled already', () => waiting({ status: 'working' })],
    ['another proposal is the one waiting', () => waiting({ proposal: { ...STORED_PROPOSAL, proposalId: '01JD00000000000000000THER1' } })],
    ['a confirmation has taken it, a moment ago', () => waiting({}, 1_000)],
    ['a confirmation took it long ago and never finished', () => waiting({}, 60_000)],
  ])('404 proposal_not_found when %s: nothing is written', async (_when, arrange) => {
    arrange();
    expect(await decline.declineProposal(ALICE, PROPOSAL, NOW, definitions)).toMatchObject({ ok: false, refusal: 'proposal_not_found', log: { outcome: 'proposal_not_found' } });
    expect(db.saveStep).not.toHaveBeenCalled();
  });

  it('another request wrote first, a confirmation among them: the proposal is no longer there to decline', async () => {
    waiting();
    db.saveStep.mockRejectedValue(new db.AssistantBusyError());
    expect(await decline.declineProposal(ALICE, PROPOSAL, NOW, definitions)).toEqual({ ok: false, refusal: 'proposal_not_found', log: { conversationId: ID, outcome: 'lost_the_race', proposalId: PROPOSAL } });
  });

  it('any other failure of the table is thrown', async () => {
    waiting();
    db.saveStep.mockRejectedValue(new Error('DynamoDB is down'));
    await expect(decline.declineProposal(ALICE, PROPOSAL, NOW, definitions)).rejects.toThrow('DynamoDB is down');
  });

  it('with the tools of the deployment, a conversation of other tools has no proposal', async () => {
    waiting();
    expect(await decline.declineProposal(ALICE, PROPOSAL, NOW)).toMatchObject({ ok: false, refusal: 'proposal_not_found' });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('GET /assistant/conversation and a proposal (6)', () => {
  const definitions = TOOLS.map((tool) => tool.definition);
  const show = async () => (await conversations.showConversation(ALICE, NOW, definitions)).reply;

  it('shows the proposal that waits, with its buttons and no outcome', async () => {
    waiting();
    expect(await show()).toMatchObject({ status: 'awaiting_confirmation', activity: null, proposal: { proposalId: PROPOSAL, confirmLabel: IT.confirmLabel, actions: [{ summary: SUMMARY, outcome: null, error: null }] } });
  });

  it('shows the settled proposal with its outcomes', async () => {
    const settled: Proposal = { ...STORED_PROPOSAL, changes: [{ ...STORED_PROPOSAL.changes[0]!, outcome: 'refused', error: 'slot_taken' }] };
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ proposal: settled }), messages: WAITING_MESSAGES });
    expect(await show()).toMatchObject({ status: 'idle', proposal: { actions: [{ summary: SUMMARY, outcome: 'refused', error: 'slot_taken' }] } });
  });

  it('a proposal a confirmation is running is shown as a step under way, not as waiting', async () => {
    waiting({}, 30_999);
    expect(await show()).toMatchObject({ status: 'working', activity: expect.any(String), proposal: { actions: [{ outcome: null }] } });
  });

  it('a proposal taken and never finished is shown with the outcome unknown, the conversation as waiting for its step', async () => {
    waiting({}, 31_000);
    expect(await show()).toMatchObject({ status: 'working', proposal: { actions: [{ summary: SUMMARY, outcome: 'unknown', error: null }] } });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the log lines of a proposal (10.1)', () => {
  it('the step that made a proposal names the changes proposed, and nothing of their input or wording', async () => {
    idle();
    claude.askStep.mockResolvedValue(asksFor(LOOK, BOOK));
    const result = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS);
    expect(result.log).toMatchObject({ proposalId: expect.stringMatching(ULID), proposed: ['book'] });
    expectNoText(result.log);
  });

  it("the confirmation's line holds the proposal's id and, for each change, the tool, the route's status and the time: no input, no note, no summary, no text", async () => {
    waiting();
    const result = await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS);
    expect(result.log).toMatchObject({ proposalId: PROPOSAL, changes: [{ name: 'book', status: 201, ms: 0 }] });
    expectNoText(result.log);
  });

  it('nor do the lines of a refused change, a decline, a dropped proposal and one settled as unknown', async () => {
    waiting();
    bookHandler.mockImplementation(() => routeAnswer({ error: 'slot_taken', message: `No: ${NOTE}` }, 409));
    expectNoText((await confirm.confirmProposal(ALICE, PROPOSAL, NOW, REQUEST, TOOLS, HANDLERS)).log);
    waiting();
    expectNoText((await decline.declineProposal(ALICE, PROPOSAL, NOW, TOOLS.map((tool) => tool.definition))).log);
    waiting();
    expectNoText((await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST, TOOLS)).log);
    waiting({}, 40_000);
    expectNoText((await exchange.continueExchange(ALICE, NOW, REQUEST, TOOLS)).log);
  });

  // The tools of the deployment, their two read routes replaced: alice asks to cancel one
  // appointment, move another and set a note, in one answer.
  it('with the three appointment tools: the lines name the tools and hold no id of an appointment, no name of a person, no note, no date and no summary', async () => {
    const { DEFINITIONS } = await import('../../../src/assistant/tools/list');
    const FIRST = '01JD0000000000000000APPT01';
    const SECOND = '01JD0000000000000000APPT02';
    const THIRD = '01JD0000000000000000APPT03';
    const SECRET = 'Tell nobody about the forms';
    const TYPE = '01JD00000000000000000TYPE1';
    const appointment = (appointmentId: string, day: number) => ({
      appointmentId,
      date: `2026-11-${day}`,
      start: `2026-11-${day}T09:00:00.000Z`,
      end: `2026-11-${day}T10:00:00.000Z`,
      typeId: TYPE,
      typeName: 'Visit',
      note: 'An older note',
      status: 'booked',
      cancellableUntil: `2026-11-${day - 1}T09:00:00.000Z`,
    });
    readRoutes.listAppointments.mockImplementation(() => routeAnswer({ appointments: [appointment(FIRST, 24), appointment(SECOND, 25), appointment(THIRD, 26)] }));
    readRoutes.getCalendar.mockImplementation(() =>
      routeAnswer({
        days: [{ date: '2026-11-27', weekday: 5, windows: [{ start: '2026-11-27T08:00:00.000Z', end: '2026-11-27T11:00:00.000Z', typeId: TYPE, typeName: 'Visit' }], slots: [{ start: '2026-11-27T08:00:00.000Z', end: '2026-11-27T09:00:00.000Z', typeId: TYPE, capacity: 1, placesLeft: 1 }], busy: [] }],
        appointments: [],
      }),
    );
    const mark = prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(ALICE, 'Europe/Rome'), toolsForClaude(DEFINITIONS, 'user'));
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: mark }), messages: EARLIER });
    claude.askStep.mockResolvedValue(
      asksFor(
        use('toolu_cancel', 'cancel_appointment', { calendarId: CALENDAR, appointmentId: FIRST }),
        use('toolu_move', 'change_appointment', { calendarId: CALENDAR, appointmentId: SECOND, date: '2026-11-27', time: '09:00' }),
        use('toolu_note', 'set_appointment_note', { calendarId: CALENDAR, appointmentId: THIRD, note: SECRET }),
      ),
    );
    const forbidden = [FIRST, SECOND, THIRD, SECRET, 'An older note', 'alice', 'Visit', '2026-11-2', 'novembre', CLAUDE_SAID, TEXT];
    const clean = (log: unknown) => {
      for (const text of forbidden) expect(JSON.stringify(log)).not.toContain(text);
    };

    const proposed = await exchange.sendMessage(ALICE, { text: TEXT }, NOW, REQUEST);

    // The three changes read the appointments once between them, and the move the day it goes to.
    expect(readRoutes.listAppointments).toHaveBeenCalledTimes(1);
    expect(readRoutes.getCalendar).toHaveBeenCalledTimes(1);
    const stored = steps()[0]?.proposal as Proposal;
    expect(inCalendar(stored.changes)).toEqual([
      "Annullare l'appuntamento di martedì 24 novembre 2026, dalle 10:00 alle 11:00 (Visit).",
      "Spostare l'appuntamento di mercoledì 25 novembre 2026, dalle 10:00 alle 11:00 (Visit), a venerdì 27 novembre 2026, dalle 09:00 alle 10:00 (Visit).",
      `Impostare la nota dell'appuntamento di giovedì 26 novembre 2026, dalle 10:00 alle 11:00 (Visit): «${SECRET}» Sostituisce la nota: «An older note»`,
    ]);
    expect(proposed.log).toMatchObject({
      outcome: 'proposal',
      proposed: ['cancel_appointment', 'change_appointment', 'set_appointment_note'],
      tools: [
        { name: 'cancel_appointment', status: 200, ms: 0, proposed: true },
        { name: 'change_appointment', status: 200, ms: 0, proposed: true },
        { name: 'set_appointment_note', status: 200, ms: 0, proposed: true },
      ],
    });
    clean(proposed.log);

    const read = conversation({ promptVersion: mark, status: 'awaiting_confirmation', proposal: stored, nextSeq: 7 });
    db.readConversation.mockResolvedValue({ version: 3, conversation: read, messages: WAITING_MESSAGES });
    const cancel = vi.fn(() => routeAnswer({ ...appointment(FIRST, 24), status: 'cancelled', cancellableUntil: null }));
    const move = vi.fn(() => routeAnswer({ error: 'slot_taken', message: `No: ${SECRET}` }, 409));
    const note = vi.fn(() => routeAnswer({ ...appointment(THIRD, 26), note: SECRET }));
    const confirmed = await confirm.confirmProposal(ALICE, stored.proposalId, NOW, REQUEST, undefined, { cancel_appointment: cancel, change_appointment: move, set_appointment_note: note });

    // The proposal stored each request with its calendar: the route, the address and the path
    // parameter the handler reads the calendar from.
    expect(stored.changes.map((change) => change.call)).toMatchObject([
      { routeKey: 'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel', path: `/calendars/${CALENDAR}/appointments/${FIRST}/cancel`, pathParameters: { appointmentId: FIRST, calendarId: CALENDAR } },
      { routeKey: 'POST /calendars/{calendarId}/appointments/{appointmentId}/change', path: `/calendars/${CALENDAR}/appointments/${SECOND}/change`, pathParameters: { appointmentId: SECOND, calendarId: CALENDAR } },
      { routeKey: 'PATCH /calendars/{calendarId}/appointments/{appointmentId}', path: `/calendars/${CALENDAR}/appointments/${THIRD}`, pathParameters: { appointmentId: THIRD, calendarId: CALENDAR } },
    ]);

    // Each route was sent exactly what the proposal stored.
    expect(cancel.mock.calls[0]).toMatchObject([{ routeKey: 'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel', pathParameters: { appointmentId: FIRST, calendarId: CALENDAR } }]);
    expect(move.mock.calls[0]).toMatchObject([{ pathParameters: { appointmentId: SECOND }, body: JSON.stringify({ start: '2026-11-27T08:00:00.000Z' }) }]);
    expect(note.mock.calls[0]).toMatchObject([{ routeKey: 'PATCH /calendars/{calendarId}/appointments/{appointmentId}', pathParameters: { appointmentId: THIRD, calendarId: CALENDAR }, body: JSON.stringify({ note: SECRET }) }]);
    // The handler of each gets the event of that request, the calendar in its path parameters.
    expect(move.mock.calls[0]).toMatchObject([{ rawPath: `/calendars/${CALENDAR}/appointments/${SECOND}/change`, pathParameters: { appointmentId: SECOND, calendarId: CALENDAR } }]);
    expect(confirmed.log).toMatchObject({
      proposalId: stored.proposalId,
      changes: [
        { name: 'cancel_appointment', status: 200, ms: 0 },
        { name: 'change_appointment', status: 409, ms: 0 },
        { name: 'set_appointment_note', status: 200, ms: 0 },
      ],
    });
    clean(confirmed.log);
  });

  // The tools of the deployment, their read routes replaced: the Administrator asks, in one
  // answer, to create a type, change a setting, book for a User, delete a type and rename one.
  it("with the Administrator's tools: one proposal mixes them, a type in use is refused at the confirmation, and the lines hold nothing of the User booked for (no identifier, no name), no setting's value, no type's name and no summary", async () => {
    const { DEFINITIONS } = await import('../../../src/assistant/tools/list');
    const VISIT = '01JD00000000000000000TYPE1';
    const CHECKUP = '01JD00000000000000000TYPE2';
    const MADE = '01JD00000000000000000TYPE3';
    // The identifier of the User booked for, as the list of the calendar's Users gives it.
    const ROBERTA = '33333333-3333-4333-8333-333333333333';
    const type = (typeId: string, name: string) => ({ typeId, name, createdAt: AT, updatedAt: AT });
    const settings = { timeZone: 'Europe/Rome', cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null, updatedAt: null, updatedBy: null };
    readRoutes.listTypes.mockImplementation(() => routeAnswer({ types: [type(CHECKUP, 'Checkup'), type(VISIT, 'Visit')] }));
    readRoutes.getSettings.mockImplementation(() => routeAnswer(settings));
    readRoutes.listUsers.mockImplementation(() => routeAnswer({ users: [{ userId: ROBERTA, email: 'roberta@example.com', invitedAt: AT, status: 'accepted', givenName: 'Roberta', familyName: 'Neri', address: 'Via Roma 3', acceptedAt: AT }] }));
    readRoutes.getCalendar.mockImplementation(() =>
      routeAnswer({
        days: [{ date: '2026-11-27', weekday: 5, windows: [{ start: '2026-11-27T08:00:00.000Z', end: '2026-11-27T11:00:00.000Z', typeId: VISIT, typeName: 'Visit' }], slots: [{ start: '2026-11-27T08:00:00.000Z', end: '2026-11-27T09:00:00.000Z', typeId: VISIT, capacity: 1, placesLeft: 1 }], busy: [] }],
        appointments: [],
      }),
    );
    const mark = prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(ADMIN, 'Europe/Rome'), toolsForClaude(DEFINITIONS, 'admin'));
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: mark }), messages: EARLIER });
    claude.askStep.mockResolvedValue(
      asksFor(
        use('toolu_create', 'create_type', { calendarId: CALENDAR, name: 'Telefonata' }),
        use('toolu_settings', 'update_settings', { calendarId: CALENDAR, bookingHorizonDays: 317 }),
        use('toolu_book', 'book_appointment', { calendarId: CALENDAR, userId: ROBERTA, date: '2026-11-27', time: '09:00' }),
        use('toolu_delete', 'delete_type', { calendarId: CALENDAR, typeId: VISIT }),
        use('toolu_rename', 'edit_type', { calendarId: CALENDAR, typeId: CHECKUP, name: 'Controllo' }),
      ),
    );
    const forbidden = ['roberta', 'Roberta', 'Neri', ROBERTA, 'Telefonata', 'Controllo', 'Checkup', 'Visit', '317', VISIT, CHECKUP, MADE, '2026-11-2', 'novembre', 'impostazioni', CLAUDE_SAID, TEXT];
    const clean = (log: unknown) => {
      for (const text of forbidden) expect(JSON.stringify(log)).not.toContain(text);
    };

    const proposed = await exchange.sendMessage(ADMIN, { text: TEXT }, NOW, REQUEST);

    // The three changes of types read the types once between them.
    expect(readRoutes.listTypes).toHaveBeenCalledTimes(1);
    expect(readRoutes.getSettings).toHaveBeenCalledTimes(1);
    expect(readRoutes.listUsers).toHaveBeenCalledTimes(1);
    expect(readRoutes.getCalendar).toHaveBeenCalledTimes(1);
    const stored = steps()[0]?.proposal as Proposal;
    expect(inCalendar(stored.changes)).toEqual([
      'Creare il tipo di appuntamento «Telefonata».',
      'Modificare le impostazioni. Orizzonte di prenotazione: da 56 giorni a 317 giorni.',
      'Prenotare per Roberta Neri un appuntamento per venerdì 27 novembre 2026, dalle 09:00 alle 10:00 (Visit).',
      'Eliminare il tipo di appuntamento «Visit».',
      'Rinominare il tipo di appuntamento «Checkup» in «Controllo».',
    ]);
    const NAMES = ['create_type', 'update_settings', 'book_appointment', 'delete_type', 'edit_type'];
    expect(proposed.log).toMatchObject({ outcome: 'proposal', proposed: NAMES, tools: NAMES.map((name) => ({ name, status: 200, ms: 0, proposed: true })) });
    clean(proposed.log);

    const read = conversation({ promptVersion: mark, status: 'awaiting_confirmation', proposal: stored, nextSeq: 7 });
    db.readConversation.mockResolvedValue({ version: 3, conversation: read, messages: WAITING_MESSAGES });
    db.takeProposal.mockResolvedValue({ ...read, executing: { proposalId: stored.proposalId, at: NOW } });
    const create = vi.fn(() => routeAnswer(type(MADE, 'Telefonata'), 201));
    const save = vi.fn(() => routeAnswer({ ...settings, bookingHorizonDays: 317 }));
    const book = vi.fn(() => routeAnswer({ appointmentId: '01JD0000000000000000APPT01', user: { userId: ROBERTA, givenName: 'Roberta', familyName: 'Neri' }, date: '2026-11-27', start: '2026-11-27T08:00:00.000Z', end: '2026-11-27T09:00:00.000Z', typeId: VISIT, typeName: 'Visit', note: null, status: 'booked', cancellableUntil: null }, 201));
    // The type is in use, by the appointment just booked: the route says so, under its lock.
    const remove = vi.fn(() => routeAnswer({ error: 'type_in_use', message: 'The type is still used by availability or by appointments that have not ended' }, 409));
    const rename = vi.fn(() => routeAnswer(type(CHECKUP, 'Controllo')));
    const confirmed = await confirm.confirmProposal(ADMIN, stored.proposalId, NOW, REQUEST, undefined, { create_type: create, update_settings: save, book_appointment: book, delete_type: remove, edit_type: rename });

    // Each route was sent exactly what the proposal stored, with the Administrator's identity.
    expect(create.mock.calls[0]).toMatchObject([{ routeKey: 'POST /calendars/{calendarId}/types', body: JSON.stringify({ name: 'Telefonata' }) }]);
    expect(save.mock.calls[0]).toMatchObject([
      { routeKey: 'PUT /calendars/{calendarId}/settings', body: JSON.stringify({ cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 317, maxFutureAppointmentsPerUser: null }) },
    ]);
    expect(book.mock.calls[0]).toMatchObject([{ routeKey: 'POST /calendars/{calendarId}/appointments', body: JSON.stringify({ start: '2026-11-27T08:00:00.000Z', userId: ROBERTA }) }]);
    expect(remove.mock.calls[0]).toMatchObject([{ routeKey: 'DELETE /calendars/{calendarId}/types/{typeId}', pathParameters: { typeId: VISIT, calendarId: CALENDAR } }]);
    expect(rename.mock.calls[0]).toMatchObject([{ routeKey: 'PUT /calendars/{calendarId}/types/{typeId}', pathParameters: { typeId: CHECKUP, calendarId: CALENDAR }, body: JSON.stringify({ name: 'Controllo' }) }]);
    expect(getClaims((book.mock.calls[0] as unknown[])[0] as Parameters<typeof getClaims>[0])).toEqual({ ok: true, value: { sub: 'sub-admin', groups: [] } });

    // One change refused does not stop the others: each has its own outcome.
    const settled = steps().at(1)?.proposal as Proposal;
    expect(settled.changes.map((change) => [change.tool, change.outcome, change.error])).toEqual([
      ['create_type', 'done', null],
      ['update_settings', 'done', null],
      ['book_appointment', 'done', null],
      ['delete_type', 'refused', 'type_in_use'],
      ['edit_type', 'done', null],
    ]);
    expect(confirmed.log).toMatchObject({
      proposalId: stored.proposalId,
      changes: [
        { name: 'create_type', status: 201, ms: 0 },
        { name: 'update_settings', status: 200, ms: 0 },
        { name: 'book_appointment', status: 201, ms: 0 },
        { name: 'delete_type', status: 409, ms: 0 },
        { name: 'edit_type', status: 200, ms: 0 },
      ],
    });
    clean(confirmed.log);
  });

  it("two changes of one answer on the same type, or to the same name, or two of the settings, are not proposed", async () => {
    const { DEFINITIONS } = await import('../../../src/assistant/tools/list');
    const VISIT = '01JD00000000000000000TYPE1';
    readRoutes.listTypes.mockImplementation(() => routeAnswer({ types: [{ typeId: VISIT, name: 'Visit', createdAt: AT, updatedAt: AT }] }));
    readRoutes.getSettings.mockImplementation(() => routeAnswer({ timeZone: 'Europe/Rome', cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: null }));
    const mark = prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(ADMIN, 'Europe/Rome'), toolsForClaude(DEFINITIONS, 'admin'));
    const ask = async (...blocks: ReturnType<typeof use>[]) => {
      db.saveStep.mockClear();
      db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: mark }), messages: EARLIER });
      claude.askStep.mockResolvedValue(asksFor(...blocks));
      return (await exchange.sendMessage(ADMIN, { text: TEXT }, NOW, REQUEST)).log;
    };

    expect(await ask(use('a', 'edit_type', { calendarId: CALENDAR, typeId: VISIT, name: 'Check-up' }), use('b', 'delete_type', { calendarId: CALENDAR, typeId: VISIT }))).toMatchObject({
      tools: [{ name: 'edit_type', notRun: 'not_proposed' }, { name: 'delete_type', notRun: 'same_thing_twice' }],
    });
    expect(await ask(use('a', 'create_type', { calendarId: CALENDAR, name: 'Check-up' }), use('b', 'edit_type', { calendarId: CALENDAR, typeId: VISIT, name: 'check-UP' }))).toMatchObject({
      tools: [{ name: 'create_type', notRun: 'not_proposed' }, { name: 'edit_type', notRun: 'same_thing_twice' }],
    });
    expect(await ask(use('a', 'update_settings', { calendarId: CALENDAR, bookingHorizonDays: 40 }), use('b', 'update_settings', { calendarId: CALENDAR, cancellationNoticeHours: 72 }))).toMatchObject({
      tools: [{ name: 'update_settings', notRun: 'not_proposed' }, { name: 'update_settings', notRun: 'same_thing_twice' }],
    });
    expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
  });

  // The tools of the deployment, their read routes replaced. Tuesday 24 November 2026 has a
  // morning and an afternoon from the weekly patterns and an extra window from 15:00 to 17:00
  // inside nothing else. The Administrator asks to block 14:00 to 16:00, and Claude asks, in one
  // answer, for the day's own hours, the deletion of the extra window and a new one for the hour
  // of it that stays open.
  describe('blocking time: the hours of a day and its extra window in one proposal', () => {
    const VISIT = '01JD00000000000000000TYPE1';
    const EXTRA = '01JD000000000000000000W1ND';
    const MADE = '01JD000000000000000000W2ND';
    const DAY = '2026-11-24';
    const window = (start: string, end: string, source: string, sourceId: string) => ({ start: `${DAY}T${start}:00.000Z`, end: `${DAY}T${end}:00.000Z`, typeId: VISIT, typeName: 'Visit', source, sourceId });
    // Wall-clock 09:00-12:00 and 16:00-19:00 from the patterns, and the extra window 14:00-16:00: an hour ahead of UTC.
    const view = { timeZone: 'Europe/Rome', from: DAY, to: DAY, generatedAt: NOW, days: [{ date: DAY, weekday: 2, hasOverride: false, slots: [], busy: [], windows: [window('08:00', '11:00', 'pattern', 'p1'), window('13:00', '15:00', 'one_off', EXTRA), window('15:00', '18:00', 'pattern', 'p2')] }], appointments: [] };
    const LEFT = [
      { start: '09:00', end: '12:00', typeId: VISIT },
      { start: '17:00', end: '19:00', typeId: VISIT },
    ];
    const OVERRIDE = use('toolu_override', 'set_date_override', { calendarId: CALENDAR, date: DAY, windows: LEFT });
    const DELETE = use('toolu_delete', 'delete_one_off_window', { calendarId: CALENDAR, date: DAY, windowId: EXTRA });
    const CREATE = use('toolu_create', 'create_one_off_window', { calendarId: CALENDAR, date: DAY, start: '14:00', end: '15:00', typeId: VISIT });
    const forbidden = ['roberta', 'Visit', VISIT, EXTRA, MADE, '2026-11-2', '09:00', '14:00', '17:00', 'novembre', 'orari', 'finestra', '01JD0000000000000000APPT', CLAUDE_SAID, TEXT];
    const clean = (log: unknown) => {
      for (const text of forbidden) expect(JSON.stringify(log)).not.toContain(text);
    };
    let mark: string;

    beforeEach(async () => {
      const { DEFINITIONS } = await import('../../../src/assistant/tools/list');
      readRoutes.listTypes.mockImplementation(() => routeAnswer({ types: [{ typeId: VISIT, name: 'Visit', createdAt: AT, updatedAt: AT }] }));
      readRoutes.getCalendar.mockImplementation(() => routeAnswer(view));
      readRoutes.listPatterns.mockImplementation(() => routeAnswer({ patterns: [] }));
      mark = prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(ADMIN, 'Europe/Rome'), toolsForClaude(DEFINITIONS, 'admin'));
      db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: mark }), messages: EARLIER });
    });

    it('the three changes of one date make one proposal, on one reading of the day and of the types; a refusal with the appointments in the way gives Claude the list, small, and the lines hold none of it', async () => {
      claude.askStep.mockResolvedValue(asksFor(OVERRIDE, DELETE, CREATE));

      const proposed = await exchange.sendMessage(ADMIN, { text: TEXT }, NOW, REQUEST);

      expect(readRoutes.getCalendar).toHaveBeenCalledTimes(1);
      expect(readRoutes.listTypes).toHaveBeenCalledTimes(1);
      const stored = steps()[0]?.proposal as Proposal;
      expect(inCalendar(stored.changes)).toEqual([
        "Impostare gli orari di martedì 24 novembre 2026, solo per questo giorno. Com'è ora (dagli orari settimanali): 09:00–12:00 (Visit), 16:00–19:00 (Visit). " +
          'Come diventerebbe: 09:00–12:00 (Visit), 17:00–19:00 (Visit). La finestra aggiuntiva 14:00–16:00 (Visit) di questo giorno non cambia.',
        'Eliminare la finestra aggiuntiva di martedì 24 novembre 2026, dalle 14:00 alle 16:00 (Visit).',
        'Creare una finestra aggiuntiva per martedì 24 novembre 2026, dalle 14:00 alle 15:00 (Visit).',
      ]);
      const NAMES = ['set_date_override', 'delete_one_off_window', 'create_one_off_window'];
      expect(proposed).toMatchObject({ ok: true, reply: { status: 'awaiting_confirmation', proposal: { question: 'Conferma queste 3 modifiche?' } } });
      expect(proposed.log).toMatchObject({ outcome: 'proposal', proposed: NAMES, tools: NAMES.map((name) => ({ name, status: 200, ms: 0, proposed: true })) });
      clean(proposed.log);

      const read = conversation({ promptVersion: mark, status: 'awaiting_confirmation', proposal: stored, nextSeq: 7 });
      db.readConversation.mockResolvedValue({ version: 3, conversation: read, messages: WAITING_MESSAGES });
      db.takeProposal.mockResolvedValue({ ...read, executing: { proposalId: stored.proposalId, at: NOW } });
      // Two appointments lie in the hours that would close: the route lists them, as instants.
      const conflicts = [
        { appointmentId: '01JD0000000000000000APPT01', userId: 'sub-roberta', start: `${DAY}T15:00:00.000Z`, end: `${DAY}T16:00:00.000Z` },
        { appointmentId: '01JD0000000000000000APPT02', userId: 'sub-roberta', start: `${DAY}T22:00:00.000Z`, end: `${DAY}T23:00:00.000Z` },
      ];
      const set = vi.fn(() => routeAnswer({ error: 'availability_conflict', message: '2 appointments would fall outside the availability', conflicts }, 409));
      const remove = vi.fn(() => Promise.resolve({ statusCode: 204 }));
      const create = vi.fn(() => routeAnswer({ windowId: MADE, date: DAY, start: '14:00', end: '15:00', typeId: VISIT, createdAt: NOW }, 201));
      const confirmed = await confirm.confirmProposal(ADMIN, stored.proposalId, NOW, REQUEST, undefined, { set_date_override: set, delete_one_off_window: remove, create_one_off_window: create });

      // Each route was sent exactly what the proposal stored, in the order asked.
      expect(set.mock.calls[0]).toMatchObject([{ routeKey: 'PUT /calendars/{calendarId}/overrides/{date}', pathParameters: { date: DAY, calendarId: CALENDAR }, body: JSON.stringify({ windows: LEFT }) }]);
      expect(remove.mock.calls[0]).toMatchObject([{ routeKey: 'DELETE /calendars/{calendarId}/windows/{windowId}', pathParameters: { windowId: EXTRA, calendarId: CALENDAR } }]);
      expect(create.mock.calls[0]).toMatchObject([{ routeKey: 'POST /calendars/{calendarId}/windows', body: JSON.stringify({ date: DAY, start: '14:00', end: '15:00', typeId: VISIT }) }]);

      const settled = steps().at(1)!;
      expect((settled.proposal as Proposal).changes.map((change) => [change.tool, change.outcome, change.error])).toEqual([
        ['set_date_override', 'refused', 'availability_conflict'],
        ['delete_one_off_window', 'done', null],
        ['create_one_off_window', 'done', null],
      ]);
      // What Claude is given: the refusal with each appointment as its id, whose it is, its local
      // date and wall-clock times (the second ends at the midnight that closes the day); then the
      // two changes that were made.
      const results = (settled.messages[0]?.content as { content: { content: string; is_error?: true }[] }).content;
      expect(results[0]?.is_error).toBe(true);
      expect(JSON.parse(results[0]!.content)).toEqual({
        error: 'availability_conflict',
        message: '2 appointments would fall outside the availability',
        conflicts: [
          { id: '01JD0000000000000000APPT01', userId: 'sub-roberta', date: DAY, start: '16:00', end: '17:00' },
          { id: '01JD0000000000000000APPT02', userId: 'sub-roberta', date: DAY, start: '23:00', end: '24:00' },
        ],
      });
      expect(JSON.parse(results[1]!.content)).toMatchObject({ outcome: 'done', deleted: true });
      expect(JSON.parse(results[2]!.content)).toMatchObject({ outcome: 'done', window: { id: MADE, date: DAY, start: '14:00', end: '15:00' } });
      expect(confirmed.log).toMatchObject({
        proposalId: stored.proposalId,
        changes: [
          { name: 'set_date_override', status: 409, ms: 0 },
          { name: 'delete_one_off_window', status: 204, ms: 0 },
          { name: 'create_one_off_window', status: 201, ms: 0 },
        ],
      });
      clean(confirmed.log);
    });

    it('with the pattern tools: a pattern created and another deleted in one proposal, and the lines hold no weekday, hour, date or id', async () => {
      const PATTERN = '01JD000000000000000000PAT1';
      readRoutes.listPatterns.mockImplementation(() => routeAnswer({ patterns: [{ patternId: PATTERN, weekday: 2, start: '09:00', end: '12:00', typeId: VISIT, validFrom: '2026-11-02', validUntil: null, createdAt: AT, updatedAt: AT }] }));
      claude.askStep.mockResolvedValue(
        asksFor(use('toolu_new', 'create_pattern', { calendarId: CALENDAR, weekday: 'Thursday', start: '14:00', end: '17:00', typeId: VISIT, validFrom: '2026-11-26' }), use('toolu_old', 'delete_pattern', { calendarId: CALENDAR, patternId: PATTERN })),
      );
      const proposed = await exchange.sendMessage(ADMIN, { text: TEXT }, NOW, REQUEST);
      expect(inCalendar((steps()[0]?.proposal as Proposal).changes)).toEqual([
        'Creare un orario settimanale: ogni giovedì, dalle 14:00 alle 17:00 (Visit), valido da giovedì 26 novembre 2026, senza scadenza.',
        "Eliminare l'orario settimanale: ogni martedì, dalle 09:00 alle 12:00 (Visit), valido da lunedì 2 novembre 2026, senza scadenza.",
      ]);
      expect(proposed.log).toMatchObject({ outcome: 'proposal', proposed: ['create_pattern', 'delete_pattern'] });
      for (const text of [...forbidden, PATTERN, 'Thursday', 'giovedì', 'martedì']) expect(JSON.stringify(proposed.log)).not.toContain(text);
    });

    it('two changes of one answer on the same pattern, the hours of the same date, the same extra window, or the same new pattern or window, are not proposed', async () => {
      const PATTERN = '01JD000000000000000000PAT1';
      const pattern = { weekday: 'Tuesday', start: '09:00', end: '12:00', typeId: VISIT, validFrom: '2026-11-02', validUntil: null };
      readRoutes.listPatterns.mockImplementation(() => routeAnswer({ patterns: [{ patternId: PATTERN, ...pattern, weekday: 2, createdAt: AT, updatedAt: AT }] }));
      readRoutes.getCalendar.mockImplementation(() => routeAnswer({ ...view, days: [{ ...view.days[0], hasOverride: true }] }));
      const ask = async (...blocks: ReturnType<typeof use>[]) => {
        db.saveStep.mockClear();
        claude.askStep.mockResolvedValue(asksFor(...blocks));
        return ((await exchange.sendMessage(ADMIN, { text: TEXT }, NOW, REQUEST)).log as unknown as { tools: { name: string; notRun?: string }[] }).tools.map((tool) => [tool.name, tool.notRun]);
      };
      const refused = (first: string, second: string) => [
        [first, 'not_proposed'],
        [second, 'same_thing_twice'],
      ];

      expect(await ask(use('a', 'update_pattern', { calendarId: CALENDAR, patternId: PATTERN, ...pattern, end: '13:00' }), use('b', 'delete_pattern', { calendarId: CALENDAR, patternId: PATTERN }))).toEqual(refused('update_pattern', 'delete_pattern'));
      expect(await ask(OVERRIDE, use('b', 'delete_date_override', { calendarId: CALENDAR, date: DAY }))).toEqual(refused('set_date_override', 'delete_date_override'));
      expect(await ask(DELETE, use('b', 'delete_one_off_window', { calendarId: CALENDAR, date: DAY, windowId: EXTRA }))).toEqual(refused('delete_one_off_window', 'delete_one_off_window'));
      expect(await ask(CREATE, use('b', 'create_one_off_window', { calendarId: CALENDAR, date: DAY, start: '14:00', end: '15:00', typeId: VISIT }))).toEqual(refused('create_one_off_window', 'create_one_off_window'));
      const fresh = { calendarId: CALENDAR, ...pattern, weekday: 'Friday' };
      expect(await ask(use('a', 'create_pattern', fresh), use('b', 'create_pattern', fresh))).toEqual(refused('create_pattern', 'create_pattern'));
      expect(steps()[0]).toMatchObject({ status: 'working', proposal: null });
      // The same hours on another weekday, and another extra window of the same date, are two things.
      expect(await ask(use('a', 'create_pattern', fresh), use('b', 'create_pattern', { ...fresh, weekday: 'Saturday' }), CREATE, use('d', 'create_one_off_window', { calendarId: CALENDAR, date: DAY, start: '20:00', end: '21:00', typeId: VISIT }))).toEqual([
        ['create_pattern', undefined],
        ['create_pattern', undefined],
        ['create_one_off_window', undefined],
        ['create_one_off_window', undefined],
      ]);
    });
  });
});

// Test names: the rules are those of docs/CONVERSATIONAL_ARCHITECTURE.md section 5.5.
describe('rule 4 and the places of a slot (5.5)', () => {
  // A stand-in for a booking or a move: it takes a place in the slot it names, which had `left`
  // places when it was read, for `who`, over the capacity when `overbook` is true.
  const seat: ChangeTool = {
    definition: {
      name: 'seat',
      description: 'A place of the test.',
      kind: 'change',
      roles: ['admin', 'user'],
      input: () => z.object({ slot: z.string(), left: z.number(), who: z.string(), overbook: z.boolean().optional() }).strict(),
      reads: 'calendar',
    },
    confirmation: {
      read: async (input) => {
        const { slot, left, who, overbook } = input as { slot: string; left: number; who: string; overbook?: boolean };
        return { ok: true, call: { routeKey: 'POST /seat', path: '/seat', body: { slot, who } }, place: { slot, left, who, overbook: overbook === true }, facts: { slot, who } };
      },
      summary: (_texts, facts) => JSON.stringify(facts),
    },
    toModel: (body) => ({ fields: { seated: body } }),
  };
  const SEATS = [calendar, seat];
  const place = (id: string, slot: string, left: number, who: string, overbook?: boolean) => use(id, 'seat', { slot, left, who, ...(overbook !== undefined && { overbook }) });
  const markForSeats = (person: typeof ALICE | typeof ADMIN) =>
    prompt.promptVersion(prompt.INSTRUCTIONS, prompt.contextBlock(person, 'Europe/Rome'), toolsForClaude(SEATS.map((tool) => tool.definition), person.role));
  const ask = async (...blocks: ReturnType<typeof use>[]) => {
    db.readConversation.mockResolvedValue({ version: 3, conversation: conversation({ promptVersion: markForSeats(ADMIN) }), messages: EARLIER });
    claude.askStep.mockResolvedValue(asksFor(...blocks));
    return exchange.sendMessage(ADMIN, { text: TEXT }, NOW, REQUEST, SEATS);
  };
  const errors = () => {
    const step = steps()[0];
    const results = (step?.messages.at(-1)?.content as { content: { content: string }[] }).content;
    return results.map((one) => JSON.parse(one.content) as { error: string; message: string });
  };

  it('two changes into one slot with two places left are proposed together', async () => {
    const result = await ask(place('a', 'slot 10', 2, 'alice'), place('b', 'slot 10', 2, 'bob'));
    expect(result).toMatchObject({ ok: true, reply: { status: 'awaiting_confirmation' }, log: { proposed: ['seat', 'seat'] } });
  });

  it('three into two places left: the third, and every one after it, is refused with the places left; the others are not proposed', async () => {
    const result = await ask(place('a', 'slot 10', 2, 'alice'), place('b', 'slot 10', 2, 'bob'), place('c', 'slot 10', 2, 'carol'), place('d', 'slot 10', 2, 'dan'));
    expect(result.log).toMatchObject({
      tools: [
        { name: 'seat', notRun: 'not_proposed' },
        { name: 'seat', notRun: 'not_proposed' },
        { name: 'seat', notRun: 'same_thing_twice' },
        { name: 'seat', notRun: 'same_thing_twice' },
      ],
    });
    const [, , third] = errors();
    expect(third!.message).toBe(
      'This slot cannot take this change too: 2 places were left in it, and the changes before this one in the same answer take them. Nothing was proposed. Ask for at most 2 changes into this slot.',
    );
  });

  it('one place left: the second is refused, and the message says one place', async () => {
    await ask(place('a', 'slot 10', 1, 'alice'), place('b', 'slot 10', 1, 'bob'));
    expect(errors()[1]!.message).toBe(
      'This slot cannot take this change too: 1 place was left in it, and the changes before this one in the same answer take it. Nothing was proposed. Ask for at most 1 change into this slot.',
    );
  });

  it('the same User twice in one slot is refused, with places left and over the capacity alike', async () => {
    await ask(place('a', 'slot 10', 3, 'alice'), place('b', 'slot 10', 3, 'alice'));
    expect(errors().map((one) => one.error)).toEqual(['not_proposed', 'same_thing_twice']);
    expect(errors()[1]!.message).toContain('a person holds one place at a time');
    db.saveStep.mockClear();
    await ask(place('a', 'slot 10', 0, 'alice', true), place('b', 'slot 10', 0, 'alice', true));
    expect(errors().map((one) => one.error)).toEqual(['not_proposed', 'same_thing_twice']);
  });

  it('a change the Administrator marked overbook is not counted against the places', async () => {
    const result = await ask(place('a', 'slot 10', 1, 'alice'), place('b', 'slot 10', 1, 'bob', true), place('c', 'slot 10', 0, 'carol', true));
    expect(result).toMatchObject({ ok: true, log: { proposed: ['seat', 'seat', 'seat'] } });
  });

  it('another slot is not affected, and the same User may be in two slots', async () => {
    const result = await ask(place('a', 'slot 10', 1, 'alice'), place('b', 'slot 11', 1, 'bob'), place('c', 'slot 12', 1, 'alice'));
    expect(result).toMatchObject({ ok: true, log: { proposed: ['seat', 'seat', 'seat'] } });
  });
});
