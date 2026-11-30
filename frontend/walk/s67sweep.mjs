// Checks 271, 272, 219 (and 277 with PADDED=1): every screen in Italian, each with its dialogs.
// Each screen: no sideways scroll, every open dialog inside the window with its buttons inside it;
// with ?padded, no text outside ⟦ ⟧ but what a person typed.
import * as w from './lib.mjs';
const { ck, TAG, one } = w;
const PADDED = process.env.PADDED === '1';
const WHO = (process.env.WHO ?? 'admin,alice,superuser').split(',');
await w.start();
const settle = (p) => p.waitForTimeout(700);
const report = {};

async function look(p, who, label) {
  await settle(p);
  const problems = [];
  if (!(await w.noSideScroll(p))) problems.push('side scroll');
  const boxes = await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => {
    const r = d.getBoundingClientRect();
    const out = [...d.querySelectorAll('button')].filter((b) => b.offsetParent && !b.closest('[hidden]')).filter((b) => { const q = b.getBoundingClientRect(); return q.right > r.right + 1 || q.left < r.left - 1 || q.bottom > r.bottom + 1; }).map((b) => b.textContent.trim());
    const cut = [...d.querySelectorAll('button, label, p, h2, h3')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.textContent.trim().slice(0, 30));
    return { inWindow: r.left >= 0 && r.right <= window.innerWidth + 1 && r.top >= -1 && r.bottom <= window.innerHeight + 1, out, cut };
  }));
  for (const b of boxes) { if (!b.inWindow) problems.push('dialog outside the window'); if (b.out.length) problems.push(`buttons out of the dialog: ${b.out}`); if (b.cut.length) problems.push(`cut: ${b.cut}`); }
  if (PADDED) { const m = await w.missed(p); if (m.length) problems.push(`missed: ${m.join(' | ')}`); }
  else {
    const english = await p.evaluate(() => document.body.innerText).then((t) => t.match(/\b(Week|Settings|Users|Availability|Save|Cancel|Close|Change|Delete|Remove|Invite|Book|Confirm|Back|Edit|Language|Sign out|Calendars|My details|Appointments|Today|free|busy|places? left|Full|Keep|Upcoming|History|Send|Message|Assistant|Loading|Name|Type|Capacity|Valid|Start|End|Note|Open|Accept|Decline|Leave)\b/g));
    if (english) problems.push(`english? ${[...new Set(english)].join(',')}`);
  }
  if (problems.length) { report[`${who}: ${label}`] = problems; console.log(`  ${who}: ${label}: ${problems.join(' ; ')}`); }
  await w.shot(p, `${who}-${PADDED ? 'pad' : 'it'}-${label.replace(/\W+/g, '_')}`);
}
async function close(p) {
  for (let i = 0; i < 3 && (await p.locator('dialog[open]').count()); i++) { await p.keyboard.press('Escape'); await settle(p); }
}
async function signInIt(name) {
  const p = await w.person(name, { query: PADDED ? '?padded' : '' });
  await p.locator('#login label.language select').selectOption('it').catch(() => {});
  await w.signIn(p, name); await w.signedIn(p); await settle(p);
  return p;
}
const go = (p, end) => p.evaluate((h) => { location.hash = h; }, end);

if (WHO.includes('admin')) {
  const p = await signInIt('admin');
  await go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
  await look(p, 'admin', 'week');
  await w.day(p, 1).locator('button.slot').first().click(); await look(p, 'admin', 'book dialog'); await close(p);
  await p.locator('#week button.appointment').first().click(); await look(p, 'admin', 'detail');
  await p.locator('#detail button.change').click(); await look(p, 'admin', 'banner of a move');
  await p.locator('#week .moving button.keep').click();
  await p.locator('#week button.mail-open').click(); await look(p, 'admin', 'e-mail dialog'); await close(p);
  await go(p, `#/calendars/${w.ADA}/settings`); await settle(p);
  const sf = p.locator('#settings form.settings:not(.daily):not(.naming)');
  await sf.locator('input[name=cancellationNoticeHours]').fill('721'); await sf.locator('button.submit').click();
  await look(p, 'admin', 'settings, refused value');
  await sf.locator('input[name=cancellationNoticeHours]').fill('24');
  await go(p, `#/calendars/${w.ADA}/users`); await settle(p);
  const ri = p.locator('#users li', { hasText: `walk-${TAG}-i@example.com` });
  await look(p, 'admin', 'users');
  await ri.locator('button.ask-remove').click(); await look(p, 'admin', 'users, removal'); await close(p);
  await ri.locator('button.ask-resend').click(); await look(p, 'admin', 'users, send again'); await close(p);
  await p.locator('#users form input[name=email]').fill(`walk-${TAG}-look@example.com`);
  await p.locator('#users form button.submit').first().click(); await look(p, 'admin', 'users, last look'); await close(p);
  await go(p, `#/calendars/${w.ADA}/availability`); await settle(p);
  const od = p.locator('#availability section.one-date');
  await od.locator('form.choose input[name=date]').fill(w.romeDate(37)); await od.locator('form.choose button.submit').click(); await settle(p);
  await look(p, 'admin', 'availability, a single date');
  await od.locator('button.edit').click(); await look(p, 'admin', 'availability, this day only');
  await od.locator('button.discard').click();
  await od.locator('button.make-closed').click(); await look(p, 'admin', 'availability, confirm'); await close(p);
  await p.locator('#availability section.types li').first().locator('button.ask-rename').click(); await look(p, 'admin', 'availability, edit type'); await close(p);
  await p.locator('#availability .groups li').first().locator('button.ask-change').click(); await look(p, 'admin', 'availability, change pattern'); await close(p);
  await go(p, `#/calendars/${w.ADA}/me`); await settle(p);
  await look(p, 'admin', 'my details');
  await p.locator('#me button.ask-edit').click(); await look(p, 'admin', 'my details, edit'); await close(p);
  await go(p, `#/calendars/${w.ADA}/password`); await look(p, 'admin', 'password');
  await go(p, '#/calendars'); await look(p, 'admin', 'calendars');
  await go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p);
  await p.locator('#assistant #assistant-name').click(); await look(p, 'admin', 'assistant open');
  ck(PADDED ? '277 admin' : 271, Object.keys(report).filter((k) => k.startsWith('admin')).length === 0, JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k]) => k.startsWith('admin')))).slice(0, 900));
}

if (WHO.includes('alice')) {
  const p = await signInIt('alice');
  await go(p, '#/me'); await settle(p);
  await p.locator('#me select[name=language]').selectOption('it').catch(() => {}); await settle(p); await p.waitForTimeout(1500);
  await go(p, '#/calendars'); await settle(p);
  await look(p, 'alice', 'calendars');
  await p.locator('#calendars .yours li').first().locator('button.ask-leave').click(); await look(p, 'alice', 'leave dialog'); await close(p);
  for (const id of [w.ADA, w.BRUNO]) {
    await go(p, `#/calendars/${id}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
    await look(p, 'alice', `week ${id.slice(-1)}`);
  }
  await go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
  await p.locator('#week button.slot').first().click(); await look(p, 'alice', 'book dialog'); await close(p);
  await p.locator('#week button.appointment').first().click(); await look(p, 'alice', 'detail'); await close(p);
  await go(p, `#/calendars/${w.ADA}/appointments`); await settle(p); await look(p, 'alice', 'appointments, upcoming');
  await p.locator('#appointments button.history').click(); await settle(p); await look(p, 'alice', 'appointments, history');
  await p.locator('#appointments form.period input').nth(0).fill(''); await p.locator('#appointments form.period button.submit').click();
  const refused = await p.locator('#appointments p.refusal').innerText();
  await look(p, 'alice', 'appointments, refused period');
  await go(p, `#/calendars/${w.ADA}/me`); await settle(p); await look(p, 'alice', 'my details');
  await p.locator('#me button.ask-edit').click(); await look(p, 'alice', 'my details, edit'); await close(p);
  await go(p, `#/calendars/${w.ADA}/password`); await look(p, 'alice', 'password');
  if (!PADDED && refused !== 'Scelga entrambe le date.') report['alice: refused period'] = [refused];
  ck(PADDED ? '277 alice' : 272, Object.keys(report).filter((k) => k.startsWith('alice')).length === 0, JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k]) => k.startsWith('alice')))).slice(0, 900));
}

if (WHO.includes('superuser')) {
  const p = await signInIt('superuser');
  await go(p, '#/me'); await settle(p);
  await p.locator('#me select[name=language]').selectOption('it').catch(() => {}); await p.waitForTimeout(1500);
  await go(p, '#/calendars'); await settle(p);
  const all = p.locator('#all-calendars');
  await look(p, 'superuser', 'all calendars');
  await all.locator('form.create input[name=name]').fill(`Walk ${TAG} look`);
  await all.locator('form.create input[name=keeperEmail]').fill(`walk-${TAG}-look@example.com`);
  await all.locator('form.create button.submit').click(); await look(p, 'superuser', 'last look');
  await all.locator('dialog.look button.back').click();
  const row = all.locator('li.calendar-row', { hasText: 'Studio Bruno' });
  await row.locator('button.ask-rename').click(); await look(p, 'superuser', 'rename'); await close(p);
  await row.locator('button.ask-delete').click(); await look(p, 'superuser', 'delete'); await close(p);
  await go(p, `#/calendars/${w.ADA}/settings`); await settle(p); await look(p, 'superuser', 'settings inside a calendar');
  const names = (await all.locator('li .name').allInnerTexts().catch(() => [])).join();
  ck(PADDED ? '277 superuser' : 219, Object.keys(report).filter((k) => k.startsWith('superuser')).length === 0 && !names.includes('look'), JSON.stringify(Object.fromEntries(Object.entries(report).filter(([k]) => k.startsWith('superuser')))).slice(0, 900));
}
await w.stop();
