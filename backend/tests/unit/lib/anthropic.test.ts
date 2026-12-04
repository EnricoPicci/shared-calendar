import Anthropic from '@anthropic-ai/sdk';
import { GetParameterCommand, ParameterNotFound, SSMClient } from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import type { ConversationEntry, StepRequest } from '../../../src/lib/anthropic';

// The module reads its configuration once per container and keeps the key, the client and the
// spending limit in memory, so every test imports a fresh copy after setting the environment.
// Nothing reaches a network: the SDK's one method that sends a request is replaced, and so is the
// Parameter Store client.
type Lib = typeof import('../../../src/lib/anthropic');

const ssm = mockClient(SSMClient);
const create = vi.spyOn(Anthropic.Messages.prototype, 'create');

const MODEL = 'claude-sonnet-5-5';
const KEY = 'sk-ant-test-key-from-the-environment';
const STORED_KEY = 'sk-ant-test-key-from-parameter-store';
const KEY_PARAMETER = '/shared-calendar-api/anthropic-api-key';
const NOW = '2026-11-21T09:30:00.000Z';
const MINUTE = 60_000;

const plus = (instant: string, ms: number) => new Date(Date.parse(instant) + ms).toISOString();

type Env = { model?: string; effort?: string; key?: string; keyParameter?: string; baseUrl?: string; budgetMemorySeconds?: string };

async function load(env: Env = {}): Promise<Lib> {
  vi.stubEnv('ASSISTANT_MODEL', env.model ?? MODEL);
  vi.stubEnv('ASSISTANT_EFFORT', env.effort ?? '');
  vi.stubEnv('ANTHROPIC_API_KEY', env.key ?? KEY);
  vi.stubEnv('ANTHROPIC_KEY_PARAMETER', env.keyParameter ?? '');
  vi.stubEnv('ANTHROPIC_BASE_URL', env.baseUrl ?? '');
  vi.stubEnv('ASSISTANT_BUDGET_MEMORY_SECONDS', env.budgetMemorySeconds ?? '');
  vi.resetModules();
  return import('../../../src/lib/anthropic');
}

const USAGE = { input_tokens: 12, output_tokens: 34, cache_read_input_tokens: 5600, cache_creation_input_tokens: 78 };

// A message as Anthropic answers it, cut down to the fields the module reads.
const message = (over: Record<string, unknown> = {}) =>
  ({
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: MODEL,
    content: [{ type: 'text', text: 'Today is Saturday.', citations: null }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: USAGE,
    ...over,
  }) as unknown as Anthropic.Message;

const answers = (over: Record<string, unknown> = {}) => create.mockResolvedValue(message(over) as never);
const languageAnswer = (text: string) => answers({ content: [{ type: 'text', text, citations: null }] });

// An error as the SDK throws it for an answer of Anthropic with this status and body.
const apiError = (status: number, error: Record<string, unknown>) =>
  Anthropic.APIError.generate(status, { type: 'error', error, request_id: 'req_test' }, undefined, new Headers({ 'request-id': 'req_test' }));
const fails = (err: unknown) => create.mockRejectedValue(err as never);

const TIER_CAP = apiError(429, { type: 'rate_limit_error', message: 'You have reached your API usage limits.', details: { error_code: 'enforced_spend_limit_reached' } });

const CONVERSATION: ConversationEntry[] = [
  { role: 'user', content: 'Which slots are free next week?' },
  { role: 'system', content: 'Now: Saturday 21 November 2026, 10:30. Language: English.' },
  { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'tool_use', id: 'toolu_1', name: 'get_calendar', input: { from: '2026-11-23' } }] },
  { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'Free: Tuesday 10:00.' }] },
];
const TOOL = { name: 'get_calendar', description: 'Reads the calendar.', input_schema: { type: 'object' as const, properties: {} } };
const request = (over: Partial<StepRequest> = {}): StepRequest => ({
  tools: [],
  instructions: 'The fixed instructions.',
  context: 'The person: alice, a User.',
  conversation: CONVERSATION,
  ...over,
});

// The body of the n-th request sent, and the client it was sent with.
const sentBody = (n = 0) => create.mock.calls[n]?.[0] as unknown as Record<string, unknown>;
const sentWith = (n = 0) => (create.mock.contexts[n] as unknown as { _client: Anthropic })._client;

beforeEach(() => {
  ssm.reset();
  create.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('askStep: the request as sent (7.2)', () => {
  it('names the model, adaptive thinking at low effort, 8 000 tokens and the two cache marks', async () => {
    const lib = await load();
    answers();

    await lib.askStep(request({ tools: [TOOL] }), NOW);

    expect(create).toHaveBeenCalledTimes(1);
    expect(sentBody()).toEqual({
      model: MODEL,
      max_tokens: 8000,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      cache_control: { type: 'ephemeral' },
      tools: [TOOL],
      system: [
        { type: 'text', text: 'The fixed instructions.', cache_control: { type: 'ephemeral' } },
        { type: 'text', text: 'The person: alice, a User.' },
      ],
      messages: CONVERSATION,
    });
  });

  it('sends the conversation untouched: the same entries, not changed by the call', async () => {
    const lib = await load();
    answers();
    const before = structuredClone(CONVERSATION);

    await lib.askStep(request(), NOW);

    expect(sentBody().messages).toBe(CONVERSATION);
    expect(CONVERSATION).toEqual(before);
  });

  it('leaves the tools out of the request when there are none', async () => {
    const lib = await load();
    answers();

    await lib.askStep(request({ tools: [] }), NOW);

    expect(sentBody()).not.toHaveProperty('tools');
  });

  it("makes the client with the key, 22 seconds, no retry, and Anthropic's own address", async () => {
    const lib = await load();
    answers();

    await lib.askStep(request(), NOW);

    expect(sentWith().apiKey).toBe(KEY);
    expect(sentWith().timeout).toBe(22_000);
    expect(sentWith().maxRetries).toBe(0);
    expect(sentWith().baseURL).toBe('https://api.anthropic.com');
  });

  it('uses another address only when ANTHROPIC_BASE_URL is not empty', async () => {
    const lib = await load({ baseUrl: 'http://fake-claude:9230' });
    answers();

    await lib.askStep(request(), NOW);

    expect(sentWith().baseURL).toBe('http://fake-claude:9230');
  });

  it('makes one client and reuses it', async () => {
    const lib = await load();
    answers();

    await lib.askStep(request(), NOW);
    await lib.askLanguage('ciao', NOW);

    expect(sentWith(1)).toBe(sentWith(0));
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('askStep: what comes back (7.4)', () => {
  const COUNTS = { inputTokens: 12, outputTokens: 34, cacheReadTokens: 5600, cacheWriteTokens: 78 };

  it('text: the content as given, its text, the token counts', async () => {
    const lib = await load();
    const content = [
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'text', text: 'Today is ', citations: null },
      { type: 'text', text: 'Saturday.', citations: null },
    ];
    answers({ content });

    const answer = await lib.askStep(request(), NOW);

    expect(answer).toEqual({ kind: 'text', content, text: 'Today is Saturday.', usage: COUNTS });
    expect(answer.kind === 'text' && answer.content).toBe(content);
  });

  it('text also when a stop sequence ended it', async () => {
    const lib = await load();
    answers({ stop_reason: 'stop_sequence' });

    await expect(lib.askStep(request(), NOW)).resolves.toMatchObject({ kind: 'text', text: 'Today is Saturday.' });
  });

  it('tool requests: the content as given and each request read out of it', async () => {
    const lib = await load();
    const content = [
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'tool_use', id: 'toolu_1', name: 'get_calendar', input: { from: '2026-11-23', to: '2026-11-29' }, caller: { type: 'direct' } },
      { type: 'tool_use', id: 'toolu_2', name: 'list_types', input: {}, caller: { type: 'direct' } },
    ];
    answers({ content, stop_reason: 'tool_use' });

    await expect(lib.askStep(request({ tools: [TOOL] }), NOW)).resolves.toEqual({
      kind: 'tool_requests',
      content,
      requests: [
        { id: 'toolu_1', name: 'get_calendar', input: { from: '2026-11-23', to: '2026-11-29' } },
        { id: 'toolu_2', name: 'list_types', input: {} },
      ],
      usage: COUNTS,
    });
  });

  it('cut short: what there is', async () => {
    const lib = await load();
    answers({ stop_reason: 'max_tokens' });

    await expect(lib.askStep(request(), NOW)).resolves.toEqual({
      kind: 'cut_short',
      content: [{ type: 'text', text: 'Today is Saturday.', citations: null }],
      text: 'Today is Saturday.',
      usage: COUNTS,
    });
  });

  it('refusal: nothing to store', async () => {
    const lib = await load();
    answers({ stop_reason: 'refusal', content: [] });

    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'refusal', usage: COUNTS });
  });

  it('a way of stopping the design never asks for is unavailable', async () => {
    const lib = await load();
    answers({ stop_reason: 'pause_turn' });

    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'unavailable', reason: 'other' });
  });

  it('counts no cached tokens when Anthropic reports none', async () => {
    const lib = await load();
    answers({ usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: null, cache_creation_input_tokens: null } });

    await expect(lib.askStep(request(), NOW)).resolves.toMatchObject({
      usage: { inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 },
    });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('each error mapped (6.1, 7.4)', () => {
  const unavailable = [
    ['a time-out', () => new Anthropic.APIConnectionTimeoutError(), 'timeout'],
    ['no connection', () => new Anthropic.APIConnectionError({ message: 'Connection error.' }), 'connection'],
    ['a 500', () => apiError(500, { type: 'api_error', message: 'Internal server error' }), 'other'],
    ["a time-out on Anthropic's side", () => apiError(504, { type: 'timeout_error', message: 'Request timed out' }), 'timeout'],
    ['a 529', () => apiError(529, { type: 'overloaded_error', message: 'Overloaded' }), 'overloaded'],
    ['a 401', () => apiError(401, { type: 'authentication_error', message: 'invalid x-api-key' }), 'key_refused'],
    ['a 403: the key may not use the model', () => apiError(403, { type: 'permission_error', message: 'Your API key does not have permission to use the specified resource.' }), 'key_refused'],
    ['a 400 that only mentions the credit later', () => apiError(400, { type: 'invalid_request_error', message: 'Wrong: Your credit balance is too low' }), 'request_refused'],
    ['an ordinary 429', () => apiError(429, { type: 'rate_limit_error', message: 'This request would exceed your rate limit.' }), 'rate_limit'],
    ['a 429 of the ramp limit', () => apiError(429, { type: 'rate_limit_error', message: 'ramp', details: { error_code: 'ramp_limit_exceeded' } }), 'rate_limit'],
    ['an ordinary 400', () => apiError(400, { type: 'invalid_request_error', message: 'messages: at least one message is required' }), 'request_refused'],
    ['a 400 that only mentions the limit later', () => apiError(400, { type: 'invalid_request_error', message: 'Wrong: You have reached your specified API usage limits' }), 'request_refused'],
    ['a request the caller aborted', () => new Anthropic.APIUserAbortError(), 'other'],
    ['something that is not an error of the SDK', () => new TypeError('fetch failed'), 'other'],
  ] as const;

  it.each(unavailable)('%s is unavailable', async (_name, error, reason) => {
    const lib = await load();
    fails(error());

    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'unavailable', reason });
    await expect(lib.askLanguage('ciao', NOW)).resolves.toEqual({ kind: 'unavailable', reason });
    // Nothing is remembered: Anthropic is asked again each time.
    expect(create).toHaveBeenCalledTimes(2);
  });

  const budget = [
    ["the 429 of the tier's monthly cap", () => TIER_CAP],
    ["the 429 of a contract's limit", () => apiError(429, { type: 'rate_limit_error', message: 'limit', details: { error_code: 'contract_spend_limit_reached' } })],
    ['a 402', () => apiError(402, { type: 'billing_error', message: 'There is an issue with your billing.' })],
    ['the 400 of a limit the owner set', () => apiError(400, { type: 'invalid_request_error', message: 'You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.' })],
    ['the 400 of an account with no credit left', () => apiError(400, { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.' })],
    ['the 400 of a workspace limit', () => apiError(400, { type: 'invalid_request_error', message: 'You have reached your specified workspace API usage limits. You will regain access on 2026-12-01 at 00:00 UTC.' })],
  ] as const;

  it.each(budget)('%s is budget reached', async (_name, error) => {
    const lib = await load();
    fails(error());

    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'budget_reached' });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('the ten minutes of the spending limit (6.1)', () => {
  it('answers budget reached without asking Anthropic, both functions alike, until ten minutes are over', async () => {
    const lib = await load();
    fails(TIER_CAP);
    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'budget_reached' });
    expect(create).toHaveBeenCalledTimes(1);
    answers();

    const oneSecondBefore = plus(NOW, 10 * MINUTE - 1000);
    await expect(lib.askStep(request(), oneSecondBefore)).resolves.toEqual({ kind: 'budget_reached' });
    await expect(lib.askLanguage('ciao', oneSecondBefore)).resolves.toEqual({ kind: 'budget_reached' });
    expect(create).toHaveBeenCalledTimes(1);

    const oneSecondAfter = plus(NOW, 10 * MINUTE + 1000);
    await expect(lib.askStep(request(), oneSecondAfter)).resolves.toMatchObject({ kind: 'text' });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('seen by the language question, it binds a step too', async () => {
    const lib = await load();
    fails(TIER_CAP);
    await expect(lib.askLanguage('ciao', NOW)).resolves.toEqual({ kind: 'budget_reached' });
    answers();

    await expect(lib.askStep(request(), plus(NOW, MINUTE))).resolves.toEqual({ kind: 'budget_reached' });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('lasts the seconds of ASSISTANT_BUDGET_MEMORY_SECONDS when the local stack sets them: with 0, Anthropic is asked again at once', async () => {
    const lib = await load({ budgetMemorySeconds: '0' });
    fails(TIER_CAP);
    expect(await lib.askStep(request(), NOW)).toEqual({ kind: 'budget_reached' });

    answers();
    expect((await lib.askStep(request(), NOW)).kind).toBe('text');
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('keyFailureMemoryMs answers the memory in milliseconds: ten minutes, or what the local stack sets', async () => {
    expect((await load()).keyFailureMemoryMs()).toBe(600_000);
    expect((await load({ budgetMemorySeconds: '0' })).keyFailureMemoryMs()).toBe(0);
  });

  it.each(['-1', '1.5', 'soon'])('refuses ASSISTANT_BUDGET_MEMORY_SECONDS = %s as a broken deployment', async (budgetMemorySeconds) => {
    const lib = await load({ budgetMemorySeconds });
    await expect(lib.askStep(request(), NOW)).rejects.toMatchObject({ name: 'AnthropicConfigError' });
    expect(create).not.toHaveBeenCalled();
  });

  it('does not read the key while it lasts', async () => {
    const lib = await load({ key: '', keyParameter: KEY_PARAMETER });
    ssm.on(GetParameterCommand).resolves({ Parameter: { Value: STORED_KEY } });
    fails(TIER_CAP);
    await lib.askStep(request(), NOW);

    await lib.askStep(request(), plus(NOW, 11 * MINUTE - 2 * MINUTE));

    expect(ssm.commandCalls(GetParameterCommand)).toHaveLength(1);
  });
});

describe('the key', () => {
  it('comes from ANTHROPIC_API_KEY when it is set, and Parameter Store is not read', async () => {
    const lib = await load({ key: KEY, keyParameter: KEY_PARAMETER });
    answers();

    await lib.askStep(request(), NOW);

    expect(sentWith().apiKey).toBe(KEY);
    expect(ssm.commandCalls(GetParameterCommand)).toHaveLength(0);
  });

  it('comes from Parameter Store when the variable is empty, read with decryption', async () => {
    const lib = await load({ key: '', keyParameter: KEY_PARAMETER });
    ssm.on(GetParameterCommand).resolves({ Parameter: { Value: STORED_KEY } });
    answers();

    await lib.askStep(request(), NOW);

    expect(sentWith().apiKey).toBe(STORED_KEY);
    expect(ssm.commandCalls(GetParameterCommand)[0]?.args[0].input).toEqual({ Name: KEY_PARAMETER, WithDecryption: true });
  });

  it('is kept ten minutes, then read again', async () => {
    const lib = await load({ key: '', keyParameter: KEY_PARAMETER });
    ssm.on(GetParameterCommand).resolvesOnce({ Parameter: { Value: STORED_KEY } }).resolves({ Parameter: { Value: 'sk-ant-test-rotated' } });
    answers();

    await lib.askStep(request(), NOW);
    await lib.askStep(request(), plus(NOW, 10 * MINUTE - 1000));
    expect(ssm.commandCalls(GetParameterCommand)).toHaveLength(1);
    expect(sentWith(1).apiKey).toBe(STORED_KEY);

    await lib.askStep(request(), plus(NOW, 10 * MINUTE + 1000));
    expect(ssm.commandCalls(GetParameterCommand)).toHaveLength(2);
    expect(sentWith(2).apiKey).toBe('sk-ant-test-rotated');
    expect(sentWith(2)).not.toBe(sentWith(0));
  });

  it('is dropped after a 401, so that a rotated key is read at the next request', async () => {
    const lib = await load({ key: '', keyParameter: KEY_PARAMETER });
    ssm.on(GetParameterCommand).resolvesOnce({ Parameter: { Value: STORED_KEY } }).resolves({ Parameter: { Value: 'sk-ant-test-rotated' } });
    fails(apiError(401, { type: 'authentication_error', message: 'invalid x-api-key' }));
    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'unavailable', reason: 'key_refused' });
    answers();

    await expect(lib.askStep(request(), plus(NOW, 1000))).resolves.toMatchObject({ kind: 'text' });

    expect(ssm.commandCalls(GetParameterCommand)).toHaveLength(2);
    expect(sentWith(1).apiKey).toBe('sk-ant-test-rotated');
  });

  const missing = [
    ['neither the variable nor the parameter name is set', { key: '', keyParameter: '' }, () => undefined],
    ['the parameter does not exist', { key: '', keyParameter: KEY_PARAMETER }, () => ssm.on(GetParameterCommand).rejects(new ParameterNotFound({ message: 'not found', $metadata: {} }))],
    ['the parameter is empty', { key: '', keyParameter: KEY_PARAMETER }, () => ssm.on(GetParameterCommand).resolves({ Parameter: { Value: '' } })],
    ['the read is refused', { key: '', keyParameter: KEY_PARAMETER }, () => ssm.on(GetParameterCommand).rejects(Object.assign(new Error('not authorized'), { name: 'AccessDeniedException' }))],
  ] as const;

  it.each(missing)('missing (%s): unavailable, Anthropic not asked, no exception', async (_name, env, prepare) => {
    const lib = await load(env);
    prepare();

    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'unavailable', reason: 'key_missing' });
    await expect(lib.askLanguage('ciao', NOW)).resolves.toEqual({ kind: 'unavailable', reason: 'key_missing' });
    expect(create).not.toHaveBeenCalled();
  });

  it('missing is not remembered: the next request reads the parameter again', async () => {
    const lib = await load({ key: '', keyParameter: KEY_PARAMETER });
    ssm.on(GetParameterCommand).rejectsOnce(new ParameterNotFound({ message: 'not found', $metadata: {} })).resolves({ Parameter: { Value: STORED_KEY } });
    answers();
    await expect(lib.askStep(request(), NOW)).resolves.toMatchObject({ kind: 'unavailable' });

    await expect(lib.askStep(request(), plus(NOW, 1000))).resolves.toMatchObject({ kind: 'text' });
  });
});

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('askLanguage (4.2)', () => {
  it('asks one question whose answer is constrained to the supported languages, or none', async () => {
    const lib = await load();
    languageAnswer('{"language":"it"}');

    await lib.askLanguage('Quali appuntamenti ho?', NOW);

    const body = sentBody();
    expect(body).toMatchObject({
      model: MODEL,
      max_tokens: 2000,
      thinking: { type: 'adaptive' },
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: { type: 'object', properties: { language: { type: 'string', enum: ['en', 'it', 'none'] } }, required: ['language'], additionalProperties: false },
        },
      },
      messages: [{ role: 'user', content: 'Quali appuntamenti ho?' }],
    });
    expect(body.system).toContain('en, it');
    expect(body.system).toContain('answer "none"');
    expect(body).not.toHaveProperty('tools');
  });

  it.each([
    ['{"language":"en"}', 'en'],
    ['{"language":"it"}', 'it'],
    ['{"language": "it"}', 'it'],
  ])('reads %s as %s, with the token counts', async (text, language) => {
    const lib = await load();
    languageAnswer(text);

    await expect(lib.askLanguage('a text', NOW)).resolves.toEqual({
      kind: 'language',
      language,
      usage: { inputTokens: 12, outputTokens: 34, cacheReadTokens: 5600, cacheWriteTokens: 78 },
    });
  });

  it.each([
    ['none of the list', '{"language":"none"}'],
    ['a language outside the list', '{"language":"de"}'],
    ['no language at all', '{"lingua":"it"}'],
    ['JSON that is not an object', 'null'],
    ['a sentence instead of JSON', 'The message is written in Italian.'],
    ['nothing', ''],
  ])('gives no language for %s, or an answer that is not what was asked for', async (_name, text) => {
    const lib = await load();
    languageAnswer(text);

    await expect(lib.askLanguage('a text', NOW)).resolves.toMatchObject({ kind: 'language', language: null });
  });

  it('gives no language when the answer was refused and holds no text', async () => {
    const lib = await load();
    answers({ stop_reason: 'refusal', content: [] });

    await expect(lib.askLanguage('a text', NOW)).resolves.toMatchObject({ kind: 'language', language: null });
  });
});

describe('what never leaves the module', () => {
  const TEXT = 'a private sentence of the conversation';
  const ANTHROPIC_MESSAGE = 'the message Anthropic wrote about the failure';

  // An error of the SDK that carries all three: the key in a header, Anthropic's message, and a
  // text of the conversation echoed in it.
  const loaded = (status: number, error: Record<string, unknown>) =>
    Anthropic.APIError.generate(
      status,
      { type: 'error', error: { ...error, message: `${ANTHROPIC_MESSAGE}: ${TEXT} (${KEY})` }, request_id: 'req_test' },
      undefined,
      new Headers({ 'x-api-key': KEY, 'request-id': 'req_test' }),
    );

  it.each([
    ['unavailable', () => loaded(500, { type: 'api_error' })],
    ['key refused', () => loaded(401, { type: 'authentication_error' })],
    ['request refused', () => loaded(400, { type: 'invalid_request_error' })],
    ['budget reached', () => loaded(429, { type: 'rate_limit_error', details: { error_code: 'enforced_spend_limit_reached' } })],
    ['no connection', () => new Anthropic.APIConnectionError({ message: `${ANTHROPIC_MESSAGE}: ${TEXT} (${KEY})`, cause: new Error(KEY) })],
  ])('a result of a failure (%s) holds neither the key, nor a text, nor the message of Anthropic', async (_name, error) => {
    const lib = await load();
    const stdout = vi.spyOn(process.stdout, 'write');
    const stderr = vi.spyOn(process.stderr, 'write');
    fails(error());

    const results = JSON.stringify([
      await lib.askStep(request({ conversation: [{ role: 'user', content: TEXT }] }), NOW),
      await lib.askLanguage(TEXT, NOW),
    ]);

    expect(results).not.toContain(KEY);
    expect(results).not.toContain(TEXT);
    expect(results).not.toContain(ANTHROPIC_MESSAGE);
    expect(results).not.toContain('req_test');
    // The module logs nothing.
    expect(stdout).not.toHaveBeenCalled();
    expect(stderr).not.toHaveBeenCalled();
    stdout.mockRestore();
    stderr.mockRestore();
  });

  it('a result that succeeded holds the answer and the counts, never the key or what was sent', async () => {
    const lib = await load();
    answers();

    const result = JSON.stringify(await lib.askStep(request({ instructions: TEXT, conversation: [{ role: 'user', content: TEXT }] }), NOW));

    expect(result).not.toContain(KEY);
    expect(result).not.toContain(TEXT);
  });
});

describe('the configuration', () => {
  it('assistantModel gives the model of the deployment', async () => {
    const lib = await load({ model: 'claude-haiku-5-5' });

    expect(lib.assistantModel()).toBe('claude-haiku-5-5');
  });

  it('assistantEffort gives the low effort when the deployment names none, and a step is asked with it', async () => {
    const lib = await load();
    answers();

    expect(lib.assistantEffort()).toBe('low');
    await lib.askStep(request(), NOW);
    expect(create.mock.calls[0]?.[0]).toMatchObject({ output_config: { effort: 'low' } });
  });

  it('a step is asked with the effort ASSISTANT_EFFORT names, the language question always with the low one', async () => {
    const lib = await load({ effort: 'medium' });
    answers();

    expect(lib.assistantEffort()).toBe('medium');
    await lib.askStep(request(), NOW);
    expect(create.mock.calls[0]?.[0]).toMatchObject({ output_config: { effort: 'medium' } });

    languageAnswer('{"language":"it"}');
    await lib.askLanguage('ciao', NOW);
    expect(create.mock.calls[1]?.[0]).toMatchObject({ output_config: { effort: 'low' } });
  });

  it('throws its own error for an effort that is no level, and asks nothing', async () => {
    const lib = await load({ effort: 'extreme' });

    expect(() => lib.assistantEffort()).toThrow(lib.AnthropicConfigError);
    await expect(lib.askStep(request(), NOW)).rejects.toThrow('ASSISTANT_EFFORT is not one of low, medium, high, xhigh, max');
    expect(create).not.toHaveBeenCalled();
  });

  it('throws its own error when ASSISTANT_MODEL is not set, and keeps it for the next call', async () => {
    const lib = await load();
    vi.stubEnv('ASSISTANT_MODEL', '');
    vi.resetModules();
    const broken = await import('../../../src/lib/anthropic');

    await expect(broken.askStep(request(), NOW)).rejects.toThrow(broken.AnthropicConfigError);
    await expect(broken.askLanguage('ciao', NOW)).rejects.toThrow('ASSISTANT_MODEL is not set');
    // Kept: setting the variable afterwards changes nothing for this container.
    vi.stubEnv('ASSISTANT_MODEL', MODEL);
    expect(() => broken.assistantModel()).toThrow(broken.AnthropicConfigError);
    expect(create).not.toHaveBeenCalled();
    // The copy loaded with the variable set is not affected.
    expect(lib.assistantModel()).toBe(MODEL);
  });

  it('reads the environment once: a later change does not reach the container', async () => {
    const lib = await load();
    answers();
    await lib.askStep(request(), NOW);

    vi.stubEnv('ASSISTANT_MODEL', 'claude-opus-5-5');
    await lib.askStep(request(), NOW);

    expect(sentBody(1).model).toBe(MODEL);
  });
});

// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe("a calendar's own key, and the platform's after it (6.1, 6.2)", () => {
  const PATH = '/shared-calendar-api/calendar-anthropic-keys';
  const CAL = '01JD00000000000000000000CA';
  const OWN_KEY = 'sk-ant-test-key-of-the-calendar';
  const SET_AT = '2026-11-20T08:00:00.000Z';
  const OWN = { calendarId: CAL, setAt: SET_AT };
  const ownAlone = { own: OWN, global: false };
  const both = { own: OWN, global: true };
  const REFUSED = () => apiError(401, { type: 'authentication_error', message: 'invalid x-api-key' });
  const NO_CREDIT = () => apiError(400, { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' });
  const RATE = () => apiError(429, { type: 'rate_limit_error', message: 'This request would exceed your rate limit.' });
  const DOWN = () => apiError(529, { type: 'overloaded_error', message: 'Overloaded' });

  // The calendar's key is in Parameter Store under the calendars' path; the platform's in the environment.
  async function loadWithKeys(stored: string | null = OWN_KEY): Promise<Lib> {
    vi.stubEnv('CALENDAR_KEYS_PATH', PATH);
    const lib = await load();
    if (stored === null) ssm.on(GetParameterCommand).rejects(Object.assign(new Error('not there'), { name: 'ParameterNotFound' }));
    else ssm.on(GetParameterCommand).resolves({ Parameter: { Value: stored } });
    return lib;
  }
  // The keys the requests went with, in order.
  const keysUsed = () => create.mock.calls.map((_call, n) => sentWith(n).apiKey);
  const reads = () => ssm.commandCalls(GetParameterCommand).map((call) => call.args[0].input);

  it("the own key is read under the calendar's name, with decryption, and the request goes with it and not with the platform's", async () => {
    const lib = await loadWithKeys();
    answers();

    const answer = await lib.askStep(request(), NOW, both);

    expect(answer).toMatchObject({ kind: 'text' });
    expect(answer).not.toHaveProperty('ownKeyFailure');
    expect(reads()).toEqual([{ Name: `${PATH}/${CAL}`, WithDecryption: true }]);
    expect(keysUsed()).toEqual([OWN_KEY]);
    expect(sentWith()).toMatchObject({ maxRetries: 0, timeout: lib.STEP_TIMEOUT_MS });
  });

  it('the own key is kept ten minutes with its client, then read again', async () => {
    const lib = await loadWithKeys();
    answers();

    await lib.askStep(request(), NOW, ownAlone);
    await lib.askLanguage('ciao', plus(NOW, 10 * MINUTE - 1), ownAlone);
    expect(reads()).toHaveLength(1);
    expect(sentWith(1)).toBe(sentWith(0));

    await lib.askStep(request(), plus(NOW, 10 * MINUTE), ownAlone);
    expect(reads()).toHaveLength(2);
  });

  it.each([
    ['refused (401)', REFUSED, 'refused'],
    ['refused (403)', () => apiError(403, { type: 'permission_error', message: 'no permission' }), 'refused'],
    ['at its spending limit', () => TIER_CAP, 'spend_limit'],
    ['out of credit', NO_CREDIT, 'spend_limit'],
    ['over its rate limit', RATE, 'rate_limit'],
  ] as const)("the own key %s: the platform's key is tried in the same request, and the answer names the failure", async (_what, error, ownKeyFailure) => {
    const lib = await loadWithKeys();
    create.mockRejectedValueOnce(error() as never);
    answers();

    const answer = await lib.askStep(request(), NOW, both);

    expect(answer).toMatchObject({ kind: 'text', ownKeyFailure });
    expect(keysUsed()).toEqual([OWN_KEY, KEY]);
    // The same request, whatever the key.
    expect(sentBody(1)).toEqual(sentBody(0));
  });

  it.each([
    ['refused', REFUSED, { kind: 'unavailable', reason: 'key_refused', ownKeyFailure: 'refused' }],
    ['at its spending limit', () => TIER_CAP, { kind: 'budget_reached', ownKeyFailure: 'spend_limit' }],
    ['over its rate limit', RATE, { kind: 'unavailable', reason: 'rate_limit', ownKeyFailure: 'rate_limit' }],
  ] as const)("the own key %s in a calendar that may not use the platform's: the failure is the answer, and the platform's key is never used", async (_what, error, expected) => {
    const lib = await loadWithKeys();
    fails(error());

    await expect(lib.askStep(request(), NOW, ownAlone)).resolves.toEqual(expected);
    await expect(lib.askLanguage('ciao', plus(NOW, 11 * MINUTE), ownAlone)).resolves.toEqual(expected);
    expect(keysUsed().every((key) => key === OWN_KEY)).toBe(true);
  });

  it.each([
    ['a time-out', () => new Anthropic.APIConnectionTimeoutError(), 'timeout'],
    ['no connection', () => new Anthropic.APIConnectionError({ message: 'Connection error.' }), 'connection'],
    ['a 529', DOWN, 'overloaded'],
    ['a 500', () => apiError(500, { type: 'api_error', message: 'Internal server error' }), 'other'],
    ['an ordinary 400', () => apiError(400, { type: 'invalid_request_error', message: 'messages: at least one message is required' }), 'request_refused'],
  ] as const)("%s with the own key is no failure of the key: the platform's is not tried, and nothing is remembered", async (_what, error, reason) => {
    const lib = await loadWithKeys();
    fails(error());

    await expect(lib.askStep(request(), NOW, both)).resolves.toEqual({ kind: 'unavailable', reason });
    await expect(lib.askStep(request(), NOW, both)).resolves.toEqual({ kind: 'unavailable', reason });
    expect(keysUsed()).toEqual([OWN_KEY, OWN_KEY]);
  });

  it.each([
    ['is not in Parameter Store', () => ssm.on(GetParameterCommand).rejects(Object.assign(new Error('not there'), { name: 'ParameterNotFound' }))],
    ['cannot be read', () => ssm.on(GetParameterCommand).rejects(Object.assign(new Error('denied'), { name: 'AccessDeniedException' }))],
    ['is empty', () => ssm.on(GetParameterCommand).resolves({ Parameter: { Value: '' } })],
  ])("an own key that %s counts as refused: the platform's key answers, and the key is read again at the next request", async (_what, given) => {
    const lib = await loadWithKeys();
    given();
    answers();

    await expect(lib.askStep(request(), NOW, both)).resolves.toMatchObject({ kind: 'text', ownKeyFailure: 'refused' });
    await expect(lib.askStep(request(), NOW, ownAlone)).resolves.toEqual({ kind: 'unavailable', reason: 'key_refused', ownKeyFailure: 'refused' });
    expect(keysUsed()).toEqual([KEY]);
    expect(reads()).toHaveLength(2);
  });

  it('a deployment that names no place for the calendars’ keys is thrown, not answered', async () => {
    const lib = await load();
    answers();

    await expect(lib.askStep(request(), NOW, both)).rejects.toThrow('CALENDAR_KEYS_PATH');
    expect(create).not.toHaveBeenCalled();
  });

  it('an own key at its limit is skipped ten minutes, with no request and no read, then tried again', async () => {
    const lib = await loadWithKeys();
    create.mockRejectedValueOnce(TIER_CAP as never);
    answers();

    await lib.askStep(request(), NOW, both);
    await expect(lib.askStep(request(), plus(NOW, 10 * MINUTE - 1), both)).resolves.toMatchObject({ kind: 'text', ownKeyFailure: 'spend_limit' });
    expect(keysUsed()).toEqual([OWN_KEY, KEY, KEY]);

    const later = await lib.askStep(request(), plus(NOW, 10 * MINUTE), both);
    expect(later).not.toHaveProperty('ownKeyFailure');
    expect(keysUsed().at(-1)).toBe(OWN_KEY);
  });

  it("the limit of an own key is its own: the platform's key and another calendar's are still asked", async () => {
    const lib = await loadWithKeys();
    create.mockRejectedValueOnce(TIER_CAP as never);
    answers();
    await lib.askStep(request(), NOW, ownAlone);

    await expect(lib.askStep(request(), NOW)).resolves.toMatchObject({ kind: 'text' });
    await expect(lib.askStep(request(), NOW, { own: { calendarId: 'cal-other', setAt: SET_AT }, global: false })).resolves.toMatchObject({ kind: 'text' });
    expect(reads().map((read) => read.Name)).toEqual([`${PATH}/${CAL}`, `${PATH}/cal-other`]);
  });

  it("the limit of the platform's key is its own too: an own key is still asked, and after it the platform's is skipped", async () => {
    const lib = await loadWithKeys();
    fails(TIER_CAP);
    await expect(lib.askStep(request(), NOW)).resolves.toEqual({ kind: 'budget_reached' });
    create.mockReset();
    fails(RATE());

    await expect(lib.askStep(request(), NOW, both)).resolves.toEqual({ kind: 'budget_reached', ownKeyFailure: 'rate_limit' });
    expect(keysUsed()).toEqual([OWN_KEY]);
  });

  it('a refused own key is not tried again, whatever the time, until the calendar saves another', async () => {
    const lib = await loadWithKeys();
    create.mockRejectedValueOnce(REFUSED() as never);
    answers();

    await lib.askStep(request(), NOW, both);
    await expect(lib.askStep(request(), plus(NOW, 24 * 60 * MINUTE), both)).resolves.toMatchObject({ kind: 'text', ownKeyFailure: 'refused' });
    expect(keysUsed()).toEqual([OWN_KEY, KEY, KEY]);
    expect(reads()).toHaveLength(1);

    // Another key was saved: read and tried at once.
    ssm.on(GetParameterCommand).resolves({ Parameter: { Value: 'sk-ant-test-key-saved-after' } });
    const replaced = await lib.askStep(request(), plus(NOW, 24 * 60 * MINUTE), { own: { calendarId: CAL, setAt: '2026-11-22T08:00:00.000Z' }, global: true });
    expect(replaced).not.toHaveProperty('ownKeyFailure');
    expect(keysUsed().at(-1)).toBe('sk-ant-test-key-saved-after');
    expect(reads()).toHaveLength(2);
  });

  it('a rate limit of the own key is not remembered: the key is tried again at the next request', async () => {
    const lib = await loadWithKeys();
    create.mockRejectedValueOnce(RATE() as never);
    answers();

    await lib.askStep(request(), NOW, both);
    await expect(lib.askStep(request(), NOW, both)).resolves.not.toHaveProperty('ownKeyFailure');
    expect(keysUsed()).toEqual([OWN_KEY, KEY, OWN_KEY]);
  });

  it("when the own key failed and the time left holds no second request, the platform's key is left for later", async () => {
    const lib = await loadWithKeys();
    fails(RATE());
    const secondTry = vi.fn(() => false);

    await expect(lib.askStep(request(), NOW, { ...both, secondTry })).resolves.toEqual({ kind: 'second_key_left', ownKeyFailure: 'rate_limit' });
    expect(keysUsed()).toEqual([OWN_KEY]);
    expect(secondTry).toHaveBeenCalledTimes(1);
  });

  it('the time left is asked only after the own key failed, and a yes lets the second request go', async () => {
    const lib = await loadWithKeys();
    const secondTry = vi.fn(() => true);
    answers();
    await lib.askStep(request(), NOW, { ...both, secondTry });
    expect(secondTry).not.toHaveBeenCalled();

    create.mockRejectedValueOnce(RATE() as never);
    await expect(lib.askStep(request(), NOW, { ...both, secondTry })).resolves.toMatchObject({ kind: 'text', ownKeyFailure: 'rate_limit' });
    expect(secondTry).toHaveBeenCalledTimes(1);
    // Never for a calendar that may not use the platform's key.
    create.mockRejectedValueOnce(RATE() as never);
    await lib.askStep(request(), NOW, { ...ownAlone, secondTry });
    expect(secondTry).toHaveBeenCalledTimes(1);
  });

  it("the language question always tries the platform's key after an own key that failed, and names the failure", async () => {
    const lib = await loadWithKeys();
    create.mockRejectedValueOnce(REFUSED() as never);
    languageAnswer('{"language":"it"}');

    await expect(lib.askLanguage('ciao', NOW, { ...both, secondTry: () => false })).resolves.toMatchObject({ kind: 'language', language: 'it', ownKeyFailure: 'refused' });
    expect(keysUsed()).toEqual([OWN_KEY, KEY]);
  });

  it("each way an answer of the platform's key ends carries the own key's failure", async () => {
    const lib = await loadWithKeys(null);
    for (const [stop, kind] of [['tool_use', 'tool_requests'], ['max_tokens', 'cut_short'], ['refusal', 'refusal'], ['pause_turn', 'unavailable']] as const) {
      answers({ stop_reason: stop });
      await expect(lib.askStep(request(), NOW, both)).resolves.toMatchObject({ kind, ownKeyFailure: 'refused' });
    }
  });

  it('with neither key the request is not sent: answered as a key that is missing', async () => {
    const lib = await loadWithKeys();

    await expect(lib.askStep(request(), NOW, { own: null, global: false })).resolves.toEqual({ kind: 'unavailable', reason: 'key_missing' });
    expect(create).not.toHaveBeenCalled();
  });

  it('remembers a bounded number of calendars: one more empties the memory, which costs a read', async () => {
    const lib = await loadWithKeys();
    answers();
    const ask = (n: number) => lib.askStep(request(), NOW, { own: { calendarId: `cal-${n}`, setAt: SET_AT }, global: false });

    for (let n = 0; n < lib.OWN_KEYS_KEPT; n++) await ask(n);
    await ask(0);
    expect(reads()).toHaveLength(lib.OWN_KEYS_KEPT);

    await ask(lib.OWN_KEYS_KEPT);
    await ask(0);
    expect(reads()).toHaveLength(lib.OWN_KEYS_KEPT + 2);
  });
});

// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('the check of a key (6.3)', () => {
  const list = vi.spyOn(Anthropic.Models.prototype, 'list');
  const TYPED = 'sk-ant-test-key-a-person-typed-wxyz';
  const listedWith = () => (list.mock.contexts[0] as unknown as { _client: Anthropic })._client;

  beforeEach(() => {
    list.mockReset();
  });

  it('asks Anthropic for the first model of its list with the key given, once, in a short time and with no retry', async () => {
    const lib = await load();
    list.mockResolvedValue({ data: [] } as never);

    await expect(lib.checkKey(TYPED)).resolves.toBe('accepted');

    expect(list).toHaveBeenCalledTimes(1);
    expect(list.mock.calls[0]?.[0]).toEqual({ limit: 1 });
    expect(listedWith().apiKey).toBe(TYPED);
    expect(listedWith().baseURL).toBe('https://api.anthropic.com');
    expect(listedWith().timeout).toBe(lib.KEY_CHECK_TIMEOUT_MS);
    expect(listedWith().maxRetries).toBe(0);
    // No message is sent and Parameter Store is not asked: the check is not a paid request.
    expect(create).not.toHaveBeenCalled();
    expect(ssm.calls()).toHaveLength(0);
  });

  it('talks to the address of ANTHROPIC_BASE_URL when the local stack gives one, and needs no model', async () => {
    const lib = await load({ baseUrl: 'http://fake-claude:9230' });
    vi.stubEnv('ASSISTANT_MODEL', '');
    list.mockResolvedValue({ data: [] } as never);

    await expect(lib.checkKey(TYPED)).resolves.toBe('accepted');
    expect(listedWith().baseURL).toBe('http://fake-claude:9230');
  });

  it('a 401 is a refused key', async () => {
    const lib = await load();
    list.mockRejectedValue(apiError(401, { type: 'authentication_error', message: 'invalid x-api-key' }) as never);

    await expect(lib.checkKey(TYPED)).resolves.toBe('refused');
  });

  it.each([
    ['a time-out', () => new Anthropic.APIConnectionTimeoutError()],
    ['no connection', () => new Anthropic.APIConnectionError({ message: 'Connection error.' })],
    ['a 403', () => apiError(403, { type: 'permission_error', message: 'Your API key does not have permission to use the specified resource.' })],
    ['a 429', () => apiError(429, { type: 'rate_limit_error', message: 'This request would exceed your rate limit.' })],
    ['a 529', () => apiError(529, { type: 'overloaded_error', message: 'Overloaded' })],
    ['something that is not an error of the SDK', () => new TypeError('fetch failed')],
  ])('%s says nothing of the key: unknown, never thrown', async (_name, error) => {
    const lib = await load();
    list.mockRejectedValue(error() as never);

    await expect(lib.checkKey(TYPED)).resolves.toBe('unknown');
  });

  it('keeps nothing: each check asks Anthropic again, with its own key', async () => {
    const lib = await load();
    list.mockResolvedValue({ data: [] } as never);

    await lib.checkKey(TYPED);
    await lib.checkKey(`${TYPED}2`);

    expect(list).toHaveBeenCalledTimes(2);
    expect((list.mock.contexts[1] as unknown as { _client: Anthropic })._client.apiKey).toBe(`${TYPED}2`);
  });
});
