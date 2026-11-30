// Section 4.6, checks 156 to 178: the capacity of a type, next week's Sunday.
import * as w from './lib.mjs';
const { ck, TAG, one, vtexts, clock } = w;
await w.start();
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
const G = `walk-${TAG} group`;
const SUN = 6;
const settle = (p = ad) => p.waitForTimeout(900);
const av = ad.locator('#availability');
const tf = av.locator('form.create-type');
const ren = av.locator('dialog.rename');
const del = av.locator('dialog.delete');
const pf = av.locator('form.create-pattern');
const rowG = () => av.locator('section.types ul.list li').filter({ has: ad.locator('.name', { hasText: new RegExp(`^${G}$`) }) });
async function toNext(p) { await w.nav(p, 'Week'); await w.weekReady(p); await w.today(p); await w.nextWeek(p); }
async function openAda(p) { await p.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/week`); await w.weekReady(p); await w.today(p); await w.nextWeek(p); }

// 156
await w.nav(ad, 'Availability'); await settle();
await tf.locator('input[name=name]').fill(G);
let at = w.mark(ad);
const r156 = [];
for (const c of ['0', '101', '2.5', '']) {
  await tf.locator('input[name=capacity]').fill(c);
  await tf.locator('button.submit').click();
  r156.push((await vtexts(tf.locator('.field').nth(1).locator('p.refusal'))).join());
}
ck(156, r156.every((r) => r === 'How many people at the same time: a whole number from 1 to 100.') && w.since(ad, at).length === 0, r156.join(' / '));

// 157
await tf.locator('input[name=capacity]').fill('3');
await tf.locator('button.submit').click();
await rowG().waitFor({ timeout: 15000 }); await settle();
const r157 = one(await rowG().innerText());
ck(157, r157.startsWith(`${G} · 3 places`) && (await tf.locator('input[name=name]').inputValue()) === '' && (await tf.locator('input[name=capacity]').inputValue()) === '1', r157);

// 158
async function setCap(c) {
  await rowG().locator('button.ask-rename').click();
  await ren.waitFor({ state: 'visible' });
  const was = await ren.locator('input[name=capacity]').inputValue();
  await ren.locator('input[name=capacity]').fill(c);
  await ren.locator('button.submit').click();
  await ren.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
  return was;
}
const was3 = await setCap('2');
const r158a = one(await rowG().innerText());
const was2 = await setCap('3');
ck(158, was3 === '3' && /· 2 places/.test(r158a) && was2 === '2' && /· 3 places/.test(one(await rowG().innerText())), r158a);

// 159
await pf.locator('select[name=weekday]').selectOption({ label: 'Sunday' });
await clock(pf, 'start', '09:00'); await clock(pf, 'end', '12:00');
await pf.locator('select[name=typeId]').selectOption({ label: G });
await pf.locator('input[name=validFrom]').fill(w.romeDate(13));
await pf.locator('input[name=validUntil]').fill(w.romeDate(13));
await pf.locator('button.submit').click(); await settle();
const sun159 = one(await av.locator('section.pattern-group', { hasText: 'Sunday' }).innerText().catch(() => ''));
ck(159, sun159.includes(`09:00 – 12:00 ${G}`), sun159);

// The people: alice, and p, q, r brought in.
const al = await w.person('alice');
await w.signIn(al, 'alice'); await w.signedIn(al); await openAda(al);
const pp = await w.bringIn(ad, 'p');
const qq = await w.bringIn(ad, 'q');
const rr = await w.bringIn(ad, 'r');
for (const p of [pp, qq, rr]) await openAda(p);

async function book(p, dayI, time, note) {
  await w.slot(p, dayI, time).click();
  const bd = p.locator('#week dialog.book');
  await bd.waitFor({ state: 'visible' });
  if (note) await bd.locator('textarea[name=note]').fill(note);
  await bd.locator('button.submit').click();
  await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(p);
}
const slotTxt = async (p, t) => one(await w.slot(p, SUN, t).innerText().catch(() => ''));

// 160
const s160 = await slotTxt(al, '09:00–10:00');
await book(al, SUN, '09:00–10:00', `walk-${TAG} one`);
ck(160, /3 of 3 places left/.test(s160) && /You/.test(await w.appt(al, SUN, '09:00').innerText()), s160);

// 161
await w.weekReady(pp); await w.today(pp); await w.nextWeek(pp);
const s161 = await slotTxt(pp, '09:00–10:00');
await w.today(rr); await w.nextWeek(rr);
await book(pp, SUN, '09:00–10:00');
ck(161, /2 of 3 places left/.test(s161), s161);

// 162
await toNext(ad);
const a162 = await w.appt(ad, SUN, '09:00').evaluateAll((es) => es.map((e) => [e.className, e.innerText.replace(/\s+/g, ' '), Math.round(e.getBoundingClientRect().width)]));
const tab162 = w.day(ad, SUN).locator('button.slot.tab');
const tabT = one(await tab162.first().innerText().catch(() => ''));
await tab162.first().click();
const bd = ad.locator('#week dialog.book');
await bd.waitFor({ state: 'visible' });
await bd.locator('button.close').click();
ck(162, a162.length === 2 && a162.every((a) => /lane-\d-of-2/.test(a[0])) && /1 left/.test(tabT), `${JSON.stringify(a162)} | tab ${tabT}`);

// 163
await w.today(qq); await w.nextWeek(qq);
const s163 = await slotTxt(qq, '09:00–10:00');
await book(qq, SUN, '09:00–10:00');
ck(163, /1 of 3 places left/.test(s163), s163);

// 164
const r2 = await w.person('r2');
await w.signIn(r2, `walk-${TAG}-r@example.com`, w.USER_PW); await w.signedIn(r2); await openAda(r2);
const noSlot = (await w.slot(r2, SUN, '09:00–10:00').count()) === 0;
const busy164 = one(await w.day(r2, SUN).locator('.block.busy').first().innerText().catch(() => ''));
await r2.context().close();
ck(164, noSlot && busy164 === '09:00–10:00 busy', busy164);

// 165
await w.today(ad); await w.nextWeek(ad);
const a165 = await w.appt(ad, SUN, '09:00').evaluateAll((es) => es.map((e) => e.className));
const full = w.day(ad, SUN).locator('button.slot.tab.full').first();
const fullLabel = await full.getAttribute('aria-label');
const fullTxt = one(await full.innerText());
await w.shot(ad, '165');
ck(165, a165.length === 3 && a165.every((c) => /lane-\d-of-3/.test(c)) && fullTxt === 'Full' && /^Sun .*09:00–10:00 Full$/.test(fullLabel ?? '') && (await w.noSideScroll(ad)), `${a165.length} | ${fullLabel}`);

// 166
await w.slot(rr, SUN, '09:00–10:00').click();
const rbd = rr.locator('#week dialog.book');
await rbd.waitFor({ state: 'visible' });
await rbd.locator('button.submit').click();
await rbd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e166 = await rbd.locator('p.error').innerText();
const anyway166 = await rbd.locator('.anyway').isVisible();
await w.weekReady(rr);
const gone166 = (await w.slot(rr, SUN, '09:00–10:00').count()) === 0;
await rbd.locator('button.close').click();
ck(166, e166 === 'This time is full: there is no place left. The calendar has been refreshed: please choose another time.' && !anyway166 && gone166, e166);

// 167
await full.click();
await bd.waitFor({ state: 'visible' });
const what167 = one(await bd.innerText());
await bd.locator('select[name=userId] option', { hasText: `Walk ${TAG}-r` }).waitFor({ state: 'attached' });
await bd.locator('select[name=userId]').selectOption({ label: `Walk ${TAG}-r` });
await bd.locator('textarea[name=note]').fill(`walk-${TAG}`);
await bd.locator('button.submit').click();
await bd.locator('.anyway').waitFor({ state: 'visible', timeout: 15000 });
const e167 = await bd.locator('p.error').innerText();
const any167 = one(await bd.locator('.anyway').innerText());
ck(167, /09:00–10:00/.test(what167) && e167 === 'This time is full: there is no place left.' && /Book anyway, over the capacity\?/.test(any167) && /Book anyway/.test(any167) && (await bd.isVisible()), `${e167} | ${any167}`);

// 168
await bd.locator('textarea[name=note]').type('x');
const gone168 = !(await bd.locator('.anyway').isVisible());
const kept168 = await bd.locator('p.error').innerText();
await bd.locator('textarea[name=note]').press('Backspace');
await bd.locator('button.submit').click();
await bd.locator('.anyway').waitFor({ state: 'visible', timeout: 15000 });
ck(168, gone168 && kept168 === e167, kept168);

// 169
await bd.locator('.anyway button.force').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
const grp = w.day(ad, SUN).locator('button.appointment.group');
const g169 = one(await grp.innerText().catch(() => ''));
const border = await grp.evaluate((e) => getComputedStyle(e).borderStyle).catch(() => '');
const full169 = one(await w.day(ad, SUN).locator('button.slot.tab.full').first().innerText().catch(() => ''));
ck(169, g169 === `09:00–10:00 4 people · ${G}` && border === 'double' && full169 === 'Full', `${g169} | border ${border} | ${full169}`);

// 170, 171
const gd = ad.locator('#week dialog.group');
await grp.click();
await gd.waitFor({ state: 'visible' });
const h170 = one(await gd.locator('.what').innerText());
const when170 = one(await gd.locator('.when').innerText());
const people170 = (await gd.locator('ul.people li').allInnerTexts()).map(one);
ck(170, h170 === `4 people · ${G}` && /Sun/.test(when170) && /09:00–10:00/.test(when170) &&
  ['Alice Liddell', `Walk ${TAG}-p`, `Walk ${TAG}-q`, `Walk ${TAG}-r`].every((n) => people170.some((p) => p.includes(n))), `${when170} | ${people170.join(' / ')}`);
const det = ad.locator('#detail');
let ok171 = true; const who171 = [];
for (let i = 0; i < 4; i++) {
  if (!(await gd.isVisible())) { await grp.click(); await gd.waitFor({ state: 'visible' }); }
  const name = people170[i];
  await gd.locator('ul.people li').nth(i).locator('button').first().click().catch(async () => gd.locator('ul.people li').nth(i).click());
  await det.waitFor({ state: 'visible' });
  const t = one(await det.locator('.who').innerText());
  who171.push(t);
  ok171 &&= !(await gd.isVisible()) && name.includes(t);
  await det.locator('button.close').click();
  await det.waitFor({ state: 'hidden' });
}
ck(171, ok171, who171.join(' / '));

// 172
const tabsStudio = await ad.locator('#week button.slot.tab.full').count();
await ad.locator('#week .days .day').nth(0).locator('button.slot.tab.full').first().click();
const opens172 = await bd.isVisible();
await bd.locator('button.close').click();
ck(172, tabsStudio >= 3 && opens172, `full tabs ${tabsStudio}`);

// 173
await w.today(al); await w.nextWeek(al);
const slot173 = await w.slot(al, SUN, '09:00–10:00').count();
ck(173, slot173 === 0 && (await w.appt(al, SUN, '09:00').count()) === 1, '');

// 174
await w.slot(ad, SUN, '10:00–11:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('select[name=userId] option', { hasText: 'Alice Liddell' }).waitFor({ state: 'attached' });
await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
await clock(bd, 'start', '09:30'); await clock(bd, 'end', '10:30');
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e174 = await bd.locator('p.error').innerText();
const any174 = await bd.locator('.anyway').isVisible();
await bd.locator('button.close').click();
ck(174, e174 === `Alice Liddell already has an appointment at this time (09:00–10:00 · ${G}).` && !any174, e174);

// 175
await book(al, SUN, '10:00–11:00', `walk-${TAG} two`);
await w.appt(al, SUN, '09:00').click();
await al.locator('#detail').waitFor({ state: 'visible' });
await al.locator('#detail button.change').click();
const banner = al.locator('#week .moving');
await banner.waitFor({ state: 'visible' });
const slot175 = await w.slot(al, SUN, '10:00–11:00').count();
await banner.locator('button.keep').click();
ck(175, slot175 === 0, '');

// 176 at this width
const pressable = await ad.locator('#week button.appointment.group, #week button.slot.tab').count();
ck(`176@${w.WIDTH}`, pressable > 0 && (await w.noSideScroll(ad)), `pressable ${pressable}`);

// 177
const errs = [ad, al, pp, qq, rr].flatMap((p) => p.logs.filter((l) => /^(error|pageerror)/.test(l)));
const unknown = errs.filter((l) => !/script-src|status of 409/.test(l));
ck(177, unknown.length === 0, `${errs.filter((l) => /409/.test(l)).length} lines of 409 | unknown ${unknown.join(' || ')}`);

// 178
for (const l of ['p', 'q', 'r']) await w.removeUser(ad, `walk-${TAG}-${l}@example.com`);
await toNext(al);
for (const t of ['09:00', '10:00']) {
  await w.appt(al, SUN, t).click();
  await al.locator('#detail button.cancel').click();
  await al.locator('#detail').waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(al);
}
await w.nav(ad, 'Availability'); await settle();
const sunG = av.locator('section.pattern-group', { hasText: 'Sunday' }).locator('li', { hasText: G });
await sunG.locator('button.ask-delete').click();
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
await rowG().locator('button.ask-delete').click();
await del.locator('button.submit').click();
await rowG().waitFor({ state: 'detached', timeout: 15000 });
await toNext(ad);
ck(178, (await w.day(ad, SUN).locator('.block').count()) === 0, `Sunday blocks ${await w.day(ad, SUN).locator('.block').count()}`);
await w.stop();
