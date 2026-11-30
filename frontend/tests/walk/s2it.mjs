import * as w from './lib.mjs';
const { ck } = w;
await w.start();
const p = await w.person('alice');
await p.locator('#login label.language select').selectOption('it');
const login = p.locator('#login');

// 1
await w.signIn(p, 'alice', 'Wrong-Pass-1!');
const err = login.locator('form.sign-in p.error');
await err.filter({ hasText: /./ }).waitFor();
ck('1 it', (await err.innerText()) === 'L’indirizzo e-mail o la password non sono corretti.' &&
  (await login.locator('form.sign-in input[name=email]').inputValue()) === 'alice@example.com' &&
  (await login.locator('form.sign-in label').first().innerText()).startsWith('Indirizzo e-mail'), await err.innerText());

// 2
await login.locator('form.sign-in input[name=password]').fill(w.PW.alice);
const btn = login.locator('form.sign-in button.primary');
await btn.click();
const wasDisabled = await btn.isDisabled().catch(() => false);
await w.signedIn(p);
await p.locator('#calendars').waitFor({ state: 'visible' });
ck('2 it', (await w.hash(p)) === '#/calendars', `disabled during call: ${wasDisabled}; ${await w.hash(p)}`);

// 3
let at = w.mark(p);
await w.signOut(p);
await p.waitForTimeout(500);
const revoke = w.since(p, at).filter((r) => (r.t ?? '').endsWith('RevokeToken'));
ck('3 it', (await login.locator('form.sign-in input[name=email]').inputValue()) === '' && (await login.locator('form.sign-in input[name=password]').inputValue()) === '' &&
  revoke.length === 1 && revoke[0].s === 200 && (await err.innerText()) === '', w.since(p, at).map(w.short).join(' | '));

// 4
await w.signIn(p, ' Alice@Example.com ', w.PW.alice);
await w.signedIn(p);
ck('4 it', (await p.locator('#app header .username').innerText()) === 'alice@example.com', await p.locator('#app header .username').innerText());
await w.signOut(p);

await p.locator('#login label.language select').selectOption('it');
// 4a
const forgot = login.locator('section.forgot-password');
await login.locator('button.forgot').click();
await forgot.waitFor({ state: 'visible' });
const focused = await p.evaluate(() => document.activeElement?.getAttribute('name'));
const a1 = (await forgot.locator('h2').innerText()) === 'Scelga una nuova password' && focused === 'email' &&
  !(await login.locator('form.sign-in').isVisible()) && !(await login.locator('label.language').isVisible()) &&
  (await forgot.locator('form.ask-code button.submit').innerText()) === 'Invia il codice' && (await forgot.locator('form.ask-code button.back').innerText()) === 'Torna ad accedere';
await w.shot(p, '4a');
await forgot.locator('form.ask-code button.back').click();
const focused2 = await p.evaluate(() => document.activeElement?.getAttribute('name'));
ck('4a it', a1 && (await login.locator('form.sign-in').isVisible()) && focused2 === 'email' && (await login.locator('form.sign-in input[name=email]').inputValue()) === '', `focus ${focused} then ${focused2}`);

// 4b
await login.locator('button.forgot').click();
await forgot.locator('form.ask-code input[name=email]').fill('nobody@example.com');
await forgot.locator('form.ask-code button.submit').click();
const setForm = forgot.locator('form.set-password');
await setForm.waitFor({ state: 'visible' });
const sent = await setForm.locator('p.sent').innerText();
const saveDisabled = await setForm.locator('button.submit').isDisabled();
await setForm.locator('input[name=code]').fill('123456');
await setForm.locator('input[name=next]').fill(`Walk-${w.TAG}-Forgot-1!`);
await setForm.locator('input[name=again]').fill(`Walk-${w.TAG}-Forgot-1!`);
await setForm.locator('button.submit').click();
const fail = setForm.locator('p.failure');
await fail.filter({ hasText: /./ }).waitFor({ timeout: 15000 }).catch(() => {});
const failText = await fail.innerText();
await w.shot(p, '4b');
await setForm.locator('button.another').click();
await forgot.locator('form.ask-code').waitFor({ state: 'visible' });
ck('4b it', sent.startsWith('Se questo indirizzo ha un account, vi è stato inviato un codice per e-mail.') && saveDisabled &&
  failText === 'Questo codice non è corretto, oppure è scaduto. Lo controlli, oppure invii un altro codice.' &&
  (await forgot.locator('form.ask-code input[name=email]').inputValue()) === 'nobody@example.com', `${failText}; save disabled at first ${saveDisabled}`);

// 4c
await forgot.locator('form.ask-code input[name=email]').fill('carla@example.com');
await forgot.locator('form.ask-code button.submit').click();
await setForm.waitFor({ state: 'visible' });
const sent2 = await setForm.locator('p.sent').innerText();
await p.waitForTimeout(500);
const code = w.codeOf('carla@example.com');
const NEWPW = `Walk-${w.TAG}-Carla-1!`;
await setForm.locator('input[name=code]').fill(code === '000000' ? '111111' : '000000');
await setForm.locator('input[name=next]').fill(NEWPW);
await setForm.locator('input[name=again]').fill(NEWPW);
await setForm.locator('button.submit').click();
await fail.filter({ hasText: /./ }).waitFor({ timeout: 15000 }).catch(() => {});
const wrong = await fail.innerText();
const kept = (await setForm.locator('input[name=next]').inputValue()) === NEWPW;
await setForm.locator('input[name=code]').fill(code ?? '');
await setForm.locator('button.submit').click();
await login.locator('form.sign-in').waitFor({ state: 'visible', timeout: 15000 });
const notice = await login.locator('p.notice').innerText();
const empty = (await login.locator('form.sign-in input[name=email]').inputValue()) === '';
await w.signIn(p, 'carla', NEWPW);
await w.signedIn(p);
ck('4c it', sent2 === sent && Boolean(code) && wrong.startsWith('Questo codice non è corretto') && kept &&
  notice === 'Password modificata. Acceda con la nuova password.' && empty, `code found ${Boolean(code)}; ${notice}`);

// 4d
await w.nav(p, 'Password');
const pf = p.locator('#password form');
await pf.locator('input[name=current]').fill(NEWPW);
await pf.locator('input[name=next]').fill(w.PW.carla);
await pf.locator('input[name=again]').fill(w.PW.carla);
await pf.locator('button.submit, button.primary').first().click();
await login.waitFor({ state: 'visible', timeout: 15000 });
const n2 = await login.locator('p.notice').innerText();
await w.signIn(p, 'carla');
await w.signedIn(p);
// After her sign-in the page follows the language her account holds: English once the English
// run has signed her in, none (so the Italian of the sign-in screen) on a stack nobody walked.
ck('4d it', n2.startsWith('Password modificata.') || n2.startsWith('Password changed.'), n2);
await w.signOut(p);

const errors = p.logs.filter((l) => l.startsWith('error') || l.startsWith('pageerror'));
console.log('console errors:', errors.join(' || '));
await w.stop();
