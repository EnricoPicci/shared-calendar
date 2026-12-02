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

// The window made shorter, as a phone's is under its browser's bars, so that a week of ten hours
// does not fit in it; and given back its height.
export const shortWindow = (page: Page): Promise<void> => page.setViewportSize({ width: MODE.width, height: 560 });
export const fullWindow = (page: Page): Promise<void> => page.setViewportSize({ width: MODE.width, height: MODE.height });
// The window scrolled down by a person, as far as the page goes, and back to its top.
export const scrollToEnd = (page: Page): Promise<void> => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
export const scrollToTop = (page: Page): Promise<void> => page.evaluate(() => window.scrollTo(0, 0));
// Whether the page is scrolled down, so that something at its top is out of the window.
export const scrolledDown = (page: Page): Promise<boolean> => page.evaluate(() => window.scrollY > 0);
// Whether an element stands at the window's top edge.
export const atWindowTop = (element: Locator): Promise<boolean> => element.evaluate((e) => Math.abs(e.getBoundingClientRect().top) <= 1);
// Whether an element is out of the window, above it.
export const aboveWindow = (element: Locator): Promise<boolean> => element.evaluate((e) => e.getBoundingClientRect().bottom <= 0);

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

// At a phone's width a card takes the width: all that its parent gives it inside the parent's
// own margins. At a wider window there is nothing to ask of it.
export const takesTheWidth = (element: Locator): Promise<boolean> =>
  element.evaluate((e, phone) => {
    if (!phone || e.parentElement === null) return true;
    const style = getComputedStyle(e.parentElement);
    const room = e.parentElement.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return e.getBoundingClientRect().width >= room - 1;
  }, PHONE);

// The rows some named things stand on, from the top, each row from the left: a thing is on a row
// when its middle is within the row's height. Things not on show, or that say nothing, are left out.
export async function rowsOf(things: Record<string, Locator>): Promise<string[][]> {
  const boxes: { name: string; x: number; top: number; bottom: number }[] = [];
  for (const [name, thing] of Object.entries(things)) {
    if (!(await thing.isVisible()) || (await thing.innerText()).trim() === '') continue;
    const box = (await thing.boundingBox())!;
    boxes.push({ name, x: box.x, top: box.y, bottom: box.y + box.height });
  }
  const rows: { top: number; bottom: number; things: typeof boxes }[] = [];
  for (const box of boxes.sort((a, b) => a.top + a.bottom - (b.top + b.bottom))) {
    const middle = (box.top + box.bottom) / 2;
    const row = rows.find((candidate) => middle >= candidate.top && middle <= candidate.bottom);
    if (row) {
      row.things.push(box);
      row.top = Math.min(row.top, box.top);
      row.bottom = Math.max(row.bottom, box.bottom);
    } else rows.push({ top: box.top, bottom: box.bottom, things: [box] });
  }
  return rows.map((row) => row.things.sort((a, b) => a.x - b.x).map((box) => box.name));
}

// Whether none of some things lies over another of them.
export async function noneOverAnother(things: Locator[]): Promise<boolean> {
  const boxes = (await Promise.all(things.map(async (thing) => ((await thing.isVisible()) ? thing.boundingBox() : null)))).filter((box) => box !== null);
  return boxes.every((a, i) => boxes.slice(i + 1).every((b) => a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1 || a.y + a.height <= b.y + 1 || b.y + b.height <= a.y + 1));
}

// A row of a list with its buttons: the buttons stand together at the row's right end, and
// under the row's words at a phone's width, where a row has no room for both on one line.
export async function buttonsAtTheEnd(row: Locator, words: Locator, buttons: Locator): Promise<boolean> {
  const [whole, text, group] = [await row.boundingBox(), await words.boundingBox(), await buttons.boundingBox()];
  if (!whole || !text || !group) return false;
  const atTheEnd = whole.x + whole.width - (group.x + group.width) < 24;
  return atTheEnd && (!PHONE || group.y >= text.y + text.height - 1);
}

// Whether a word may be broken in the middle to fit its place.
export const breaksWords = (element: Locator): Promise<boolean> => element.evaluate((e) => getComputedStyle(e).wordBreak === 'break-all');

// The header of a signed-in person, by its pieces' names: on two rows at a phone's width, as
// `rows` names them, and on one row at a desktop's; no piece lies over another and no word is
// broken in the middle. A calendar's name too long for its row ends with "…", and at a phone's
// width so does the address signed in with.
export async function headerIsLaidOut(pieces: Record<'calendarName' | 'username', Locator> & Record<string, Locator>, rows: string[][]): Promise<void> {
  expect(await rowsOf(pieces)).toEqual(PHONE ? rows : [rows.flat()]);
  expect(await noneOverAnother(Object.values(pieces))).toBe(true);
  for (const piece of Object.values(pieces)) expect(await breaksWords(piece)).toBe(false);
  expect(await endsInDots(pieces.calendarName)).toBe(true);
  if (PHONE) expect(await endsInDots(pieces.username)).toBe(true);
}

// Whether a row's words and its buttons share one line, where a row has the room: at a
// desktop's width, in a language of the page. At a phone's width, and in the padded test
// language a third longer, the buttons may take a line of their own, and nothing is asked.
export const onOneLineWhereThereIsRoom = async (words: Locator, buttons: Locator): Promise<boolean> => PHONE || MODE.padded || sideBySide(words, buttons);

// Whether a narrow place shows its whole text, where it can: the padded test language is a
// third longer than any text such a place was made for, and nothing is asked of it there.
export const wholeWhereItCan = async (place: Locator): Promise<boolean> => MODE.padded || showsItsValue(place);

// How many lines an element's words are laid out on.
export const linesOf = (element: Locator): Promise<number> =>
  element.evaluate((e) => {
    const range = document.createRange();
    range.selectNodeContents(e);
    return new Set([...range.getClientRects()].filter((box) => box.width > 0).map((box) => Math.round(box.top))).size;
  });

// Whether an element's words are on one line at a phone's width, where the days of the week
// are wide enough for it, in a language of the page. A desktop's narrower day may break them,
// and so may the padded test language, a third longer: nothing is asked there.
export const onOneLineAtAPhone = async (element: Locator): Promise<boolean> => !PHONE || MODE.padded || (await linesOf(element)) === 1;
