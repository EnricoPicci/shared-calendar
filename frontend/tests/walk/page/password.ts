import type { Page } from 'playwright';

// The screen "Password" of frontend/index.html (`#password`).
export function passwordScreen(page: Page) {
  const form = page.locator('#password form.change-password');
  return {
    form,
    current: form.locator('input[name=current]'),
    next: form.locator('input[name=next]'),
    again: form.locator('input[name=again]'),
    submit: form.locator('button.submit'),
    root: page.locator('#password'),
    // The names of the three fields, in their order.
    labels: form.locator('label span'),
    // Under the current password: its hint, and the refusal of a wrong one.
    currentHint: form.locator('#current-hint'),
    currentRefusal: form.locator('.current-field p.refusal'),
    // Whether the field of the current password is marked as wrong.
    currentIsMarked: async (): Promise<boolean> => (await form.locator('input[name=current]').getAttribute('aria-invalid')) === 'true',
    // The conditions the new password still misses, and the hint under its second typing.
    needs: form.locator('#next-needs li'),
    againHint: form.locator('#again-hint'),
    about: form.locator('p.about'),
    failure: form.locator('p.failure'),
  };
}
