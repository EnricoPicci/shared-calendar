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
await ad.locator('#login label.language select').selectOption('it');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await go(ad, '#/me'); await settle(ad);
await ad.locator('#me select[name=language]').selectOption('it'); await ad.waitForTimeout(1500);
// 275
await go(ad, `#/calendars/${w.ADA}/week`); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
await ad.locator('#week button.appointment').first().click();
const btns = await ad.locator('#detail .actions button').evaluateAll((bs) => bs.filter((b) => b.offsetParent).map((b) => ({ t: b.textContent.trim(), ok: b.scrollWidth <= b.clientWidth + 1, top: Math.round(b.getBoundingClientRect().top) })));
await ad.keyboard.press('Escape');
const tab = await ad.locator('#week button.slot.tab.full').first().evaluate((e) => ({ t: e.innerText, ok: e.scrollWidth <= e.clientWidth + 1 })).catch(() => null);
await go(ad, `#/calendars/${w.ADA}/users`); await settle(ad);
const row = await ad.locator('#users ul li').first().evaluate((li) => { const bs = [...li.querySelectorAll('button')].filter((b) => b.offsetParent); const tops = new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))); return { rowH: Math.round(li.getBoundingClientRect().height), tops: tops.size, right: Math.round(li.getBoundingClientRect().right - Math.max(...bs.map((b) => b.getBoundingClientRect().right))) }; });
ck(`275@${w.WIDTH}`, btns.every((b) => b.ok) && btns.some((b) => b.t === 'Annulla appuntamento') && tab?.t === 'Pieno' && tab.ok && row.tops === 1 && row.right < 20, `${JSON.stringify(btns)} | ${JSON.stringify(tab)} | ${JSON.stringify(row)}`);
await go(ad, '#/me'); await settle(ad); await ad.locator('#me select[name=language]').selectOption('en'); await ad.waitForTimeout(1200);
await w.stop();
