import type { Subscription } from 'rxjs';
import type { CalendarPrivacyScreen } from '../logic/calendar-privacy.screen';

// What the dialog of a calendar's privacy notice uses of the CalendarPrivacyScreen: its stream
// and the closing.
export type CalendarPrivacyDeps = Pick<CalendarPrivacyScreen, 'privacy$' | 'close'>;

// The dialog that shows a calendar's own privacy notice (docs/FRONTEND_ARCHITECTURE.md sections 3
// and 4): wires the element dialog#calendar-privacy of index.html, which belongs to no screen.
// It shows the calendar's name, then the notice as plain text with its lines kept, or the
// sentence of a calendar that has none, or why the notice could not be read.
export function mountCalendarPrivacy(dialog: HTMLDialogElement, screen: CalendarPrivacyDeps): Subscription {
  // 1. Find the elements, once.
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const name = find('.name');
  const loading = find('.loading');
  const notice = find('.notice');
  const none = find('.none');
  const error = find('.error');

  // 2. The user's actions become calls. "Close" and the Escape key only tell the logic layer,
  // which says whether the dialog is open; the Escape key closes it in the browser too, and the
  // next state agrees.
  find('.close').onclick = () => screen.close();
  dialog.oncancel = () => screen.close();

  // 3. The stream's notifications fill the elements.
  const subscription = screen.privacy$.subscribe((state) => {
    name.textContent = state?.name ?? '';
    loading.hidden = state?.loading !== true;
    const read = state !== null && !state.loading && state.failure === null;
    notice.hidden = !read || state.notice === null;
    notice.textContent = state?.notice ?? '';
    none.hidden = !read || state.notice !== null;
    error.textContent = state?.failure ?? '';
    if (state !== null && !dialog.open) dialog.showModal();
    if (state === null && dialog.open) dialog.close();
  });

  // 4. Leaving: the element stays in the page, so the calendar's name and its notice are removed
  // before the next person signs in (docs/FRONTEND_ARCHITECTURE.md section 3, rule 9).
  subscription.add(() => {
    dialog.close();
    for (const text of [name, notice, error]) text.textContent = '';
    for (const hidden of [loading, notice, none]) hidden.hidden = true;
  });
  return subscription;
}
