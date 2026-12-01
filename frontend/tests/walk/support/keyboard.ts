import type { Locator, Page } from 'playwright';
import { eventually } from './see';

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

// Chooses in a list by keyboard, as a person does on a list that is not open: the list reached
// with Tab, the choice's words typed, and the browser moves to the choice that starts with them.
// One letter typed again and again goes round the choices that start with it ("00", "05"), so
// such words are typed a letter at a time until the choice has come. The list may still be
// filling: the choice is awaited first.
export async function choose(page: Page, list: Locator, words: string): Promise<void> {
  const read = (): Promise<{ all: string[]; chosen: string }> =>
    list.evaluate((element) => {
      const select = element as HTMLSelectElement;
      const all = [...select.options].map((option) => (option.textContent ?? '').trim());
      return { all, chosen: all[select.selectedIndex] ?? '' };
    });
  await eventually(async () => expect((await read()).all, `the choices of ${String(list)}`).toContain(words));
  const { all } = await read();
  await tabTo(page, list);
  const oneLetter = [...words].every((letter) => letter === words[0]);
  for (let tries = 0; tries < 4; tries += 1) {
    if ((await read()).chosen === words) return;
    if (oneLetter) {
      for (let presses = 0; presses <= all.length && (await read()).chosen !== words; presses += 1) await page.keyboard.press(words[0]!);
    } else {
      await page.keyboard.type(words);
    }
    if ((await read()).chosen === words) return;
    // The browser adds what is typed to what was typed in the list within the last second:
    // the words are typed again once it has forgotten, which no state of the page tells.
    await new Promise((forgotten) => setTimeout(forgotten, 1100));
  }
  throw new Error(`The list holds "${(await read()).chosen}" where "${words}" was typed.`);
}
