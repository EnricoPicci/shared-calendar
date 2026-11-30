// Every screen once at 390 × 844 (WIDTH=390), in English (LANG=en), in Italian (LANG=it) or with
// ?padded (PADDED=1): no sideways scroll, every dialog in the window with its buttons in it, no
// button whose text is cut, nothing overlapping in a row; then the checks written for the phone.
import * as w from './lib.mjs';
const { ck, TAG, one } = w;
const PADDED = process.env.PADDED === '1';
const LANG = process.env.LANG_ ?? 'en';
const mode = PADDED ? 'padded' : LANG;
await w.start();
const settle = w.settling(700);
const report = {};
const go = w.go;

// `except`: places whose words are the server's or a person's, which ?padded does not pad.
async function look(p, who, label, except = '') {
  await settle(p);
  const problems = [];
  if (!(await w.noSideScroll(p))) problems.push('side scroll');
  const r = await p.evaluate(() => {
    const vis = (e) => e.offsetParent && !e.closest('[hidden]');
    const out = [];
    for (const d of document.querySelectorAll('dialog[open]')) {
      const b = d.getBoundingClientRect();
      if (b.left < -1 || b.right > window.innerWidth + 1) out.push('dialog wider than the window');
      for (const x of d.querySelectorAll('button')) if (vis(x)) { const q = x.getBoundingClientRect(); if (q.right > b.right + 1 || q.left < b.left - 1) out.push(`button out of the dialog: ${x.textContent.trim()}`); }
    }
    for (const x of document.querySelectorAll('button, a.nav-link, label, h2, h3')) {
      if (!vis(x) || x.closest("#week .days, .nav")) continue;
      if (x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).textOverflow !== 'ellipsis') out.push(`cut: ${x.textContent.trim().slice(0, 30)}`);
      const q = x.getBoundingClientRect(); if (q.right > window.innerWidth + 1) out.push(`past the edge: ${x.textContent.trim().slice(0, 30)}`);
    }
    // the buttons of one row must not overlap one another
    for (const row of document.querySelectorAll('li')) {
      if (!vis(row)) continue;
      const bs = [...row.querySelectorAll(':scope button, :scope a.open')].filter(vis).map((e) => e.getBoundingClientRect());
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i], c = bs[j]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push(`overlap in a row: ${row.textContent.trim().slice(0, 30)}`); }
    }
    return [...new Set(out)];
  });
  problems.push(...r);
  if (PADDED) { const m = await w.missed(p, except); if (m.length) problems.push(`missed: ${m.join(' | ')}`); }
  if (problems.length) { report[`${who}: ${label}`] = problems; console.log(`  ${who}: ${label}: ${problems.join(' ; ')}`); }
  await w.shot(p, `${mode}-${who}-${label.replace(/\W+/g, '_')}`);
}
async function close(p) { for (let i = 0; i < 3 && (await p.locator('dialog[open]').count()); i++) { await p.keyboard.press('Escape'); await settle(p); } }
async function signIn(name, pw) {
  const p = await w.person(name, { query: PADDED ? '?padded' : '' });
  if (LANG === 'it') await p.locator('#login label.language select').selectOption('it');
  await look(p, name, 'sign-in');
  await w.signIn(p, name, pw); await w.signedIn(p); await settle(p);
  if (LANG === 'it' || PADDED) {
    await go(p, '#/me'); await settle(p);
    await p.locator('#me select[name=language]').selectOption(LANG === 'it' ? 'it' : 'en').catch(() => {}); await p.waitForTimeout(1500);
  }
  return p;
}
const T = (en, it) => (LANG === 'it' ? it : en);

// admin
{
  const p = await signIn('admin');
  await go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
  const days = await p.locator('#week .days').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
  if (!(days.sw > days.cw)) report['admin: week'] = ['the days do not scroll inside their box'];
  await look(p, 'admin', 'week');
  await w.day(p, 1).locator('button.slot').first().click(); await look(p, 'admin', 'book dialog'); await close(p);
  await p.locator('#week button.appointment').first().click(); await look(p, 'admin', 'detail');
  await p.locator('#detail button.change').click(); await look(p, 'admin', 'banner of a move');
  await p.locator('#week .moving button.keep').click();
  await p.locator('#week button.mail-open').click(); await look(p, 'admin', 'e-mail dialog'); await close(p);
  const tab = p.locator('#week button.slot.tab.full').first();
  if (await tab.count()) { await tab.scrollIntoViewIfNeeded(); await tab.click(); await look(p, 'admin', 'full tab opens the book dialog'); await close(p); }
  await go(p, `#/calendars/${w.ADA}/settings`); await settle(p);
  const sf = p.locator('#settings form.settings:not(.daily):not(.naming)');
  await sf.locator('input[name=cancellationNoticeHours]').fill('721'); await sf.locator('button.submit').click();
  await look(p, 'admin', 'settings with a refusal, daily e-mail, calendar name');
  await sf.locator('input[name=cancellationNoticeHours]').fill('24');
  await go(p, `#/calendars/${w.ADA}/users`); await settle(p);
  await p.locator('#users form input[name=email]').fill(`walk-${TAG}-a-rather-long-address-for-a-phone@example.com`);
  await p.locator('#users form button.submit').first().click(); await look(p, 'admin', 'users, last look of a long address');
  await p.locator('#users dialog.invite button.submit').click();
  await p.locator('#users dialog.invite button.done').waitFor({ state: 'visible', timeout: 15000 }); await look(p, 'admin', 'users, answer'); await close(p);
  await look(p, 'admin', 'users');
  const row = p.locator('#users li', { hasText: 'rather-long-address' });
  await row.locator('button.ask-remove').click(); await look(p, 'admin', 'users, removal');
  await p.locator('#users dialog.delete button.submit').click(); await settle(p);
  await go(p, `#/calendars/${w.ADA}/availability`); await settle(p);
  await look(p, 'admin', 'availability');
  const od = p.locator('#availability section.one-date');
  await od.locator('form.choose input[name=date]').fill(w.WALK_DATE); await od.locator('form.choose button.submit').click(); await settle(p);
  await look(p, 'admin', 'a single date');
  await od.locator('button.edit').click(); await look(p, 'admin', 'this day only');
  const lists = await p.locator('#availability .draft form.add-draft select').evaluateAll((ss) => ss.filter((s) => s.offsetParent).map((s) => s.scrollWidth <= s.clientWidth + 1));
  if (lists.includes(false)) report['admin: this day only lists'] = ['a time list does not show its whole value'];
  await od.locator('button.discard').click();
  await od.locator('button.make-closed').click(); await look(p, 'admin', 'confirm'); await close(p);
  await p.locator('#availability section.types li').first().locator('button.ask-rename').click(); await look(p, 'admin', 'edit type'); await close(p);
  await p.locator('#availability .groups li').first().locator('button.ask-change').click(); await look(p, 'admin', 'change pattern'); await close(p);
  await go(p, `#/calendars/${w.ADA}/me`); await settle(p); await look(p, 'admin', 'my details');
  await p.locator('#me button.ask-edit').click(); await look(p, 'admin', 'my details, edit'); await close(p);
  await go(p, `#/calendars/${w.ADA}/password`); await look(p, 'admin', 'password');
  await go(p, '#/calendars'); await look(p, 'admin', 'calendars');
  await go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p);
  await p.locator('#assistant #assistant-name').click(); await look(p, 'admin', 'assistant open');
  await p.locator('#assistant input[name=message]').fill('fake: e-mail me my appointments of the mail journey');
  await p.locator('#assistant input[name=message]').press('Enter');
  await p.locator('#assistant .proposal button.decline').waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
  await look(p, 'admin', 'assistant proposal', '#assistant .proposal, #assistant ol.messages');
  await p.locator('#assistant .proposal button.decline').click().catch(() => {}); await settle(p);
  await p.locator('#assistant button.end').click().catch(() => {});
  if (LANG === 'it' || PADDED) { await go(p, '#/me'); await settle(p); await p.locator('#me select[name=language]').selectOption('en').catch(() => {}); await p.waitForTimeout(1200); }
}

// alice
{
  const p = await signIn('alice');
  await go(p, '#/calendars'); await settle(p);
  await look(p, 'alice', 'calendars');
  await p.locator('#calendars .yours li').first().locator('button.ask-leave').click(); await look(p, 'alice', 'leave dialog'); await close(p);
  for (const id of [w.ADA, w.BRUNO]) { await go(p, `#/calendars/${id}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p); await look(p, 'alice', `week ${id.slice(-1)}`); }
  const stripe = p.locator('#week .block.elsewhere').first();
  await go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p);
  if (await stripe.count()) { const one_ = await stripe.evaluate((e) => { const s = e.querySelectorAll('span'); return s.length < 2 || Math.abs(s[0].getBoundingClientRect().top - s[1].getBoundingClientRect().top) < 2; }); if (!one_) report['alice: striped block'] = ['the striped block is not on one line']; }
  await p.locator('#week button.slot').first().click(); await look(p, 'alice', 'book dialog'); await close(p);
  await p.locator('#week button.appointment').first().click(); await look(p, 'alice', 'detail'); await close(p);
  await go(p, `#/calendars/${w.ADA}/appointments`); await settle(p); await look(p, 'alice', 'appointments');
  await p.locator('#appointments button.history').click(); await settle(p);
  await p.locator('#appointments form.period input').nth(0).fill(''); await p.locator('#appointments form.period button.submit').click(); await look(p, 'alice', 'history, refused');
  await go(p, `#/calendars/${w.ADA}/me`); await settle(p); await look(p, 'alice', 'my details');
  await p.locator('#me button.ask-edit').click();
  await p.locator('#me dialog.edit input[name=familyName]').fill(''); await p.locator('#me dialog.edit button.submit').click(); await look(p, 'alice', 'edit, refused'); await close(p);
  await go(p, `#/calendars/${w.ADA}/password`); await look(p, 'alice', 'password');
  await go(p, `#/calendars/${w.ADA}/week`); await w.weekReady(p);
  await p.locator('#assistant #assistant-name').click(); await look(p, 'alice', 'assistant open');
  await p.locator('#assistant button.collapse').click();
  if (LANG === 'it' || PADDED) { await go(p, '#/me'); await settle(p); await p.locator('#me select[name=language]').selectOption('en').catch(() => {}); await p.waitForTimeout(1200); }
}

// superuser
{
  const p = await signIn('superuser');
  await go(p, '#/calendars'); await settle(p);
  const all = p.locator('#all-calendars');
  await look(p, 'superuser', 'all calendars');
  await all.locator('form.create input[name=name]').fill(`Walk ${TAG} a name long enough to wrap`);
  await all.locator('form.create input[name=keeperEmail]').fill(`walk-${TAG}-a-rather-long-keeper@example.com`);
  await all.locator('form.create button.submit').click(); await look(p, 'superuser', 'last look');
  await all.locator('dialog.look button.back').click();
  const row = all.locator('li.calendar-row', { hasText: 'Studio Bruno' });
  await row.locator('button.ask-rename').click(); await look(p, 'superuser', 'rename'); await close(p);
  await row.locator('button.ask-delete').click(); await look(p, 'superuser', 'delete'); await close(p);
  await go(p, `#/calendars/${w.ADA}/settings`); await settle(p); await look(p, 'superuser', 'inside a calendar');
  if (LANG === 'it' || PADDED) { await go(p, '#/me'); await settle(p); await p.locator('#me select[name=language]').selectOption('en').catch(() => {}); await p.waitForTimeout(1200); }
}

ck(`390 ${mode}`, Object.keys(report).length === 0, JSON.stringify(report).slice(0, 1500));
await w.stop();
