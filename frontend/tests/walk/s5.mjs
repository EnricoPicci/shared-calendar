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
const settle = w.settling(900, su);
const focusCls = (p = su) => p.evaluate(() => document.activeElement?.className ?? '');

// 203
let at = w.mark(su);
await w.signIn(su, 'superuser'); await w.signedIn(su);
await rows.first().waitFor(); await settle();
const q203 = w.since(su, at).map(w.short).filter((q) => !/cognito/.test(q));
const r203 = (await rows.allInnerTexts()).map(one);
const hdr = one(await w.header(su));
const btns = await Promise.all(['Studio Ada', 'Studio Bruno'].map(async (n) => [await row(n).locator('a.open').isVisible(), await row(n).locator('button.ask-rename').isVisible(), await row(n).locator('button.ask-delete').isVisible(), await row(n).locator('button.ask-resend').isVisible()].join()));
ck(203, (await w.hash(su)) === '#/calendars' && (await all.isVisible()) && r203.length === 2 && /Studio Ada Administrator: admin@example.com \(accepted\) \d+ users/.test(r203[0]) && /Studio Bruno Administrator: bruno@example.com \(accepted\) \d+ users/.test(r203[1]) &&
  btns.every((b) => b === 'true,true,true,false') && (await w.navLinks(su)).join('|') === 'Calendars|My details|Password' && !/Studio|Super-user/.test(hdr) && !(await su.locator('#app header a.to-calendars').isVisible()) && (await su.locator('#assistant').isVisible()) &&
  q203.join(' ; ') === 'GET /api/me 200 ; GET /api/calendars 200 ; GET /api/calendars 200', `${r203.join(' / ')} | ${hdr} | ${q203.join(' ; ')}`);

// 204
at = w.mark(su);
await cf.locator('button.submit').click();
const r204 = [await vtext(cf.locator('.name-field p.refusal')), await vtext(cf.locator('.email-field p.refusal'))];
await cf.locator('input[name=name]').fill('X');
const g1 = await vtext(cf.locator('.name-field p.refusal'));
await cf.locator('input[name=keeperEmail]').fill('x@example.co');
await cf.locator('input[name=keeperEmail]').type('m');
const g2 = await vtext(cf.locator('.email-field p.refusal'));
ck(204, r204[0] === "A calendar's name has 1 to 60 characters, on one line." && r204[1] === 'An e-mail address, such as anna.rossi@example.com, of at most 254 characters.' && w.since(su, at).length === 0 && !(await look.isVisible()) && g1 === '' && g2 === '', r204.join(' | '));

// 205
await cf.locator('input[name=name]').fill('studio ada');
await cf.locator('input[name=keeperEmail]').fill(Z);
at = w.mark(su);
await cf.locator('button.submit').click();
await look.waitFor({ state: 'visible' });
const q205 = one(await look.locator('p.question').innerText());
const f205 = await focusCls();
const n205 = w.since(su, at).length;
await look.locator('button.submit').click();
await look.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e205 = await look.locator('p.error').innerText();
const stay205 = (await look.locator('button.back').isVisible()) && (await look.locator('button.submit').isVisible());
await look.locator('button.back').click();
ck(205, q205 === `The calendar studio ada will be created, and an invitation to be its Administrator sent to ${Z}.` && /back/.test(f205) && n205 === 0 && e205 === 'Another calendar has this name already. Choose another name.' && stay205 &&
  (await cf.locator('input[name=name]').inputValue()) === 'studio ada', `${q205} | ${e205}`);

// 206
await cf.locator('input[name=name]').fill(NAME);
await cf.locator('input[name=keeperEmail]').fill('superuser@example.com');
await cf.locator('button.submit').click();
await look.locator('button.submit').click();
await look.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e206 = await look.locator('p.error').innerText();
await look.locator('button.back').click();
ck(206, e206 === "This address is a super-user's, who cannot be a calendar's Administrator. Choose another address." && (await rows.count()) === 2, e206);

// 207
await cf.locator('input[name=name]').fill(` ${NAME} `);
await cf.locator('input[name=keeperEmail]').fill(` Walk-${TAG}-Z@Example.com `);
await cf.locator('button.submit').click();
const q207 = one(await look.locator('p.question').innerText());
at = w.mark(su);
await look.locator('button.submit').click();
await look.locator('button.done').waitFor({ state: 'visible', timeout: 15000 }); await settle();
const post = w.since(su, at).map(w.short).filter((q) => q.startsWith('POST'));
const a207 = one(await look.locator('p.answer').innerText());
const title207 = await su.locator('#all-calendars dialog.look h3, #all-calendars dialog.look h2').first().isVisible().catch(() => false);
const f207 = await focusCls();
const r207 = one(await row(NAME).innerText());
const b207 = [await row(NAME).locator('a.open').isVisible(), await row(NAME).locator('button.ask-resend').isVisible(), await row(NAME).locator('button.ask-rename').isVisible(), await row(NAME).locator('button.ask-delete').isVisible()].join();
await look.locator('button.done').click();
ck(207, q207.includes(NAME) && q207.includes(Z) && post.join() === 'POST /api/calendars 201' && a207 === `The calendar ${NAME} was created. An invitation was sent to ${Z}.` && !title207 && /done/.test(f207) &&
  (await cf.locator('input[name=name]').inputValue()) === '' && r207.startsWith(`${NAME} Administrator: ${Z} (invited) 0 users`) && b207 === 'true,true,true,true', `${post} | ${a207} | ${r207}`);

// 208
await row(NAME).locator('button.ask-resend').click();
await look.waitFor({ state: 'visible' });
const q208 = one(await look.locator('p.question').innerText());
await look.locator('button.submit').click();
await look.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e208 = await look.locator('p.error').innerText();
const stay208 = (await look.locator('button.back').isVisible()) && (await look.locator('button.submit').isVisible());
await look.locator('button.back').click();
ck(208, q208 === `The invitation to be the Administrator of ${NAME} will be sent again to ${Z}.` && e208 === 'Something went wrong on the server. Please try again in a moment.' && stay208 &&
  !(await row('Studio Ada').locator('button.ask-resend').isVisible()) && !(await row('Studio Bruno').locator('button.ask-resend').isVisible()), `${q208} | ${e208}`);

// 209
await row(NAME).locator('button.ask-rename').click();
await ren.waitFor({ state: 'visible' });
const v209 = await ren.locator('input[name=newName]').inputValue();
const f209 = await su.evaluate(() => document.activeElement?.getAttribute('name'));
at = w.mark(su);
await ren.locator('input[name=newName]').fill('');
await ren.locator('button.submit').click();
const r209 = await vtext(ren.locator('p.refusal'));
const n209 = w.since(su, at).length;
await ren.locator('input[name=newName]').fill('Studio Bruno');
await ren.locator('button.submit').click();
await ren.locator('p.failure').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e209 = await ren.locator('p.failure').innerText();
const kept209 = (await ren.isVisible()) && (await ren.locator('input[name=newName]').inputValue()) === 'Studio Bruno';
await ren.locator('input[name=newName]').fill(`${NAME} two`);
at = w.mark(su);
await ren.locator('button.submit').click();
await ren.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
const put209 = w.since(su, at).map(w.short).filter((q) => q.startsWith('PUT'));
const named = await row(`${NAME} two`).count();
await row(`${NAME} two`).locator('button.ask-rename').click();
await ren.locator('input[name=newName]').fill('Nothing');
await su.keyboard.press('Escape'); await settle();
ck(209, v209 === NAME && f209 === 'newName' && r209 === "A calendar's name has 1 to 60 characters, on one line." && n209 === 0 && e209 === 'Another calendar has this name already. Choose another name.' && kept209 &&
  put209.length === 1 && /^PUT \/api\/calendars\/\w+ 200$/.test(put209[0]) && named === 1 && (await row('Nothing').count()) === 0, `${put209} | ${e209}`);

// 210
await row(`${NAME} two`).locator('a.open').click();
await w.weekReady(su);
const h210 = await w.hash(su);
const calId = h210.split('/')[2];
const hdr210 = one(await w.header(su));
const nav210 = (await w.navLinks(su)).join('|');
const seen = {};
for (const s of ['Settings', 'Users', 'Availability', 'My details', 'Password', 'Week']) {
  await w.nav(su, s); await settle();
  // A new calendar's functions may start cold: the screen is read once it has loaded.
  await su.waitForFunction(() => !/Loading…/.test(document.querySelector('main.screen > section:not([hidden])')?.innerText ?? ''), null, { timeout: 60000 });
  const sec = w.screen(su);
  seen[s] = one(await sec.innerText());
}
const fails = Object.values(seen).filter((t) => /went wrong|cannot be reached|could not/i.test(t));
await su.locator('#app header a.to-calendars').click();
await row('Studio Ada').locator('a.open').click(); await w.weekReady(su); await w.nextWeek(su);
const ada210 = (await su.locator('#week button.appointment').allInnerTexts()).map(one);
ck(210, /^#\/calendars\/\w+\/week$/.test(h210) && hdr210.includes(`${NAME} two`) && /superuser@example.com/.test(hdr210) && /Super-user/.test(hdr210) && /Calendars/.test(hdr210) && nav210 === 'Week|Settings|Users|Availability|My details|Password' &&
  /These are the default settings: nobody has saved them yet\./.test(seen.Settings) && /There are no users yet\./.test(seen.Users) && fails.length === 0 && ada210.some((t) => /Alice Liddell/.test(t)),
  `${hdr210} | ${JSON.stringify(seen)} | ${ada210.slice(0, 2).join(' / ')}`);

// 211
await su.evaluate((h) => { location.hash = h; }, `#/calendars/${calId}/settings`); await settle();
const naming = su.locator('#settings form.naming');
await naming.waitFor({ state: 'visible' }); await settle();
const v211 = await naming.locator('input[name=calendarName]').inputValue();
at = w.mark(su);
await naming.locator('input[name=calendarName]').fill('');
await naming.locator('button.submit').click();
const r211 = await vtext(naming.locator('p.refusal'));
const n211 = w.since(su, at).length;
await naming.locator('input[name=calendarName]').fill(NAME);
at = w.mark(su);
await naming.locator('button.submit').click();
await naming.locator('p.saved').waitFor({ state: 'visible', timeout: 15000 });
const hdr211 = one(await w.header(su));
await su.waitForTimeout(1500);
const q211 = w.since(su, at).map(w.short);
const green = await naming.locator('p.saved').evaluate((e) => getComputedStyle(e).color);
await naming.locator('input[name=calendarName]').type('x');
const gone211 = !(await naming.locator('p.saved').isVisible());
await naming.locator('input[name=calendarName]').press('Backspace');
ck(211, v211 === `${NAME} two` && r211 === "A calendar's name has 1 to 60 characters, on one line." && n211 === 0 && hdr211.includes(NAME) && !hdr211.includes(`${NAME} two`) &&
  q211[0] === `PUT /api/calendars/${calId} 200` && q211.filter((q) => q === 'GET /api/calendars 200').length === 1 && !q211.some((q) => /GET \/api\/me/.test(q)) && gone211, `${q211.join(' ; ')} | ${green}`);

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
console.log('console errors:', w.consoleErrors([su, z], /script-src|status of 40[09]/).join(' || '));
await w.stop();
