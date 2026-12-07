import { assistantTexts } from '@shared-calendar/shared';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { confirmProposal } from '../../../src/assistant/confirm';
import { sendMessage } from '../../../src/assistant/exchange';
import type { Proposal } from '../../../src/assistant/proposal';
import { contextBlock, INSTRUCTIONS, promptVersion, timeLine } from '../../../src/assistant/prompt';
import { DEFINITIONS } from '../../../src/assistant/tools/list';
import { toolsForClaude } from '../../../src/assistant/tools/tool';
import { handler as sendAssistantMessage } from '../../../src/handlers/sendAssistantMessage';
import type { KeyChoice } from '../../../src/lib/anthropic';
import type { Conversation } from '../../../src/lib/assistantDb';
import { gateFake, tokenOf } from './gate';

// The assistant over several calendars (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1), with
// the tools of the deployment. Claude and the conversation's table are replaced, and so is every
// route a tool calls: each is a mock that says which calendar it was asked for and by whom.
// Nothing reaches a network.
const db = vi.hoisted(() => {
  class AssistantBusyError extends Error {}
  return { AssistantBusyError, readConversation: vi.fn(), readDailyUse: vi.fn(), startConversation: vi.fn(), saveStep: vi.fn(), takeProposal: vi.fn(), endConversation: vi.fn() };
});
const claude = vi.hoisted(() => ({ askStep: vi.fn(), askLanguage: vi.fn(), assistantModel: vi.fn(), assistantEffort: vi.fn(), STEP_TIMEOUT_MS: 22_000 }));
const routes = vi.hoisted(() => ({ getMe: vi.fn(), listCalendars: vi.fn(), getSettings: vi.fn(), listUsers: vi.fn(), listTypes: vi.fn(), getCalendar: vi.fn() }));
vi.mock('../../../src/handlers/getMe', () => ({ handler: routes.getMe }));
vi.mock('../../../src/handlers/listCalendars', () => ({ handler: routes.listCalendars }));
vi.mock('../../../src/handlers/getCalendarSettings', () => ({ handler: routes.getSettings }));
vi.mock('../../../src/handlers/listCalendarUsers', () => ({ handler: routes.listUsers }));
vi.mock('../../../src/handlers/listAvailabilityTypes', () => ({ handler: routes.listTypes }));
vi.mock('../../../src/handlers/getCalendar', () => ({ handler: routes.getCalendar }));
vi.mock('../../../src/lib/assistantDb', () => db);
vi.mock('../../../src/lib/anthropic', () => claude);

const ZONE = 'Europe/Rome';
const NOW = '2026-11-21T14:05:00.000Z';
const AT = '2026-11-21T13:00:00.000Z';
const ID = '01JD0000000000000000000001';
const PROPOSAL = '01JD00000000000000000PR0P1';
const TEXT = 'What are the settings of my calendars?';
const SAID = 'I will look.';
const USAGE = { inputTokens: 100, outputTokens: 40, cacheReadTokens: 6000, cacheWriteTokens: 300 };
// The one calendar the person joined, which may use the platform's key: it pays.
const JOINED = [{ calendarId: 'cal-paying', acceptedAt: '2026-01-01T00:00:00.000Z', ownKey: null, globalKeyAllowed: true }];
const REQUEST = { requestId: 'req-9', remainingMs: null, joined: JOINED };

// Four calendars. Pat is the Administrator of the first and a User of the second, Uma a User of
// the first, Nora has none, and the root is a super-user. Nobody but the root has the third, and
// the fourth is being deleted.
const ADA = '00000000000000000000000000';
const BRUNO = '00000000000000000000000001';
const CARLA = '00000000000000000000000002';
const CLOSING = '00000000000000000000000003';
const NOWHERE = '00000000000000000000000009';
const NAMES: Record<string, string> = { [ADA]: 'Studio Ada', [BRUNO]: 'Studio Bruno', [CARLA]: 'Studio Carla', [CLOSING]: 'Studio Chiuso' };
// The calendars that do not have the assistant, as GET /me says of each: none, but in the tests
// that put one here.
const WITHOUT_ASSISTANT = new Set<string>();
const MINE: Record<string, { calendarId: string; role: 'admin' | 'user' }[]> = {
  'sub-pat': [{ calendarId: ADA, role: 'admin' }, { calendarId: BRUNO, role: 'user' }],
  'sub-uma': [{ calendarId: ADA, role: 'user' }],
  'sub-nora': [],
};
const PAT = { sub: 'sub-pat', role: 'admin' as const, superuser: false };
const UMA = { sub: 'sub-uma', role: 'user' as const, superuser: false };
const NORA = { sub: 'sub-nora', role: 'user' as const, superuser: false };
const ROOT = { sub: 'sub-root', role: 'admin' as const, superuser: true };
type Person = typeof PAT | typeof UMA | typeof NORA | typeof ROOT;

type Event = { requestContext: { authorizer: { lambda: { sub: string; groups: string } } }; pathParameters?: { calendarId?: string }; body?: string };
const subOf = (event: Event) => event.requestContext.authorizer.lambda.sub;
const answer = (body: unknown, statusCode = 200) => Promise.resolve({ statusCode, body: JSON.stringify(body) });
// The calendar and the person each call of a route was made for.
const asked = (route: { mock: { calls: unknown[][] } }) => route.mock.calls.map(([event]) => `${subOf(event as Event)} ${(event as Event).pathParameters?.calendarId}`);

const TYPE = '01JD00000000000000000TYPE1';
const SETTINGS = { timeZone: ZONE, cancellationNoticeHours: 24, minBookingNoticeHours: 0, bookingHorizonDays: 56, maxFutureAppointmentsPerUser: 5, updatedAt: AT };
const TUESDAY = {
  timeZone: ZONE,
  from: '2026-11-24',
  to: '2026-11-24',
  generatedAt: NOW,
  days: [
    {
      date: '2026-11-24',
      weekday: 2,
      windows: [{ start: '2026-11-24T08:00:00.000Z', end: '2026-11-24T11:00:00.000Z', typeId: TYPE, typeName: 'Visit' }],
      slots: [{ start: '2026-11-24T09:00:00.000Z', end: '2026-11-24T10:00:00.000Z', typeId: TYPE, capacity: 1, placesLeft: 1 }],
      busy: [],
    },
  ],
  appointments: [],
  busyElsewhere: [],
};

const markOf = (person: Person) => promptVersion(INSTRUCTIONS, contextBlock(person, ZONE), toolsForClaude(DEFINITIONS, person.role));
const conversation = (person: Person, over: Partial<Conversation> = {}): Conversation => ({
  conversationId: ID,
  language: 'it',
  status: 'idle',
  startedAt: AT,
  lastActivityAt: AT,
  messageCount: 1,
  storedBytes: 300,
  nextSeq: 2,
  promptVersion: markOf(person),
  proposal: null,
  executing: null,
  version: 3,
  expiresAt: 1795400000,
  ...over,
});
const EARLIER = [{ seq: 1, at: AT, kind: 'model' as const, content: { role: 'user' as const, content: 'Buongiorno.' } }];
const idle = (person: Person, language: 'it' | 'en' = 'it') => db.readConversation.mockResolvedValue({ version: 3, conversation: conversation(person, { language }), messages: EARLIER });

const use = (id: string, name: string, input: unknown) => ({ type: 'tool_use', id, name, input });
const asksFor = (...blocks: ReturnType<typeof use>[]) => ({
  kind: 'tool_requests',
  content: [{ type: 'text', text: SAID }, ...blocks],
  requests: blocks.map(({ id, name, input }) => ({ id, name, input })),
  usage: USAGE,
});
type Step = { messages: { kind: string; content: unknown }[]; status: string; proposal: Proposal | null };
const steps = () => db.saveStep.mock.calls.map((call) => call[2] as Step);
// What Claude is told of each of its requests in the step: the result's text, and whether it is an error.
const told = () => {
  const results = (steps().at(-1)?.messages.at(-1)?.content as { content: { tool_use_id: string; content: string; is_error?: boolean }[] }).content;
  return Object.fromEntries(results.map((result) => [result.tool_use_id, { text: result.content, error: result.is_error === true }]));
};
// One step in which Claude asks for the tools given, for the person.
const ask = async (person: Person, ...blocks: ReturnType<typeof use>[]) => {
  idle(person);
  claude.askStep.mockResolvedValue(asksFor(...blocks));
  const result = await sendMessage(person, { text: TEXT }, NOW, REQUEST);
  return { result, told: told() };
};
const offered = () => (claude.askStep.mock.calls.at(-1)?.[0] as { tools: { name: string }[] }).tools.map((tool) => tool.name);

const USERS_TOOLS = ['list_my_calendars', 'get_settings', 'list_types', 'get_calendar', 'list_appointments', 'book_appointment', 'cancel_appointment', 'change_appointment', 'set_appointment_note', 'send_calendar_mail'];
const UNKNOWN_FOR_ALL = { error: 'unknown_tool', message: `There is no tool with this name. The tools are: ${DEFINITIONS.map((definition) => definition.name).join(', ')}.` };
const NO_CALENDAR = '{"error":"calendar_not_found","message":"No calendar with this identifier"}';
// Every log of the core in a test, to look at afterwards.
const logs: unknown[] = [];

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  vi.stubEnv('CALENDAR_TIME_ZONE', ZONE);
  vi.stubEnv('ASSISTANT_DAILY_MESSAGE_LIMIT', '10');
  logs.length = 0;
  WITHOUT_ASSISTANT.clear();
  claude.assistantModel.mockReturnValue('claude-sonnet-5-5');
  claude.assistantEffort.mockReturnValue('low');
  claude.askLanguage.mockResolvedValue({ kind: 'language', language: 'en', usage: USAGE });
  claude.askStep.mockResolvedValue({ kind: 'text', content: [{ type: 'text', text: SAID, citations: null }], text: SAID, usage: USAGE });
  db.readDailyUse.mockResolvedValue({ messages: 1, inputTokens: 0, outputTokens: 0 });
  db.saveStep.mockImplementation((_sub, read: Conversation, step: Step) =>
    Promise.resolve({ ...read, status: step.status, proposal: step.proposal, executing: null, nextSeq: read.nextSeq + step.messages.length, version: read.version + 1 }),
  );
  db.startConversation.mockImplementation((_sub, _version, start: { language: 'en' | 'it'; promptVersion: string }, step: Step) =>
    Promise.resolve(conversation(NORA, { ...start, status: step.status as Conversation['status'], nextSeq: 1 + step.messages.length, version: 1 })),
  );
  db.takeProposal.mockImplementation((_sub, read: Conversation, proposalId: string, now: string) => Promise.resolve({ ...read, executing: { proposalId, at: now }, version: read.version + 1 }));
  routes.getMe.mockImplementation((event: Event) =>
    answer({
      id: subOf(event),
      email: 'person@example.com',
      givenName: 'Pat',
      familyName: 'Verdi',
      address: 'Via Roma 1',
      superuser: false,
      calendars: (MINE[subOf(event)] ?? []).map(({ calendarId, role }) => ({ calendarId, name: NAMES[calendarId], role, assistant: !WITHOUT_ASSISTANT.has(calendarId) })),
      invitations: [{ calendarId: CARLA, name: NAMES[CARLA], role: 'user', invitedAt: AT }],
    }),
  );
  routes.listCalendars.mockImplementation((event: Event) =>
    event.requestContext.authorizer.lambda.groups === '["superuser"]'
      ? answer({
          calendars: [ADA, BRUNO, CARLA, CLOSING].map((calendarId) => ({
            calendarId,
            name: NAMES[calendarId],
            state: calendarId === CLOSING ? 'deleting' : 'active',
            createdAt: AT,
            administrator: { email: 'admin@example.com', status: 'accepted' },
            userCount: 1,
          })),
        })
      : answer({ error: 'forbidden', message: 'Not allowed' }, 403),
  );
  routes.getSettings.mockImplementation(() => answer(SETTINGS));
  routes.listUsers.mockImplementation(() => answer({ users: [] }));
  routes.listTypes.mockImplementation(() => answer({ types: [{ typeId: TYPE, name: 'Visit', capacity: 1, createdAt: AT, updatedAt: AT }] }));
  routes.getCalendar.mockImplementation(() => answer(TUESDAY));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('the tools offered (11.1)', () => {
  it("the Administrator of one calendar who is a User of another, and a super-user, are offered both lists; a User of every calendar and a person with none, the User's alone", async () => {
    for (const person of [PAT, ROOT]) {
      idle(person);
      await sendMessage(person, { text: TEXT }, NOW, REQUEST);
      expect(offered()).toEqual(DEFINITIONS.map((definition) => definition.name));
      expect(offered()).toHaveLength(23);
    }
    for (const person of [UMA, NORA]) {
      idle(person);
      await sendMessage(person, { text: TEXT }, NOW, REQUEST);
      expect(offered()).toEqual(USERS_TOOLS);
    }
    // The mark of a conversation follows the list offered, and nothing else of the person.
    expect(markOf(PAT)).toBe(markOf(ROOT));
    expect(markOf(UMA)).toBe(markOf(NORA));
    expect(markOf(PAT)).not.toBe(markOf(UMA));
  });
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('a person who administers one calendar and is a User of another (11.1, K21)', () => {
  it("list_my_calendars gives both with the role in each, through the person's own route, and nothing of the account or of an invitation", async () => {
    const { told: results, result } = await ask(PAT, use('a', 'list_my_calendars', {}));
    expect(JSON.parse(results.a!.text)).toEqual({
      calendars: [
        { calendarId: ADA, name: 'Studio Ada', role: 'admin' },
        { calendarId: BRUNO, name: 'Studio Bruno', role: 'user' },
      ],
    });
    for (const hidden of ['@', 'Verdi', 'Via Roma', 'sub-pat', 'Carla', CARLA]) expect(results.a!.text).not.toContain(hidden);
    expect(routes.getMe).toHaveBeenCalledTimes(1);
    expect(routes.listCalendars).not.toHaveBeenCalled();
    expect(result.log).toMatchObject({ tools: [{ name: 'list_my_calendars', status: 200 }] });
    logs.push(result.log);
    for (const hidden of ['Studio', 'example.com', 'Verdi', TEXT, SAID]) expect(JSON.stringify(logs)).not.toContain(hidden);
  });

  it("a User's tool runs on both calendars, each call for its own calendar and as the person; the person's calendars are read once for the step", async () => {
    const { told: results, result } = await ask(PAT, use('a', 'get_settings', { calendarId: ADA }), use('b', 'get_settings', { calendarId: BRUNO }));
    expect(results.a!.error).toBe(false);
    expect(results.b!.error).toBe(false);
    expect(asked(routes.getSettings)).toEqual([`sub-pat ${ADA}`, `sub-pat ${BRUNO}`]);
    expect(routes.getMe).toHaveBeenCalledTimes(1);
    expect(result.log).toMatchObject({ tools: [{ name: 'get_settings', status: 200 }, { name: 'get_settings', status: 200 }] });
  });

  it("an Administrator's tool runs where the person is the Administrator; where they are a User it is answered, byte for byte, as a tool that does not exist, and no route of that calendar is called", async () => {
    const { told: results, result } = await ask(PAT, use('a', 'list_users', { calendarId: ADA }), use('b', 'list_users', { calendarId: BRUNO }), use('c', 'make_coffee', { calendarId: BRUNO }));
    expect(results.a!.error).toBe(false);
    expect(asked(routes.listUsers)).toEqual([`sub-pat ${ADA}`]);
    expect(results.b).toEqual(results.c);
    expect(results.b).toEqual({ text: JSON.stringify(UNKNOWN_FOR_ALL), error: true });
    for (const hidden of [BRUNO, ADA, 'Studio']) expect(results.b!.text).not.toContain(hidden);
    expect(result.log).toMatchObject({ tools: [{ name: 'list_users', status: 200 }, { name: 'list_users', notRun: 'not_offered' }, { name: null, notRun: 'unknown_tool' }] });
  });

  // Section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
  it("a calendar of the person's without the assistant (5): list_my_calendars marks it, a read of it is answered in words with no route called, the other calendar is read, and a change there is not proposed", async () => {
    WITHOUT_ASSISTANT.add(BRUNO);
    const { told: results, result } = await ask(PAT, use('a', 'list_my_calendars', {}), use('b', 'get_settings', { calendarId: BRUNO }), use('c', 'get_settings', { calendarId: ADA }), use('d', 'book_appointment', { calendarId: BRUNO, date: '2026-11-24', time: '10:00' }));
    expect(JSON.parse(results.a!.text)).toEqual({
      calendars: [
        { calendarId: ADA, name: 'Studio Ada', role: 'admin' },
        { calendarId: BRUNO, name: 'Studio Bruno', role: 'user', assistant: false },
      ],
    });
    expect(results.b!.error).toBe(true);
    expect(JSON.parse(results.b!.text)).toEqual({ error: 'assistant_off', message: expect.stringContaining('The assistant is not available for this calendar') });
    expect(results.d).toEqual(results.b);
    expect(results.c!.error).toBe(false);
    expect(asked(routes.getSettings)).toEqual([`sub-pat ${ADA}`]);
    expect(routes.getCalendar).not.toHaveBeenCalled();
    expect(steps().at(-1)?.proposal).toBeNull();
    expect(result.log).toMatchObject({ tools: [{ name: 'list_my_calendars', status: 200 }, { name: 'get_settings', notRun: 'assistant_off' }, { name: 'get_settings', status: 200 }, { name: 'book_appointment', notRun: 'assistant_off' }] });
  });

  it("a tool on a calendar that is not the person's is answered as on a calendar that does not exist: the same bytes for one they are invited to, one being deleted and one that never was, and no route of a calendar is called", async () => {
    const { told: results, result } = await ask(PAT, use('a', 'get_settings', { calendarId: CARLA }), use('b', 'get_settings', { calendarId: CLOSING }), use('c', 'get_settings', { calendarId: NOWHERE }), use('d', 'list_users', { calendarId: CARLA }));
    for (const id of ['a', 'b', 'c', 'd']) expect(results[id]).toEqual({ text: NO_CALENDAR, error: true });
    expect(routes.getSettings).not.toHaveBeenCalled();
    expect(routes.listUsers).not.toHaveBeenCalled();
    expect(result.log).toMatchObject({ tools: Array(4).fill({ notRun: 'calendar_not_found' }) });
    expect(JSON.stringify(result.log)).not.toContain(CARLA);
  });

  it("a calendar's own refusal, when the person's link went after their calendars were read, is told as the same two answers", async () => {
    routes.getSettings.mockImplementation(() => answer({ error: 'calendar_not_found', message: 'No calendar with this identifier' }, 404));
    routes.listUsers.mockImplementation(() => answer({ error: 'forbidden', message: 'Only the Administrator' }, 403));
    const { told: results } = await ask(PAT, use('a', 'get_settings', { calendarId: BRUNO }), use('b', 'list_users', { calendarId: ADA }));
    expect(results.a).toEqual({ text: NO_CALENDAR, error: true });
    expect(results.b).toEqual({ text: JSON.stringify(UNKNOWN_FOR_ALL), error: true });
  });
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('the other kinds of person (11.1)', () => {
  it("a User of one calendar: list_my_calendars gives it, a User's tool runs on it, and an Administrator's tool is unknown whatever calendar it names, with nothing read", async () => {
    const { told: results } = await ask(UMA, use('a', 'list_my_calendars', {}), use('b', 'get_settings', { calendarId: ADA }), use('c', 'list_users', { calendarId: ADA }), use('d', 'list_users', { calendarId: NOWHERE }));
    expect(JSON.parse(results.a!.text)).toEqual({ calendars: [{ calendarId: ADA, name: 'Studio Ada', role: 'user' }] });
    expect(asked(routes.getSettings)).toEqual([`sub-uma ${ADA}`]);
    const unknown = JSON.stringify({ error: 'unknown_tool', message: `There is no tool with this name. The tools are: ${USERS_TOOLS.join(', ')}.` });
    expect(results.c).toEqual({ text: unknown, error: true });
    expect(results.d).toEqual(results.c);
    expect(routes.listUsers).not.toHaveBeenCalled();
  });

  it('a person with no calendar: an empty list, and every other tool is about a calendar that does not exist', async () => {
    const { told: results } = await ask(NORA, use('a', 'list_my_calendars', {}), use('b', 'get_settings', { calendarId: ADA }), use('c', 'book_appointment', { calendarId: ADA, date: '2026-11-24', time: '10:00' }));
    expect(JSON.parse(results.a!.text)).toEqual({ calendars: [] });
    expect(results.b).toEqual({ text: NO_CALENDAR, error: true });
    expect(results.c).toEqual({ text: NO_CALENDAR, error: true });
    expect(routes.getSettings).not.toHaveBeenCalled();
    expect(routes.getCalendar).not.toHaveBeenCalled();
    expect(steps().at(-1)?.proposal).toBeNull();
  });

  it("a super-user: every calendar that is not being deleted, each as its Administrator, read through the super-user's route; the Administrator's tools run on each, and not on one being deleted", async () => {
    const { told: results } = await ask(ROOT, use('a', 'list_my_calendars', {}), use('b', 'list_users', { calendarId: CARLA }), use('c', 'get_settings', { calendarId: BRUNO }), use('d', 'list_users', { calendarId: CLOSING }));
    expect(JSON.parse(results.a!.text)).toEqual({ calendars: [ADA, BRUNO, CARLA].map((calendarId) => ({ calendarId, name: NAMES[calendarId], role: 'admin' })) });
    for (const hidden of ['@', 'example.com', 'Chiuso', CLOSING, 'userCount']) expect(results.a!.text).not.toContain(hidden);
    expect(routes.getMe).not.toHaveBeenCalled();
    expect(routes.listCalendars).toHaveBeenCalledTimes(2);
    expect(asked(routes.listUsers)).toEqual([`sub-root ${CARLA}`]);
    expect(asked(routes.getSettings)).toEqual([`sub-root ${BRUNO}`]);
    expect(results.d).toEqual({ text: NO_CALENDAR, error: true });
  });
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe('a proposal over two calendars (11.1, K21)', () => {
  const book = vi.fn();
  const createType = vi.fn();
  const HANDLERS = { book_appointment: book, create_type: createType };
  const BOOK = use('toolu_book', 'book_appointment', { calendarId: BRUNO, date: '2026-11-24', time: '10:00' });
  const CREATE = use('toolu_type', 'create_type', { calendarId: ADA, name: 'Telefonata' });

  // Claude asks for a booking where the person is a User and a new type where they are the
  // Administrator, in one answer; the proposal that waits is given back for the confirmation.
  const propose = async (language: 'it' | 'en') => {
    idle(PAT, language);
    claude.askStep.mockResolvedValue(asksFor(BOOK, CREATE));
    const result = await sendMessage(PAT, { text: TEXT }, NOW, REQUEST);
    logs.push(result.log);
    const step = steps().at(-1)!;
    return { result, step, proposal: step.proposal! };
  };

  it.each([
    ['it', 'Nel calendario «Studio Bruno»: ', 'Nel calendario «Studio Ada»: '],
    ['en', 'In the calendar "Studio Bruno": ', 'In the calendar "Studio Ada": '],
  ] as const)('each change is stored with its calendar, and its sentence (%s) opens with the name of its calendar in the words of the application', async (language, inBruno, inAda) => {
    const { proposal, result } = await propose(language);
    const texts = assistantTexts(language);

    expect(proposal.changes.map((change) => [change.tool, change.calendarId])).toEqual([
      ['book_appointment', BRUNO],
      ['create_type', ADA],
    ]);
    expect(proposal.changes[0]?.call).toMatchObject({ path: `/calendars/${BRUNO}/appointments`, pathParameters: { calendarId: BRUNO } });
    expect(proposal.changes[1]?.call).toMatchObject({ path: `/calendars/${ADA}/types`, pathParameters: { calendarId: ADA } });
    const [booking, type] = proposal.changes.map((change) => change.summary);
    expect(booking?.startsWith(inBruno)).toBe(true);
    expect(type).toBe(inAda + texts.changes.createType({ name: 'Telefonata', capacity: 1 }));
    expect(booking).toBe(texts.inCalendar('Studio Bruno', booking!.slice(inBruno.length)));
    // The facts of each change were read in its own calendar, as the person.
    expect(asked(routes.getCalendar)).toEqual([`sub-pat ${BRUNO}`]);
    expect(asked(routes.listTypes)).toEqual([`sub-pat ${ADA}`]);
    // The reply shows the person the same sentences, and no line of the log holds one or a name.
    expect(result.ok && result.reply.proposal?.actions.map((action) => action.summary)).toEqual([booking, type]);
    expect(JSON.stringify(result.log)).not.toContain('Studio');
    expect(JSON.stringify(result.log)).not.toContain('Telefonata');
  });

  it('at the confirmation each change goes to the route of its own calendar and has its own outcome: one calendar gone refuses its change, and the other is made all the same', async () => {
    const { proposal, step } = await propose('it');
    const waiting = conversation(PAT, { status: 'awaiting_confirmation', proposal: { ...proposal, proposalId: PROPOSAL }, nextSeq: 2 + step.messages.length });
    db.readConversation.mockResolvedValue({ version: waiting.version, conversation: waiting, messages: [...EARLIER, ...step.messages.map((message, i) => ({ ...message, seq: 2 + i, at: NOW }))] });
    db.saveStep.mockClear();
    claude.askStep.mockResolvedValue({ kind: 'text', content: [{ type: 'text', text: SAID, citations: null }], text: SAID, usage: USAGE });
    book.mockImplementation(() => answer({ error: 'calendar_not_found', message: 'No calendar with this identifier' }, 404));
    createType.mockImplementation(() => answer({ typeId: TYPE, name: 'Telefonata', capacity: 1, createdAt: NOW, updatedAt: NOW }, 201));

    const result = await confirmProposal(PAT, PROPOSAL, NOW, REQUEST, undefined, HANDLERS);

    expect(asked(book)).toEqual([`sub-pat ${BRUNO}`]);
    expect(asked(createType)).toEqual([`sub-pat ${ADA}`]);
    expect((book.mock.calls[0]?.[0] as { rawPath: string }).rawPath).toBe(`/calendars/${BRUNO}/appointments`);
    const settled = steps()[0]?.proposal;
    expect(settled?.changes.map((change) => [change.calendarId, change.outcome, change.error])).toEqual([
      [BRUNO, 'refused', 'calendar_not_found'],
      [ADA, 'done', null],
    ]);
    expect(settled?.changes.map((change) => change.summary)).toEqual(proposal.changes.map((change) => change.summary));
    expect(result).toMatchObject({ ok: true, log: { proposalId: PROPOSAL, changes: [{ name: 'book_appointment', status: 404 }, { name: 'create_type', status: 201 }] } });
    for (const hidden of ['Studio', 'Telefonata', SAID]) expect(JSON.stringify(result.log)).not.toContain(hidden);
  });

  it("a role lost between the proposal and the button: the route's 403 is that change's outcome, and nothing else is told to the person", async () => {
    const { proposal, step } = await propose('en');
    const waiting = conversation(PAT, { status: 'awaiting_confirmation', proposal: { ...proposal, proposalId: PROPOSAL }, nextSeq: 2 + step.messages.length });
    db.readConversation.mockResolvedValue({ version: waiting.version, conversation: waiting, messages: [...EARLIER, ...step.messages.map((message, i) => ({ ...message, seq: 2 + i, at: NOW }))] });
    db.saveStep.mockClear();
    book.mockImplementation(() => answer({ appointmentId: '01JD0000000000000000APPT01', start: '2026-11-24T09:00:00.000Z', end: '2026-11-24T10:00:00.000Z', typeId: TYPE, typeName: 'Visit', note: null, status: 'booked' }, 201));
    createType.mockImplementation(() => answer({ error: 'forbidden', message: 'Only the Administrator' }, 403));

    await confirmProposal(PAT, PROPOSAL, NOW, REQUEST, undefined, HANDLERS);

    expect(steps()[0]?.proposal?.changes.map((change) => [change.calendarId, change.outcome, change.error])).toEqual([
      [BRUNO, 'done', null],
      [ADA, 'refused', 'forbidden'],
    ]);
  });

  // Section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
  it('a calendar that lost the assistant between the proposal and the button (5): its change is refused with assistant_off and its route is not called, the other is made, and Claude is told in words', async () => {
    const { proposal, step } = await propose('en');
    const waiting = conversation(PAT, { status: 'awaiting_confirmation', proposal: { ...proposal, proposalId: PROPOSAL }, nextSeq: 2 + step.messages.length });
    db.readConversation.mockResolvedValue({ version: waiting.version, conversation: waiting, messages: [...EARLIER, ...step.messages.map((message, i) => ({ ...message, seq: 2 + i, at: NOW }))] });
    db.saveStep.mockClear();
    claude.askStep.mockResolvedValue({ kind: 'text', content: [{ type: 'text', text: SAID, citations: null }], text: SAID, usage: USAGE });
    createType.mockImplementation(() => answer({ typeId: TYPE, name: 'Telefonata', capacity: 1, createdAt: NOW, updatedAt: NOW }, 201));
    // The calendar of the booking has neither a key of its own nor the platform's any more.
    const joined = [...JOINED, { calendarId: ADA, acceptedAt: '2026-01-02T00:00:00.000Z', ownKey: { setAt: NOW }, globalKeyAllowed: false }, { calendarId: BRUNO, acceptedAt: '2026-01-03T00:00:00.000Z', ownKey: null, globalKeyAllowed: false }];

    const result = await confirmProposal(PAT, PROPOSAL, NOW, { ...REQUEST, joined }, undefined, HANDLERS);

    expect(book).not.toHaveBeenCalled();
    expect(asked(createType)).toEqual([`sub-pat ${ADA}`]);
    const saved = steps()[0]!;
    expect(saved.proposal?.changes.map((change) => [change.calendarId, change.outcome, change.error])).toEqual([
      [BRUNO, 'refused', 'assistant_off'],
      [ADA, 'done', null],
    ]);
    const told = JSON.stringify(saved.messages);
    expect(told).toContain('The assistant is not available for this calendar');
    expect(result).toMatchObject({ ok: true, log: { proposalId: PROPOSAL, changes: [{ name: 'book_appointment', notRun: 'assistant_off' }, { name: 'create_type', status: 201 }] } });
    for (const hidden of ['Studio', 'Telefonata', SAID]) expect(JSON.stringify(result.log)).not.toContain(hidden);
  });

  it('a super-user is not checked at the button either (5): the change is made in a calendar that has no key at all', async () => {
    idle(ROOT, 'en');
    claude.askStep.mockResolvedValue(asksFor(CREATE));
    await sendMessage(ROOT, { text: TEXT }, NOW, REQUEST);
    const step = steps().at(-1)!;
    const waiting = conversation(ROOT, { status: 'awaiting_confirmation', proposal: { ...step.proposal!, proposalId: PROPOSAL }, nextSeq: 2 + step.messages.length });
    db.readConversation.mockResolvedValue({ version: waiting.version, conversation: waiting, messages: [...EARLIER, ...step.messages.map((message, i) => ({ ...message, seq: 2 + i, at: NOW }))] });
    db.saveStep.mockClear();
    claude.askStep.mockResolvedValue({ kind: 'text', content: [{ type: 'text', text: SAID, citations: null }], text: SAID, usage: USAGE });
    createType.mockImplementation(() => answer({ typeId: TYPE, name: 'Telefonata', capacity: 1, createdAt: NOW, updatedAt: NOW }, 201));

    await confirmProposal(ROOT, PROPOSAL, NOW, { ...REQUEST, joined: [{ calendarId: ADA, acceptedAt: NOW, ownKey: null, globalKeyAllowed: false }] }, undefined, HANDLERS);

    expect(asked(createType)).toEqual([`sub-root ${ADA}`]);
    expect(steps()[0]?.proposal?.changes.map((change) => change.outcome)).toEqual(['done']);
  });

  it('the same change in two calendars is two changes: a super-user creates a type of one name in both, each worded with its calendar', async () => {
    idle(ROOT, 'en');
    claude.askStep.mockResolvedValue(asksFor(use('a', 'create_type', { calendarId: ADA, name: 'Phone call' }), use('b', 'create_type', { calendarId: CARLA, name: 'Phone call' })));
    await sendMessage(ROOT, { text: TEXT }, NOW, REQUEST);
    expect(steps().at(-1)?.proposal?.changes.map((change) => change.summary)).toEqual([
      'In the calendar "Studio Ada": Create the appointment type "Phone call".',
      'In the calendar "Studio Carla": Create the appointment type "Phone call".',
    ]);
  });

  it('one person at one time in two calendars is one place too many: the second booking of the answer is not proposed (K4)', async () => {
    MINE['sub-two'] = [{ calendarId: ADA, role: 'user' }, { calendarId: BRUNO, role: 'user' }];
    const two = { sub: 'sub-two', role: 'user' as const, superuser: false };
    idle(two as Person);
    claude.askStep.mockResolvedValue(asksFor(use('a', 'book_appointment', { calendarId: ADA, date: '2026-11-24', time: '10:00' }), use('b', 'book_appointment', { calendarId: BRUNO, date: '2026-11-24', time: '10:00' })));
    const result = await sendMessage(two, { text: TEXT }, NOW, REQUEST);
    delete MINE['sub-two'];

    expect(steps().at(-1)?.proposal).toBeNull();
    expect(told().b?.text).toContain('in one calendar or in two');
    expect(result.log).toMatchObject({ tools: [{ name: 'book_appointment', notRun: 'not_proposed' }, { name: 'book_appointment' }] });
  });
});

// Test names: section numbers and decisions are those of docs/MULTI_CALENDAR_ARCHITECTURE.md.
describe("the calendar on the person's screen (9.4, 11.1, K17, K21)", () => {
  const gate = gateFake();
  const event = (sub: string, body: unknown, groups: string[] = []) =>
    ({ routeKey: 'POST /assistant/messages', requestContext: { requestId: 'req-1', authorizer: { lambda: tokenOf(sub, groups) } }, body: JSON.stringify(body) }) as unknown as APIGatewayProxyEventV2;
  const entries = () => (claude.askStep.mock.calls.at(-1)?.[0] as { conversation: { role: string; content: string }[] }).conversation;
  let output: string[];

  beforeEach(() => {
    gate.reset();
    gate.link('sub-pat', 'admin', 'accepted', ADA);
    gate.link('sub-pat', 'user', 'accepted', BRUNO);
    db.readConversation.mockResolvedValue({ version: 0, conversation: null, messages: [] });
    output = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    [ADA, 'Studio Ada', 'the Administrator'],
    [BRUNO, 'Studio Bruno', 'a User'],
  ])("a calendar of the person's is told to Claude in the application's line, with its name, its identifier and the person's role in it, and the block about the person stays the same", async (calendarId, name, role) => {
    const response = await sendAssistantMessage(event('sub-pat', { text: TEXT, calendarId }));

    expect(response.statusCode).toBe(200);
    const sent = claude.askStep.mock.calls[0]?.[0] as { context: string };
    expect(entries()).toEqual([
      { role: 'user', content: TEXT },
      { role: 'system', content: timeLine(NOW, ZONE, 'en', true, { calendarId, name, role: role === 'a User' ? 'user' : 'admin' }) },
    ]);
    expect(entries()[1]?.content).toContain(`The calendar on the person's screen is "${name}" ("calendarId": "${calendarId}"), where the person is ${role}.`);
    expect(sent.context).toBe(contextBlock(PAT, ZONE));
    // The line is stored as it was sent. The log never holds the calendar's name, and holds its
    // identifier once, as the calendar that pays (docs/CALENDAR_KEYS_ARCHITECTURE.md section 14).
    expect((db.startConversation.mock.calls[0]?.[3] as Step).messages[1]?.content).toEqual(entries()[1]);
    expect(output.join('')).not.toContain(name);
    expect(output.join('').split(calendarId)).toHaveLength(2);
    expect(JSON.parse(output.join(''))).toMatchObject({ payer: calendarId, key: 'global' });
  });

  it.each([
    ['a calendar the person has no link to', 'sub-uma', BRUNO, () => undefined],
    ['a calendar the person is only invited to', 'sub-uma', BRUNO, () => gate.link('sub-uma', 'user', 'pending', BRUNO)],
    ['a calendar the person declined', 'sub-uma', BRUNO, () => gate.link('sub-uma', 'admin', 'declined', BRUNO)],
    ['a calendar that does not exist', 'sub-pat', NOWHERE, () => undefined],
    ['a calendar of the person being deleted', 'sub-pat', BRUNO, () => gate.calendarIs('deleting', BRUNO)],
  ])('%s leaves no trace: the request sent to Claude, what is stored, the answer and the log line are those of a message that names none', async (_what, sub, calendarId, given) => {
    gate.link('sub-uma', 'user', 'accepted', ADA);
    given();
    const plain = await sendAssistantMessage(event(sub, { text: TEXT }));
    // What Claude was asked, without the question "is there time for a second key", a function.
    const asked = () => claude.askStep.mock.calls.map(([request, at, keys]) => [request, at, { own: (keys as KeyChoice).own, global: (keys as KeyChoice).global }]);
    const [plainAsked, plainStored, plainLine] = [asked(), db.startConversation.mock.calls, output.join('')];
    claude.askStep.mockClear();
    db.startConversation.mockClear();
    output.length = 0;

    const response = await sendAssistantMessage(event(sub, { text: TEXT, calendarId }));

    expect(response).toEqual(plain);
    expect(asked()).toEqual(plainAsked);
    expect(claude.askLanguage).toHaveBeenLastCalledWith(TEXT, NOW, { own: null, global: true });
    expect(db.startConversation.mock.calls).toEqual(plainStored);
    expect(output.join('')).toBe(plainLine);
    for (const sent of [claude.askStep.mock.calls, db.startConversation.mock.calls, response, output]) {
      expect(JSON.stringify(sent)).not.toContain(calendarId);
      expect(JSON.stringify(sent)).not.toContain("The calendar on the person's screen is");
      expect(JSON.stringify(sent)).not.toContain('Studio');
    }
  });
});
