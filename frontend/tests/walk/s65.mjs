// Section 6.5, checks 249 to 256.
import * as w from './lib.mjs';
const { ck, TAG, one, vtext } = w;
await w.start();
const settle = w.settling(900);
const p = await w.person('shared');

// 249
await w.signIn(p, 'admin'); await w.signedIn(p); await w.weekReady(p);
// What check 250 looks at: another person's appointment on next week's Wednesday, 12:00–13:00.
// The script starts from the stack as seeded, so it books one here; it is cancelled before check 256.
await w.today(p); await w.nextWeek(p);
await w.slot(p, 2, '12:00–13:00').click();
await p.locator('#week dialog.book').waitFor({ state: 'visible' });
await p.locator('#week dialog.book select[name=userId] option', { hasText: 'Carla Fracci' }).waitFor({ state: 'attached' });
await p.locator('#week dialog.book select[name=userId]').selectOption({ label: 'Carla Fracci' });
await p.locator('#week dialog.book button.submit').click();
await p.locator('#week dialog.book').waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(p);
await w.nav(p, 'Availability'); await settle(p);
const od = p.locator('#availability section.one-date');
await od.locator('form.choose input[name=date]').fill(w.WALK_DATE);
await od.locator('form.choose button.submit').click(); await settle(p);
await od.locator('button.edit').click();
await od.locator('button.make-closed').isVisible();
await od.locator('button.discard').click();
await od.locator('button.make-closed').click();
await p.locator('#availability dialog.delete').waitFor({ state: 'visible' });
await p.evaluate(() => document.querySelector('#app header button.sign-out').click());
await p.locator('#login').waitFor({ state: 'visible' });
const at = w.mark(p);
await w.signIn(p, 'alice'); await w.signedIn(p); await w.weekReady(p); await settle(p);
const h249 = await w.hash(p);
const html = await p.locator('main.screen').evaluate((m) => [...m.querySelectorAll(':scope > section:not([hidden])')].map((s) => s.id).join(','));
const dlg = await p.locator('dialog[open]').count();
const adminRoutes = w.since(p, at).filter((r) => /\/(users|patterns|types|overrides|settings$|mail\/settings)/.test(r.u) && r.m !== 'GET' || /\/(users|patterns|overrides|mail\/settings)/.test(r.u));
ck(249, h249 === `#/calendars/${w.ADA}/week` && html === 'week' && dlg === 0 && !(await w.navLinks(p)).includes('Availability') && adminRoutes.length === 0, `${h249} | shown ${html} | admin routes ${adminRoutes.map(w.short)}`);

// 250
await w.nextWeek(p);
const busy = w.day(p, 2).locator('.block.busy', { hasText: '12:00–13:00' });
const t250 = one(await busy.innerText().catch(() => ''));
const tag250 = await busy.evaluate((e) => e.tagName).catch(() => '');
ck(250, t250 === '12:00–13:00 busy' && tag250 === 'DIV', `${t250} ${tag250}`);

// 251
const bd = p.locator('#week dialog.book');
await w.slot(p, 3, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('textarea[name=note]').fill(`walk-${TAG} last`);
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(p);
await w.appt(p, 3, '11:00').click();
await p.locator('#detail button.change').click();
await p.locator('#week .moving').waitFor({ state: 'visible' });
const label = await p.locator('#week .week-label').innerText();
await w.signOut(p);
await w.signIn(p, 'alice'); await w.signedIn(p); await w.weekReady(p);
const today251 = await p.locator('#week .week-label').innerText();
await w.nextWeek(p);
ck(251, !(await p.locator('#week .moving').isVisible()) && today251 !== label, `${label} -> ${await p.locator('#week .week-label').innerText()}`);

// 252
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
const abd = ad.locator('#week dialog.book');
await w.slot(ad, 4, '10:00–11:00').click();
await abd.waitFor({ state: 'visible' });
await abd.locator('select[name=userId] option', { hasText: 'Alice Liddell' }).waitFor({ state: 'attached' });
await abd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
await abd.locator('textarea[name=note]').fill(`walk-${TAG} elsewhere`);
await abd.locator('button.submit').click();
await abd.waitFor({ state: 'hidden', timeout: 15000 });
const shown = () => p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await shown(); await settle(p); await w.weekReady(p);
const seen252 = (await w.appt(p, 4, '10:00').count()) === 1;
await w.slot(p, 4, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('textarea[name=note]').fill('kept');
await shown(); await settle(p);
const kept = (await bd.isVisible()) && (await bd.locator('textarea[name=note]').inputValue()) === 'kept';
await bd.locator('button.close').click();
for (const [i, t] of [[3, '11:00'], [4, '10:00']]) {
  await w.appt(p, i, t).click();
  await p.locator('#detail button.cancel').click();
  await p.locator('#detail').waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(p);
}
ck(252, seen252 && kept, '');

// 253
await p.context().setOffline(true);
const before = await p.locator('#week .week-label').innerText();
const days = await p.locator('#week .days').innerText();
await p.locator('#week button.next').click(); await settle(p);
const err = await vtext(p.locator('#week p.error, #week .unread p.error, #week p.failure'));
const still = (await p.locator('#week .days').innerText()) === days;
await p.context().setOffline(false);
await w.today(p); await settle(p);
ck(253, err.length > 0 && still && (await vtext(p.locator('#week p.error, #week .unread p.error, #week p.failure'))) === '', `${err} | label ${before}`);

// 254
await p.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/nonsense`); await settle(p);
const h254a = await w.hash(p);
await p.goBack(); await settle(p);
const h254b = await w.hash(p);
await p.evaluate(() => { location.hash = '#/nonsense'; }); await settle(p);
const h254c = await w.hash(p);
const at254 = w.mark(p);
await p.evaluate(() => { location.hash = '#/calendars/ZZZZZZZZZZZZZZZZZZZZZZZZZZ/week'; }); await settle(p);
const h254d = await w.hash(p);
const asked = w.since(p, at254).filter((r) => r.u.includes('ZZZZ'));
ck(254, h254a === `#/calendars/${w.ADA}/week` && h254b !== `#/calendars/${w.ADA}/nonsense` && h254c === '#/calendars' && h254d === '#/calendars' && asked.length === 0, `${h254a} | back ${h254b} | ${h254c} | ${h254d}`);

// 255
await p.evaluate((h) => { location.hash = h; }, `#/calendars/${w.BRUNO}/me`); await settle(p);
await p.reload(); await settle(p);
const login = await p.locator('#login').isVisible();
await w.signIn(p, 'alice'); await w.signedIn(p); await settle(p);
ck(255, login && (await w.hash(p)) === `#/calendars/${w.BRUNO}/me` && (await p.locator('#me').isVisible()), await w.hash(p));

// 256
await p.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/appointments`); await settle(p);
const listed = p.locator('#appointments button.row', { hasText: `walk-${TAG} listed` });
if (await listed.count()) {
  await listed.click();
  await p.locator('#detail button.cancel').click();
  await p.locator('#detail').waitFor({ state: 'hidden', timeout: 15000 }); await settle(p);
}
const mine = (await p.locator('#appointments button.row').allInnerTexts()).map(one);
// The appointment booked for check 250 is cancelled, as the removal of its person did.
await w.nav(ad, 'Week'); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
await w.appt(ad, 2, '12:00').click();
await ad.locator('#detail button.cancel').click();
await ad.locator('#detail').waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
await w.nav(ad, 'Users'); await settle(ad);
const runRows = await ad.locator('#users li', { hasText: `walk-${TAG}` }).allInnerTexts();
for (const r of runRows) { const mail = r.match(/walk-\S+@example\.com/)?.[0]; if (mail) await w.removeUser(ad, mail); }
await w.nav(ad, 'Week'); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
const wed = (await w.day(ad, 2).locator('button.appointment', { hasText: '12:00' }).count());
await w.nav(ad, 'Users'); await settle(ad);
const users = (await ad.locator('#users li .name').allInnerTexts()).join(',');
ck(256, !mine.some((t) => t.includes(`walk-${TAG}`)) && wed === 0 && users === 'Alice Liddell,Carla Fracci', `${mine.join(' / ')} | removed ${runRows.length} | users ${users}`);
console.log('console errors:', w.consoleErrors([p, ad], /script-src|status of 40[0-9]|ERR_INTERNET_DISCONNECTED/).join(' || '));
await w.stop();
