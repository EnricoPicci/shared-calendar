import type { Locator } from 'playwright';

// What a check waits to see. Each waits on a state of the page, never on a length of time: the
// page is asked again until the answer is the expected one, or the time allowed is over, and
// then the wait fails with what it last saw.

const TIME_ALLOWED = 15_000;
const BETWEEN_LOOKS = 40;

// Looks until `look` passes: `look` reads the page and throws when it is not as expected yet.
// It works inside a check and in what comes before one (the set-up of a file).
export async function eventually(look: () => Promise<void> | void, timeAllowed = TIME_ALLOWED): Promise<void> {
  const end = Date.now() + timeAllowed;
  for (;;) {
    try {
      await look();
      return;
    } catch (error) {
      if (Date.now() >= end) throw error;
      await new Promise((resolve) => setTimeout(resolve, BETWEEN_LOOKS));
    }
  }
}

// The words of an element become `expected`.
export const says = (element: Locator, expected: string): Promise<void> => eventually(async () => expect(await element.innerText(), String(element)).toBe(expected));
// The words of an element, with every run of white space as one space.
export const saysInOneLine = (element: Locator, expected: string): Promise<void> => eventually(async () => expect((await element.innerText()).replace(/\s+/g, ' ').trim(), String(element)).toBe(expected));
// The words of an element come to match a pattern.
export const saysLike = (element: Locator, pattern: RegExp): Promise<void> => eventually(async () => expect(await element.innerText(), String(element)).toMatch(pattern));
// A field comes to hold `expected`.
export const holds = (field: Locator, expected: string): Promise<void> => eventually(async () => expect(await field.inputValue(), String(field)).toBe(expected));
// An element is shown, or is not (hidden, or not in the page).
export const shown = (element: Locator): Promise<void> => element.waitFor({ state: 'visible', timeout: TIME_ALLOWED });
export const gone = (element: Locator): Promise<void> => element.waitFor({ state: 'hidden', timeout: TIME_ALLOWED });
// A button or a field can be used, or cannot.
export const usable = (element: Locator): Promise<void> => eventually(async () => expect(await element.isEnabled(), `out of use: ${String(element)}`).toBe(true));
export const outOfUse = (element: Locator): Promise<void> => eventually(async () => expect(await element.isDisabled(), `still usable: ${String(element)}`).toBe(true));
// The keyboard comes to be on an element.
export const keyboardOn = (element: Locator): Promise<void> =>
  eventually(async () => expect(await element.evaluate((e) => e === document.activeElement), `the keyboard is not on ${String(element)}`).toBe(true));
// Any other answer that must become `expected`.
export const becomes = <T>(read: () => T | Promise<T>, expected: T): Promise<void> => eventually(async () => expect(await read()).toEqual(expected));

// A sentence of the page that holds a value the check does not know (a moment, a name), as a
// pattern: `shaped((when) => words.appointment.until(when))` is that sentence with anything in
// the value's place.
export const shaped = (sentence: (value: string) => string): RegExp => {
  const [before = '', after = ''] = sentence('\u0000').split('\u0000');
  const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escape(before)}.+${escape(after)}$`, 's');
};
