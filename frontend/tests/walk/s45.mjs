// Section 4.5, checks 127 to 155, as admin.
import * as w from './lib.mjs';
const { ck, TAG, one, vtext, vtexts, clock } = w;
await w.start();
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
const av = ad.locator('#availability');
const types = av.locator('section.types');
const tf = types.locator('form.create-type');
const pats = av.locator('section.patterns');
const pf = pats.locator('form.create-pattern');
const od = av.locator('section.one-date');
const del = av.locator('dialog.delete');
const chg = av.locator('dialog.change');
const ren = av.locator('dialog.rename');
const T = `walk-${TAG}`;
const T2 = `walk-${TAG} two`;
const WALK = w.WALK_DATE;
const settle = w.settling(900, ad);

// 127
let at = w.mark(ad);
await w.nav(ad, 'Availability');
await types.locator('ul.list li').first().waitFor();
await settle();
const q127 = w.since(ad, at).map(w.short);
const typeRows = (await types.locator('ul.list li').allInnerTexts()).map(one);
const patRows = (await pats.locator('.groups li').allInnerTexts()).map(one);
const groups = (await pats.locator('.groups section.pattern-group h3, .groups section.pattern-group h4').allInnerTexts()).map(one);
const cap = await tf.locator('input[name=capacity]').inputValue();
ck(127, typeRows.some((r) => /^Piscina Edit Delete$/.test(r)) && typeRows.some((r) => /^Studio Edit Delete$/.test(r)) && cap === '1' && patRows.length === 8 && patRows.every((r) => /\d\d:\d\d – \d\d:\d\d/.test(r) && /20\d\d/.test(r)) &&
  q127.length === 3 && q127.every((q) => q.includes(`/calendars/${w.ADA}/`)), `${typeRows.join(' / ')} | ${groups.join(',')} | ${patRows[0]} | ${q127.join(' ; ')}`);

// 128
at = w.mark(ad);
await tf.locator('input[name=name]').fill('');
await tf.locator('button.submit').click();
const r128a = await vtexts(tf.locator('p.refusal'));
await tf.locator('input[name=name]').fill('a'.repeat(41));
await tf.locator('button.submit').click();
const r128b = await vtexts(tf.locator('p.refusal'));
const hint128 = await tf.locator('p.name-hint').innerText();
ck(128, r128a.length === 1 && r128b.length === 1 && w.since(ad, at).length === 0, `${r128a} | ${r128b} | hint ${hint128}`);

// 129
await tf.locator('input[name=name]').fill('studio');
await tf.locator('button.submit').click();
await tf.locator('p.failure, p.refusal').filter({ hasText: /exists/ }).first().waitFor({ timeout: 15000 });
const f129 = (await vtexts(tf.locator('p.failure, p.refusal'))).join();
ck(129, f129 === 'A type with this name exists already. Choose another name.', f129);

// 130
await tf.locator('input[name=name]').fill(T);
await tf.locator('button.submit').click();
await types.locator('ul.list li', { hasText: new RegExp(`^${T}`) }).first().waitFor({ timeout: 15000 });
await settle();
ck(130, (await tf.locator('input[name=name]').inputValue()) === '', '');

// 131
const rowT = () => types.locator('ul.list li').filter({ has: ad.locator('.name', { hasText: new RegExp(`^${T}$`) }) });
await rowT().locator('button.ask-rename').click();
await ren.waitFor({ state: 'visible' });
const v131 = [await ren.locator('input[name=name]').inputValue(), await ren.locator('input[name=capacity]').inputValue()];
const f131 = await ad.evaluate(() => document.activeElement?.name);
await ren.locator('input[name=name]').fill(T2);
await ren.locator('button.submit').click();
await ren.waitFor({ state: 'hidden', timeout: 15000 });
const row2 = () => types.locator('ul.list li').filter({ has: ad.locator('.name', { hasText: new RegExp(`^${T2}$`) }) });
await row2().waitFor();
ck(131, v131.join('|') === `${T}|1` && f131 === 'name', `${v131} focus ${f131}`);

// 132
async function makePattern(day, from, to, type, opts = {}) {
  await pf.locator('select[name=weekday]').selectOption({ label: day });
  await clock(pf, 'start', from);
  await clock(pf, 'end', to);
  await pf.locator('select[name=typeId]').selectOption({ label: type });
  if (opts.validFrom !== undefined) await pf.locator('input[name=validFrom]').fill(opts.validFrom);
  if (opts.validUntil !== undefined) await pf.locator('input[name=validUntil]').fill(opts.validUntil);
  await pf.locator('button.submit').click();
  await settle();
}
const sunday = () => pats.locator('section.pattern-group', { hasText: 'Sunday' });
await makePattern('Sunday', '05:00', '07:00', T2, { validUntil: w.NEXT_SUNDAY });
const sun132 = one(await sunday().innerText().catch(() => ''));
ck(132, /05:00 – 07:00/.test(sun132) && sun132.includes(T2) && / to /.test(sun132), sun132);

// 133
at = w.mark(ad);
await w.nav(ad, "Week"); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
const s133 = await w.day(ad, 6).locator('button.slot').allInnerTexts();
const legend = await ad.locator('#week .legend').innerText();
const nav133 = w.since(ad, at).some((r) => r.u.endsWith('5173/') || r.u.includes('index.html'));
ck(133, s133.map(one).join('|') === '05:00–06:00 free|06:00–07:00 free' && legend.includes(T2) && !nav133, `${s133.map(one).join('|')} | ${one(legend)}`);

// 134
await w.nav(ad, 'Availability'); await settle();
at = w.mark(ad);
await pf.locator("select[name=typeId]").evaluate((s) => { s.selectedIndex = -1; });
await pf.locator('input[name=validFrom]').fill('');
await pf.locator('button.submit').click();

const r134a = await vtexts(pf.locator('p.refusal'));
const inv134 = await pf.locator('[aria-invalid=true]').count();
await pf.locator('select[name=typeId]').selectOption({ label: T2 });
await pf.locator('input[name=validFrom]').fill(w.romeDate(10));
await pf.locator('input[name=validUntil]').fill(w.romeDate(5));
await pf.locator('button.submit').click();
const r134b = await vtexts(pf.locator('p.refusal'));
ck(134, r134a.length === 2 && inv134 === 2 && r134b.length === 1 && w.since(ad, at).length === 0, `${r134a.join(' / ')} | ${r134b.join(' / ')}`);
await pf.locator('input[name=validFrom]').fill(w.romeDate(0));
await pf.locator('input[name=validUntil]').fill(w.NEXT_SUNDAY);

// 135
await makePattern('Sunday', '06:00', '08:00', T2);
const f135 = (await vtexts(pf.locator('p.failure, p.refusal'))).join(' / ');
ck(135, /overlap|covers part/.test(f135), f135);

// 136
await row2().locator('button.ask-delete').click();
await del.waitFor({ state: 'visible' });
const q136 = await del.locator('p.question').innerText();
await del.locator('button.submit').click();
await del.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e136 = await del.locator('p.error').innerText();
await del.locator('button.keep').click();
ck(136, /Please confirm/.test(await del.getAttribute('aria-labelledby') ? await ad.locator('#availability-delete-title').innerText() : '') && q136.includes(T2) && /in use/.test(e136), `${q136} | ${e136}`);

// 137
const sunRow = () => sunday().locator('li').filter({ hasText: '05:00 – ' }).first();
await sunRow().locator('button.ask-change').click();
await chg.waitFor({ state: 'visible' });
const v137 = `${await chg.locator('select[name=start-hour]').inputValue()}:${await chg.locator('select[name=start-minute]').inputValue()}-${await chg.locator('select[name=end-hour]').inputValue()}:${await chg.locator('select[name=end-minute]').inputValue()}`;
await chg.locator('select[name=end-hour]').selectOption('24');
const min24 = await chg.locator('select[name=end-minute] option').allInnerTexts();
await chg.locator('button.submit').click();
await chg.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
const r137 = one(await sunRow().innerText());
await sunRow().locator('button.ask-change').click();
await chg.locator('select[name=end-hour]').selectOption('07');
await chg.locator('button.submit').click();
await chg.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
ck(137, v137 === '05:00-07:00' && min24.join() === '00' && /05:00 – 24:00/.test(r137) && /05:00 – 07:00/.test(one(await sunRow().innerText())), `${v137} | ${r137}`);

// 138
const year = w.TODAY.slice(0, 4);
if (w.TODAY.slice(5, 7) === '01') w.notToday(138, 'the January of this year has not ended in January');
else {
  await makePattern('Sunday', '01:00', '02:00', T2, { validFrom: `${year}-01-01`, validUntil: `${year}-01-31` });
  const ended = sunday().locator('li').filter({ hasText: '01:00 – 02:00' });
  const t138 = one(await ended.innerText());
  const op138 = await ended.evaluate((e) => getComputedStyle(e).opacity + ' ' + getComputedStyle(e).color);
  await ended.locator('button.ask-delete').click();
  await del.locator('button.submit').click();
  await del.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
  ck(138, /ended/.test(t138) && (await ended.count()) === 0, `${t138} | ${op138}`);
}
await pf.locator('input[name=validFrom]').fill(w.romeDate(0));
await pf.locator('input[name=validUntil]').fill('');

// 139
await w.nav(ad, "Week"); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
const bd = ad.locator('#week dialog.book');
await w.slot(ad, 6, '05:00–06:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('select[name=userId] option', { hasText: 'Alice Liddell' }).waitFor({ state: 'attached' });
await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
await bd.locator('textarea[name=note]').fill(`${T} way`);
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 });
await w.nav(ad, 'Availability'); await settle();
await sunRow().locator('button.ask-change').click();
await chg.waitFor({ state: 'visible' });
await chg.locator('select[name=start-hour]').selectOption('06');
await chg.locator('select[name=end-hour]').selectOption('07');
await chg.locator('button.submit').click();
await chg.locator('.conflicts').waitFor({ state: 'visible', timeout: 15000 });
const t139 = one(await chg.innerText());
const row139 = one(await sunRow().innerText());
await chg.locator('button.close').click();
ck(139, t139.includes('This would leave booked appointments outside the hours open for booking. Cancel or move them in the week first.') && /1 appointment is in the way:/.test(t139) && /05:00/.test(t139) && !/Alice/.test(row139), t139.slice(0, 300));

// 140
await sunRow().locator('button.ask-delete').click();
await del.locator('button.submit').click();
await del.locator('.conflicts').waitFor({ state: 'visible', timeout: 15000 });
const t140 = one(await del.innerText());
await del.locator('button.keep').click();
ck(140, /1 appointment is in the way:/.test(t140), t140.slice(0, 250));

// 141
await w.nav(ad, "Week"); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
await w.appt(ad, 6, '05:00').click();
await ad.locator('#detail button.cancel').click();
await ad.locator('#detail').waitFor({ state: 'hidden', timeout: 15000 });
await w.nav(ad, 'Availability'); await settle();
await sunRow().locator('button.ask-delete').click();
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
ck(141, (await sunday().count()) === 0 || (await sunRow().count()) === 0, '');

// 142
await ad.context().setOffline(true);
await tf.locator('input[name=name]').fill(`${T} off`);
await tf.locator('button.submit').click();
await tf.locator('p.failure').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const f142 = await tf.locator('p.failure').innerText();
await ad.context().setOffline(false);
await tf.locator('button.submit').click();
const rowOff = types.locator('ul.list li').filter({ has: ad.locator('.name', { hasText: new RegExp(`^${T} off$`) }) });
await rowOff.waitFor({ timeout: 15000 });
await rowOff.locator('button.ask-delete').click();
await del.locator('button.submit').click();
await rowOff.waitFor({ state: 'detached', timeout: 15000 });
ck(142, f142.length > 0, f142);

// 143
await w.nav(ad, 'Week'); await w.weekReady(ad);
at = w.mark(ad);
await w.nav(ad, 'Availability'); await settle();
const d143 = await od.locator('input[name=date]').inputValue();
ck(143, d143 === w.romeDate(0) && !(await od.locator('.shown').isVisible()) && !w.since(ad, at).some((r) => /overrides|windows|\/date/.test(r.u)), d143);

// 144
const choose = od.locator('form.choose');
at = w.mark(ad);
await choose.locator('input[name=date]').fill(WALK);
await choose.locator('input[name=date]').press('Enter');
await od.locator('.shown').waitFor({ state: 'visible', timeout: 15000 }); await settle();
const q144 = w.since(ad, at).map(w.short);
const t144 = one(await od.locator('.shown').innerText());
const btn144 = [await od.locator('button.edit').isVisible(), await od.locator('button.make-closed').isVisible(), await od.locator('button.back').isVisible()];
ck(144, q144.length === 1 && /Wednesday/.test(t144) && /2027|20\d\d/.test(t144) && /09:00 – 13:00 Studio/.test(t144) && t144.includes('The weekly patterns apply on this day.') && t144.includes('This day has no extra windows.') && btn144.join() === 'true,true,false',
  `${q144.join(' ; ')} | ${t144.slice(0, 300)} | ${btn144}`);

// 145
at = w.mark(ad);
await choose.locator('input[name=date]').fill('');
await choose.locator('button.submit').click();
const r145a = (await vtexts(choose.locator('p.refusal'))).join();
await choose.locator('input[name=date]').fill(w.romeDate(-1));
await choose.locator('button.submit').click();
const r145b = (await vtexts(choose.locator('p.refusal'))).join();
const stays = /Wednesday/.test(await od.locator('.shown').innerText());
ck(145, r145a === 'Choose a date.' && r145b === 'A date before today cannot be changed. The week shows what a past day had.' && w.since(ad, at).length === 0 && stays, `${r145a} | ${r145b}`);
await choose.locator('input[name=date]').fill(WALK);
await choose.locator('button.submit').click(); await settle();

// 146
const draft = od.locator('.draft');
await od.locator('button.edit').click();
await draft.waitFor({ state: 'visible' });
const rows146 = (await draft.locator('ul.draft-rows li').allInnerTexts()).map(one);
ck(146, rows146.join('|') === '09:00 – 13:00 Studio Remove' && !(await od.locator('button.edit').isVisible()) && !(await od.locator('button.make-closed').isVisible()), rows146.join('|'));

// 147
const add = draft.locator('form.add-draft');
await add.locator("select[name=typeId]").evaluate((s) => { s.selectedIndex = -1; });
await add.locator('button.submit').click();
const r147 = (await vtexts(add.locator('p.refusal'))).join();
await add.locator('select[name=start-hour]').selectOption('14');
const end147 = `${await add.locator('select[name=end-hour]').inputValue()}:${await add.locator('select[name=end-minute]').inputValue()}`;
await add.locator('select[name=typeId]').selectOption({ label: T2 });
await add.locator('button.submit').click();
await settle();
const rows147 = (await draft.locator('ul.draft-rows li').allInnerTexts()).map(one);
const back147 = [await add.locator('select[name=start-hour]').inputValue(), await add.locator('select[name=end-hour]').inputValue(), await add.locator('select[name=typeId]').inputValue()];
ck(147, r147.length > 0 && end147 === '15:00' && rows147.length === 2 && /^09:00/.test(rows147[0]) && /^14:00 – 15:00/.test(rows147[1]) && back147.join() === '09,10,', `${r147} | ${rows147.join(' / ')} | ${back147}`);

// 148
await clock(add, 'start', '12:00'); await clock(add, 'end', '14:00');
await add.locator('select[name=typeId]').selectOption({ label: 'Studio' });
await add.locator('button.submit').click(); await settle();
const r148 = await vtexts(add.locator('p.refusal'));
const red148 = await add.locator('fieldset.clock[aria-invalid=true], select[aria-invalid=true]').count();
const startErr = await add.locator('.field').nth(0).locator('p.refusal').innerText();
await clock(add, 'start', '13:00'); await clock(add, 'end', '14:00');
await add.locator('select[name=typeId]').selectOption({ label: 'Studio' });
await add.locator('button.submit').click(); await settle();
const rows148 = (await draft.locator('ul.draft-rows li').allInnerTexts()).map(one);
ck(148, r148.length === 1 && startErr === 'Start and End overlap another window of this day. Choose other hours.' && red148 >= 2 && rows148.length === 3, `${r148.join(' / ')} | red ${red148} | ${rows148.join(' / ')}`);

// 149
await draft.locator('ul.draft-rows li', { hasText: '13:00 – 14:00' }).locator('button.remove').click();
const rows149 = (await draft.locator('ul.draft-rows li').allInnerTexts()).map(one);
ck(149, rows149.length === 2 && !rows149.some((r) => r.startsWith('13:00')), rows149.join(' / '));

// 150
at = w.mark(ad);
await choose.locator('button.submit').click();
const r150 = (await vtexts(choose.locator('p.refusal'))).join();
ck(150, r150 === 'Save or discard the changes to this day first.' && w.since(ad, at).length === 0, r150);

// 151
at = w.mark(ad);
await draft.locator('button.save').click();
await draft.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
const q151 = w.since(ad, at).map(w.short);
const t151 = one(await od.locator('.as-now').innerText());
const back151 = await od.locator('button.back').isVisible();
await w.nav(ad, "Week"); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad, w.WALK_WEEKS);
const wi = w.WALK_COLUMN;
const walkDay = one(await w.day(ad, wi).innerText());
await w.nextWeek(ad);
const nextWed = one(await w.day(ad, wi).innerText());
ck(151, q151[0] === `PUT /api/calendars/${w.ADA}/overrides/${WALK} 200` && q151.length === 2 && t151.includes('This day has its own windows, in the place of the weekly patterns.') && /09:00 – 13:00/.test(t151) && /14:00 – 15:00/.test(t151) && back151 &&
  /14:00–15:00/.test(walkDay) && /09:00–10:00/.test(nextWed) && !/14:00–15:00/.test(nextWed), `${q151.join(' ; ')} | ${t151} | ${walkDay.slice(0, 120)}`);

// 152
await w.nav(ad, 'Availability'); await settle();
if (!(await od.locator('.shown').isVisible())) { await choose.locator('input[name=date]').fill(WALK); await choose.locator('button.submit').click(); await settle(); }
await od.locator('button.edit').click();
await draft.locator('ul.draft-rows li').first().locator('button.remove').click();
await draft.locator('button.discard').click();
await settle();
const same152 = one(await od.locator('.as-now').innerText()) === t151;
const aw = od.locator('form.add-window');
await clock(aw, 'start', '16:00'); await clock(aw, 'end', '17:00');
await aw.locator('select[name=typeId]').selectOption({ label: 'Studio' });
await aw.locator('button.submit').click(); await settle();
const extras = (await od.locator('ul.extra-rows li').allInnerTexts()).map(one);
await clock(aw, 'start', '14:30'); await clock(aw, 'end', '15:30');
await aw.locator('select[name=typeId]').selectOption({ label: 'Studio' });
await aw.locator('button.submit').click(); await settle();
const f152 = (await vtexts(aw.locator('p.failure, p.refusal'))).join(' / ');
await w.nav(ad, "Week"); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad, w.WALK_WEEKS);
const wk152 = one(await w.day(ad, wi).innerText());
ck(152, same152 && extras.some((e) => /16:00 – 17:00 Studio Delete/.test(e)) && /16:00–17:00/.test(wk152) && /covers part|overlap/.test(f152), `${extras.join(' / ')} | ${f152}`);

// 153
async function bookFor(dayI, time, note) {
  await w.slot(ad, dayI, time).click();
  await bd.waitFor({ state: 'visible' });
  await bd.locator('select[name=userId] option', { hasText: 'Alice Liddell' }).waitFor({ state: 'attached' });
  await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
  await bd.locator('textarea[name=note]').fill(note);
  await bd.locator('button.submit').click();
  await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
}
await bookFor(wi, '14:00–15:00', `${T} own`);
await bookFor(wi, '16:00–17:00', `${T} extra`);
await w.nav(ad, 'Availability'); await settle();
if (!(await od.locator('.shown').isVisible())) { await choose.locator('input[name=date]').fill(WALK); await choose.locator('button.submit').click(); await settle(); }
await od.locator('button.edit').click();
await draft.locator('ul.draft-rows li', { hasText: '14:00 – 15:00' }).locator('button.remove').click();
await draft.locator('button.save').click();
await draft.locator('.conflicts').waitFor({ state: 'visible', timeout: 15000 });
const t153a = one(await draft.locator('.conflicts').innerText());
await draft.locator('button.discard').click(); await settle();
await od.locator('button.make-closed').click();
await del.waitFor({ state: 'visible' });
const q153 = await del.locator('p.question').innerText();
await del.locator('button.submit').click();
await del.locator('.conflicts').waitFor({ state: 'visible', timeout: 15000 });
const t153b = one(await del.locator('.conflicts').innerText());
await del.locator('button.keep').click();
await od.locator('button.back').click();
await del.locator('button.submit').click();
await del.locator('.conflicts').waitFor({ state: 'visible', timeout: 15000 });
const t153c = one(await del.locator('.conflicts').innerText());
await del.locator('button.keep').click();
await od.locator('ul.extra-rows li').first().locator('button.ask-delete').click();
await del.locator('button.submit').click();
await del.locator('.conflicts').waitFor({ state: 'visible', timeout: 15000 });
const t153d = one(await del.locator('.conflicts').innerText());
await del.locator('button.keep').click();
ck(153, [t153a, t153b, t153c, t153d].every((t) => /1 appointment is in the way:|appointments are in the way:/.test(t)) && /extra windows stay/i.test(q153), `${t153a} | ${q153} | ${t153b} | ${t153c} | ${t153d}`);

// 154
await w.nav(ad, "Week"); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad, w.WALK_WEEKS);
for (const t of ['14:00', '16:00']) {
  await w.appt(ad, wi, t).click();
  await ad.locator('#detail button.cancel').click();
  await ad.locator('#detail').waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
}
await w.nav(ad, 'Availability'); await settle();
if (!(await od.locator('.shown').isVisible())) { await choose.locator('input[name=date]').fill(WALK); await choose.locator('button.submit').click(); await settle(); }
await od.locator('button.make-closed').click();
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
const t154a = one(await od.locator('.as-now').innerText());
await w.nav(ad, "Week"); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad, w.WALK_WEEKS);
const wk154 = await w.day(ad, wi).locator('button.slot').allInnerTexts();
await w.nav(ad, 'Availability'); await settle();
if (!(await od.locator('.shown').isVisible())) { await choose.locator('input[name=date]').fill(WALK); await choose.locator('button.submit').click(); await settle(); }
await od.locator('button.back').click();
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
const t154b = one(await od.locator('.as-now').innerText());
await od.locator('ul.extra-rows li').first().locator('button.ask-delete').click();
await ad.context().setOffline(true);
await del.locator('button.submit').click();
await del.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e154 = await del.locator('p.error').innerText();
const open154 = await del.isVisible();
await ad.context().setOffline(false);
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
ck(154, t154a.includes('This day is not available: the weekly patterns do not apply.') && wk154.map(one).join('|') === '16:00–17:00 free' && t154b.includes('The weekly patterns apply on this day.') && open154 && e154.length > 0 &&
  (await od.locator('ul.extra-rows li').count()) === 0, `${t154a} | ${wk154.map(one)} | ${t154b} | ${e154}`);

// 155
await makePattern('Wednesday', '19:00', '20:00', T2);
await settle();
const given155 = one(await od.locator('.given').innerText());
const wedRow = pats.locator('section.pattern-group', { hasText: 'Wednesday' }).locator('li', { hasText: '19:00 – 20:00' });
await wedRow.locator('button.ask-delete').click();
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
const given155b = one(await od.locator('.given').innerText());
await row2().locator('button.ask-delete').click();
await del.locator('button.submit').click();
await row2().waitFor({ state: 'detached', timeout: 15000 });
const typeRows155 = (await types.locator('ul.list li .name').allInnerTexts()).map(one);
const pat155 = await pats.locator('.groups li').count();
ck(155, /19:00 – 20:00/.test(given155) && !/19:00/.test(given155b) && typeRows155.sort().join(',') === ['Piscina', 'Studio', `${T} early`].sort().join(',') && pat155 === 8, `${given155} | ${typeRows155} | ${pat155}`);

console.log('console errors:', w.consoleErrors([ad], /Failed to load resource|script-src/).join(' || '));
await w.stop();
