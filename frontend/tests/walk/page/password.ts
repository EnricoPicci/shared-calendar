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
  };
}
