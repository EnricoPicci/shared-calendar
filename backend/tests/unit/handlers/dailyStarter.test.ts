import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import { calendarItem, logCapture } from './personFixtures';

type Handler = typeof import('../../../src/handlers/dailyStarter').handler;
let handler: Handler;

// The starter of the daily mail (docs/EMAIL_ARCHITECTURE.md section 6.2): the hourly timer's
// event, the calendars read in one list, and the mailer started once for each calendar that is
// active. Three calendars: two active and one being deleted.
const ddb = mockClient(DynamoDBDocumentClient);
const lambda = mockClient(LambdaClient);
const log = logCapture();

const A = '01M6DMBE008N3QKX5R2D7W9VT4';
const B = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const GOING = '01M70NR5E0Q7R2C9T5XH3KD8MV';
const MAILER = 'shared-calendar-api-MailerFunction-abc';
const TIMER = { kind: 'daily' };
const NOW = '2026-11-16T06:00:00.000Z';

const calendars = (...items: Record<string, unknown>[]) => void ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CALENDARS' } }).resolves({ Items: items });
const starts = () => lambda.commandCalls(InvokeCommand).map((call) => [call.args[0].input.FunctionName, call.args[0].input.InvocationType, JSON.parse(new TextDecoder().decode(call.args[0].input.Payload as Uint8Array))]);
const started = () => starts().map(([, , event]) => (event as { calendarId: string }).calendarId).sort();
// As many active calendars as asked, each with an identifier of its own.
const many = (count: number) => Array.from({ length: count }, (_, i) => calendarItem(`01M6DMBE008N3QKX5R2D7W${String(i).padStart(4, '0')}`, `Studio ${i}`, `sub-${i}`));

beforeEach(async () => {
  ddb.reset();
  lambda.reset();
  ddb.on(QueryCommand).resolves({ Items: [] });
  calendars(calendarItem(A, 'Ambulatorio Ada', 'sub-ada'), calendarItem(B, 'Sala Bruno', 'sub-bea'), calendarItem(GOING, 'Piscina', 'sub-carl', 'deleting'));
  lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
  vi.stubEnv('CALENDAR_TABLE', 'calendar-test');
  vi.stubEnv('CALENDAR_TIME_ZONE', 'Europe/Rome');
  vi.stubEnv('MAILER_FUNCTION', MAILER);
  log.start();
  vi.resetModules();
  handler = (await import('../../../src/handlers/dailyStarter')).handler;
});

afterEach(() => {
  // Whatever the outcome, no log line holds a calendar's name or its identifier.
  for (const word of ['Ambulatorio', 'Sala', 'Piscina', 'Studio', A, B, GOING]) expect(log.text()).not.toContain(word);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('dailyStarter handler', () => {
  it('starts the mailer in the background once for each active calendar, with the kind and the calendar; a calendar being deleted is not started', async () => {
    await expect(handler(TIMER, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'started', calendarCount: 3, startedCount: 2, failedCount: 0 });

    expect(starts()).toHaveLength(2);
    expect(starts()).toEqual(
      expect.arrayContaining([
        [MAILER, 'Event', { kind: 'daily', calendarId: A }],
        [MAILER, 'Event', { kind: 'daily', calendarId: B }],
      ]),
    );
    // One read, of the list of the calendars, and no write.
    expect(ddb.calls()).toHaveLength(1);
    expect(ddb.commandCalls(QueryCommand)[0]!.args[0].input.ExpressionAttributeValues).toMatchObject({ ':pk': 'CALENDARS' });
  });

  it('writes one log line: the count of calendars, started and failed', async () => {
    await handler(TIMER, { awsRequestId: 'inv-1' });
    expect(log.lines()).toEqual([
      { timestamp: expect.any(String), level: 'info', requestId: 'inv-1', invocationId: 'inv-1', kind: 'daily_start', outcome: 'started', calendarCount: 3, startedCount: 2, failedCount: 0, durationMs: expect.any(Number) },
    ]);
  });

  it('no calendar at all: nothing started, the one line', async () => {
    calendars();
    await expect(handler(TIMER)).resolves.toEqual({ outcome: 'started', calendarCount: 0, startedCount: 0, failedCount: 0 });
    expect(starts()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'info', requestId: 'unknown', outcome: 'started', calendarCount: 0 })]);
  });

  it('many calendars: each is started once, and never more than ten starts wait at the same time', async () => {
    calendars(...many(57));
    let waiting = 0;
    let most = 0;
    lambda.on(InvokeCommand).callsFake(async () => {
      most = Math.max(most, ++waiting);
      await new Promise((resolve) => setTimeout(resolve, 1));
      waiting -= 1;
      return { StatusCode: 202 };
    });

    await expect(handler(TIMER)).resolves.toEqual({ outcome: 'started', calendarCount: 57, startedCount: 57, failedCount: 0 });

    expect(new Set(started()).size).toBe(57);
    expect(starts()).toHaveLength(57);
    expect(most).toBe(10);
  });

  it('a start that fails is counted and the others go on; the run throws at its end, for Lambda\'s retries and the alarm, and the line names the failures only', async () => {
    calendars(...many(12));
    let count = 0;
    lambda.on(InvokeCommand).callsFake(() => {
      count += 1;
      if (count === 3) throw Object.assign(new Error('Rate exceeded for 01M6'), { name: 'TooManyRequestsException' });
      if (count === 5) return { StatusCode: 500 };
      return { StatusCode: 202 };
    });

    await expect(handler(TIMER, { awsRequestId: 'inv-1' })).rejects.toThrow(new Error('The daily mail was not started for 2 of 12 calendars'));

    expect(starts()).toHaveLength(12);
    expect(new Set(started()).size).toBe(12);
    expect(log.lines()).toEqual([
      expect.objectContaining({ level: 'error', kind: 'daily_start', outcome: 'error', calendarCount: 12, startedCount: 10, failedCount: 2, reasons: ['Error', 'TooManyRequestsException'] }),
    ]);
    expect(log.text()).not.toContain('Rate exceeded');
  });

  it('a failure that is no object is counted too, by the name Error', async () => {
    lambda.on(InvokeCommand).callsFake(() => Promise.reject(null));
    await expect(handler(TIMER)).rejects.toThrow('The daily mail was not started for 2 of 2 calendars');
    expect(log.lines()[0]).toMatchObject({ failedCount: 2, startedCount: 0, reasons: ['Error'] });
  });

  it("the calendars cannot be read: thrown at once with the error's name, one line, nothing started", async () => {
    ddb.on(QueryCommand, { ExpressionAttributeValues: { ':pk': 'CALENDARS' } }).rejects(Object.assign(new Error('down'), { name: 'ProvisionedThroughputExceededException' }));
    await expect(handler(TIMER)).rejects.toThrow(new Error('The daily mail was not started: ProvisionedThroughputExceededException'));
    expect(starts()).toEqual([]);
    expect(log.lines()).toEqual([expect.objectContaining({ level: 'error', kind: 'daily_start', outcome: 'error', reason: 'ProvisionedThroughputExceededException' })]);
  });

  it('with now, where MAIL_ALLOW_NOW is true, every start carries it', async () => {
    vi.stubEnv('MAIL_ALLOW_NOW', 'true');
    await expect(handler({ kind: 'daily', now: NOW })).resolves.toMatchObject({ outcome: 'started', startedCount: 2 });
    expect(starts().map(([, , event]) => event)).toEqual(expect.arrayContaining([{ kind: 'daily', calendarId: A, now: NOW }, { kind: 'daily', calendarId: B, now: NOW }]));
  });

  it('an event with now is refused without MAIL_ALLOW_NOW, and one that is not the timer\'s always: nothing read, nothing started, no retry', async () => {
    await expect(handler({ kind: 'daily', now: NOW })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ kind: 'daily', calendarId: A })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler({ kind: 'daily', now: 'tomorrow' })).resolves.toEqual({ outcome: 'invalid_event' });
    await expect(handler('daily')).resolves.toEqual({ outcome: 'invalid_event' });
    expect(ddb.calls()).toHaveLength(0);
    expect(starts()).toEqual([]);
    expect(log.lines().map((l) => [l.level, l.outcome, l.problems])).toEqual([
      ['error', 'invalid_event', ['now']],
      ['error', 'invalid_event', ['calendarId']],
      ['error', 'invalid_event', ['now']],
      ['error', 'invalid_event', ['(root)']],
    ]);
  });
});
