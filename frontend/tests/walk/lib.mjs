// Helpers of the walk of docs/FRONTEND_WALK.md, driven by Playwright: the browser and its
// windows, the record of a check, the page's places, the dates, the mails. What a green run of
// these scripts proves, and what it does not, is in README.md of this folder.
import { chromium } from 'playwright';
import { appendFileSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { addDays, localDateOf, toInstant } from '../../../shared/src/calendar/time.ts';
import { datesFor, firstOfMonthBefore } from './dates.mjs';
// The repository's root, three folders above this one.
export const REPO = resolve(import.meta.dirname, '..', '..', '..');

export const URL = 'http://localhost:5173/';
export const TAG = process.env.TAG ?? 'w1';
export const WIDTH = Number(process.env.WIDTH ?? 1280);
// The mode of the run, a width and a language, as run.mjs names it: it goes into every line of
// the results, so that the same check walked in two modes is two lines.
export const MODE = process.env.MODE ?? `${WIDTH} en`;
export const HEIGHT = WIDTH < 500 ? 844 : 800;
export const DIR = new globalThis.URL('.', import.meta.url).pathname;
const RESULTS = `${DIR}results-${TAG}.jsonl`;

export const PW = {
  alice: 'Alice-Local-Pass-1!', admin: 'Admin-Local-Pass-1!', bruno: 'Bruno-Local-Pass-1!',
  carla: 'Carla-Local-Pass-1!', dario: 'Dario-Local-Pass-1!', superuser: 'Super-Local-Pass-1!',
};
export const ADA = '00000000000000000000000000';
export const BRUNO = '00000000000000000000000001';
export const USER_PW = `Walk-${TAG}-User-2?`;

let browser;
export async function start() {
  browser = await chromium.launch({ headless: true });
  return browser;
}
export async function stop() { await browser?.close(); }

// A person in a window of their own: a context (its own storage), a page, its requests and console.
export async function person(name = 'p', opts = {}) {
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, locale: opts.locale ?? 'en-GB', ...opts.context });
  const page = await context.newPage();
  page.reqs = [];
  page.logs = [];
  page.on('requestfinished', async (r) => {
    const res = await r.response();
    page.reqs.push({ m: r.method(), u: r.url(), s: res?.status(), body: r.postData(), t: r.headers()['x-amz-target'] });
  });
  page.on('requestfailed', (r) => page.reqs.push({ m: r.method(), u: r.url(), s: 'failed', t: r.headers()['x-amz-target'] }));
  page.on('console', (m) => page.logs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => page.logs.push(`pageerror: ${e.message}`));
  page.name = name;
  await page.goto(URL + (opts.query ?? ''));
  return page;
}

// The requests of interest since a mark: the API and Cognito's, not the page's own files.
export function mark(page) { return page.reqs.length; }
export function since(page, at) {
  return page.reqs.slice(at).filter((r) => r.u.includes(':3000') || r.u.includes(':9229') || r.u.includes('/api/') || r.u.includes('/cognito'));
}
export const short = (r) => `${r.m} ${r.u.replace(/^https?:\/\/[^/]+/, '')}${r.t ? ' ' + r.t.split('.').pop() : ''} ${r.s}`;

export function ck(n, ok, note = '') {
  const line = { n: String(n), ok: Boolean(ok), note, width: WIDTH, mode: MODE, at: new Date().toISOString() };
  appendFileSync(RESULTS, JSON.stringify(line) + '\n');
  console.log(`${ok ? 'yes' : 'NO '} ${n} ${note}`);
  return ok;
}
// Records a check that cannot be walked on this day because of its own text: neither yes nor no.
export function notToday(n, note) {
  const line = { n: String(n), ok: null, note: `not walked today, by its text: ${note}`, width: WIDTH, mode: MODE, at: new Date().toISOString() };
  appendFileSync(RESULTS, JSON.stringify(line) + '\n');
  console.log(`--- ${n} ${line.note}`);
}
export function results() {
  try { return readFileSync(RESULTS, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; }
}

export async function shot(page, name) {
  await page.screenshot({ path: `${DIR}shots/${TAG}-${WIDTH}-${name}.png`, fullPage: false });
}

export async function noSideScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
}

export async function signIn(page, who, password) {
  const email = who.includes('@') ? who : `${who}@example.com`;
  await page.locator('#login form.sign-in input[name=email]').fill(email);
  await page.locator('#login form.sign-in input[name=password]').fill(password ?? PW[who]);
  await page.locator('#login form.sign-in button.primary').click();
}
export async function signedIn(page) {
  await page.locator('#app').waitFor({ state: 'visible', timeout: 30000 });
}
export async function signOut(page) {
  await page.locator('#app header button.sign-out').click();
  await page.locator('#login').waitFor({ state: 'visible' });
}
export async function nav(page, text) {
  await page.locator('#app nav a.nav-link', { hasText: new RegExp(`^${text}$`) }).click();
}
export const header = (page) => page.locator('#app header.bar').innerText();
export const navLinks = (page) => page.locator('#app nav a.nav-link').allInnerTexts();
export const hash = (page) => page.evaluate(() => location.hash);

// The visible screen section.
export const screen = (page) => page.locator('main.screen > section:not([hidden])');
export const openDialog = (page) => page.locator('dialog[open]');

// The week: a day's column by its index (0 = Monday) and a block in it by the text it starts with.
export const day = (page, i) => page.locator('#week .days .day').nth(i);
export const slot = (page, i, time) => day(page, i).locator('button.slot', { hasText: time });
export const appt = (page, i, text) => /^\d\d:\d\d$/.test(text)
  ? day(page, i).locator('button.appointment').filter({ has: page.locator('.time', { hasText: new RegExp('^' + text) }) })
  : day(page, i).locator('button.appointment', { hasText: text });
export async function weekReady(page) {
  await page.locator('#week .loading').waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(150);
}
export async function nextWeek(page, n = 1) {
  for (let i = 0; i < n; i++) { await page.locator('#week button.next').click(); await weekReady(page); }
}
export async function today(page) { await page.locator('#week button.today').click(); await weekReady(page); }

// The temporary password cognito-local printed last, for an invitation.
export function lastCode() {
  const out = execSync("docker logs shared-calendar-cognito-1 2>&1 | grep -A6 'Confirmation Code' | tail -7").toString();
  const m = out.match(/Code:\s+(\S+)/);
  return m?.[1];
}
// The forgotten password's code of an account, read from cognito-local's database.
export function codeOf(email) {
  const dir = `${REPO}/backend/.cognito/db/`;
  for (const f of execSync(`ls ${dir}`).toString().split('\n').filter((x) => x.startsWith('local_'))) {
    const j = JSON.parse(readFileSync(dir + f, 'utf8'));
    for (const u of Object.values(j.Users ?? {})) {
      const mail = (u.Attributes ?? []).find((a) => a.Name === 'email')?.Value;
      if (mail === email && u.ConfirmationCode) return u.ConfirmationCode;
    }
  }
  return undefined;
}

// The fake mail's mails, newest first.
export async function mails(to) {
  const r = await fetch(`http://localhost:8025/mails${to ? `?to=${encodeURIComponent(to)}` : ""}`).catch(() => null);
  if (!r?.ok) return [];
  return (await r.json()).mails;
}
export async function xlsx(m, n = 0) {
  const { default: read } = await import(`${REPO}/node_modules/read-excel-file/node/index.js`);
  const sheets = await read(Buffer.from(m.attachments[n].content, "base64"));
  const rows = sheets[0].data;
  rows.sheetName = sheets[0].sheet ?? sheets[0].name;
  return rows;
}

// The dates, by the rules of docs/FRONTEND_WALK.md section 1 ("Dates"), with the calendar's own
// arithmetic, in the calendar's time zone: the local stack leaves it at Europe/Rome.
export const ZONE = 'Europe/Rome';
export { addDays, firstOfMonthBefore };
export const TODAY = localDateOf(new Date().toISOString(), ZONE);
const DATES = datesFor(TODAY);
// The date so many days from today (before it, when negative).
export const romeDate = (offsetDays = 0) => addDays(TODAY, offsetDays);
export const TODAY_INDEX = DATES.todayIndex;
export const MONDAY = DATES.monday;
export const NEXT_MONDAY = DATES.nextMonday;
export const NEXT_SUNDAY = DATES.nextSunday;
// A day of next week by its column.
export const nextWeekDay = (column) => addDays(NEXT_MONDAY, column);
// The walk's date is a Wednesday, the third column of its week.
export const WALK_COLUMN = 2;
export const WALK_DATE = DATES.walkDate;
export const WALK_WEEKS = DATES.walkWeeks;
// The three early days, on which the fake Claude reads and books at 05:00 in "Studio Ada", and
// the thirteenth day, on which it books at 05:00 in "Studio Bruno": counted in days from today.
export const EARLY_DAYS = [25, 26, 27];
export const THIRTEENTH_DAY = 13;
// The instant, in UTC, at which the calendar's clock shows a whole hour of a date: what
// `npm run mail:daily -w backend` takes, in winter and in summer.
export const instantAt = (date, hour) => toInstant(date, `${String(hour).padStart(2, '0')}:00`, ZONE);
// A date in words in a language, as the page writes a whole date: "mercoledì 6 gennaio 2027".
export function dateWords(date, locale) {
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${date}T12:00:00Z`));
}

// A fixed pause of a script, on a page: `settling(900, page)` gives `settle()`, which waits that
// long on `page`, or on the page it is given.
export const settling = (ms, page) => (p = page) => p.waitForTimeout(ms);
// Goes to an address of the page by its part after the #.
export const go = (p, hash) => p.evaluate((x) => { location.hash = x; }, hash);
// Sends a message in the assistant's panel and waits for the count of the day to change, for the
// line of progress to empty, and `pause` milliseconds more.
export async function say(p, text, pause) {
  const before = await p.locator('#assistant p.remaining').innerText().catch(() => '');
  await p.locator('#assistant input[name=message]').fill(text);
  await p.locator('#assistant input[name=message]').press('Enter');
  await p.waitForFunction((b) => (document.querySelector('#assistant p.remaining')?.textContent ?? '') !== b, before, { timeout: 30000 });
  await p.waitForFunction(() => !document.querySelector('#assistant p.progress')?.textContent, null, { timeout: 30000 }).catch(() => {});
  await p.waitForTimeout(pause);
}
// Shows the week that holds the day so many days from today, and answers that day's column.
export async function weekOf(p, offset) {
  await today(p);
  await nextWeek(p, Math.floor((TODAY_INDEX + offset) / 7));
  return (TODAY_INDEX + offset) % 7;
}
// The console's errors of some pages, less the lines a script expects (a regular expression).
export function consoleErrors(pages, expected) {
  return pages.flatMap((p) => p.logs).filter((l) => /^(error|pageerror)/.test(l)).filter((l) => !expected || !expected.test(l));
}

// Invites an address as the calendar's Administrator signed in on `page`, on "Users".
export async function invite(page, address) {
  await nav(page, 'Users');
  await page.locator('#users form input[name=email]').fill(address);
  await page.locator('#users form button.primary, #users form button.submit').first().click();
  await openDialog(page).locator('button.submit').click();
  await openDialog(page).locator('button.done').waitFor({ state: 'visible' });
  await openDialog(page).locator('button.done').click();
}

// Brings a person in: invited by the Administrator on `adminPage`, then signed in on a page of
// their own, password chosen, details typed, the invitation accepted. Answers that page.
export async function bringIn(adminPage, letter, opts = {}) {
  const address = `walk-${TAG}-${letter}@example.com`;
  await invite(adminPage, address);
  const code = lastCode();
  const p = await person(letter);
  await signIn(p, address, code);
  await choosePassword(p, USER_PW);
  await typeDetails(p, `${TAG}-${letter}`);
  await acceptAll(p);
  if (opts.close) { await p.context().close(); return undefined; }
  return p;
}
export async function choosePassword(p, password) {
  const form = p.locator('#login section.first-password form');
  await form.waitFor({ state: 'visible', timeout: 30000 });
  await form.locator('input[name=next]').fill(password);
  await form.locator('input[name=again]').fill(password);
  await form.locator('button.submit').click();
}
export async function typeDetails(p, last) {
  const form = p.locator('#details form.profile');
  await form.waitFor({ state: 'visible', timeout: 30000 });
  await form.locator('input[name=givenName]').fill('Walk');
  await form.locator('input[name=familyName]').fill(last);
  await form.locator('textarea[name=address]').fill('Via di Prova 1\n00100 Roma');
  await form.locator('button.submit').click();
}
export async function acceptAll(p) {
  await p.locator('#calendars').waitFor({ state: 'visible', timeout: 30000 });
  const accept = p.locator('#calendars .invitations button.accept');
  await accept.first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  while (await accept.count()) {
    await accept.first().click();
    await p.waitForTimeout(800);
  }
}
// Removes a person, by a text of their row, on "Users" of the page's calendar.
export async function removeUser(page, text) {
  await nav(page, 'Users');
  const row = page.locator('#users li', { hasText: text });
  await row.first().waitFor({ state: 'visible' });
  await row.first().locator('button', { hasText: /^Remove$/ }).click();
  await openDialog(page).locator('button.submit, button.danger').last().click();
  await row.first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
}

// The text of an element only when it is shown; the texts of the shown ones of a locator.
export async function vtext(loc) { return (await loc.first().isVisible().catch(() => false)) ? loc.first().innerText() : ''; }
export async function vtexts(loc) {
  const out = [];
  for (const l of await loc.all()) if (await l.isVisible()) { const t = (await l.innerText()).trim(); if (t) out.push(t); }
  return out;
}
export const one = (s) => s.replace(/\s+/g, ' ').trim();
// Sets a clock of a form (start or end) to hh:mm.
export async function clock(form, which, hhmm) {
  const [h, m] = hhmm.split(':');
  await form.locator(`select[name=${which}-hour]`).selectOption(h);
  if (await form.locator(`select[name=${which}-minute]`).isEnabled()) await form.locator(`select[name=${which}-minute]`).selectOption(m).catch(() => {});
}

// With ?padded: the visible texts of the page that hold a letter outside ⟦ ⟧, less what a
// person typed (names, addresses, notes, calendars' and types' names) and the time zone.
const TYPED = [/[\w.+-]+@example\.com/g, /[a-z]•••@example\.com/g, /Europe\/Rome/g, /walk-\w+( \w+)*/gi, /Walk \S+( (two|three|look))?/g,
  /Studio Ada|Studio Bruno|Piscina|Studio|Sala/g, /Alice|Liddell|Carla|Fracci|Ada|Lovelace|Bruno|Grace|Hopper|Dario|Test User|Former user/g,
  /Via [^\n⟦]*|Piazza [^\n⟦]*|\d{5} \w+/g, /Bring the forms|First lesson|Second lesson|In the other calendar/g, /Claude|Anthropic/g];
// `except` is a selector of places whose words are not the page's: a conversation's messages and
// a proposal, which the server words (shared/src/assistant/).
export async function missed(page, except = '') {
  const texts = await page.evaluate((skip) => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el || !n.textContent.trim()) continue;
      if (el.closest('[hidden], template, script, style, option:not(:checked)')) continue;
      if (skip && el.closest(skip)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
      out.push(el.textContent.trim());
    }
    for (const el of document.querySelectorAll('[aria-label], [placeholder], [title]')) {
      if (el.closest('[hidden]')) continue;
      for (const a of ['aria-label', 'placeholder', 'title']) { const v = el.getAttribute(a); if (v) out.push(`@${a}: ${v}`); }
    }
    return [...new Set(out)];
  }, except);
  return texts.filter((t) => {
    let s = t.replace(/^@[\w-]+: /, '');
    for (let k = 0; k < 4; k++) s = s.replace(/⟦[^⟦⟧]*⟧/g, '');
    for (const re of TYPED) s = s.replace(re, '');
    return /[A-Za-zÀ-ÿ]{2,}/.test(s);
  });
}
