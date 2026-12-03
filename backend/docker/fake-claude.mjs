// The fake Claude of the local stack (docs/ARCHITECTURE.md section 8): a stand-in for Anthropic's
// Messages API, so that the journeys run without an Anthropic account and always get the same
// answers. Plain Node, no dependency. It answers POST /v1/messages and GET /v1/models, the check
// of a key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 13). It never calls anything.
//
// The key it is called with decides first, by its last word, so that a journey can give a
// calendar a key that fails in one known way (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.1):
//   …refused      401 on both addresses, as Anthropic answers a key it does not know
//   …unreachable  529 on both addresses
//   …spendlimit   the list of models, and 429 with the code of a spending limit on a message
//   …nocredit     the list of models, and the 400 of an account with no credit left on a message
//   …ratelimit    the list of models, and an ordinary 429 on a message
//   …down         the list of models, and 529 on a message: Anthropic's trouble, not the key's
// Any other key gets the list of models, and on a message the scripted answer.
//
// What it answers is data, not code: the file of scripted answers that the journeys own
// (backend/tests/integration/fake-claude/answers.json), read again at every request, so a change
// to it needs no restart. The file has four parts:
//   answers    named answers, each a status and a body as Anthropic would send them
//   messages   the exact text of a message of the person -> the steps of the exchange it starts,
//              one per request to Claude; the last one is given again if more requests come
//   language   the same for the language question, and the answer for a text nobody scripted
//   otherwise  the name of the answer for a message nobody scripted
// A step is the name of an answer, or { "once": name, "then": name }: the first answer the first
// time a request is made, the second when the very same request comes again. That is an outage
// that passes: the application asks again with nothing changed. It is the one thing the fake
// remembers between two requests, and it forgets it as soon as "then" is given.
//
// Seven marks an answer can hold, each replaced from the request it answers:
//   {{key-end}}           in a text: the last four characters of the key the request came with,
//                         which is what the application itself shows of a calendar's key, so that
//                         a journey can read which key a request was asked with.
//   {{application-line}}  in a text: the last line of the application in the request (the entry
//                         of role "system" that follows a message of the person), so that a
//                         journey can read what Claude was told about the time and the language.
//   {{date+N}}            anywhere, so in the input of a tool request too: the date N days after
//                         the date that line states, as YYYY-MM-DD. The fake knows no time zone
//                         and reads no clock: like the real Claude, it works a date out from the
//                         line the application wrote, so a journey and the fake always agree on
//                         what "today" is.
//   {{last-tool-result}}  in a text: the content of the last result of a tool in the request, so
//                         that a journey can read what Claude was given of the calendar.
//   {{appointment-id-N}}  anywhere, so in the input of a tool request too: the id of the Nth
//                         appointment (1 is the first) in the last result of a tool in the request,
//                         when that result is a list of appointments. An appointment's id is made
//                         by the server and cannot be scripted: like the real Claude, the fake
//                         takes it from the list it was just given.
//   {{saturday+N}}        anywhere: the first Saturday on or after the date N days after that
//                         date. A journey that changes the hours of a whole day needs a day that
//                         holds nothing but its own hours, and the other journeys of the local
//                         stack leave weekly patterns on the working days.
//   {{id:LIST:NAME}}      anywhere, so in the input of a tool request too: the id of the item
//                         whose name, or whose type's name, is NAME in the list LIST ("types",
//                         "patterns", "users") of the latest result of a tool in the request
//                         that holds one; of a User, the "userId". The ids of a type, of a weekly
//                         pattern and of a person are made by the server too: the fake reads the
//                         list first, as the real Claude does, and finds the journey's own type,
//                         pattern or User in it by the name the journey gave.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const PORT = 9230;
const ANSWERS_FILE = process.env.ANSWERS_FILE ?? '/answers/answers.json';

// The text of a message of the person, or null for an entry that is not one: an answer of Claude,
// a line of the application, or a message that only carries the results of tools.
function personText(entry) {
  if (entry?.role !== 'user') return null;
  if (typeof entry.content === 'string') return entry.content.trim();
  const texts = (Array.isArray(entry.content) ? entry.content : []).filter((block) => block?.type === 'text').map((block) => block.text);
  return texts.length > 0 ? texts.join('').trim() : null;
}

// Which named answer a request gets, and what kind of request it was (for the log line).
function choose(request, script) {
  const entries = Array.isArray(request.messages) ? request.messages : [];
  let last = -1;
  entries.forEach((entry, index) => {
    if (personText(entry) !== null) last = index;
  });
  const text = last < 0 ? '' : personText(entries[last]);

  // The language question is the one request that asks for an answer in a fixed format.
  if (request.output_config?.format) {
    return { kind: 'language', name: script.language?.texts?.[text] ?? script.language?.otherwise };
  }

  // An exact text, not a marker inside one: a journey's sentence then cannot pick another
  // journey's answers by accident, and what a journey sends is what the file shows.
  const steps = script.messages?.[text];
  if (!Array.isArray(steps) || steps.length === 0) return { kind: 'not scripted', name: script.otherwise };
  // The step is counted from the conversation itself: one answer of Claude after the person's
  // message means the second step is asked for. The fake keeps nothing between two requests.
  const answered = entries.slice(last + 1).filter((entry) => entry?.role === 'assistant').length;
  return { kind: `step ${answered + 1}`, name: onceThen(steps[Math.min(answered, steps.length - 1)], request) };
}

// The requests that were given the "once" answer of a step and have not come again yet.
const givenOnce = new Set();

// The name a step gives this request: its own when it is a name, else "once" the first time this
// exact request is seen and "then" the second.
function onceThen(step, request) {
  if (typeof step === 'string' || typeof step?.once !== 'string' || typeof step?.then !== 'string') return step;
  const key = createHash('sha256').update(JSON.stringify([request.system, request.messages])).digest('hex');
  if (givenOnce.delete(key)) return step.then;
  givenOnce.add(key);
  return step.once;
}

const LINE_MARK = '{{application-line}}';
const RESULT_MARK = '{{last-tool-result}}';
const KEY_END_MARK = '{{key-end}}';
const DATE_MARK = /\{\{date\+(\d+)\}\}/g;
const SATURDAY_MARK = /\{\{saturday\+(\d+)\}\}/g;
const APPOINTMENT_MARK = /\{\{appointment-id-(\d+)\}\}/g;
const ID_MARK = /\{\{id:([a-z]+):([^}]+)\}\}/g;

// The last line of the application in the request, or null.
function applicationLine(request) {
  const lines = (Array.isArray(request.messages) ? request.messages : []).filter((entry) => entry?.role === 'system' && typeof entry.content === 'string');
  return lines.length > 0 ? lines[lines.length - 1].content : null;
}

// The first Saturday on or after the date `days` after a date.
function saturdayAfter(date, days) {
  let day = daysAfter(date, days);
  while (new Date(`${day}T00:00:00Z`).getUTCDay() !== 6) day = daysAfter(day, 1);
  return day;
}

// The content of every result of a tool in the request, as text, in the order given.
function toolResults(request) {
  return (Array.isArray(request.messages) ? request.messages : [])
    .flatMap((entry) => (entry?.role === 'user' && Array.isArray(entry.content) ? entry.content : []))
    .filter((block) => block?.type === 'tool_result')
    .map(({ content }) => (typeof content === 'string' ? content : JSON.stringify(content)));
}

// The content of the last result of a tool in the request, as text, or null.
function lastToolResult(request) {
  return toolResults(request).at(-1) ?? null;
}

// The id of the item whose name, or whose type's name, is `name` in the list `list` of a result of
// a tool in the request, the latest result that holds such an item; null when none does. A User
// has a `userId` where a type and a pattern have an `id`.
function idInList(request, list, name) {
  for (const result of toolResults(request).reverse()) {
    try {
      const items = JSON.parse(result)?.[list];
      const found = Array.isArray(items) ? items.find((item) => item?.name === name || item?.type === name) : null;
      const id = found?.id ?? found?.userId;
      if (typeof id === 'string') return id;
    } catch {
      // A result that is not JSON holds no list.
    }
  }
  return null;
}

// The id of the appointment at `position` (from 1) in the last result of a tool in the request, or
// null when that result is not a list of appointments or is shorter.
function appointmentId(request, position) {
  try {
    const id = JSON.parse(lastToolResult(request) ?? 'null')?.appointments?.[position - 1]?.id;
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

// The date `days` after a date written YYYY-MM-DD. Plain calendar arithmetic: no time zone is involved.
function daysAfter(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// Every string of a value, however deep, passed through `change`.
function mapStrings(value, change) {
  if (typeof value === 'string') return change(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, change));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, change)]));
  return value;
}

// The answer's body with its marks replaced; a body without content (an error) is given as it is.
function withMarks(body, request, key) {
  if (!Array.isArray(body?.content)) return body;
  const line = applicationLine(request);
  const today = line?.match(/\((\d{4}-\d{2}-\d{2})\)/)?.[1];
  const dated = mapStrings(body.content, (text) =>
    text
      .replace(DATE_MARK, (mark, days) => (today ? daysAfter(today, Number(days)) : mark))
      .replace(SATURDAY_MARK, (mark, days) => (today ? saturdayAfter(today, Number(days)) : mark))
      .replace(APPOINTMENT_MARK, (mark, position) => appointmentId(request, Number(position)) ?? mark)
      .replace(ID_MARK, (mark, list, name) => idInList(request, list, name) ?? mark),
  );
  const inText = (text) =>
    text
      .split(LINE_MARK)
      .join(line ?? '(no line of the application in the request)')
      .split(RESULT_MARK)
      .join(lastToolResult(request) ?? '(no result of a tool in the request)')
      .split(KEY_END_MARK)
      .join(key.slice(-4));
  return { ...body, content: dated.map((block) => (block?.type === 'text' ? { ...block, text: inText(block.text) } : block)) };
}

const failure = (status, type, message) => ({ status, body: { type: 'error', error: { type, message }, request_id: 'req_fake' } });

// The key a request is called with: the SDK sends it as a bearer token in the header
// `authorization`, a plain call may send it in `x-api-key`. Empty when it carries neither.
const keyOf = (headers) => String(headers['x-api-key'] ?? '') || String(headers.authorization ?? '').replace(/^Bearer\s+/i, '');

// The check of a key: the list of models, by the last word of the key.
function modelsFor(key) {
  if (key.endsWith('refused')) return { kind: 'models', name: 'refused', ...failure(401, 'authentication_error', 'invalid x-api-key') };
  if (key.endsWith('unreachable')) return { kind: 'models', name: 'unreachable', ...failure(529, 'overloaded_error', 'Overloaded') };
  const model = { type: 'model', id: 'claude-fake', display_name: 'The fake Claude', created_at: '2026-01-01T00:00:00Z' };
  return { kind: 'models', name: 'accepted', status: 200, body: { data: [model], has_more: false, first_id: model.id, last_id: model.id } };
}

// A message asked with a key that fails by its last word, or null for a key that does not.
// The bodies are those Anthropic sends: the code of a spending limit in `details`, and for an
// account with no credit a message that starts as the real one does.
function failingKey(key) {
  const failed = (name, status, type, message, details) => ({ kind: 'key', name, status, body: { type: 'error', error: { type, message, ...(details && { details }) }, request_id: 'req_fake' } });
  if (key.endsWith('refused')) return failed('refused', 401, 'authentication_error', 'invalid x-api-key');
  if (key.endsWith('unreachable')) return failed('unreachable', 529, 'overloaded_error', 'Overloaded');
  if (key.endsWith('spendlimit')) return failed('spend limit', 429, 'rate_limit_error', 'You have reached your API usage limits.', { error_code: 'enforced_spend_limit_reached' });
  if (key.endsWith('nocredit')) return failed('no credit', 400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.');
  if (key.endsWith('down')) return failed('down', 529, 'overloaded_error', 'Overloaded');
  if (key.endsWith('ratelimit')) return failed('rate limit', 429, 'rate_limit_error', "This request would exceed your organization's rate limit of requests per minute.");
  return null;
}

function answerTo(method, url, raw, key) {
  if (method === 'GET' && url.split('?')[0] === '/v1/models') return modelsFor(key);
  if (method === 'POST' && url === '/v1/messages' && failingKey(key)) return failingKey(key);
  if (method !== 'POST' || url !== '/v1/messages') return { kind: 'unknown address', ...failure(404, 'not_found_error', 'The fake Claude answers POST /v1/messages and GET /v1/models only.') };
  let request;
  try {
    request = JSON.parse(raw);
  } catch {
    return { kind: 'not JSON', ...failure(400, 'invalid_request_error', 'The request body is not valid JSON.') };
  }
  let script;
  try {
    script = JSON.parse(readFileSync(ANSWERS_FILE, 'utf8'));
  } catch {
    return { kind: 'answers file unreadable', ...failure(500, 'api_error', `The fake Claude cannot read ${ANSWERS_FILE} as JSON.`) };
  }
  const { kind, name } = choose(request ?? {}, script);
  const answer = script.answers?.[name];
  if (typeof answer?.status !== 'number' || answer.body === undefined) {
    return { kind, name, ...failure(500, 'api_error', `The fake Claude has no answer named "${name}" in ${ANSWERS_FILE}.`) };
  }
  return { kind, name, status: answer.status, body: withMarks(answer.body, request ?? {}, key) };
}

const server = createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const { kind, name, status, body } = answerTo(req.method, req.url, Buffer.concat(chunks).toString('utf8'), keyOf(req.headers));
    res.writeHead(status, { 'content-type': 'application/json', 'request-id': 'req_fake' });
    res.end(JSON.stringify(body));
    // One line per request, never the body or the key: the method, the address, the status, and which answer.
    console.log(`${new Date().toISOString()} ${req.method} ${req.url} ${status} ${kind}${name ? ` -> ${name}` : ''}`);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`fake Claude listening on ${PORT}, answers from ${ANSWERS_FILE}`));
// As the container's first process Node ignores the stop signal unless told otherwise.
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
