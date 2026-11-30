// Section 3.7, checks 60 to 81, with the set-up of section 1 "Before section 3.7".
import * as w from './lib.mjs';
const { ck, TAG } = w;
await w.start();
const EARLY = `walk-${TAG} early`;

// Set-up as admin and bruno: the type and the extra windows 05:00-07:00.
async function setUp(who, days) {
  const p = await w.person(who);
  await w.signIn(p, who); await w.signedIn(p); await w.weekReady(p);
  await w.nav(p, 'Availability');
  const tf = p.locator('#availability form.create-type');
  await tf.locator('input[name=name]').fill(EARLY);
  await tf.locator('button.submit').click();
  await p.locator('#availability .types li', { hasText: EARLY }).waitFor();
  for (const d of days) {
    const choose = p.locator('#availability form.choose');
    await choose.locator('input[name=date]').fill(w.romeDate(d));
    await choose.locator('button.submit').click();
    await p.locator('#availability .shown').waitFor({ state: 'visible' });
    const f = p.locator('#availability form.add-window');
    await f.locator('select[name=start-hour]').selectOption('05');
    await f.locator('select[name=end-hour]').selectOption('07');
    await f.locator('select[name=typeId]').selectOption({ label: EARLY });
    await f.locator('button.submit').click();
    await p.waitForTimeout(1500);
  }
  return p;
}
const ad = await setUp('admin', w.EARLY_DAYS);
const br = await setUp('bruno', [w.THIRTEENTH_DAY]);
await br.context().close();

// walk-<tag>-a brought in.
const u = await w.bringIn(ad, 'a');
const panel = u.locator('#assistant');
const field = panel.locator('input[name=message]');
const send = panel.locator('button.send');
const remaining = () => panel.locator('p.remaining').innerText();
const msgs = () => panel.locator('ol.messages li').allInnerTexts();
// Sends a message and waits for its answer, a refusal or a proposal to be in the panel.
async function say(p, text) {
  const pn = p.locator('#assistant');
  const before = await pn.locator('ol.messages li').count();
  await pn.locator('input[name=message]').fill(text);
  await pn.locator('input[name=message]').press('Enter');
  await p.waitForFunction((n) => document.querySelectorAll('#assistant ol.messages li').length >= n + 2 || document.querySelector('#assistant p.error')?.textContent || !document.querySelector('#assistant .proposal')?.hidden, before, { timeout: 30000 });
  await p.waitForTimeout(800);
}
// The same for alice, whose conversation starts empty: it waits for the count of the day to change.
const sayByCount = (p, text) => w.say(p, text, 1500);

// 60
await u.locator('#calendars').waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
if (!(await u.locator('#week').isVisible())) {
  await u.locator('#calendars .yours li', { hasText: 'Studio Ada' }).locator('a.open').click();
}
await w.weekReady(u);
const bar60 = (await panel.locator('#assistant-name').innerText()) === 'Assistant' && (await field.isVisible()) && (await send.isVisible()) &&
  !(await panel.locator('button.end').isVisible()) && !(await panel.locator('button.collapse').isVisible());
await w.nav(u, 'My appointments');
const barOnList = await panel.isVisible();
await w.nav(u, 'Week');
const asked60 = u.reqs.filter((r) => r.u.includes('/assistant')).length;
ck(60, bar60 && barOnList && asked60 === 0 && (await w.hash(u)) === `#/calendars/${w.ADA}/week`, `asked /assistant ${asked60}; the login screen's panel absent is check 1's screen (no #assistant outside #app)`);

// 61
let at = w.mark(u);
await field.focus();
await panel.locator('#assistant-talk').waitFor({ state: 'visible' });
await u.waitForTimeout(800);
const h61 = await panel.evaluate((e) => e.getBoundingClientRect().height);
// Only the assistant's requests: a late answer of the week that check 60 opened is not the panel's.
const q61 = w.since(u, at).map(w.short).filter((q) => q.includes('/assistant'));
ck(61, (await panel.locator('p.processed').innerText()) === "This conversation is processed by Anthropic's Claude." && (await remaining()) === '10 messages left today' &&
  (await panel.locator('button.end').isDisabled()) && (await panel.locator('button.collapse').isVisible()) && q61.join() === 'GET /api/assistant/conversation 200',
  `${q61} | height ${Math.round(h61)} of ${w.HEIGHT}`);

// 62
at = w.mark(u);
await say(u, 'Hello, can you hear me?');
const m62 = await msgs();
const q62 = w.since(u, at);
const body62 = JSON.parse(q62.find((r) => r.u.endsWith('/assistant/messages'))?.body ?? '{}');
ck(62, m62.at(-1)?.includes('Hello. I am the assistant of the shared calendar.') && (await field.inputValue()) === '' && (await remaining()) === '9 messages left today' &&
  !(await panel.locator('button.end').isDisabled()) && body62.calendarId === w.ADA && body62.language === 'en' && (await u.evaluate(() => document.activeElement?.name)) === 'message',
  `${m62.at(-1)?.replace(/\n/g, ' ')} | body keys ${Object.keys(body62)}`);

// 63
at = w.mark(u);
await field.fill('fake: what is open on the day of the journey?');
await field.press('Enter');
// The field keeps the sent text while the assistant works: what is typed meanwhile takes its place.
await field.fill('typed meanwhile');
await u.waitForFunction(() => /8 messages/.test(document.querySelector('#assistant p.remaining')?.textContent ?? ''), null, { timeout: 30000 });
// The count changes at the first answer; the text comes with the second request, when the line of progress empties.
await u.waitForFunction(() => !document.querySelector('#assistant p.progress')?.textContent, null, { timeout: 30000 });
await u.waitForTimeout(800);
const m63 = await msgs();
const q63 = w.since(u, at).map(w.short);
ck(63, m63.at(-1)?.includes('"05:00"') && (await field.inputValue()) === 'typed meanwhile' && !(await send.isDisabled()) &&
  q63.filter((q) => /assistant\/(messages|continue)/.test(q)).map((q) => q.split(' ')[1]).join() === '/api/assistant/messages,/api/assistant/continue', `${q63.join(' ; ')} | ${m63.at(-1)?.slice(0, 100)}`);
await field.fill('');

// 64
await say(u, `<b>walk-${TAG}</b> <i>markup</i>`);
const m64 = await msgs();
ck(64, m64.at(-2)?.includes(`<b>walk-${TAG}</b> <i>markup</i>`) && m64.at(-1)?.includes('Fake Claude: no answer is scripted for this message.'), m64.slice(-2).join(' / ').replace(/\n/g, ' '));

// 65
at = w.mark(u);
await field.fill('half a text');
await w.nav(u, 'My appointments');
await w.nav(u, 'Week');
const open65 = await panel.locator('#assistant-talk').isVisible();
await panel.locator('button.collapse').click();
const bar65 = !(await panel.locator('#assistant-talk').isVisible()) && (await field.inputValue()) === 'half a text';
await w.nav(u, 'My appointments');
const stillBar = !(await panel.locator('#assistant-talk').isVisible());
await panel.locator('#assistant-name').click();
const reopened = await panel.locator('#assistant-talk').isVisible();
const q65 = w.since(u, at).filter((r) => r.u.includes('/assistant')).length;
ck(65, open65 && bar65 && stillBar && reopened && q65 === 0, `asked ${q65}`);
await field.fill('');
await w.nav(u, 'Week'); await w.weekReady(u);

// 66
await panel.locator('#assistant-name').focus();
const order = [];
for (let i = 0; i < 6; i++) {
  await u.keyboard.press('Tab');
  order.push(await u.evaluate(() => { const e = document.activeElement; return e?.name || e?.className || e?.tagName; }));
}
// The keyboard goes to the last thing of the screen above, then comes into the panel by Tab as
// far as the field: Escape must bring it back to where it came from.
await panel.locator('#assistant-name').focus();
await u.keyboard.press('Shift+Tab');
for (let i = 0; i < 8 && (await u.evaluate(() => document.activeElement?.name)) !== 'message'; i++) await u.keyboard.press('Tab');
await u.keyboard.press('Escape');
await u.waitForTimeout(300);
const collapsed = !(await panel.locator('#assistant-talk').isVisible());
await u.keyboard.press('Tab');
const onHeading = await u.evaluate(() => document.activeElement?.id);
ck(66, collapsed && onHeading === 'assistant-name', `order from heading: ${order.join(', ')} | after Escape and Tab: ${onHeading}`);
await panel.locator('#assistant-name').click();

// 67
await u.reload();
await w.signIn(u, `walk-${TAG}-a@example.com`, w.USER_PW);
await w.signedIn(u); await w.weekReady(u);
at = w.mark(u);
const closed67 = !(await panel.locator('#assistant-talk').isVisible());
const asked67 = w.since(u, at).filter((r) => r.u.includes('/assistant')).length;
await panel.locator('#assistant-name').click();
await u.waitForTimeout(1500);
const m67 = await msgs();
ck(67, closed67 && asked67 === 0 && m67.length === 6 && (await remaining()) === '7 messages left today', `messages ${m67.length} | ${await remaining()}`);

// 68
// The second early day is the one the fake Claude books on.
const di = await w.weekOf(u, w.EARLY_DAYS[1]);
await say(u, 'fake: book me the slot of the booking journey');
const prop = panel.locator('.proposal');
const t68 = await prop.innerText();
const free68 = (await w.slot(u, di, '05:00–06:00').count()) === 1;
ck(68, /Make this change\?/.test(t68) && new RegExp(`In the calendar "Studio Ada": Book an appointment on .*, from 05:00 to 06:00 \\(${EARLY}\\)\\.`).test(t68) &&
  /Confirm/.test(t68) && /Don't/.test(t68) && free68 && (await remaining()) === '6 messages left today', t68.replace(/\n/g, ' '));

// 69
await panel.locator('button.collapse').click();
await w.slot(u, di, '06:00–07:00').click();
const bd = u.locator('#week dialog.book');
await bd.waitFor({ state: 'visible' });
const inert = await panel.evaluate((e) => { const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + 20, r.top + 10); return !e.contains(top); });
await u.keyboard.press('Escape');
await bd.waitFor({ state: 'hidden' });
await panel.locator('#assistant-name').click();
ck(69, inert && (await prop.locator('button.confirm').isEnabled()) && (await prop.locator('button.decline').isEnabled()), `bar covered by the modal: ${inert}`);

// 70
at = w.mark(u);
await field.focus();
await u.keyboard.press('Shift+Tab');
const f1 = await u.evaluate(() => document.activeElement?.className);
await u.keyboard.press('Shift+Tab');
const f2 = await u.evaluate(() => document.activeElement?.className);
await u.keyboard.press('Enter');
await prop.locator('button.confirm').waitFor({ state: 'hidden', timeout: 30000 });
await u.waitForTimeout(1500);
const t70 = await prop.innerText();
const q70 = w.since(u, at).map(w.short);
const booked70 = /You/.test(await w.appt(u, di, '05:00').innerText().catch(() => ''));
ck(70, /decline/.test(f1) && /confirm/.test(f2) && /Done/.test(t70) && booked70 && /confirm 200/.test(q70.join()) && q70.some((q) => /\/view\?/.test(q)) && (await remaining()) === '6 messages left today', `${f1}, ${f2} | ${q70.join(' ; ')}`);

// 71
await say(u, 'fake: book me the slot of the declining journey');
const r71 = await remaining();
await prop.locator('button.decline').click();
await u.waitForTimeout(1200);
const m71 = await msgs();
ck(71, r71 === '5 messages left today' && (await prop.isHidden()) && m71.at(-1)?.includes('Nothing was changed.') && (await remaining()) === '5 messages left today', m71.at(-1));

// 72
await say(u, 'fake: book me the slot of the declining journey');
await say(u, 'yes');
const t72 = await prop.innerText();
ck(72, (await prop.isVisible()) && /Make this change\?/.test(t72) && (await remaining()) === '3 messages left today', `${await remaining()}`);
await prop.locator('button.decline').click();
await u.waitForTimeout(800);

// 73, 74
at = w.mark(u);
await field.fill('fake: overloaded');
await field.press('Enter');
await panel.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 30000 });
await u.waitForTimeout(1200);
const e73 = await panel.locator('p.error').innerText();
const q73 = w.since(u, at).map(w.short);
ck(73, e73 === 'The assistant is not available at the moment. Please try again in a little while. Everything can still be done from the other pages.' && (await field.inputValue()) === 'fake: overloaded' &&
  (await remaining()) === '2 messages left today' && /messages 503/.test(q73[0] ?? '') && /conversation 200/.test(q73[1] ?? '') && !q73.some((q) => q.includes('continue')), q73.join(' ; '));
const snap = await u.locator('#assistant').ariaSnapshot();
ck(74, /region "Assistant"/.test(snap) && /button "Assistant" \[expanded\]/.test(snap), snap.split('\n').slice(0, 6).join(' / '));
await field.fill('');

// 75
await panel.locator('button.end').click();
await u.waitForTimeout(800);
const empty75 = (await msgs()).length === 0 && (await panel.locator('button.end').isDisabled());
at = w.mark(u);
await field.fill('fake: a spending limit of our own');
await field.press('Enter');
await panel.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 30000 });
await u.waitForTimeout(1200);
const e75 = await panel.locator('p.error').innerText();
ck(75, empty75 && e75 === 'The assistant has reached its spending limit and cannot answer for now. Your calendar is not affected: everything can still be done from the other pages.' && (await remaining()) === '1 message left today', e75);
await panel.locator('button.end').click();
// The new conversation is empty before the next message is counted against it.
await u.waitForFunction(() => document.querySelectorAll('#assistant ol.messages li').length === 0, null, { timeout: 15000 });
await field.fill('');

// 76
await say(u, 'Hello, can you hear me?');
const r76 = await remaining();
const e76 = await panel.locator('p.error, p.remaining').allInnerTexts();
at = w.mark(u);
await field.fill('more');
await field.press('Enter');
await u.waitForTimeout(800);
ck(76, r76 === 'No messages left today' && e76.join(' ').includes("You have reached today's limit of messages to the assistant. It will be available again tomorrow. Everything can still be done from the other pages.") &&
  (await send.isDisabled()) && w.since(u, at).length === 0 && !(await panel.locator('button.end').isDisabled()), `${r76} | ${e76.join(' / ')}`);

// 77-81 as alice.
await w.signOut(u);
await w.signIn(u, 'alice'); await w.signedIn(u); await w.weekReady(u);
const inAda = (await w.hash(u)).includes(w.ADA);
const nothingOfFirst = (await msgs()).length === 0;
await u.locator('#app header a.to-calendars').click();
await u.locator('#calendars').waitFor({ state: 'visible' });
const barCal = (await panel.isVisible()) && !(await panel.locator('#assistant-talk').isVisible());
await panel.locator('#assistant-name').click();
await u.waitForTimeout(1200);
ck(77, inAda && nothingOfFirst && barCal && (await msgs()).length === 0 && (await field.inputValue()) === '' && (await remaining()) === '10 messages left today', await remaining());
at = w.mark(u);
await sayByCount(u, 'Hello, can you hear me?');
const body78 = JSON.parse(w.since(u, at).find((r) => r.u.endsWith('/assistant/messages'))?.body ?? '{}');
await w.nav(u, 'My details');
const barMe = await panel.isVisible();
await w.nav(u, 'Password');
const barPw = await panel.isVisible();
await w.nav(u, 'Calendars');
ck(78, (await msgs()).at(-1)?.includes('Hello. I am the assistant of the shared calendar.') && (await remaining()) === '9 messages left today' && !('calendarId' in body78) && body78.language === 'en' && barMe && barPw, JSON.stringify(Object.keys(body78)));
await sayByCount(u, 'fake: which calendars do I have?');
const m79 = (await msgs()).at(-1) ?? '';
ck(79, /Studio Ada/.test(m79) && /Studio Bruno/.test(m79), m79.slice(0, 160));
await sayByCount(u, 'fake: book me a slot of the second calendar');
const t80 = await prop.innerText();
at = w.mark(u);
await prop.locator('button.confirm').click();
await prop.locator('button.confirm').waitFor({ state: 'hidden', timeout: 30000 });
await u.waitForTimeout(1500);
const reread = w.since(u, at).map(w.short).filter((q) => /GET \/api\/me /.test(q)).length;
const done80 = /Done/.test(await prop.innerText());
await panel.locator('button.collapse').click();
await u.locator('#calendars .yours li', { hasText: 'Studio Bruno' }).locator('a.open').click();
await w.weekReady(u);
const di13 = await w.weekOf(u, w.THIRTEENTH_DAY);
const ap80 = await w.appt(u, di13, '05:00').innerText().catch(() => '');
ck(80, new RegExp(`In the calendar "Studio Bruno": Book an appointment on .*, from 05:00 to 06:00 \\(${EARLY}\\)\\.`).test(t80) && done80 && reread === 1 && /You/.test(ap80), `${t80.replace(/\n/g, ' ')} | GET /me ${reread}`);
at = w.mark(u);
const collapsed81 = !(await panel.locator('#assistant-talk').isVisible()) && (await field.inputValue()) === '';
await panel.locator('#assistant-name').click();
await u.waitForTimeout(1500);
// Only the assistant's requests: a late answer of the week just opened is not the panel's.
const q81a = w.since(u, at).map(w.short).filter((q) => q.includes('/assistant'));
const settled = /Done/.test(await prop.innerText().catch(() => ''));
at = w.mark(u);
await sayByCount(u, 'Hello, can you hear me?');
const body81 = JSON.parse(w.since(u, at).find((r) => r.u.endsWith('/assistant/messages'))?.body ?? '{}');
ck(81, collapsed81 && q81a.join() === 'GET /api/assistant/conversation 200' && settled && body81.calendarId === w.BRUNO && (await remaining()) === '6 messages left today', `${q81a} | settled ${settled}`);
await panel.locator('button.end').click();
await panel.locator('button.collapse').click();
await w.appt(u, di13, '05:00').click();
await u.locator('#detail button.cancel').click();
await u.locator('#detail').waitFor({ state: 'hidden' });
await w.shot(u, '81');
console.log('console errors:', w.consoleErrors([u, ad], /Failed to load resource|script-src/).join(' || '));
await w.stop();
