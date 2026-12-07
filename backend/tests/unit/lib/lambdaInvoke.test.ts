import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { startEraser, startKeyAlert, startMailer } from '../../../src/lib/lambdaInvoke';
import type { MailerEvent } from '../../../src/lib/mailerEvent';

// The mailer's start in the background (docs/EMAIL_ARCHITECTURE.md section 6.1).
const lambda = mockClient(LambdaClient);
const EVENT: MailerEvent = { kind: 'mine', calendarId: '01M6DMMJZ04FZ6M1H8QJ0C3BNA', sub: 'sub-alice', role: 'user', from: '2026-12-01', to: '2026-12-07', requestId: 'req-1' };

beforeEach(() => {
  lambda.reset();
  vi.stubEnv('MAILER_FUNCTION', 'shared-calendar-api-MailerFunction-abc');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('startMailer', () => {
  it('invokes the mailer named by MAILER_FUNCTION asynchronously, the event as JSON', async () => {
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });

    await startMailer(EVENT);

    const input = lambda.commandCalls(InvokeCommand)[0]!.args[0].input;
    expect(input.FunctionName).toBe('shared-calendar-api-MailerFunction-abc');
    expect(input.InvocationType).toBe('Event');
    expect(JSON.parse(new TextDecoder().decode(input.Payload as Uint8Array))).toEqual(EVENT);
  });

  it('starts the invitation of a person who has an account with its own event: the kind, the identifier, the request id', async () => {
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
    const invitation = { kind: 'invitation', sub: 'sub-alice', requestId: 'req-1' } as const;

    await startMailer(invitation);

    expect(JSON.parse(new TextDecoder().decode(lambda.commandCalls(InvokeCommand)[0]!.args[0].input.Payload as Uint8Array))).toEqual(invitation);
  });

  it('starts the closing mail of a calendar being deleted with its own event: the kind, the calendar, the request id', async () => {
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
    const closing = { kind: 'closing', calendarId: EVENT.calendarId, requestId: 'req-1' } as const;

    await startMailer(closing);

    expect(JSON.parse(new TextDecoder().decode(lambda.commandCalls(InvokeCommand)[0]!.args[0].input.Payload as Uint8Array))).toEqual(closing);
  });

  it('starts the daily mail of one calendar with its own event: the kind, the calendar, and the instant when one is given', async () => {
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
    const daily = { kind: 'daily', calendarId: EVENT.calendarId, now: '2026-12-01T06:00:00.000Z' } as const;

    await startMailer(daily);

    expect(JSON.parse(new TextDecoder().decode(lambda.commandCalls(InvokeCommand)[0]!.args[0].input.Payload as Uint8Array))).toEqual(daily);
  });

  it('throws when Lambda answers anything but 202', async () => {
    lambda.on(InvokeCommand).resolves({ StatusCode: 200 });
    await expect(startMailer(EVENT)).rejects.toThrow("Lambda answered 200 to the mailer's start");
  });

  it('throws, calling nothing, without MAILER_FUNCTION', async () => {
    vi.stubEnv('MAILER_FUNCTION', '');
    await expect(startMailer(EVENT)).rejects.toThrow('MAILER_FUNCTION is not set');
    expect(lambda.calls()).toHaveLength(0);
  });

  it('takes its endpoint from LAMBDA_ENDPOINT, and the default without it', async () => {
    vi.stubEnv('LAMBDA_ENDPOINT', 'http://host.docker.internal:3001');
    vi.resetModules();
    const local = await import('../../../src/lib/lambdaInvoke');
    expect(await local.lambdaClient.config.endpoint?.()).toMatchObject({ hostname: 'host.docker.internal', port: 3001 });
    vi.stubEnv('LAMBDA_ENDPOINT', '');
    vi.resetModules();
    const cloud = await import('../../../src/lib/lambdaInvoke');
    expect(cloud.lambdaClient.config.endpoint).toBeUndefined();
  });
});

// The eraser's start, by the mailer (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2).
describe('startEraser', () => {
  const ERASE = { calendarId: EVENT.calendarId, requestId: 'req-1' };

  it('invokes the eraser named by ERASER_FUNCTION asynchronously, the calendar and the request id as JSON', async () => {
    vi.stubEnv('ERASER_FUNCTION', 'shared-calendar-api-EraserFunction-abc');
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });

    await startEraser(ERASE);

    const input = lambda.commandCalls(InvokeCommand)[0]!.args[0].input;
    expect(input.FunctionName).toBe('shared-calendar-api-EraserFunction-abc');
    expect(input.InvocationType).toBe('Event');
    expect(JSON.parse(new TextDecoder().decode(input.Payload as Uint8Array))).toEqual(ERASE);
  });

  it('throws when Lambda answers anything but 202, and, calling nothing, without ERASER_FUNCTION', async () => {
    await expect(startEraser(ERASE)).rejects.toThrow('ERASER_FUNCTION is not set');
    expect(lambda.calls()).toHaveLength(0);
    vi.stubEnv('ERASER_FUNCTION', 'shared-calendar-api-EraserFunction-abc');
    lambda.on(InvokeCommand).resolves({ StatusCode: 500 });
    await expect(startEraser(ERASE)).rejects.toThrow("Lambda answered 500 to the eraser's start");
  });
});

// The start of the mail of a failing key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4).
describe('startKeyAlert', () => {
  const ALERT = { calendarId: EVENT.calendarId, reason: 'spend_limit' } as const;

  it('invokes the function named by KEY_ALERT_FUNCTION asynchronously, the calendar and the reason as JSON', async () => {
    vi.stubEnv('KEY_ALERT_FUNCTION', 'shared-calendar-api-KeyAlertFunction-abc');
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });

    await startKeyAlert(ALERT);

    const input = lambda.commandCalls(InvokeCommand)[0]!.args[0].input;
    expect(input.FunctionName).toBe('shared-calendar-api-KeyAlertFunction-abc');
    expect(input.InvocationType).toBe('Event');
    expect(JSON.parse(new TextDecoder().decode(input.Payload as Uint8Array))).toEqual(ALERT);
  });

  it('throws when Lambda answers anything but 202, and, calling nothing, without KEY_ALERT_FUNCTION', async () => {
    await expect(startKeyAlert(ALERT)).rejects.toThrow('KEY_ALERT_FUNCTION is not set');
    expect(lambda.calls()).toHaveLength(0);
    vi.stubEnv('KEY_ALERT_FUNCTION', 'shared-calendar-api-KeyAlertFunction-abc');
    lambda.on(InvokeCommand).resolves({ StatusCode: 500 });
    await expect(startKeyAlert(ALERT)).rejects.toThrow("Lambda answered 500 to the key alert's start");
  });

  it('the mailer is started for the mail of a failing key with its own event: the kind, the calendar or none, the reason', async () => {
    lambda.on(InvokeCommand).resolves({ StatusCode: 202 });
    const mail = { kind: 'key_alert', calendarId: null, reason: 'refused' } as const;
    await startMailer(mail);
    expect(JSON.parse(new TextDecoder().decode(lambda.commandCalls(InvokeCommand)[0]!.args[0].input.Payload as Uint8Array))).toEqual(mail);
  });
});
