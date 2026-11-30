// Check 210 again: a calendar of the run, opened by the super-user, its six screens; then deleted.
import * as w from './lib.mjs';
const { ck, TAG, one } = w;
await w.start();
const settle = (p) => p.waitForTimeout(900);
const go = (p, h) => p.evaluate((x) => { location.hash = x; }, h);
const p = await w.person('superuser');
await w.signIn(p, 'superuser'); await w.signedIn(p); await go(p, '#/calendars'); await settle(p);
const all = p.locator('#all-calendars');
const NAME = `Walk ${TAG} two`;
await all.locator('form.create input[name=name]').fill(NAME);
await all.locator('form.create input[name=keeperEmail]').fill(`walk-${TAG}-keeper@example.com`);
await all.locator('form.create button.submit').click();
await all.locator('dialog.look button.submit').click();
await all.locator('dialog.look button.done').waitFor({ state: 'visible', timeout: 20000 });
await all.locator('dialog.look button.done').click();
const row = all.locator('li.calendar-row', { hasText: NAME });
await row.locator('a.open').click(); await w.weekReady(p);
const head = one(await w.header(p)); const nav = (await w.navLinks(p)).join(',');
const seen = {};
for (const [link, sel] of [['Settings', '#settings'], ['Users', '#users'], ['Availability', '#availability'], ['My details', '#me'], ['Password', '#password']]) {
  await w.nav(p, link); await settle(p);
  await p.waitForFunction((s) => !/Loading…/.test(document.querySelector(s).innerText), sel, { timeout: 60000 });
  seen[link] = one(await p.locator(sel).innerText());
}
const fail = Object.values(seen).some((t) => /could not|failed|Try again|not reachable/i.test(t));
await go(p, '#/calendars'); await settle(p);
await all.locator('li.calendar-row', { hasText: 'Studio Ada' }).locator('a.open').click(); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
const appts = await p.locator('#week button.appointment').allInnerTexts();
ck(210, head.includes(NAME) && head.includes('Super-user') && head.includes('superuser@example.com') && nav === 'Week,Settings,Users,Availability,My details,Password' &&
  seen.Settings.includes('These are the default settings: nobody has saved them yet.') && seen.Users.includes('There are no users yet.') && !fail && appts.some((a) => /Alice Liddell|Carla Fracci/.test(a)),
  `${head} | ${nav} | settings: ${seen.Settings.slice(0, 160)} | users: ${seen.Users.slice(0, 80)}`);
// clean-up: delete the calendar of the run
await go(p, '#/calendars'); await settle(p);
await row.locator('button.ask-delete').click();
const dd = all.locator('dialog.delete');
await dd.locator('input[name=typedName]').fill(NAME); await dd.locator('button.submit').click();
await dd.waitFor({ state: 'hidden', timeout: 20000 });
await w.stop();
