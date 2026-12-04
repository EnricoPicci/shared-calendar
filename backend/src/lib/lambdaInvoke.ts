import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import type { ClosingEvent, DailyEvent, EraserEvent, InvitationEvent, KeyAlertEvent, KeyAlertMailEvent, MailerEvent } from './mailerEvent';

// The one door to Lambda's own API (docs/EMAIL_ARCHITECTURE.md section 6.1): a route starts the
// mailer in the background and answers at once, for a mail on demand or for the invitation of a
// person who has an account (docs/MULTI_CALENDAR_ARCHITECTURE.md section 5.1); the starter of the
// daily mail starts the mailer the same way, once for each calendar, and the mailer the eraser.
// The functions that ask Claude start `keyAlert` so when an Anthropic API key fails, and
// `keyAlert` the mailer (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4).

// Built once per container. LAMBDA_ENDPOINT points at `npm run local:lambda` on the local stack
// (docs/EMAIL_PLAN.md finding F3); in the cloud the template sets it to '' and the SDK default
// applies.
export const lambdaClient = new LambdaClient({ endpoint: process.env.LAMBDA_ENDPOINT || undefined });

// One event to one function, as an asynchronous invoke (`InvocationType: Event`): Lambda keeps the
// event, answers 202 at once, runs the function later and tries a failed run twice more. Anything
// but 202 is thrown. The function is named by a variable of the environment.
async function start(variable: 'MAILER_FUNCTION' | 'ERASER_FUNCTION' | 'KEY_ALERT_FUNCTION', who: string, event: object): Promise<void> {
  const functionName = process.env[variable];
  if (!functionName) throw new Error(`${variable} is not set`);
  const result = await lambdaClient.send(
    new InvokeCommand({ FunctionName: functionName, InvocationType: 'Event', Payload: new TextEncoder().encode(JSON.stringify(event)) }),
  );
  if (result.StatusCode !== 202) throw new Error(`Lambda answered ${String(result.StatusCode)} to the ${who}'s start`);
}

/**
 * Starts the mailer, named by MAILER_FUNCTION, with one event, in the background: a mail on
 * demand, an invitation, the daily mail of one calendar, the closing mail of a calendar being
 * deleted (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 2), or the mail of a failing key.
 */
export function startMailer(event: MailerEvent | InvitationEvent | DailyEvent | ClosingEvent | KeyAlertMailEvent): Promise<void> {
  return start('MAILER_FUNCTION', 'mailer', event);
}

/**
 * Starts the eraser, named by ERASER_FUNCTION, for one calendar being deleted, in the background
 * (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2, step 3). The mailer calls it once the closing
 * mail is sent.
 */
export function startEraser(event: EraserEvent): Promise<void> {
  return start('ERASER_FUNCTION', 'eraser', event);
}

/**
 * Starts `keyAlert`, named by KEY_ALERT_FUNCTION, for one Anthropic API key that failed, in the
 * background (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4). The functions that ask Claude call
 * it: they cannot start the mailer themselves.
 */
export function startKeyAlert(event: KeyAlertEvent): Promise<void> {
  return start('KEY_ALERT_FUNCTION', 'key alert', event);
}
