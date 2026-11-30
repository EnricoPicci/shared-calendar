// Section 4.7, checks 179 to 192: times on 5-minute steps, next week's Sunday.
import * as w from './lib.mjs';
const { ck, TAG, one, vtexts, clock } = w;
await w.start();
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
const SUN = 6;
const settle = (p = ad) => p.waitForTimeout(900);
const av = ad.locator('#availability');
const pf = av.locator('form.create-pattern');
const chg = av.locator('dialog.change');
const del = av.locator('dialog.delete');
const od = av.locator('section.one-date');
const opts = (f, n) => f.locator(`select[name=${n}] option`).allInnerTexts();
const val = async (f, which) => `${await f.locator(`select[name=${which}-hour]`).inputValue()}:${await f.locator(`select[name=${which}-minute]`).inputValue()}`;
async function toNext(p) { await w.nav(p, 'Week'); await w.weekReady(p); await w.today(p); await w.nextWeek(p); }

// 179
await w.nav(ad, 'Availability'); await settle();
await pf.locator('select[name=start-hour]').focus();
const order = [];
for (let i = 0; i < 3; i++) { await ad.keyboard.press('Tab'); order.push(await ad.evaluate(() => document.activeElement?.name)); }
const snap = await pf.ariaSnapshot();
const sm = await opts(pf, 'start-minute');
const em = await opts(pf, 'end-minute');
ck(179, order.join() === 'start-minute,end-hour,end-minute' && sm.length === 12 && sm[0] === '00' && sm[11] === '55' && em.length === 1 && em[0] === sm[await pf.locator('select[name=start-minute]').evaluate((s) => s.selectedIndex)] &&
  /group "Start"/.test(snap) && /combobox "Hour"/.test(snap) && /combobox "Minute"/.test(snap), `${order} | end minutes ${em}`);

// 180
await pf.locator('select[name=start-hour]').selectOption('08');
await pf.locator('select[name=start-minute]').selectOption('05');
const e180a = await val(pf, 'end');
const eh = await opts(pf, 'end-hour');
const emi = await opts(pf, 'end-minute');
await pf.locator('select[name=end-hour]').selectOption('12');
const e180b = await val(pf, 'end'); const s180b = await val(pf, 'start');
await pf.locator('select[name=start-minute]').selectOption('30');
const e180c = await val(pf, 'end');
ck(180, e180a === '09:05' && eh[0] === '09' && eh.at(-1) === '23' && emi.join() === '05' && e180b === '12:05' && s180b === '08:05' && e180c === '12:30', `${e180a} ${eh[0]}..${eh.at(-1)} ${emi} | ${e180b} ${s180b} | ${e180c}`);

// 181
await pf.locator('select[name=start-hour]').selectOption('23');
const sm181 = await opts(pf, 'start-minute');
const e181 = await val(pf, 'end');
const eh181 = await opts(pf, 'end-hour');
await clock(pf, 'start', '08:00');
const eh181b = await opts(pf, 'end-hour');
ck(181, sm181.join() === '00' && e181 === '24:00' && eh181.join() === '24' && eh181b.at(-1) === '24', `${sm181} ${e181} ${eh181} | ${eh181b.at(-1)}`);

// 182
await pf.locator('select[name=weekday]').selectOption({ label: 'Sunday' });
await clock(pf, 'start', '08:05'); await clock(pf, 'end', '12:05');
await pf.locator('select[name=typeId]').selectOption({ label: 'Studio' });
await pf.locator('input[name=validFrom]').fill(w.romeDate(0));
await pf.locator('input[name=validUntil]').fill('');
await pf.locator('button.submit').click(); await settle();
const sunRow = av.locator('section.pattern-group', { hasText: 'Sunday' }).locator('li', { hasText: '08:05 – 12:05' });
const r182 = one(await sunRow.innerText().catch(() => ''));
ck(182, /^08:05 – 12:05 Studio/.test(r182) && (await val(pf, 'start')) === '09:00' && (await val(pf, 'end')) === '10:00', `${r182} | ${await val(pf, 'start')}-${await val(pf, 'end')}`);

// 183
await sunRow.locator('button.ask-change').click();
await chg.waitFor({ state: 'visible' });
const v183 = `${await val(chg, 'start')}-${await val(chg, 'end')}`;
await chg.locator('select[name=start-hour]').selectOption('10');
const e183 = await val(chg, 'end');
await chg.locator('button.close').click();
ck(183, v183 === '08:05-12:05' && e183 === '11:05', `${v183} | ${e183}`);

// 184
const choose = od.locator('form.choose');
await choose.locator('input[name=date]').fill(w.romeDate(13));
await choose.locator('button.submit').click(); await settle();
await od.locator('button.edit').click();
const add = od.locator('form.add-draft');
await add.locator('select[name=start-hour]').selectOption('14');
const e184a = await val(add, 'end');
const aw = od.locator('form.add-window');
await clock(aw, 'start', '16:40');
const e184b = await val(aw, 'end');
const em184 = await opts(aw, 'end-minute');
await od.locator('button.discard').click();
ck(184, e184a === '15:00' && e184b === '17:40' && em184.join() === '40', `${e184a} | ${e184b} ${em184}`);

// 185
await toNext(ad);
const s185 = (await w.day(ad, SUN).locator('button.slot').allInnerTexts()).map(one);
ck(185, s185.join('|') === '08:05–09:05 free|09:05–10:05 free|10:05–11:05 free|11:05–12:05 free', s185.join('|'));

// 186
const bd = ad.locator('#week dialog.book');
async function openSlot(t) {
  await w.slot(ad, SUN, t).click();
  await bd.waitFor({ state: 'visible' });
  await bd.locator('select[name=userId] option', { hasText: 'Alice Liddell' }).waitFor({ state: 'attached' });
}
await openSlot('10:05–11:05');
const v186 = `${await val(bd, 'start')}-${await val(bd, 'end')}`;
const sh = await opts(bd, 'start-hour'); const ehh = await opts(bd, 'end-hour');
const smm = await opts(bd, 'start-minute'); const emm = await opts(bd, 'end-minute');
await bd.locator('select[name=start-minute]').selectOption('10');
const e186 = await val(bd, 'end');
await clock(bd, 'end', '10:35');
await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
const a186 = one(await w.appt(ad, SUN, '10:10').innerText().catch(() => ''));
const tab186 = await w.day(ad, SUN).locator('button.slot.tab.full').count();
await w.appt(ad, SUN, '10:10').click();
const det = ad.locator('#detail');
await det.waitFor({ state: 'visible' });
const when186 = one(await det.locator('.when').innerText());
await det.locator('button.cancel').click(); await det.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
ck(186, v186 === '10:05-11:05' && sh.join() === '08,09,10,11,12' && ehh.join() === '08,09,10,11,12' && smm.length === 12 && emm.length === 12 && e186 === '11:10' && /10:10–10:35/.test(a186) && tab186 >= 1 && /10:10–10:35/.test(when186),
  `${v186} | ${sh} | ${ehh} | ${e186} | ${a186} | ${when186}`);

// 187
await openSlot('09:05–10:05');
await clock(bd, 'start', '08:00');
const e187a = await val(bd, 'end');
await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const err187 = await bd.locator('p.error').innerText();
await clock(bd, 'start', '11:40');
const e187b = await val(bd, 'end');
await bd.locator('button.close').click();
ck(187, e187a === '09:00' && err187 === 'This time is not within the hours open for booking. Please choose another time.' && e187b === '12:05', `${e187a} | ${err187} | ${e187b}`);

// 188
async function bookAlice(slotT, from, to) {
  await openSlot(slotT);
  await clock(bd, 'start', from); await clock(bd, 'end', to);
  await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
  await bd.locator('button.submit').click();
  await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
}
await bookAlice('08:05–09:05', '08:05', '08:10');
await bookAlice('09:05–10:05', '09:05', '09:20');
await bookAlice('09:05–10:05', '09:30', '09:40');
await bookAlice('10:05–11:05', '10:10', '10:15');
await bookAlice('10:05–11:05', '10:15', '11:05');
const free188 = (await w.day(ad, SUN).locator('button.slot:not(.tab)').allInnerTexts()).map(one);
ck(188, free188.join('|') === '11:05–12:05 free', free188.join('|'));

// 189
const blocks = await w.day(ad, SUN).locator('button.appointment').evaluateAll((es) => es.map((e) => ({ t: e.innerText.replace(/\s+/g, ' '), c: e.className, h: Math.round(e.getBoundingClientRect().height), wd: Math.round(e.getBoundingClientRect().width) })));
const hourH = await w.day(ad, SUN).locator('button.slot').first().evaluate((e) => e.getBoundingClientRect().height);
const b1010 = blocks.find((b) => b.t.startsWith('10:10'));
const shorts = blocks.filter((b) => /short/.test(b.c));
await w.appt(ad, SUN, '10:10').click();
await det.waitFor({ state: 'visible' });
const when189 = one(await det.locator('.when').innerText());
await det.locator('button.close').click();
await w.shot(ad, '189');
ck(189, shorts.length === 4 && shorts.every((b) => Math.abs(b.h - hourH / 4) <= 3) && /^10:10 Alice Liddell|^10:10 Alice Lid.*…/.test(b1010?.t ?? '') && /beside/.test(b1010?.c ?? '') && /10:10–10:15/.test(when189),
  `${JSON.stringify(blocks)} | hour ${Math.round(hourH)}`);

// 190
const al = await w.person('alice');
await w.signIn(al, 'alice'); await w.signedIn(al);
await al.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/week`); await w.weekReady(al); await w.today(al); await w.nextWeek(al);
const you = (await w.day(al, SUN).locator('button.appointment').allInnerTexts()).map(one);
const offer = (await w.day(al, SUN).locator('button.slot').allInnerTexts()).map(one);
await w.slot(al, SUN, '11:05–12:05').click();
const abd = al.locator('#week dialog.book');
await abd.waitFor({ state: 'visible' });
await abd.locator('button.submit').click();
await abd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(al);
const after = await w.day(al, SUN).locator('button.slot').count();
ck(190, you.length === 5 && you.every((t) => /You/.test(t)) && offer.join('|') === '11:05–12:05 1 of 1 place left' || offer.join('|') === '11:05–12:05 free' ? after === 0 && (await w.appt(al, SUN, '11:05').count()) === 1 : false, `${you.join(' / ')} | ${offer.join('|')}`);

// 191 at this width
await w.nav(ad, 'Availability'); await settle();
const fits = await pf.locator('fieldset.clock').evaluateAll((fs) => fs.map((f) => [...f.querySelectorAll('select')].map((s) => s.scrollWidth <= s.clientWidth + 1 && s.getBoundingClientRect().top === f.querySelector('select').getBoundingClientRect().top)).flat());
ck(`191@${w.WIDTH}`, fits.every(Boolean) && (await w.noSideScroll(ad)), JSON.stringify(fits));

// 192
await toNext(ad);
while (await w.day(ad, SUN).locator('button.appointment').count()) {
  await w.day(ad, SUN).locator('button.appointment').first().click();
  await det.waitFor({ state: 'visible' });
  await det.locator('button.cancel').click();
  await det.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
}
await w.nav(ad, 'Availability'); await settle();
await sunRow.locator('button.ask-delete').click();
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 });
await toNext(ad);
ck(192, (await w.day(ad, SUN).locator('.block').count()) === 0, '');
console.log('console errors:', [...ad.logs, ...al.logs].filter((l) => /^(error|pageerror)/.test(l)).filter((l) => !/script-src|status of 409/.test(l)).join(' || '));
await w.stop();
