import { calendarsScreen } from './page/calendars';
import { addressOf, frame } from './page/frame';
import { meScreen } from './page/me';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, useOneDay } from './support/days';
import { press, tabTo, typeIn } from './support/keyboard';
import { inRed } from './support/layout';
import { MODE } from './support/mode';
import { becomes, gone, holds, keyboardOn, outOfUse, says, shown, usable } from './support/see';
import { windowOf } from './support/session';
import { addressOf as mailOf, seeded, useReset, type Seeded } from './support/stack';
import { hold, inWords, mark, since, useBrowser, type Window } from './support/window';
import { LANGUAGE_NAMES, OTHER_LANGUAGE, otherWords, words } from './support/words';

// "My details", inside a calendar and outside: docs/FRONTEND_WALK.md section 3.6, checks 53 to
// 59, as `alice`. It leaves her details and her language as it found them.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('3.6 "My details", inside a calendar and outside', () => {
  useReset();
  useBrowser();
  useOneDay();

  let alice: Window;
  let hers: Seeded;
  beforeAll(async () => {
    hers = await seeded('alice');
    alice = await windowOf('alice');
    await calendarsScreen(alice.page).row('Studio Ada').open.click();
    await weekScreen(alice.page).loaded();
  });

  const meRequests = (from: number): string[] => since(alice, from).filter((request) => request.path === '/api/me').map(inWords);
  // Her details as the screen shows them, each under its name.
  const detailsAreHers = async (familyName = hers.familyName): Promise<void> => {
    const me = meScreen(alice.page);
    await becomes(() => me.terms.allInnerTexts(), [words.html.profile.email, words.html.profile.givenName, words.html.profile.familyName, words.html.profile.address]);
    await says(me.email, mailOf('alice'));
    await says(me.givenName, hers.givenName);
    await says(me.familyName, familyName);
    await says(me.address, hers.address);
  };
  // Changes the last name in the dialog and saves, by keyboard: one PUT, then one GET.
  const saveFamilyName = async (familyName: string): Promise<void> => {
    const { page } = alice;
    const me = meScreen(page);
    await press(page, me.askEdit);
    await shown(me.edit.dialog);
    await typeIn(page, me.edit.familyName, familyName);
    const from = mark(alice);
    await press(page, me.edit.save);
    await gone(me.edit.dialog);
    await becomes(() => meRequests(from), ['PUT /api/me 200', 'GET /api/me 200']);
    await says(me.familyName, familyName);
  };

  check(53, async () => {
    const { page } = alice;
    const me = meScreen(page);
    await press(page, frame(page).link(words.frame.nav.me));
    await shown(me.root);
    await becomes(() => addressOf(page), `#/calendars/${ADA}/me`);
    await says(me.heading, words.html.me.heading);
    // Four details and no role among them.
    await detailsAreHers();
    await says(me.askEdit, words.html.common.edit);
    await says(me.languageLabel, words.html.me.language);
    await becomes(() => me.languages.allInnerTexts(), [LANGUAGE_NAMES.en, LANGUAGE_NAMES.it]);
    await holds(me.language, MODE.language);
  });

  check(54, async () => {
    const { page } = alice;
    const me = meScreen(page);
    await press(page, me.askEdit);
    await shown(me.edit.dialog);
    await says(me.edit.title, words.html.me.editTitle);
    // The three details, and no field for the e-mail address.
    await becomes(() => me.edit.fields.evaluateAll((fields) => fields.map((field) => field.getAttribute('name'))), ['givenName', 'familyName', 'address']);
    await holds(me.edit.givenName, hers.givenName);
    await holds(me.edit.familyName, hers.familyName);
    await holds(me.edit.address, hers.address);
    await keyboardOn(me.edit.givenName);
  });

  check(55, async () => {
    const { page } = alice;
    const me = meScreen(page);
    const from = mark(alice);
    await typeIn(page, me.edit.familyName, '');
    await press(page, me.edit.save);
    await says(me.edit.familyNameRefusal, words.profile.familyName(100));
    expect(await inRed(me.edit.familyNameRefusal)).toBe(true);
    await shown(me.edit.dialog);
    expect(since(alice, from)).toEqual([]);
    // The refusal goes as the first key is typed.
    await tabTo(page, me.edit.familyName);
    await page.keyboard.type('L');
    await says(me.edit.familyNameRefusal, '');
    await page.keyboard.type(hers.familyName.slice(1));
    await holds(me.edit.familyName, hers.familyName);
    await press(page, me.edit.cancel);
    await gone(me.edit.dialog);
  });

  check(56, async () => {
    await saveFamilyName(`${hers.familyName}-Walk`);
    await saveFamilyName(hers.familyName);
    await detailsAreHers();
  });

  check(57, async () => {
    const { page } = alice;
    const me = meScreen(page);
    const from = mark(alice);
    await press(page, me.askEdit);
    await shown(me.edit.dialog);
    await typeIn(page, me.edit.givenName, 'Nobody');
    await press(page, me.edit.cancel);
    await gone(me.edit.dialog);
    await detailsAreHers();
    await press(page, me.askEdit);
    await shown(me.edit.dialog);
    // The dialog opens with her details, not with what was typed and given up.
    await holds(me.edit.givenName, hers.givenName);
    await typeIn(page, me.edit.givenName, 'Nobody');
    await page.keyboard.press('Escape');
    await gone(me.edit.dialog);
    await detailsAreHers();
    expect(since(alice, from)).toEqual([]);
  });

  check(58, async () => {
    const { page } = alice;
    const app = frame(page);
    const me = meScreen(page);
    await press(page, app.toCalendars);
    await shown(calendarsScreen(page).root);
    await press(page, app.link(words.frame.nav.me));
    await shown(me.root);
    await becomes(() => addressOf(page), '#/me');
    await detailsAreHers();
    await says(me.askEdit, words.html.common.edit);
    await says(me.languageLabel, words.html.me.language);
    await becomes(() => app.links.allInnerTexts(), [words.frame.nav.calendars, words.frame.nav.me, words.frame.nav.password]);
    await says(app.calendarName, '');
    await saveFamilyName(`${hers.familyName}-Walk`);
    await saveFamilyName(hers.familyName);
  });

  check(59, async () => {
    const { page } = alice;
    const app = frame(page);
    const me = meScreen(page);
    const inFrame = async (texts: typeof words): Promise<void> => {
      await says(app.calendarName, 'Studio Ada');
      await says(app.toCalendars, texts.html.frame.calendars);
      await says(app.role, texts.frame.roles.user);
      await becomes(() => app.links.allInnerTexts(), [texts.frame.nav.week, texts.frame.nav.appointments, texts.frame.nav.me, texts.frame.nav.password]);
      await says(app.signOut, texts.html.frame.signOut);
      await becomes(() => addressOf(page), `#/calendars/${ADA}/me`);
    };
    await press(page, app.link(words.frame.nav.calendars));
    await press(page, calendarsScreen(page).row('Studio Ada').open);
    await weekScreen(page).loaded();
    await press(page, app.link(words.frame.nav.me));
    await shown(me.root);
    await detailsAreHers();
    // The other language of the two is chosen in the list, by its first letter; the call to
    // Cognito is held, so that the list is looked at while the call is under way.
    const from = mark(alice);
    const release = await hold(alice, '**/cognito/**', 'UpdateUserAttributes');
    await tabTo(page, me.language);
    await page.keyboard.type(LANGUAGE_NAMES[OTHER_LANGUAGE].slice(0, 1));
    await outOfUse(me.language);
    await release();
    // The frame entered again at the same address, in the same calendar, in the other language.
    await inFrame(otherWords);
    await usable(me.language);
    await holds(me.language, OTHER_LANGUAGE);
    await becomes(() => since(alice, from).filter((request) => request.path.startsWith('/cognito')).map(inWords), ['POST /cognito/ UpdateUserAttributes 200']);
    // One read of her details is the screen's own, entered again; a second would be the frame's.
    expect(meRequests(from).length).toBeLessThanOrEqual(1);
    await tabTo(page, me.language);
    await page.keyboard.type(LANGUAGE_NAMES[MODE.language].slice(0, 1));
    await inFrame(words);
    await holds(me.language, MODE.language);
  });

  consoleIsClean(() => [alice]);
});
