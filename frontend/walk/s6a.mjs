// Sections 6.1 to 6.4, checks 221 to 248.
import * as w from './lib.mjs';
import { execSync } from 'node:child_process';
const { ck, TAG, one, vtext, vtexts } = w;
await w.start();
const settle = (p) => p.waitForTimeout(900);
const REPO = w.REPO;
const FIRST = `walk-${TAG}-first@example.com`;
const TEMP = `Walk-${TAG}-Temp-1!`;
const NEWPW = `Walk-${TAG}-First-2?`;
const ONLY = process.env.ONLY ?? '';

if (!ONLY || ONLY === '61') {
  execSync(`printf '%s\\n%s\\n' '${TEMP}' '${TEMP}' | DYNAMODB_PORT=8002 npm run test-user -w backend -- local ${FIRST} ${w.ADA} >/dev/null 2>&1`, { cwd: REPO, shell: '/bin/bash' });
  const p = await w.person('first');
  const login = p.locator('#login');
  const fp = login.locator('section.first-password');
  const form = fp.locator('form');
  // 221
  let at = w.mark(p);
  await w.signIn(p, FIRST, TEMP);
  await fp.waitFor({ state: 'visible', timeout: 15000 }); await settle(p);
  const q221 = w.since(p, at).map(w.short);
  const t221 = one(await fp.innerText());
  const f221 = await p.evaluate(() => document.activeElement?.name);
  const needs = await vtexts(form.locator('ul li'));
  ck(221, /Choose your password/.test(t221) && t221.includes(`You signed in as ${FIRST} with a temporary password. Choose your own password to go on.`) && f221 === 'next' && needs.length === 5 && /Type the new password once more\./.test(t221) &&
    (await form.locator('button.submit').isDisabled()) && /Cancel/.test(t221) && !(await p.locator('#app').isVisible()) && q221.join() === 'POST /cognito/ InitiateAuth 200', `${q221} | needs ${needs.length}`);
  // 222
  await form.locator('input[name=next]').fill('walk');
  let shrinking = true; let last = (await vtexts(form.locator('ul li'))).length;
  for (const ch of NEWPW.slice(4)) {
    await form.locator('input[name=next]').press(ch === '?' ? 'Shift+Slash' : ch);
    const c = (await vtexts(form.locator('ul li'))).length; if (c > last) shrinking = false; last = c;
  }
  if ((await form.locator('input[name=next]').inputValue()) !== NEWPW) await form.locator('input[name=next]').fill(NEWPW);
  await form.locator('input[name=again]').fill(NEWPW.slice(0, -1));
  const differ = (await vtexts(form.locator('p.hint, p.error'))).join(' / ');
  await form.locator('input[name=again]').fill(NEWPW);
  const same = (await vtexts(form.locator('p.hint, p.error'))).join(' / ');
  ck(222, shrinking && last === 0 && /The two new passwords are not the same\./.test(differ) && !/not the same/.test(same) && (await form.locator('button.submit').isEnabled()), differ);
  // 223
  at = w.mark(p);
  await form.locator('button.cancel').click();
  await login.locator('form.sign-in').waitFor({ state: 'visible' });
  const f223 = await p.evaluate(() => document.activeElement?.name);
  ck(223, (await login.locator('form.sign-in input[name=email]').inputValue()) === FIRST && (await login.locator('form.sign-in input[name=password]').inputValue()) === '' && f223 === 'password' &&
    (await vtext(login.locator('form.sign-in p.error'))) === '' && w.since(p, at).filter((r) => r.u.includes('cognito')).length === 0, `focus ${f223}`);
  await w.signIn(p, FIRST, TEMP);
  await fp.waitFor({ state: 'visible', timeout: 15000 });
  const empty223 = (await form.locator('input[name=next]').inputValue()) === '' && (await form.locator('input[name=again]').inputValue()) === '';
  // 224
  await form.locator('input[name=next]').fill('Weak-1');
  await form.locator('input[name=again]').fill('Weak-1');
  at = w.mark(p);
  await form.locator('input[name=again]').press('Enter'); await settle(p);
  ck(224, empty223 && w.since(p, at).length === 0 && (await vtexts(form.locator('ul li'))).length > 0 && (await form.locator('button.submit').isDisabled()), '');
  // 225
  await form.locator('input[name=next]').fill(NEWPW);
  await form.locator('input[name=again]').fill(NEWPW);
  at = w.mark(p);
  await form.locator('button.submit').click();
  await w.signedIn(p); await w.weekReady(p); await settle(p);
  const q225 = w.since(p, at).map(w.short).filter((q) => q.includes('cognito/'));
  const hdr = one(await w.header(p));
  const html = await p.content();
  const url = await p.evaluate(() => location.href);
  ck(225, q225[0] === 'POST /cognito/ RespondToAuthChallenge 200' && /Studio Ada/.test(hdr) && hdr.includes(FIRST) && /User/.test(hdr) && (await w.hash(p)).endsWith('/week') && !(await p.locator('#details').isVisible()) &&
    !html.includes(NEWPW) && !html.includes(TEMP) && !url.includes('eyJ'), `${q225.join(' ; ')} | ${hdr}`);
  // 226, 227
  await w.signOut(p);
  await w.signIn(p, FIRST, TEMP);
  await login.locator('form.sign-in p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
  const e226 = await login.locator('form.sign-in p.error').innerText();
  ck(226, e226 === 'The e-mail address or the password is not correct.' && !(await fp.isVisible()), e226);
  await w.signIn(p, FIRST, NEWPW); await w.signedIn(p); await w.weekReady(p);
  ck(227, /Studio Ada/.test(await w.header(p)) && (await w.hash(p)).endsWith('/week'), '');
  await w.signOut(p);
  // 228
  const ad = await w.person('admin');
  await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
  await w.nav(ad, 'Users');
  const r228 = one(await ad.locator('#users li', { hasText: FIRST }).innerText());
  await w.removeUser(ad, FIRST);
  ck(228, /Test User/.test(r228) && /accepted/.test(r228) && (await ad.locator('#users li', { hasText: FIRST }).count()) === 0, r228);
  await p.context().close(); await ad.context().close();
}

if (!ONLY || ONLY === '62') {
  // 231
  const ad = await w.person('admin');
  await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
  await w.invite(ad, `walk-${TAG}-e@example.com`);
  const code = w.lastCode();
  const e = await w.person('e');
  await w.signIn(e, `walk-${TAG}-e@example.com`, code);
  await w.choosePassword(e, w.USER_PW);
  const det = e.locator('#details');
  const form = det.locator('form.profile');
  await form.waitFor({ state: 'visible', timeout: 30000 }); await settle(e);
  const t231 = one(await det.innerText());
  const hdr = one(await w.header(e));
  const vals = [await form.locator('input[name=givenName]').inputValue(), await form.locator('input[name=familyName]').inputValue(), await form.locator('textarea[name=address]').inputValue()].join('');
  ck(231, t231.includes('Before you go on, type your first name, your last name and your postal address. The Administrators of your calendars see them.') && /First name/.test(t231) && /Last name/.test(t231) && /Postal address/.test(t231) && /Save/.test(t231) && vals === '' &&
    hdr === `Shared calendar walk-${TAG}-e@example.com Sign out` && (await w.navLinks(e)).length === 0 && (await w.hash(e)) === '#/details', `${hdr} | ${await w.hash(e)}`);
  // 232
  let at = w.mark(e);
  await form.locator('button.submit').click();
  const r232 = await vtexts(form.locator('p.refusal'));
  const marked = await form.locator('[aria-invalid=true]').count();
  ck(232, r232.length === 3 && marked === 3 && w.since(e, at).length === 0, r232.join(' / '));
  // 233
  await form.locator('input[name=givenName]').type('W');
  const r233 = await vtexts(form.locator('p.refusal'));
  ck(233, r233.length === 2, r233.join(' / '));
  // 234
  for (const h of ['#/calendars', `#/calendars/${w.ADA}/week`]) { await e.evaluate((x) => { location.hash = x; }, h); await settle(e); }
  ck(234, (await w.hash(e)) === '#/details' && (await det.isVisible()), await w.hash(e));
  // 235
  await form.locator('input[name=givenName]').fill('Walk');
  await form.locator('input[name=familyName]').fill(`${TAG}-e`);
  await form.locator('textarea[name=address]').fill('Via di Prova 1\n00100 Roma');
  at = w.mark(e);
  await form.locator('button.submit').click();
  await e.locator('#calendars').waitFor({ state: 'visible', timeout: 15000 }); await settle(e);
  const q235 = w.since(e, at).map(w.short);
  const inv = one(await e.locator('#calendars .invitations').innerText());
  ck(235, q235[0] === "PUT /api/me 200" && q235.filter((q) => /GET \/api\/me/.test(q)).length <= 1 && /Studio Ada/.test(inv), `${q235.join(' ; ')} | ${inv}`);
  // 237
  at = w.mark(e);
  await e.locator("#calendars .invitations button.accept").first().click();
  await e.locator("#calendars .yours li", { hasText: "Studio Ada" }).waitFor({ timeout: 15000 }); await settle(e);
  console.log("accept:", w.since(e, at).map(w.short).join(" ; "));
  await w.signOut(e);
  await e.goto(w.URL);
  await w.signIn(e, `walk-${TAG}-e@example.com`, w.USER_PW); await w.signedIn(e); await w.weekReady(e);
  const h237 = await w.hash(e);
  await w.nav(e, 'My details'); await e.locator('#me button.ask-edit').waitFor({ state: 'visible' }); await settle(e);
  const me237 = one(await e.locator('#me').innerText());
  ck(237, h237 === `#/calendars/${w.ADA}/week` && me237.includes(`Walk`) && me237.includes(`${TAG}-e`) && /Via di Prova 1 00100 Roma/.test(me237) && /Edit/.test(me237), h237);
  // 238
  await w.nav(ad, "Week"); await w.weekReady(ad); await w.nav(ad, "Users"); await settle(ad);
  const r238 = await ad.locator('#users li', { hasText: `walk-${TAG}-e@example.com` }).innerText();
  await w.removeUser(ad, `walk-${TAG}-e@example.com`);
  ck(238, r238.includes(`Walk ${TAG}-e`) && /Via di Prova 1\n00100 Roma/.test(r238) && /accepted/.test(r238), one(r238));
  await e.context().close(); await ad.context().close();
}

if (!ONLY || ONLY === '63') {
  const K = `walk-${TAG}-k@example.com`;
  const ad = await w.person('admin');
  await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
  const br = await w.person('bruno');
  await w.signIn(br, 'bruno'); await w.signedIn(br); await w.weekReady(br);
  // 239
  const n0 = (await w.mails(K)).length;
  await w.invite(ad, K);
  const code = w.lastCode();
  await w.invite(br, K);
  await ad.waitForTimeout(3000);
  const rowA = one(await ad.locator('#users li', { hasText: K }).innerText());
  const rowB = one(await br.locator('#users li', { hasText: K }).innerText());
  const mk = (await w.mails(K)).slice(n0);
  const body = mk.map((m) => `${m.subject} ${m.text ?? ''} ${m.html ?? ''}`).join(' ');
  ck(239, /invited/.test(rowA) && /invited/.test(rowB) && mk.length === 1 && mk[0].subject === 'An invitation is waiting for you' && /Hello, you have been invited to a calendar\. Sign in at https:\/\/example\.com/.test(body) && !/Studio/.test(body) && !/Pass|password:/i.test(body.replace(/password/gi, (x) => x)) , `${rowA} | ${rowB} | ${mk.map((m) => m.subject)} | ${one((mk[0]?.text ?? '').slice(0, 160))}`);
  // 240
  const k = await w.person('k');
  await w.signIn(k, K, code);
  await w.choosePassword(k, w.USER_PW);
  await w.typeDetails(k, `${TAG}-k`);
  const cal = k.locator('#calendars');
  await cal.locator('.invitations li').nth(1).waitFor({ timeout: 30000 }); await settle(k);
  const inv240 = (await cal.locator('.invitations li').allInnerTexts()).map(one);
  const yours240 = one(await cal.locator('.yours').innerText());
  ck(240, inv240.length === 2 && inv240.some((r) => /^Studio Ada User Accept Decline$/.test(r)) && inv240.some((r) => /^Studio Bruno User Accept Decline$/.test(r)) && /You have no calendar yet\./.test(yours240), `${inv240.join(' / ')} | ${yours240}`);
  // 241
  let at = w.mark(k);
  await cal.locator('.invitations li', { hasText: 'Studio Bruno' }).locator('button.decline').click();
  const disabled = await cal.locator('.invitations button:disabled').count();
  await cal.locator('.invitations li', { hasText: 'Studio Bruno' }).waitFor({ state: 'detached', timeout: 15000 }); await settle(k);
  const q241 = w.since(k, at).map(w.short);
  ck(241, q241[0] === `POST /api/me/invitations/${w.BRUNO}/decline 200` || /decline 20\d/.test(q241[0] ?? '') && q241[1] === 'GET /api/me 200' && q241.length === 2, `${q241.join(' ; ')} | disabled while away ${disabled}`);
  // 242
  at = w.mark(k);
  await cal.locator('.invitations li', { hasText: 'Studio Ada' }).locator('button.accept').click();
  await cal.locator('.yours li', { hasText: 'Studio Ada' }).waitFor({ timeout: 15000 }); await settle(k);
  const q242 = w.since(k, at).map(w.short);
  const y242 = one(await cal.locator('.yours li', { hasText: 'Studio Ada' }).innerText());
  ck(242, /accept 20\d/.test(q242[0] ?? '') && q242[0].includes(w.ADA) && !(await cal.locator('.invitations').isVisible()) && y242 === 'Studio Ada User Open Leave this calendar' && (await w.hash(k)) === '#/calendars', `${q242.join(' ; ')} | ${y242}`);
  // 243
  await w.nav(br, 'Week'); await w.weekReady(br); await w.nav(br, 'Users'); await settle(br);
  const rk = br.locator('#users li', { hasText: K });
  const t243 = one(await rk.innerText());
  const red = await rk.locator('.status').evaluate((x) => getComputedStyle(x).color);
  const resend243 = await rk.locator('button.ask-resend').isVisible();
  await w.invite(br, K); await settle(br);
  ck(243, /declined/.test(t243) && /Remove/.test(t243) && !resend243 && /invited/.test(one(await rk.innerText())), `${t243} | ${red}`);
  // 244
  const visible = () => k.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await visible(); await settle(k);
  ck(244, (await cal.locator('.invitations li', { hasText: 'Studio Bruno' }).count()) === 1, 'the tab shown again: the event sent to the page');
  // 245
  await w.removeUser(br, K);
  await cal.locator('.invitations li', { hasText: 'Studio Bruno' }).locator('button.accept').click();
  await cal.locator('p.error, p.notice, p.failure').filter({ hasText: /no longer waiting/ }).first().waitFor({ timeout: 15000 });
  const e245 = (await vtexts(cal.locator('p.error, p.notice, p.failure'))).join();
  await settle(k);
  const gone245 = (await cal.locator('.invitations li', { hasText: 'Studio Bruno' }).count()) === 0;
  await w.invite(br, K);
  await visible(); await settle(k);
  await cal.locator('.invitations li', { hasText: 'Studio Bruno' }).locator('button.accept').click();
  await cal.locator('.yours li', { hasText: 'Studio Bruno' }).waitFor({ timeout: 15000 }); await settle(k);
  ck(245, e245 === 'This invitation is no longer waiting: it was withdrawn, or it has been answered already.' && gone245 && (await cal.locator('.yours li').count()) === 2 && !(await cal.locator('.invitations').isVisible()), e245);
  // 246
  await cal.locator('.yours li', { hasText: 'Studio Ada' }).locator('button.ask-leave').click();
  at = w.mark(k);
  await cal.locator('dialog.leave button.submit').click();
  await cal.locator('.yours li', { hasText: 'Studio Ada' }).waitFor({ state: 'detached', timeout: 15000 }); await settle(k);
  const q246 = w.since(k, at).map(w.short);
  ck(246, q246[0] === `DELETE /api/me/calendars/${w.ADA} 200` && !(await cal.locator('dialog.leave').isVisible()) && (await cal.locator('.yours li').count()) === 1 && (await k.locator('#app').isVisible()), q246.join(' ; '));
  // 247
  await k.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/week`); await settle(k); await w.weekReady(k);
  const h247 = await w.hash(k);
  const hdr247 = one(await w.header(k));
  await k.locator('#app header a.to-calendars').click(); await settle(k);
  ck(247, h247 === `#/calendars/${w.BRUNO}/week` && /Studio Bruno/.test(hdr247), h247);
  // 248
  await cal.locator('.yours li', { hasText: 'Studio Bruno' }).locator('button.ask-leave').click();
  at = w.mark(k);
  await cal.locator('dialog.leave button.submit').click();
  await k.locator('#login').waitFor({ state: 'visible', timeout: 15000 }); await settle(k);
  const q248 = w.since(k, at).map(w.short).filter((q) => q.startsWith('DELETE'));
  const n248 = await k.locator('#login p.notice').innerText();
  const green = await k.locator('#login p.notice').evaluate((x) => getComputedStyle(x).color);
  await w.signIn(k, K, w.USER_PW);
  await k.locator('#login form.sign-in p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
  const e248 = await k.locator('#login form.sign-in p.error').innerText();
  const n248b = await vtext(k.locator('#login p.notice'));
  await w.nav(ad, 'Week'); await w.weekReady(ad); await w.nav(ad, 'Users'); await settle(ad);
  await w.nav(br, 'Week'); await w.weekReady(br); await w.nav(br, 'Users'); await settle(br);
  const listed = (await ad.locator('#users li', { hasText: K }).count()) + (await br.locator('#users li', { hasText: K }).count());
  ck(248, q248[0] === `DELETE /api/me/calendars/${w.BRUNO} 204` && n248 === 'You left your last calendar, so your account was closed. To come back, ask an Administrator for a new invitation.' && e248 === 'The e-mail address or the password is not correct.' && n248b === '' && listed === 0, `${q248} | ${green}`);
  console.log('console errors:', [...k.logs, ...ad.logs, ...br.logs].filter((l) => /^(error|pageerror)/.test(l)).filter((l) => !/script-src|status of 40[0-9]/.test(l)).join(' || '));
}
await w.stop();
