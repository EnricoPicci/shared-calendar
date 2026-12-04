import { Ulid, type AssistantReadKind, type AssistantTexts, type Role } from '@shared-calendar/shared';
import { z } from 'zod';
import type { ToolRequest } from '../../lib/anthropic';
import { toolEvent, type ToolCaller } from './event';
import type { Calendars, KnownCalendar } from './listMyCalendars';
import { cappedJson } from './result';
import {
  forClaude,
  isChange,
  type CallRoute,
  type ChangeTool,
  type Place,
  type ReadTool,
  type RouteAnswer,
  type RouteHandler,
  type Tool,
  type ToolCall,
  type ToolContext,
  type ToolResultBlock,
} from './tool';

// Answering one tool request of Claude (docs/CONVERSATIONAL_ARCHITECTURE.md sections 7.4 and 8):
// the request is checked, then a read is run by calling its route's handler with the person's
// identity, and a change is not run: the facts its proposal shows are read. Whatever happens,
// Claude gets a result for the request: a request without its result would make the conversation
// one Anthropic no longer accepts.
//
// A request names its calendar, and Claude chose it: it is trusted for nothing
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1). A calendar that is not the person's is
// answered as one that does not exist, and a tool of the Administrator asked on a calendar where
// the person is a User exactly as a tool that does not exist. Neither answer holds anything of the
// calendar, and the route's handler, when it is called, asks its own gate again.
//
// A calendar of the person's that does not have the assistant is answered with a result of its
// own, in words, and no handler is called: the assistant neither reads nor changes it
// (docs/CALENDAR_KEYS_ARCHITECTURE.md section 5). A super-user is not checked.

export type { ToolResultBlock } from './tool';

// Why a request was answered without calling the handler of its route.
export type NotRun =
  | 'unknown_tool'
  | 'not_offered'
  | 'calendar_not_found'
  | 'assistant_off'
  | 'calendars_not_read'
  | 'not_a_read'
  | 'invalid_input'
  | 'too_many_reads'
  | 'too_many_changes'
  | 'not_possible'
  | 'same_thing_twice'
  | 'not_proposed';

// What the log line says of one tool request: the tool's name with the status its route answered
// and how long it took, or why it was not run. For a change that was proposed, the status and the
// time are those of the read of its facts. Never the input and never the result. A name Claude
// made up is not a tool's name and is not logged.
export type ToolLog = { name: string; status: number; ms: number; proposed?: true } | { name: string | null; notRun: NotRun; status?: number; ms?: number };

export type ToolOutcome = { result: ToolResultBlock; log: ToolLog; reads: AssistantReadKind | null };

export const errorResult = (id: string, error: string, message: string): ToolResultBlock => ({
  type: 'tool_result',
  tool_use_id: id,
  content: JSON.stringify({ error, message }),
  is_error: true,
});

const parsed = (body: string | undefined): unknown => {
  try {
    return JSON.parse(body ?? '');
  } catch {
    return null;
  }
};

/**
 * Calls the handler of a route inside this function, with the event API Gateway would have built
 * for the person of the request in progress. A handler answers its own failures; one that throws
 * all the same is given as a 500 without a body.
 */
export async function callRoute(handler: RouteHandler, call: ToolCall, caller: ToolCaller, now: string): Promise<RouteAnswer> {
  try {
    const response = await handler(toolEvent(call, caller, now));
    return { status: response.statusCode ?? 500, body: parsed(response.body) };
  } catch {
    return { status: 500, body: null };
  }
}

/** Whether a route answered with a success. */
export const succeeded = (answer: RouteAnswer): boolean => answer.status >= 200 && answer.status <= 299;

/**
 * The error code and the message of a route's refusal, as its body gives them; a refusal without
 * that shape, a handler that threw among them, is told as a failure of the route.
 */
export function refusalOf(answer: RouteAnswer, failure: string): { error: string; message: string } {
  const refusal = z.object({ error: z.string(), message: z.string() }).safeParse(answer.body);
  return refusal.success ? refusal.data : { error: 'internal_error', message: failure };
}

// What the gate answers for a calendar that does not exist, that is not the caller's or that is
// being deleted (`enterCalendar` of backend/src/lib/access.ts): a request that names a calendar
// the person does not have is answered with the same code and sentence, before any handler.
export const CALENDAR_NOT_FOUND = { error: 'calendar_not_found', message: 'No calendar with this identifier' } as const;

// What Claude is told of a request for a calendar of the person's that does not have the
// assistant: nothing of the calendar, and what the person can do instead. The confirmation answers
// a stored change in such a calendar with the same words.
export const ASSISTANT_OFF = {
  error: 'assistant_off',
  message:
    'The assistant is not available for this calendar: nothing of it was read and nothing was changed. Tell the person so, and that they can use the pages of the calendar instead.',
} as const;

// What the step in progress gives the answering of a request: the calendars' time zone.
export type StepContext = { timeZone: string };

/**
 * The answer to a request that names a tool the person does not have: one that does not exist, one
 * of the Administrator for a person who administers no calendar, and one of the Administrator
 * asked on a calendar where the person is a User. Code and sentence are the same for the three, so
 * that neither a tool's name nor a person's role in a calendar is confirmed: the sentence lists
 * the tools the person is offered and nothing else.
 */
export function unknownTool(id: string, tools: readonly Tool[], caller: ToolCaller): ToolResultBlock {
  const names = tools
    .filter((candidate) => candidate.definition.roles.includes(caller.role))
    .map((candidate) => candidate.definition.name)
    .join(', ');
  return errorResult(id, 'unknown_tool', `There is no tool with this name. The tools are: ${names}.`);
}

// A request that passed the checks every request gets: the tool it names, the input its schema
// gave, the calendar it names as the person holds it (null for the tool that names none) and the
// person's role there (for that tool, the widest role the person holds).
export type Checked = { ok: true; tool: Tool; input: unknown; role: Role; calendar: KnownCalendar | null } | { ok: false; outcome: ToolOutcome };

// The calendar a request names, read before the tool's own schema: the role that schema is chosen
// by is the person's role in that calendar.
const Named = z.object({ calendarId: Ulid });

/**
 * Checks one request of Claude before anything of a calendar is called, in this order: the tool
 * must exist and be offered to the person; the calendar it names must be one of the person's, as
 * `calendars` reads them through the person's own routes; the tool must be one of the role the
 * person has in that calendar; the calendar must have the assistant, unless the person is a
 * super-user; and the input must be one the schema of that role accepts. Each
 * failure is answered to Claude with an error result. Only the log line tells a tool that does not
 * exist from one the person may not use, and a calendar that does not exist from one that is not
 * theirs is told apart nowhere.
 */
export async function checkRequest(request: ToolRequest, tools: readonly Tool[], caller: ToolCaller, calendars: Calendars): Promise<Checked> {
  const found = tools.find((candidate) => candidate.definition.name === request.name);
  const unknown = (log: ToolLog): Checked => ({ ok: false, outcome: { result: unknownTool(request.id, tools, caller), log, reads: null } });
  if (!found) return unknown({ name: null, notRun: 'unknown_tool' });
  const { definition } = found;
  if (!definition.roles.includes(caller.role)) return unknown({ name: definition.name, notRun: 'not_offered' });

  let role = caller.role;
  let calendar: KnownCalendar | null = null;
  // An input without a well-formed `calendarId` names no calendar: the tool's schema refuses it below.
  const named = definition.noCalendar ? null : Named.safeParse(request.input);
  if (named?.success) {
    const read = await calendars();
    if (!read.ok) {
      const { error, message } = refusalOf(read.answer, 'The calendars could not be read.');
      return { ok: false, outcome: { result: errorResult(request.id, error, message), log: { name: definition.name, notRun: 'calendars_not_read', status: read.answer.status }, reads: null } };
    }
    calendar = read.calendars.find((candidate) => candidate.calendarId === named.data.calendarId) ?? null;
    if (!calendar) return { ok: false, outcome: notRun(request.id, definition.name, CALENDAR_NOT_FOUND.error, CALENDAR_NOT_FOUND.message) };
    role = calendar.role;
    if (!definition.roles.includes(role)) return unknown({ name: definition.name, notRun: 'not_offered' });
    if (!caller.superuser && !calendar.assistant) return { ok: false, outcome: notRun(request.id, definition.name, ASSISTANT_OFF.error, ASSISTANT_OFF.message) };
  }

  const input = definition.input(role).safeParse(request.input);
  if (!input.success) {
    const problems = input.error.issues.map((issue) => `${issue.path.join('.') || 'the input'}: ${issue.message}`).join('; ');
    const expected = JSON.stringify(forClaude(definition, role).input_schema);
    return {
      ok: false,
      outcome: notRun(request.id, definition.name, 'invalid_input', `The input of ${definition.name} is not valid (${problems}). It must match this JSON Schema: ${expected}`),
    };
  }
  return { ok: true, tool: found, input: input.data, role, calendar };
}

/** The answer to a request whose route's handler is not called: an error result with the reason. */
export function notRun(id: string, name: string | null, why: NotRun, message: string): ToolOutcome {
  return { result: errorResult(id, why, message), log: { name, notRun: why }, reads: null };
}

/**
 * Runs a read whose request passed `checkRequest`, for the person of the request in progress. A
 * refusal of the route is a result too: its error code and message, marked as an error. A
 * super-user's request goes to the route the tool names for a super-user, when it names one.
 */
export async function runChecked(id: string, tool: ReadTool, input: unknown, caller: ToolCaller, context: ToolContext, now: string): Promise<ToolOutcome> {
  const { definition } = tool;
  const started = Date.now();
  const { handler, request, also, forSuperuser } = tool.toHandler;
  const first = caller.superuser && forSuperuser ? await callRoute(forSuperuser.handler, forSuperuser.call, caller, now) : await callRoute(handler, request(input, context), caller, now);
  // The second route is asked only when the first answered: the status of the log line is that
  // of the last route called.
  const second = also && succeeded(first) ? await callRoute(also.handler, also.request(input, context), caller, now) : null;
  const answer = second ?? first;
  const log: ToolLog = { name: definition.name, status: answer.status, ms: Date.now() - started };
  if (!succeeded(answer)) {
    const { error, message } = refusalOf(answer, 'The calendar could not be read.');
    return { result: errorResult(id, error, message), log, reads: definition.reads };
  }
  return { result: { type: 'tool_result', tool_use_id: id, content: cappedJson(tool.toModel(first.body, context, second?.body)) }, log, reads: definition.reads };
}

// Whether a route's refusal is the one a tool of the Administrator gets from a calendar where the
// person is not the Administrator: the person's role changed between the reading of their
// calendars and the call. It is answered as the check before the call would have answered it.
const notTheAdministrator = (tool: Tool, status: number): boolean => status === 403 && !tool.definition.roles.includes('user');

/**
 * Runs one read tool for the person of the request in progress. A tool that does not exist or is
 * not the person's, a calendar that is not the person's, a tool that is not a read, and an input
 * its schema refuses are answered to Claude with an error result, and no handler of a calendar is
 * called.
 */
export async function runRead(request: ToolRequest, tools: readonly Tool[], caller: ToolCaller, context: StepContext, now: string, calendars: Calendars): Promise<ToolOutcome> {
  const checked = await checkRequest(request, tools, caller, calendars);
  if (!checked.ok) return checked.outcome;
  if (isChange(checked.tool)) return notRun(request.id, checked.tool.definition.name, 'not_a_read', 'This tool cannot be used here.');
  const done = await runChecked(request.id, checked.tool as ReadTool, checked.input, caller, { timeZone: context.timeZone, role: checked.role }, now);
  if ('status' in done.log && notTheAdministrator(checked.tool, done.log.status!)) return { result: unknownTool(request.id, tools, caller), log: done.log, reads: null };
  return done;
}

/** Whether a request names a tool that changes the calendar and is offered to the person. */
export function asksForChange(request: ToolRequest, tools: readonly Tool[], caller: ToolCaller): boolean {
  return tools.some((tool) => tool.definition.name === request.name && isChange(tool) && tool.definition.roles.includes(caller.role));
}

// A change that can be proposed: the tool, the calendar it is for (null for a tool that names
// none), what its route will be sent at the confirmation, and the server's own words for it in the
// conversation's language, which start with the calendar's name as the server read it.
// `subjects` is what the change acts on, as its tool names it, and `place` the place a booking or a
// move takes in a slot, or null: both carry the calendar, so that two calendars never share one.
export type Proposable =
  | { ok: true; tool: string; calendarId: string | null; call: ToolCall; summary: string; subjects: string[]; place: Place | null; log: ToolLog }
  | { ok: false; outcome: ToolOutcome };

// The answers of the read routes the confirmations of one answer of Claude have asked for, by
// what was asked: the changes of one answer are worked out on one reading of each calendar, and a
// route several of them need is called once.
export type FactsRead = Map<string, Promise<RouteAnswer>>;

/**
 * Answers a request for a change without running it: the request is checked, then the facts the
 * proposal shows are read through a route that only reads, with the person's identity, and the
 * change is worded with the fixed text of the conversation's language, after the name of its
 * calendar. That name is the one the person's own route answered, never a text of Claude's. When
 * the request is refused, or the facts cannot be read or say the change cannot be made, Claude
 * gets an error result with the reason and nothing is proposed. `facts` holds what the
 * confirmations of the same answer have read already.
 */
export async function proposeChange(
  request: ToolRequest,
  tools: readonly Tool[],
  caller: ToolCaller,
  context: StepContext,
  texts: AssistantTexts,
  now: string,
  calendars: Calendars,
  facts: FactsRead = new Map(),
): Promise<Proposable> {
  const checked = await checkRequest(request, tools, caller, calendars);
  if (!checked.ok) return { ok: false, outcome: checked.outcome };
  const tool = checked.tool as ChangeTool;
  const { calendar } = checked;
  const { name, reads } = tool.definition;
  const started = Date.now();
  // The status of the last route the confirmation called, for the log line.
  let status = 0;
  const route: CallRoute = async (handler, call) => {
    const key = JSON.stringify(call);
    const asked = facts.get(key) ?? callRoute(handler, call, caller, now);
    facts.set(key, asked);
    const answer = await asked;
    status = answer.status;
    return answer;
  };
  const read = await tool.confirmation.read(checked.input, { timeZone: context.timeZone, role: checked.role }, route);
  const ms = Date.now() - started;
  if (!read.ok) {
    const result = notTheAdministrator(tool, status) ? unknownTool(request.id, tools, caller) : errorResult(request.id, read.error, read.message);
    return { ok: false, outcome: { result, log: { name, notRun: 'not_possible', status, ms }, reads } };
  }
  const said = tool.confirmation.summary(texts, read.facts);
  const of = (thing: string) => (calendar ? `${calendar.calendarId} ${thing}` : thing);
  return {
    ok: true,
    tool: name,
    calendarId: calendar?.calendarId ?? null,
    call: read.call,
    summary: calendar ? texts.inCalendar(calendar.name, said) : said,
    subjects: (read.subjects ?? []).map(of),
    place: read.place ? { ...read.place, slot: of(read.place.slot), time: read.place.slot } : null,
    log: { name, status, ms, proposed: true },
  };
}
