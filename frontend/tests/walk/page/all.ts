import type { Page } from 'playwright';

// The screen "All calendars" of frontend/index.html (`#all-calendars`), a super-user's: the form
// of a new calendar, the list, and its three dialogs (the last look, the renaming, the deletion).
export function allCalendarsScreen(page: Page) {
  const root = page.locator('#all-calendars');
  const create = root.locator('form.create');
  const rows = root.locator('ul.list li.calendar-row');
  const look = root.locator('dialog.look');
  const rename = root.locator('dialog.rename');
  const remove = root.locator('dialog.delete');
  const exactly = (words: string): RegExp => new RegExp(`^${words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  return {
    root,
    heading: root.locator('.toolbar h2'),
    create: {
      form: create,
      name: create.locator('input[name=name]'),
      nameLabel: create.locator('.name-field label span'),
      nameRefusal: create.locator('.name-field p.refusal'),
      email: create.locator('input[name=keeperEmail]'),
      emailLabel: create.locator('.email-field label span'),
      emailRefusal: create.locator('.email-field p.refusal'),
      submit: create.locator('button.submit'),
    },
    rows,
    names: rows.locator('.name'),
    // The row of a calendar, by its whole name.
    row: (name: string) => {
      const row = rows.filter({ has: page.locator('.name', { hasText: exactly(name) }) });
      return Object.assign(row, {
        name: row.locator('.name'),
        keeper: row.locator('.keeper'),
        users: row.locator('.users'),
        keys: row.locator('.keys'),
        status: row.locator('.status'),
        buttons: row.locator('.row-buttons'),
        open: row.locator('a.open'),
        resend: row.locator('button.ask-resend'),
        rename: row.locator('button.ask-rename'),
        delete: row.locator('button.ask-delete'),
        deleteAgain: row.locator('button.ask-delete-again'),
      });
    },
    // The dialog of the last look, before a calendar is made or an invitation sent again.
    looking: {
      dialog: look,
      title: look.locator('h3'),
      question: look.locator('p.question'),
      answer: look.locator('p.answer'),
      failure: look.locator('p.error'),
      back: look.locator('button.back'),
      confirm: look.locator('button.submit'),
      close: look.locator('button.done'),
    },
    // The dialog "Rename this calendar".
    renaming: {
      dialog: rename,
      title: rename.locator('h3'),
      label: rename.locator('label span'),
      name: rename.locator('input[name=newName]'),
      refusal: rename.locator('p.refusal'),
      failure: rename.locator('p.failure'),
      cancel: rename.locator('button.cancel'),
      save: rename.locator('button.submit'),
    },
    // The dialog "Delete this calendar".
    deleting: {
      dialog: remove,
      title: remove.locator('h3'),
      question: remove.locator('p.question'),
      label: remove.locator('form.typed label span'),
      typed: remove.locator('input[name=typedName]'),
      failure: remove.locator('form.typed p.error'),
      keep: remove.locator('button.keep'),
      delete: remove.locator('button.submit'),
    },
  };
}
