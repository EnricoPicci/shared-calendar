import type { Subscription } from 'rxjs';
import type { AssistantSettingsScreen } from '../logic/assistant-settings.screen';
import { revealPasswords } from './reveal.parts';

// What the part uses of the AssistantSettingsScreen: its stream and its calls.
export type AssistantSettingsDeps = Pick<
  AssistantSettingsScreen,
  'settings$' | 'retry' | 'save' | 'edited' | 'replace' | 'cancel' | 'askRemove' | 'keep' | 'remove' | 'setGlobal'
>;

// The settings' "Assistant" (docs/FRONTEND_ARCHITECTURE.md sections 3 and 4): wires the element
// .assistant-part inside #settings, a part of its own, mounted beside the settings view. It says
// which keys the calendar's assistant answers with; shows the key that is set, by its last
// characters, with what Anthropic says of it, "Replace" and "Remove", which asks once; shows the
// form of a key, typed hidden with its eye, for a calendar without one and after "Replace"; and
// shows whether the calendar may use the platform's key, as a box with its "Save" to a super-user
// and as a line to anybody else. The key typed is handed to the logic layer at "Save the key" and
// the field is emptied as soon as it was saved.
export function mountAssistantSettings(root: HTMLElement, screen: AssistantSettingsDeps): Subscription {
  // 1. Find the elements, once, inside the part only: the forms beside it have elements of the
  // same classes.
  const part = root.querySelector<HTMLElement>('.assistant-part')!;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => part.querySelector<T>(selector)!;
  const loading = find('.loading');
  const unread = find('.unread');
  const unreadWhy = find('.unread .error');
  const read = find('.read');
  const meaning = find('.meaning');
  const keySet = find('.key-set');
  const which = find('.which');
  const check = find('.check');
  const choices = find('.choices');
  const replace = find<HTMLButtonElement>('.replace');
  const askRemove = find<HTMLButtonElement>('.ask-remove');
  const asking = find('.asking');
  const keep = find<HTMLButtonElement>('.keep');
  const remove = find<HTMLButtonElement>('.remove');
  const keying = find<HTMLFormElement>('form.keying');
  const key = find<HTMLInputElement>('[name="assistantKey"]');
  const refusal = find('.key-refusal');
  const boxRefusal = find('.box-refusal');
  const responsible = find<HTMLInputElement>('[name="responsible"]');
  const saveKey = find<HTMLButtonElement>('form.keying .submit');
  const cancel = find<HTMLButtonElement>('.cancel');
  const failure = find('.failure');
  const saved = find('.saved');
  const globalRead = find('.global-read');
  const allowedWords = find('.allowed');
  const globalOnly = find('.global-only');
  const globalling = find<HTMLFormElement>('form.globalling');
  const allowed = find<HTMLInputElement>('[name="globalKeyAllowed"]');
  const saveGlobal = find<HTMLButtonElement>('form.globalling .submit');
  const reveal = revealPasswords(part);

  // 2. The user's actions become calls. Without preventDefault the browser would send a form
  // itself and load the page again. The key goes as typed: the logic layer checks it.
  find('.retry').onclick = () => screen.retry();
  keying.onsubmit = (event) => {
    event.preventDefault();
    screen.save(key.value, responsible.checked);
  };
  keying.oninput = () => screen.edited();
  cancel.onclick = () => screen.cancel();
  replace.onclick = () => screen.replace();
  askRemove.onclick = () => screen.askRemove();
  keep.onclick = () => screen.keep();
  remove.onclick = () => screen.remove();
  globalling.onsubmit = (event) => {
    event.preventDefault();
    screen.setGlobal(allowed.checked);
  };

  // Pure view state (docs/FRONTEND_ARCHITECTURE.md section 3, rule 10): how many times the form of
  // the key was emptied, and what the switch's box was last filled with, so that a box being
  // ticked is left alone by a notification that arrives meanwhile.
  let emptied = 0;
  let filled: boolean | null = null;

  // 3. The stream's notifications fill the elements. The part is on show once it is read.
  const subscription = screen.settings$.subscribe((state) => {
    const shown = state.shown;
    loading.hidden = !state.loading;
    unread.hidden = state.unread === null;
    unreadWhy.textContent = state.unread ?? '';
    read.hidden = shown === null || state.unread !== null;

    meaning.textContent = shown?.meaning ?? '';
    meaning.classList.toggle('off', shown?.off === true);
    keySet.hidden = shown === null || shown.keySet === null;
    which.textContent = shown?.keySet ?? '';
    check.textContent = state.check?.words ?? '';
    check.className = state.check === null ? 'check' : `check ${state.check.tone}`;
    // The two buttons give way to the form of "Replace" and to the question of "Remove".
    choices.hidden = state.entering || state.asking;
    asking.hidden = !state.asking;

    keying.hidden = !state.entering;
    cancel.hidden = !state.replacing;
    refusal.textContent = state.refusal ?? '';
    if (state.refusal === null) key.removeAttribute('aria-invalid');
    else key.setAttribute('aria-invalid', 'true');
    boxRefusal.textContent = state.boxRefusal ?? '';
    if (state.emptied !== emptied) {
      emptied = state.emptied;
      keying.reset();
      reveal.hide();
    }

    failure.textContent = state.failure ?? '';
    saved.textContent = state.notice ?? '';
    saved.hidden = state.notice === null;

    globalling.hidden = !state.superuser;
    globalRead.hidden = state.superuser;
    globalOnly.hidden = state.superuser;
    allowedWords.textContent = shown?.allowedWords ?? '';
    if (shown !== null && shown.allowed !== filled) {
      filled = shown.allowed;
      allowed.checked = filled;
    }
    for (const button of [replace, askRemove, remove, saveKey, cancel, saveGlobal]) button.disabled = state.busy;
  });

  // 4. Leaving the view: the element stays in the page, only hidden, so the key typed and
  // everything read are removed before the next person signs in
  // (docs/FRONTEND_ARCHITECTURE.md section 3, rule 9).
  subscription.add(() => {
    reveal.end();
    keying.reset();
    globalling.reset();
    for (const hidden of [loading, unread, read, keySet, asking, keying, cancel, saved, globalRead, globalOnly, globalling]) hidden.hidden = true;
    choices.hidden = false;
    for (const button of [replace, askRemove, remove, saveKey, cancel, saveGlobal]) button.disabled = false;
    key.removeAttribute('aria-invalid');
    meaning.classList.remove('off');
    check.className = 'check';
    for (const text of [unreadWhy, meaning, which, check, refusal, boxRefusal, failure, saved, allowedWords]) text.textContent = '';
  });
  return subscription;
}
