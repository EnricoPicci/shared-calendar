import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Locator } from 'playwright';
import { PADDED_CLOSE, PADDED_OPEN } from '../../../src/texts/padded';
import { PAGE_TEXTS } from '../../../src/texts/texts';
import { MODE } from './mode';
import { eventually } from './see';
import type { Window } from './window';
import { OTHER_LANGUAGE } from './words';

// The look of a screen, as docs/FRONTEND_WALK.md section 1 asks at every screen and its section
// 6.7 in every language: the page does not scroll sideways, every dialog is in the window with
// its buttons and fields in it, no button, field or heading is past the window's edge, no text
// is cut, no button lies over another, and every word is of the language of the run. A check
// looks at each screen and dialog on its way and asks at its end that nothing was found.

// What a person typed, or the server worded, and so is in no language of the page: addresses,
// the names of the seed's people, calendars and types, what the walk itself writes, the time
// zone, the notes of the seed's appointments, the two names in the assistant's sentence.
const TYPED = [
  /[\w.+-]+@example\.com/g,
  /[a-z]•••@example\.com/g,
  /Europe\/Rome/g,
  /walk-[\w-]+( \w+)*/gi,
  /Walk \S+( a name long enough to wrap)?/g,
  /Studio Ada|Studio Bruno|Piscina|Studio|Sala/g,
  /Alice|Liddell|Carla|Fracci|Ada|Lovelace|Bruno|Munari|Grace|Hopper|Dario|Fo\b/g,
  /(Via|Piazza|Viale|Corso|Largo) [^\n⟦]*|\d{5} \w+/g,
  /Bring the forms|First lesson|Second lesson|In the other calendar/g,
  /Claude|Anthropic/g,
];

// Every text of a language that is a plain sentence (not one made with a value).
function sentences(value: unknown, into = new Set<string>()): Set<string> {
  if (typeof value === 'string') into.add(value);
  else if (typeof value === 'object' && value !== null) for (const [key, inner] of Object.entries(value)) if (key !== 'locale') sentences(inner, into);
  return into;
}
const OWN = sentences(PAGE_TEXTS[MODE.language]);
// The sentences of the other language of the two that this one says in other words.
const OTHERS = [...sentences(PAGE_TEXTS[OTHER_LANGUAGE])].filter((sentence) => !OWN.has(sentence));

// What is left of a padded text once its marked parts and what a person typed are taken away:
// letters left over are a text the page did not take from its texts.
function unpadded(text: string): string {
  let left = text;
  for (let depth = 0; depth < 4; depth += 1) left = left.replace(new RegExp(`${PADDED_OPEN}[^${PADDED_OPEN}${PADDED_CLOSE}]*${PADDED_CLOSE}`, 'g'), '');
  for (const typed of TYPED) left = left.replace(typed, '');
  return left;
}

// The words that are wrong among the texts on show, for the mode of the run.
function wrongWords(texts: string[]): string[] {
  if (MODE.padded) return texts.filter((text) => /[A-Za-zÀ-ÿ]{2,}/.test(unpadded(text))).map((text) => `not from the texts: "${text.slice(0, 60)}"`);
  return texts.filter((text) => OTHERS.includes(text)).map((text) => `in the other language: "${text.slice(0, 60)}"`);
}

const SHOTS = resolve(import.meta.dirname, '..', 'shots');

// What the page shows, read in one look: the faults of its layout and every text on show.
// `accepted` marks the things whose cut is accepted, by an attribute set on them just before.
const ACCEPTED = 'data-walk-cut-accepted';
async function read(window: Window): Promise<{ faults: string[]; texts: string[]; language: string }> {
  return window.page.evaluate((accepted) => {
    const onShow = (element: Element): boolean => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== 'hidden' && element.closest('[hidden]') === null;
    };
    const named = (element: Element): string => `${element.tagName.toLowerCase()} "${(element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
    // A thing inside a box that scrolls sideways on its own (the days of the week, the
    // navigation at a phone's width) may lie past an edge: the box brings it in. A dialog is no
    // such box: what does not fit in it is out of a person's sight.
    const inScrollingBox = (element: Element): boolean => {
      for (let box = element.parentElement; box !== null && box !== document.body && box.tagName !== 'DIALOG'; box = box.parentElement) {
        const scroll = getComputedStyle(box).overflowX;
        if ((scroll === 'auto' || scroll === 'scroll') && box.scrollWidth > box.clientWidth + 1) return true;
      }
      return false;
    };
    const faults = new Set<string>();
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > width + 1) faults.add('the page scrolls sideways');
    for (const dialog of document.querySelectorAll('dialog[open]')) {
      const frame = dialog.getBoundingClientRect();
      if (frame.left < -1 || frame.right > width + 1) faults.add('a dialog is wider than the window');
      if (dialog.scrollWidth > dialog.clientWidth + 1) faults.add('a dialog scrolls sideways');
      for (const inner of dialog.querySelectorAll('button, input, select, textarea')) {
        if (!onShow(inner) || inScrollingBox(inner)) continue;
        const box = inner.getBoundingClientRect();
        if (box.left < frame.left - 1 || box.right > frame.right + 1) faults.add(`outside its dialog: ${named(inner)}`);
      }
    }
    for (const thing of document.querySelectorAll('button, a, input, select, textarea, label, h1, h2, h3, h4')) {
      if (!onShow(thing) || inScrollingBox(thing)) continue;
      const box = thing.getBoundingClientRect();
      if (box.left < -1 || box.right > width + 1) faults.add(`past the window's edge: ${named(thing)}`);
    }
    // A text is cut when its place hides what does not fit and does not end it with "…".
    for (const thing of document.querySelectorAll('button, a, label, h1, h2, h3, h4, p, span, strong, dt, dd, li')) {
      if (!onShow(thing) || thing.closest(`[${accepted}]`) !== null) continue;
      if (![...thing.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '')) continue;
      // A text for a screen reader only is a point wide on purpose.
      const box = thing.getBoundingClientRect();
      if (box.width <= 1 && box.height <= 1) continue;
      const style = getComputedStyle(thing);
      if (style.overflowX !== 'visible' && style.textOverflow !== 'ellipsis' && thing.scrollWidth > thing.clientWidth + 1) faults.add(`cut: ${named(thing)}`);
    }
    // The buttons, links and fields of one row, of the header, of a toolbar or of a dialog's
    // row of buttons do not lie over one another.
    for (const group of document.querySelectorAll('li, header, .toolbar, .actions, .row-buttons')) {
      if (!onShow(group)) continue;
      const boxes = [...group.querySelectorAll('button, a, input, select')].filter(onShow).map((thing) => thing.getBoundingClientRect());
      const over = boxes.some((a, i) => boxes.slice(i + 1).some((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
      if (over) faults.add(`one thing over another in: ${named(group)}`);
    }
    // Every text on show: the words of each element that holds some of its own, and what a
    // screen reader or an empty field says in an element's place.
    const texts = new Set<string>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (parent === null || (node.textContent ?? '').trim() === '') continue;
      if (parent.closest('template, script, style, option:not(:checked)') !== null || !onShow(parent)) continue;
      texts.add((parent.textContent ?? '').trim());
    }
    for (const thing of document.querySelectorAll('[aria-label], [placeholder], [title]')) {
      if (thing.closest('[hidden], template') !== null) continue;
      for (const name of ['aria-label', 'placeholder', 'title']) {
        const value = thing.getAttribute(name);
        if (value !== null && value.trim() !== '') texts.add(value.trim());
      }
    }
    return { faults: [...faults], texts: [...texts], language: document.documentElement.lang };
  }, ACCEPTED);
}

// The looks of one person's screens in a check. `at` looks at the screen or dialog on show and
// keeps what it finds, named by the place, and takes a picture of it for a person to see
// (tests/walk/shots/, out of git); `found` is everything kept, for the check's last line.
// `cutAccepted` names things whose text may be cut on this look.
export function looks(window: Window, who: string): { at: (place: string, cutAccepted?: Locator[]) => Promise<void>; found: string[] } {
  const found: string[] = [];
  mkdirSync(SHOTS, { recursive: true });
  return {
    found,
    at: async (place, cutAccepted = []) => {
      for (const thing of cutAccepted) await thing.evaluateAll((all, name) => all.forEach((one) => one.setAttribute(name, '')), ACCEPTED);
      const { faults, texts, language } = await read(window);
      const problems = [...faults, ...wrongWords(texts)];
      if (language !== MODE.language) problems.push(`the page says its language is "${language}"`);
      // The padded language is really on: a screen with no mark at all would pass its rule.
      if (MODE.padded && !texts.some((text) => text.startsWith(PADDED_OPEN))) problems.push('no text is padded');
      for (const problem of problems) found.push(`${place}: ${problem}`);
      await window.page.screenshot({ path: resolve(SHOTS, `${MODE.name} ${who} ${place}.png`.replace(/[^\w. -]+/g, '_')) });
    },
  };
}

// The things whose text may be cut in the padded language only, where a place as narrow as a
// tab cannot hold a text a third longer (docs/MULTILANGUAGE_PLAN.md section 8).
export const whenPadded = (...things: Locator[]): Locator[] => (MODE.padded ? things : []);

// The texts some part of the page holds include each of `expected`, whole: the words a check
// names, each at the place it stands.
export const holdsWords = (part: Locator, expected: string[]): Promise<void> =>
  eventually(async () => {
    const texts = await part.evaluate((root) => {
      const out: string[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = (node.textContent ?? '').trim();
        if (text !== '' && node.parentElement?.closest('[hidden], template') == null) out.push(text);
      }
      return out;
    });
    for (const words of expected) expect(texts, String(part)).toContain(words);
  });
