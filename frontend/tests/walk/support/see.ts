import type { Locator } from 'playwright';

// What a check waits to see. Each waits on a state of the page, never on time: `expect.poll`
// asks again until the answer is the expected one or the check's time is over, and then fails
// with what it last saw.

const WAIT = { timeout: 15_000 };

// The words of an element become `expected`.
export const says = (element: Locator, expected: string): Promise<void> => expect.poll(() => element.innerText(), WAIT).toBe(expected);
// A field comes to hold `expected`.
export const holds = (field: Locator, expected: string): Promise<void> => expect.poll(() => field.inputValue(), WAIT).toBe(expected);
// An element is shown, or is not (hidden, or not in the page).
export const shown = (element: Locator): Promise<void> => element.waitFor({ state: 'visible', ...WAIT });
export const gone = (element: Locator): Promise<void> => element.waitFor({ state: 'hidden', ...WAIT });
// A button or a field can be used, or cannot.
export const usable = (element: Locator): Promise<void> => expect.poll(() => element.isEnabled(), { ...WAIT, message: `out of use: ${String(element)}` }).toBe(true);
export const outOfUse = (element: Locator): Promise<void> => expect.poll(() => element.isDisabled(), { ...WAIT, message: `still usable: ${String(element)}` }).toBe(true);
// The keyboard comes to be on an element.
export const keyboardOn = (element: Locator): Promise<void> => expect.poll(() => element.evaluate((e) => e === document.activeElement), { ...WAIT, message: `the keyboard is not on ${String(element)}` }).toBe(true);
// Any other answer that must become `expected`.
export const becomes = <T>(read: () => T | Promise<T>, expected: T): Promise<void> => expect.poll(read, WAIT).toEqual(expected);
