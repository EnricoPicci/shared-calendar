import { BehaviorSubject } from 'rxjs';
import type { AssistantSettingsState } from '../../../src/logic/assistant-settings.screen';
import { mountAssistantSettings, type AssistantSettingsDeps } from '../../../src/views/assistant-settings.view';
import { PAGE_TEXTS_EN } from '../../../src/texts/texts.en';
import { find, submit, useRealPage } from './page';

// The DOM test of the settings' part "Assistant" (docs/FRONTEND_ARCHITECTURE.md section 8): the
// real index.html and a fake AssistantSettingsScreen whose stream the test controls and whose
// methods are spies. What is accepted and the words are checked in the logic layer's tests.

const SCRIPT = '<script>window.hacked = true</script><b>bold</b>';
const FAILURE = 'The server cannot be reached. Check the connection and try again.';
const KEY = `sk-ant-${'a1B2_c3-'.repeat(4)}abcd`;
const PLATFORM = { meaning: "The assistant answers in this calendar with the platform's key.", off: false, keySet: null, allowed: true, allowedWords: 'yes' };
const BOTH = { meaning: 'Own key, then the platform\'s.', off: false, keySet: 'A key is set, ending in …abcd, since 3 December 2026.', allowed: true, allowedWords: 'yes' };
const OFF = { meaning: 'Not available.', off: true, keySet: null, allowed: false, allowedWords: 'no' };

const state = (over: Partial<AssistantSettingsState> = {}): AssistantSettingsState => ({
  loading: false,
  unread: null,
  shown: null,
  check: null,
  entering: false,
  replacing: false,
  asking: false,
  superuser: false,
  busy: false,
  refusal: null,
  boxRefusal: null,
  failure: null,
  notice: null,
  emptied: 0,
  ...over,
});
const without = (over: Partial<AssistantSettingsState> = {}) => state({ shown: PLATFORM, entering: true, ...over });
const withKey = (over: Partial<AssistantSettingsState> = {}) => state({ shown: BOTH, check: { words: 'Anthropic accepts this key.', tone: 'good' }, ...over });

const part = <T extends HTMLElement = HTMLElement>(selector: string) => find<T>(`#settings .assistant-part ${selector}`);
const key = () => part<HTMLInputElement>('[name="assistantKey"]');
const box = () => part<HTMLInputElement>('[name="responsible"]');
const allowed = () => part<HTMLInputElement>('[name="globalKeyAllowed"]');
const hidden = (...selectors: string[]) => selectors.map((selector) => part(selector).hidden);
const html = () => document.documentElement.outerHTML;

function mounted(first: AssistantSettingsState = state()) {
  const settings$ = new BehaviorSubject<AssistantSettingsState>(first);
  const screen = {
    settings$: settings$.asObservable(),
    retry: vi.fn<AssistantSettingsDeps['retry']>(),
    save: vi.fn<AssistantSettingsDeps['save']>(),
    edited: vi.fn<AssistantSettingsDeps['edited']>(),
    replace: vi.fn<AssistantSettingsDeps['replace']>(),
    cancel: vi.fn<AssistantSettingsDeps['cancel']>(),
    askRemove: vi.fn<AssistantSettingsDeps['askRemove']>(),
    keep: vi.fn<AssistantSettingsDeps['keep']>(),
    remove: vi.fn<AssistantSettingsDeps['remove']>(),
    setGlobal: vi.fn<AssistantSettingsDeps['setGlobal']>(),
  };
  const subscription = mountAssistantSettings(find('#settings'), screen);
  return { settings$, screen, subscription };
}

// Test names: section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
describe('mountAssistantSettings', () => {
  useRealPage();

  it('the part stands after the daily e-mail and before the calendar\'s name, under its heading; its fixed words are the page texts\'', () => {
    mounted(without());
    expect([find('#settings .daily-mail').nextElementSibling, part('').nextElementSibling]).toEqual([find('#settings .assistant-part'), find('#settings .calendar-name-part')]);
    const words = PAGE_TEXTS_EN.html.settings;
    expect([part('h3').textContent, part('form.keying label span').textContent, part('.hint').textContent, part('form.keying .submit').textContent, part<HTMLFormElement>('form.keying').noValidate]).toEqual([
      'Assistant',
      'Anthropic API key',
      'It starts with sk-ant-. Once saved, it is never shown again.',
      'Save the key',
      true,
    ]);
    expect(box().closest('label')!.textContent!.trim()).toBe(words.assistantResponsible);
    expect([part('.replace').textContent, part('.ask-remove').textContent, part('.remove').textContent, part('.keep').textContent, part('.question').textContent]).toEqual(['Replace', 'Remove', 'Remove', 'Keep the key', words.removeKeyQuestion]);
    expect([part('.key-set .about').textContent, part('.global-only').textContent, part('.global-read span').textContent, allowed().closest('label')!.textContent!.trim(), part('form.globalling .submit').textContent]).toEqual([
      'This checks that the key is accepted, not that the account has credit.',
      "Only the platform's operator can change this.",
      "May use the platform's key:",
      "May use the platform's key",
      'Save',
    ]);
  });

  it('the key is typed hidden, as a password is, with its eye, which says "Show key"; the browser is asked not to keep it; the hint describes the field', () => {
    mounted(without());
    expect([key().type, key().getAttribute('autocomplete'), key().getAttribute('aria-describedby'), part('.hint').id]).toEqual(['password', 'off', 'assistant-key-hint', 'assistant-key-hint']);
    const eye = part<HTMLButtonElement>('button.reveal');
    expect([eye.querySelector('.shows')!.textContent, eye.querySelector<HTMLElement>('.hides')!.hidden]).toEqual(['Show key', true]);
    key().value = KEY;
    eye.click();
    expect([key().type, eye.querySelector('.hides')!.textContent, eye.querySelector<HTMLElement>('.shows')!.hidden]).toEqual(['text', 'Hide key', true]);
  });

  it('while the part is read: "Loading…" and nothing else; a read that failed: why, and "Try again", which says what it reads', () => {
    const { settings$, screen } = mounted(state({ loading: true }));
    expect(hidden('.loading', '.unread', '.read')).toEqual([false, true, true]);
    settings$.next(state({ unread: FAILURE }));
    expect([...hidden('.loading', '.unread', '.read'), part('.unread .error').textContent]).toEqual([true, false, true, FAILURE]);
    expect(part('.retry').getAttribute('aria-label')).toBe("Try again to read the assistant's settings");
    part('.retry').click();
    expect(screen.retry).toHaveBeenCalledTimes(1);
    settings$.next(without());
    expect(hidden('.unread', '.read')).toEqual([true, false]);
  });

  it('a calendar without a key: the sentence of its state, the form, no key said, no "Cancel"; without the assistant the sentence is a warning', () => {
    const { settings$ } = mounted(without());
    expect([part('.meaning').textContent, part('.meaning').classList.contains('off')]).toEqual([PLATFORM.meaning, false]);
    expect(hidden('.key-set', 'form.keying', '.cancel', '.saved')).toEqual([true, false, true, true]);
    settings$.next(state({ shown: OFF, entering: true }));
    expect([part('.meaning').textContent, part('.meaning').classList.contains('off')]).toEqual(['Not available.', true]);
  });

  it('a calendar with a key: the key by its ending, what Anthropic says of it, by its tone, the two buttons, no form; while Anthropic is asked, no words', () => {
    const { settings$ } = mounted(withKey({ check: null }));
    expect([part('.which').textContent, part('.check').textContent, part('.check').className]).toEqual([BOTH.keySet, '', 'check']);
    expect(hidden('.key-set', '.choices', '.asking', 'form.keying')).toEqual([false, false, true, true]);
    settings$.next(withKey());
    expect([part('.check').textContent, part('.check').className, part('.check').getAttribute('role')]).toEqual(['Anthropic accepts this key.', 'check good', 'status']);
    settings$.next(withKey({ check: { words: 'Refused.', tone: 'bad' } }));
    expect([part('.check').textContent, part('.check').className]).toEqual(['Refused.', 'check bad']);
  });

  it('"Save the key" hands over the key as typed and the box; typing tells; the refusals stand under the field and under the box, the field marked', () => {
    const { settings$, screen } = mounted(without());
    key().value = ` ${KEY} `;
    key().dispatchEvent(new Event('input', { bubbles: true }));
    expect(screen.edited).toHaveBeenCalledTimes(1);
    submit(part<HTMLFormElement>('form.keying'));
    expect(screen.save.mock.calls).toEqual([[` ${KEY} `, false]]);
    box().click();
    submit(part<HTMLFormElement>('form.keying'));
    expect(screen.save.mock.calls[1]).toEqual([` ${KEY} `, true]);
    settings$.next(without({ refusal: SCRIPT, boxRefusal: 'Tick the box.' }));
    expect([part('.key-refusal').textContent, part('.box-refusal').textContent, key().getAttribute('aria-invalid')]).toEqual([SCRIPT, 'Tick the box.', 'true']);
    expect(part('.key-refusal').children).toHaveLength(0);
    settings$.next(without());
    expect([part('.key-refusal').textContent, part('.box-refusal').textContent, key().getAttribute('aria-invalid')]).toEqual(['', '', null]);
  });

  it('a key typed is left alone by a notification; once saved, the form is emptied, the key hidden again and nowhere in the page; what was done is said', () => {
    const { settings$ } = mounted(without());
    key().value = KEY;
    box().click();
    part<HTMLButtonElement>('button.reveal').click();
    settings$.next(without({ busy: true }));
    expect([key().value, box().checked, key().type, part<HTMLButtonElement>('form.keying .submit').disabled]).toEqual([KEY, true, 'text', true]);
    settings$.next(withKey({ notice: 'Key saved.', emptied: 1 }));
    expect([key().value, box().checked, key().type]).toEqual(['', false, 'password']);
    expect([part('.saved').textContent, part('.saved').hidden, part('.saved').getAttribute('role')]).toEqual(['Key saved.', false, 'status']);
    expect(html()).not.toContain(KEY);
  });

  it('"Replace" and "Remove" tell; the form of "Replace" has its "Cancel" and takes the place of the two buttons; the question of "Remove" too, with its two answers', () => {
    const { settings$, screen } = mounted(withKey());
    part('.replace').click();
    part('.ask-remove').click();
    expect([screen.replace.mock.calls.length, screen.askRemove.mock.calls.length]).toEqual([1, 1]);
    settings$.next(withKey({ entering: true, replacing: true }));
    expect(hidden('.key-set', '.choices', 'form.keying', '.cancel')).toEqual([false, true, false, false]);
    part('.cancel').click();
    expect(screen.cancel).toHaveBeenCalledTimes(1);
    settings$.next(withKey({ asking: true }));
    expect(hidden('.choices', '.asking', 'form.keying')).toEqual([true, false, true]);
    part('.keep').click();
    part('.remove').click();
    expect([screen.keep.mock.calls.length, screen.remove.mock.calls.length]).toEqual([1, 1]);
    settings$.next(withKey({ asking: true, busy: true }));
    expect(['.replace', '.ask-remove', '.remove', '.cancel'].map((selector) => part<HTMLButtonElement>(selector).disabled)).toEqual([true, true, true, true]);
  });

  it('a failure has its own line, as text', () => {
    const { settings$ } = mounted(withKey({ failure: SCRIPT }));
    expect([part('.failure').textContent, part('.failure').children.length, part('.failure').getAttribute('role')]).toEqual([SCRIPT, 0, 'alert']);
    settings$.next(withKey());
    expect(part('.failure').textContent).toBe('');
  });

  it('the switch, for the Administrator: a line with yes or no, and who can change it; no box', () => {
    const { settings$ } = mounted(without());
    expect(hidden('.global-read', '.global-only', 'form.globalling')).toEqual([false, false, true]);
    expect(part('.global-read').textContent).toBe("May use the platform's key: yes");
    expect(part('.allowed').tagName).toBe('STRONG');
    settings$.next(state({ shown: OFF, entering: true }));
    expect(part('.allowed').textContent).toBe('no');
  });

  it('the switch, for a super-user: a box filled with what the calendar has, and "Save", which hands over the box; a box being changed is left alone by a notification', () => {
    const { settings$, screen } = mounted(without({ superuser: true }));
    expect(hidden('.global-read', '.global-only', 'form.globalling')).toEqual([true, true, false]);
    expect(allowed().checked).toBe(true);
    allowed().click();
    settings$.next(without({ superuser: true, notice: 'Something else.' }));
    expect(allowed().checked).toBe(false);
    submit(part<HTMLFormElement>('form.globalling'));
    expect(screen.setGlobal.mock.calls).toEqual([[false]]);
    settings$.next(without({ superuser: true, busy: true }));
    expect(part<HTMLButtonElement>('form.globalling .submit').disabled).toBe(true);
    settings$.next(state({ shown: OFF, entering: true, superuser: true }));
    expect(allowed().checked).toBe(false);
    settings$.next(without({ superuser: true }));
    expect(allowed().checked).toBe(true);
  });

  it('leaving: the part is as the page has it, the key typed gone, nothing said, and nothing is heard any more', () => {
    const before = find('#settings .assistant-part').outerHTML;
    const { settings$, screen, subscription } = mounted(withKey({ entering: true, replacing: true, superuser: true, refusal: 'No.', failure: FAILURE, notice: 'Saved.', busy: true }));
    key().value = KEY;
    part<HTMLButtonElement>('button.reveal').click();
    subscription.unsubscribe();
    expect(find('#settings .assistant-part').outerHTML).toBe(before);
    expect([key().value, key().type]).toEqual(['', 'password']);
    settings$.next(withKey());
    expect(part('.which').textContent).toBe('');
    part<HTMLButtonElement>('button.reveal').click();
    expect(key().type).toBe('password');
    expect(screen.save).not.toHaveBeenCalled();
    expect(html()).not.toContain(KEY);
  });
});
