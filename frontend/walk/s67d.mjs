// Section 6.7, checks 273 to 276 and 278 to 282.
import * as w from './lib.mjs';
import { execSync } from 'node:child_process';
const { ck, TAG, one, vtext, vtexts } = w;
await w.start();
const settle = (p) => p.waitForTimeout(800);
const REPO = w.REPO;
const L = `walk-${TAG}-l@example.com`;
const go = (p, h) => p.evaluate((x) => { location.hash = x; }, h);
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await settle(ad);
const al = await w.person('alice');
await w.signIn(al, 'alice'); await w.signedIn(al); await settle(al);
const l = { logs: [] };
// 281
await go(ad, `#/calendars/${w.ADA}/week`); await w.weekReady(ad); await w.today(ad);
const nAd = (await w.mails('admin@example.com')).length;
await ad.locator('#week button.mail-open').click();
const amd = ad.locator('#week dialog.mail');
const af = await amd.locator('input').nth(0).inputValue(); const atv = await amd.locator('input').nth(1).inputValue();
await amd.locator('button.submit').click();
await amd.locator('p.mail-sent').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
await amd.locator('button.close').click();
await ad.waitForTimeout(4000);
const m281 = (await w.mails('admin@example.com')).at(-1);
const head281 = (await w.xlsx(m281))[0].join('|');
const hour = Number((await (async () => { await go(ad, `#/calendars/${w.ADA}/settings`); await settle(ad); return ad.locator('#settings form.daily input[name=dailyHour]').inputValue(); })()).slice(0, 2));
const tomorrow = w.romeDate(1);
const instant = `${tomorrow}T${String(hour - 1).padStart(2, '0')}:00:00.000Z`;
const out = execSync(`DYNAMODB_PORT=8002 npm run mail:daily -w backend -- ${instant} 2>&1`, { cwd: REPO }).toString();
await ad.waitForTimeout(8000);
const daily = (await w.mails('admin@example.com')).filter((m) => m.subject.startsWith('Calendario «Studio Ada»: prossimi 7 giorni')).at(-1);
const bruno = (await w.mails('bruno@example.com')).filter((m) => /Studio Bruno/.test(m.subject)).at(-1);
ck(281, (await w.mails('admin@example.com')).length >= nAd + 1 && /^Calendario «Studio Ada», dal /.test(m281.subject) && m281.attachments[0].fileName === `calendario-dal-${af}-al-${atv}.xlsx` && head281.startsWith('Data|Inizio|Fine|Tipo|E-mail|Nome|Cognome') &&
  /"outcome": "started"/.test(out) && daily && daily.attachments.map((a) => a.fileName).join() === `calendario-prossimi-7-giorni-${tomorrow}.xlsx,calendario-copia-dal-${w.romeDate(0).slice(0, 5)}${String(Number(w.romeDate(0).slice(5, 7)) - 1).padStart(2, '0')}-01.xlsx` &&
  (!bruno || /^Calendar "Studio Bruno"/.test(bruno.subject)), `${m281.subject} | ${head281} | instant ${instant} | ${daily?.subject} ${daily?.attachments.map((a) => a.fileName)} | bruno: ${bruno?.subject ?? 'none (not the hour)'}`);

// 282
await go(ad, `#/calendars/${w.ADA}/week`); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
const lin = ad.locator('#week button.appointment', { hasText: `walk-${TAG} lingua` });
if (await lin.count()) { await lin.click(); await ad.locator('#detail button.cancel').click(); await ad.locator('#detail').waitFor({ state: 'hidden', timeout: 15000 }); }
await go(ad, `#/calendars/${w.ADA}/users`); await settle(ad);
for (const x of [L, `walk-${TAG}-i@example.com`]) {
  const r = ad.locator('#users li', { hasText: x });
  if (await r.count()) { await r.locator('button.ask-remove').click(); await ad.locator('#users dialog.delete button.submit').click(); await r.waitFor({ state: 'detached', timeout: 15000 }); }
}
const users282 = (await ad.locator('#users li .name').allInnerTexts()).join(',');
for (const p of [ad, al]) {
  await go(p, '#/me'); await settle(p);
  await p.locator('#me select[name=language]').selectOption('en');
  await p.locator('#app nav a.nav-link', { hasText: 'My details' }).waitFor({ timeout: 15000 });
}
const su = await w.person('superuser');
await su.locator('#login label.language select').selectOption('it');
await w.signIn(su, 'superuser'); await w.signedIn(su); await go(su, '#/me'); await settle(su);
await su.locator('#me select[name=language]').selectOption('en');
await su.locator('#app nav a.nav-link', { hasText: 'My details' }).waitFor({ timeout: 15000 });
await w.signOut(su);
const en = /Sign in/.test(await su.locator('#login').innerText());
const errs = [...al.logs, ...ad.logs, ...l.logs, ...su.logs].filter((x) => /^(error|pageerror)/.test(x)).filter((x) => !/script-src|status of 40[0-9]|ERR_INTERNET_DISCONNECTED/.test(x));
ck(282, users282 === 'Alice Liddell,Carla Fracci' && en && errs.length === 0, `${users282} | ${errs.join(' || ')}`);
await w.stop();
