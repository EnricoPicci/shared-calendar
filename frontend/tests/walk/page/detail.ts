import type { Page } from 'playwright';

// The dialog "Appointment" of frontend/index.html (`#detail`), opened from the week and from
// "My appointments".
export function detailDialog(page: Page) {
  const dialog = page.locator('#detail');
  return {
    dialog,
    title: dialog.locator('h3'),
    when: dialog.locator('dd.when'),
    type: dialog.locator('dd.typeName'),
    who: dialog.locator('dd.who'),
    // The note as words, shown where it cannot be changed.
    noteShown: dialog.locator('dd.note'),
    noteForm: dialog.locator('form.note-form'),
    note: dialog.locator('textarea[name=note]'),
    saveNote: dialog.locator('form.note-form button.submit'),
    booked: dialog.locator('p.booked'),
    hint: dialog.locator('p.hint'),
    failure: dialog.locator('p.error'),
    close: dialog.locator('button.close'),
    change: dialog.locator('button.change'),
    cancel: dialog.locator('button.cancel'),
  };
}
