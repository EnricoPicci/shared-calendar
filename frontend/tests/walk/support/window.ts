import { chromium, type Browser, type Page } from 'playwright';
import { MODE } from './mode';

// A window of the walk: a browser context of its own (its own storage, so its own person), its
// page, and what the page did that a check may ask about: the requests it sent to the API and to
// Cognito, in the order it sent them, and the errors of its console.
export type Sent = {
  method: string;
  // The address after the host, with its query: `/api/me`, `/cognito/`.
  path: string;
  // The last part of Cognito's `X-Amz-Target` header (`RevokeToken`), empty for the API.
  target: string;
  body: string | null;
  // The answer's status; `null` until it comes, 0 when the request failed.
  status: number | null;
  // The answer's body, once it has been read.
  answer?: string;
};
export type Window = { page: Page; sent: Sent[]; errors: string[] };

const PAGE_URL = process.env.WALK_URL ?? 'http://localhost:5173/';

let browser: Browser | undefined;

// The browser of a file of the walk: started before its first check, closed after its last.
export function useBrowser(): void {
  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
  });
  afterAll(async () => {
    await browser?.close();
    browser = undefined;
  });
}

// Opens a window on the page, in the mode of the run: its size, and its language as the
// browser's own, which the page takes when it remembers none. `browserLanguage` names another
// first language for the browser (`de-DE`), for a check that is about that.
export async function openWindow(browserLanguage?: string): Promise<Window> {
  if (!browser) throw new Error('No browser: the file must call useBrowser() first.');
  const context = await browser.newContext({
    viewport: { width: MODE.width, height: MODE.height },
    locale: browserLanguage ?? (MODE.language === 'it' ? 'it-IT' : 'en-GB'),
  });
  const page = await context.newPage();
  const sent: Sent[] = [];
  const errors: string[] = [];
  const byRequest = new Map<unknown, Sent>();
  page.on('request', (request) => {
    const path = request.url().replace(/^https?:\/\/[^/]+/, '');
    if (!path.startsWith('/api/') && !path.startsWith('/cognito')) return;
    const entry: Sent = {
      method: request.method(),
      path,
      target: (request.headers()['x-amz-target'] ?? '').split('.').pop() ?? '',
      body: request.postData(),
      status: null,
    };
    sent.push(entry);
    byRequest.set(request, entry);
  });
  page.on('response', (response) => {
    const entry = byRequest.get(response.request());
    if (!entry) return;
    entry.status = response.status();
    // The answer's body is read when it has come; a page that left meanwhile gives none.
    void response.text().then((text) => { entry.answer = text; }, () => undefined);
  });
  page.on('requestfailed', (request) => {
    const entry = byRequest.get(request);
    if (entry) entry.status = 0;
  });
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
  await page.goto(PAGE_URL + (MODE.padded ? '?padded' : ''));
  return { page, sent, errors };
}

// The requests a window sent from a moment on: `mark` is taken before the action, `since` read
// after it. A request is in the list as soon as the page sends it.
export const mark = (window: Window): number => window.sent.length;
export const since = (window: Window, from: number): Sent[] => window.sent.slice(from);

// A request in a few words, for the message of a check that fails: `POST /cognito/ RevokeToken 200`.
export const inWords = (request: Sent): string => [request.method, request.path, request.target, request.status ?? 'no answer yet'].filter((part) => part !== '').join(' ');

// Holds the requests of a window to an address (a pattern such as `**/api/calendars/*/mail`)
// until the answer is let go, so that a check can look at the page while a call is under way.
// `only` picks which of them to hold, by Cognito's target (`InitiateAuth`). The function it
// answers lets the held requests go and holds no more.
export async function hold(window: Window, address: string, only?: string): Promise<() => Promise<void>> {
  let letGo = (): void => {};
  const held = new Promise<void>((resolve) => {
    letGo = resolve;
  });
  // The requests being answered: the route is taken away only when each has gone on.
  const going: Promise<void>[] = [];
  await window.page.route(address, (route) => {
    const waits = only === undefined || (route.request().headers()['x-amz-target'] ?? '').endsWith(only);
    const gone = (waits ? held : Promise.resolve()).then(() => route.continue());
    going.push(gone);
    return gone;
  });
  return async () => {
    letGo();
    await Promise.all(going);
    await window.page.unroute(address);
  };
}

// Takes the window off the network, or puts it back: what "go offline" asks of a browser.
export const offline = (window: Window, off: boolean): Promise<void> => window.page.context().setOffline(off);

// The person comes back to the tab: a headless browser never hides its page, so the page is
// sent the event of a tab shown again, which is what it listens to.
export const backToTheTab = (window: Window): Promise<void> =>
  window.page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

// Remembers the page as it is loaded now, and answers the question whether it is still that
// load: a reload, or a move to another address of the page, makes it another.
export async function rememberLoad(window: Window): Promise<() => Promise<boolean>> {
  await window.page.evaluate(() => {
    Reflect.set(globalThis, 'walkLoad', true);
  });
  return () => window.page.evaluate(() => Reflect.get(globalThis, 'walkLoad') === true);
}
