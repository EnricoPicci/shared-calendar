import { keyFailureMemoryMs, type OwnKeyFailure } from '../lib/anthropic';
import { startKeyAlert } from '../lib/lambdaInvoke';
import type { KeyAlertEvent } from '../lib/mailerEvent';
import type { Payer } from './payer';

// The start of the mail of a failing key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4): when a
// request to Claude shows that an Anthropic API key reached its spending limit, ran out of credit
// or is refused, the function `keyAlert` is started in the background, with the calendar whose key
// it is (none for the platform's key) and the reason, and nothing else. `keyAlert` starts the
// mailer, which the functions that ask Claude cannot start themselves. A rate limit starts
// nothing: it passes in a minute.

// What an answer of the door to Claude says of the keys it was asked with.
export type Asked = { kind: string; reason?: string; ownKeyFailure?: OwnKeyFailure };

/**
 * The keys an answer shows as failing, each with its reason: the payer's own key when it failed
 * for money or was refused, and the platform's key when it was asked and answered a spending
 * limit or a refusal of the key. The platform's key was asked when the payer has no key of its
 * own, or when the own key failed and the payer may use the platform's; a step whose second key
 * was left for later asked it nothing.
 */
export function failedKeys(answer: Asked, payer: Payer): KeyAlertEvent[] {
  const failed: KeyAlertEvent[] = [];
  const own = answer.ownKeyFailure;
  if (payer.calendarId !== null && (own === 'spend_limit' || own === 'refused')) failed.push({ calendarId: payer.calendarId, reason: own });
  const platformAsked = payer.keys.own === null ? payer.keys.global : own !== undefined && payer.keys.global && answer.kind !== 'second_key_left';
  if (platformAsked && answer.kind === 'budget_reached') failed.push({ calendarId: null, reason: 'spend_limit' });
  if (platformAsked && answer.kind === 'unavailable' && answer.reason === 'key_refused') failed.push({ calendarId: null, reason: 'refused' });
  return failed;
}

// When the container last started `keyAlert` for a key and a reason. A calendar's key is the one
// saved at `setAt`: a key saved since is another key.
const started = new Map<string, number>();
// The keys remembered at most: one more empties the memory, which only costs a start each.
export const ALERTS_KEPT = 200;

/**
 * Starts `keyAlert` for each key the answer shows as failing, once per key and reason in the time
 * a key's failure is remembered, ten minutes, for this container: a failure that lasts is met at
 * every message, and the mailer sends one mail a day. It answers `started` when a start was made,
 * `failed` when one was tried and failed, for the log line, and nothing when there was none to
 * make. It never throws: a start that fails never fails the person's request, and is tried again
 * at the next failure. Where the deployment names no KEY_ALERT_FUNCTION, at a stage of e-mail
 * that has no mailer, nothing is started.
 */
export async function alertFailedKeys(answer: Asked, payer: Payer, now: string): Promise<'started' | 'failed' | undefined> {
  if (!process.env.KEY_ALERT_FUNCTION) return undefined;
  const nowMs = Date.parse(now);
  const memoryMs = keyFailureMemoryMs();
  let outcome: 'started' | 'failed' | undefined;
  for (const event of failedKeys(answer, payer)) {
    const key = `${event.calendarId ?? 'GLOBAL'} ${event.calendarId === null ? '' : (payer.keys.own?.setAt ?? '')} ${event.reason}`;
    const last = started.get(key);
    if (last !== undefined && nowMs - last < memoryMs) continue;
    try {
      await startKeyAlert(event);
      if (started.size >= ALERTS_KEPT) started.clear();
      started.set(key, nowMs);
      outcome ??= 'started';
    } catch {
      outcome = 'failed';
    }
  }
  return outcome;
}
