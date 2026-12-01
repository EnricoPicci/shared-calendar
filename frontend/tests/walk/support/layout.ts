import type { Locator, Page } from 'playwright';
import { MODE } from './mode';

// What a check asks of the layout, by the width of the run: 1280 for a desktop, 390 for a phone.
export const PHONE = MODE.width < 500;

// Whether the page itself scrolls sideways: it never may.
export const pageScrollsSideways = (page: Page): Promise<boolean> => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);

// Whether a box holds more than its width shows, so that it scrolls sideways inside itself.
export const scrollsSideways = (box: Locator): Promise<boolean> => box.evaluate((element) => element.scrollWidth > element.clientWidth + 1);

// Whether an element lies whole inside the window, and whether inside another element.
export const insideWindow = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const box = e.getBoundingClientRect();
    return box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1;
  });
export async function inside(element: Locator, container: Locator): Promise<boolean> {
  const [inner, outer] = [await element.boundingBox(), await container.boundingBox()];
  if (!inner || !outer) return false;
  return inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;
}
// Whether two elements stand side by side: on one line, the first to the left of the second.
export async function sideBySide(first: Locator, second: Locator): Promise<boolean> {
  const [a, b] = [await first.boundingBox(), await second.boundingBox()];
  if (!a || !b) return false;
  return a.x + a.width <= b.x + 1 && a.y < b.y + b.height && b.y < a.y + a.height;
}
// Whether an element's words are written in red, as a refusal is.
export const inRed = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const [red = 0, green = 0, blue = 0] = (getComputedStyle(e).color.match(/\d+/g) ?? []).map(Number);
    return red > 120 && red > 2 * green && red > 2 * blue;
  });
// Whether the keyboard is on something inside an element.
export const keyboardInside = (element: Locator): Promise<boolean> => element.evaluate((e) => e.contains(document.activeElement) && document.activeElement !== e);

// The share of the window's height an element takes: about a half is 0.5.
export const shareOfHeight = (element: Locator): Promise<number> => element.evaluate((e) => e.getBoundingClientRect().height / window.innerHeight);
// Whether something else lies over the middle of an element, so that the pointer cannot press it.
export const covered = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const box = e.getBoundingClientRect();
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return top !== null && !e.contains(top);
  });
// Whether an element is in the page for a screen reader only: a point wide, not on show.
export const unseen = (element: Locator): Promise<boolean> => element.evaluate((e) => e.getBoundingClientRect().width <= 1 && e.getBoundingClientRect().height <= 1);
// Whether an element is marked by a bar at its left side.
export const barAtSide = (element: Locator): Promise<boolean> => element.evaluate((e) => parseFloat(getComputedStyle(e).borderLeftWidth) >= 2);
// Whether a box holds more than its height shows, so that it scrolls up and down.
export const scrollsUpAndDown = (box: Locator): Promise<boolean> => box.evaluate((e) => e.scrollHeight > e.clientHeight + 1);
// Whether the first of two elements stands to the left of the second, by their middles.
export async function leftOf(first: Locator, second: Locator): Promise<boolean> {
  const [a, b] = [await first.boundingBox(), await second.boundingBox()];
  return a !== null && b !== null && a.x + a.width / 2 < b.x + b.width / 2;
}

// The seven days of the week: side by side at a desktop's width; at a phone's they scroll
// sideways inside their box. The page itself scrolls at neither.
export async function daysAreLaidOut(page: Page, daysBox: Locator): Promise<void> {
  expect({ daysScroll: await scrollsSideways(daysBox), pageScrolls: await pageScrollsSideways(page) }).toEqual({ daysScroll: PHONE, pageScrolls: false });
}
