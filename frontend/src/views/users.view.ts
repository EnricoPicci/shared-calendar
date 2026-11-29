import type { Subscription } from 'rxjs';
import { failureText } from '../logic/texts';
import type { UserRow } from '../logic/users.model';
import type { InviteField, UsersScreen } from '../logic/users.screen';
import type { UsersService } from '../services/users.service';
import type { PageTexts } from '../texts/texts';

// What the users view uses: of the UsersScreen its stream, the invitation, the invitation's
// dialog and the new try after a read that failed; of the UsersService the removal with its
// state, for the dialog that confirms it.
export type UsersDeps = {
  screen: Pick<UsersScreen, 'users$' | 'invite' | 'typed' | 'retry' | 'resend' | 'confirm' | 'closeInvite'>;
  users: Pick<UsersService, 'removeUser' | 'removeUserState$'>;
  // The page texts of the language in use: a failure's sentence in the dialog that removes.
  texts: PageTexts;
};

// The users view (docs/FRONTEND_ARCHITECTURE.md sections 3 and 4): wires the element #users of
// index.html. It draws the rows the logic layer hands over, sends the address as text at
// "Invite", shows the invitation's dialog the logic layer describes (the last look at the
// address, then that the invitation went or why not), and asks before a removal.
export function mountUsers(root: HTMLElement, { screen, users, texts }: UsersDeps): Subscription {
  // 1. Find the elements, once.
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const form = find<HTMLFormElement>('form.create');
  const field = find<HTMLInputElement>('[name="email"]');
  const refusal = find('.email-field .refusal');
  const submit = find<HTMLButtonElement>('form.create .submit');
  const loading = find('.loading');
  const unread = find('.unread');
  const unreadWhy = find('.unread .error');
  const empty = find('.empty');
  const list = find('.list');
  const rowTemplate = find<HTMLTemplateElement>('#tpl-user-row');
  const invite = find<HTMLDialogElement>('dialog.invite');
  const inviteTitle = find('dialog.invite h3');
  const inviteQuestion = find('dialog.invite .question');
  const inviteAnswer = find('dialog.invite .answer');
  const inviteError = find('dialog.invite .error');
  const inviteBack = find<HTMLButtonElement>('dialog.invite .back');
  const inviteSubmit = find<HTMLButtonElement>('dialog.invite .submit');
  const inviteDone = find<HTMLButtonElement>('dialog.invite .done');
  const remove = find<HTMLDialogElement>('dialog.delete');
  const question = find('dialog.delete .question');
  const removeError = find('dialog.delete .error');
  const removeSubmit = find<HTMLButtonElement>('dialog.delete .submit');

  // 2. Pure view state (docs/FRONTEND_ARCHITECTURE.md section 3, rule 10): which person the open
  // dialog that removes is about, and whether its removal was asked for since it opened. A result
  // is shown only when it was asked for here: the state stream keeps its last value, which may be
  // an earlier opening's.
  let removing = '';
  let removeAsked = false;

  // 3. The invitation's dialog: the logic layer says whether it is open and what it shows. Its
  // three buttons and the Escape key only tell the logic layer; the Escape key closes it in the
  // browser too, and the next state agrees.
  inviteBack.onclick = () => screen.closeInvite();
  inviteDone.onclick = () => screen.closeInvite();
  inviteSubmit.onclick = () => screen.confirm();
  invite.oncancel = () => screen.closeInvite();

  // 4. The dialog that removes: opening is a pure view action, and it starts clean. Nothing is
  // done when it closes, by "Keep", by the Escape key or after a success: whom it was about is
  // replaced at the next opening. A browser sends the close event a moment after the close,
  // which can be after the dialog was opened again: a handler that forgot would then forget
  // the new opening.
  const openRemove = (row: UserRow) => {
    removing = row.userId;
    removeAsked = false;
    question.textContent = row.removeQuestion;
    removeError.textContent = '';
    remove.showModal();
  };
  find('dialog.delete .keep').onclick = () => remove.close();
  removeSubmit.onclick = () => {
    removeAsked = true;
    users.removeUser(removing);
  };

  // 5. Drawing the list: one copy of the template per row, filled with textContent. A button's
  // name for a screen reader says whom it is about; a click on "Remove" only opens the dialog.
  const rowFor = (row: UserRow) => {
    const item = rowTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    item.querySelector('.name')!.textContent = row.name;
    item.querySelector('.email')!.textContent = row.email;
    item.querySelector('.address')!.textContent = row.address;
    item.querySelector('.status')!.textContent = row.statusText;
    item.classList.add(`is-${row.status}`);
    const resend = item.querySelector<HTMLElement>('.ask-resend')!;
    resend.hidden = row.resendLabel === null;
    if (row.resendLabel !== null) {
      resend.setAttribute('aria-label', row.resendLabel);
      resend.onclick = () => screen.resend(row);
    }
    const button = item.querySelector<HTMLElement>('.ask-remove')!;
    button.setAttribute('aria-label', row.removeLabel);
    button.onclick = () => openRemove(row);
    return item;
  };
  // What is in the page: the list is rebuilt only when the stream brings another one, so
  // the keyboard stays on a row's button; the form is filled only when the stream brings
  // another object for it, so what is being typed is left alone.
  let drawn: readonly UserRow[] | null = null;
  let filled: InviteField | null = null;

  // 6. The user's actions become calls: what follows on screen comes from the streams.
  // Without preventDefault the browser would send the form itself and load the page again. The
  // field goes as it is, as text: the logic layer checks it.
  form.oninput = () => screen.typed(field.value);
  form.onsubmit = (event) => {
    event.preventDefault();
    screen.invite(field.value);
  };
  find('.retry').onclick = () => screen.retry();

  // 7. The streams' notifications fill the elements.
  const subscription = screen.users$.subscribe((state) => {
    loading.hidden = !state.loading;
    unread.hidden = state.unread === null;
    unreadWhy.textContent = state.unread ?? '';
    empty.hidden = state.empty === null;
    empty.textContent = state.empty ?? '';
    if (state.rows !== drawn) {
      drawn = state.rows;
      list.replaceChildren(...(drawn ?? []).map(rowFor));
    }
    if (state.field !== filled) {
      filled = state.field;
      field.value = filled.email;
    }
    // A field in fault: marked for a screen reader and for the style sheet, its sentence under it.
    refusal.textContent = state.refusal ?? '';
    if (state.refusal === null) field.removeAttribute('aria-invalid');
    else field.setAttribute('aria-invalid', 'true');
    // The invitation's dialog: its texts, and which buttons it offers. "Confirm" is off while
    // the call is under way; once it went, the answer takes the place of the title and the
    // question, which speak of an invitation still to send, and "Close" alone stays.
    const look = state.invite;
    inviteQuestion.textContent = look?.question ?? '';
    inviteAnswer.textContent = look?.answer ?? '';
    inviteError.textContent = look?.failure ?? '';
    const went = look?.answer != null;
    inviteTitle.hidden = went;
    inviteQuestion.hidden = went;
    inviteBack.hidden = went;
    inviteSubmit.hidden = went;
    // The keyboard was on a button that is hidden from here on: it goes to "Close", once.
    if (went && inviteDone.hidden) {
      inviteDone.hidden = false;
      inviteDone.focus();
    }
    inviteDone.hidden = !went;
    inviteSubmit.disabled = look?.sending ?? false;
    submit.disabled = look?.sending ?? false;
    if (look !== null && !invite.open) invite.showModal();
    if (look === null && invite.open) invite.close();
  });
  // A removal: its button is disabled while one is under way; the dialog that asked for it
  // closes on its success and shows its failure in plain words, staying open.
  subscription.add(
    users.removeUserState$.subscribe((state) => {
      removeSubmit.disabled = state.status === 'pending';
      if (!removeAsked) return;
      removeError.textContent = state.status === 'failure' ? failureText(texts.failures, state.reason) : '';
      if (state.status === 'success') remove.close();
    }),
  );

  // 8. Leaving the view: the element stays in the page, only hidden, so the names, the addresses
  // and what was typed are removed before the next screen, or the next person
  // (docs/FRONTEND_ARCHITECTURE.md section 3, rule 9).
  subscription.add(() => {
    invite.close();
    remove.close();
    form.reset();
    list.replaceChildren();
    field.removeAttribute('aria-invalid');
    for (const hidden of [loading, unread, empty]) hidden.hidden = true;
    for (const button of [submit, removeSubmit, inviteSubmit]) button.disabled = false;
    for (const shown of [inviteTitle, inviteQuestion, inviteBack, inviteSubmit]) shown.hidden = false;
    inviteDone.hidden = true;
    for (const text of [refusal, unreadWhy, empty, question, removeError, inviteQuestion, inviteAnswer, inviteError]) text.textContent = '';
  });
  return subscription;
}
