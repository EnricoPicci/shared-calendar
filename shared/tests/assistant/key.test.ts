import { ASSISTANT_KEY_LIMITS, ASSISTANT_KEY_STATES, AssistantKey, SetAssistantKeyBody, SetGlobalKeyAllowedBody, assistantKeyEnding, hasAssistant } from '../../src/assistant/key';

const KEY = `sk-ant-${'aB3_-'.repeat(8)}wxyz`;

describe('an Anthropic API key as typed', () => {
  it('starts with sk-ant- and loses the space around it', () => {
    expect(AssistantKey.parse(`  ${KEY}\n`)).toBe(KEY);
    expect(AssistantKey.safeParse(KEY.replace('sk-ant-', 'sk-xyz-')).success).toBe(false);
    expect(AssistantKey.safeParse(KEY.toUpperCase()).success).toBe(false);
  });

  it('holds 20 to 300 characters', () => {
    expect(ASSISTANT_KEY_LIMITS).toEqual({ minLength: 20, maxLength: 300, shownLength: 4 });
    expect(AssistantKey.safeParse(`sk-ant-${'a'.repeat(13)}`).success).toBe(true);
    expect(AssistantKey.safeParse(`sk-ant-${'a'.repeat(12)}`).success).toBe(false);
    expect(AssistantKey.safeParse(`sk-ant-${'a'.repeat(293)}`).success).toBe(true);
    expect(AssistantKey.safeParse(`sk-ant-${'a'.repeat(294)}`).success).toBe(false);
  });

  it('holds letters, digits, - and _ and nothing else', () => {
    expect(AssistantKey.safeParse(`${KEY} more`).success).toBe(false);
    expect(AssistantKey.safeParse(`${KEY}!`).success).toBe(false);
    expect(AssistantKey.safeParse(`${KEY}è`).success).toBe(false);
    expect(AssistantKey.safeParse(5).success).toBe(false);
  });

  it('is shown by its last four characters alone', () => {
    expect(assistantKeyEnding(KEY)).toBe('wxyz');
  });
});

describe('the bodies of the assistant\'s routes of a calendar', () => {
  it('the key comes with the box ticked, and nothing else', () => {
    expect(SetAssistantKeyBody.parse({ key: ` ${KEY} `, responsible: true })).toEqual({ key: KEY, responsible: true });
    expect(SetAssistantKeyBody.safeParse({ key: KEY, responsible: false }).success).toBe(false);
    expect(SetAssistantKeyBody.safeParse({ key: KEY, responsible: 'true' }).success).toBe(false);
    expect(SetAssistantKeyBody.safeParse({ key: KEY }).success).toBe(false);
    expect(SetAssistantKeyBody.safeParse({ responsible: true }).success).toBe(false);
    expect(SetAssistantKeyBody.safeParse({ key: KEY, responsible: true, calendarId: 'x' }).success).toBe(false);
  });

  it('the switch is on or off, and nothing else', () => {
    expect(SetGlobalKeyAllowedBody.parse({ allowed: true })).toEqual({ allowed: true });
    expect(SetGlobalKeyAllowedBody.parse({ allowed: false })).toEqual({ allowed: false });
    expect(SetGlobalKeyAllowedBody.safeParse({}).success).toBe(false);
    expect(SetGlobalKeyAllowedBody.safeParse({ allowed: 'yes' }).success).toBe(false);
    expect(SetGlobalKeyAllowedBody.safeParse({ allowed: true, key: KEY }).success).toBe(false);
  });
});

describe('whether a calendar has the assistant', () => {
  it('has it with an own key, with the switch on, or with both', () => {
    expect(hasAssistant({ ownKey: false, globalKeyAllowed: false })).toBe(false);
    expect(hasAssistant({ ownKey: false, globalKeyAllowed: true })).toBe(true);
    expect(hasAssistant({ ownKey: true, globalKeyAllowed: false })).toBe(true);
    expect(hasAssistant({ ownKey: true, globalKeyAllowed: true })).toBe(true);
  });

  it('the check of a key has four answers', () => {
    expect(ASSISTANT_KEY_STATES).toEqual(['accepted', 'refused', 'unknown', 'none']);
  });
});
