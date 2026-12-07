import type { Subscription } from 'rxjs';
import type { AllCalendarRow } from '../logic/all-calendars.model';
import type { AllCalendarsScreen, CreateFields } from '../logic/all-calendars.screen';

// What the "All calendars" view uses: of the AllCalendarsScreen its stream and every action of the
// form, of a row and of the three dialogs; and `addressOf`, the address of a calendar's screens,
// which the shell knows.
export type AllCalendarsDeps = {
  screen: Pick<
    AllCalendarsScreen,
    'all$' | 'retry' | 'typed' | 'create' | 'resend' | 'confirm' | 'closeLook' | 'askRename' | 'rename' | 'closeRename' | 'askDelete' | 'confirmDelete' | 'closeDelete'
  >;
  addressOf: (calendarId: string) => string;
};

// The "All calendars" view (docs/FRONTEND_ARCHITECTURE.md sections 3 and 4): wires the element
// #all-calendars of index.html, the super-user's screen (docs/MULTI_CALENDAR_ARCHITECTURE.md
// section 13). It draws the rows the logic layer hands over, sends the form's two fields as text at
// "New calendar", and shows the three dialogs the logic layer describes: the last look before a
// creation or a resend, the new name of a calendar, and the question before a deletion with the
// calendar's name typed.
export function mountAllCalendars(root: HTMLElement, { screen, addressOf }: AllCalendarsDeps): Subscription {
  // 1. Find the elements, once. In the page the Administrator's address and the Administrator's
  // words in a row are named `keeper`: no name of the page may hold the short word for an
  // Administrator, which the shell's test looks for in the whole document.
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const form = find<HTMLFormElement>('form.create');
  const name = find<HTMLInputElement>('[name="name"]');
  const email = find<HTMLInputElement>('[name="keeperEmail"]');
  const nameRefusal = find('.name-field .refusal');
  const emailRefusal = find('.email-field .refusal');
  const submit = find<HTMLButtonElement>('form.create .submit');
  const loading = find('.loading');
  const unread = find('.unread');
  const unreadWhy = find('.unread .error');
  const empty = find('.empty');
  const list = find('.list');
  const rowTemplate = find<HTMLTemplateElement>('#tpl-all-calendar-row');
  const look = find<HTMLDialogElement>('dialog.look');
  const lookTitle = find('dialog.look h3');
  const lookQuestion = find('dialog.look .question');
  const lookAnswer = find('dialog.look .answer');
  const lookError = find('dialog.look .error');
  const lookBack = find<HTMLButtonElement>('dialog.look .back');
  const lookSubmit = find<HTMLButtonElement>('dialog.look .submit');
  const lookDone = find<HTMLButtonElement>('dialog.look .done');
  const rename = find<HTMLDialogElement>('dialog.rename');
  const renameForm = find<HTMLFormElement>('dialog.rename form');
  const newName = find<HTMLInputElement>('[name="newName"]');
  const renameRefusal = find('dialog.rename .refusal');
  const renameError = find('dialog.rename .failure');
  const renameSubmit = find<HTMLButtonElement>('dialog.rename .submit');
  const remove = find<HTMLDialogElement>('dialog.delete');
  const removeForm = find<HTMLFormElement>('dialog.delete form');
  const typedName = find<HTMLInputElement>('[name="typedName"]');
  const question = find('dialog.delete .question');
  const removeError = find('dialog.delete .error');
  const removeSubmit = find<HTMLButtonElement>('dialog.delete .submit');

  // 2. The user's actions become calls: what follows on screen comes from the stream. The fields go
  // as they are, as text: the logic layer checks them. Without preventDefault the browser would
  // send a form itself and load the page again. A dialog's buttons and the Escape key only tell
  // the logic layer, which says whether the dialog is open; the Escape key closes it in the browser
  // too, and the next state agrees.
  form.oninput = () => screen.typed(name.value, email.value);
  form.onsubmit = (event) => {
    event.preventDefault();
    screen.create(name.value, email.value);
  };
  find('.retry').onclick = () => screen.retry();
  lookBack.onclick = () => screen.closeLook();
  lookDone.onclick = () => screen.closeLook();
  lookSubmit.onclick = () => screen.confirm();
  look.oncancel = () => screen.closeLook();
  renameForm.onsubmit = (event) => {
    event.preventDefault();
    screen.rename(newName.value);
  };
  find('dialog.rename .cancel').onclick = () => screen.closeRename();
  rename.oncancel = () => screen.closeRename();
  removeForm.onsubmit = (event) => {
    event.preventDefault();
    screen.confirmDelete(typedName.value);
  };
  find('dialog.delete .keep').onclick = () => screen.closeDelete();
  remove.oncancel = () => screen.closeDelete();

  // 3. Drawing the list: one copy of the template per row, filled with textContent. A button is
  // shown when the row offers it, and its name for a screen reader says which calendar it is about.
  const offer = (item: HTMLElement, selector: string, label: string | null, act: () => void) => {
    const button = item.querySelector<HTMLElement>(selector)!;
    button.hidden = label === null;
    if (label === null) return;
    button.setAttribute('aria-label', label);
    button.onclick = act;
  };
  const rowFor = (row: AllCalendarRow) => {
    const item = rowTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    item.querySelector('.name')!.textContent = row.name;
    item.querySelector('.keeper')!.textContent = row.administratorText;
    item.querySelector('.users')!.textContent = row.usersText;
    item.querySelector('.keys')!.textContent = row.keysText;
    item.querySelector('.status')!.textContent = row.statusText;
    const open = item.querySelector<HTMLAnchorElement>('.open')!;
    open.hidden = row.openLabel === null;
    if (row.openLabel !== null) {
      open.href = addressOf(row.calendarId);
      open.setAttribute('aria-label', row.openLabel);
    }
    offer(item, '.ask-resend', row.resendLabel, () => screen.resend(row));
    offer(item, '.ask-rename', row.renameLabel, () => screen.askRename(row));
    offer(item, '.ask-delete', row.deleting ? null : row.deleteLabel, () => screen.askDelete(row));
    offer(item, '.ask-delete-again', row.deleting ? row.deleteLabel : null, () => screen.askDelete(row));
    return item;
  };
  // What is in the page: the list is rebuilt only when the stream brings another one, so the
  // keyboard stays on a row's button; the form is filled only when the stream brings another object
  // for it, so what is being typed is left alone.
  let drawn: readonly AllCalendarRow[] | null = null;
  let filled: CreateFields | null = null;
  const mark = (field: HTMLInputElement, refusal: string | null) => {
    if (refusal === null) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
  };

  // 4. The stream's notifications fill the elements.
  const subscription = screen.all$.subscribe((state) => {
    loading.hidden = !state.loading;
    unread.hidden = state.unread === null;
    unreadWhy.textContent = state.unread ?? '';
    empty.hidden = state.empty === null;
    empty.textContent = state.empty ?? '';
    if (state.rows !== drawn) {
      drawn = state.rows;
      list.replaceChildren(...(drawn ?? []).map(rowFor));
    }
    if (state.fields !== filled) {
      filled = state.fields;
      name.value = filled.name;
      email.value = filled.email;
    }
    // A field in fault: marked for a screen reader and for the style sheet, its sentence under it.
    nameRefusal.textContent = state.refusals.name ?? '';
    emailRefusal.textContent = state.refusals.email ?? '';
    mark(name, state.refusals.name);
    mark(email, state.refusals.email);
    // The dialog of the last look: its texts, and which buttons it offers. "Confirm" is off while
    // the call is under way; once it went, the answer takes the place of the title and the
    // question, which ask for a confirmation that is given, and "Close" alone stays.
    const looking = state.look;
    lookQuestion.textContent = looking?.question ?? '';
    lookAnswer.textContent = looking?.answer ?? '';
    lookError.textContent = looking?.failure ?? '';
    const went = looking?.answer != null;
    lookTitle.hidden = went;
    lookQuestion.hidden = went;
    lookBack.hidden = went;
    lookSubmit.hidden = went;
    // The keyboard was on a button that is hidden from here on: it goes to "Close", once.
    if (went && lookDone.hidden) {
      lookDone.hidden = false;
      lookDone.focus();
    }
    lookDone.hidden = !went;
    lookSubmit.disabled = looking?.sending ?? false;
    submit.disabled = looking?.sending ?? false;
    if (looking !== null && !look.open) look.showModal();
    if (looking === null && look.open) look.close();
    // The dialog that renames: its field is filled with the calendar's name as it opens, and left
    // to the person from then on.
    const renaming = state.rename;
    renameRefusal.textContent = renaming?.refusal ?? '';
    renameError.textContent = renaming?.failure ?? '';
    mark(newName, renaming?.refusal ?? null);
    renameSubmit.disabled = renaming?.saving ?? false;
    if (renaming !== null && !rename.open) {
      newName.value = renaming.name;
      rename.showModal();
    }
    if (renaming === null && rename.open) rename.close();
    // The dialog that deletes: the field of the name starts empty at each opening.
    const removing = state.remove;
    question.textContent = removing?.question ?? '';
    removeError.textContent = removing?.failure ?? '';
    removeSubmit.disabled = removing?.deleting ?? false;
    if (removing !== null && !remove.open) {
      typedName.value = '';
      remove.showModal();
    }
    if (removing === null && remove.open) remove.close();
  });

  // 5. Leaving the view: the element stays in the page, only hidden, so the names, the addresses
  // and what was typed are removed before the next screen, or the next person
  // (docs/FRONTEND_ARCHITECTURE.md section 3, rule 9).
  subscription.add(() => {
    for (const dialog of [look, rename, remove]) dialog.close();
    for (const typed of [form, renameForm, removeForm]) typed.reset();
    list.replaceChildren();
    for (const field of [name, email, newName]) field.removeAttribute('aria-invalid');
    for (const hidden of [loading, unread, empty]) hidden.hidden = true;
    for (const button of [submit, lookSubmit, renameSubmit, removeSubmit]) button.disabled = false;
    for (const shown of [lookTitle, lookQuestion, lookBack, lookSubmit]) shown.hidden = false;
    lookDone.hidden = true;
    for (const text of [nameRefusal, emailRefusal, unreadWhy, empty, lookQuestion, lookAnswer, lookError, renameRefusal, renameError, question, removeError]) text.textContent = '';
  });
  return subscription;
}
