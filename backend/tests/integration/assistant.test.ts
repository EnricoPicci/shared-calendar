import { addDays, ASSISTANT_LIMITS, assistantTexts, localDateOf, localTimeOf, maskAddress, weekdayOf } from '@shared-calendar/shared';
import {
  addressOf,
  ADMIN,
  ADMIN_PASSWORD,
  ALICE,
  ALICE_PASSWORD,
  api,
  assistantStepCost,
  BRUNO,
  BRUNO_PASSWORD,
  calendarPath,
  calendarPath as pathIn,
  createPerson,
  DARIO,
  DARIO_PASSWORD,
  FIRST_CALENDAR,
  forgetDailyUse,
  forgetMailsTo,
  mailsTo,
  localDailyMessageLimit,
  putLink,
  queryAssistantPartition,
  removeLink,
  removePersonIfPresent,
  reportAssistantCosts,
  SECOND_CALENDAR,
  setStoredPromptVersion,
  signIn,
  storedEntries,
  subOf,
  SUPERUSER,
  SUPERUSER_PASSWORD,
  type AssistantStepCost,
  waitForMails,
  weighAssistant,
} from './setup';

// The assistant's journeys (docs/CONVERSATIONAL_ARCHITECTURE.md section 12.2), end to end through
// sam local, with the fake Claude of the Docker stack answering for Anthropic
// (docs/ARCHITECTURE.md section 8). What the fake answers to each sentence sent here is
// fake-claude/answers.json, beside this file.
//
// Each block plays its own throw-away User, made straight in the local stack as an accepted User
// of the first calendar (createPerson), or a seeded person. A conversation is its person's, over
// all their calendars: every request for a tool the fake makes names its calendar, the first
// calendar of the local stack unless the journey is about the second, and the blocks about several
// calendars play a person linked to both. A new
// account has a new `sub`, so it starts with no conversation and with all of today's messages. The
// file writes the assistant table through the API only, with two exceptions. The count of the day
// of a seeded account (forgetDailyUse): the blocks that talk as the seeded Administrator, the same
// account at every run, each start its count again and send one or two messages, and so does the
// test that talks as the seeded super-user. And the mark of the instructions on one stored
// conversation (setStoredPromptVersion), in the block that shows what a deployment with other
// instructions does to a conversation in progress.
//
// The calendar table is never emptied here, and nothing another file left in it is relied on.
// Each block that needs the calendar creates what it uses through the API, as the Administrator:
// an extra window or a weekly pattern on a day of its own (12 to 28 days after today), under a
// type name of its own and in hours no other journey opens; the block that fills a conversation
// opens the first four hours of every day of a month, which no other block uses. It removes them and the type at the
// end and, should an interrupted run have left them, before it starts; the appointments it booked
// are cancelled first, so what stays in the table is those cancelled appointments and their
// events, which keep no slot busy. Before any block starts, the file removes what an interrupted
// run of any of them left, today or on a day still to come. The blocks about several calendars do
// the same in the second calendar, as its Administrator, and one of them makes the seeded
// Administrator of the first calendar a User of the second for its own length, with a link written
// straight in the table and deleted at its end and before any block starts.
//
// Secrets: tokens and passwords stay in variables; no assertion prints one.

const LIMIT = localDailyMessageLimit();

let adminToken: string;
// The Administrator of the second calendar, for the blocks that open hours in it.
let brunoToken: string;

// The two calendars of the local stack, by the identifier the fake's answer file names them with.
const ADA = FIRST_CALENDAR.id;
const BRUNOS = SECOND_CALENDAR.id;
// A change's sentence as a proposal shows it: after the name of its calendar, in the server's words.
const inAda = (summary: string) => assistantTexts('en').inCalendar(FIRST_CALENDAR.name, summary);
const inBrunos = (summary: string) => assistantTexts('en').inCalendar(SECOND_CALENDAR.name, summary);
// What a tool is answered for a calendar that does not exist or is not the person's: the same
// code and sentence as the calendar's own routes give.
const NO_CALENDAR = { error: 'calendar_not_found', message: 'No calendar with this identifier' };
// The tools a person is offered, in the order Claude is given them: the User's, and the
// Administrator's after them for a person who administers a calendar and for a super-user.
const FOR_A_USER = 'list_my_calendars, get_settings, list_types, get_calendar, list_appointments, book_appointment, cancel_appointment, change_appointment, set_appointment_note, send_calendar_mail';
const FOR_AN_ADMINISTRATOR = `${FOR_A_USER}, list_users, list_patterns, update_settings, create_type, edit_type, delete_type, create_pattern, update_pattern, delete_pattern, set_date_override, delete_date_override, create_one_off_window, delete_one_off_window`;
// What Claude is answered for a tool it does not have: one that does not exist, and one of the
// Administrator asked by a person who is not the Administrator of the calendar it names.
const noSuchTool = (tools: string) => ({ error: 'unknown_tool', message: `There is no tool with this name. The tools are: ${tools}.` });

// Makes the throw-away User again (an earlier, interrupted run may have left it), an accepted User
// of the first calendar named "Throw Away <name>", and signs in.
async function newUser(name: string): Promise<string> {
  await removePersonIfPresent(name);
  const made = await createPerson(name);
  return signIn(made.email, made.password);
}

// A message of the person, with the page's language when the test names one, and the calendar on
// the person's screen when it names one.
const say = (token: string, text: string, language?: string, calendarId?: string) =>
  api('POST', '/assistant/messages', token, { text, ...(language !== undefined && { language }), ...(calendarId !== undefined && { calendarId }) });
const conversation = (token: string) => api('GET', '/assistant/conversation', token);
const startAgain = (token: string) => api('DELETE', '/assistant/conversation', token);
const goOn = (token: string) => api('POST', '/assistant/continue', token);

// What the routes answer while the person has no conversation.
const none = (remainingToday: number) => ({
  conversationId: null,
  language: null,
  status: 'idle',
  messages: [],
  activity: null,
  proposal: null,
  remainingToday,
});

// The date `days` after today's date in the calendar's zone: the date the fake's answer file
// names as {{date+N}}.
async function dayOfJourney(days: number): Promise<string> {
  const settings = await api('GET', calendarPath('/settings'), adminToken);
  return addDays(localDateOf(new Date().toISOString(), settings.body?.timeZone as string), days);
}

// The first Saturday on or after the date `days` after today's: the date the fake's answer file
// names as {{saturday+N}}. The journeys that change the hours of a whole day run on a Saturday,
// where the calendar's journeys leave nothing: on the working days they leave weekly patterns, and
// appointments in them. A calendar seeded by hand for a look at the pages may hold hours on a
// Saturday too: the journeys are run on a stack started afresh, or after the calendar's own.
async function saturdayOfJourney(days: number): Promise<string> {
  let day = await dayOfJourney(days);
  while (weekdayOf(day) !== 6) day = addDays(day, 1);
  return day;
}

type JourneyWindow = { start: string; end: string; typeName: string; source?: string; sourceId?: string };
type JourneyDay = { date: string; hasOverride?: boolean; windows: JourneyWindow[]; slots: { start: string; typeId: string }[] };
type Booked = { appointmentId: string; typeName: string; start: string; user?: { userId: string; givenName: string; familyName: string } | null; status: string; note: string | null; createdBy: { id: string; role: string } };

// The type names of the journeys that use the calendar, one per block.
const JOURNEY_TYPES = [
  'assistant journey',
  'assistant booking journey',
  'assistant declining journey',
  'assistant trouble journey',
  'assistant note journey',
  'assistant moving journey',
  'assistant cancelling journey',
  'assistant booking for a user journey',
  'assistant blocking journey',
  'assistant blocked journey',
  'assistant pattern journey',
  'assistant filling journey',
  'assistant places journey',
  'assistant type capacity journey',
  'assistant two calendars journey',
  'assistant elsewhere journey',
];
// The type names of the journeys that open hours in the second calendar, one per block.
const SECOND_CALENDAR_TYPES = ['assistant other calendar journey', 'assistant two calendars journey', 'assistant elsewhere journey'];

// Removes what the journeys made in the calendar under one of their type names, when it is there:
// the appointments booked under that type are cancelled, then the hours of its own of a day that
// hold the type, the weekly patterns of the type, its extra windows and the type are deleted. It
// looks at every day a journey can have used and that has not passed, today to 28 days ahead, so
// that what a run interrupted on an earlier date left is removed too. In the first calendar as its
// Administrator, unless another calendar and its Administrator's token are given.
async function removeFromCalendar(typeName: string, calendar = FIRST_CALENDAR, administrator = adminToken): Promise<void> {
  const adminToken = administrator;
  const calendarPath = (rest: string) => pathIn(rest, calendar);
  const from = await dayOfJourney(0);
  const to = await dayOfJourney(28);
  const booked = await api('GET', calendarPath(`/appointments?from=${from}&to=${to}`), adminToken);
  expect(booked.status).toBe(200);
  for (const appointment of (booked.body?.appointments as Booked[]).filter((a) => a.typeName === typeName)) {
    expect((await api('POST', calendarPath(`/appointments/${appointment.appointmentId}/cancel`), adminToken, {})).status).toBe(200);
  }
  const view = await api('GET', calendarPath(`/view?from=${from}&to=${to}`), adminToken);
  expect(view.status).toBe(200);
  const days = view.body?.days as JourneyDay[];
  for (const day of days.filter((d) => d.windows.some((w) => w.typeName === typeName && w.source === 'override'))) {
    expect((await api('DELETE', calendarPath(`/overrides/${day.date}`), adminToken)).status).toBe(204);
  }
  const types = (await api('GET', calendarPath('/types'), adminToken)).body?.types as { typeId: string; name: string }[];
  const patterns = (await api('GET', calendarPath('/patterns'), adminToken)).body?.patterns as { patternId: string; typeId: string }[];
  for (const pattern of patterns.filter((p) => types.some((t) => t.name === typeName && t.typeId === p.typeId))) {
    expect((await api('DELETE', calendarPath(`/patterns/${pattern.patternId}`), adminToken)).status).toBe(204);
  }
  for (const window of days.flatMap((d) => d.windows).filter((w) => w.typeName === typeName && w.source === 'one_off')) {
    expect((await api('DELETE', calendarPath(`/windows/${window.sourceId}`), adminToken)).status).toBe(204);
  }
  for (const type of types.filter((t) => t.name === typeName)) {
    expect((await api('DELETE', calendarPath(`/types/${type.typeId}`), adminToken)).status).toBe(204);
  }
}

// Opens the journey's window on its day under a new type of the journey's name, in the first
// calendar as its Administrator unless another calendar and its Administrator's token are given.
async function openWindow(day: string, typeName: string, start: string, end: string, calendar = FIRST_CALENDAR, administrator = adminToken): Promise<{ typeId: string; windowId: string }> {
  const adminToken = administrator;
  const calendarPath = (rest: string) => pathIn(rest, calendar);
  const type = await api('POST', calendarPath('/types'), adminToken, { name: typeName });
  expect(type.status).toBe(201);
  const typeId = type.body?.typeId as string;
  const window = await api('POST', calendarPath('/windows'), adminToken, { date: day, start, end, typeId });
  // A refusal names its error code in the failure, such as overlap with an hour already open.
  expect(window.status, `the window ${day} ${start}–${end} was refused with ${String(window.body?.error)}`).toBe(201);
  return { typeId, windowId: window.body?.windowId as string };
}

// Opens the journey's hours on its day alone with a weekly pattern, under a new type of the
// journey's name: a pattern of that day's weekday whose first and last valid day are that day.
async function openPattern(day: string, typeName: string, start: string, end: string): Promise<{ typeId: string; patternId: string }> {
  const type = await api('POST', calendarPath('/types'), adminToken, { name: typeName });
  expect(type.status).toBe(201);
  const typeId = type.body?.typeId as string;
  const pattern = await api('POST', calendarPath('/patterns'), adminToken, { weekday: weekdayOf(day), start, end, typeId, validFrom: day, validUntil: day });
  expect(pattern.status).toBe(201);
  return { typeId, patternId: pattern.body?.patternId as string };
}

// One day as the calendar's own route gives it to the Administrator, and its time zone.
async function dayOfCalendar(day: string): Promise<{ zone: string; view: JourneyDay }> {
  const res = await api('GET', calendarPath(`/view?from=${day}&to=${day}`), adminToken);
  expect(res.status).toBe(200);
  return { zone: res.body?.timeZone as string, view: (res.body?.days as JourneyDay[])[0]! };
}

// The windows of a day in wall-clock times with the name of their type, as a proposal words them:
// those that are not extra windows, and the extra ones. A window that ends at midnight ends at 24:00.
async function hoursOfDay(day: string): Promise<{ hasOverride: boolean; hours: { start: string; end: string; type: string; source?: string }[]; extras: { start: string; end: string; type: string }[] }> {
  const { zone, view } = await dayOfCalendar(day);
  const local = (w: JourneyWindow) => ({ start: localTimeOf(w.start, zone), end: localDateOf(w.end, zone) === day ? localTimeOf(w.end, zone) : '24:00', type: w.typeName });
  return {
    hasOverride: view.hasOverride === true,
    hours: view.windows.filter((w) => w.source !== 'one_off').map((w) => ({ ...local(w), source: w.source })),
    extras: view.windows.filter((w) => w.source === 'one_off').map(local),
  };
}

// After a journey of the opening hours cleared up: no weekly pattern of its type is left, and its
// day has no hours of its own.
async function expectHoursAsBefore(day: string, typeId: string): Promise<void> {
  const patterns = (await api('GET', calendarPath('/patterns'), adminToken)).body?.patterns as { typeId: string }[];
  expect(patterns.filter((p) => p.typeId === typeId)).toEqual([]);
  expect((await dayOfCalendar(day)).view.hasOverride).toBe(false);
}

// The requests for a tool Claude made in the person's conversation, as stored, in order.
const storedToolRequests = async (token: string) =>
  (await storedEntries(token))
    .filter((entry) => entry.role === 'assistant' && Array.isArray(entry.content))
    .flatMap((entry) => entry.content as { type: string; name: string; input: unknown }[])
    .filter((block) => block.type === 'tool_use')
    .map((block) => ({ name: block.name, input: block.input }));

// Sends a message and does the steps that only read, until the conversation waits for the person:
// the answer of the last step, and how many steps read.
async function sayAndRead(token: string, text: string): Promise<{ body: Record<string, unknown> | undefined; reads: number }> {
  let res = await say(token, text);
  let reads = 0;
  while (res.status === 200 && res.body?.status === 'working') {
    expect(res.body.proposal).toBeNull();
    reads += 1;
    res = await goOn(token);
  }
  expect(res.status).toBe(200);
  return { body: res.body, reads };
}

const confirm = (token: string, proposalId: string) => api('POST', `/assistant/proposals/${proposalId}/confirm`, token);
const decline = (token: string, proposalId: string) => api('POST', `/assistant/proposals/${proposalId}/decline`, token);
// The person's own appointments that have not ended, booked ones only, as the calendar's route
// gives them: those of the first calendar, unless another is given.
const appointmentsOf = async (token: string, calendar = FIRST_CALENDAR) => (await api('GET', calendarPath('/appointments?upcoming=true', calendar), token)).body?.appointments as Booked[];

// A proposal of one booking in the first calendar as the screen gets it: the question and the two
// labels are the fixed texts of the conversation's language, the summary is the server's own
// sentence, after the calendar's name.
const bookingProposal = (day: string, start: string, end: string, type: string, outcome: string | null = null, error: string | null = null) => ({
  proposalId: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/),
  question: 'Make this change?',
  confirmLabel: 'Confirm',
  declineLabel: "Don't",
  actions: [{ summary: inAda(assistantTexts('en').changes.bookAppointment({ date: day, start, end, type, note: null, secondTime: false, person: null })), outcome, error }],
});

// Books, through the calendar's own route and as the person, the slot of the journey's type that
// starts at each of the given places among that day's free slots in order of time (0 is the
// first). The appointment is the person's own, made without the assistant, in the first calendar
// unless another is given.
async function bookSlots(token: string, day: string, typeId: string, places: number[], note?: string, calendar = FIRST_CALENDAR): Promise<Booked[]> {
  const calendarPath = (rest: string) => pathIn(rest, calendar);
  const days = (await api('GET', calendarPath(`/view?from=${day}&to=${day}`), token)).body?.days as { slots: { start: string; typeId: string }[] }[];
  const slots = days[0]!.slots.filter((slot) => slot.typeId === typeId);
  const booked: Booked[] = [];
  for (const place of places) {
    const res = await api('POST', calendarPath('/appointments'), token, { start: slots[place]!.start, ...(note !== undefined && { note }) });
    expect(res.status).toBe(201);
    booked.push(res.body as unknown as Booked);
  }
  return booked;
}

// A proposal as the screen gets it, waiting: the question and the two labels are the fixed texts
// of the conversation's language, each summary is the server's own sentence, whole.
const proposalAs = (summaries: string[], outcomes: [string | null, string | null][] = summaries.map(() => [null, null])) => ({
  proposalId: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/),
  question: summaries.length === 1 ? 'Make this change?' : `Make these ${summaries.length} changes?`,
  confirmLabel: 'Confirm',
  declineLabel: "Don't",
  actions: summaries.map((summary, index) => ({ summary, outcome: outcomes[index]![0], error: outcomes[index]![1] })),
});
// The same for changes that are all in the first calendar: each summary is the change's own
// sentence, which the proposal shows after the calendar's name.
const proposalOf = (summaries: string[], outcomes?: [string | null, string | null][]) => proposalAs(summaries.map(inAda), outcomes);

// The results of tools Claude was given in the person's conversation, as stored, in order.
const storedToolResults = async (token: string) =>
  (await storedEntries(token))
    .filter((entry) => entry.role === 'user' && Array.isArray(entry.content))
    .flatMap((entry) => entry.content as { type: string; content: string }[])
    .map((block) => JSON.parse(block.content) as Record<string, unknown>);

// A request about an appointment takes two steps before the proposal: Claude asks for the list of
// the day, to learn the appointment's id, then asks for the change.
async function askForChange(token: string, text: string): Promise<Record<string, unknown> | undefined> {
  const first = await say(token, text);
  expect(first.status).toBe(200);
  expect(first.body).toMatchObject({ status: 'working', activity: 'Looking at the appointments…', proposal: null });
  const second = await goOn(token);
  expect(second.status).toBe(200);
  return second.body;
}

// The last text of Claude in a reply. The fake's closing answer of these journeys is the last
// result of a tool, word for word: what Claude was given.
const lastSaid = (body: Record<string, unknown> | undefined) => (body?.messages as { from: string; text: string }[]).filter((message) => message.from === 'assistant').at(-1)?.text ?? '';

// A well-formed id that names no proposal.
const NO_PROPOSAL = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

const HELLO = 'Hello, can you hear me?';
const HELLO_ANSWER = 'Hello. I am the assistant of the shared calendar.';

beforeAll(async () => {
  adminToken = await signIn(ADMIN, ADMIN_PASSWORD);
  brunoToken = await signIn(BRUNO, BRUNO_PASSWORD);
  // The link an interrupted run of the block about a person of two roles left.
  await removeLink(BRUNOS, subOf(adminToken));
  // The blocks open the same early hours on neighbouring days, so what an interrupted run of one
  // left could stand in the way of another a day later: all of it is removed before any starts.
  for (const typeName of JOURNEY_TYPES) await removeFromCalendar(typeName);
  for (const typeName of SECOND_CALENDAR_TYPES) await removeFromCalendar(typeName, SECOND_CALENDAR, brunoToken);
});

// Explained in simple words in docs/journeys/backend/assistant-text.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a conversation in text (5.6, 6)', () => {
  let token: string;
  let conversationId: string;

  beforeAll(async () => {
    token = await newUser('chat-text');
    // Nothing to end yet: the route answers 204 all the same.
    expect((await startAgain(token)).status).toBe(204);
  });

  afterAll(async () => {
    await removePersonIfPresent('chat-text');
  });

  it('has no conversation at first', async () => {
    const res = await conversation(token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(none(LIMIT));
  });

  it('refuses a message that is not one, and starts no conversation for it', async () => {
    expect(await api('POST', '/assistant/messages', token)).toMatchObject({ status: 400, body: { error: 'invalid_json' } });
    expect(await say(token, '   ')).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await say(token, 'a'.repeat(2001))).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await api('POST', '/assistant/messages', token, { text: HELLO, language: 'de' })).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect((await conversation(token)).body).toEqual(none(LIMIT));
  });

  it("answers the person's message with Claude's text", async () => {
    const res = await say(token, HELLO);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      conversationId: expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{26}$/),
      language: 'en',
      status: 'idle',
      messages: [
        { seq: 1, from: 'person', text: HELLO, at: expect.any(String) },
        { seq: 3, from: 'assistant', text: HELLO_ANSWER, at: expect.any(String) },
      ],
      activity: null,
      proposal: null,
      remainingToday: LIMIT - 1,
    });
    conversationId = res.body?.conversationId as string;
  });

  it('reads the conversation back', async () => {
    const res = await conversation(token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      conversationId,
      language: 'en',
      status: 'idle',
      messages: [
        { seq: 1, from: 'person', text: HELLO },
        { seq: 3, from: 'assistant', text: HELLO_ANSWER },
      ],
      remainingToday: LIMIT - 1,
    });
  });

  it('stored three entries for it, the middle one being the line of the application, and counted one message today', async () => {
    const sub = subOf(token);
    const items = await queryAssistantPartition(`CONV#${sub}`);
    expect(items.map((item) => item.SK)).toEqual(['META', `MSG#${conversationId}#000001`, `MSG#${conversationId}#000002`, `MSG#${conversationId}#000003`]);
    expect(items[0]).toMatchObject({ conversationId, language: 'en', status: 'idle', messageCount: 1, nextSeq: 4, proposal: null });

    const entries = items.slice(1).map((item) => JSON.parse(item.content as string) as { role: string; content: unknown });
    expect(entries.map((entry) => entry.role)).toEqual(['user', 'system', 'assistant']);
    expect(entries[0]?.content).toBe(HELLO);
    expect(entries[1]?.content).toMatch(/^Now it is \w+ \d{1,2} \w+ \d{4} \(\d{4}-\d{2}-\d{2}\), \d{2}:\d{2}, in the calendars' time zone \(Europe\/Rome\)\. The language of this conversation is English/);
    // Claude's answer as Anthropic gave it, its thinking block included.
    expect((entries[2]?.content as { type: string }[]).map((block) => block.type)).toEqual(['thinking', 'text']);

    const usage = await queryAssistantPartition(`USAGE#${sub}`);
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ messages: 1 });
    expect(usage[0]?.inputTokens).toBeGreaterThan(0);
  });

  it('goes on in the same conversation', async () => {
    const res = await say(token, 'And once more?');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      conversationId,
      messages: [
        { seq: 4, from: 'person', text: 'And once more?' },
        { seq: 6, from: 'assistant', text: 'Fake Claude: no answer is scripted for this message.' },
      ],
      remainingToday: LIMIT - 2,
    });
    expect(((await conversation(token)).body?.messages as unknown[]).length).toBe(4);
  });

  it('"New conversation" ends it: nothing to read, today\'s count kept, and the next message starts another', async () => {
    expect(await startAgain(token)).toEqual({ status: 204, body: undefined });
    expect((await conversation(token)).body).toEqual(none(LIMIT - 2));
    // Ending twice is not an error.
    expect((await startAgain(token)).status).toBe(204);

    const res = await say(token, HELLO);
    expect(res.status).toBe(200);
    expect(res.body?.conversationId).not.toBe(conversationId);
    expect(res.body).toMatchObject({ messages: [{ seq: 1, from: 'person' }, { seq: 3, from: 'assistant' }], remainingToday: LIMIT - 3 });
    expect(((await conversation(token)).body?.messages as unknown[]).length).toBe(2);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-language.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the language of a conversation (4.2)', () => {
  let token: string;

  beforeAll(async () => {
    token = await newUser('chat-lingua');
    expect((await startAgain(token)).status).toBe(204);
  });

  afterAll(async () => {
    await removePersonIfPresent('chat-lingua');
  });

  it('is set by the first message: Italian', async () => {
    const res = await say(token, 'Buongiorno, mi sente?');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      language: 'it',
      messages: [
        { seq: 1, from: 'person', text: 'Buongiorno, mi sente?' },
        { seq: 3, from: 'assistant', text: "Buongiorno. Sono l'assistente del calendario condiviso." },
      ],
    });
  });

  it('stays Italian when the person then writes in English: Claude is told so again', async () => {
    const res = await say(token, 'fake: say the line of the application');
    expect(res.status).toBe(200);
    expect(res.body?.language).toBe('it');
    const answer = (res.body?.messages as { from: string; text: string }[]).find((message) => message.from === 'assistant');
    expect(answer?.text).toMatch(/^The application told me: Now it is /);
    expect(answer?.text).toContain('The language of this conversation is Italian: answer in Italian, whatever language the person writes in.');
    expect((await conversation(token)).body?.language).toBe('it');
  });

  it('is asked again for a new conversation: English this time', async () => {
    expect((await startAgain(token)).status).toBe(204);
    const res = await say(token, HELLO);
    expect(res.body).toMatchObject({ language: 'en', messages: [{ seq: 1 }, { seq: 3, text: HELLO_ANSWER }] });
  });

  it('a first message in none of the languages, from a page in Italian: an Italian conversation, told its notes', async () => {
    expect((await startAgain(token)).status).toBe(204);
    const res = await say(token, 'Guten Tag, hören Sie mich?', 'it');
    expect(res.status).toBe(200);
    expect(res.body?.language).toBe('it');
    const answer = (res.body?.messages as { from: string; text: string }[]).find((message) => message.from === 'assistant');
    expect(answer?.text).toContain('The language of this conversation is Italian: answer in Italian');
    expect(answer?.text).toContain('the formal "lei"');
    expect(answer?.text).toContain('"orario settimanale"');
  });

  it('the same from a page that sends no language: an English one', async () => {
    expect((await startAgain(token)).status).toBe(204);
    const res = await say(token, 'Guten Tag, hören Sie mich?');
    expect(res.status).toBe(200);
    expect(res.body?.language).toBe('en');
    const answer = (res.body?.messages as { from: string; text: string }[]).find((message) => message.from === 'assistant');
    expect(answer?.text).toContain('The language of this conversation is English: answer in English');
    expect(answer?.text).toContain('"weekly pattern"');
  });

  it('a language not of the list is refused, and nothing is started', async () => {
    expect((await startAgain(token)).status).toBe(204);
    const res = await say(token, 'Guten Tag, hören Sie mich?', 'de');
    expect(res.status).toBe(400);
    expect(res.body?.error).toBe('invalid_request');
    expect((await conversation(token)).body?.conversationId).toBeNull();
  });
});

// Explained in simple words in docs/journeys/backend/assistant-reading.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('reading the calendar (5.1, 8)', () => {
  const TYPE = 'assistant journey';
  const ASK = 'fake: what is open on the day of the journey?';
  // The day the fake asks the calendar for: 25 days after today's date in the calendar's zone,
  // the date its answer file names as {{date+25}}. 05:00 to 07:00 are hours no other journey opens.
  let day: string;
  let token: string;
  let typeId: string;
  let windowId: string;

  beforeAll(async () => {
    day = await dayOfJourney(25);
    token = await newUser('chat-read');
    await removeFromCalendar(TYPE);
    ({ typeId, windowId } = await openWindow(day, TYPE, '05:00', '07:00'));
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removePersonIfPresent('chat-read');
  });

  it('a question that needs the calendar: Claude asks to read, the read is run, and the answer is "working" with the line of that read', async () => {
    const res = await say(token, ASK);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      conversationId: expect.any(String),
      language: 'en',
      status: 'working',
      activity: 'Looking at the calendar…',
      proposal: null,
      remainingToday: LIMIT - 1,
    });
    // Nothing of the read is shown: the person's message only.
    expect(res.body?.messages).toEqual([{ seq: 1, from: 'person', text: ASK, at: expect.any(String) }]);
  });

  it('the conversation, read back, says the same line while the step waits', async () => {
    const res = await conversation(token);
    expect(res.body).toMatchObject({ status: 'working', activity: 'Looking at the calendar…' });
    expect(res.body?.messages).toEqual([{ seq: 1, from: 'person', text: ASK, at: expect.any(String) }]);
  });

  it('another message while the step waits is refused: busy', async () => {
    expect(await say(token, HELLO)).toMatchObject({ status: 409, body: { error: 'assistant_busy' } });
  });

  it('continue does the next step: Claude answers from what the calendar gave, the window and the free slots of the journey', async () => {
    const res = await goOn(token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', activity: null, remainingToday: LIMIT - 1 });
    const messages = res.body?.messages as { seq: number; from: string; text: string }[];
    expect(messages.map((message) => [message.seq, message.from])).toEqual([[5, 'assistant']]);

    // The fake answers with the result of the tool, word for word: what Claude was given.
    const given = JSON.parse(messages[0]?.text ?? '') as { from: string; to: string; days: { date: string; windows: object[]; freeSlots: string[] }[] };
    expect(given.from).toBe(day);
    expect(given.to).toBe(day);
    const days = given.days.filter((d) => d.date === day);
    expect(days).toHaveLength(1);
    // Local times, the type by its name; whatever else that day holds is not looked at.
    expect(days[0]?.windows).toContainEqual({ start: '05:00', end: '07:00', type: TYPE });
    expect(days[0]?.freeSlots).toEqual(expect.arrayContaining(['05:00', '06:00']));
    // Nothing internal: no id of the window or of the type.
    expect(messages[0]?.text).not.toContain(windowId);
    expect(messages[0]?.text).not.toContain(typeId);
  });

  it('stored the exchange as five entries, of which the person reads two, and counted one message', async () => {
    const stored = await storedEntries(token);
    expect(stored.map((entry) => entry.role)).toEqual(['user', 'system', 'assistant', 'user', 'assistant']);
    // Claude's request for the tool, and its result in an entry of its own.
    expect(stored[2]?.content).toContainEqual(expect.objectContaining({ type: 'tool_use', name: 'get_calendar', input: { calendarId: ADA, from: day, to: day } }));
    expect(stored[3]?.content).toEqual([expect.objectContaining({ type: 'tool_result', content: expect.stringContaining(TYPE) })]);

    const read = (await conversation(token)).body;
    expect((read?.messages as { seq: number; from: string }[]).map((message) => [message.seq, message.from])).toEqual([
      [1, 'person'],
      [5, 'assistant'],
    ]);
    expect(read?.remainingToday).toBe(LIMIT - 1);
  });

  it('continue with nothing to continue is refused, with a conversation that waits for the person and with none', async () => {
    expect(await goOn(token)).toEqual({ status: 409, body: { error: 'nothing_to_continue', message: expect.any(String) } });
    expect((await startAgain(token)).status).toBe(204);
    expect(await goOn(token)).toMatchObject({ status: 409, body: { error: 'nothing_to_continue' } });
    expect((await conversation(token)).body).toEqual(none(LIMIT - 1));
  });
});

// Explained in simple words in docs/journeys/backend/assistant-booking.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('booking through the assistant (5.4, 5.5, 6)', () => {
  const TYPE = 'assistant booking journey';
  const ASK = 'fake: book me the slot of the booking journey';
  // The day the fake asks to book on: {{date+26}} of its answer file, at 05:00.
  let day: string;
  let token: string;
  let proposalId: string;
  let appointmentId: string;

  beforeAll(async () => {
    day = await dayOfJourney(26);
    token = await newUser('chat-book');
    await removeFromCalendar(TYPE);
    await openWindow(day, TYPE, '05:00', '07:00');
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removePersonIfPresent('chat-book');
  });

  it('a request to book: Claude asks for the change, nothing is booked, and the answer holds the proposal in the words of the server', async () => {
    const res = await say(token, ASK);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      conversationId: expect.any(String),
      language: 'en',
      status: 'awaiting_confirmation',
      messages: [{ seq: 1, from: 'person', text: ASK, at: expect.any(String) }],
      activity: null,
      proposal: bookingProposal(day, '05:00', '06:00', TYPE),
      remainingToday: LIMIT - 1,
    });
    proposalId = (res.body?.proposal as { proposalId: string }).proposalId;
    expect(await appointmentsOf(token)).toEqual([]);
  });

  it('the conversation, read back, shows the same proposal waiting, and there is no step to continue', async () => {
    const read = (await conversation(token)).body;
    expect(read).toMatchObject({ status: 'awaiting_confirmation', activity: null, proposal: { ...bookingProposal(day, '05:00', '06:00', TYPE), proposalId } });
    expect(await goOn(token)).toMatchObject({ status: 409, body: { error: 'nothing_to_continue' } });
  });

  it('an id that is not one is refused, and so is the id of no proposal: the proposal keeps waiting', async () => {
    expect(await confirm(token, 'not-an-id')).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await decline(token, 'not-an-id')).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await confirm(token, NO_PROPOSAL)).toEqual({ status: 404, body: { error: 'proposal_not_found', message: expect.any(String) } });
    expect(await decline(token, NO_PROPOSAL)).toEqual({ status: 404, body: { error: 'proposal_not_found', message: expect.any(String) } });
    expect((await conversation(token)).body).toMatchObject({ status: 'awaiting_confirmation', proposal: { proposalId } });
    expect(await appointmentsOf(token)).toEqual([]);
  });

  it('confirm books it: the proposal is shown as done, and Claude is told the person confirmed and what was booked', async () => {
    const res = await confirm(token, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'idle',
      activity: null,
      proposal: { ...bookingProposal(day, '05:00', '06:00', TYPE, 'done'), proposalId },
      remainingToday: LIMIT - 1,
    });
    const messages = res.body?.messages as { seq: number; from: string; text: string }[];
    expect(messages.map((message) => [message.seq, message.from])).toEqual([[5, 'assistant']]);
    // The fake answers with the result of the change, word for word: what Claude was given.
    const given = JSON.parse(messages[0]?.text ?? '') as { outcome: string; message: string; appointment: Record<string, unknown> };
    expect(given.outcome).toBe('done');
    expect(given.message).toContain('pressed the confirm button');
    expect(given.appointment).toMatchObject({ date: day, start: '05:00', end: '06:00', type: TYPE, note: null, status: 'booked' });
    // A User is told no name and no identifier: the appointment is their own.
    expect(given.appointment).not.toHaveProperty('user');
    expect(given.appointment).not.toHaveProperty('userId');
    appointmentId = given.appointment.id as string;
  });

  it("the calendar's own route shows the appointment, booked by the User themself", async () => {
    const booked = await appointmentsOf(token);
    expect(booked).toHaveLength(1);
    expect(booked[0]).toMatchObject({ appointmentId, typeName: TYPE, status: 'booked', note: null, createdBy: { id: subOf(token), role: 'user' } });
    expect(booked[0]).not.toHaveProperty('user');
  });

  it('the same proposal cannot be confirmed or declined again, and nothing more is booked', async () => {
    expect(await confirm(token, proposalId)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
    expect(await decline(token, proposalId)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
    expect(await appointmentsOf(token)).toHaveLength(1);
  });

  it('stored the exchange as five entries, counted one message, and shows the settled proposal until the next message', async () => {
    const stored = await storedEntries(token);
    expect(stored.map((entry) => entry.role)).toEqual(['user', 'system', 'assistant', 'user', 'assistant']);
    expect(stored[2]?.content).toEqual([expect.objectContaining({ type: 'tool_use', name: 'book_appointment', input: { calendarId: ADA, date: day, time: '05:00' } })]);
    expect(stored[3]?.content).toEqual([expect.objectContaining({ type: 'tool_result', content: expect.stringContaining('"outcome":"done"') })]);

    expect((await conversation(token)).body).toMatchObject({ status: 'idle', proposal: { proposalId, actions: [{ outcome: 'done', error: null }] }, remainingToday: LIMIT - 1 });
    expect((await say(token, HELLO)).body).toMatchObject({ status: 'idle', proposal: null, remainingToday: LIMIT - 2 });
    expect((await conversation(token)).body?.proposal).toBeNull();
  });
});

// Explained in simple words in docs/journeys/backend/assistant-not-confirmed.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a proposal that is not confirmed (5.5, 6)', () => {
  const TYPE = 'assistant declining journey';
  const ASK = 'fake: book me the slot of the declining journey';
  // The day the fake asks to book on: {{date+27}} of its answer file, at 05:00.
  let day: string;
  let token: string;
  let proposalId: string;

  const proposalIdOf = (body: Record<string, unknown> | undefined) => (body?.proposal as { proposalId: string }).proposalId;
  // The results of tools Claude was given, as stored, in order.
  const storedResults = async () =>
    (await storedEntries(token))
      .filter((entry) => entry.role === 'user' && Array.isArray(entry.content))
      .flatMap((entry) => entry.content as { type: string; content: string }[])
      .map((block) => JSON.parse(block.content) as { outcome: string });

  beforeAll(async () => {
    day = await dayOfJourney(27);
    token = await newUser('chat-decline');
    await removeFromCalendar(TYPE);
    await openWindow(day, TYPE, '05:00', '07:00');
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removePersonIfPresent('chat-decline');
  });

  it('decline: nothing is booked, a notice says so, Claude is not asked, and the conversation waits for the person', async () => {
    const asked = await say(token, ASK);
    expect(asked.body).toMatchObject({ status: 'awaiting_confirmation', proposal: bookingProposal(day, '05:00', '06:00', TYPE) });

    const res = await decline(token, proposalIdOf(asked.body));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', activity: null, proposal: null, remainingToday: LIMIT - 1 });
    expect(res.body?.messages).toEqual([{ seq: 5, from: 'notice', text: 'Nothing was changed.', at: expect.any(String) }]);

    // What Claude will read at its next step: the change was declined. No answer of Claude follows.
    expect((await storedEntries(token)).map((entry) => entry.role)).toEqual(['user', 'system', 'assistant', 'user']);
    expect((await storedResults()).map((result) => result.outcome)).toEqual(['declined']);
    expect(await appointmentsOf(token)).toEqual([]);
    // A declined proposal is gone: it can be neither confirmed nor declined again.
    expect(await confirm(token, proposalIdOf(asked.body))).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
  });

  it('the same request again makes a new proposal', async () => {
    const res = await say(token, ASK);
    expect(res.body).toMatchObject({ status: 'awaiting_confirmation', proposal: bookingProposal(day, '05:00', '06:00', TYPE), remainingToday: LIMIT - 2 });
    proposalId = proposalIdOf(res.body);
  });

  it('a message that is refused while the proposal waits changes nothing: the proposal keeps waiting', async () => {
    expect(await say(token, '   ')).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect((await conversation(token)).body).toMatchObject({ status: 'awaiting_confirmation', proposal: { proposalId }, remainingToday: LIMIT - 2 });
  });

  it('a typed "yes" confirms nothing: the proposal is dropped, Claude asks again, and a new proposal waits', async () => {
    const res = await say(token, 'yes');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'awaiting_confirmation', proposal: bookingProposal(day, '05:00', '06:00', TYPE), remainingToday: LIMIT - 3 });
    expect(res.body?.messages).toEqual([{ seq: expect.any(Number), from: 'person', text: 'yes', at: expect.any(String) }]);
    expect(proposalIdOf(res.body)).not.toBe(proposalId);
    expect(await appointmentsOf(token)).toEqual([]);

    // The dropped proposal is gone, and Claude was told it was not confirmed.
    expect(await confirm(token, proposalId)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
    expect((await storedResults()).map((result) => result.outcome)).toEqual(['declined', 'not_confirmed']);
    proposalId = proposalIdOf(res.body);
  });

  it('any other message drops the proposal too, and is answered as usual', async () => {
    const res = await say(token, HELLO);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: null, remainingToday: LIMIT - 4 });
    expect((res.body?.messages as { from: string; text: string }[]).map((message) => [message.from, message.text])).toEqual([
      ['person', HELLO],
      ['assistant', HELLO_ANSWER],
    ]);
    expect((await storedResults()).map((result) => result.outcome)).toEqual(['declined', 'not_confirmed', 'not_confirmed']);
    expect(await confirm(token, proposalId)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
    expect(await appointmentsOf(token)).toEqual([]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-confirm-trouble.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a confirmation that meets trouble (5.4, 7.4)', () => {
  const TYPE = 'assistant trouble journey';
  // The day the fake asks to book on: {{date+28}} of its answer file, at 04:00, 05:00 and 06:00,
  // one hour for each of the three troubles.
  let day: string;
  let token: string;
  let rivalToken: string;
  let typeId: string;

  const propose = async (text: string): Promise<string> => {
    const res = await say(token, text);
    expect(res.body).toMatchObject({ status: 'awaiting_confirmation' });
    return (res.body?.proposal as { proposalId: string }).proposalId;
  };

  beforeAll(async () => {
    day = await dayOfJourney(28);
    token = await newUser('chat-trouble');
    rivalToken = await newUser('chat-rival');
    await removeFromCalendar(TYPE);
    ({ typeId } = await openWindow(day, TYPE, '04:00', '07:00'));
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removePersonIfPresent('chat-trouble');
    await removePersonIfPresent('chat-rival');
  });

  it('the slot is taken between the proposal and the confirmation: the booking is refused by the calendar, shown as refused with its code, and Claude is told', async () => {
    const proposalId = await propose('fake: book me the slot somebody else takes');
    // Somebody else books the proposed hour through the calendar's own route.
    const slots = ((await api('GET', calendarPath(`/view?from=${day}&to=${day}`), rivalToken)).body?.days as { slots: { start: string; typeId: string }[] }[])[0]!.slots;
    const first = slots.find((slot) => slot.typeId === typeId)!;
    expect((await api('POST', calendarPath('/appointments'), rivalToken, { start: first.start })).status).toBe(201);

    const res = await confirm(token, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { ...bookingProposal(day, '04:00', '05:00', TYPE, 'refused', 'slot_taken'), proposalId } });
    const messages = res.body?.messages as { from: string; text: string }[];
    expect(messages.map((message) => message.from)).toEqual(['assistant']);
    expect(JSON.parse(messages[0]?.text ?? '')).toMatchObject({ error: 'slot_taken' });
    expect(await appointmentsOf(token)).toEqual([]);
    expect(await appointmentsOf(rivalToken)).toHaveLength(1);
    expect((await startAgain(token)).status).toBe(204);
  });

  it('two confirmations of one proposal at the same moment: one books, the other finds no proposal, and there is one appointment', async () => {
    const proposalId = await propose('fake: book me the slot confirmed twice');
    const answers = await Promise.all([confirm(token, proposalId), confirm(token, proposalId)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 404]);
    expect(answers.find((answer) => answer.status === 404)?.body).toMatchObject({ error: 'proposal_not_found' });
    expect(answers.find((answer) => answer.status === 200)?.body).toMatchObject({ proposal: { proposalId, actions: [{ outcome: 'done' }] } });
    expect(await appointmentsOf(token)).toHaveLength(1);
    expect((await startAgain(token)).status).toBe(204);
  });

  it("Anthropic's spending limit is met after the change was made: the booking stays, the answer is 503, and continue gets the closing words without booking again", async () => {
    const proposalId = await propose('fake: book me a slot when the money runs out');
    const res = await confirm(token, proposalId);
    expect(res).toEqual({ status: 503, body: { error: 'assistant_budget_reached', message: expect.any(String) } });

    // The change was made and saved before Claude was asked: two appointments, and the proposal done.
    expect(await appointmentsOf(token)).toHaveLength(2);
    expect((await conversation(token)).body).toMatchObject({ status: 'working', proposal: { proposalId, actions: [{ outcome: 'done', error: null }] } });
    expect(await confirm(token, proposalId)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });

    const next = await goOn(token);
    expect(next.status).toBe(200);
    expect(next.body).toMatchObject({ status: 'idle', proposal: { proposalId, actions: [{ outcome: 'done' }] } });
    const messages = next.body?.messages as { from: string; text: string }[];
    expect(JSON.parse(messages[0]?.text ?? '')).toMatchObject({ outcome: 'done', appointment: { date: day, start: '06:00' } });
    expect(await appointmentsOf(token)).toHaveLength(2);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-note.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a note set through the assistant (5.4, 5.5)', () => {
  const TYPE = 'assistant note journey';
  const ASK = 'fake: add a note to my appointment of the note journey';
  // The day the fake asks the list of: {{date+22}} of its answer file. The appointment is at 05:00.
  let day: string;
  let token: string;
  let appointmentId: string;
  let proposalId: string;
  const summary = () =>
    assistantTexts('en').changes.setAppointmentNote({
      appointment: { date: day, start: '05:00', end: '06:00', type: TYPE, person: null },
      note: 'bring the documents',
      previous: 'first note',
    });

  beforeAll(async () => {
    day = await dayOfJourney(22);
    token = await newUser('chat-note');
    await removeFromCalendar(TYPE);
    const { typeId } = await openWindow(day, TYPE, '05:00', '07:00');
    appointmentId = (await bookSlots(token, day, typeId, [0], 'first note'))[0]!.appointmentId;
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removePersonIfPresent('chat-note');
  });

  it('a request for a note: Claude reads the appointments, then asks for the change by the id it read, and the proposal shows the new note and the one it replaces', async () => {
    const body = await askForChange(token, ASK);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', activity: null, proposal: proposalOf([summary()]), remainingToday: LIMIT - 1 });
    expect(summary()).toContain('"bring the documents"');
    expect(summary()).toContain('"first note"');
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
    // Nothing is changed yet.
    expect((await appointmentsOf(token)).map((appointment) => appointment.note)).toEqual(['first note']);
  });

  it('confirm sets it: the proposal is shown as done, and Claude is told the appointment with its new note', async () => {
    const res = await confirm(token, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { ...proposalOf([summary()], [['done', null]]), proposalId } });
    const messages = res.body?.messages as { from: string; text: string }[];
    expect(messages.map((message) => message.from)).toEqual(['assistant']);
    // The fake answers with the result of the change, word for word: what Claude was given.
    const given = JSON.parse(messages[0]?.text ?? '') as { outcome: string; message: string; appointment: Record<string, unknown> };
    expect(given.outcome).toBe('done');
    expect(given.message).toContain('pressed the confirm button');
    expect(given.appointment).toMatchObject({ id: appointmentId, date: day, start: '05:00', note: 'bring the documents', status: 'booked' });
  });

  it("the calendar's own route gives the note back, on the same appointment", async () => {
    const booked = await appointmentsOf(token);
    expect(booked).toHaveLength(1);
    expect(booked[0]).toMatchObject({ appointmentId, note: 'bring the documents', status: 'booked' });
  });

  it('Claude asked for the change with the id of the list and the note, and nothing else', async () => {
    const stored = await storedEntries(token);
    expect(stored.map((entry) => entry.role)).toEqual(['user', 'system', 'assistant', 'user', 'assistant', 'user', 'assistant']);
    expect(stored[2]?.content).toEqual([expect.objectContaining({ type: 'tool_use', name: 'list_appointments', input: { calendarId: ADA, from: day, to: day } })]);
    expect(stored[4]?.content).toEqual([expect.objectContaining({ type: 'tool_use', name: 'set_appointment_note', input: { calendarId: ADA, appointmentId, note: 'bring the documents' } })]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-move.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('an appointment moved through the assistant (5.4, 5.5)', () => {
  const TYPE = 'assistant moving journey';
  const ASK = 'fake: move my appointment of the moving journey';
  // The day the fake asks the list of and moves within: {{date+23}} of its answer file. The
  // appointment is at 04:00 and the fake asks to move it to 06:00.
  let day: string;
  let token: string;
  let oldId: string;
  let newId: string;
  let proposalId: string;
  const summary = () =>
    assistantTexts('en').changes.changeAppointment({
      appointment: { date: day, start: '04:00', end: '05:00', type: TYPE, person: null },
      to: { date: day, start: '06:00', end: '07:00', type: TYPE, secondTime: false },
    });

  beforeAll(async () => {
    day = await dayOfJourney(23);
    token = await newUser('chat-move');
    await removeFromCalendar(TYPE);
    const { typeId } = await openWindow(day, TYPE, '04:00', '07:00');
    oldId = (await bookSlots(token, day, typeId, [0], 'keep this note'))[0]!.appointmentId;
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removePersonIfPresent('chat-move');
  });

  it('a request to move: the proposal names the old time and the new one, and nothing is moved', async () => {
    const body = await askForChange(token, ASK);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf([summary()]), remainingToday: LIMIT - 1 });
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
    expect((await appointmentsOf(token)).map((appointment) => appointment.appointmentId)).toEqual([oldId]);
  });

  it('confirm moves it: Claude is told the new appointment, with a new id and the note kept, and which one it replaces', async () => {
    const res = await confirm(token, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { ...proposalOf([summary()], [['done', null]]), proposalId } });
    const messages = res.body?.messages as { from: string; text: string }[];
    const given = JSON.parse(messages[0]?.text ?? '') as { outcome: string; appointment: Record<string, unknown>; replaced: Record<string, unknown> };
    expect(given.outcome).toBe('done');
    expect(given.appointment).toMatchObject({ date: day, start: '06:00', end: '07:00', type: TYPE, note: 'keep this note', status: 'booked' });
    expect(given.replaced).toEqual({ id: oldId, date: day, start: '04:00', end: '05:00', status: 'cancelled' });
    newId = given.appointment.id as string;
    expect(newId).not.toBe(oldId);
  });

  it("the calendar's own route finds the appointment at its new time, and the old one cancelled as changed", async () => {
    const booked = await appointmentsOf(token);
    expect(booked).toHaveLength(1);
    expect(booked[0]).toMatchObject({ appointmentId: newId, typeName: TYPE, status: 'booked', note: 'keep this note' });

    const all = (await api('GET', calendarPath(`/appointments?from=${day}&to=${day}&status=all`), token)).body?.appointments as (Booked & { cancelReason?: string })[];
    expect(all.map((appointment) => [appointment.appointmentId, appointment.status, appointment.cancelReason ?? null])).toEqual([
      [oldId, 'cancelled', 'changed'],
      [newId, 'booked', null],
    ]);
  });

  it('Claude asked for the move with the id of the list, a day and a time, and nothing else', async () => {
    const stored = await storedEntries(token);
    expect(stored[4]?.content).toEqual([expect.objectContaining({ type: 'tool_use', name: 'change_appointment', input: { calendarId: ADA, appointmentId: oldId, date: day, time: '06:00' } })]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-cancel-both.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('two cancellations in one proposal (5.4, 5.5 rule 4)', () => {
  const TYPE = 'assistant cancelling journey';
  const ASK = 'fake: cancel both my appointments of the cancelling journey';
  // The day the fake asks the list of: {{date+24}} of its answer file. The two appointments are at
  // 04:00 and 06:00.
  let day: string;
  let token: string;
  let early: Booked;
  let late: Booked;
  let proposalId: string;
  const summaries = () =>
    [
      ['04:00', '05:00'],
      ['06:00', '07:00'],
    ].map(([start, end]) => assistantTexts('en').changes.cancelAppointment({ date: day, start: start!, end: end!, type: TYPE, person: null }));

  beforeAll(async () => {
    day = await dayOfJourney(24);
    token = await newUser('chat-cancel');
    await removeFromCalendar(TYPE);
    const { typeId } = await openWindow(day, TYPE, '04:00', '07:00');
    [early, late] = (await bookSlots(token, day, typeId, [0, 2])) as [Booked, Booked];
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removePersonIfPresent('chat-cancel');
  });

  it('"cancel both": Claude asks for two changes in one answer, and one proposal holds both, each in its own sentence', async () => {
    const body = await askForChange(token, ASK);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf(summaries()), remainingToday: LIMIT - 1 });
    expect((body?.proposal as { question: string }).question).toBe('Make these 2 changes?');
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
    expect(await appointmentsOf(token)).toHaveLength(2);

    // One answer of Claude with the two requests, the ids those of the list it was given.
    const stored = await storedEntries(token);
    expect(stored[4]?.content).toEqual([
      expect.objectContaining({ type: 'tool_use', name: 'cancel_appointment', input: { calendarId: ADA, appointmentId: early.appointmentId } }),
      expect.objectContaining({ type: 'tool_use', name: 'cancel_appointment', input: { calendarId: ADA, appointmentId: late.appointmentId } }),
    ]);
  });

  it('confirmed while the first is inside the notice for cancelling: the calendar refuses that one and cancels the other, and each line of the proposal has its own outcome', async () => {
    // The Administrator sets the notice to a number of whole hours that ends between the two
    // appointments: the first, two hours earlier, is inside it, the second is not. The setting
    // is put back whatever happens.
    const before = (await api('GET', calendarPath('/settings'), adminToken)).body as Record<string, unknown>;
    const settings = {
      cancellationNoticeHours: before.cancellationNoticeHours,
      minBookingNoticeHours: before.minBookingNoticeHours,
      bookingHorizonDays: before.bookingHorizonDays,
      maxFutureAppointmentsPerUser: before.maxFutureAppointmentsPerUser,
    };
    const hoursToTheFirst = (Date.parse(early.start) - Date.now()) / 3_600_000;
    let res: Awaited<ReturnType<typeof confirm>>;
    try {
      expect((await api('PUT', calendarPath('/settings'), adminToken, { ...settings, cancellationNoticeHours: Math.floor(hoursToTheFirst) + 1 })).status).toBe(200);
      res = await confirm(token, proposalId);
    } finally {
      expect((await api('PUT', calendarPath('/settings'), adminToken, settings)).status).toBe(200);
    }

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'idle',
      proposal: {
        ...proposalOf(summaries(), [
          ['refused', 'cancellation_notice_too_short'],
          ['done', null],
        ]),
        proposalId,
      },
    });
    expect((res.body?.messages as { from: string }[]).map((message) => message.from)).toEqual(['assistant']);
  });

  it('Claude is given one result for each change, in the order it asked: the refusal with its code, and the cancelled appointment', async () => {
    const results = await storedToolResults(token);
    expect(results).toHaveLength(3);
    expect(results[1]).toEqual({ error: 'cancellation_notice_too_short', message: expect.any(String) });
    expect(results[2]).toMatchObject({ outcome: 'done', appointment: { id: late.appointmentId, start: '06:00', status: 'cancelled' } });
  });

  it("the calendar's own route shows the first appointment still booked and the second cancelled", async () => {
    const all = (await api('GET', calendarPath(`/appointments?from=${day}&to=${day}&status=all`), token)).body?.appointments as Booked[];
    expect(all.map((appointment) => [appointment.appointmentId, appointment.status])).toEqual([
      [early.appointmentId, 'booked'],
      [late.appointmentId, 'cancelled'],
    ]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-daily-limit.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the daily limit (4.4, 6.1)', () => {
  let token: string;

  beforeAll(async () => {
    token = await newUser('chat-limit');
    expect((await startAgain(token)).status).toBe(204);
  });

  afterAll(async () => {
    await removePersonIfPresent('chat-limit');
  });

  it("takes today's messages one by one, counting down to none left", async () => {
    for (let sent = 1; sent <= LIMIT; sent++) {
      const res = await say(token, `Message ${sent} of today`);
      expect(res.status).toBe(200);
      expect(res.body?.remainingToday).toBe(LIMIT - sent);
    }
  });

  it('refuses the next one with 429, and the conversation is as it was', async () => {
    const before = (await conversation(token)).body;
    expect(before).toMatchObject({ status: 'idle', remainingToday: 0 });
    expect((before?.messages as unknown[]).length).toBe(2 * LIMIT);

    const res = await say(token, 'One too many');
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: 'assistant_limit_reached', message: expect.any(String) });
    expect((await conversation(token)).body).toEqual(before);
  });

  it('a new conversation does not give the messages back', async () => {
    expect((await startAgain(token)).status).toBe(204);
    expect((await say(token, HELLO)).status).toBe(429);
    expect((await conversation(token)).body).toEqual(none(0));
  });
});

// Explained in simple words in docs/journeys/backend/assistant-cannot-answer.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('when Claude cannot answer (6.1, 7.4)', () => {
  let token: string;

  beforeAll(async () => {
    token = await newUser('chat-down');
    expect((await startAgain(token)).status).toBe(204);
  });

  afterAll(async () => {
    await removePersonIfPresent('chat-down');
  });

  it.each([
    ['the spending limit of the Anthropic account is reached', 'fake: a spending limit of our own', 'assistant_budget_reached'],
    ['Anthropic is overloaded', 'fake: overloaded', 'assistant_unavailable'],
  ])('answers 503 when %s, keeps the message, and leaves the conversation waiting for its step', async (_when, text, code) => {
    const res = await say(token, text);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: code, message: expect.any(String) });

    const kept = (await conversation(token)).body;
    expect(kept).toMatchObject({
      conversationId: expect.any(String),
      language: 'en',
      status: 'working',
      messages: [{ seq: 1, from: 'person', text }],
      activity: 'Working…',
    });
    expect((kept?.messages as unknown[]).length).toBe(1);

    // The step is still to do: another message is not taken meanwhile.
    expect(await say(token, HELLO)).toMatchObject({ status: 409, body: { error: 'assistant_busy' } });

    // `continue` is the way on. The trouble has not passed: the same 503, and the step still waits.
    expect(await goOn(token)).toEqual({ status: 503, body: { error: code, message: expect.any(String) } });
    expect((await conversation(token)).body).toMatchObject({ status: 'working', messages: [{ seq: 1, from: 'person', text }] });

    // Giving the step up is the other way out.
    expect((await startAgain(token)).status).toBe(204);
  });

  it('an outage in the middle of an exchange passes: continue fails once, then carries on from where the exchange was', async () => {
    const text = 'fake: an outage after the read';
    // The first step goes well: Claude asks for the settings, and they are read.
    const first = await say(token, text);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ status: 'working', activity: "Looking at the calendar's settings…" });

    // The second step meets the outage. Nothing is lost: the read and its result are kept.
    expect(await goOn(token)).toMatchObject({ status: 503, body: { error: 'assistant_unavailable' } });
    expect((await conversation(token)).body).toMatchObject({ status: 'working', activity: "Looking at the calendar's settings…" });

    // The same call again, once Anthropic answers: the exchange ends with what the read gave.
    const third = await goOn(token);
    expect(third.status).toBe(200);
    expect(third.body).toMatchObject({ status: 'idle', activity: null });
    const messages = third.body?.messages as { seq: number; from: string; text: string }[];
    expect(messages.map((message) => [message.seq, message.from])).toEqual([[5, 'assistant']]);
    expect(JSON.parse(messages[0]?.text ?? '')).toMatchObject({ timeZone: expect.any(String), cancellationNoticeHours: expect.any(Number) });

    // The settings were read once: the step that failed did not run the read again.
    const roles = (await storedEntries(token)).map((entry) => entry.role);
    expect(roles).toEqual(['user', 'system', 'assistant', 'user', 'assistant']);
    expect((await startAgain(token)).status).toBe(204);
  });

  it('answers again right after: the local stack does not remember a spending limit', async () => {
    const res = await say(token, HELLO);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', messages: [{ from: 'person' }, { from: 'assistant', text: HELLO_ANSWER }] });
  });

  it('counted every message that was saved, answered or not, and no continue', async () => {
    // Two that got no answer, the one of the outage that passed, and the hello: four.
    expect((await conversation(token)).body?.remainingToday).toBe(LIMIT - 4);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-who-may.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('who may talk to the assistant (6)', () => {
  // A person with an account and no link to any calendar, and one whose invitation to the first
  // calendar still waits for their answer: both converse, and neither has a calendar.
  let nobodyToken: string;
  let invitedToken: string;

  beforeAll(async () => {
    await removePersonIfPresent('chat-nobody');
    await removePersonIfPresent('chat-invited');
    const nobody = await createPerson('chat-nobody', { calendarId: null });
    nobodyToken = await signIn(nobody.email, nobody.password);
    const invited = await createPerson('chat-invited', { link: { state: 'pending' } });
    invitedToken = await signIn(invited.email, invited.password);
  });

  afterAll(async () => {
    await removePersonIfPresent('chat-nobody');
    await removePersonIfPresent('chat-invited');
  });

  it.each([
    ['GET', '/assistant/conversation', undefined],
    ['DELETE', '/assistant/conversation', undefined],
    ['POST', '/assistant/messages', { text: HELLO }],
    ['POST', '/assistant/continue', undefined],
    ['POST', `/assistant/proposals/${NO_PROPOSAL}/confirm`, undefined],
    ['POST', `/assistant/proposals/${NO_PROPOSAL}/decline`, undefined],
  ])('%s %s without a token is 401 (API Gateway answers)', async (method, path, body) => {
    const res = await api(method, path, undefined, body);
    expect(res.status).toBe(401);
  });

  it('a person with no link to any calendar is answered like anybody else: no conversation yet, nothing to continue, no proposal', async () => {
    expect(await conversation(nobodyToken)).toEqual({ status: 200, body: none(LIMIT) });
    expect(await goOn(nobodyToken)).toMatchObject({ status: 409, body: { error: 'nothing_to_continue' } });
    expect(await confirm(nobodyToken, NO_PROPOSAL)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
    expect(await decline(nobodyToken, NO_PROPOSAL)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
    expect(await startAgain(nobodyToken)).toEqual({ status: 204, body: undefined });
  });

  it("that person's message is answered, and counted", async () => {
    const res = await say(nobodyToken, HELLO);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ language: 'en', status: 'idle', messages: [{ seq: 1, from: 'person' }, { seq: 3, from: 'assistant', text: HELLO_ANSWER }], remainingToday: LIMIT - 1 });
  });

  it('that person has no calendar: list_my_calendars is empty, and a tool on any calendar is answered as for a calendar that does not exist', async () => {
    const listed = await sayAndRead(nobodyToken, 'fake: which calendars do I have?');
    expect(listed.reads).toBe(1);
    // The fake answers with the result it was given, word for word.
    expect(JSON.parse(lastSaid(listed.body))).toEqual({ calendars: [] });

    const asked = await sayAndRead(nobodyToken, 'fake: what are the settings of the first calendar?');
    expect(asked.reads).toBe(1);
    expect(JSON.parse(lastSaid(asked.body))).toEqual(NO_CALENDAR);
    expect(await storedToolRequests(nobodyToken)).toEqual([
      { name: 'list_my_calendars', input: {} },
      { name: 'get_settings', input: { calendarId: ADA } },
    ]);
    // Nothing of the first calendar is in what Claude was given.
    expect(JSON.stringify(await storedEntries(nobodyToken))).not.toContain(FIRST_CALENDAR.name);
  });

  it("that person is offered the User's tools alone: a tool of the Administrator is answered as one that does not exist", async () => {
    const asked = await sayAndRead(nobodyToken, 'fake: change a setting, which a User cannot');
    expect(JSON.parse(lastSaid(asked.body))).toEqual(noSuchTool(FOR_A_USER));
  });

  it('a person whose invitation still waits has no calendar either: the calendar they are invited to is answered as one that does not exist', async () => {
    const listed = await sayAndRead(invitedToken, 'fake: which calendars do I have?');
    expect(JSON.parse(lastSaid(listed.body))).toEqual({ calendars: [] });
    const asked = await sayAndRead(invitedToken, 'fake: what are the settings of the first calendar?');
    expect(JSON.parse(lastSaid(asked.body))).toEqual(NO_CALENDAR);
    expect(JSON.stringify(await storedEntries(invitedToken))).not.toContain(FIRST_CALENDAR.name);
  });

  it('the Administrator and a User of the second calendar alone converse too, and the first calendar is answered to them as one that does not exist', async () => {
    for (const [address, password] of [
      [BRUNO, BRUNO_PASSWORD],
      [DARIO, DARIO_PASSWORD],
    ] as const) {
      const token = await signIn(address, password);
      // A seeded person is the same account at every run: its count of today starts again.
      await forgetDailyUse(subOf(token));
      expect((await startAgain(token)).status).toBe(204);
      const asked = await sayAndRead(token, 'fake: what are the settings of the first calendar?');
      expect(asked.reads).toBe(1);
      expect(JSON.parse(lastSaid(asked.body))).toEqual(NO_CALENDAR);
      expect(await storedToolResults(token)).toEqual([NO_CALENDAR]);
      expect(JSON.stringify(await storedEntries(token))).not.toContain(FIRST_CALENDAR.name);
      expect((await startAgain(token)).status).toBe(204);
    }
  });

  it('the Administrator has a conversation of their own, like a User', async () => {
    // The seeded Administrator is the same account at every run: its count of today starts again.
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
    const res = await say(adminToken, HELLO);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ language: 'en', messages: [{ seq: 1, from: 'person' }, { seq: 3, from: 'assistant', text: HELLO_ANSWER }] });
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  it('the super-user, who holds no link, converses as the Administrator of every calendar: Claude is given the list of the Users of the first, a read of the Administrator alone', async () => {
    const superToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
    // The seeded super-user is the same account at every run: its count of today starts again.
    await forgetDailyUse(subOf(superToken));
    expect((await startAgain(superToken)).status).toBe(204);
    // The fake answers this sentence, at its first step, with a request for list_users.
    const res = await say(superToken, 'fake: book the slot of the journey for its User');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'working', proposal: null, remainingToday: LIMIT - 1 });
    expect(await storedToolRequests(superToken)).toEqual([{ name: 'list_users', input: { calendarId: ADA } }]);
    // What Claude was given: the accepted Users of the first calendar, each an identifier and a
    // name. Nobody of the second calendar alone, no Administrator, and not the person invited.
    const [given] = (await storedToolResults(superToken)) as { users: { userId: string; name: string }[] }[];
    const names = given!.users.map((user) => user.name);
    expect(names).toEqual(expect.arrayContaining(['Alice Liddell', 'Carla Fracci']));
    expect(names).not.toContain('Dario Fo');
    expect(names).not.toContain('Throw Away chat-invited');
    expect(names).not.toContain('Throw Away chat-nobody');
    for (const user of given!.users) expect(Object.keys(user).sort()).toEqual(['name', 'userId']);
    // The step that would follow is given up.
    expect((await startAgain(superToken)).status).toBe(204);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-admin-tools-refused.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe("a User is not offered the Administrator's tools (3, 7.4)", () => {
  // The fake answers this sentence with a request for update_settings, whoever sends it.
  const ASK = 'fake: change a setting, which a User cannot';
  let token: string;
  let before: Record<string, unknown> | undefined;

  beforeAll(async () => {
    token = await newUser('chat-notadmin');
    before = (await api('GET', calendarPath('/settings'), adminToken)).body;
  });

  afterAll(async () => {
    await removePersonIfPresent('chat-notadmin');
  });

  it('Claude asks for a tool of the Administrator: no proposal is made, and the exchange goes on', async () => {
    const res = await say(token, ASK);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'working', activity: assistantTexts('en').working, proposal: null, remainingToday: LIMIT - 1 });
  });

  it('Claude was answered as for a tool that does not exist, with the tools of a User and none of the Administrator', async () => {
    const res = await goOn(token);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: null });
    // The fake answers with the result it was given, word for word.
    const messages = res.body?.messages as { from: string; text: string }[];
    expect(JSON.parse(messages[0]?.text ?? '')).toEqual(noSuchTool(FOR_A_USER));
    expect(await storedToolResults(token)).toEqual([noSuchTool(FOR_A_USER)]);
  });

  it('a tool that does not exist at all is answered with the same bytes', async () => {
    const { body, reads } = await sayAndRead(token, 'fake: use a tool that does not exist');
    expect(reads).toBe(1);
    expect(body).toMatchObject({ status: 'idle', proposal: null });
    // The two results as stored, as the texts Claude was given: the tool of the Administrator
    // first, then the made-up one.
    const results = (await storedEntries(token))
      .filter((entry) => entry.role === 'user' && Array.isArray(entry.content))
      .flatMap((entry) => entry.content as { content: string; is_error?: boolean }[]);
    expect(results).toHaveLength(2);
    expect(results[1]?.content).toBe(results[0]?.content);
    expect(results.map((result) => result.is_error)).toEqual([true, true]);
    expect((await storedToolRequests(token)).map((request) => request.name)).toEqual(['update_settings', 'erase_everything']);
  });

  it('the settings are as they were, and there is nothing to confirm', async () => {
    expect((await api('GET', calendarPath('/settings'), adminToken)).body).toEqual(before);
    expect((await conversation(token)).body).toMatchObject({ status: 'idle', proposal: null });
    expect(await confirm(token, NO_PROPOSAL)).toMatchObject({ status: 404, body: { error: 'proposal_not_found' } });
  });
});

// Explained in simple words in docs/journeys/backend/assistant-settings.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a setting changed through the assistant (3, 5.4, 5.5)', () => {
  const ASK = 'fake: set the booking horizon of the settings journey';
  // The value the fake asks for. No journey of this file books further ahead than 28 days, and
  // the other files' journeys write the settings they need, so a run that stops before the
  // settings are put back leaves a horizon that refuses none of them.
  const ASKED = 57;
  type Settings = { cancellationNoticeHours: number; minBookingNoticeHours: number; bookingHorizonDays: number; maxFutureAppointmentsPerUser: number | null };
  const writable = (body: Record<string, unknown> | undefined): Settings => {
    const { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser } = body as Settings;
    return { cancellationNoticeHours, minBookingNoticeHours, bookingHorizonDays, maxFutureAppointmentsPerUser };
  };
  const readSettings = async () => writable((await api('GET', calendarPath('/settings'), adminToken)).body);
  let before: Settings;
  let summary: string;
  let proposalId: string;

  beforeAll(async () => {
    before = await readSettings();
    // A run stopped before the end left the asked value: there would be nothing to change.
    if (before.bookingHorizonDays === ASKED) {
      before = { ...before, bookingHorizonDays: 56 };
      expect((await api('PUT', calendarPath('/settings'), adminToken, before)).status).toBe(200);
    }
    summary = assistantTexts('en').changes.updateSettings({ changes: [{ setting: 'bookingHorizonDays', from: before.bookingHorizonDays, to: ASKED }] });
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    // Whatever happened above, the settings go back to what they were.
    expect((await api('PUT', calendarPath('/settings'), adminToken, before)).status).toBe(200);
    await startAgain(adminToken);
  });

  it('a request to change a setting: the proposal shows that setting as it is and as it would become, and nothing is changed', async () => {
    const res = await say(adminToken, ASK);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ language: 'en', status: 'awaiting_confirmation', activity: null, proposal: proposalOf([summary]), remainingToday: LIMIT - 1 });
    expect(summary).toMatch(/^Change the settings\. Booking horizon: from \d+ days? to 57 days\.$/);
    proposalId = (res.body?.proposal as { proposalId: string }).proposalId;
    expect(await readSettings()).toEqual(before);
  });

  it('confirm changes it: the proposal is shown as done, and Claude is told the settings as saved', async () => {
    const res = await confirm(adminToken, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { ...proposalOf([summary], [['done', null]]), proposalId } });
    const messages = res.body?.messages as { from: string; text: string }[];
    const given = JSON.parse(messages[0]?.text ?? '') as { outcome: string; settings: Record<string, unknown> };
    expect(given.outcome).toBe('done');
    expect(given.settings).toEqual({ timeZone: expect.any(String), ...before, bookingHorizonDays: ASKED });
  });

  it("the calendar's own route gives the new value back, the other settings as they were, changed by the Administrator", async () => {
    const read = (await api('GET', calendarPath('/settings'), adminToken)).body;
    expect(writable(read)).toEqual({ ...before, bookingHorizonDays: ASKED });
    expect(read?.updatedBy).toEqual({ id: subOf(adminToken), role: 'admin' });
  });

  it('Claude asked for the one setting, and nothing else', async () => {
    const stored = await storedEntries(adminToken);
    expect(stored.map((entry) => entry.role)).toEqual(['user', 'system', 'assistant', 'user', 'assistant']);
    expect(stored[2]?.content).toEqual([expect.objectContaining({ type: 'tool_use', name: 'update_settings', input: { calendarId: ADA, bookingHorizonDays: ASKED } })]);
  });

  it("put back through the calendar's own route, the settings are as before the journey", async () => {
    expect((await api('PUT', calendarPath('/settings'), adminToken, before)).status).toBe(200);
    expect(await readSettings()).toEqual(before);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-booking-for-user.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the Administrator books for a User through the assistant (3, 5.4, 5.5)', () => {
  const TYPE = 'assistant booking for a user journey';
  const ASK = 'fake: book the slot of the journey for its User';
  // The User the fake asks to book for: the throw-away person whose short name its answer file
  // holds inside the User's name, "Throw Away chat-booked", by which it finds the identifier in the
  // list of the calendar's Users, which holds the seeded Users too.
  const USER = 'chat-booked';
  const NAME = `Throw Away ${USER}`;
  // The day the fake asks to book on: {{date+21}} of its answer file, at 05:00.
  let day: string;
  let userToken: string;
  let summary: string;
  let proposalId: string;
  let appointmentId: string;

  beforeAll(async () => {
    day = await dayOfJourney(21);
    userToken = await newUser(USER);
    await removeFromCalendar(TYPE);
    await openWindow(day, TYPE, '05:00', '07:00');
    summary = assistantTexts('en').changes.bookAppointment({ date: day, start: '05:00', end: '06:00', type: TYPE, note: null, secondTime: false, person: NAME });
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeFromCalendar(TYPE);
    await removePersonIfPresent(USER);
  });

  it('a request to book for a User: the Users are read first, then the proposal names the person, and nothing is booked', async () => {
    // One step reads the Users, for the identifier; the next asks for the booking.
    const { body, reads } = await sayAndRead(adminToken, ASK);
    expect(reads).toBe(1);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', activity: null, proposal: proposalOf([summary]), remainingToday: LIMIT - 1 });
    expect(summary).toContain(`Book an appointment for ${NAME} on `);
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
    expect(await appointmentsOf(userToken)).toEqual([]);
  });

  it('confirm books it: the proposal is shown as done, and Claude is told the appointment and whose it is', async () => {
    const res = await confirm(adminToken, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { ...proposalOf([summary], [['done', null]]), proposalId } });
    const messages = res.body?.messages as { from: string; text: string }[];
    const given = JSON.parse(messages[0]?.text ?? '') as { outcome: string; appointment: Record<string, unknown> };
    expect(given.outcome).toBe('done');
    expect(given.appointment).toMatchObject({ date: day, start: '05:00', end: '06:00', type: TYPE, user: NAME, userId: subOf(userToken), note: null, status: 'booked' });
    appointmentId = given.appointment.id as string;
  });

  it("the User finds the appointment in their own list, through the calendar's own route, booked by the Administrator", async () => {
    const booked = await appointmentsOf(userToken);
    expect(booked).toHaveLength(1);
    expect(booked[0]).toMatchObject({ appointmentId, typeName: TYPE, status: 'booked', note: null, createdBy: { id: subOf(adminToken), role: 'admin' } });
    expect(booked[0]).not.toHaveProperty('user');
  });

  it("Claude read the Users first, then asked for the booking with the User's identifier, a day and a time, and nothing else", async () => {
    const requests = await storedToolRequests(adminToken);
    expect(requests.map((request) => request.name)).toEqual(['list_users', 'book_appointment']);
    expect(requests[1]?.input).toEqual({ calendarId: ADA, userId: subOf(userToken), date: day, time: '05:00' });
  });
});

// Explained in simple words in docs/journeys/backend/assistant-blocking.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('time blocked through the assistant (3, 5.4, 5.5)', () => {
  const TYPE = 'assistant blocking journey';
  const ASK = 'fake: block an hour of the day of the blocking journey';
  const ASK_FREE = 'fake: what is free on the day of the blocking journey?';
  // What the fake asks to leave of the day: its answer file's hours around 05:00 to 06:00.
  const LEFT = [
    { start: '04:00', end: '05:00', type: TYPE },
    { start: '06:00', end: '07:00', type: TYPE },
  ];
  // The day the fake asks to block on: {{saturday+12}} of its answer file.
  let day: string;
  let typeId: string;
  let summary: string;
  let proposalId: string;

  beforeAll(async () => {
    day = await saturdayOfJourney(12);
    await removeFromCalendar(TYPE);
    ({ typeId } = await openPattern(day, TYPE, '04:00', '07:00'));
    // The day as it is: the journey's three hours, with whatever else the local calendar holds on it.
    const { hasOverride, hours, extras } = await hoursOfDay(day);
    expect(hours).toContainEqual({ start: '04:00', end: '07:00', type: TYPE, source: 'pattern' });
    const now = { from: hasOverride ? ('own' as const) : ('patterns' as const), windows: hours.map(({ start, end, type }) => ({ start, end, type })) };
    summary = assistantTexts('en').changes.setDateOverride({ date: day, now, then: { from: 'own', windows: LEFT }, extras });
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeFromCalendar(TYPE);
    await expectHoursAsBefore(day, typeId);
  });

  it('a request to block an hour: Claude reads the day and the types, then asks for the hours that are left, and the proposal shows the day as it is and as it would become', async () => {
    const { body, reads } = await sayAndRead(adminToken, ASK);
    expect(reads).toBe(2);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', activity: null, proposal: proposalOf([summary]), remainingToday: LIMIT - 1 });
    expect(summary).toContain('for this day only. As it is now (');
    expect(summary).toContain(`As it would become: 04:00–05:00 (${TYPE}), 06:00–07:00 (${TYPE}).`);
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
    // Nothing is changed yet: the day has its three hours from the pattern.
    expect((await hoursOfDay(day)).hours).toContainEqual({ start: '04:00', end: '07:00', type: TYPE, source: 'pattern' });
  });

  it("confirm blocks it: the proposal is shown as done, and Claude is told the day's own hours as saved", async () => {
    const res = await confirm(adminToken, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { ...proposalOf([summary], [['done', null]]), proposalId } });
    const messages = res.body?.messages as { from: string; text: string }[];
    expect(JSON.parse(messages[0]?.text ?? '')).toMatchObject({
      outcome: 'done',
      date: day,
      hoursOfItsOwn: [
        { start: '04:00', end: '05:00' },
        { start: '06:00', end: '07:00' },
      ],
    });
  });

  it("the calendar's own route shows the day with hours of its own, and the hour from 05:00 is no longer a free slot", async () => {
    const { hasOverride, hours } = await hoursOfDay(day);
    expect(hasOverride).toBe(true);
    expect(hours).toEqual(LEFT.map((window) => ({ ...window, source: 'override' })));
    const { zone, view } = await dayOfCalendar(day);
    expect(view.slots.filter((slot) => slot.typeId === typeId).map((slot) => localTimeOf(slot.start, zone))).toEqual(['04:00', '06:00']);
  });

  it('asked what is free that day, Claude reads it again and is given the two hours left, each from the hours of the day itself', async () => {
    const { body, reads } = await sayAndRead(adminToken, ASK_FREE);
    expect(reads).toBe(1);
    expect(body).toMatchObject({ status: 'idle', proposal: null, remainingToday: LIMIT - 2 });
    // The fake answers with the result it was given, word for word.
    const messages = body?.messages as { from: string; text: string }[];
    const given = JSON.parse(messages.at(-1)?.text ?? '') as { days: Record<string, unknown>[] };
    expect(given.days).toEqual([{ date: day, weekday: expect.any(String), hasOverride: true, windows: LEFT.map((window) => ({ ...window, typeId, source: 'override' })), freeSlots: ['04:00', '06:00'], appointments: [] }]);
  });

  it('Claude asked for the day, the types and the hours of the day with the id of the type it read in the list, then for the day again, and nothing else', async () => {
    const windows = LEFT.map(({ start, end }) => ({ start, end, typeId }));
    expect(await storedToolRequests(adminToken)).toEqual([
      { name: 'get_calendar', input: { calendarId: ADA, from: day, to: day } },
      { name: 'list_types', input: { calendarId: ADA } },
      { name: 'set_date_override', input: { calendarId: ADA, date: day, windows } },
      { name: 'get_calendar', input: { calendarId: ADA, from: day, to: day } },
    ]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-blocking-refused.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a block over an appointment is refused by the calendar (3, 5.4, 8.3)', () => {
  const TYPE = 'assistant blocked journey';
  const ASK = 'fake: block an hour that somebody booked';
  const USER = 'chat-in-the-way';
  // The day the fake asks to block on: {{saturday+19}} of its answer file, from 05:00 to 06:00.
  let day: string;
  let typeId: string;
  let userToken: string;
  let appointmentId: string;
  let summary: string;
  let proposalId: string;

  beforeAll(async () => {
    day = await saturdayOfJourney(19);
    userToken = await newUser(USER);
    await removeFromCalendar(TYPE);
    ({ typeId } = await openPattern(day, TYPE, '04:00', '07:00'));
    // The User books the hour from 05:00, the second free slot of the journey's type.
    appointmentId = (await bookSlots(userToken, day, typeId, [1]))[0]!.appointmentId;
    const { hasOverride, hours, extras } = await hoursOfDay(day);
    const now = { from: hasOverride ? ('own' as const) : ('patterns' as const), windows: hours.map(({ start, end, type }) => ({ start, end, type })) };
    const then = [
      { start: '04:00', end: '05:00', type: TYPE },
      { start: '06:00', end: '07:00', type: TYPE },
    ];
    summary = assistantTexts('en').changes.setDateOverride({ date: day, now, then: { from: 'own', windows: then }, extras });
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeFromCalendar(TYPE);
    await expectHoursAsBefore(day, typeId);
    await removePersonIfPresent(USER);
  });

  it('the block is proposed all the same: the server looks for no appointment before the confirmation', async () => {
    const { body, reads } = await sayAndRead(adminToken, ASK);
    expect(reads).toBe(2);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf([summary]), remainingToday: LIMIT - 1 });
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
  });

  it('confirm: the calendar refuses, the proposal is shown as refused with the code, and Claude is told which appointment is in the way, whose it is and when', async () => {
    const res = await confirm(adminToken, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { ...proposalOf([summary], [['refused', 'availability_conflict']]), proposalId } });
    // The fake answers with the result it was given, word for word.
    const messages = res.body?.messages as { from: string; text: string }[];
    expect(JSON.parse(messages[0]?.text ?? '')).toEqual({
      error: 'availability_conflict',
      message: '1 appointment would fall outside the availability',
      conflicts: [{ id: appointmentId, userId: subOf(userToken), date: day, start: '05:00', end: '06:00' }],
    });
  });

  it("the calendar's own route shows the day as it was, from its pattern, and the appointment still booked", async () => {
    const { hasOverride, hours } = await hoursOfDay(day);
    expect(hasOverride).toBe(false);
    expect(hours).toContainEqual({ start: '04:00', end: '07:00', type: TYPE, source: 'pattern' });
    expect(await appointmentsOf(userToken)).toMatchObject([{ appointmentId, status: 'booked' }]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-pattern.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a weekly pattern created and deleted through the assistant (3, 5.4, 5.5)', () => {
  const TYPE = 'assistant pattern journey';
  const ASK = 'fake: open the weekly pattern of the pattern journey';
  const ASK_DELETE = 'fake: delete the weekly pattern of the pattern journey';
  // What the fake asks for: every Sunday from 04:00 to 06:00, valid from {{date+12}} to
  // {{date+18}} of its answer file, seven days that hold one Sunday, a weekday on which the calendar's journeys leave no hours of a day's own.
  let from: string;
  let until: string;
  let sunday: string;
  let typeId: string;
  let facts: { weekday: number; start: string; end: string; type: string; validFrom: string; validUntil: string };
  let proposalId: string;
  let patternId: string;
  const patternsOfJourney = async () => ((await api('GET', calendarPath('/patterns'), adminToken)).body?.patterns as { patternId: string; typeId: string }[]).filter((p) => p.typeId === typeId);

  beforeAll(async () => {
    from = await dayOfJourney(12);
    until = await dayOfJourney(18);
    sunday = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(from, n)).find((date) => weekdayOf(date) === 7)!;
    await removeFromCalendar(TYPE);
    const type = await api('POST', calendarPath('/types'), adminToken, { name: TYPE });
    expect(type.status).toBe(201);
    typeId = type.body?.typeId as string;
    facts = { weekday: 7, start: '04:00', end: '06:00', type: TYPE, validFrom: from, validUntil: until };
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeFromCalendar(TYPE);
    expect((await api('GET', calendarPath('/types'), adminToken)).body?.types).not.toContainEqual(expect.objectContaining({ name: TYPE }));
  });

  it('a request for a weekly pattern: Claude reads the types, then asks for the pattern, and the proposal names its weekday, hours, type and dates; nothing is created', async () => {
    const { body, reads } = await sayAndRead(adminToken, ASK);
    expect(reads).toBe(1);
    const summary = assistantTexts('en').changes.createPattern(facts);
    expect(summary).toContain(`Create a weekly pattern: every Sunday, from 04:00 to 06:00 (${TYPE}), valid from `);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf([summary]), remainingToday: LIMIT - 1 });
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
    expect(await patternsOfJourney()).toEqual([]);
  });

  it('confirm creates it: Claude is told the pattern with its id, and the calendar opens those hours on the one Sunday between its dates', async () => {
    const res = await confirm(adminToken, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { proposalId, actions: [{ outcome: 'done', error: null }] } });
    const messages = res.body?.messages as { from: string; text: string }[];
    const given = JSON.parse(messages[0]?.text ?? '') as { outcome: string; pattern: Record<string, unknown> };
    expect(given).toMatchObject({ outcome: 'done', pattern: { weekday: 'Sunday', start: '04:00', end: '06:00', validFrom: from, validUntil: until } });
    patternId = given.pattern.id as string;
    expect(await patternsOfJourney()).toMatchObject([{ patternId, weekday: 7, start: '04:00', end: '06:00', validFrom: from, validUntil: until }]);
    expect((await hoursOfDay(sunday)).hours).toContainEqual({ start: '04:00', end: '06:00', type: TYPE, source: 'pattern' });
  });

  it('a request to delete it: Claude reads the patterns, then asks for the deletion by the id it read, and the proposal names the pattern in full', async () => {
    const { body, reads } = await sayAndRead(adminToken, ASK_DELETE);
    expect(reads).toBe(1);
    const summary = assistantTexts('en').changes.deletePattern(facts);
    expect(summary).toContain('Delete the weekly pattern: every Sunday, from 04:00 to 06:00');
    expect(body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf([summary]), remainingToday: LIMIT - 2 });
    proposalId = (body?.proposal as { proposalId: string }).proposalId;
    expect(await patternsOfJourney()).toHaveLength(1);
  });

  it('confirm deletes it: Claude is told so, the pattern is gone and the Sunday has those hours no more', async () => {
    const res = await confirm(adminToken, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { proposalId, actions: [{ outcome: 'done', error: null }] } });
    const messages = res.body?.messages as { from: string; text: string }[];
    expect(JSON.parse(messages.at(-1)?.text ?? '')).toMatchObject({ outcome: 'done', deleted: true });
    expect(await patternsOfJourney()).toEqual([]);
    expect((await hoursOfDay(sunday)).hours.filter((window) => window.type === TYPE)).toEqual([]);
  });

  it('Claude asked for the pattern with a weekday in words and the id of the type, and for the deletion with the id of the pattern, and nothing else', async () => {
    expect(await storedToolRequests(adminToken)).toEqual([
      { name: 'list_types', input: { calendarId: ADA } },
      { name: 'create_pattern', input: { calendarId: ADA, weekday: 'Sunday', start: '04:00', end: '06:00', typeId, validFrom: from, validUntil: until } },
      { name: 'list_patterns', input: { calendarId: ADA } },
      { name: 'delete_pattern', input: { calendarId: ADA, patternId } },
    ]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-full-conversation.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a conversation filled to its bound (4.4, 9)', () => {
  const TYPE = 'assistant filling journey';
  const USER = 'chat-full';
  // The fake answers this sentence, at every step, with six requests for the same 31 days.
  const ASK = 'fake: read the month of the filling journey six times over';
  const FULL = assistantTexts('en').conversationFull;
  // The most one result of a tool weighs: the cut of docs/CONVERSATIONAL_ARCHITECTURE.md section 8.3.
  const RESULT_CAP = 6000;
  let token: string;
  let sub: string;
  let typeId: string;
  let full: Record<string, unknown> | undefined;
  // What each request cost the table, for the file of measurements; nothing of it is asserted.
  const costs: AssistantStepCost[] = [];
  const sizes: number[] = [];

  // Does one request to the assistant and notes what the table read and wrote for it.
  async function measured<T>(step: string, request: () => Promise<T>, transaction = true): Promise<T> {
    const before = await weighAssistant(sub);
    const res = await request();
    const after = await weighAssistant(sub);
    costs.push(assistantStepCost(step, before, after, transaction));
    sizes.push(after.storedBytes);
    return res;
  }

  beforeAll(async () => {
    token = await newUser(USER);
    sub = subOf(token);
    await removeFromCalendar(TYPE);
    // The month the fake asks for, 1 to 31 days after today: two windows a day, 00:00 to 02:00
    // and 02:00 to 04:00, from fourteen weekly patterns valid on those days alone. A month of such
    // days weighs more than one result may, so each read comes back cut.
    const from = await dayOfJourney(1);
    const to = await dayOfJourney(31);
    const type = await api('POST', calendarPath('/types'), adminToken, { name: TYPE });
    expect(type.status).toBe(201);
    typeId = type.body?.typeId as string;
    for (let weekday = 1; weekday <= 7; weekday++) {
      for (const [start, end] of [['00:00', '02:00'], ['02:00', '04:00']]) {
        expect((await api('POST', calendarPath('/patterns'), adminToken, { weekday, start, end, typeId, validFrom: from, validUntil: to })).status).toBe(201);
      }
    }
  });

  afterAll(async () => {
    reportAssistantCosts(costs);
    await removeFromCalendar(TYPE);
    const patterns = (await api('GET', calendarPath('/patterns'), adminToken)).body?.patterns as { typeId: string }[];
    expect(patterns.filter((p) => p.typeId === typeId)).toEqual([]);
    await removePersonIfPresent(USER);
  });

  it('one message, step after step: the conversation grows with every step until it is full, and the exchange is stopped there with the fixed sentence', async () => {
    let res = await measured('message', () => say(token, ASK));
    let steps = 1;
    while (res.status === 200 && res.body?.status === 'working') {
      expect(res.body.activity).toBe('Looking at the calendar…');
      res = await measured('continue', () => goOn(token));
      steps += 1;
    }
    expect(res.status).toBe(200);
    full = res.body;
    expect(full).toMatchObject({ status: 'idle', activity: null, proposal: null, remainingToday: LIMIT - 1 });
    expect((full?.messages as { from: string; text: string }[]).at(-1)).toMatchObject({ from: 'notice', text: FULL });
    // Stopped for its size, before the message had used all its requests to Claude.
    expect(steps).toBeLessThan(ASSISTANT_LIMITS.modelRequestsPerMessage);

    // Under the bound before the last step, at or over it after, and over by less than one step.
    // A step of five full results stores more than five times the cut: a result is a text kept
    // inside the text of its entry, where each of its quotation marks takes two bytes.
    expect(sizes.at(-2)).toBeLessThan(ASSISTANT_LIMITS.conversationBytes);
    expect(sizes.at(-1)).toBeGreaterThanOrEqual(ASSISTANT_LIMITS.conversationBytes);
    expect(sizes.at(-1)).toBeLessThan(ASSISTANT_LIMITS.conversationBytes + 2 * ASSISTANT_LIMITS.readsPerAnswer * RESULT_CAP);
  });

  it('each answer asked for six reads: five were run, each cut at 6 KB, and the sixth was told to ask again', async () => {
    const entries = (await storedEntries(token)).filter((entry) => entry.role === 'user' && Array.isArray(entry.content));
    expect(entries.length).toBe(sizes.length);
    for (const entry of entries) {
      const results = entry.content as { content: string; is_error?: boolean }[];
      expect(results).toHaveLength(ASSISTANT_LIMITS.readsPerAnswer + 1);
      for (const result of results.slice(0, ASSISTANT_LIMITS.readsPerAnswer)) {
        // As large as a result may be: the month is cut at a whole day, with the line that says so.
        expect(Buffer.byteLength(result.content, 'utf8')).toBeLessThanOrEqual(RESULT_CAP);
        expect(Buffer.byteLength(result.content, 'utf8')).toBeGreaterThan(RESULT_CAP - 500);
        expect(JSON.parse(result.content)).toMatchObject({ cut: expect.stringContaining('This result was too long') });
        expect(result.content).toContain(TYPE);
      }
      expect(results.at(-1)?.is_error).toBe(true);
      expect(JSON.parse(results.at(-1)?.content ?? '')).toMatchObject({ error: 'too_many_reads' });
    }
  });

  it('the next message is refused: conversation_full, and nothing is stored or counted for it', async () => {
    const res = await measured('message refused', () => say(token, HELLO));
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'conversation_full', message: expect.any(String) });
    expect(sizes.at(-1)).toBe(sizes.at(-2));
    // No step waits either.
    expect(await goOn(token)).toMatchObject({ status: 409, body: { error: 'nothing_to_continue' } });
  });

  it('the full conversation can still be read, whole', async () => {
    const res = await measured('read', () => conversation(token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ conversationId: full?.conversationId, status: 'idle', remainingToday: LIMIT - 1 });
    const messages = res.body?.messages as { seq: number; from: string; text: string }[];
    // Of everything stored the person reads two lines: their message and the fixed sentence.
    expect(messages.map((message) => message.from)).toEqual(['person', 'notice']);
    expect(messages[0]).toMatchObject({ seq: 1, text: ASK });
    expect(messages[1]?.text).toBe(FULL);
  });

  it('"New conversation" ends it, and the next message starts an empty one', async () => {
    expect((await measured('end', () => startAgain(token), false)).status).toBe(204);
    expect((await conversation(token)).body).toEqual(none(LIMIT - 1));

    const res = await measured('message, new conversation', () => say(token, HELLO));
    expect(res.status).toBe(200);
    expect(res.body?.conversationId).not.toBe(full?.conversationId);
    expect(res.body).toMatchObject({ status: 'idle', messages: [{ seq: 1, from: 'person', text: HELLO }, { seq: 3, from: 'assistant', text: HELLO_ANSWER }], remainingToday: LIMIT - 2 });
    expect(sizes.at(-1)).toBeLessThan(5000);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-other-instructions.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a conversation started under other instructions is over (4.3)', () => {
  const USER = 'chat-mark';
  const ASK = 'fake: read the settings of the mark journey';
  // The fake answers with the last result of a tool that the request holds, or says there is none.
  const ASK_LAST = 'fake: what was the last result you were given?';
  const NO_RESULT = '(no result of a tool in the request)';
  // A mark no deployment works out: sixteen characters, as a real one, but not hexadecimal.
  const OTHER_MARK = 'another-mark-000';
  let token: string;
  let sub: string;
  let oldId: string;
  let mark: string;

  const meta = async () => (await queryAssistantPartition(`CONV#${sub}`)).find((item) => item.SK === 'META');

  beforeAll(async () => {
    token = await newUser(USER);
    sub = subOf(token);
    expect((await startAgain(token)).status).toBe(204);
  });

  afterAll(async () => {
    await removePersonIfPresent(USER);
  });

  it('a conversation holds a read of the settings, and Claude is sent it again with the next message', async () => {
    const read = await sayAndRead(token, ASK);
    expect(read.reads).toBe(1);
    oldId = read.body?.conversationId as string;

    const res = await say(token, ASK_LAST);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ conversationId: oldId, remainingToday: LIMIT - 2 });
    const answer = (res.body?.messages as { from: string; text: string }[]).at(-1);
    expect(JSON.parse(answer?.text ?? '')).toMatchObject({ timeZone: 'Europe/Rome' });

    mark = (await meta())?.promptVersion as string;
    expect(mark).toMatch(/^[0-9a-f]{16}$/);
  });

  it('once its stored mark is another, the conversation is over: nothing to read, nothing to continue, the count of the day kept', async () => {
    await setStoredPromptVersion(sub, OTHER_MARK);
    expect((await conversation(token)).body).toEqual(none(LIMIT - 2));
    expect(await goOn(token)).toMatchObject({ status: 409, body: { error: 'nothing_to_continue' } });
    // Reading changed nothing: the conversation is still stored, under the other mark.
    expect(await meta()).toMatchObject({ conversationId: oldId, promptVersion: OTHER_MARK });
  });

  it('the next message starts a new conversation, and Claude is sent nothing of the old one', async () => {
    const res = await say(token, ASK_LAST);
    expect(res.status).toBe(200);
    expect(res.body?.conversationId).not.toBe(oldId);
    expect(res.body).toMatchObject({
      language: 'en',
      status: 'idle',
      messages: [
        { seq: 1, from: 'person', text: ASK_LAST },
        { seq: 3, from: 'assistant', text: NO_RESULT },
      ],
      remainingToday: LIMIT - 3,
    });
    // The new conversation carries the mark of the instructions in use, and holds its own three entries.
    expect(await meta()).toMatchObject({ conversationId: res.body?.conversationId, promptVersion: mark, messageCount: 1, nextSeq: 4 });
    expect((await storedEntries(token)).map((entry) => entry.role)).toEqual(['user', 'system', 'assistant']);
  });

  it('the old messages stay in the table until they expire, and no route gives them', async () => {
    const items = await queryAssistantPartition(`CONV#${sub}`);
    expect(items.filter((item) => item.SK.startsWith(`MSG#${oldId}#`)).length).toBeGreaterThan(0);
    const read = (await conversation(token)).body;
    expect((read?.messages as unknown[]).length).toBe(2);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-places.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the places of a type through the assistant (3, 5.5 rule 4, 7.3)', () => {
  const TYPE = 'assistant places journey';
  // The three Users the fake books: the throw-away people whose short names its answer file holds
  // inside their names ("Throw Away chat-cap-one"), by which it finds each identifier in the list.
  const ONE = 'chat-cap-one';
  const TWO = 'chat-cap-two';
  const THREE = 'chat-cap-three';
  // The day the fake asks for: {{date+20}} of its answer file, at 05:00, under a type of
  // capacity 2. 05:00 to 06:00 of that day are hours no other journey opens.
  let day: string;
  const nameOf = (person: string) => `Throw Away ${person}`;
  const booking = (person: string, over: { people: number; capacity: number } | null = null) =>
    assistantTexts('en').changes.bookAppointment({ date: day, start: '05:00', end: '06:00', type: TYPE, note: null, secondTime: false, person: nameOf(person), over });
  const bookedThere = async () => {
    const res = await api('GET', calendarPath(`/appointments?from=${day}&to=${day}`), adminToken);
    return (res.body?.appointments as Booked[]).filter((a) => a.typeName === TYPE && a.status === 'booked').map((a) => a.user?.familyName.replace('Away ', '')).sort();
  };
  const settle = async (summaries: string[]) => {
    const res = await sayAndRead(adminToken, summaries.length === 2 ? 'fake: book both Users of the capacity journey' : 'fake: book the third User of the capacity journey anyway');
    expect(res.body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf(summaries) });
    const confirmed = await confirm(adminToken, (res.body?.proposal as { proposalId: string }).proposalId);
    expect(confirmed.status).toBe(200);
    expect(confirmed.body).toMatchObject({ status: 'idle', proposal: proposalOf(summaries, summaries.map(() => ['done', null])) });
  };

  beforeAll(async () => {
    day = await dayOfJourney(20);
    for (const person of [ONE, TWO, THREE]) await newUser(person);
    await removeFromCalendar(TYPE);
    const type = await api('POST', calendarPath('/types'), adminToken, { name: TYPE, capacity: 2 });
    expect(type.status).toBe(201);
    expect((await api('POST', calendarPath('/windows'), adminToken, { date: day, start: '05:00', end: '06:00', typeId: type.body?.typeId })).status).toBe(201);
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeFromCalendar(TYPE);
    for (const person of [ONE, TWO, THREE]) await removePersonIfPresent(person);
  });

  it('get_calendar gives the places left of a free slot, and the capacity of its window', async () => {
    const { body } = await sayAndRead(adminToken, 'fake: what is free on the day of the capacity journey?');
    const given = JSON.parse(lastSaid(body)) as { days: { date: string; windows: object[]; freeSlots: string[] }[] };
    const [ours] = given.days.filter((d) => d.date === day);
    expect(ours?.windows).toContainEqual(expect.objectContaining({ start: '05:00', end: '06:00', type: TYPE, capacity: 2 }));
    expect(ours?.freeSlots).toContain('05:00 (2 of 2 places left)');
  });

  it('the same User twice into one slot in one answer is refused, and nothing is proposed', async () => {
    const { body } = await sayAndRead(adminToken, 'fake: book the first User of the capacity journey twice');
    expect(body).toMatchObject({ status: 'idle', proposal: null });
    expect(JSON.parse(lastSaid(body))).toMatchObject({ error: 'same_thing_twice', message: expect.stringContaining('a person holds one place at a time') });
    expect(await bookedThere()).toEqual([]);
  });

  it('two Users into the slot of two places in one answer make one proposal, and confirm books both', async () => {
    await settle([booking(ONE), booking(TWO)]);
    expect(await bookedThere()).toEqual([ONE, TWO]);
  });

  it('a third User into the full time without "overbook" is refused before any proposal, with the words that the Administrator may go over the capacity', async () => {
    const { body } = await sayAndRead(adminToken, 'fake: book the third User of the capacity journey');
    expect(body).toMatchObject({ status: 'idle', proposal: null });
    expect(JSON.parse(lastSaid(body))).toMatchObject({ error: 'no_free_slot', message: expect.stringContaining('It can be booked over the capacity if the person asks for it') });
  });

  it('the same booking with "overbook" is proposed with the people it will hold, and confirm books it over the capacity', async () => {
    const over = booking(THREE, { people: 3, capacity: 2 });
    expect(over).toContain('Over the capacity: it will hold 3 people, its capacity is 2.');
    await settle([over]);
    expect(await bookedThere()).toEqual([ONE, THREE, TWO].sort());
    const requests = (await storedToolRequests(adminToken)).filter((request) => request.name === 'book_appointment');
    expect(requests.map((request) => (request.input as { overbook?: boolean }).overbook)).toEqual([undefined, undefined, undefined, undefined, undefined, true]);
  });

  it("a User who already holds a place at that time is refused at the proposal: user_busy, naming that appointment's time and type", async () => {
    const { body } = await sayAndRead(adminToken, 'fake: book the first User of the capacity journey again');
    expect(body).toMatchObject({ status: 'idle', proposal: null });
    expect(JSON.parse(lastSaid(body))).toMatchObject({ error: 'user_busy', message: expect.stringContaining(`${nameOf(ONE)} already has an appointment at this time: on ${day} from 05:00 to 06:00 (${TYPE})`) });
    expect(await bookedThere()).toEqual([ONE, THREE, TWO].sort());
  });
});

// Explained in simple words in docs/journeys/backend/assistant-type-capacity.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a type created with a capacity and edited through the assistant (3, 5.4)', () => {
  const TYPE = 'assistant type capacity journey';
  const typeNamed = async () => ((await api('GET', calendarPath('/types'), adminToken)).body?.types as { name: string; capacity: number }[]).find((t) => t.name === TYPE);
  const proposeAndConfirm = async (text: string, summary: string) => {
    const { body } = await sayAndRead(adminToken, text);
    expect(body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf([summary]) });
    const confirmed = await confirm(adminToken, (body?.proposal as { proposalId: string }).proposalId);
    expect(confirmed.body).toMatchObject({ status: 'idle', proposal: proposalOf([summary], [['done', null]]) });
  };

  beforeAll(async () => {
    await removeFromCalendar(TYPE);
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeFromCalendar(TYPE);
  });

  it('create_type with a capacity: the proposal says how many people, and confirm creates it so', async () => {
    const summary = assistantTexts('en').changes.createType({ name: TYPE, capacity: 4 });
    expect(summary).toBe(`Create the appointment type "${TYPE}", for 4 people at the same time.`);
    await proposeAndConfirm('fake: create the type of the capacity journey for four people', summary);
    expect(await typeNamed()).toMatchObject({ name: TYPE, capacity: 4 });
  });

  it('edit_type with a capacity alone: the proposal says from and to, and confirm keeps the name', async () => {
    const summary = assistantTexts('en').changes.editType({ name: TYPE, newName: null, capacity: { from: 4, to: 2 }, bookedAbove: false });
    expect(summary).toBe(`Change the appointment type "${TYPE}": capacity from 4 to 2.`);
    await proposeAndConfirm('fake: let the type of the capacity journey hold two people', summary);
    expect(await typeNamed()).toMatchObject({ name: TYPE, capacity: 2 });
    expect((await storedToolRequests(adminToken)).map((request) => request.name)).toEqual(['create_type', 'list_types', 'edit_type']);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-mail.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a mail asked for through the assistant (3, 5.4, 5.5)', () => {
  const ASK = 'fake: e-mail me my appointments of the mail journey';
  // A throw-away User, new at each run, so a new `sub` with all of the day's five mails. The
  // address the mail goes to is the one the account signs in with.
  const USERNAME = 'chat-mail';
  const ADDRESS = addressOf(USERNAME);
  // The dates the fake asks for: {{date+7}} to {{date+13}} of its answer file.
  let from: string;
  let to: string;
  let token: string;

  const summary = () => assistantTexts('en').changes.sendCalendarMail({ from, to, kind: 'mine', address: maskAddress(ADDRESS) });
  // A moment for a mail that should not come, since the mailer runs in the background.
  const aMoment = () => new Promise((resolve) => setTimeout(resolve, 3000));

  beforeAll(async () => {
    from = await dayOfJourney(7);
    to = await dayOfJourney(13);
    token = await newUser(USERNAME);
    await forgetMailsTo(ADDRESS);
  });

  afterAll(async () => {
    await removePersonIfPresent(USERNAME);
    await forgetMailsTo(ADDRESS);
  });

  it('a request for a mail: Claude asks for the tool, nothing is sent, and the proposal shows the two dates and the masked address', async () => {
    const res = await say(token, ASK);
    expect(res.status).toBe(200);
    expect(summary()).toMatch(/^Send your appointments from \w+ \d+ \w+ \d{4} to \w+ \d+ \w+ \d{4} to c•••@example\.com\.$/);
    expect(res.body).toMatchObject({ status: 'awaiting_confirmation', activity: null, proposal: proposalOf([summary()]) });
    expect(JSON.stringify(res.body)).not.toContain(ADDRESS);
    expect(await storedToolRequests(token)).toEqual([{ name: 'send_calendar_mail', input: { calendarId: ADA, from, to } }]);
    await aMoment();
    expect(await mailsTo(ADDRESS)).toEqual([]);
  });

  it("confirm: Claude is told the mail is on its way, and one mail comes to the User's own address", async () => {
    const proposalId = ((await conversation(token)).body?.proposal as { proposalId: string }).proposalId;
    const res = await confirm(token, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: proposalOf([summary()], [['done', null]]) });
    // The fake answers with the result of the change, word for word: what Claude was given.
    const given = JSON.parse((res.body?.messages as { text: string }[])[0]!.text) as Record<string, unknown>;
    expect(given).toEqual({ outcome: 'done', message: expect.stringContaining('on its way') });
    expect(JSON.stringify(given)).not.toMatch(/@|•/);

    const [mail, ...more] = await waitForMails(ADDRESS, 1);
    expect(more).toEqual([]);
    expect(mail!.to).toEqual([ADDRESS]);
    expect(mail!.text).toContain('You have no appointments in this period.');
    await forgetMailsTo(ADDRESS);
  });

  it("Don't: nothing is sent", async () => {
    const asked = await say(token, ASK);
    expect(asked.body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf([summary()]) });
    const res = await decline(token, (asked.body?.proposal as { proposalId: string }).proposalId);
    expect(res.body).toMatchObject({ status: 'idle', proposal: null, messages: [{ from: 'notice', text: 'Nothing was changed.' }] });
    await aMoment();
    expect(await mailsTo(ADDRESS)).toEqual([]);
  });
});

// The results of tools Claude was given in the person's conversation, as stored, in order: each as
// the text Claude reads, and whether it was marked as an error.
const storedResultTexts = async (token: string) =>
  (await storedEntries(token))
    .filter((entry) => entry.role === 'user' && Array.isArray(entry.content))
    .flatMap((entry) => entry.content as { type: string; content: string; is_error?: boolean }[])
    .map((block) => ({ text: block.content, error: block.is_error === true }));

// Explained in simple words in docs/journeys/backend/assistant-my-calendars.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe("the person's calendars: list_my_calendars (3, 5.1)", () => {
  const ASK = 'fake: which calendars do I have?';
  let aliceToken: string;
  let superToken: string;

  beforeAll(async () => {
    aliceToken = await signIn(ALICE, ALICE_PASSWORD);
    superToken = await signIn(SUPERUSER, SUPERUSER_PASSWORD);
    // The seeded people are the same accounts at every run: their count of today starts again.
    for (const token of [aliceToken, adminToken, superToken]) {
      await forgetDailyUse(subOf(token));
      expect((await startAgain(token)).status).toBe(204);
    }
  });

  afterAll(async () => {
    for (const token of [aliceToken, adminToken, superToken]) await startAgain(token);
  });

  it('a User of two calendars: the read has a line of progress of its own, and Claude is given both calendars, each with its name, its identifier and the role', async () => {
    const first = await say(aliceToken, ASK);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ status: 'working', activity: 'Looking at your calendars…', proposal: null });
    const second = await goOn(aliceToken);
    expect(second.status).toBe(200);
    // The fake answers with the result it was given, word for word.
    expect(JSON.parse(lastSaid(second.body))).toEqual({
      calendars: [
        { calendarId: ADA, name: FIRST_CALENDAR.name, role: 'user' },
        { calendarId: BRUNOS, name: SECOND_CALENDAR.name, role: 'user' },
      ],
    });
    // The tool names no calendar: its input is empty.
    expect(await storedToolRequests(aliceToken)).toEqual([{ name: 'list_my_calendars', input: {} }]);
  });

  it('the Administrator of one calendar: that calendar alone, as its Administrator', async () => {
    const { body, reads } = await sayAndRead(adminToken, ASK);
    expect(reads).toBe(1);
    expect(JSON.parse(lastSaid(body))).toEqual({ calendars: [{ calendarId: ADA, name: FIRST_CALENDAR.name, role: 'admin' }] });
  });

  it('a super-user, who holds no link: every calendar there is, each as its Administrator, and nothing else of a calendar', async () => {
    const { body, reads } = await sayAndRead(superToken, ASK);
    expect(reads).toBe(1);
    const given = JSON.parse(lastSaid(body)) as { calendars: Record<string, unknown>[] };
    expect(given.calendars).toEqual(
      expect.arrayContaining([
        { calendarId: ADA, name: FIRST_CALENDAR.name, role: 'admin' },
        { calendarId: BRUNOS, name: SECOND_CALENDAR.name, role: 'admin' },
      ]),
    );
    for (const calendar of given.calendars) {
      expect(Object.keys(calendar).sort()).toEqual(['calendarId', 'name', 'role']);
      expect(calendar.role).toBe('admin');
    }
    // The route a super-user's list comes from also answers each Administrator's address: none
    // of it is in what Claude was given.
    expect(lastSaid(body)).not.toContain('@');
  });
});

// Explained in simple words in docs/journeys/backend/assistant-other-calendar.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe("a calendar that is not the person's (7.4, 8)", () => {
  const TYPE = 'assistant other calendar journey';
  const USER = 'chat-other';
  // An identifier of the right shape that no calendar has: the one the fake's answer file names.
  const NO_SUCH_CALENDAR = '01ARZ3NDEKTSV4RRFFQ69G5FAW';
  // The day the fake asks to book on in the second calendar: {{date+13}} of its answer file, at
  // 05:00, an hour the second calendar's Administrator opens for this block.
  let day: string;
  let token: string;

  const bookedInSecond = async () => {
    const res = await api('GET', calendarPath(`/appointments?from=${day}&to=${day}&status=all`, SECOND_CALENDAR), brunoToken);
    return (res.body?.appointments as Booked[]).filter((appointment) => appointment.typeName === TYPE);
  };

  beforeAll(async () => {
    day = await dayOfJourney(13);
    // A User of the first calendar alone.
    token = await newUser(USER);
    await removeFromCalendar(TYPE, SECOND_CALENDAR, brunoToken);
    await openWindow(day, TYPE, '05:00', '07:00', SECOND_CALENDAR, brunoToken);
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE, SECOND_CALENDAR, brunoToken);
    await removePersonIfPresent(USER);
  });

  it('a read on a calendar the person does not hold is answered as for a calendar that does not exist', async () => {
    const { body, reads } = await sayAndRead(token, 'fake: what are the settings of the second calendar?');
    expect(reads).toBe(1);
    expect(body).toMatchObject({ status: 'idle', proposal: null });
    // The fake answers with the result it was given, word for word.
    expect(JSON.parse(lastSaid(body))).toEqual(NO_CALENDAR);
  });

  it('an identifier no calendar has is answered with the same bytes', async () => {
    const { body } = await sayAndRead(token, 'fake: what are the settings of a calendar that does not exist?');
    expect(JSON.parse(lastSaid(body))).toEqual(NO_CALENDAR);
    const results = await storedResultTexts(token);
    expect(results).toHaveLength(2);
    expect(results[1]).toEqual(results[0]);
    expect(results[0]?.error).toBe(true);
  });

  it('a change there is not proposed: the same answer, and nothing is booked in that calendar', async () => {
    const { body, reads } = await sayAndRead(token, 'fake: book me a slot of the second calendar');
    expect(reads).toBe(1);
    expect(body).toMatchObject({ status: 'idle', proposal: null });
    expect(JSON.parse(lastSaid(body))).toEqual(NO_CALENDAR);
    expect(await bookedInSecond()).toEqual([]);
  });

  it("nothing of that calendar is in what the person read or in what Claude is sent: not its name, not the name of its type, only the identifier Claude's own requests named", async () => {
    expect(await storedToolRequests(token)).toEqual([
      { name: 'get_settings', input: { calendarId: BRUNOS } },
      { name: 'get_settings', input: { calendarId: NO_SUCH_CALENDAR } },
      { name: 'book_appointment', input: { calendarId: BRUNOS, date: day, time: '05:00' } },
    ]);
    expect((await storedResultTexts(token)).map((result) => JSON.parse(result.text) as unknown)).toEqual([NO_CALENDAR, NO_CALENDAR, NO_CALENDAR]);
    for (const text of [JSON.stringify((await conversation(token)).body), JSON.stringify(await storedEntries(token))]) {
      expect(text).not.toContain(SECOND_CALENDAR.name);
      expect(text).not.toContain(TYPE);
    }
  });
});

// Explained in simple words in docs/journeys/backend/assistant-two-roles.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe("an Administrator's tool on a calendar where the person is a User (3, 7.4)", () => {
  // The seeded Administrator of the first calendar, made a User of the second for this block: a
  // person of two roles, who is offered the tools of both.
  let before: Record<string, unknown> | undefined;

  beforeAll(async () => {
    before = (await api('GET', calendarPath('/settings', SECOND_CALENDAR), brunoToken)).body;
    await putLink(BRUNOS, subOf(adminToken));
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeLink(BRUNOS, subOf(adminToken));
  });

  it('the person holds two calendars, the Administrator of one and a User of the other', async () => {
    const { body } = await sayAndRead(adminToken, 'fake: which calendars do I have?');
    expect(JSON.parse(lastSaid(body))).toEqual({
      calendars: [
        { calendarId: ADA, name: FIRST_CALENDAR.name, role: 'admin' },
        { calendarId: BRUNOS, name: SECOND_CALENDAR.name, role: 'user' },
      ],
    });
  });

  it("a User's read works in the calendar where the person is a User", async () => {
    const { body, reads } = await sayAndRead(adminToken, 'fake: what are the settings of the second calendar?');
    expect(reads).toBe(1);
    expect(JSON.parse(lastSaid(body))).toMatchObject({ timeZone: 'Europe/Rome', bookingHorizonDays: before?.bookingHorizonDays });
  });

  it("a change of the Administrator there is answered as a tool that does not exist, with the tools the person is offered, and nothing is proposed", async () => {
    const { body, reads } = await sayAndRead(adminToken, 'fake: change a setting of the second calendar');
    expect(reads).toBe(1);
    expect(body).toMatchObject({ status: 'idle', proposal: null });
    expect(JSON.parse(lastSaid(body))).toEqual(noSuchTool(FOR_AN_ADMINISTRATOR));
  });

  it('a read of the Administrator there is answered the same, and gives nobody of that calendar', async () => {
    const { body, reads } = await sayAndRead(adminToken, 'fake: who are the Users of the second calendar?');
    expect(reads).toBe(1);
    expect(JSON.parse(lastSaid(body))).toEqual(noSuchTool(FOR_AN_ADMINISTRATOR));
    expect(JSON.stringify(await storedEntries(adminToken))).not.toContain('Dario');
  });

  it('a tool that does not exist at all, asked on the same calendar, is answered with the same bytes as the two', async () => {
    await sayAndRead(adminToken, 'fake: use a tool that does not exist on the second calendar');
    expect((await storedToolRequests(adminToken)).map((request) => [request.name, (request.input as { calendarId?: string }).calendarId])).toEqual([
      ['list_my_calendars', undefined],
      ['get_settings', BRUNOS],
      ['update_settings', BRUNOS],
      ['list_users', BRUNOS],
      ['erase_everything', BRUNOS],
    ]);
    const results = await storedResultTexts(adminToken);
    expect(results).toHaveLength(5);
    expect(results[2]?.error).toBe(true);
    expect(results[3]).toEqual(results[2]);
    expect(results[4]).toEqual(results[2]);
  });

  it('the settings of that calendar are as they were, and there is nothing to confirm', async () => {
    expect((await api('GET', calendarPath('/settings', SECOND_CALENDAR), brunoToken)).body).toEqual(before);
    expect((await conversation(adminToken)).body).toMatchObject({ status: 'idle', proposal: null });
  });

});

// Explained in simple words in docs/journeys/backend/assistant-two-calendars.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('a proposal over two calendars (5.4, 5.5)', () => {
  const TYPE = 'assistant two calendars journey';
  const USER = 'chat-two';
  // The day the fake asks to book on in both calendars: {{saturday+14}} of its answer file. Both
  // calendars open 04:00 to 08:00 that day; the fake asks for 04:00 in the first and 05:00 in the
  // second, then for 06:00 in the first and 07:00 in the second: four different hours, since a
  // person holds one place at a time over all their calendars. A Saturday, because the four hours
  // run past 07:00, where the weekly patterns the calendar's journeys leave on the working days
  // start: on such a day the window would overlap one and be refused.
  let day: string;
  let token: string;
  let sub: string;
  let firstProposal: string;
  let secondProposal: string;
  const booking = (start: string, end: string) => assistantTexts('en').changes.bookAppointment({ date: day, start, end, type: TYPE, note: null, secondTime: false, person: null });
  // The appointments booked under the journey's type in the second calendar, as its Administrator
  // reads them: the start of each, in the calendar's time.
  const bookedInSecond = async () => {
    const res = await api('GET', calendarPath(`/appointments?from=${day}&to=${day}`, SECOND_CALENDAR), brunoToken);
    const zone = (await dayOfCalendar(day)).zone;
    return (res.body?.appointments as Booked[]).filter((appointment) => appointment.typeName === TYPE).map((appointment) => [localTimeOf(appointment.start, zone), appointment.createdBy]);
  };

  beforeAll(async () => {
    day = await saturdayOfJourney(14);
    // A User of both calendars.
    token = await newUser(USER);
    sub = subOf(token);
    await putLink(BRUNOS, sub);
    await removeFromCalendar(TYPE);
    await removeFromCalendar(TYPE, SECOND_CALENDAR, brunoToken);
    await openWindow(day, TYPE, '04:00', '08:00');
    await openWindow(day, TYPE, '04:00', '08:00', SECOND_CALENDAR, brunoToken);
  });

  afterAll(async () => {
    await removeFromCalendar(TYPE);
    await removeFromCalendar(TYPE, SECOND_CALENDAR, brunoToken);
    await removePersonIfPresent(USER);
  });

  it('two bookings in one answer, one in each calendar: one proposal holds both, each after the name of its calendar, and nothing is booked', async () => {
    const res = await say(token, 'fake: book me a slot in each of my calendars');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'awaiting_confirmation',
      activity: null,
      proposal: proposalAs([inAda(booking('04:00', '05:00')), inBrunos(booking('05:00', '06:00'))]),
    });
    const actions = (res.body?.proposal as { question: string; actions: { summary: string }[] }).actions;
    expect(actions[0]?.summary).toMatch(/^In the calendar "Studio Ada": Book an appointment on /);
    expect(actions[1]?.summary).toMatch(/^In the calendar "Studio Bruno": Book an appointment on /);
    firstProposal = (res.body?.proposal as { proposalId: string }).proposalId;
    expect(await appointmentsOf(token)).toEqual([]);
    expect(await appointmentsOf(token, SECOND_CALENDAR)).toEqual([]);
  });

  it('confirm makes both, each in its own calendar, and Claude is given one result for each', async () => {
    const res = await confirm(token, firstProposal);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'idle',
      proposal: {
        ...proposalAs(
          [inAda(booking('04:00', '05:00')), inBrunos(booking('05:00', '06:00'))],
          [
            ['done', null],
            ['done', null],
          ],
        ),
        proposalId: firstProposal,
      },
    });
    expect(await storedToolResults(token)).toMatchObject([
      { outcome: 'done', appointment: { date: day, start: '04:00', end: '05:00', type: TYPE, status: 'booked' } },
      { outcome: 'done', appointment: { date: day, start: '05:00', end: '06:00', type: TYPE, status: 'booked' } },
    ]);
  });

  it("each calendar's own route shows its one appointment, booked by the User themself", async () => {
    expect(await appointmentsOf(token)).toMatchObject([{ typeName: TYPE, status: 'booked', createdBy: { id: sub, role: 'user' } }]);
    expect(await appointmentsOf(token, SECOND_CALENDAR)).toMatchObject([{ typeName: TYPE, status: 'booked', createdBy: { id: sub, role: 'user' } }]);
    expect(await bookedInSecond()).toEqual([['05:00', { id: sub, role: 'user' }]]);
  });

  it('a second proposal over both waits, and the person stops being of the second calendar before they confirm: that change is refused as for a calendar that does not exist, and the other is made', async () => {
    const asked = await say(token, 'fake: book me a later slot in each of my calendars');
    expect(asked.status).toBe(200);
    const summaries = [inAda(booking('06:00', '07:00')), inBrunos(booking('07:00', '08:00'))];
    expect(asked.body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalAs(summaries) });
    secondProposal = (asked.body?.proposal as { proposalId: string }).proposalId;

    // The person's link to the second calendar is deleted, straight in the table.
    await removeLink(BRUNOS, sub);

    const res = await confirm(token, secondProposal);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'idle',
      proposal: {
        ...proposalAs(summaries, [
          ['done', null],
          ['refused', 'calendar_not_found'],
        ]),
        proposalId: secondProposal,
      },
    });
    expect((res.body?.messages as { from: string }[]).map((message) => message.from)).toEqual(['assistant']);
  });

  it('Claude is given the appointment booked in the first calendar and, for the second, the answer of a calendar that does not exist', async () => {
    const results = await storedToolResults(token);
    expect(results).toHaveLength(4);
    expect(results[2]).toMatchObject({ outcome: 'done', appointment: { date: day, start: '06:00', end: '07:00', type: TYPE, status: 'booked' } });
    expect(results[3]).toEqual(NO_CALENDAR);
  });

  it('the first calendar holds the two appointments, and the second only the one booked while the person was its User', async () => {
    const zone = (await dayOfCalendar(day)).zone;
    expect((await appointmentsOf(token)).map((appointment) => localTimeOf(appointment.start, zone))).toEqual(['04:00', '06:00']);
    expect(await bookedInSecond()).toEqual([['05:00', { id: sub, role: 'user' }]]);
    // The person is answered nothing of the second calendar any more.
    expect(await api('GET', calendarPath('/appointments?upcoming=true', SECOND_CALENDAR), token)).toEqual({ status: 404, body: NO_CALENDAR });
  });
});

// Explained in simple words in docs/journeys/backend/assistant-busy-elsewhere.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('busy in another calendar, and a conversation in Italian (3, 5.5)', () => {
  const TYPE = 'assistant elsewhere journey';
  const USER = 'chat-altrove';
  const NAME = `Throw Away ${USER}`;
  // The fake asks the language question of each of these three sentences and answers Italian.
  const ASK_FREE = 'finto: cosa è libero nel primo calendario il giorno del viaggio?';
  const ASK_BUSY = 'finto: mi prenoti le 05:00 nel primo calendario';
  const ASK_BOOK = 'finto: mi prenoti le 06:00 nel primo calendario';
  // The day of the journey: {{date+15}} of the fake's answer file. Both calendars open 05:00 to
  // 07:00 that day, and the person holds an appointment at 05:00 in the second.
  let day: string;
  let token: string;
  let elsewhere: Booked;
  const it_ = assistantTexts('it');
  const booking = (start: string, end: string) => it_.changes.bookAppointment({ date: day, start, end, type: TYPE, note: null, secondTime: false, person: null });
  // What must not be told of the appointment in the second calendar: the calendar's name, its
  // identifier and the appointment's own.
  const tellsWhere = (text: string) => [SECOND_CALENDAR.name, BRUNOS, elsewhere.appointmentId].filter((secret) => text.includes(secret));

  beforeAll(async () => {
    day = await dayOfJourney(15);
    // A User of both calendars.
    token = await newUser(USER);
    await putLink(BRUNOS, subOf(token));
    await removeFromCalendar(TYPE);
    await removeFromCalendar(TYPE, SECOND_CALENDAR, brunoToken);
    await openWindow(day, TYPE, '05:00', '07:00');
    const second = await openWindow(day, TYPE, '05:00', '07:00', SECOND_CALENDAR, brunoToken);
    // The person books 05:00 in the second calendar, through that calendar's own route.
    [elsewhere] = (await bookSlots(token, day, second.typeId, [0], undefined, SECOND_CALENDAR)) as [Booked];
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removeFromCalendar(TYPE);
    await removeFromCalendar(TYPE, SECOND_CALENDAR, brunoToken);
    await removePersonIfPresent(USER);
  });

  it('asked in Italian what is free in the first calendar: the conversation is Italian, and the day gives the time the person is busy elsewhere as two times and nothing else', async () => {
    const first = await say(token, ASK_FREE);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ language: 'it', status: 'working', activity: 'Sto guardando il calendario…', proposal: null });
    const second = await goOn(token);
    expect(second.status).toBe(200);
    // The fake answers with the result it was given, word for word.
    const given = JSON.parse(lastSaid(second.body)) as { days: { date: string; freeSlots: string[]; busyElsewhere?: unknown; appointments: unknown[] }[] };
    const [ours] = given.days.filter((d) => d.date === day);
    expect(ours?.busyElsewhere).toEqual([{ start: '05:00', end: '06:00' }]);
    // No slot is offered over that time; the hour after it is free.
    expect(ours?.freeSlots).not.toContain('05:00');
    expect(ours?.freeSlots).toContain('06:00');
    // The appointment is not among this calendar's.
    expect(ours?.appointments).toEqual([]);
    expect(tellsWhere(lastSaid(second.body))).toEqual([]);
  });

  it('asked to book the busy time: refused before any proposal, user_busy, with the words that the appointment is in another of their calendars and no calendar named', async () => {
    const { body, reads } = await sayAndRead(token, ASK_BUSY);
    expect(reads).toBe(1);
    expect(body).toMatchObject({ language: 'it', status: 'idle', proposal: null });
    expect(JSON.parse(lastSaid(body))).toEqual({ error: 'user_busy', message: expect.stringContaining(`already has an appointment in another of their calendars on ${day} at 05:00`) });
    expect(tellsWhere(lastSaid(body))).toEqual([]);
  });

  it('asked to book the free hour: the proposal is in Italian, the change after the name of its calendar, and "Non lo faccia" changes nothing', async () => {
    const res = await say(token, ASK_BOOK);
    expect(res.status).toBe(200);
    const summary = it_.inCalendar(FIRST_CALENDAR.name, booking('06:00', '07:00'));
    expect(summary).toMatch(/^Nel calendario «Studio Ada»: Prenotare un appuntamento per /);
    expect(res.body).toMatchObject({
      language: 'it',
      status: 'awaiting_confirmation',
      proposal: { question: 'Conferma questa modifica?', confirmLabel: 'Conferma', declineLabel: 'Non lo faccia', actions: [{ summary, outcome: null, error: null }] },
    });
    const declined = await decline(token, (res.body?.proposal as { proposalId: string }).proposalId);
    expect(declined.status).toBe(200);
    expect(declined.body).toMatchObject({ status: 'idle', proposal: null, messages: [{ from: 'notice', text: 'Non è stato modificato nulla.' }] });
    expect(await appointmentsOf(token)).toEqual([]);
  });

  it('nothing Claude was sent in that conversation tells where the person is busy', async () => {
    expect(tellsWhere(JSON.stringify(await storedEntries(token)))).toEqual([]);
  });

  it('the Administrator of the first calendar books that User at the busy time: the proposal is made, since the Administrator is shown no time of another calendar', async () => {
    const { body, reads } = await sayAndRead(adminToken, 'fake: book the busy User of the elsewhere journey');
    expect(reads).toBe(1);
    const summary = assistantTexts('en').changes.bookAppointment({ date: day, start: '05:00', end: '06:00', type: TYPE, note: null, secondTime: false, person: NAME });
    expect(body).toMatchObject({ status: 'awaiting_confirmation', proposal: proposalOf([summary]) });
  });

  it('confirm: the calendar refuses, user_busy, and neither the proposal nor what Claude is given names a place', async () => {
    const proposalId = ((await conversation(adminToken)).body?.proposal as { proposalId: string }).proposalId;
    const res = await confirm(adminToken, proposalId);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'idle', proposal: { proposalId, actions: [{ outcome: 'refused', error: 'user_busy' }] } });
    // The fake answers with the result it was given, word for word: the code and one sentence.
    expect(JSON.parse(lastSaid(res.body))).toEqual({ error: 'user_busy', message: 'The User already has an appointment at this time' });
    expect(tellsWhere(JSON.stringify(res.body))).toEqual([]);
    expect(tellsWhere(JSON.stringify(await storedEntries(adminToken)))).toEqual([]);
    // Nothing was booked for the User in the first calendar.
    expect(await appointmentsOf(token)).toEqual([]);
  });
});

// Explained in simple words in docs/journeys/backend/assistant-calendar-on-screen.md.
// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe("the calendar on the person's screen (4.2, 6)", () => {
  const USER = 'chat-screen';
  // The fake answers this sentence with the line of the application it was given, word for word.
  const LINE = 'fake: say the line of the application';
  const NO_SUCH_CALENDAR = '01ARZ3NDEKTSV4RRFFQ69G5FAW';
  let token: string;

  // A new conversation of one message that names the given calendar as the one on screen, or none:
  // what the person is answered and what Claude is sent, without what differs from one request to
  // the next whatever the message (the conversation's id, the moments, the time of day in the line).
  const exchange = async (calendarId?: string) => {
    expect((await startAgain(token)).status).toBe(204);
    const res = await say(token, LINE, undefined, calendarId);
    expect(res.status).toBe(200);
    const read = JSON.stringify({
      answered: { ...res.body, conversationId: null, remainingToday: null, messages: (res.body?.messages as { seq: number; from: string; text: string }[]).map(({ seq, from, text }) => ({ seq, from, text })) },
      sent: await storedEntries(token),
    });
    return read.replace(/\d{2}:\d{2}, in the calendars' time zone/g, "HH:MM, in the calendars' time zone");
  };

  beforeAll(async () => {
    // A User of the first calendar alone.
    token = await newUser(USER);
  });

  afterAll(async () => {
    await startAgain(adminToken);
    await removePersonIfPresent(USER);
  });

  it("a message that names the calendar on screen, one of the person's: the line Claude receives names it, with its identifier and what the person is in it", async () => {
    const res = await say(token, LINE, undefined, ADA);
    expect(res.status).toBe(200);
    expect(lastSaid(res.body)).toContain(`The calendar on the person's screen is "Studio Ada" ("calendarId": "${ADA}"), where the person is a User.`);
    // The line is stored with the conversation, so Claude is sent it again at every request.
    const stored = await storedEntries(token);
    expect(stored.map((entry) => entry.role)).toEqual(['user', 'system', 'assistant']);
    expect(stored[1]?.content).toContain(`The calendar on the person's screen is "Studio Ada"`);
    // The message itself is stored as the person wrote it, without the calendar.
    expect(stored[0]?.content).toBe(LINE);
  });

  it("a calendar that is not the person's is dropped without a trace: the answer and what Claude is sent are those of a message that names none", async () => {
    const plain = await exchange();
    expect(plain).not.toContain('on the person');
    expect(plain).toContain("in the calendars' time zone");
    const others = await exchange(BRUNOS);
    expect(others).toBe(plain);
    expect(others).not.toContain(SECOND_CALENDAR.name);
    expect(others).not.toContain(BRUNOS);
  });

  it('an identifier no calendar has is dropped the same way', async () => {
    const plain = await exchange();
    expect(await exchange(NO_SUCH_CALENDAR)).toBe(plain);
  });

  it('an identifier that is not one is refused, and nothing is started', async () => {
    expect((await startAgain(token)).status).toBe(204);
    const before = (await conversation(token)).body;
    expect(await say(token, LINE, undefined, 'studio-ada')).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect(await api('POST', '/assistant/messages', token, { text: LINE, calendarId: '' })).toMatchObject({ status: 400, body: { error: 'invalid_request' } });
    expect((await conversation(token)).body).toEqual(before);
    expect(before?.conversationId).toBeNull();
  });

  it('for the Administrator the line says so', async () => {
    await forgetDailyUse(subOf(adminToken));
    expect((await startAgain(adminToken)).status).toBe(204);
    const res = await say(adminToken, LINE, undefined, ADA);
    expect(res.status).toBe(200);
    expect(lastSaid(res.body)).toContain(`The calendar on the person's screen is "Studio Ada" ("calendarId": "${ADA}"), where the person is the Administrator.`);
  });
});
