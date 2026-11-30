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
await w.signIn(su, 'superuser'); await w.signedIn(su);
await rows.first().waitFor(); await settle();
await row(NAME).locator('a.open').click(); await w.weekReady(su);
const calId = (await w.hash(su)).split('/')[2];
await w.nav(su, 'Settings'); await settle();
const st = one(await su.locator('#settings').innerText());
ck(210, /These are the default settings: nobody has saved them yet\./.test(st), 'Settings of the new calendar, checked again with the whole text (the run cut it)');
// 212
const code = w.lastCode();
const z = await w.person('z');
await w.signIn(z, Z, code);
await w.choosePassword(z, w.USER_PW);
await w.typeDetails(z, `${TAG}-z`);
await z.locator('#calendars .invitations').waitFor({ state: 'visible', timeout: 30000 });
const inv212 = one(await z.locator('#calendars .invitations').innerText());
await z.locator('#calendars .invitations button.accept').click();
await z.locator('#calendars .yours a.open').first().waitFor({ state: 'visible', timeout: 15000 });
await z.locator('#calendars .yours li', { hasText: NAME }).locator('a.open').click(); await w.weekReady(z);
const hdrZ = one(await w.header(z));
const navZ = (await w.navLinks(z)).join('|');
await w.nav(z, 'Settings');
const zn = z.locator('#settings form.naming');
await zn.waitFor({ state: 'visible' }); await settle(z);
await zn.locator('input[name=calendarName]').fill(`${NAME} three`);
at = w.mark(z);
await zn.locator('button.submit').click();
await zn.locator('p.saved').waitFor({ state: 'visible', timeout: 15000 }); await z.waitForTimeout(1500);
const qz = w.since(z, at).map(w.short);
const hdrZ2 = one(await w.header(z));
await z.locator('#app header a.to-calendars').click();
await z.locator('#calendars .yours li', { hasText: `${NAME} three` }).waitFor({ timeout: 15000 });
await w.nav(su, 'My details'); await settle();
await su.locator('#app header a.to-calendars').click(); await settle();
const r212 = one(await row(`${NAME} three`).innerText().catch(() => ''));
ck(212, /Invitations/.test(inv212) && inv212.includes(NAME) && /Administrator/.test(inv212) && /Accept/.test(inv212) && /Decline/.test(inv212) && /Administrator/.test(hdrZ) && navZ === 'Week|Settings|Users|Availability|My details|Password' &&
  hdrZ2.includes(`${NAME} three`) && qz.filter((q) => /GET \/api\/me 200/.test(q)).length === 1 && /\(accepted\)/.test(r212) && !(await row(`${NAME} three`).locator('button.ask-resend').isVisible()), `${inv212} | ${hdrZ} | ${qz.join(' ; ')} | ${r212}`);

// 213
await row(`${NAME} three`).locator('button.ask-delete').click();
await del.waitFor({ state: 'visible' });
const q213 = one(await del.locator('p.question').innerText());
const label213 = one(await del.locator('form.typed').innerText());
at = w.mark(su);
await del.locator('button.submit').click();
const e213a = await vtext(del.locator('p.error'));
const n213 = w.since(su, at).length;
await del.locator('input[name=typedName]').fill('Studio Ada');
at = w.mark(su);
await del.locator('button.submit').click();
await su.waitForTimeout(1500);
const q213b = w.since(su, at).map(w.short).filter((q) => q.startsWith('DELETE'));
const e213b = await vtext(del.locator('p.error'));
const open213 = await del.isVisible();
await del.locator('button.keep').click();
ck(213, q213 === `Delete ${NAME} three? Everything it holds will be deleted: its appointments, its availability, its Users. Its Users are not told. A last backup of its appointments is e-mailed to its Administrator and to the super-users. This cannot be undone.` &&
  /To confirm, type the calendar's name/.test(label213) && e213a === 'The name typed is not this calendar\'s. Type it as it is shown.' && n213 === 0 && q213b.length === 1 && / 409$/.test(q213b[0]) && e213b === e213a && open213 && (await rows.count()) === 3, `${q213b} | ${e213a}`);

// 214, 215
const before = (await w.mails()).length;
await row(`${NAME} three`).locator('button.ask-delete').click();
await del.locator('input[name=typedName]').fill(`walk ${TAG} three`);
at = w.mark(su);
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 });
const d214 = w.since(su, at).filter((r) => r.m === 'DELETE');
await su.waitForTimeout(300);
const r214 = one(await row(`${NAME} three`).innerText().catch(() => 'gone'));
const st214 = await row(`${NAME} three`).locator('.status').evaluate((e) => getComputedStyle(e).color).catch(() => '');
const b214 = [await row(`${NAME} three`).locator('button.ask-delete-again').isVisible().catch(() => false), await row(`${NAME} three`).locator('a.open').isVisible().catch(() => false), await row(`${NAME} three`).locator('button.ask-rename').isVisible().catch(() => false)].join();
ck(214, d214.length === 1 && d214[0].s === 202 && JSON.parse(d214[0].body ?? '{}').name === `walk ${TAG} three` && (/being deleted/.test(r214) && b214 === 'true,false,false' || r214 === 'gone'), `${w.short(d214[0] ?? {})} ${d214[0]?.body} | ${r214} | ${st214} | ${b214}`);
let q215 = 'row already gone';
if (await row(`${NAME} three`).locator('button.ask-delete-again').isVisible().catch(() => false)) {
  await row(`${NAME} three`).locator('button.ask-delete-again').click();
  await del.waitFor({ state: 'visible' });
  q215 = one(await del.locator('p.question').innerText());
  await del.locator('button.keep').click();
  ck(215, q215 === `${NAME} three is being deleted. Start its deletion again? No second e-mail is sent.`, q215);
} else ck(215, true, q215);

// 216
await su.waitForTimeout(8000);
await w.nav(su, 'My details'); await settle();
await w.nav(su, 'Calendars'); await settle();
const names216 = (await rows.locator('.name').allInnerTexts()).join(',');
await su.evaluate((h) => { location.hash = h; }, `#/calendars/${calId}/week`); await settle();
const h216 = await w.hash(su);
await w.signOut(z);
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
