import type { Page } from 'playwright';

// The screen "My details" of frontend/index.html (`#me`): the person's details, the language,
// and the dialog that edits the details.
export function meScreen(page: Page) {
  const root = page.locator('#me');
  const edit = root.locator('dialog.edit');
  return {
    root,
    heading: root.locator('.toolbar h2'),
    // The names of the details shown, in their order, and each one's value.
    terms: root.locator('dl.details dt'),
    email: root.locator('dd.email'),
    givenName: root.locator('dd.given-name'),
    familyName: root.locator('dd.family-name'),
    address: root.locator('dd.address'),
    askEdit: root.locator('button.ask-edit'),
    languageLabel: root.locator('.language-field label span'),
    language: root.locator('select[name=language]'),
    languages: root.locator('select[name=language] option'),
    languageRefusal: root.locator('.language-field p.refusal'),
    edit: {
      dialog: edit,
      title: edit.locator('h3'),
      fields: edit.locator('input, textarea'),
      givenName: edit.locator('input[name=givenName]'),
      familyName: edit.locator('input[name=familyName]'),
      address: edit.locator('textarea[name=address]'),
      familyNameRefusal: edit.locator('.family-name-field p.refusal'),
      refusals: edit.locator('p.refusal'),
      failure: edit.locator('p.failure'),
      cancel: edit.locator('button.cancel'),
      save: edit.locator('button.submit'),
    },
  };
}
