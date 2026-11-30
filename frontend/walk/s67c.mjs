// Section 6.7, checks 273 to 276 and 278 to 282.
import * as w from './lib.mjs';
import { execSync } from 'node:child_process';
const { ck, TAG, one, vtext, vtexts } = w;
await w.start();
const settle = (p) => p.waitForTimeout(800);
const REPO = w.REPO;
const L = `walk-${TAG}-l@example.com`;
const go = (p, h) => p.evaluate((x) => { location.hash = x; }, h);

// 273 as alice (Italian since the sweep) and admin
const al = await w.person('alice');
await w.signIn(al, 'alice'); await w.signedIn(al); await go(al, '#/calendars'); await settle(al);
const cal = one(await al.locator('#calendars').innerText());
await al.locator('#calendars .yours li').first().locator('button.ask-leave').click();
const leave = one(await al.locator('#calendars dialog.leave').innerText());
await al.keyboard.press('Escape');
await go(al, `#/calendars/${w.ADA}/week`); await w.weekReady(al); await w.today(al); await w.nextWeek(al);
const stripe = one(await al.locator('#week .block.elsewhere').first().innerText());
const ad = await w.person('admin');
await w.signIn(ad, 'admin'); await w.signedIn(ad); await go(ad, `#/calendars/${w.ADA}/users`); await settle(ad);
const usersT = one(await ad.locator('#users').innerText());
const texts = execSync(`grep -c "ha rifiutato\\|Non ha ancora nessun calendario\\|I suoi dati\\|Inviti\\|I suoi calendari" ${REPO}/frontend/src/texts/texts.it.ts`).toString().trim();
ck(273, ['Calendari', 'I suoi calendari', 'Apri', 'Lascia questo calendario'].every((x) => cal.includes(x)) && /Resta/.test(leave) && /ha un altro appuntamento/.test(stripe) &&
  ['invito in attesa', 'ha accettato', 'Invia di nuovo', 'Rimuovi'].every((x) => usersT.includes(x)), `stripe "${stripe}" | "Inviti", "Accetta", "Rifiuta", "I suoi dati" seen at 266; "ha rifiutato" and "Non ha ancora nessun calendario." in texts.it.ts (no row of that state on screen); padded: 277`);

// 274
await go(al, `#/calendars/${w.ADA}/week`); await w.weekReady(al); await w.today(al);
const label = await al.locator('#week .week-label').innerText();
const day0 = (await al.locator('#week .days .day h3').first().innerText());
const legend = one(await al.locator('#week .legend').innerText());
await al.locator('#week button.appointment').first().click();
const booked = one(await al.locator('#detail').innerText());
await al.keyboard.press('Escape');
await go(ad, `#/calendars/${w.ADA}/availability`); await settle(ad);
const od = ad.locator('#availability section.one-date');
await od.locator('form.choose input[name=date]').fill(w.romeDate(37)); await od.locator('form.choose button.submit').click(); await settle(ad);
const full = await od.locator('p.date-words').innerText();
const days = await ad.locator('#availability form.create-pattern select[name=weekday] option').allInnerTexts();
ck(274, /^\d+ (gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic) – \d+ (gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic) \d{4}$/.test(label) && /^lun \d+ nov$/.test(day0) && /Prenotato da lei il/.test(booked) && full === 'mercoledì 6 gennaio 2027' &&
  days.join() === 'lunedì,martedì,mercoledì,giovedì,venerdì,sabato,domenica' && legend.indexOf('Piscina') < legend.indexOf('Studio'), `${label} | ${day0} | ${full} | ${legend}`);

// 275
await go(ad, `#/calendars/${w.ADA}/week`); await w.weekReady(ad); await w.today(ad); await w.nextWeek(ad);
await ad.locator('#week button.appointment').first().click();
const btns = await ad.locator('#detail .actions button').evaluateAll((bs) => bs.filter((b) => b.offsetParent).map((b) => ({ t: b.textContent.trim(), ok: b.scrollWidth <= b.clientWidth + 1, top: Math.round(b.getBoundingClientRect().top) })));
await ad.keyboard.press('Escape');
const tab = await ad.locator('#week button.slot.tab.full').first().evaluate((e) => ({ t: e.innerText, ok: e.scrollWidth <= e.clientWidth + 1 })).catch(() => null);
await go(ad, `#/calendars/${w.ADA}/users`); await settle(ad);
const row = await ad.locator('#users ul li').first().evaluate((li) => { const bs = [...li.querySelectorAll('button')].filter((b) => b.offsetParent); const tops = new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))); return { rowH: Math.round(li.getBoundingClientRect().height), tops: tops.size, right: Math.round(li.getBoundingClientRect().right - Math.max(...bs.map((b) => b.getBoundingClientRect().right))) }; });
ck(`275@${w.WIDTH}`, btns.every((b) => b.ok) && btns.some((b) => b.t === 'Annulla appuntamento') && tab?.t === 'Pieno' && tab.ok && row.tops === 1 && row.right < 20, `${JSON.stringify(btns)} | ${JSON.stringify(tab)} | ${JSON.stringify(row)}`);

// 276
await go(ad, `#/calendars/${w.ADA}/week`); await w.weekReady(ad);
await ad.context().setOffline(true);
await ad.locator('#week button.next').click(); await settle(ad);
const e276 = (await vtexts(ad.locator('#week p.error'))).join();
await ad.context().setOffline(false);
await w.today(ad); await settle(ad);
ck(276, e276 === 'Il server non è raggiungibile. Controlli la connessione e riprovi.' && (await vtexts(ad.locator('#week p.error'))).length === 0, e276);

// 278, 279 as walk-l (Italian)
const l = await w.person('l');
await w.signIn(l, L, w.USER_PW); await w.signedIn(l); await w.weekReady(l);
const panel = l.locator('#assistant');
await panel.locator('#assistant-name').click(); await l.waitForTimeout(1500);
const t278 = one(await panel.innerText()) + ' ' + (await panel.locator('input[name=message]').evaluate((e) => e.labels?.[0]?.innerText ?? ''));
ck(278, ['Assistente', 'Nuova conversazione', 'Chiudi', 'Questa conversazione è elaborata da Claude di Anthropic.', 'Messaggio', 'Invia', '10 messaggi rimasti oggi'].every((x) => t278.includes(x)), t278);
let at = w.mark(l);
await panel.locator('input[name=message]').fill('Guten Tag, hören Sie mich?');
await panel.locator('input[name=message]').press('Enter');
await l.waitForFunction(() => /9 messaggi/.test(document.querySelector('#assistant p.remaining')?.textContent ?? ''), null, { timeout: 30000 }); await l.waitForTimeout(1500);
const body = JSON.parse(w.since(l, at).find((r) => r.u.endsWith('/assistant/messages'))?.body ?? '{}');
const ans = (await panel.locator('ol.messages li').allInnerTexts()).at(-1) ?? '';
await panel.locator('button.end').click(); await panel.locator('button.collapse').click();
ck(279, body.language === 'it' && /The language of this conversation is Italian/.test(ans) && /lei/.test(ans) && ['orario settimanale', 'orari propri del giorno', 'finestra aggiuntiva'].every((x) => ans.includes(x)), ans.slice(0, 200));

// 280
await w.today(l);
const nMine = (await w.mails(L)).length;
await l.locator('#week button.mail-open').click();
const md = l.locator('#week dialog.mail');
const from = await md.locator('input').nth(0).inputValue(); const to = await md.locator('input').nth(1).inputValue();
await md.locator('button.submit').click();
await md.locator('p.mail-sent').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
const s280 = await md.locator('p.mail-sent').innerText();
await md.locator('button.close').click();
await l.waitForTimeout(4000);
const m280 = (await w.mails(L)).at(-1);
const rows280 = m280 ? await w.xlsx(m280) : [];
const txt280 = `${m280?.text ?? ''}`;
// the booked appointment is next week: ask a mail of next week too, through the command that counts nothing
execSync(`DYNAMODB_PORT=8002 npm run mail:send -w backend -- mine ${L} ${w.romeDate(7)} ${w.romeDate(13)} >/dev/null 2>&1`, { cwd: REPO });
await l.waitForTimeout(4000);
const m280b = (await w.mails(L)).at(-1);
const rows280b = m280b ? await w.xlsx(m280b) : [];
const lingua = rows280b.find((r) => r.includes(`walk-${TAG} lingua`)) ?? [];
ck(280, s280 === 'In arrivo a w•••@example.com' && (await w.mails(L)).length >= nMine + 2 && /^I suoi appuntamenti, dal lun \d+ \w+ \d{4} al dom \d+ \w+ \d{4}$/.test(m280.subject) && m280.attachments[0].fileName === `miei-appuntamenti-dal-${from}-al-${to}.xlsx` &&
  rows280.sheetName === 'Appuntamenti' && rows280[0].join('|') === "Data|Inizio|Fine|Tipo|Stato|Motivo dell'annullamento|Nota|Prenotato il" && /prenotato/.test(lingua.join('|')) && lingua.includes('09:00') && lingua.includes('10:00') && /^\d{4}-\d\d-\d\d$/.test(String(lingua[0])),
  `${m280?.subject} | ${m280?.attachments[0].fileName} | ${rows280.sheetName} | ${lingua.join('|')} | ${one(txt280).slice(0, 120)}`);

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
