// Section 4.1 to 4.4, checks 92 to 126 (but 109-111, run apart), admin with a second window.
import * as w from './lib.mjs';
const { ck, TAG, one } = w;
await w.start();
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
const D = () => w.openDialog(ad);

// 92
const h92 = await w.hash(ad);
const hdr = one(await w.header(ad));
const nav92 = (await w.navLinks(ad)).join('|');
await ad.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/appointments`);
await ad.waitForTimeout(800);
const week92 = (await w.hash(ad)).endsWith('/week') && (await ad.locator('#week').isVisible());
await ad.locator('#app header a.to-calendars').click();
await ad.locator('#calendars').waitFor({ state: 'visible' });
await ad.locator("#calendars .yours li").first().waitFor();
const row92 = one(await ad.locator('#calendars .yours li').allInnerTexts().then((x) => x.join(' / ')));
// The button is in an Administrator's row too, hidden: only one that shows counts.
const leave92 = await ad.locator('#calendars .yours button.ask-leave:visible').count();
await ad.locator('#calendars .yours a.open').click(); await w.weekReady(ad);
ck(92, h92 === `#/calendars/${w.ADA}/week` && /Studio Ada/.test(hdr) && /admin@example.com/.test(hdr) && /Administrator/.test(hdr) &&
  nav92 === 'Week|Settings|Users|Availability|My details|Password' && week92 && /Studio Ada/.test(row92) && /Administrator/.test(row92) && leave92 === 0, `${hdr} | ${nav92} | ${row92}`);

// 93
await w.nextWeek(ad);
const appts = await ad.locator('#week button.appointment').allInnerTexts();
const fullTabs = await ad.locator('#week .full, #week [class*=full]').count();
ck(93, appts.length > 0 && appts.some((t) => /Alice Liddell/.test(t)) && !appts.some((t) => /\bYou\b/.test(t)) && fullTabs > 0, `${appts.map(one).join(' / ').slice(0, 200)} | full tabs ${fullTabs}`);

// 94
const bd = ad.locator('#week dialog.book');
await w.slot(ad, 0, '09:00–10:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator("select[name=userId] option", { hasText: "Alice Liddell" }).waitFor({ state: "attached" });
const people = await bd.locator("select[name=userId] option").allInnerTexts();
const st = [await bd.locator('select[name=start-hour]').inputValue(), await bd.locator('select[name=start-minute]').inputValue(), await bd.locator('select[name=end-hour]').inputValue(), await bd.locator('select[name=end-minute]').inputValue()];
const mins = await bd.locator('select[name=start-minute] option').allInnerTexts();
await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
await bd.locator('textarea[name=note]').fill(`walk-${TAG} admin`);
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
const a94 = one(await w.appt(ad, 0, '09:00').innerText());
ck(94, people.includes('Alice Liddell') && people.includes('Carla Fracci') && st.join(':') === '09:00:10:00' && mins.length === 12 && /Alice Liddell/.test(a94), `${people.join(',')} | ${st} | ${a94}`);

// 95
await w.slot(ad, 0, '10:00–11:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('select[name=start-minute]').selectOption('10');
const end95 = `${await bd.locator('select[name=end-hour]').inputValue()}:${await bd.locator('select[name=end-minute]').inputValue()}`;
await bd.locator('select[name=end-minute]').selectOption('40');
await bd.locator('select[name=end-hour]').selectOption('10');
await bd.locator('select[name=userId]').selectOption({ label: 'Alice Liddell' });
await bd.locator('textarea[name=note]').fill(`walk-${TAG} custom`);
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
const a95 = one(await w.appt(ad, 0, '10:10').innerText().catch(() => ''));
ck(95, end95 === '11:10' && /10:10–10:40/.test(a95) && /Alice/.test(a95), `${end95} | ${a95}`);

// 96
const det = ad.locator('#detail');
await w.appt(ad, 0, '09:00').click(); await det.waitFor({ state: 'visible' });
const t96 = one(await det.innerText());
await det.locator('button.cancel').click(); await det.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
ck(96, !/until/.test(t96) && /Change/.test(t96) && /Cancel appointment/.test(t96) && (await w.appt(ad, 0, '09:00').filter({ hasText: `walk-${TAG} admin` }).count()) === 0, t96.slice(0, 200));

// 97
await w.appt(ad, 0, '10:10').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await w.slot(ad, 0, '12:00–13:00').click();
await bd.waitFor({ state: 'visible' });
const hasFor97 = await bd.locator('select[name=userId]').isVisible();
const hasTimes97 = await bd.locator('select[name=start-hour]').isVisible();
await bd.locator('select[name=start-minute]').selectOption('05');
await bd.locator('select[name=end-minute]').selectOption('50');
await bd.locator('select[name=end-hour]').selectOption('12');
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
const a97 = one(await w.appt(ad, 0, '12:05').innerText().catch(() => ''));
await w.appt(ad, 0, '12:05').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.cancel').click(); await det.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
ck(97, !hasFor97 && hasTimes97 && /12:05–12:50/.test(a97) && /Alice/.test(a97), a97);

// 98
const stripes = await w.day(ad, 1).locator('.block.elsewhere').count();
const tue9 = await w.slot(ad, 1, '09:00–10:00').count();
ck(98, stripes === 0 && tue9 === 1, `stripes ${stripes}, Tue 09:00 slot ${tue9}`);

// 99
await w.nav(ad, 'Settings');
const sForm = ad.locator('#settings form.settings:not(.daily):not(.naming)');
await sForm.waitFor({ state: 'visible' });
const t99 = one(await ad.locator('#settings').innerText());
const found = {};
for (const n of ['cancellationNoticeHours', 'minBookingNoticeHours', 'bookingHorizonDays', 'maxFutureAppointmentsPerUser']) found[n] = await sForm.locator(`input[name=${n}]`).inputValue();
found.noLimit = await sForm.locator('input[name=noLimit]').isChecked();
ck(99, /hours, from 0 to 720/.test(t99) && /Europe\/Rome/.test(t99) && /(Last saved on|These are the default settings)/.test(t99) && /Daily e-mail/.test(t99) && /Calendar name/.test(t99), t99.slice(0, 400));

// 100
let at = w.mark(ad);
await sForm.locator('input[name=cancellationNoticeHours]').fill('721');
await sForm.locator('input[name=minBookingNoticeHours]').fill('-1');
await sForm.locator('input[name=bookingHorizonDays]').fill('');
await sForm.locator('button.submit').click();
await ad.waitForTimeout(300);
const refusals = (await sForm.locator('p.refusal').allInnerTexts()).filter(Boolean);
const invalid = await sForm.locator('input[aria-invalid=true]').count();
await sForm.locator('input[name=cancellationNoticeHours]').fill('1.5');
await sForm.locator("input[name=minBookingNoticeHours]").fill(""); await sForm.locator("input[name=minBookingNoticeHours]").pressSequentially("e");
await sForm.locator('button.submit').click();
await ad.waitForTimeout(300);
const refusals2 = (await sForm.locator('p.refusal').allInnerTexts()).filter(Boolean);
ck(100, refusals.length === 3 && invalid === 3 && refusals2.length >= 2 && refusals.every((r) => /must be a whole number from/.test(r)) && w.since(ad, at).length === 0, `${refusals.join(' / ')} | ${refusals2.join(' / ')}`);

// 101
async function save() {
  await sForm.locator('button.submit').click();
  await sForm.locator('p.saved').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
}
for (const [k, v] of Object.entries(found)) if (k !== 'noLimit' && k !== 'maxFutureAppointmentsPerUser') await sForm.locator(`input[name=${k}]`).fill(v);
await sForm.locator('input[name=bookingHorizonDays]').fill(String(Number(found.bookingHorizonDays) - 1));
await save();
const saved101 = await sForm.locator('p.saved').innerText();
const last101 = one(await ad.locator('#settings').innerText()).match(/Last saved on [^.]*\.?/)?.[0] ?? '';
await w.signOut(ad); await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
await w.nav(ad, 'Settings'); await sForm.waitFor({ state: 'visible' }); await ad.waitForTimeout(600);
const kept101 = await sForm.locator('input[name=bookingHorizonDays]').inputValue();
await sForm.locator('input[name=bookingHorizonDays]').fill(found.bookingHorizonDays);
await save();
await sForm.locator('input[name=bookingHorizonDays]').press('End');
await sForm.locator('input[name=bookingHorizonDays]').type('');
await sForm.locator('input[name=bookingHorizonDays]').press('Backspace');
await sForm.locator('input[name=bookingHorizonDays]').type(found.bookingHorizonDays.slice(-1));
// An edit hides the sentence and leaves its words in the hidden element.
const gone101 = (await sForm.locator('p.saved').isHidden()) || (await sForm.locator('p.saved').innerText()) === '';
ck(101, saved101 === 'Settings saved.' && kept101 === String(Number(found.bookingHorizonDays) - 1) && gone101 && !/by /.test(last101), `${saved101} | ${last101} | kept ${kept101}`);

// 102
const box = sForm.locator('input[name=noLimit]');
if (!(await box.isChecked())) await box.check();
const disabled102 = await sForm.locator('input[name=maxFutureAppointmentsPerUser]').isDisabled();
await box.uncheck();
await sForm.locator('input[name=maxFutureAppointmentsPerUser]').fill('3');
await save();
await box.check();
at = w.mark(ad);
await save();
const body102 = JSON.parse(w.since(ad, at).find((r) => r.m === 'PUT')?.body ?? '{}');
ck(102, disabled102 && !('maxFutureAppointmentsPerUser' in body102 && body102.maxFutureAppointmentsPerUser !== null), JSON.stringify(body102));

// 103
await ad.context().setOffline(true);
await sForm.locator('input[name=cancellationNoticeHours]').fill('25');
await sForm.locator('button.submit').click();
await sForm.locator('p.failure').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const f103 = await sForm.locator('p.failure').innerText();
const kept103 = await sForm.locator('input[name=cancellationNoticeHours]').inputValue();
await ad.context().setOffline(false);
await save();
ck(103, f103.length > 0 && kept103 === '25', f103);

// 104
// From Friday on, three days from today reach next week, where the check asks for no slot at all.
if (w.TODAY_INDEX >= 4) w.notToday(104, 'from Friday on, a horizon of three days reaches next week');
else {
  await sForm.locator('input[name=bookingHorizonDays]').fill('3');
  await save();
  const al = await w.person('alice');
  await w.signIn(al, 'alice'); await w.signedIn(al);
  await al.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/week`); await w.weekReady(al);
  const horizon = w.romeDate(3);
  let lateSlots = 0;
  for (let wk = 0; wk < 2; wk++) {
    const labels = await al.locator('#week button.slot').evaluateAll((es) => es.map((e) => e.getAttribute('aria-label')));
    const dates = await al.locator('#week .days .day').evaluateAll((es) => es.map((e) => e.dataset.date ?? ''));
    lateSlots += labels.length && wk === 1 ? labels.length : 0;
    if (wk === 0) await w.nextWeek(al);
  }
  await al.evaluate((h) => { location.hash = h; }, `#/calendars/${w.BRUNO}/week`); await w.weekReady(al); await w.nextWeek(al);
  const bruno104 = await al.locator('#week button.slot').count();
  await sForm.locator('input[name=bookingHorizonDays]').fill(found.bookingHorizonDays);
  await save();
  ck(104, lateSlots === 0 && bruno104 > 0, `next week slots in Studio Ada ${lateSlots} (horizon ${horizon}); Studio Bruno next week ${bruno104}`);
}

// 105
for (const [k, v] of Object.entries(found)) if (k !== 'noLimit' && k !== 'maxFutureAppointmentsPerUser') await sForm.locator(`input[name=${k}]`).fill(v);
if (found.noLimit) { if (!(await box.isChecked())) await box.check(); } else { await box.uncheck(); await sForm.locator('input[name=maxFutureAppointmentsPerUser]').fill(found.maxFutureAppointmentsPerUser); }
await save();
ck(105, (await sForm.locator('p.saved').innerText()) === 'Settings saved.', JSON.stringify(found));

// 106-108
const daily = ad.locator('#settings form.daily');
const t106 = one(await daily.innerText());
const on106 = await daily.locator('input[name=dailyEnabled]').isChecked();
const hour106 = await daily.locator('input[name=dailyHour]').inputValue();
ck(106, on106 && /^\d\d:00$/.test(hour106) && /A whole hour, from 00:00 to 23:00, in the calendar's time zone, Europe\/Rome\./.test(t106) && /Save daily e-mail/.test(t106), `${hour106} | ${t106.slice(0, 300)}`);
at = w.mark(ad);
await daily.locator('input[name=dailyHour]').fill('7:30');
await daily.locator('button.submit').click();
const r107 = (await daily.locator('p.refusal').allInnerTexts()).filter(Boolean).join();
await daily.locator('input[name=dailyHour]').fill('24');
await daily.locator('button.submit').click();
const r107b = (await daily.locator('p.refusal').allInnerTexts()).filter(Boolean).join();
ck(107, r107 === 'The hour must be a whole hour from 00:00 to 23:00, such as 07:00.' && r107b === r107 && w.since(ad, at).length === 0, r107);
const romeHour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).format(new Date());
await daily.locator('input[name=dailyHour]').fill(romeHour);
at = w.mark(ad);
await daily.locator('button.submit').click();
await daily.locator('p.saved').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
await ad.waitForTimeout(800);
const q108 = w.since(ad, at).map(w.short);
const v108 = await daily.locator('input[name=dailyHour]').inputValue();
const s108 = await daily.locator('p.saved').innerText();
await daily.locator('input[name=dailyHour]').press('End');
await daily.locator('input[name=dailyHour]').type('0'); await daily.locator('input[name=dailyHour]').press('Backspace');
ck(108, q108.length === 2 && q108[0] === `PUT /api/calendars/${w.ADA}/mail/settings 200` && q108[1] === `GET /api/calendars/${w.ADA}/mail/settings 200` && s108 === 'Daily e-mail saved.' && v108 === `${romeHour}:00` && ((await daily.locator('p.saved').isHidden()) || (await daily.locator('p.saved').innerText()) === ''), `${q108.join(' ; ')} | ${v108}`);

// 112
const naming = ad.locator('#settings form.naming');
at = w.mark(ad);
const v112 = await naming.locator('input[name=calendarName]').inputValue();
const btn112 = await naming.locator('button.submit').innerText();
await naming.locator('input[name=calendarName]').fill('');
await naming.locator('button.submit').click();
const r112 = (await naming.locator('p.refusal').allInnerTexts()).filter(Boolean).join();
const n112 = w.since(ad, at).length;
await naming.locator('input[name=calendarName]').fill('studio bruno');
at = w.mark(ad);
await naming.locator('button.submit').click();
await naming.locator('p.failure, p.refusal').filter({ hasText: /Another/ }).first().waitFor({ timeout: 15000 });
const f112 = (await naming.locator('p.failure, p.refusal').allInnerTexts()).filter(Boolean).join();
const q112 = w.since(ad, at).map(w.short);
await naming.locator('input[name=calendarName]').fill('Studio Ada');
ck(112, v112 === 'Studio Ada' && btn112 === 'Save name' && r112 === "A calendar's name has 1 to 60 characters, on one line." && n112 === 0 &&
  q112.join() === `PUT /api/calendars/${w.ADA} 409` && f112 === 'Another calendar has this name already. Choose another name.' && /Studio Ada/.test(await w.header(ad)), `${r112} | ${q112} | ${f112}`);

// 113
const users = ad.locator('#users');
at = w.mark(ad);
await w.nav(ad, 'Users');
await users.locator('ul li').first().waitFor();
await ad.waitForTimeout(600);
const q113 = w.since(ad, at).map(w.short);
const rows113 = (await users.locator('ul li').allInnerTexts()).map(one);
const fields113 = await users.locator('form input').count();
ck(113, fields113 === 1 && rows113.some((r) => /Alice Liddell/.test(r) && /accepted/.test(r) && /Remove/.test(r)) && rows113.some((r) => /Carla Fracci/.test(r)) && !rows113.some((r) => /admin@example/.test(r)) &&
  q113.join() === `GET /api/calendars/${w.ADA}/users 200`, `${rows113.join(' / ').slice(0, 300)} | ${q113}`);

// 114
const uf = users.locator('form').first();
at = w.mark(ad);
await uf.locator('input[name=email]').fill('not-an-address');
await uf.locator('button.submit').click();
const r114 = (await uf.locator('p.refusal').allInnerTexts()).filter(Boolean).join();
await uf.locator('input[name=email]').fill('not-an-address@example.co');
await uf.locator('input[name=email]').type('m');
const gone114 = (await uf.locator('p.refusal').allInnerTexts()).filter(Boolean).length === 0;
ck(114, r114 === 'An e-mail address, such as anna.rossi@example.com, of at most 254 characters.' && w.since(ad, at).length === 0 && gone114, r114);

// 115
await uf.locator('input[name=email]').fill('alice@example.com');
await uf.locator('button.submit').click();
const inv = users.locator('dialog.invite');
await inv.waitFor({ state: 'visible' });
await inv.locator('button.submit').click();
await inv.locator('p.failure, p.error').filter({ hasText: /./ }).first().waitFor({ timeout: 15000 });
const f115 = (await inv.locator('p.failure, p.error').allInnerTexts()).filter(Boolean).join();
const btns115 = (await inv.locator('button.back').isVisible()) && (await inv.locator('button.submit').isVisible());
const marked115 = await uf.locator('input[name=email]').getAttribute('aria-invalid');
await inv.locator('button.back').click();
ck(115, f115 === 'This address has already been invited to this calendar.' && btns115 && marked115 !== 'true', f115);

// 116, 117
await uf.locator('input[name=email]').fill(` Walk-${TAG}@Example.com `);
at = w.mark(ad);
await uf.locator('button.submit').click();
await inv.waitFor({ state: 'visible' });
const t116 = one(await inv.innerText());
const f116 = await ad.evaluate(() => document.activeElement?.className);
ck(116, /Send an invitation/.test(t116) && t116.includes(`An invitation will be sent to walk-${TAG}@example.com.`) && /back/.test(f116) &&
  // Nothing is sent: a late read of the screen's own list is not a sending.
  w.since(ad, at).map(w.short).filter((q) => !q.startsWith('GET ')).length === 0, `${t116} | focus ${f116}`);
await inv.locator('button.back').click();
const kept117 = await uf.locator('input[name=email]').inputValue();
await uf.locator('button.submit').click();
at = w.mark(ad);
await inv.locator('button.submit').click();
await inv.locator('button.done').waitFor({ state: 'visible', timeout: 15000 });
await ad.waitForTimeout(800);
const q117 = w.since(ad, at);
const post = q117.find((r) => r.m === 'POST');
const t117 = one(await inv.innerText());
const f117 = await ad.evaluate(() => document.activeElement?.className);
const backGone = !(await inv.locator('button.back').isVisible()) && !(await inv.locator('button.submit').isVisible());
const empty117 = (await uf.locator('input[name=email]').inputValue()) === '';
const row117 = one(await users.locator('ul li', { hasText: `walk-${TAG}@example.com` }).innerText());
const blue = await users.locator('ul li', { hasText: `walk-${TAG}@example.com` }).locator('.status').evaluate((e) => getComputedStyle(e).color);
ck(117, kept117.trim().toLowerCase() === `walk-${TAG}@example.com` && post?.s === 202 && t117.includes(`An invitation was sent to walk-${TAG}@example.com.`) && backGone && /done/.test(f117) && empty117 &&
  /invited/.test(row117) && /Send again/.test(row117) && /Remove/.test(row117), `${w.short(post ?? {})} | ${t117} | ${row117} | ${blue}`);
await inv.locator('button.done').click();

// 118
const code = w.lastCode();
const u = await w.person('u');
await w.signIn(u, `walk-${TAG}@example.com`, code);
await w.choosePassword(u, w.USER_PW);
await w.typeDetails(u, TAG);
await u.locator('#calendars .invitations').waitFor({ state: 'visible', timeout: 30000 });
const inv118 = one(await u.locator('#calendars .invitations').innerText());
await w.acceptAll(u);
const yours118 = one(await u.locator('#calendars .yours').innerText());
await w.signOut(u);
ck(118, /Studio Ada/.test(inv118) && /Studio Ada/.test(yours118), `${inv118} | ${yours118}`);

// 119
await w.nav(ad, 'Week'); await w.weekReady(ad); await w.nav(ad, 'Users');
const r119 = users.locator('ul li', { hasText: `walk-${TAG}@example.com` });
await r119.waitFor();
await ad.waitForTimeout(600);
const t119 = await r119.innerText();
const html = await ad.content();
ck(119, new RegExp(`Walk ${TAG}`).test(t119) && /Via di Prova 1\n00100 Roma/.test(t119) && /accepted/.test(t119) && !/Send again/.test(t119) && !html.includes(w.USER_PW) && !html.includes(code ?? '§'), one(t119));

// 120
await uf.locator('input[name=email]').fill(`walk-${TAG}-s@example.com`);
await uf.locator('button.submit').click();
await inv.locator('button.submit').click();
await inv.locator('button.done').waitFor({ state: 'visible', timeout: 15000 });
await inv.locator('button.done').click();
const rs = users.locator('ul li', { hasText: `walk-${TAG}-s@example.com` });
await rs.locator('button.ask-resend').click();
await inv.waitFor({ state: 'visible' });
const t120a = one(await inv.innerText());
await inv.locator('button.submit').click();
await inv.locator('p.failure, p.error').filter({ hasText: /./ }).first().waitFor({ timeout: 15000 });
const f120 = (await inv.locator('p.failure, p.error').allInnerTexts()).filter(Boolean).join();
await inv.locator('button.back').click();
const aliceResend = await users.locator('ul li', { hasText: 'Alice Liddell' }).locator('button.ask-resend').isVisible();
ck(120, t120a.includes(`walk-${TAG}-s@example.com`) && f120 === 'Something went wrong on the server. Please try again in a moment.' && !aliceResend, `${t120a} | ${f120}`);

// 121
const del = users.locator('dialog.delete');
await rs.locator('button.ask-remove').click();
await del.waitFor({ state: 'visible' });
const t121 = one(await del.innerText());
const f121 = await ad.evaluate(() => document.activeElement?.className);
at = w.mark(ad);
await del.locator('button.submit').click();
await del.waitFor({ state: 'hidden', timeout: 15000 });
await rs.waitFor({ state: 'detached', timeout: 15000 });
const q121 = w.since(ad, at).map(w.short);
ck(121, /Remove from the calendar/.test(t121) && t121.includes(`Withdraw the invitation of walk-${TAG}-s@example.com?`) && /keep/.test(f121) && /^DELETE \/api\/calendars\/0{26}\/users\/\S+ 204$/.test(q121[0] ?? ''), `${t121} | ${q121.join(' ; ')}`);

// 122
const ub = await w.bringIn(ad, 'b', { close: true });
await w.nav(ad, 'Week'); await w.weekReady(ad); await w.nextWeek(ad);
await w.slot(ad, 0, '09:00–10:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator("select[name=userId] option", { hasText: "Alice Liddell" }).waitFor({ state: "attached" });
const people122 = await bd.locator('select[name=userId] option').allInnerTexts();
await bd.locator('select[name=userId]').selectOption({ label: `Walk ${TAG}-b` });
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
await w.slot(ad, 2, '12:00–13:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('select[name=userId]').selectOption({ label: `Walk ${TAG}` });
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 }); await w.weekReady(ad);
ck(122, ['Alice Liddell', 'Carla Fracci', `Walk ${TAG}`, `Walk ${TAG}-b`].every((x) => people122.includes(x)) && (await w.appt(ad, 0, '09:00').filter({ hasText: `Walk ${TAG}-b` }).count()) === 1, people122.join(','));

// 123
await w.nav(ad, 'Users');
const rb = users.locator('ul li', { hasText: `walk-${TAG}-b@example.com` });
await rb.locator('button.ask-remove').click();
await del.waitFor({ state: 'visible' });
const t123 = one(await del.innerText());
const f123 = await ad.evaluate(() => document.activeElement?.className);
await ad.keyboard.press('Enter');
await del.waitFor({ state: 'hidden' });
const still123 = await rb.count();
await rb.locator('button.ask-remove').click();
await del.locator('button.submit').click();
await rb.waitFor({ state: 'detached', timeout: 15000 });
await w.nav(ad, 'Week'); await w.weekReady(ad);
const gone123 = (await w.appt(ad, 0, '09:00').filter({ hasText: `Walk ${TAG}-b` }).count()) === 0;
const u2 = await w.person('b2');
await w.signIn(u2, `walk-${TAG}-b@example.com`, w.USER_PW);
await u2.locator('#login form.sign-in p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e123 = await u2.locator('#login form.sign-in p.error').innerText();
await u2.context().close();
ck(123, t123.includes(`Remove Walk ${TAG}-b from this calendar? Their appointments still to come will be cancelled. This cannot be undone.`) && /keep/.test(f123) && still123 === 1 && gone123 &&
  e123 === 'The e-mail address or the password is not correct.', `${t123} | ${e123}`);

// 124
await w.nav(ad, 'Users');
await uf.locator('input[name=email]').fill(`walk-${TAG}-c@example.com`);
await uf.locator('button.submit').click();
await inv.locator('button.submit').click();
await inv.locator('button.done').waitFor({ state: 'visible', timeout: 15000 });
await inv.locator('button.done').click();
const rc = users.locator('ul li', { hasText: `walk-${TAG}-c@example.com` });
await rc.locator('button.ask-remove').click();
await ad.context().setOffline(true);
await del.locator('button.submit').click();
await del.locator('p.failure, p.error').filter({ hasText: /./ }).first().waitFor({ timeout: 15000 });
const f124 = (await del.locator('p.failure, p.error').allInnerTexts()).filter(Boolean).join();
const open124 = await del.isVisible();
await ad.context().setOffline(false);
await del.locator('button.submit').click();
await rc.waitFor({ state: 'detached', timeout: 15000 });
ck(124, f124.length > 0 && open124, f124);

// 125
await w.bringIn(ad, 'd', { close: true });
const ad2 = await w.person('admin2');
await w.signIn(ad2, 'admin'); await w.signedIn(ad2); await w.weekReady(ad2);
await w.nav(ad, 'Week'); await w.weekReady(ad); await w.nextWeek(ad);
await w.slot(ad, 3, '10:00–11:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('select[name=userId]').selectOption({ label: `Walk ${TAG}-d` });
await w.removeUser(ad2, `walk-${TAG}-d@example.com`);
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e125 = await bd.locator('p.error').innerText();
await bd.locator('button.close').click();
ck(125, e125 === 'This user no longer exists.', e125);

console.log('console errors (admin):', w.consoleErrors([ad], /Failed to load resource|script-src/).join(' || '));
await w.stop();
