// Check 44: a detail open in "My appointments" when the session ends (the script presses "Sign out").
import * as w from './lib.mjs';
await w.start();
const p = await w.person('alice');
await w.signIn(p, 'alice'); await w.signedIn(p);
await p.evaluate((h) => { location.hash = h; }, `#/calendars/${w.ADA}/appointments`);
await p.locator('#appointments button.row').first().click();
await p.locator('#detail').waitFor({ state: 'visible' });
await p.evaluate(() => document.querySelector('#app header button.sign-out').click());
await p.locator('#login').waitFor({ state: 'visible' });
const login = await p.locator('#login').isVisible();
await w.signIn(p, 'alice'); await w.signedIn(p); await p.waitForTimeout(1000);
w.ck(44, login && !(await p.locator('#detail').isVisible()) && (await p.locator('dialog[open]').count()) === 0, 'session ended by the script with the detail open');
await w.stop();
