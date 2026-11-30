// Sections 4.8 to 4.10 but 202, checks 193 to 201.
import * as w from './lib.mjs';
const { ck, TAG, one, vtexts } = w;
await w.start();
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await w.weekReady(ad);
const settle = (p = ad) => p.waitForTimeout(900);
const panel = ad.locator('#assistant');
const field = panel.locator('input[name=message]');
const prop = panel.locator('.proposal');
const msgs = () => panel.locator('ol.messages li').allInnerTexts();
async function say(text) {
  const before = await panel.locator('p.remaining').innerText().catch(() => '');
  await field.fill(text);
  await field.press('Enter');
  await ad.waitForFunction((b) => (document.querySelector('#assistant p.remaining')?.textContent ?? '') !== b, before, { timeout: 30000 });
  await ad.waitForFunction(() => !document.querySelector('#assistant p.progress')?.textContent, null, { timeout: 30000 }).catch(() => {});
  await ad.waitForTimeout(1200);
}
const adminMails = async () => (await w.mails('admin@example.com')).filter((m) => /^Calendar "Studio Ada", /.test(m.subject));

// 193
await w.today(ad);
const md = ad.locator('#week dialog.mail');
await ad.locator('#week button.mail-open').click();
await md.waitFor({ state: 'visible' });
const t193 = one(await md.innerText());
const dates = [await md.locator('input').nth(0).inputValue(), await md.locator('input').nth(1).inputValue()];
const before193 = (await adminMails()).length;
await md.locator('button.submit').click();
await md.locator('p.mail-sent').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const s193 = await md.locator('p.mail-sent').innerText();
await md.locator('button.close').click();
ck(193, t193.includes('The whole calendar between the two dates, as an Excel file, to your own e-mail address.') && s193 === 'On its way to a•••@example.com', s193);

// 194
await ad.waitForTimeout(4000);
const m194 = (await adminMails()).at(-1);
const rows194 = m194 ? await w.xlsx(m194) : [];
const head = rows194[0] ?? [];
ck(194, (await adminMails()).length === before193 + 1 && m194.attachments[0].fileName === `calendar-${dates[0]}-to-${dates[1]}.xlsx` && head.join('|').startsWith('Date|Start|End|Type|E-mail|First name|Last name') &&
  rows194.slice(1).some((r) => r.includes('alice@example.com')) && !JSON.stringify(rows194).includes('Sala'), `${m194?.subject} | ${m194?.attachments[0].fileName} | ${head.join('|')} | rows ${rows194.length - 1}`);

// 195
await field.focus(); await settle();
const n195 = (await adminMails()).length;
await field.fill('fake: e-mail me my appointments of the mail journey');
await field.press('Enter');
let progress = '';
for (let i = 0; i < 30 && !progress; i++) { progress = await panel.locator('p.progress').innerText().catch(() => ''); await ad.waitForTimeout(50); }
await prop.locator('button.confirm').waitFor({ state: 'visible', timeout: 30000 });
const t195 = one(await prop.innerText());
const wd = (o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', weekday: 'long' }).format(new Date(Date.now() + o * 86400000));
const panelText = await panel.innerText();
ck(195, /Make this change\?/.test(t195) && t195.includes('In the calendar "Studio Ada": Send the calendar from ') && t195.includes(wd(7)) && t195.includes(wd(13)) && /to a•••@example\.com\./.test(t195) &&
  !panelText.includes('admin@example.com') && (await adminMails()).length === n195, `progress "${progress}" | ${t195}`);

// 196
let at = w.mark(ad);
await prop.locator('button.confirm').click();
await prop.locator('button.confirm').waitFor({ state: 'hidden', timeout: 30000 });
await ad.waitForTimeout(5000);
const q196 = w.since(ad, at).map(w.short).filter((q) => /confirm/.test(q));
const done = one(await prop.innerText());
const last196 = (await msgs()).at(-1) ?? '';
const m196 = (await adminMails()).at(-1);
ck(196, q196.length === 1 && /confirm 200$/.test(q196[0]) && /Done/.test(done) && /on its way/i.test(last196) && !last196.includes('@example') && (await adminMails()).length === n195 + 1 &&
  m196.attachments[0].fileName === `calendar-${w.romeDate(7)}-to-${w.romeDate(13)}.xlsx`, `${q196} | ${last196.slice(0, 120)} | ${m196?.attachments[0].fileName}`);

// 197
await say('fake: e-mail me my appointments of the mail journey');
await prop.locator('button.decline').click();
await ad.waitForTimeout(3000);
ck(197, ((await msgs()).at(-1) ?? '').includes('Nothing was changed.') && (await adminMails()).length === n195 + 1, '');

// 198 at this width
const fits = await prop.evaluate((e) => e.scrollWidth <= e.clientWidth + 1).catch(() => true);
ck(`198@${w.WIDTH}`, fits && (await w.noSideScroll(ad)), '');
await panel.locator('button.end').click();

// 199
let bars = true;
for (const s of ['Settings', 'Users', 'Availability', 'Week']) { await w.nav(ad, s); await settle(); bars &&= await panel.isVisible(); }
await w.nav(ad, 'Settings'); await settle();
const sForm = ad.locator('#settings form.settings:not(.daily):not(.naming)');
const horizon = await sForm.locator('input[name=bookingHorizonDays]').inputValue();
await say('fake: set the booking horizon of the settings journey');
const t199 = one(await prop.innerText());
await prop.locator('button.confirm').click();
await prop.locator('button.confirm').waitFor({ state: 'hidden', timeout: 30000 });
await ad.waitForTimeout(2500);
const shown199 = await sForm.locator('input[name=bookingHorizonDays]').inputValue();
await panel.locator('button.end').click();
await panel.locator('button.collapse').click();
await sForm.locator('input[name=bookingHorizonDays]').fill(horizon);
await sForm.locator('button.submit').click();
await sForm.locator('p.saved').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
ck(199, bars && t199.includes(`In the calendar "Studio Ada": Change the settings. Booking horizon: from ${horizon} days to 57 days.`) && shown199 === '57' && await sForm.locator('p.saved').isVisible(), `${t199} | ${shown199}`);

// 200
await w.removeUser(ad, `walk-${TAG}-a@example.com`);
const EARLY = `walk-${TAG} early`;
async function clearEarly(p, days) {
  await w.nav(p, 'Availability'); await settle(p);
  const od = p.locator('#availability section.one-date');
  for (const d of days) {
    await od.locator('form.choose input[name=date]').fill(w.romeDate(d));
    await od.locator('form.choose button.submit').click(); await settle(p);
    while (await od.locator('ul.extra-rows li').count()) {
      await od.locator('ul.extra-rows li').first().locator('button.ask-delete').click();
      await p.locator('#availability dialog.delete button.submit').click();
      await p.locator('#availability dialog.delete').waitFor({ state: 'hidden', timeout: 15000 }); await settle(p);
    }
  }
  const row = p.locator('#availability section.types ul.list li').filter({ has: p.locator('.name', { hasText: new RegExp(`^${EARLY}$`) }) });
  await row.locator('button.ask-delete').click();
  await p.locator('#availability dialog.delete button.submit').click();
  await row.waitFor({ state: 'detached', timeout: 15000 });
  return (await p.locator('#availability section.types ul.list .name').allInnerTexts()).join(',') + ' / ' + (await p.locator('#availability .groups li').count());
}
const adaLeft = await clearEarly(ad, [25, 26, 27]);
const br = await w.person('bruno');
await w.signIn(br, 'bruno'); await w.signedIn(br); await w.weekReady(br);
const brLeft = await clearEarly(br, [13]);
await w.nav(ad, 'Settings'); await settle();
const now = {};
for (const n of ['cancellationNoticeHours', 'minBookingNoticeHours', 'bookingHorizonDays']) now[n] = await sForm.locator(`input[name=${n}]`).inputValue();
now.noLimit = await sForm.locator('input[name=noLimit]').isChecked();
const errs = [...ad.logs, ...br.logs].filter((l) => /^(error|pageerror)/.test(l)).filter((l) => !/script-src|status of 409/.test(l));
ck(200, adaLeft === 'Piscina,Studio / 8' && brLeft.startsWith('Sala') && JSON.stringify(now) === '{"cancellationNoticeHours":"24","minBookingNoticeHours":"0","bookingHorizonDays":"56","noLimit":true}' && errs.length === 0,
  `${adaLeft} | ${brLeft} | ${JSON.stringify(now)} | ${errs.join(' || ')}`);

// 201
await w.nav(ad, 'My details');
const me = ad.locator('#me');
await me.locator('button.ask-edit').waitFor({ state: 'visible' }); await settle();
const t201 = one(await me.innerText());
const ed = me.locator('dialog.edit');
await me.locator('button.ask-edit').click();
await ed.locator('input[name=familyName]').fill('Lovelace-Walk');
at = w.mark(ad);
await ed.locator('button.submit').click();
await ed.waitFor({ state: 'hidden', timeout: 15000 }); await settle();
const q201 = w.since(ad, at).map(w.short);
const shown201 = /Lovelace-Walk/.test(await me.innerText());
await me.locator('button.ask-edit').click();
await ed.locator('input[name=familyName]').fill('Lovelace');
await ed.locator('button.submit').click();
await ed.waitFor({ state: 'hidden', timeout: 15000 });
ck(201, /admin@example.com/.test(t201) && /Ada/.test(t201) && /Lovelace/.test(t201) && /Edit/.test(t201) && /Language/.test(t201) && shown201 && /PUT .*\/me 200/.test(q201[0] ?? ''), t201.slice(0, 200));
await w.stop();
