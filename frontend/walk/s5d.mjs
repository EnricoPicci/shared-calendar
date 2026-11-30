// Section 5, checks 203 to 218: the super-user.
import * as w from './lib.mjs';
const { ck, TAG, one, vtext, vtexts } = w;
await w.start();
const su = await w.person('superuser');
const all = su.locator('#all-calendars');
const cf = all.locator('form.create');
const look = all.locator('dialog.look');
const ren = all.locator('dialog.rename');
const del = all.locator('dialog.delete');
const rows = all.locator('ul.list li.calendar-row');
const row = (name) => rows.filter({ has: su.locator('.name', { hasText: new RegExp(`^${name}$`) }) });
const NAME = `Walk ${TAG}`;
const Z = `walk-${TAG}-z@example.com`;
const settle = (p = su) => p.waitForTimeout(900);
const focusCls = (p = su) => p.evaluate(() => document.activeElement?.className ?? '');
let at;
const calId = '01M8P2BN22NBPDNMHC3P6MBPWJ';
await w.signIn(su, 'superuser'); await w.signedIn(su);
await rows.first().waitFor(); await settle();
const z = await w.person('z');
await w.signIn(z, Z, w.USER_PW); await z.waitForTimeout(3000);
// 216
await su.waitForTimeout(8000);
await w.nav(su, 'My details'); await settle();
await w.nav(su, 'Calendars'); await settle();
const names216 = (await rows.locator('.name').allInnerTexts()).join(',');
await su.evaluate((h) => { location.hash = h; }, `#/calendars/${calId}/week`); await settle();
const h216 = await w.hash(su);

await w.signIn(z, Z, w.USER_PW);
await z.locator('#login form.sign-in p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e216 = await z.locator('#login form.sign-in p.error').innerText();
ck(216, names216 === 'Studio Ada,Studio Bruno' && h216 === '#/calendars' && (await all.isVisible()) && e216 === 'The e-mail address or the password is not correct.', `${names216} | ${h216} | ${e216}`);

// 217
const gone = (await w.mails()).filter((m) => m.subject === `Calendar "${NAME} three": deleted, last backup`);
const to = gone.map((m) => [].concat(m.to).join()).sort().join(' + ');
ck(217, gone.length === 2 && /superuser@example.com/.test(to) && to.includes(Z) && gone.every((m) => m.attachments.length === 1 && /^calendar-last-backup-\d{4}-\d\d-\d\d\.xlsx$/.test(m.attachments[0].fileName)), `${gone.length} | ${gone.map((m) => m.attachments.map((a) => a.fileName)).join()}`);

// 218
const panel = su.locator('#assistant');
await panel.locator('input[name=message]').focus(); await settle();
at = w.mark(su);
await panel.locator('input[name=message]').fill('Hello, can you hear me?');
await panel.locator('input[name=message]').press('Enter');
await su.waitForFunction(() => document.querySelectorAll('#assistant ol.messages li').length >= 2, null, { timeout: 30000 }); await settle();
const body = JSON.parse(w.since(su, at).find((r) => r.u.endsWith('/assistant/messages'))?.body ?? '{}');
const ans = (await panel.locator('ol.messages li').allInnerTexts()).at(-1);
let bar = true;
for (const s of ['My details', 'Password', 'Calendars']) { await w.nav(su, s); await settle(); bar &&= await panel.isVisible(); }
await panel.locator('button.collapse').click().catch(() => {});
await row('Studio Ada').locator('a.open').click(); await w.weekReady(su);
await panel.locator('#assistant-name').click(); await su.waitForTimeout(1500);
const again = (await panel.locator('ol.messages li').allInnerTexts()).at(-1);
await panel.locator('button.end').click();
ck(218, ans.includes('Hello. I am the assistant of the shared calendar.') && Object.keys(body).sort().join() === 'language,text' && bar && again === ans, `${JSON.stringify(Object.keys(body))}`);
console.log('console errors:', [...su.logs, ...z.logs].filter((l) => /^(error|pageerror)/.test(l)).filter((l) => !/script-src|status of 40[09]/.test(l)).join(' || '));
await w.stop();
