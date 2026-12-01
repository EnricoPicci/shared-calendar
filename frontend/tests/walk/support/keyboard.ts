import type { Locator, Page } from 'playwright';

// The keyboard of a check marked `[K]` in docs/FRONTEND_WALK.md: a thing of the page is reached
// with Tab, pressed with Enter, typed into. No pointer.

// Whether an element has the keyboard.
export const hasKeyboard = (target: Locator): Promise<boolean> => target.evaluate((element) => element === document.activeElement);

// Tab or Shift+Tab, as many times as it takes, until `target` has the keyboard: forward when
// the target comes after the thing that has the keyboard, back when it comes before it, as a
// person goes the short way. (The long way round passes the assistant's field, which opens its
// panel when the keyboard comes to it.) When nothing has the keyboard it starts from the top
// of the page. A thing the keyboard never reaches (hidden, out of use,
// behind a dialog) fails the check after two turns of the page.
export async function tabTo(page: Page, target: Locator): Promise<void> {
  const most = 2 * (await page.locator('a[href], button, input, select, textarea, [tabindex]').count()) + 4;
  const back = await target.evaluate((element) => {
    const active = document.activeElement;
    if (active === null || active === document.body) {
      // Nothing has the keyboard: the browser would start from the place of the last press of
      // the pointer, which a person at the keyboard never made. Start from the top of the page.
      document.body.tabIndex = -1;
      document.body.focus();
      document.body.removeAttribute('tabindex');
      return false;
    }
    return (element.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  for (let presses = 0; presses <= most; presses += 1) {
    if (await hasKeyboard(target)) return;
    await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  }
  throw new Error(`The keyboard does not reach ${String(target)}.`);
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

// Reaches a date's field with Tab and types a date `YYYY-MM-DD` as a person does: the day, the
// month and the year, in the order the browser of the walk shows them (its languages are
// British English and Italian, which both write the day first).
export async function typeDate(page: Page, field: Locator, date: string): Promise<void> {
  await tabTo(page, field);
  // A date's field holds four stops of the keyboard (the day, the month, the year, the button
  // of its calendar), and reached backwards the keyboard is on the last: back out of the field,
  // then one Tab is on the day.
  for (let stops = 0; stops < 5 && (await hasKeyboard(field)); stops += 1) await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.type(`${date.slice(8, 10)}${date.slice(5, 7)}${date.slice(0, 4)}`);
}

// Which of some named things of the page has the keyboard: its name, or "elsewhere".
export async function whereKeyboardIs(things: Record<string, Locator>): Promise<string> {
  for (const [name, thing] of Object.entries(things)) {
    if ((await thing.count()) > 0 && (await hasKeyboard(thing))) return name;
  }
  return 'elsewhere';
}

// Remembers the thing that has the keyboard, and answers the question whether it has it again.
export async function rememberKeyboard(page: Page): Promise<() => Promise<boolean>> {
  const thing = await page.evaluateHandle(() => document.activeElement);
  return () => thing.evaluate((element) => element !== null && element !== document.body && element === document.activeElement);
}
