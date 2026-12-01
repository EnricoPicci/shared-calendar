import type { Page } from 'playwright';

// The screen "Users" of frontend/index.html (`#users`): the form that invites, the list, and
// its two dialogs, the last look before an invitation and the question before a removal.
export function usersScreen(page: Page) {
  const root = page.locator('#users');
  const form = root.locator('form.create');
  const rows = root.locator('ul.list li.user-row');
  const invite = root.locator('dialog.invite');
  const remove = root.locator('dialog.delete');
  return {
    // What the screen says in the place of an empty list.
    empty: root.locator('p.empty'),
    root,
    loading: root.locator('.toolbar .loading'),
    form,
    fields: form.locator('input'),
    email: form.locator('input[name=email]'),
    emailLabel: form.locator('label span'),
    refusal: form.locator('p.refusal'),
    // Whether the field of the address is marked as in fault.
    emailIsMarked: async (): Promise<boolean> => (await form.locator('input[name=email]').getAttribute('aria-invalid')) === 'true',
    invite: form.locator('button.submit'),
    rows,
    names: root.locator('ul.list li.user-row .name'),
    // The row that holds some words: a person's name, or the address of an invitation.
    row: (words: string) => {
      const row = rows.filter({ hasText: words });
      return Object.assign(row, {
        name: row.locator('.name'),
        email: row.locator('.email'),
        address: row.locator('.address'),
        status: row.locator('.status'),
        buttons: row.locator('.row-buttons'),
        resend: row.locator('button.ask-resend'),
        remove: row.locator('button.ask-remove'),
      });
    },
    // The dialog "Send an invitation".
    inviting: {
      dialog: invite,
      title: invite.locator('h3'),
      question: invite.locator('p.question'),
      answer: invite.locator('p.answer'),
      failure: invite.locator('p.error'),
      back: invite.locator('button.back'),
      confirm: invite.locator('button.submit'),
      close: invite.locator('button.done'),
    },
    // The dialog "Remove from the calendar".
    removing: {
      dialog: remove,
      title: remove.locator('h3'),
      question: remove.locator('p.question'),
      failure: remove.locator('p.error'),
      keep: remove.locator('button.keep'),
      remove: remove.locator('button.submit'),
    },
  };
}
