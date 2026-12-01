import type { Locator, Page } from 'playwright';

// The keyboard of a check marked `[K]` in docs/FRONTEND_WALK.md: a thing of the page is reached
// with Tab, pressed with Enter, typed into. No pointer.

// Whether an element has the keyboard.
export const hasKeyboard = (target: Locator): Promise<boolean> => target.evaluate((element) => element === document.activeElement);

// Tab, as many times as it takes, until `target` has the keyboard. From the last thing of the
// page Tab goes on to the first, so the start does not matter; a thing Tab never reaches (hidden,
// out of use, behind a dialog) fails the check after two turns of the page.
export async function tabTo(page: Page, target: Locator): Promise<void> {
  const most = 2 * (await page.locator('a[href], button, input, select, textarea, [tabindex]').count()) + 4;
  for (let presses = 0; presses <= most; presses += 1) {
    if (await hasKeyboard(target)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab does not reach ${String(target)}.`);
}

// Reaches a button or a link with Tab and presses Enter.
export async function press(page: Page, target: Locator): Promise<void> {
  await tabTo(page, target);
  await page.keyboard.press('Enter');
}

// Reaches a field with Tab and types `text` in the place of what it holds.
export async function typeIn(page: Page, field: Locator, text: string): Promise<void> {
  await tabTo(page, field);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Delete');
  await page.keyboard.type(text);
}
