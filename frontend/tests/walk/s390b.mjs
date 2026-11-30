// At 390 × 844: checks 111, 126, 220, 229, 236, 283 (their layout rules), in LANG_ (en or it).
import * as w from './lib.mjs';
import { execSync } from 'node:child_process';
const { ck, TAG, one } = w;
const LANG = process.env.LANG_ ?? 'en';
const sfx = LANG === 'it' ? ' it' : '';
await w.start();
const settle = w.settling(800);
const go = w.go;
const REPO = w.REPO;
const rect = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) }; });
async function signIn(name, pw) {
  const p = await w.person(name);
  if (LANG === 'it') await p.locator('#login label.language select').selectOption('it');
  await w.signIn(p, name, pw); await w.signedIn(p); await settle(p);
  if (LANG === 'it') { await go(p, '#/me'); await settle(p); await p.locator('#me select[name=language]').selectOption('it').catch(() => {}); await p.waitForTimeout(1500); }
  return p;
}
async function backToEn(p) { if (LANG === 'it') { await go(p, '#/me'); await settle(p); await p.locator('#me select[name=language]').selectOption('en').catch(() => {}); await p.waitForTimeout(1200); } }
// The header: rows by the top of their pieces.
async function headerRows(p) {
  return p.locator('#app header').evaluate((h) => {
    const pieces = [...h.querySelectorAll('*')].filter((e) => e.offsetParent && e.children.length === 0 && e.textContent.trim());
    // A piece is on a row when its middle is within the row's height: a button centred beside a
    // smaller text starts higher than the text and is still on its row.
    const rows = [];
    for (const e of pieces) {
      const r = e.getBoundingClientRect();
      const middle = (r.top + r.bottom) / 2;
      const row = rows.find((x) => middle >= x.top && middle <= x.bottom);
      if (row) { row.texts.push(e.textContent.trim()); row.top = Math.min(row.top, r.top); row.bottom = Math.max(row.bottom, r.bottom); }
      else rows.push({ top: r.top, bottom: r.bottom, texts: [e.textContent.trim()] });
    }
    return rows.sort((a, b) => a.top - b.top).map((x) => x.texts.join(' '));
  });
}

// 111 and 126 as admin
const ad = await signIn('admin');
await go(ad, `#/calendars/${w.ADA}/settings`); await settle(ad);
const daily = await rect(ad.locator('#settings form.daily'));
const set = await rect(ad.locator('#settings form.settings:not(.daily):not(.naming)'));
ck(`111${sfx}`, daily.t >= set.b - 1 && daily.r <= 390 && await w.noSideScroll(ad), JSON.stringify({ daily, set }));
await go(ad, `#/calendars/${w.ADA}/users`); await settle(ad);
const LONG = `walk-${TAG}-a-rather-long-address-for-a-phone@example.com`;
await ad.locator('#users form input[name=email]').fill(LONG);
await ad.locator('#users form button.submit').first().click();
const dq = await ad.locator('#users dialog.invite').evaluate((d) => { const r = d.getBoundingClientRect(); return [...d.querySelectorAll('p')].filter((p) => p.offsetParent).every((p) => p.getBoundingClientRect().right <= r.right + 1) && r.right <= innerWidth + 1; });
await ad.locator('#users dialog.invite button.submit').click();
await ad.locator('#users dialog.invite button.done').waitFor({ state: 'visible', timeout: 15000 });
await ad.locator('#users dialog.invite button.done').click(); await settle(ad);
const rows126 = await ad.locator('#users ul li').evaluateAll((lis) => lis.filter((li) => li.offsetParent).map((li) => {
  const R = li.getBoundingClientRect();
  const bs = [...li.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect());
  const texts = [...li.querySelectorAll('*')].filter((e) => e.offsetParent && e.children.length === 0 && !e.closest('button') && e.textContent.trim()).map((e) => e.getBoundingClientRect());
  const btnTop = Math.min(...bs.map((b) => b.top));
  return { ok: bs.length > 0 && new Set(bs.map((b) => Math.round(b.top))).size === 1 && Math.abs(Math.max(...bs.map((b) => b.right)) - R.right) < 20 && texts.every((t) => t.bottom <= btnTop + 1 && t.right <= R.right + 1), n: bs.length, txt: li.innerText.split('\n')[0] };
}));
const pad126 = await w.noSideScroll(ad);
const lr = ad.locator('#users li', { hasText: LONG });
await lr.locator('button.ask-remove').click(); await ad.locator('#users dialog.delete button.submit').click(); await lr.waitFor({ state: 'detached', timeout: 15000 });
ck(`126${sfx}`, dq && pad126 && rows126.every((r) => r.ok) && rows126.some((r) => r.n === 2), JSON.stringify(rows126));

// 275 at this width, in Italian only: the longer words of a detail's buttons, of a full tab and of a row of "Users".
if (LANG === 'it') {
  await go(ad, `#/calendars/${w.ADA}/week`); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
  await ad.locator('#week button.appointment').first().click();
  const btns = await ad.locator('#detail .actions button').evaluateAll((bs) => bs.filter((b) => b.offsetParent).map((b) => ({ t: b.textContent.trim(), ok: b.scrollWidth <= b.clientWidth + 1, top: Math.round(b.getBoundingClientRect().top) })));
  await ad.keyboard.press('Escape');
  const tab = await ad.locator('#week button.slot.tab.full').first().evaluate((e) => ({ t: e.innerText, ok: e.scrollWidth <= e.clientWidth + 1 })).catch(() => null);
  await go(ad, `#/calendars/${w.ADA}/users`); await settle(ad);
  const row = await ad.locator('#users ul li').first().evaluate((li) => { const bs = [...li.querySelectorAll('button')].filter((b) => b.offsetParent); const tops = new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))); return { rowH: Math.round(li.getBoundingClientRect().height), tops: tops.size, right: Math.round(li.getBoundingClientRect().right - Math.max(...bs.map((b) => b.getBoundingClientRect().right))) }; });
  ck(`275@${w.WIDTH}`, btns.every((b) => b.ok) && btns.some((b) => b.t === 'Annulla appuntamento') && tab?.t === 'Pieno' && tab.ok && row.tops === 1 && row.right < 20, `${JSON.stringify(btns)} | ${JSON.stringify(tab)} | ${JSON.stringify(row)}`);
}
await backToEn(ad);

// 220 as the super-user
const su = await signIn('superuser');
await go(su, '#/calendars'); await settle(su);
const all = su.locator('#all-calendars');
const head220out = await headerRows(su);
const form220 = await all.locator('form.create').evaluate((f) => [...f.querySelectorAll('input, button')].every((e) => e.getBoundingClientRect().right <= innerWidth + 1 && e.getBoundingClientRect().left >= 0));
const crow = await all.locator('li.calendar-row').evaluateAll((lis) => lis.map((li) => {
  const R = li.getBoundingClientRect();
  const bs = [...li.querySelectorAll('button, a.open')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect());
  const inside = [...li.querySelectorAll('*')].filter((e) => e.offsetParent).every((e) => e.getBoundingClientRect().right <= R.right + 1);
  return { inside, together: new Set(bs.map((b) => Math.round(b.top))).size === 1, rightEnd: Math.abs(Math.max(...bs.map((b) => b.right)) - R.right) < 20 };
}));
const row = all.locator('li.calendar-row', { hasText: 'Studio Bruno' });
await row.locator('button.ask-delete').click(); await settle(su);
const del = await su.locator('#all-calendars dialog.delete').evaluate((d) => { const r = d.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && [...d.querySelectorAll('input, button')].filter((e) => e.offsetParent).every((e) => { const q = e.getBoundingClientRect(); return q.right <= r.right + 1 && q.bottom <= r.bottom + 1; }); });
await su.keyboard.press('Escape'); await settle(su);
await go(su, `#/calendars/${w.ADA}/week`); await w.weekReady(su);
const head220in = await headerRows(su);
const words = await su.evaluate(() => [...document.querySelectorAll('button, a, h1, h2, h3, label, span')].filter((e) => e.offsetParent && /\S/.test(e.textContent)).filter((e) => { const s = getComputedStyle(e); return s.wordBreak === 'break-all'; }).length);
const role = LANG === 'it' ? 'Superutente' : 'Super-user';
ck(`220${sfx}`, form220 && crow.every((r) => r.inside && r.together && r.rightEnd) && del && head220out.length === 2 && /superuser@example.com/.test(head220out[1]) && head220in.length === 2 && head220in[1].includes(role) && words === 0 && await w.noSideScroll(su),
  `${JSON.stringify(crow)} | out: ${head220out.join(' / ')} | in: ${head220in.join(' / ')}`);
await backToEn(su);

// 283 as alice
const al = await signIn('alice');
await go(al, '#/calendars'); await settle(al);
const yr = await al.locator('#calendars .yours li').evaluateAll((lis) => lis.map((li) => {
  const bs = [...li.querySelectorAll('button, a.open')].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect());
  const name = li.querySelector('.name')?.getBoundingClientRect(); const role = li.querySelector('.role')?.getBoundingClientRect();
  const R = li.getBoundingClientRect();
  return { firstLine: name && role ? Math.abs(name.top - role.top) < 4 : null, btnsTogether: new Set(bs.map((b) => Math.round(b.top))).size === 1, below: bs.every((b) => b.top >= (name?.bottom ?? 0) - 1), rightEnd: Math.abs(Math.max(...bs.map((b) => b.right)) - R.right) < 20 };
}));
const headOut = await headerRows(al);
await go(al, `#/calendars/${w.ADA}/week`); await w.weekReady(al); await w.today(al); await w.nextWeek(al);
const headIn = await headerRows(al);
const ellipsis = await al.locator('#app header').evaluate((h) => [...h.querySelectorAll('*')].filter((e) => e.offsetParent && e.children.length === 0).map((e) => getComputedStyle(e).textOverflow).includes('ellipsis'));
// The striped block's words on one line: the lines its text is laid out on, counted.
const stripe = await al.locator('#week .block.elsewhere').first().evaluate((e) => { const range = document.createRange(); range.selectNodeContents(e); return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size; }).catch(() => null);
const nameRole = (LANG === 'it' ? 'Utente' : 'User');
ck(`283${sfx}`, yr.every((r) => r.firstLine !== false && r.btnsTogether && r.below && r.rightEnd) && headOut.length === 2 && headIn.length === 2 && /Studio Ada/.test(headIn[0]) && headIn[1].includes(nameRole) && ellipsis && (stripe === null || stripe === 1) && await w.noSideScroll(al),
  `${JSON.stringify(yr)} | out: ${headOut.join(' / ')} | in: ${headIn.join(' / ')} | ellipsis ${ellipsis} | stripe lines ${stripe}`);
await backToEn(al);

// 229, 236 with an account of the script
const F = `walk-${TAG}-first${LANG}@example.com`;
const TMP = `Walk-${TAG}-Temp-1!`;
execSync(`printf '%s\\n%s\\n' '${TMP}' '${TMP}' | npm run test-user -w backend -- local ${F} 00000000000000000000000000 >/dev/null 2>&1`, { cwd: REPO });
const f = await w.person('first');
if (LANG === 'it') await f.locator('#login label.language select').selectOption('it');
await w.signIn(f, F, TMP);
const card = f.locator('#login section.first-password');
await card.waitFor({ state: 'visible', timeout: 15000 }); await settle(f);
// The card takes the width: all that its parent gives it inside the page's margins.
const c229 = await card.evaluate((c) => { const r = c.getBoundingClientRect(); const ps = getComputedStyle(c.parentElement); const room = c.parentElement.clientWidth - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight); return { w: Math.round(r.width), room: Math.round(room), inside: [...c.querySelectorAll('li, button, input, p')].filter((e) => e.offsetParent).every((e) => e.getBoundingClientRect().right <= r.right + 1) }; });
ck(`229${sfx}`, c229.w >= c229.room - 1 && c229.inside && await w.noSideScroll(f), JSON.stringify(c229));
await w.shot(f, `390-${LANG}-first-password`);
await w.choosePassword(f, `Walk-${TAG}-First-2?`);
// "Your details" shows when the account has no name; the test user has one, so 236 is read on "My details"
await f.waitForTimeout(2500);
const det = f.locator('#details form.profile');
let where = 'my details';
if (await det.isVisible()) where = 'your details';
else { await w.signedIn(f); await go(f, '#/me'); await settle(f); await f.locator('#me button.ask-edit').click(); }
const form = where === 'your details' ? det : f.locator('#me dialog.edit');
await form.locator('input[name=givenName]').fill(''); await form.locator('input[name=familyName]').fill('');
await form.locator('button.submit').click(); await settle(f);
const r236 = await form.evaluate((fm) => { const R = fm.getBoundingClientRect(); const ps = [...fm.querySelectorAll('p.refusal, p.error, .refusal')].filter((p) => p.offsetParent && p.textContent.trim()); return { n: ps.length, inside: ps.every((p) => p.getBoundingClientRect().right <= R.right + 1), fits: R.right <= innerWidth + 1 && R.left >= 0 }; });
await w.shot(f, `390-${LANG}-${where.replace(' ', '-')}-refused`);
ck(`236${sfx}`, r236.n >= 1 && r236.inside && r236.fits && await w.noSideScroll(f), `${where}: ${JSON.stringify(r236)}`);
await f.keyboard.press('Escape');
// Through another screen first: "Users" reads its list when it is entered.
await go(ad, `#/calendars/${w.ADA}/week`); await w.weekReady(ad);
await go(ad, `#/calendars/${w.ADA}/users`); await settle(ad);
await w.removeUser(ad, F);
await w.stop();
