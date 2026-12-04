import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { handler } from '../../../src/handlers/keyAlert';

// The function between the assistant and the mailer (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4).
const lambda = mockClient(LambdaClient);
const CALENDAR_ID = '01M6DMMJZ04FZ6M1H8QJ0C3BNA';
const MAILER = 'shared-calendar-api-MailerFunction-abc';

let output: string[];
const logLines = () => output.map((line) => JSON.parse(line) as Record<string, unknown>);
const starts = () => lambda.commandCalls(InvokeCommand).map((c) => [c.args[0].input.FunctionName, c.args[0].input.InvocationType, JSON.parse(new TextDecoder().decode(c.args[0].input.Payload as Uint8Array))]);

beforeEach(() => {
  lambda.reset();
  lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
  vi.stubEnv('MAILER_FUNCTION', MAILER);
  output = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('keyAlert handler', () => {
  it("a calendar's key and a reason: the mailer is started in the background with the kind key_alert, and one line says so", async () => {
    await expect(handler({ calendarId: CALENDAR_ID, reason: 'spend_limit' }, { awsRequestId: 'inv-1' })).resolves.toEqual({ outcome: 'started' });
    expect(starts()).toEqual([[MAILER, 'Event', { kind: 'key_alert', calendarId: CALENDAR_ID, reason: 'spend_limit' }]]);
    expect(logLines()).toEqual([expect.objectContaining({ level: 'info', requestId: 'inv-1', invocationId: 'inv-1', kind: 'key_alert', calendarId: CALENDAR_ID, reason: 'spend_limit', outcome: 'started' })]);
  });

  it("the platform's key: no calendar", async () => {
    await expect(handler({ calendarId: null, reason: 'refused' })).resolves.toEqual({ outcome: 'started' });
    expect(starts()).toEqual([[MAILER, 'Event', { kind: 'key_alert', calendarId: null, reason: 'refused' }]]);
    expect(logLines()[0]).toMatchObject({ requestId: 'unknown', calendarId: null, reason: 'refused' });
  });

  it('an event of any other shape starts nothing, the event of another kind of mail included, and nothing of it is logged', async () => {
    for (const event of [
      { kind: 'closing', calendarId: CALENDAR_ID, requestId: 'req-1' },
      { kind: 'invitation', sub: 'sub-alice', requestId: 'req-1' },
      { kind: 'calendar', calendarId: CALENDAR_ID, sub: 'sub-admin', role: 'admin', from: '2026-12-01', to: '2026-12-07', requestId: 'req-1' },
      { kind: 'key_alert', calendarId: CALENDAR_ID, reason: 'refused' },
      { calendarId: CALENDAR_ID, reason: 'rate_limit' },
      { calendarId: 'studio', reason: 'refused' },
      { calendarId: CALENDAR_ID, reason: 'refused', text: 'a secret sentence' },
      { reason: 'refused' },
      null,
      'refused',
    ]) {
      await expect(handler(event)).resolves.toEqual({ outcome: 'invalid_event' });
    }
    expect(starts()).toEqual([]);
    expect(logLines()).toHaveLength(10);
    for (const line of logLines()) expect(line).toMatchObject({ level: 'error', kind: 'key_alert', outcome: 'invalid_event' });
    for (const secret of ['a secret sentence', 'sub-alice', 'studio']) expect(output.join('')).not.toContain(secret);
  });

  it('a start that fails is thrown, with the name of the failure alone, so that Lambda tries again', async () => {
    lambda.on(InvokeCommand).rejects(Object.assign(new Error('the mailer of somebody@example.com'), { name: 'TooManyRequestsException' }));
    await expect(handler({ calendarId: CALENDAR_ID, reason: 'refused' })).rejects.toThrow('The mail of a failing key was not started: TooManyRequestsException');
    expect(logLines()).toEqual([expect.objectContaining({ level: 'error', calendarId: CALENDAR_ID, reason: 'refused', outcome: 'error', errorName: 'TooManyRequestsException' })]);
    expect(output.join('')).not.toContain('example.com');
  });
});
