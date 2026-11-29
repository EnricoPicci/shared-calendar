import type { Subscription } from 'rxjs';
import type { DetailsScreen } from '../logic/details.screen';
import { profileForm } from './profile.parts';

// What the "Your details" view uses of the DetailsScreen: its stream, the check at each keystroke
// and the save.
export type DetailsDeps = Pick<DetailsScreen, 'details$' | 'typed' | 'save'>;

// The "Your details" view (docs/FRONTEND_ARCHITECTURE.md sections 3 and 4): wires the element
// #details of index.html, the form of the three details a person types before anything else
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13). It sends the fields as text at "Save" and
// shows each refusal under its field and the failure of a save under the form.
export function mountDetails(root: HTMLElement, screen: DetailsDeps): Subscription {
  // 1. Find the elements, once.
  const form = root.querySelector<HTMLFormElement>('form.profile')!;
  const fields = profileForm(form);
  const failure = form.querySelector('.failure')!;
  const submit = form.querySelector<HTMLButtonElement>('.submit')!;

  // 2. The user's actions become calls. Without preventDefault the browser would send the form
  // itself and load the page again. The fields go as they are, as text: the logic layer checks
  // them.
  form.oninput = () => screen.typed(fields.read());
  form.onsubmit = (event) => {
    event.preventDefault();
    screen.save(fields.read());
  };

  // 3. The stream's notifications fill the elements.
  const subscription = screen.details$.subscribe((state) => {
    fields.refuse(state.refusals);
    failure.textContent = state.failure ?? '';
    submit.disabled = state.saving;
  });

  // 4. Leaving the view: the element stays in the page, only hidden, so what was typed is removed
  // before the next screen, or the next person (docs/FRONTEND_ARCHITECTURE.md section 3, rule 9).
  subscription.add(() => {
    form.oninput = null;
    form.onsubmit = null;
    fields.clear();
    failure.textContent = '';
    submit.disabled = false;
  });
  return subscription;
}
