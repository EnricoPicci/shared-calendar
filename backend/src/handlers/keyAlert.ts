import type { Context } from 'aws-lambda';
import { startMailer } from '../lib/lambdaInvoke';
import { log } from '../lib/logger';
import { KeyAlertEvent } from '../lib/mailerEvent';

/** What one run ends with: the outcome of the log line. */
export type KeyAlertResult = { outcome: 'started' | 'invalid_event' };

// The function between the assistant and the mailer (docs/CALENDAR_KEYS_ARCHITECTURE.md section
// 6.4). No route: the functions that ask Claude start it in the background when an Anthropic API
// key fails, and it starts the mailer with the one kind `key_alert`. It is there because a right
// to start the mailer is a right to start any of its kinds, and the function that reads free text
// must not hold it: what that function can cause through this one is the mail of a failing key
// and no other.
//
// The event is checked to be exactly a calendar's identifier, or none for the platform's key, and
// one of the two reasons: anything else starts nothing and is a logged failure, which a retry
// would not mend. It reads no table, no account and no key. A start of the mailer that fails is
// thrown, so that Lambda tries the run twice more. One log line a run: the calendar's identifier
// and the reason.
export const handler = async (event: unknown, context?: Pick<Context, 'awsRequestId'>): Promise<KeyAlertResult> => {
  const started = Date.now();
  const invocationId = context?.awsRequestId ?? 'unknown';
  const line = (level: 'info' | 'error', fields: Record<string, unknown>) => log(level, { requestId: invocationId, invocationId, kind: 'key_alert', ...fields, durationMs: Date.now() - started });

  const parsed = KeyAlertEvent.safeParse(event);
  if (!parsed.success) {
    line('error', { outcome: 'invalid_event' });
    return { outcome: 'invalid_event' };
  }
  const { calendarId, reason } = parsed.data;
  try {
    await startMailer({ kind: 'key_alert', calendarId, reason });
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error';
    line('error', { calendarId, reason, outcome: 'error', errorName: name });
    throw new Error(`The mail of a failing key was not started: ${name}`);
  }
  line('info', { calendarId, reason, outcome: 'started' });
  return { outcome: 'started' };
};
