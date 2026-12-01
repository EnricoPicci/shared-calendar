import type { Locator, Page } from 'playwright';
import { MODE } from './mode';

// What a check asks of the layout, by the width of the run: 1280 for a desktop, 390 for a phone.
export const PHONE = MODE.width < 500;

// Whether the page itself scrolls sideways: it never may.
export const pageScrollsSideways = (page: Page): Promise<boolean> => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);

// Whether a box holds more than its width shows, so that it scrolls sideways inside itself.
export const scrollsSideways = (box: Locator): Promise<boolean> => box.evaluate((element) => element.scrollWidth > element.clientWidth + 1);

// Whether an element lies between the window's left and right edges, wherever it is up or down
// the page: nothing of it is cut at a side.
export const withinWidth = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const box = e.getBoundingClientRect();
    return box.width > 0 && box.left >= 0 && box.right <= document.documentElement.clientWidth + 1;
  });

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

// Whether an element's words are written in blue.
export const inBlue = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const [red = 0, green = 0, blue = 0] = (getComputedStyle(e).color.match(/\d+/g) ?? []).map(Number);
    return blue > red + 60 && blue > green + 60;
  });

// Some blocks stand side by side with the same width each, none over another, all at the left
// of the thing named last.
export async function evenlyBeside(blocks: Locator, then: Locator): Promise<boolean> {
  const boxes = (await blocks.evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((box) => ({ left: box.left, right: box.right, top: box.top })))).sort((a, b) => a.left - b.left);
  const last = await then.boundingBox();
  if (!last || boxes.length === 0) return false;
  const width = boxes[0]!.right - boxes[0]!.left;
  return boxes.every((box, index) => {
    const next = boxes[index + 1];
    return Math.abs(box.right - box.left - width) <= 2 && Math.abs(box.top - boxes[0]!.top) <= 1 && box.right <= (next ? next.left : last.x) + 1;
  });
}

// An element's background is drawn with stripes, and its colour has no hue: grey and hatched.
export const greyAndHatched = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const style = getComputedStyle(e);
    const [red, green, blue] = (style.backgroundColor.match(/\d+/g) ?? []).map(Number);
    return style.backgroundImage.includes('gradient') && Math.max(red!, green!, blue!) - Math.min(red!, green!, blue!) <= 16;
  });

// An element has a double border.
export const doubleBorder = (element: Locator): Promise<boolean> => element.evaluate((e) => getComputedStyle(e).borderTopStyle === 'double');

// How tall an element is, in pixels.
export const heightOf = (element: Locator): Promise<number> => element.evaluate((e) => e.getBoundingClientRect().height);

// What an element says is on one line: it is no taller than a line and a half of its text.
export const onOneLine = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const style = getComputedStyle(e);
    const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.3;
    const inner = e.getBoundingClientRect().height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth);
    return inner <= line * 1.5 + 1;
  });

// Words too long for their element end in "…" and do not break or spill.
export const endsInDots = (element: Locator): Promise<boolean> => element.evaluate((e) => getComputedStyle(e).textOverflow === 'ellipsis' && getComputedStyle(e).overflow.includes('hidden'));

// A list shows its whole value: nothing of it is cut at its right.
export const showsItsValue = (list: Locator): Promise<boolean> => list.evaluate((e) => e.scrollWidth <= e.clientWidth + 1);

// An element's words are green.
export const inGreen = (element: Locator): Promise<boolean> =>
  element.evaluate((e) => {
    const [red = 0, green = 0, blue = 0] = (getComputedStyle(e).color.match(/\d+/g) ?? []).map(Number);
    return green > 80 && green > 1.5 * red && green > 1.2 * blue;
  });

// At a phone's width a card takes the width of the window (nine tenths of it at least); at a
// wider window there is nothing to ask of it.
export const takesTheWidth = (element: Locator): Promise<boolean> => element.evaluate((e, phone) => !phone || e.getBoundingClientRect().width >= 0.9 * window.innerWidth, PHONE);
