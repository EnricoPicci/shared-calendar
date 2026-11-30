// Section 6.6, checks 257 and 258 (STAGE=off), or 259 and 260 (STAGE=on).
import * as w from './lib.mjs';
const { ck, TAG, one, vtext, vtexts } = w;
await w.start();
const settle = w.settling(900);
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
const daily = ad.locator('#settings form.daily');
const users = ad.locator('#users');
const inv = users.locator('dialog.invite');
const OFF = `walk-${TAG}-off@example.com`;
const loaded = () => ad.waitForFunction(() => !/Loading…/.test(document.querySelector('#settings').innerText), null, { timeout: 60000 });
if (process.env.STAGE === 'off') {
  // The API has just been restarted: the first call of a function may get no answer from its new
  // container, so "Settings" is entered once before the time that is read.
  await w.nav(ad, 'Settings'); await settle(ad); await loaded();
  await w.nav(ad, 'Week'); await w.weekReady(ad);
  await w.nav(ad, 'Settings'); await settle(ad);
  await ad.waitForFunction(() => !/Loading…/.test(document.querySelector('#settings').innerText), null, { timeout: 60000 });
  const t257 = one(await ad.locator('#settings').innerText());
  ck(257, /Calendar name/.test(t257) && /Cancellation notice/.test(t257) && t257.includes('E-mail is not available yet.') && !(await daily.locator('input[name=dailyHour]').isVisible()) && !/Try again/.test(t257), t257.slice(-300));
  await w.nav(ad, 'Users'); await settle(ad);
  const uf = users.locator('form').first();
  await uf.locator('input[name=email]').fill(OFF);
  await uf.locator('button.submit').click();
  const at = w.mark(ad);
  await inv.locator('button.submit').click();
  await inv.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
  const e258 = await inv.locator('p.error').innerText();
  const q258 = w.since(ad, at).map(w.short).filter((q) => q.startsWith('POST'));
  await inv.locator('button.back').click();
  const listed = await users.locator('li', { hasText: OFF }).count();
  ck(258, e258 === 'E-mail is not available yet.' && q258.join() === `POST /api/calendars/${w.ADA}/users 503` && listed === 0, `${e258} | ${q258} | (no invitation waits in the list for "Send again")`);
} else {
  await w.nav(ad, 'Settings'); await settle(ad); await loaded();
  ck(259, await daily.locator('input[name=dailyHour]').isVisible(), '');
  await w.nav(ad, 'Users'); await settle(ad);
  await w.invite(ad, OFF); await settle(ad);
  const listed = one(await users.locator('li', { hasText: OFF }).innerText());
  await w.removeUser(ad, OFF);
  ck(260, /invited/.test(listed) && (await users.locator('li', { hasText: OFF }).count()) === 0, listed);
}
await w.stop();
