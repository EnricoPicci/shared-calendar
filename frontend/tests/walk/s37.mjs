// The set-up of docs/FRONTEND_WALK.md section 1, "Before section 3.7", for the scripts of
// section 4 that look at it and remove it (s45.mjs, s48.mjs): the early types and windows, and
// the User walk-<tag>-a. It records no check: section 3.7 is walked by 3-7-assistant.walk.ts.
import * as w from './lib.mjs';
const { TAG } = w;
await w.start();
const EARLY = `walk-${TAG} early`;

// Set-up as admin and bruno: the type and the extra windows 05:00-07:00.
async function setUp(who, days) {
  const p = await w.person(who);
  await w.signIn(p, who); await w.signedIn(p); await w.weekReady(p);
  await w.nav(p, 'Availability');
  const tf = p.locator('#availability form.create-type');
  await tf.locator('input[name=name]').fill(EARLY);
  await tf.locator('button.submit').click();
  await p.locator('#availability .types li', { hasText: EARLY }).waitFor();
  for (const d of days) {
    const choose = p.locator('#availability form.choose');
    await choose.locator('input[name=date]').fill(w.romeDate(d));
    await choose.locator('button.submit').click();
    await p.locator('#availability .shown').waitFor({ state: 'visible' });
    const f = p.locator('#availability form.add-window');
    await f.locator('select[name=start-hour]').selectOption('05');
    await f.locator('select[name=end-hour]').selectOption('07');
    await f.locator('select[name=typeId]').selectOption({ label: EARLY });
    await f.locator('button.submit').click();
    await p.waitForTimeout(1500);
  }
  return p;
}
const ad = await setUp('admin', w.EARLY_DAYS);
const br = await setUp('bruno', [w.THIRTEENTH_DAY]);
await br.context().close();

// walk-<tag>-a brought in.
await w.bringIn(ad, 'a', { close: true });
await w.stop();
