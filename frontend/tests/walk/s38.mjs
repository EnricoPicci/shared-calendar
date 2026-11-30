// Section 3.8, checks 82 to 91 (WHO=alice), or check 202 (WHO=admin).
import * as w from './lib.mjs';
const { ck, TAG } = w;
const WHO = process.env.WHO ?? 'alice';
const OLD = w.PW[WHO];
const NEW = `Walk-${TAG}-${WHO === 'alice' ? 'Alice' : 'Admin'}-1!`;
const n = (x) => (WHO === 'alice' ? x : `202 (${x})`);
await w.start();
const p = await w.person(WHO);
await w.signIn(p, WHO); await w.signedIn(p);
if (WHO === 'alice') { await p.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/week`); }
await w.weekReady(p);
const f = p.locator('#password form.change-password');

// 82
let at = w.mark(p);
await w.nav(p, 'Password');
await f.waitFor({ state: 'visible' });
const links = await w.navLinks(p);
const t82 = await p.locator('#password').innerText();
const needs = await f.locator('#next-needs li').allInnerTexts();
ck(n(82), (await w.hash(p)).endsWith('/password') && links.at(-1) === 'Password' && /Type the password you use now\./.test(t82) &&
  needs.slice(0, 4).join('|') === 'At least 12 characters.|An upper-case letter, A to Z.|A lower-case letter, a to z.|A digit, 0 to 9.' && /^One of these symbols:/.test(needs[4] ?? '') &&
  /Type the new password once more\./.test(t82) && (await f.locator('button.submit').isDisabled()) && !w.since(p, at).some((r) => r.u.includes('/cognito')), `${links.join(',')} | ${needs.length} needs`);

if (WHO === 'alice') {
  // 83
  await f.locator('input[name=next]').fill('walk');
  let shrinking = true; let last = await f.locator('#next-needs li').count();
  for (const ch of NEW.slice(4)) {
    await f.locator('input[name=next]').press(ch === '!' ? 'Shift+1' : ch);
    const c = await f.locator('#next-needs li').count();
    if (c > last) shrinking = false; last = c;
  }
  if ((await f.locator('input[name=next]').inputValue()) !== NEW) await f.locator('input[name=next]').fill(NEW);
  const empty83 = (await f.locator('#next-needs li').count()) === 0;
  await f.locator('input[name=next]').press('End');
  await f.locator('input[name=next]').press('Space');
  const blank = await f.locator('#next-needs').innerText();
  await f.locator('input[name=next]').press('Backspace');
  ck(83, shrinking && empty83 && /No space, and no other blank character\./.test(blank), blank);
  // 84
  await f.locator('input[name=again]').fill(NEW.slice(0, -1));
  const differ = await p.locator('#again-hint').innerText();
  await f.locator('input[name=again]').fill(NEW);
  const same = await p.locator('#again-hint').innerText();
  await f.locator('input[name=current]').fill(NEW);
  const notSame = await f.locator('#next-needs').innerText();
  ck(84, differ === 'The two new passwords are not the same.' && !/not the same/.test(same) && /Not the same as the current password\./.test(notSame) && (await f.locator('button.submit').isDisabled()), `${differ} | ${notSame}`);
}

// 85
await f.locator('input[name=current]').fill('Wrong-Pass-1!');
await f.locator('input[name=next]').fill(NEW);
await f.locator('input[name=again]').fill(NEW);
at = w.mark(p);
await f.locator('button.submit').click();
await p.locator('#password .current-field p.refusal').filter({ hasText: 'not correct' }).waitFor({ timeout: 15000 }).catch(() => {});
const t85 = await p.locator('#password .current-field p.refusal').innerText();
const q85 = w.since(p, at).map(w.short);
const emptied = (await f.locator('input[name=current]').inputValue()) === '' && (await f.locator('input[name=next]').inputValue()) === '' && (await f.locator('input[name=again]').inputValue()) === '';
ck(n(85), t85 === 'The current password is not correct.' && emptied && (await p.locator('#app').isVisible()) && q85.join() === 'POST /cognito/ ChangePassword 400', q85.join());

// 86
await f.locator('input[name=current]').fill(OLD);
await f.locator('input[name=next]').fill(NEW);
await f.locator('input[name=again]').fill(NEW);
at = w.mark(p);
await f.locator('button.submit').click();
await p.locator('#login').waitFor({ state: 'visible', timeout: 15000 });
await p.waitForTimeout(500);
const q86 = w.since(p, at).map(w.short);
const notice = await p.locator('#login p.notice').innerText();
const html = await p.content();
ck(n(86), notice === 'Password changed.' && q86.some((q) => q.includes('ChangePassword 200')) && !q86.some((q) => q.includes('GlobalSignOut')) && !html.includes(NEW) && !(await p.evaluate(() => location.href)).includes(NEW), q86.join(' ; '));

// 87
await w.signIn(p, WHO, OLD);
await p.locator('#login form.sign-in p.error').filter({ hasText: /./ }).waitFor({ timeout: 15000 });
ck(n(87), (await p.locator('#login p.notice').innerText()) === '' && (await p.locator('#login form.sign-in p.error').innerText()) === 'The e-mail address or the password is not correct.', '');

// 88
await w.signIn(p, WHO, NEW);
await w.signedIn(p);
await f.waitFor({ state: 'visible' });
const h88 = await w.hash(p);
await w.signOut(p);
ck(n(88), h88.endsWith('/password') && (WHO !== 'alice' || h88.includes(w.ADA)) && (await p.locator('#login p.notice').innerText()) === '', h88);

if (WHO === 'alice') {
  // 89
  await w.signIn(p, WHO, NEW); await w.signedIn(p);
  await f.locator('input[name=current]').fill('x'); await f.locator('input[name=next]').fill('y'); await f.locator('input[name=again]').fill('z');
  await w.nav(p, 'Week'); await w.weekReady(p); await w.nav(p, 'Password');
  await f.waitFor({ state: 'visible' });
  const clear = (await f.locator('input[name=current]').inputValue()) === '' && (await f.locator('input[name=next]').inputValue()) === '';
  await p.locator('#app header a.to-calendars').click();
  await w.nav(p, 'Password');
  await f.waitFor({ state: 'visible' });
  ck(89, clear && (await w.hash(p)) === '#/password' && (await f.isVisible()), await w.hash(p));
} else {
  await w.signIn(p, WHO, NEW); await w.signedIn(p);
}

// 90
await w.nav(p, 'Password');
await f.locator('input[name=current]').fill(NEW);
await f.locator('input[name=next]').fill(OLD);
await f.locator('input[name=again]').fill(OLD);
await f.locator('button.submit').click();
await p.locator('#login').waitFor({ state: 'visible', timeout: 15000 });
await w.signIn(p, WHO, OLD); await w.signedIn(p);
ck(n(90), true, 'changed back; signs in with the seeded password');
await w.signOut(p);

// 91
const errs = p.logs.filter((l) => /^(error|pageerror)/.test(l));
const unknown = errs.filter((l) => !/Failed to load resource: the server responded with a status of 400|script-src/.test(l));
ck(n(91), unknown.length === 0 && !errs.some((l) => l.includes(NEW) || l.includes(OLD) || /eyJ/.test(l)), `${errs.length} lines, unknown: ${unknown.join(' || ')}`);
await w.stop();
