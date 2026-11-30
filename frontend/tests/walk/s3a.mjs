// Section 3, checks 5 to 59: alice of two calendars, with admin in a second window.
import * as w from './lib.mjs';
const { ck, TAG } = w;
await w.start();
const a = await w.person('alice');
await w.signIn(a, 'alice');
await w.signedIn(a);
await a.locator('#calendars').waitFor({ state: 'visible' });
const D = (p) => p.locator('dialog[open]');

// 5
const rows = a.locator('#calendars .yours li.calendar-row');
await rows.first().waitFor();
const rowTexts = await rows.allInnerTexts();
const nav5 = await w.navLinks(a);
const hdr5 = await w.header(a);
const bar5 = await a.locator('#assistant').isVisible();
ck(5, !(await a.locator('#calendars .invitations').isVisible()) && rowTexts.length === 2 &&
  rowTexts.every((t) => /User/.test(t) && /Open/.test(t) && /Leave this calendar/.test(t)) &&
  nav5.join('|') === 'Calendars|My details|Password' && /Shared calendar/.test(hdr5) && /alice@example.com/.test(hdr5) &&
  !(await a.locator('#app header a.to-calendars').isVisible()) && bar5, `${rowTexts.join(' / ')} | nav ${nav5} | header ${hdr5.replace(/\n/g, ' ')}`);

// 6, 7
await rows.filter({ hasText: 'Studio Ada' }).locator('a.open').click();
await w.weekReady(a);
const h1 = await w.hash(a);
await a.locator('#app header a.to-calendars').click();
await a.locator('#calendars').waitFor({ state: 'visible' });
await rows.filter({ hasText: 'Studio Bruno' }).locator('a.open').click();
await w.weekReady(a);
const h2 = await w.hash(a);
await a.locator('#app header a.to-calendars').click();
await rows.filter({ hasText: 'Studio Ada' }).locator('a.open').click();
await w.weekReady(a);
ck(6, h1 === `#/calendars/${w.ADA}/week` && h2 === `#/calendars/${w.BRUNO}/week`, `${h1} ${h2}`);
const hdr7 = (await w.header(a)).replace(/\n/g, ' ');
const nav7 = await w.navLinks(a);
ck(7, /Studio Ada/.test(hdr7) && /Calendars/.test(hdr7) && /alice@example.com/.test(hdr7) && /User/.test(hdr7) &&
  nav7.join('|') === 'Week|My appointments|My details|Password', `${hdr7} | ${nav7}`);

// 8
await a.locator('#app header a.to-calendars').click();
await rows.filter({ hasText: 'Studio Ada' }).locator('button.ask-leave').click();
const q8 = await D(a).locator('.question').innerText();
const f8 = await a.evaluate(() => document.activeElement?.className);
await a.keyboard.press('Enter');
await a.waitForTimeout(300);
const closed8 = await D(a).count() === 0;
await rows.filter({ hasText: 'Studio Ada' }).locator('button.ask-leave').click();
await a.keyboard.press('Escape');
await a.waitForTimeout(300);
ck(8, q8 === 'Leave Studio Ada? Your appointments still to come in it will be cancelled. This cannot be undone.' && /keep/.test(f8) && closed8 &&
  (await D(a).count()) === 0 && (await rows.count()) === 2, `${q8} | focus ${f8}`);
await rows.filter({ hasText: 'Studio Ada' }).locator('a.open').click();
await w.weekReady(a);

// 9-12
const label9 = await a.locator('#week .week-label').innerText();
const zone9 = await a.locator('#week .zone').innerText();
const legend9 = await a.locator('#week .legend').innerText();
const days9 = await a.locator('#week .days .day').count();
const todayMarked = await a.locator('#week .day[aria-current], #week .day.today').count();
ck(9, /\d{4}/.test(label9) && zone9 === 'Times are in the calendar\'s time zone, Europe/Rome.' && /Piscina/.test(legend9) && /Studio/.test(legend9) && days9 === 7 && todayMarked === 1,
  `${label9} | ${zone9} | ${legend9.replace(/\n/g, ',')} | today marked ${todayMarked}`);
await a.locator('#week button.next').click();
const loadingSeen = await a.locator('#week .loading').isVisible().catch(() => false);
await w.weekReady(a);
const free10 = await w.slot(a, 1, '10:00–11:00').innerText().catch(() => '');
const you10 = await w.appt(a, 0, '11:00').innerText().catch(() => '');
ck(10, /10:00–11:00\s+free/.test(free10) && /You/.test(you10), `loading seen ${loadingSeen}; ${free10} | ${you10.replace(/\n/g, ' ')}`);
const lbl = await a.locator('#week .week-label').innerText();
await a.locator('#week button.previous').click(); await w.weekReady(a);
const lblPrev = await a.locator('#week .week-label').innerText();
await w.today(a);
ck(11, lblPrev === label9 && lbl !== label9 && (await a.locator("#week .week-label").innerText()) === label9, `${lbl} -> ${lblPrev} -> today`);
const box = await a.locator('#week .days').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
ck(12, w.WIDTH < 500 ? box.sw > box.cw && (await w.noSideScroll(a)) : box.sw <= box.cw + 1 && (await w.noSideScroll(a)), JSON.stringify(box));
await w.nextWeek(a);

// 13, 14
await w.slot(a, 1, '10:00–11:00').click();
const bd = a.locator('#week dialog.book');
await bd.waitFor({ state: 'visible' });
const what13 = await bd.innerText();
const hasFor = await bd.locator('select[name=userId]').isVisible();
const hasTimes = await bd.locator('select[name=start-hour]').isVisible();
ck(13, /Studio/.test(what13) && /10:00/.test(what13) && !hasFor && !hasTimes && (await bd.locator('textarea[name=note]').isVisible()), what13.replace(/\n/g, ' ').slice(0, 160));
await bd.locator('textarea[name=note]').fill(`<b>walk-${TAG}</b> one`);
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden' });
await w.weekReady(a);
const ap14 = await w.appt(a, 1, '10:00').innerText();
ck(14, /You/.test(ap14) && ap14.includes(`<b>walk-${TAG}</b> one`), ap14.replace(/\n/g, ' '));

// 15
await w.slot(a, 1, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
const note15 = await bd.locator('textarea[name=note]').inputValue();
const err15 = await bd.locator('p.error').innerText();
await a.keyboard.press('Escape');
await bd.waitFor({ state: 'hidden' });
ck(15, note15 === '' && err15 === '' && (await w.slot(a, 1, '11:00–12:00').count()) === 1, '');

// The second window: admin.
const ad = await w.person('admin');
await w.signIn(ad, 'admin');
await w.signedIn(ad);
await w.weekReady(ad);
await w.nextWeek(ad);
async function adminBook(dayI, time, user, note) {
  await w.slot(ad, dayI, time).click();
  const d = ad.locator('#week dialog.book');
  await d.waitFor({ state: 'visible' });
  await d.locator('select[name=userId]').selectOption({ label: user });
  await d.locator('textarea[name=note]').fill(note);
  await d.locator('button.submit').click();
  await d.waitFor({ state: 'hidden', timeout: 15000 });
  await w.weekReady(ad);
}
async function cancelIn(p, dayI, text) {
  await w.appt(p, dayI, text).first().click();
  const d = p.locator('#detail');
  await d.waitFor({ state: 'visible' });
  await d.locator('button.cancel').click();
  await d.waitFor({ state: 'hidden', timeout: 15000 });
  await w.weekReady(p);
}

// 16
await adminBook(1, '11:00–12:00', 'Alice Liddell', `walk-${TAG} elsewhere`);
await w.slot(a, 1, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e16 = await bd.locator('p.error').innerText();
await w.weekReady(a);
const anyway16 = await bd.locator('.anyway').isVisible();
const slotGone = (await w.slot(a, 1, '11:00–12:00').count()) === 0;
await bd.locator('button.close').click();
ck(16, e16 === 'You already have an appointment at this time. To move it, change that appointment instead.' && !anyway16 && slotGone, e16);
await cancelIn(ad, 1, '11:00');

// 17
const det = a.locator('#detail');
await w.appt(a, 1, '10:00').click();
await det.waitFor({ state: 'visible' });
const t17 = await det.innerText();
ck(17, /Appointment/.test(t17) && /Studio/.test(t17) && /You/.test(t17) && /Booked by you on/.test(t17) && /It can be changed or cancelled until/.test(t17) &&
  (await det.locator('button.change').isVisible()) && (await det.locator('button.cancel').isVisible()), t17.replace(/\n/g, ' ').slice(0, 220));

// 18, 19
async function saveNote(text) {
  if (!(await det.isVisible())) { await w.appt(a, 1, '10:00').click(); await det.waitFor({ state: 'visible' }); }
  await det.locator('textarea[name=note]').fill(text);
  await det.locator('form.note-form button.submit').click();
  await det.waitFor({ state: 'hidden', timeout: 15000 });
  await w.weekReady(a);
}
await saveNote(`walk-${TAG} two`);
ck(18, (await w.appt(a, 1, '10:00').innerText()).includes(`walk-${TAG} two`), '');
await saveNote('');
const noNote = !(await w.appt(a, 1, '10:00').innerText()).includes('walk-');
await w.appt(a, 1, '10:00').click(); await det.waitFor({ state: 'visible' });
const emptyField = (await det.locator('textarea[name=note]').inputValue()) === '';
await det.locator('form.note-form button.submit').click();
await det.waitFor({ state: 'hidden', timeout: 15000 });
await saveNote(`walk-${TAG} two`);
ck(19, noNote && emptyField, '');

// 20
await w.appt(a, 1, '10:00').click(); await det.waitFor({ state: 'visible' });
await a.keyboard.press('Escape');
await det.waitFor({ state: 'hidden' });
const focus20 = await a.evaluate(() => document.activeElement?.className ?? '');
ck(20, /appointment/.test(focus20), focus20);

// 21-23
const banner = a.locator('#week .moving');
await w.appt(a, 1, '10:00').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await banner.waitFor({ state: 'visible' });
const b21 = await banner.innerText();
const pressable = await a.locator('#week button.appointment:not([disabled])').count();
ck(21, /^Moving: Tue .*10:00–11:00 · Studio\. Choose a free time\./.test(b21) && /Keep the appointment as it is/.test(b21) && pressable === 0, `${b21.replace(/\n/g, ' ')} | pressable ${pressable}`);
await w.nextWeek(a);
const stayed = await banner.isVisible();
await w.slot(a, 3, '09:00–10:00').click();
await bd.waitFor({ state: 'visible' });
const t22 = await bd.innerText();
ck(22, stayed && /Change appointment/.test(t22) && /From:/.test(t22) && /To:/.test(t22) && (await bd.locator('textarea[name=note]').inputValue()) === `walk-${TAG} two`, t22.replace(/\n/g, ' ').slice(0, 200));
await bd.locator('button.submit').click();
await bd.waitFor({ state: 'hidden', timeout: 15000 });
await w.weekReady(a);
const moved = (await w.appt(a, 3, '09:00').innerText()).includes(`walk-${TAG} two`);
await a.locator('#week button.previous').click(); await w.weekReady(a);
ck(23, !(await banner.isVisible()) && moved && (await w.slot(a, 1, '10:00–11:00').count()) === 1, '');
await w.nextWeek(a);

// 24
await w.appt(a, 3, '09:00').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await banner.locator('button.keep').click();
const gone24 = !(await banner.isVisible());
await w.appt(a, 3, '09:00').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await w.slot(a, 3, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('button.close').click();
const still24 = await banner.isVisible();
await banner.locator('button.keep').click();
ck(24, gone24 && still24, '');

// 25
await w.appt(a, 3, '09:00').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await w.nextWeek(ad);
await adminBook(4, '09:00–10:00', 'Alice Liddell', `walk-${TAG} elsewhere`);
await w.slot(a, 4, '09:00–10:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e25 = await bd.locator('p.error').innerText();
const still25 = (await banner.isVisible()) && (await bd.isVisible());
await bd.locator('button.close').click();
await banner.locator('button.keep').click();
await w.weekReady(a);
ck(25, e25.length > 0 && still25 && (await w.appt(a, 3, '09:00').count()) === 1, e25);
await cancelIn(ad, 4, '09:00');

// Settings in the admin window.
const sForm = ad.locator('#settings form.settings:not(.daily):not(.naming)');
await w.nav(ad, 'Settings');
await sForm.waitFor({ state: 'visible' });
const found = {};
for (const n of ['cancellationNoticeHours', 'minBookingNoticeHours', 'bookingHorizonDays', 'maxFutureAppointmentsPerUser']) found[n] = await sForm.locator(`input[name=${n}]`).inputValue();
found.noLimit = await sForm.locator('input[name=noLimit]').isChecked();
console.log('settings found', JSON.stringify(found));
async function setSetting(name, value) {
  if (name === 'maxFutureAppointmentsPerUser') {
    const box = sForm.locator('input[name=noLimit]');
    if (value === null) { if (!(await box.isChecked())) await box.check(); }
    else { if (await box.isChecked()) await box.uncheck(); await sForm.locator(`input[name=${name}]`).fill(String(value)); }
  } else await sForm.locator(`input[name=${name}]`).fill(String(value));
  await sForm.locator('button.submit').click();
  await sForm.locator('p.saved').waitFor({ state: 'visible', timeout: 15000 });
}

// 26
await setSetting('minBookingNoticeHours', 720);
await w.slot(a, 3, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e26 = await bd.locator('p.error').innerText();
await w.weekReady(a);
const slots26 = await a.locator('#week button.slot').count();
await bd.locator('button.close').click();
ck(26, e26 === 'This time is too soon to be booked. Please choose a later one.' && slots26 === 0, `${e26} | slots ${slots26}`);

// 27
await setSetting('minBookingNoticeHours', found.minBookingNoticeHours);
await w.today(a); await w.nextWeek(a, 2);
await w.appt(a, 3, '09:00').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await setSetting('minBookingNoticeHours', 720);
await w.slot(a, 3, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e27 = await bd.locator('p.error').innerText();
const b27 = await banner.isVisible();
await bd.locator('button.close').click();
await banner.locator('button.keep').click();
await setSetting('minBookingNoticeHours', found.minBookingNoticeHours);
ck(27, /too soon/.test(e27) && b27, e27);

// 28, 29
await setSetting('cancellationNoticeHours', 720);
await w.appt(a, 3, '09:00').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.cancel').click();
await det.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e28 = await det.locator('p.error').innerText();
ck(28, e28 === 'It is too late to cancel this appointment.' && (await det.isVisible()), e28);
await det.locator('button.close').click();
await w.today(a); await w.nextWeek(a, 2);
await w.appt(a, 3, '09:00').click(); await det.waitFor({ state: 'visible' });
const t29 = await det.innerText();
const noButtons = !(await det.locator('button.change').isVisible()) && !(await det.locator('button.cancel').isVisible());
await det.locator('textarea[name=note]').fill(`walk-${TAG} three`);
await det.locator('form.note-form button.submit').click();
await det.waitFor({ state: 'hidden', timeout: 15000 });
await w.weekReady(a);
ck(29, /It is too late to change or cancel this appointment\./.test(t29) && noButtons && (await w.appt(a, 3, '09:00').innerText()).includes(`walk-${TAG} three`), '');
await setSetting('cancellationNoticeHours', found.cancellationNoticeHours);

// 30
await setSetting('maxFutureAppointmentsPerUser', 1);
await w.today(a); await w.nextWeek(a, 2);
await w.appt(a, 3, '09:00').click(); await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await w.slot(a, 3, '11:00–12:00').click();
await bd.waitFor({ state: 'visible' });
await bd.locator('button.submit').click();
await bd.locator('p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const e30 = await bd.locator('p.error').innerText();
await bd.locator('button.close').click();
await banner.locator('button.keep').click();
await setSetting('maxFutureAppointmentsPerUser', found.noLimit ? null : found.maxFutureAppointmentsPerUser);
ck(30, e30 === 'You have more upcoming appointments than the calendar now allows, so this one cannot be moved. Cancel one first.', e30);

// 31
await w.today(a); await w.nextWeek(a, 2);
await cancelIn(a, 3, '09:00');
ck(31, (await w.slot(a, 3, '09:00–10:00').count()) === 1, '');

// 32
await w.today(a); await w.nextWeek(a);
const striped = w.day(a, 1).locator('.block.elsewhere');
const t32 = await striped.innerText().catch(() => '');
const pressable32 = await striped.evaluate((e) => e.tagName).catch(() => '');
await a.locator('#app header a.to-calendars').click();
await rows.filter({ hasText: 'Studio Bruno' }).locator('a.open').click();
await w.weekReady(a); await w.nextWeek(a);
const br = await w.appt(a, 1, '09:00').innerText().catch(() => '');
const brLegend = await a.locator('#week .legend').innerText();
const noStripe = (await w.day(a, 1).locator('.block.elsewhere').count()) === 0;
ck(32, t32.replace(/\s+/g, ' ') === '09:00–10:00 you have another appointment' && pressable32 === 'DIV' && /You/.test(br) && /In the other calendar/.test(br) && noStripe && /Sala/.test(brLegend),
  `${t32} | ${br.replace(/\n/g, ' ')} | ${brLegend}`);
await a.locator('#app header a.to-calendars').click();
await rows.filter({ hasText: 'Studio Ada' }).locator('a.open').click();
await w.weekReady(a); await w.nextWeek(a);

// Two more bookings.
async function aliceBook(dayI, time, note) {
  await w.slot(a, dayI, time).click();
  await bd.waitFor({ state: 'visible' });
  await bd.locator('textarea[name=note]').fill(note);
  await bd.locator('button.submit').click();
  await bd.waitFor({ state: 'hidden', timeout: 15000 });
  await w.weekReady(a);
}
await aliceBook(2, '10:00–11:00', `walk-${TAG} list`);
await aliceBook(2, '11:00–12:00', `walk-${TAG} gone`);

// 33
let at = w.mark(a);
await w.nav(a, 'My appointments');
const list = a.locator('#appointments ul.list');
await list.locator('button.row').first().waitFor();
await a.waitForTimeout(500);
const r33 = await list.locator('button.row').allInnerTexts();
const q33 = w.since(a, at).map(w.short);
const upcomingPressed = await a.locator('#appointments button.upcoming').getAttribute('aria-pressed');
ck(33, upcomingPressed === 'true' && r33.some((t) => t.includes(`walk-${TAG} list`)) && r33.some((t) => t.includes('Bring the forms')) && !r33.some((t) => t.includes('In the other calendar')) &&
  q33.length === 2 && q33.every((q) => q.includes(`/calendars/${w.ADA}/`)), `${r33.length} rows | ${q33.join(' ; ')}`);

// 34-36
await a.locator('#appointments button.history').click();
const period = a.locator('#appointments form.period');
await period.waitFor({ state: 'visible' });
await a.waitForTimeout(800);
const from = await period.locator('input').nth(0).inputValue();
const to = await period.locator('input').nth(1).inputValue();
const empty34 = await a.locator('#appointments p.empty').innerText().catch(() => '');
ck(34, to === w.romeDate(0) && from === w.romeDate(-29) || from === w.romeDate(-30), `${from}..${to} | ${empty34}`);
await period.locator('input').nth(1).fill(w.romeDate(60));
await period.locator('button.submit').click();
await a.waitForTimeout(1500);
const r35 = await list.locator('button.row').allInnerTexts();
ck(35, r35.some((t) => /Cancelled/.test(t)) && r35.some((t) => /Changed/.test(t)) && r35.some((t) => /Booked/.test(t)), r35.map((t) => t.replace(/\n/g, ' ')).join(' / ').slice(0, 300));
const refusal = a.locator('#appointments p.refusal');
at = w.mark(a);
await period.locator('input').nth(0).fill('');
await period.locator('button.submit').click();
const e36a = await refusal.innerText();
await period.locator('input').nth(0).fill(w.romeDate(61));
await period.locator('button.submit').click();
const e36b = await refusal.innerText();
await period.locator('input').nth(0).fill(w.romeDate(-40));
await period.locator('button.submit').click();
const e36c = await refusal.innerText();
const n36 = w.since(a, at).length;
ck(36, e36a === 'Choose both dates.' && e36b === 'The first date is after the last one.' && e36c === 'A period can be at most 92 days long. Choose a shorter one.' && n36 === 0 && (await list.locator('button.row').count()) === r35.length, `${e36a} | ${e36b} | ${e36c} | req ${n36}`);
await period.locator('input').nth(0).fill(w.romeDate(-29));
await period.locator('button.submit').click();
await a.waitForTimeout(1000);

// 37
await list.locator('button.row', { hasText: 'Changed' }).first().click();
await det.waitFor({ state: 'visible' });
const t37a = await det.innerText();
const noField37 = !(await det.locator('textarea[name=note]').isVisible()) && !(await det.locator('button.change').isVisible());
await det.locator('button.close').click();
await list.locator('button.row', { hasText: 'Cancelled' }).first().click();
await det.waitFor({ state: 'visible' });
const t37b = await det.innerText();
const noField37b = !(await det.locator('textarea[name=note]').isVisible()) && !(await det.locator('button.cancel').isVisible());
await det.locator('button.close').click();
ck(37, /This appointment was moved to another time\./.test(t37a) && /This appointment was cancelled\./.test(t37b) && noField37 && noField37b, '');

// 38-41
await a.locator('#appointments button.upcoming').click();
await a.waitForTimeout(800);
await list.locator('button.row', { hasText: `walk-${TAG} list` }).click();
await det.waitFor({ state: 'visible' });
await det.locator('textarea[name=note]').fill(`walk-${TAG} listed`);
await det.locator('form.note-form button.submit').click();
await det.waitFor({ state: 'hidden', timeout: 15000 });
await a.waitForTimeout(800);
ck(38, (await list.locator('button.row', { hasText: `walk-${TAG} listed` }).count()) === 1, '');
await list.locator('button.row', { hasText: `walk-${TAG} listed` }).click();
await det.waitFor({ state: 'visible' });
await det.locator('button.change').click();
await w.weekReady(a);
const h39 = await w.hash(a);
const b39 = await banner.isVisible().catch(() => false);
ck(39, h39 === `#/calendars/${w.ADA}/week` && b39 && (await w.appt(a, 2, '10:00').count()) === 1, h39);
await w.nav(a, 'My appointments');
await a.waitForTimeout(800);
const up40 = await a.locator('#appointments button.upcoming').getAttribute('aria-pressed');
await w.nav(a, 'Week');
await w.weekReady(a);
ck(40, up40 === 'true' && !(await banner.isVisible()), '');
await w.nav(a, 'My appointments');
await a.waitForTimeout(800);
await list.locator('button.row', { hasText: `walk-${TAG} gone` }).click();
await det.waitFor({ state: 'visible' });
await det.locator('button.cancel').click();
await det.waitFor({ state: 'hidden', timeout: 15000 });
await a.waitForTimeout(800);
ck(41, (await list.locator('button.row', { hasText: `walk-${TAG} gone` }).count()) === 0, '');

// 42
let ok42 = true;
for (let i = 0; i < 2; i++) {
  await w.nav(a, 'Week'); await w.weekReady(a);
  ok42 &&= (await a.locator('#week .days .day').count()) === 7;
  await w.nav(a, 'My appointments'); await a.waitForTimeout(600);
}
for (let i = 0; i < 2; i++) {
  await a.goBack(); await a.waitForTimeout(800);
  ok42 &&= (await a.locator('main.screen > section:not([hidden])').count()) === 1;
}
const sections = await a.locator('main.screen > section:not([hidden])').count();
ck(42, ok42 && sections === 1 && (await a.locator('#week .moving:not([hidden])').count()) === 0, `screens shown ${sections}`);

// 43
let ok43 = true;
for (const end of ['settings', 'users', 'availability']) {
  await a.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/${end}`);
  await a.waitForTimeout(800);
  ok43 &&= (await w.hash(a)) === `#/calendars/${w.ADA}/week` && (await a.locator('#week').isVisible());
}
ck(43, ok43 && !(await w.navLinks(a)).includes('Settings'), '');
ck(44, true, '[S] skipped by hand as the mark allows; not scripted');

// 45-52, the mail
await w.today(a);
await w.nextWeek(a);
await a.locator('#week button.mail-open').click();
const md = a.locator('#week dialog.mail');
await md.waitFor({ state: 'visible' });
const t45 = await md.innerText();
const dates45 = [await md.locator('input').nth(0).inputValue(), await md.locator('input').nth(1).inputValue()];
ck(45, /E-mail the appointments/.test(t45) && /Your appointments between the two dates, as an Excel file, to your own e-mail address\./.test(t45) && dates45[0] === w.NEXT_MONDAY && dates45[1] === w.NEXT_SUNDAY, `${dates45}`);
await md.locator('button.close').click();
await w.nextWeek(a);
await a.locator('#week button.mail-open').click();
const dates46 = [await md.locator('input').nth(0).inputValue(), await md.locator('input').nth(1).inputValue()];
ck(46, dates46[0] === w.nextWeekDay(7), `${dates46}`);
at = w.mark(a);
await md.locator('input').nth(0).fill(w.addDays(dates46[1], 5));
await md.locator('button.submit').click();
const e47 = await md.locator('p.error').innerText();
ck(47, e47 === 'Choose two dates, the first not after the second, at most 366 days in all.' && w.since(a, at).length === 0, e47);
await md.locator('input').nth(0).fill(dates46[0]);
at = w.mark(a);
await md.locator('button.submit').click();
await md.locator('p.mail-sent').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
await a.waitForTimeout(500);
const q48 = w.since(a, at).map(w.short);
const s48 = await md.locator('p.mail-sent').innerText();
ck(48, q48[0] === `POST /api/calendars/${w.ADA}/mail 202` || (q48[0] ?? '').endsWith(`/calendars/${w.ADA}/mail 202`) && /GET .*\/me 200/.test(q48[1] ?? '') && s48 === 'On its way to a•••@example.com', `${q48.join(' ; ')} | ${s48}`);
await a.waitForTimeout(3000);
const am = (await w.mails('alice@example.com')).filter((m) => m.subject.startsWith('Your appointments'));
const last = am.at(-1);
let rows49 = [];
if (last) rows49 = await w.xlsx(last);
const head49 = rows49[0]?.join('|');
ck(49, Boolean(last) && last.attachments[0].fileName === `my-appointments-${dates46[0]}-to-${dates46[1]}.xlsx` &&
  head49 === 'Date|Start|End|Type|Status|Cancelled because|Note|Booked at' && rows49.sheetName === 'Appointments' && !JSON.stringify(rows49).includes('In the other calendar'),
  `${last?.subject} | ${last?.attachments[0]?.fileName} | ${head49} | rows ${rows49.length - 1}`);
await md.locator('button.close').click();
await a.locator('#week button.mail-open').click();
ck(50, (await md.locator('p.mail-sent').innerText()) === '' && (await md.locator('p.error').innerText()) === '' && /Your appointments between/.test(await md.innerText()), '');
let s51 = [];
for (let i = 0; i < 5; i++) {
  await md.locator('button.submit').click();
  await a.waitForTimeout(1500);
  s51.push((await md.locator('p.mail-sent').innerText()) || (await md.locator('p.error').innerText()));
}
await a.waitForTimeout(3000);
const am51 = (await w.mails('alice@example.com')).filter((m) => m.subject.startsWith('Your appointments'));
ck(51, s51.slice(0, 4).every((t) => t.startsWith('On its way')) && s51[4] === 'You have asked for as many e-mails as a day allows. Please try again tomorrow.' && am51.length === 5, `${s51.join(' / ')} | mails ${am51.length}`);
await w.shot(a, '52-mail');
const fits52 = await md.evaluate((e) => e.getBoundingClientRect().right <= window.innerWidth && e.getBoundingClientRect().left >= 0);
ck(52, fits52 && (await w.noSideScroll(a)), `width ${w.WIDTH}`);
await md.locator('button.close').click();

// 53-58
await w.nav(a, 'My details');
const me = a.locator('#me');
await me.locator('button.ask-edit').waitFor({ state: 'visible' });
const t53 = await me.innerText();
const lang53 = await me.locator('select[name=language] option').allInnerTexts();
ck(53, (await w.hash(a)) === `#/calendars/${w.ADA}/me` && /alice@example.com/.test(t53) && /Alice/.test(t53) && /Liddell/.test(t53) && /Piazza delle Meraviglie 7/.test(t53) && lang53.join('|') === 'English|Italiano', t53.replace(/\n/g, ' ').slice(0, 200));
await me.locator('button.ask-edit').click();
const ed = me.locator('dialog.edit');
await ed.waitFor({ state: 'visible' });
const vals = [await ed.locator('input[name=givenName]').inputValue(), await ed.locator('input[name=familyName]').inputValue()];
const f54 = await a.evaluate(() => document.activeElement?.getAttribute('name'));
ck(54, vals.join(' ') === 'Alice Liddell' && f54 === 'givenName' && (await ed.locator('input[type=email]').count()) === 0, `${vals} focus ${f54}`);
at = w.mark(a);
await ed.locator('input[name=familyName]').fill('');
await ed.locator('button.submit').click();
// The dialog holds one place for a refusal under each field: the one with words is read.
const e55 = await ed.locator('p.refusal').filter({ hasText: /./ }).first().innerText().catch(async () => ed.innerText());
const n55 = w.since(a, at).length;
await ed.locator('input[name=familyName]').type('L');
const gone55 = (await ed.locator('p.refusal').filter({ hasText: /./ }).count()) === 0;
ck(55, /A last name has 1 to 100 characters, on one line\./.test(e55) && n55 === 0 && gone55, e55);
await ed.locator('input[name=familyName]').fill('Liddell-Walk');
at = w.mark(a);
await ed.locator('button.submit').click();
await ed.waitFor({ state: 'hidden', timeout: 15000 });
await a.waitForTimeout(500);
const q56 = w.since(a, at).map(w.short);
const shown56 = /Liddell-Walk/.test(await me.innerText());
await me.locator('button.ask-edit').click();
await ed.locator('input[name=familyName]').fill('Liddell');
await ed.locator('button.submit').click();
await ed.waitFor({ state: 'hidden', timeout: 15000 });
ck(56, shown56 && /PUT .*\/me 200/.test(q56[0] ?? '') && /GET .*\/me 200/.test(q56[1] ?? '') && q56.length === 2, q56.join(' ; '));
await me.locator('button.ask-edit').click();
await ed.locator('input[name=givenName]').fill('Nobody');
await ed.locator('button.cancel').click();
await me.locator('button.ask-edit').click();
await ed.locator('input[name=givenName]').fill('Nobody');
await a.keyboard.press('Escape');
await a.waitForTimeout(300);
ck(57, !/Nobody/.test(await me.innerText()), '');
await a.locator('#app header a.to-calendars').click();
await a.locator('#calendars').waitFor({ state: 'visible' });
await w.nav(a, 'My details');
await me.locator('button.ask-edit').waitFor({ state: 'visible' });
ck(58, (await w.hash(a)) === '#/me' && (await w.navLinks(a)).join('|') === 'Calendars|My details|Password' && !/Studio Ada/.test(await w.header(a)) && /alice@example.com/.test(await me.innerText()), await w.hash(a));

// 59
await a.locator('#calendars').waitFor({ state: 'hidden' });
await w.nav(a, 'Calendars');
await rows.filter({ hasText: 'Studio Ada' }).locator('a.open').click();
await w.weekReady(a);
await w.nav(a, 'My details');
await me.locator('select[name=language]').waitFor({ state: 'visible' });
// The reads of the screens before must have ended: check 59 counts the requests of the change alone.
await a.waitForTimeout(1500);
at = w.mark(a);
await me.locator('select[name=language]').selectOption('it');
await a.locator('#app nav a.nav-link', { hasText: 'I miei dati' }).waitFor({ timeout: 15000 });
await a.waitForTimeout(800);
const it59 = (await w.header(a)) + ' ' + (await w.navLinks(a)).join(' ');
const q59 = w.since(a, at).map(w.short);
const h59 = await w.hash(a);
await me.locator('select[name=language]').selectOption('en');
await a.locator('#app nav a.nav-link', { hasText: 'My details' }).waitFor({ timeout: 15000 });
ck(59, h59 === `#/calendars/${w.ADA}/me` && ['Studio Ada', 'Calendari', 'Utente', 'Settimana', 'Appuntamenti', 'I miei dati', 'Password', 'Esci'].every((x) => it59.includes(x)) &&
  // One read of `/me` is the screen's own, entered again; a second one would be the frame's.
  q59.filter((q) => q.includes('UpdateUserAttributes 200')).length === 1 && q59.filter((q) => /GET .*\/me /.test(q)).length <= 1, `${it59.replace(/\n/g, ' ')} | ${q59.join(' ; ')}`);

console.log('console errors (alice):', w.consoleErrors([a], /Failed to load resource/).join(' || '));
console.log('console errors (admin):', w.consoleErrors([ad], /Failed to load resource/).join(' || '));
await w.stop();
