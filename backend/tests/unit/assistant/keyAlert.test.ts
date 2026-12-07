import type { Payer } from '../../../src/assistant/payer';

// The start of the mail of a failing key (docs/CALENDAR_KEYS_ARCHITECTURE.md section 6.4). The
// start itself and the door to Claude are replaced; the memory is the container's, so each test
// loads a fresh copy.
const invoke = vi.hoisted(() => ({ startKeyAlert: vi.fn() }));
const claude = vi.hoisted(() => ({ keyFailureMemoryMs: vi.fn() }));
vi.mock('../../../src/lib/lambdaInvoke', () => invoke);
vi.mock('../../../src/lib/anthropic', () => claude);

type KeyAlert = typeof import('../../../src/assistant/keyAlert');
let keyAlert: KeyAlert;

const NOW = '2026-12-04T10:00:00.000Z';
const later = (minutes: number) => new Date(Date.parse(NOW) + minutes * 60_000).toISOString();
const SET_AT = '2026-03-01T00:00:00.000Z';
// The four payers: an own key with and without the platform's, the platform's alone, a super-user.
const OWN_AND_PLATFORM: Payer = { calendarId: 'cal-a', keys: { own: { calendarId: 'cal-a', setAt: SET_AT }, global: true } };
const OWN_ALONE: Payer = { calendarId: 'cal-a', keys: { own: { calendarId: 'cal-a', setAt: SET_AT }, global: false } };
const PLATFORM_ALONE: Payer = { calendarId: 'cal-b', keys: { own: null, global: true } };
const SUPERUSER: Payer = { calendarId: null, keys: { own: null, global: true } };
const OWN_SPENT = { calendarId: 'cal-a', reason: 'spend_limit' };
const OWN_REFUSED = { calendarId: 'cal-a', reason: 'refused' };
const PLATFORM_SPENT = { calendarId: null, reason: 'spend_limit' };
const PLATFORM_REFUSED = { calendarId: null, reason: 'refused' };

beforeEach(async () => {
  vi.stubEnv('KEY_ALERT_FUNCTION', 'KeyAlertFunction');
  invoke.startKeyAlert.mockReset().mockResolvedValue(undefined);
  claude.keyFailureMemoryMs.mockReset().mockReturnValue(600_000);
  vi.resetModules();
  keyAlert = await import('../../../src/assistant/keyAlert');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('failedKeys: which keys an answer shows as failing', () => {
  it.each([
    ['an answer of the own key', { kind: 'text' }, OWN_AND_PLATFORM, []],
    ["the own key at its limit, the platform's answered", { kind: 'text', ownKeyFailure: 'spend_limit' }, OWN_AND_PLATFORM, [OWN_SPENT]],
    ["the own key refused, the platform's answered", { kind: 'tool_requests', ownKeyFailure: 'refused' }, OWN_AND_PLATFORM, [OWN_REFUSED]],
    ["the own key over its rate limit, the platform's answered", { kind: 'text', ownKeyFailure: 'rate_limit' }, OWN_AND_PLATFORM, []],
    ["the own key at its limit, the platform's not allowed", { kind: 'budget_reached', ownKeyFailure: 'spend_limit' }, OWN_ALONE, [OWN_SPENT]],
    ["the own key refused, the platform's not allowed", { kind: 'unavailable', reason: 'key_refused', ownKeyFailure: 'refused' }, OWN_ALONE, [OWN_REFUSED]],
    ["the own key over its rate limit, the platform's not allowed", { kind: 'unavailable', reason: 'rate_limit', ownKeyFailure: 'rate_limit' }, OWN_ALONE, []],
    ["both at their limit", { kind: 'budget_reached', ownKeyFailure: 'spend_limit' }, OWN_AND_PLATFORM, [OWN_SPENT, PLATFORM_SPENT]],
    ["the own key refused and the platform's at its limit", { kind: 'budget_reached', ownKeyFailure: 'refused' }, OWN_AND_PLATFORM, [OWN_REFUSED, PLATFORM_SPENT]],
    ["the own key over its rate limit and the platform's refused", { kind: 'unavailable', reason: 'key_refused', ownKeyFailure: 'rate_limit' }, OWN_AND_PLATFORM, [PLATFORM_REFUSED]],
    ["the own key failed and the platform's key left for later", { kind: 'second_key_left', ownKeyFailure: 'refused' }, OWN_AND_PLATFORM, [OWN_REFUSED]],
    ['Anthropic down while the own key is asked', { kind: 'unavailable', reason: 'overloaded' }, OWN_AND_PLATFORM, []],
    ["the platform's key alone, at its limit", { kind: 'budget_reached' }, PLATFORM_ALONE, [PLATFORM_SPENT]],
    ["the platform's key alone, refused", { kind: 'unavailable', reason: 'key_refused' }, PLATFORM_ALONE, [PLATFORM_REFUSED]],
    ["the platform's key alone, over its rate limit", { kind: 'unavailable', reason: 'rate_limit' }, PLATFORM_ALONE, []],
    ["the platform's key alone, missing", { kind: 'unavailable', reason: 'key_missing' }, PLATFORM_ALONE, []],
    ["a super-user, the platform's key at its limit", { kind: 'budget_reached' }, SUPERUSER, [PLATFORM_SPENT]],
    ['no key at all', { kind: 'unavailable', reason: 'key_missing' }, { calendarId: 'cal-a', keys: { own: null, global: false } }, []],
  ] as const)('%s', (_what, answer, payer, expected) => {
    expect(keyAlert.failedKeys(answer, payer)).toEqual(expected);
  });
});

describe('alertFailedKeys: the start, once per key and reason in ten minutes', () => {
  const SPENT = { kind: 'budget_reached', ownKeyFailure: 'spend_limit' } as const;

  it('starts the function with the calendar and the reason, and nothing else', async () => {
    await expect(keyAlert.alertFailedKeys(SPENT, OWN_ALONE, NOW)).resolves.toBe('started');
    expect(invoke.startKeyAlert.mock.calls).toEqual([[OWN_SPENT]]);
  });

  it('starts nothing for an answer that shows no failing key', async () => {
    await expect(keyAlert.alertFailedKeys({ kind: 'text' }, OWN_ALONE, NOW)).resolves.toBeUndefined();
    await expect(keyAlert.alertFailedKeys({ kind: 'text', ownKeyFailure: 'rate_limit' }, OWN_AND_PLATFORM, NOW)).resolves.toBeUndefined();
    expect(invoke.startKeyAlert).not.toHaveBeenCalled();
  });

  it('the same key and reason again inside ten minutes starts nothing; after them, again', async () => {
    await keyAlert.alertFailedKeys(SPENT, OWN_ALONE, NOW);
    await expect(keyAlert.alertFailedKeys(SPENT, OWN_ALONE, later(9))).resolves.toBeUndefined();
    expect(invoke.startKeyAlert).toHaveBeenCalledTimes(1);
    await expect(keyAlert.alertFailedKeys(SPENT, OWN_ALONE, later(10))).resolves.toBe('started');
    expect(invoke.startKeyAlert).toHaveBeenCalledTimes(2);
  });

  it('another reason, another calendar, a key saved since and the platform\'s key each start their own', async () => {
    await keyAlert.alertFailedKeys(SPENT, OWN_ALONE, NOW);
    await keyAlert.alertFailedKeys({ kind: 'unavailable', reason: 'key_refused', ownKeyFailure: 'refused' }, OWN_ALONE, NOW);
    await keyAlert.alertFailedKeys(SPENT, { calendarId: 'cal-c', keys: { own: { calendarId: 'cal-c', setAt: SET_AT }, global: false } }, NOW);
    await keyAlert.alertFailedKeys(SPENT, { calendarId: 'cal-a', keys: { own: { calendarId: 'cal-a', setAt: later(1) }, global: false } }, later(2));
    await keyAlert.alertFailedKeys({ kind: 'budget_reached' }, PLATFORM_ALONE, NOW);
    // The platform's key is one key, whichever calendar met its failure.
    await keyAlert.alertFailedKeys({ kind: 'budget_reached' }, SUPERUSER, later(1));
    expect(invoke.startKeyAlert.mock.calls.map(([event]) => event)).toEqual([OWN_SPENT, OWN_REFUSED, { calendarId: 'cal-c', reason: 'spend_limit' }, OWN_SPENT, PLATFORM_SPENT]);
  });

  it('both keys failing start two', async () => {
    await expect(keyAlert.alertFailedKeys(SPENT, OWN_AND_PLATFORM, NOW)).resolves.toBe('started');
    expect(invoke.startKeyAlert.mock.calls.map(([event]) => event)).toEqual([OWN_SPENT, PLATFORM_SPENT]);
  });

  it('a start that fails is answered as failed, never thrown, and tried again at the next failure', async () => {
    invoke.startKeyAlert.mockRejectedValueOnce(new Error('no such function'));
    await expect(keyAlert.alertFailedKeys(SPENT, OWN_ALONE, NOW)).resolves.toBe('failed');
    await expect(keyAlert.alertFailedKeys(SPENT, OWN_ALONE, later(1))).resolves.toBe('started');
    // Of two starts, one failed: the line says failed.
    invoke.startKeyAlert.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('no such function'));
    await expect(keyAlert.alertFailedKeys({ kind: 'budget_reached', ownKeyFailure: 'refused' }, OWN_AND_PLATFORM, NOW)).resolves.toBe('failed');
  });

  it('with the memory the local stack sets, 0 seconds, every failure starts', async () => {
    claude.keyFailureMemoryMs.mockReturnValue(0);
    await keyAlert.alertFailedKeys(SPENT, OWN_ALONE, NOW);
    await keyAlert.alertFailedKeys(SPENT, OWN_ALONE, NOW);
    expect(invoke.startKeyAlert).toHaveBeenCalledTimes(2);
  });

  it('where the deployment names no function, at a stage of e-mail with no mailer, nothing is started', async () => {
    vi.stubEnv('KEY_ALERT_FUNCTION', '');
    await expect(keyAlert.alertFailedKeys(SPENT, OWN_ALONE, NOW)).resolves.toBeUndefined();
    expect(invoke.startKeyAlert).not.toHaveBeenCalled();
  });

  it('remembers two hundred keys at most: one more empties the memory', async () => {
    const payer = (n: number): Payer => ({ calendarId: `cal-${n}`, keys: { own: { calendarId: `cal-${n}`, setAt: SET_AT }, global: false } });
    for (let n = 0; n < keyAlert.ALERTS_KEPT; n++) await keyAlert.alertFailedKeys(SPENT, payer(n), NOW);
    await keyAlert.alertFailedKeys(SPENT, payer(0), NOW);
    expect(invoke.startKeyAlert).toHaveBeenCalledTimes(keyAlert.ALERTS_KEPT);
    await keyAlert.alertFailedKeys(SPENT, payer(keyAlert.ALERTS_KEPT), NOW);
    await keyAlert.alertFailedKeys(SPENT, payer(0), NOW);
    expect(invoke.startKeyAlert).toHaveBeenCalledTimes(keyAlert.ALERTS_KEPT + 2);
  });
});
