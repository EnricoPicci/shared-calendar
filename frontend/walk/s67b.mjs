// Section 6.7, checks 261 to 270: the sign-in screen, the account's language, "Language".
import * as w from './lib.mjs';
const { ck, TAG, one, vtext } = w;
await w.start();
const settle = (p) => p.waitForTimeout(900);
const L = `walk-${TAG}-l@example.com`;
const I = `walk-${TAG}-i@example.com`;
const p = await w.person('lang');
// 270
await w.signIn(p, 'admin'); await w.signedIn(p); await p.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
const bd = p.locator('#week dialog.book');
await w.slot(p, 0, '09:00–10:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('select[name=userId] option', { hasText: `Walk ${TAG}-l` }).waitFor({ state: 'attached' });
await bd.locator('select[name=userId]').selectOption({ label: `Walk ${TAG}-l` });
await bd.locator('textarea[name=note]').fill(`walk-${TAG} lingua`);
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 });
await w.nav(p, 'My details');
const ms = p.locator('#me select[name=language]');
await ms.waitFor({ state: 'visible' }); await settle(p);
const h270 = await w.hash(p);
await ms.selectOption('it');
await p.locator('#app nav a.nav-link', { hasText: 'I miei dati' }).waitFor({ timeout: 15000 }); await settle(p);
const f270 = one(await w.header(p)) + ' ' + (await w.navLinks(p)).join(' ') + ' ' + one(await p.locator('#me').innerText());
ck(270, (await w.hash(p)) === h270 && ['I miei dati', 'Amministratore', 'Settimana', 'Impostazioni', 'Utenti', 'Disponibilità', 'Password', 'Modifica', 'Lingua'].every((x) => f270.includes(x)) && (await ms.inputValue()) === 'it', f270.slice(0, 200));
await w.stop();
