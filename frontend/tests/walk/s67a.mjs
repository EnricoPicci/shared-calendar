// Section 6.7, checks 261 to 270: the sign-in screen, the account's language, "Language".
import * as w from './lib.mjs';
const { ck, TAG, one, vtext } = w;
await w.start();
const settle = w.settling(900);
const L = `walk-${TAG}-l@example.com`;
const I = `walk-${TAG}-i@example.com`;

// Set-up: the two invitations.
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
await w.nav(ad, "Users"); await settle(ad);
for (const x of [L, I]) if (await ad.locator("#users li", { hasText: x }).count()) await w.removeUser(ad, x);
await w.invite(ad, L);
const codeL = w.lastCode();
await w.invite(ad, I);
await w.signOut(ad);

const p = await w.person('lang');
const login = p.locator('#login');
const lang = login.locator('label.language select');
const err = login.locator('form.sign-in p.error');

// 261
const opts = await lang.locator('option').allInnerTexts();
ck(261, opts.join() === 'English,Italiano' && (await lang.inputValue()) === 'en' && /Language/.test(await login.locator('label.language').innerText()), opts.join());

// 262
await w.signIn(p, 'alice', 'Wrong-Pass-1!');
await err.filter({ hasText: /./ }).waitFor();
await lang.selectOption('it');
await settle(p);
const t262 = one(await login.innerText());
const htmlLang = await p.evaluate(() => document.documentElement.lang);
ck(262, ['Calendario condiviso', 'Indirizzo e-mail', 'Password', 'Accedi', 'Lingua'].every((x) => t262.includes(x)) && (await err.innerText()) === 'L’indirizzo e-mail o la password non sono corretti.' &&
  (await login.locator('form.sign-in input[name=email]').inputValue()) === 'alice@example.com' && (await login.locator('form.sign-in input[name=password]').inputValue()) === 'Wrong-Pass-1!' && htmlLang === 'it', `${await err.innerText()} | lang ${htmlLang}`);

// 263
await p.reload(); await settle(p);
const it263 = (await lang.inputValue()) === 'it' && /Accedi/.test(await login.innerText());
const stored = await p.evaluate(() => localStorage.getItem('shared-calendar.language'));
await lang.selectOption('en'); await p.reload(); await settle(p);
const en263 = /Sign in/.test(await login.innerText());
await lang.selectOption('it');
ck(263, it263 && stored === 'it' && en263, `stored ${stored}`);

// 264
const itBrowser = await w.person('it-browser', { locale: 'it-IT', context: { extraHTTPHeaders: { 'Accept-Language': 'it-IT,it;q=0.9' } } });
const t264a = one(await itBrowser.locator('#login').innerText());
const deBrowser = await w.person('de-browser', { locale: 'de-DE', context: { extraHTTPHeaders: { 'Accept-Language': 'de-DE,de;q=0.9' } } });
const t264b = one(await deBrowser.locator('#login').innerText());
await itBrowser.context().close(); await deBrowser.context().close();
ck(264, /Accedi/.test(t264a) && /Sign in/.test(t264b), 'browser languages set per context (it-IT, de-DE)');

// 265
let at = w.mark(p);
await w.signIn(p, 'admin'); await w.signedIn(p); await w.weekReady(p);
const q265 = w.since(p, at).map(w.short).filter((q) => q.includes('cognito/'));
const nav265 = (await w.navLinks(p)).join(',');
await w.signOut(p);
ck(265, q265.some((q) => q.includes('GetUser 200')) && !q265.some((q) => q.includes('UpdateUserAttributes')) && /Week/.test(nav265) && /Administrator/.test('Administrator') && /Sign in/.test(await login.innerText()), `${q265.join(' ; ')} | ${nav265}`);

// 266, 267
await lang.selectOption('it'); await p.reload(); await settle(p);
at = w.mark(p);
await w.signIn(p, L, codeL);
const fp = login.locator('section.first-password');
await fp.waitFor({ state: 'visible', timeout: 15000 });
const t266a = one(await fp.innerText());
const langShown = await login.locator('label.language').isVisible();
await w.choosePassword(p, w.USER_PW);
const det = p.locator('#details');
await det.locator('form.profile').waitFor({ state: 'visible', timeout: 30000 });
const t266b = one(await det.innerText());
await w.typeDetails(p, `${TAG}-l`);
await p.locator('#calendars .invitations li').first().waitFor({ timeout: 15000 });
const t266c = one(await p.locator('#calendars .invitations').innerText());
await p.locator('#calendars .invitations button.accept').click();
await p.locator('#calendars .yours a.open').first().waitFor({ timeout: 15000 });
await p.locator('#calendars .yours a.open').first().click(); await w.weekReady(p);
const frame = one(await w.header(p)) + ' ' + (await w.navLinks(p)).join(' ');
ck(266, /Scelga la sua password/.test(t266a) && !langShown && /Nome/.test(t266b) && /Cognome/.test(t266b) && /Indirizzo postale/.test(t266b) && /Studio Ada/.test(t266c) && /Utente/.test(t266c) && /Accetta/.test(t266c) && /Rifiuta/.test(t266c) &&
  ['Utente', 'Settimana', 'Appuntamenti', 'I miei dati', 'Password', 'Calendari', 'Esci'].every((x) => frame.includes(x)), `${t266a.slice(0, 80)} | ${frame}`);
// Read here, not when the details show: the page writes its language to the account after
// them, and the request must have its answer.
const q267 = w.since(p, at).map(w.short).filter((q) => q.includes('cognito/'));
const iRTA = q267.findIndex((q) => q.includes('RespondToAuthChallenge'));
const after = q267.slice(iRTA + 1);
await w.signOut(p);
await lang.selectOption('en');
at = w.mark(p);
await w.signIn(p, L, w.USER_PW); await w.signedIn(p); await w.weekReady(p);
const q267b = w.since(p, at).map(w.short).filter((q) => q.includes('cognito/'));
const frame267 = (await w.navLinks(p)).join(' ');
await w.signOut(p);
ck(267, after[0]?.includes('GetUser 200') && after.filter((q) => q.includes('UpdateUserAttributes 200')).length === 1 && /Settimana/.test(frame267) && !q267b.some((q) => q.includes('UpdateUserAttributes')) && /Accedi/.test(await login.innerText()),
  `${after.join(' ; ')} | ${q267b.join(' ; ')}`);

// 268
await w.signIn(p, L, w.USER_PW); await w.signedIn(p); await w.weekReady(p);
await w.nav(p, 'I miei dati');
const me = p.locator('#me');
const sel = me.locator('select[name=language]');
await sel.waitFor({ state: 'visible' }); await settle(p);
const h268 = await w.hash(p);
const t268 = one(await me.innerText());
at = w.mark(p);
await sel.selectOption('en');
await p.locator('#app nav a.nav-link', { hasText: 'My details' }).waitFor({ timeout: 15000 }); await settle(p);
const q268 = w.since(p, at).map(w.short).filter((q) => q.includes('cognito/'));
const en268 = (await w.hash(p)) === h268 && (await me.locator('select[name=language]').inputValue()) === 'en' && /User/.test(await w.header(p));
await me.locator('select[name=language]').selectOption('it');
await p.locator('#app nav a.nav-link', { hasText: 'I miei dati' }).waitFor({ timeout: 15000 }); await settle(p);
ck(268, /Modifica/.test(t268) && /Lingua/.test(t268) && (await sel.inputValue()) === 'it' && en268 && q268.join() === 'POST /cognito/ UpdateUserAttributes 200' && (await w.hash(p)) === h268, q268.join(' ; '));

// 269
await p.context().setOffline(true);
await me.locator('select[name=language]').selectOption('en');
await me.locator('p.error, p.failure').filter({ hasText: /./ }).first().waitFor({ timeout: 15000 });
const e269 = (await w.vtexts(me.locator('p.error, p.failure'))).join();
const back269 = await me.locator('select[name=language]').inputValue();
await p.context().setOffline(false);
ck(269, e269 === 'La lingua non è stata cambiata. Il server non è raggiungibile. Controlli la connessione e riprovi.' && back269 === 'it' && /I miei dati/.test((await w.navLinks(p)).join()), e269);
await w.signOut(p);

// 270
await w.signIn(p, 'admin'); await w.signedIn(p);
// The sign-out kept the screen of the person before: the week is asked for by its address.
await w.go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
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
