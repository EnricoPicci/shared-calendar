import type { ApiErrorCode } from '@shared-calendar/shared';
import { assistantEffort, assistantModel, STEP_TIMEOUT_MS } from '../lib/anthropic';
import { AssistantBusyError, saveStep, takeProposal, type Conversation, type NewMessage } from '../lib/assistantDb';
import { coreConfig } from './config';
import { activityLine, currentConversation, remaining, replyOf, type CoreResult, type Identity } from './conversation';
import { AFTER_CLAUDE_MS, runStep, type RequestInfo } from './exchange';
import { calendarHasTheAssistant, payerOfConversation } from './payer';
import { DONE, notRunResult, proposalOf, settlement, type Proposal, type ProposedChange } from './proposal';
import { CHANGE_HANDLERS } from './tools/changeHandlers';
import { TOOLS } from './tools/list';
import { cappedJson, refusalForModel } from './tools/result';
import { ASSISTANT_OFF, callRoute, errorResult, refusalOf, succeeded } from './tools/run';
import { isChange, type RouteHandler, type Tool, type ToolResult, type ToolResultBlock } from './tools/tool';

// The result of a change that was made, as Claude gets it: that the person confirmed and the
// change was made, then what the route answered.
const made = (result: ToolResult): ToolResult => ({ ...result, fields: { ...DONE, ...result.fields } });

// Confirming a proposal (docs/CONVERSATIONAL_ARCHITECTURE.md section 5.5): the part of the core
// behind POST /assistant/proposals/{proposalId}/confirm, and the only code of the assistant that
// calls the handler of a route that changes the calendar. It is reached by the person pressing
// the button, never by an answer of Claude and never by a text anybody typed.

// What the log line says of one change that was run: the tool, the status its route answered and
// how long it took, or that it was not run because its calendar no longer has the assistant.
// Never what the route was sent or what it answered.
type ChangeLog = { name: string; status: number; ms: number } | { name: string; notRun: 'assistant_off' };

/**
 * The person pressed the button to confirm. In order:
 *
 * 1. The proposal must be the one waiting. It is taken with a conditional write: of two
 *    confirmations at once one takes it, and the other finds no such proposal.
 * 2. Each change is run by calling the handler of its route, for its own calendar, with the
 *    identity of this request and exactly what the proposal stored. The route checks everything
 *    again, the person's link to the calendar first: a slot taken in the meantime is refused, and
 *    so is a change in a calendar that is gone or is not the person's any more; the refusal is
 *    that change's outcome, and the changes in the other calendars are run all the same
 *    (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1, "A proposal"). A change in a calendar
 *    of the person's that lost the assistant since the proposal was made is refused here, with
 *    `assistant_off`, and its route is not called (docs/CALENDAR_KEYS_ARCHITECTURE.md section
 *    5); a super-user's changes are not checked.
 * 3. The outcomes are saved before Claude is asked anything: the entry that answers Claude's
 *    request, with the results that were kept back, and the proposal with each outcome.
 * 4. Claude is asked for the closing words, as one more step, paid by the calendar the person's
 *    last message chose (docs/CALENDAR_KEYS_ARCHITECTURE.md section 4.3). When it cannot be
 *    asked, the changes stay made and saved and the conversation waits for `continue`; so it does
 *    when the time the function has left no longer holds a step, and when that calendar can no
 *    longer pay: the person pressed the button, so the changes are made all the same, and the
 *    `continue` that follows ends the conversation.
 *
 * It is not a message of the day: nothing is counted.
 */
export async function confirmProposal(
  identity: Identity,
  proposalId: string,
  now: string,
  request: RequestInfo,
  tools: readonly Tool[] = TOOLS,
  handlers: Readonly<Record<string, RouteHandler>> = CHANGE_HANDLERS,
): Promise<CoreResult> {
  const config = coreConfig();
  const model = assistantModel();
  const effort = assistantEffort();
  const definitions = tools.map((tool) => tool.definition);
  const current = await currentConversation(identity, now, config, definitions);
  const { conversation } = current;
  const conversationId = conversation?.conversationId ?? null;
  const notFound: CoreResult = { ok: false, refusal: 'proposal_not_found', log: { conversationId, outcome: 'proposal_not_found' } };
  if (!conversation || conversation.status !== 'awaiting_confirmation') return notFound;
  const taken = await takeProposal(identity.sub, conversation, proposalId, now);
  if (!taken) return notFound;

  const waiting = proposalOf(taken)!;
  const caller = { ...identity, requestId: request.requestId };
  const context = { timeZone: config.timeZone };
  const results: ToolResultBlock[] = [];
  const changes: ProposedChange[] = [];
  const ran: ChangeLog[] = [];
  // The person's calendars that do not have the assistant, as this request read them.
  const off = new Set(identity.superuser ? [] : request.joined.filter((calendar) => !calendarHasTheAssistant(calendar)).map((calendar) => calendar.calendarId));
  for (const change of waiting.changes) {
    if (change.calendarId !== null && off.has(change.calendarId)) {
      results.push(errorResult(change.toolUseId, ASSISTANT_OFF.error, ASSISTANT_OFF.message));
      changes.push({ ...change, outcome: 'refused', error: ASSISTANT_OFF.error });
      ran.push({ name: change.tool, notRun: ASSISTANT_OFF.error });
      continue;
    }
    const started = Date.now();
    const tool = tools.filter(isChange).find((candidate) => candidate.definition.name === change.tool);
    const handler = handlers[change.tool];
    // A stored change always names a tool of this deployment: a conversation of another one is
    // over before it gets here. Should one not, nothing is run and its outcome is unknown.
    const answer = tool && handler ? await callRoute(handler, change.call, caller, now) : { status: 500, body: null };
    ran.push({ name: change.tool, status: answer.status, ms: Date.now() - started });
    if (tool && succeeded(answer)) {
      results.push({ type: 'tool_result', tool_use_id: change.toolUseId, content: cappedJson(made(tool.toModel(answer.body, context))) });
      changes.push({ ...change, outcome: 'done', error: null });
    } else if (answer.status >= 500) {
      // The route failed, or its handler threw: whether the change was made is not known.
      results.push(notRunResult(change.toolUseId, 'unknown'));
      changes.push({ ...change, outcome: 'unknown', error: null });
    } else {
      const refusal = refusalOf(answer, 'The change was refused.');
      // The refusal with, when the route gave it, the list of the appointments in the way.
      results.push({ type: 'tool_result', tool_use_id: change.toolUseId, content: cappedJson(refusalForModel(refusal, answer.body, config.timeZone)), is_error: true });
      changes.push({ ...change, outcome: 'refused', error: refusal.error as ApiErrorCode });
    }
  }

  const settled: Proposal = { ...waiting, changes };
  const messages: NewMessage[] = [settlement(waiting, results)];
  const log = { conversationId, proposalId, changes: ran };
  let saved: Conversation;
  try {
    saved = await saveStep(identity.sub, taken, { messages, status: 'working', proposal: settled, timeZone: config.timeZone }, now);
  } catch (err) {
    // The conversation was ended meanwhile: the changes were run and there is no conversation
    // left to record them in.
    if (!(err instanceof AssistantBusyError)) throw err;
    return { ok: false, refusal: 'assistant_busy', log: { ...log, outcome: 'outcome_not_saved' } };
  }

  const firstSeq = saved.nextSeq - messages.length;
  const stored = messages.map((message, i) => ({ ...message, seq: firstSeq + i, at: now }));
  const after = { ...current, conversation: saved, messages: [...current.messages, ...stored] };
  // With too little time left for a step, Claude is not asked: the function could be stopped in
  // the middle of it. Nor is it when no calendar can pay any more. The outcomes are saved, and
  // `continue` gets the closing words, or ends the conversation.
  const payer = payerOfConversation(identity, saved.payerCalendarId, request.joined);
  const noTime = request.remainingMs !== null && request.remainingMs() < STEP_TIMEOUT_MS + AFTER_CLAUDE_MS;
  if (!payer || noTime) {
    const activity = activityLine(after.messages, definitions, identity.role, saved.language);
    return {
      ok: true,
      reply: replyOf({ ...saved, proposal: settled }, [], remaining(config, current.usedToday), activity),
      log: { ...log, outcome: 'closing_words_left_to_continue', ...(!payer && { payerGone: true }) },
    };
  }
  const closing = await runStep({ identity, current: after, language: saved.language, added: [], asking: null, ask: true, model, effort, now, config, request, tools, proposal: settled, dropped: false, payer });
  return { ...closing, log: { ...closing.log, ...log } };
}
