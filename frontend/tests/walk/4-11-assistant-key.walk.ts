import { allCalendarsScreen } from './page/all';
import { assistantPanel } from './page/assistant';
import { calendarsScreen } from './page/calendars';
import { frame } from './page/frame';
import { settingsScreen } from './page/settings';
import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, TODAY, useOneDay } from './support/days';
import { collapsePanel } from './support/flows';
import { press, tabTo, typeIn } from './support/keyboard';
import { inGreen, inRed, pageScrollsSideways, withinWidth } from './support/layout';
import { becomes, gone, holds, says, saysInOneLine, shown } from './support/see';
import { windowOf } from './support/session';
import { useReset } from './support/stack';
import { inWords, mark, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Settings": the calendar's assistant, of docs/FRONTEND_WALK.md section 4.11, checks 284 to 293:
// `admin` saves a key of "Studio Ada", sees it checked, and removes it; `alice` reads whose account
// processes her conversation; `superuser` takes the platform's key away from "Studio Bruno", whose
// screens then have no panel. The local Claude accepts any key but one that ends in "refused"
// (docs/COMMANDS.md section 3.6). It leaves "Studio Ada" as found and "Studio Bruno" without the
// assistant.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.11 "Settings": the calendar\'s assistant', () => {
  useReset();
  useBrowser();
  useOneDay();

  // What a person types: two texts shaped like a key, and one that is not.
  const KEY = 'sk-ant-api03-walk-own-key-abcd';
  const REFUSED = 'sk-ant-api03-walk-key-refused';
  const NO_KEY = 'not-a-key';
  const texts = words.settings.assistant;

  let admin: Window;
  let alice: Window | undefined;
  let su: Window | undefined;
  beforeAll(async () => {
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
  });

  // The requests about a calendar's assistant since a moment.
  const asked = (window: Window, calendarId: string, from: number): string[] =>
    since(window, from)
      .filter((request) => request.path.startsWith(`/api/calendars/${calendarId}/assistant`))
      .map(inWords);
  // The panel opened by its heading, with the keyboard.
  const openPanel = async (window: Window): Promise<void> => {
    await press(window.page, assistantPanel(window.page).heading);
    await shown(assistantPanel(window.page).talk);
  };

  check(284, async () => {
    const { page } = admin;
    const settings = settingsScreen(page);
    const part = settings.assistant;
    const html = words.html.settings;
    const from = mark(admin);
    await press(page, frame(page).link(words.frame.nav.settings));
    await shown(part.form);
    await becomes(() => settings.parts.allInnerTexts(), [words.html.daily.heading, html.assistantHeading, words.html.all.name, html.privacyHeading]);
    await says(part.meaning, texts.states.platform);
    await says(part.keyLabel, html.assistantKeyLabel);
    await says(part.hint, html.assistantKeyHint);
    await says(part.responsibleLabel, html.assistantResponsible);
    await says(part.save, html.saveKey);
    await becomes(() => part.key.getAttribute('type'), 'password');
    await gone(part.keySet);
    await gone(part.cancel);
    await saysInOneLine(part.globalRead, `${html.assistantGlobalIs} ${texts.allowed.yes}`);
    await says(part.globalOnly, html.assistantGlobalOnly);
    await gone(part.globalForm);
    // The part is read; a calendar without a key asks Anthropic nothing.
    expect(asked(admin, ADA, from)).toEqual([`GET /api/calendars/${ADA}/assistant 200`]);
  });

  check(285, async () => {
    const { page } = admin;
    const part = settingsScreen(page).assistant;
    const from = mark(admin);
    await typeIn(page, part.key, NO_KEY);
    await press(page, part.save);
    await says(part.keyRefusal, texts.keyRefusal(20, 300));
    expect(await inRed(part.keyRefusal)).toBe(true);
    await becomes(() => part.key.getAttribute('aria-invalid'), 'true');
    await says(part.boxRefusal, texts.boxRefusal);
    expect(asked(admin, ADA, from)).toEqual([]);
  });

  check(286, async () => {
    const { page } = admin;
    const part = settingsScreen(page).assistant;
    await typeIn(page, part.key, REFUSED);
    await says(part.keyRefusal, '');
    await tabTo(page, part.responsible);
    await page.keyboard.press('Space');
    const from = mark(admin);
    await press(page, part.save);
    await says(part.keyRefusal, words.failures.reasons.assistant_key_refused);
    expect(asked(admin, ADA, from)).toEqual([`PUT /api/calendars/${ADA}/assistant/key 400`]);
    // Nothing was saved, and what was typed stays.
    await holds(part.key, REFUSED);
    await gone(part.keySet);
  });

  check(287, async () => {
    const { page } = admin;
    const part = settingsScreen(page).assistant;
    const panel = assistantPanel(page);
    await typeIn(page, part.key, KEY);
    const from = mark(admin);
    await press(page, part.save);
    await shown(part.keySet);
    await says(part.saved, texts.keySaved);
    await says(part.which, texts.keySet('abcd', words.dates.longDate(TODAY)));
    await says(part.check, texts.checks.accepted);
    expect(await inGreen(part.check)).toBe(true);
    await says(part.checkNote, words.html.settings.assistantCheckNote);
    await says(part.meaning, texts.states.both);
    await gone(part.form);
    await says(part.replace, words.html.settings.replaceKey);
    await says(part.askRemove, words.html.settings.removeKey);
    // The save asked Anthropic itself: no check is asked after it.
    expect(asked(admin, ADA, from)).toEqual([`PUT /api/calendars/${ADA}/assistant/key 200`]);
    // The key is nowhere in the page: all it says of it is its last four characters.
    expect(await page.content()).not.toContain(KEY);
    expect(await pageScrollsSideways(page)).toBe(false);
    expect(await withinWidth(part.part)).toBe(true);
    // The panel now says whose account processes the conversation.
    await openPanel(admin);
    await says(panel.processedOwn, words.html.assistant.processedOwn);
    await gone(panel.processed);
    await collapsePanel(admin);
  });

  check(288, async () => {
    const { page } = admin;
    const part = settingsScreen(page).assistant;
    await press(page, frame(page).link(words.frame.nav.week));
    await weekScreen(page).loaded();
    const from = mark(admin);
    await press(page, frame(page).link(words.frame.nav.settings));
    await shown(part.keySet);
    await says(part.which, texts.keySet('abcd', words.dates.longDate(TODAY)));
    await says(part.check, texts.checks.accepted);
    await becomes(() => asked(admin, ADA, from), [`GET /api/calendars/${ADA}/assistant 200`, `POST /api/calendars/${ADA}/assistant/key/check 200`]);
  });

  check(289, async () => {
    alice = await windowOf('alice');
    const { page } = alice;
    const panel = assistantPanel(page);
    // Outside a calendar her messages are paid by "Studio Ada", the first calendar she joined.
    await shown(calendarsScreen(page).root);
    await panel.heading.click();
    await says(panel.processedOwn, words.html.assistant.processedOwn);
    await gone(panel.processed);
    // In "Studio Bruno", which has no key of its own, the line names no account.
    await collapsePanel(alice);
    await calendarsScreen(page).row('Studio Bruno').open.click();
    await weekScreen(page).loaded();
    await panel.heading.click();
    await says(panel.processed, words.html.assistant.processed);
    await gone(panel.processedOwn);
    await collapsePanel(alice);
  });

  check(290, async () => {
    const { page } = admin;
    const part = settingsScreen(page).assistant;
    const panel = assistantPanel(page);
    let from = mark(admin);
    await press(page, part.replace);
    await shown(part.form);
    await shown(part.cancel);
    await gone(part.replace);
    await press(page, part.cancel);
    await gone(part.form);
    await press(page, part.askRemove);
    await says(part.question, words.html.settings.removeKeyQuestion);
    await press(page, part.keep);
    await gone(part.asking);
    await shown(part.keySet);
    expect(asked(admin, ADA, from)).toEqual([]);
    from = mark(admin);
    await press(page, part.askRemove);
    await press(page, part.remove);
    await says(part.saved, texts.keyRemoved);
    await shown(part.form);
    await gone(part.keySet);
    await says(part.meaning, texts.states.platform);
    expect(asked(admin, ADA, from)).toEqual([`DELETE /api/calendars/${ADA}/assistant/key 200`]);
    await openPanel(admin);
    await says(panel.processed, words.html.assistant.processed);
    await gone(panel.processedOwn);
    await collapsePanel(admin);
  });

  check(291, async () => {
    su = await windowOf('superuser');
    const all = allCalendarsScreen(su.page);
    await shown(all.root);
    for (const name of ['Studio Ada', 'Studio Bruno']) await says(all.row(name).keys, words.all.assistant.platform);
  });

  check(292, async () => {
    const { page } = su!;
    const all = allCalendarsScreen(page);
    const part = settingsScreen(page).assistant;
    await press(page, all.row('Studio Bruno').open);
    await weekScreen(page).loaded();
    const from = mark(su!);
    await press(page, frame(page).link(words.frame.nav.settings));
    await shown(part.globalForm);
    await says(part.allowedLabel, words.html.settings.assistantGlobal);
    await gone(part.globalRead);
    await gone(part.globalOnly);
    await becomes(() => part.allowed.isChecked(), true);
    await tabTo(page, part.allowed);
    await page.keyboard.press('Space');
    await press(page, part.saveGlobal);
    await says(part.saved, texts.globalSaved);
    await says(part.meaning, texts.states.off);
    expect(await inRed(part.meaning)).toBe(true);
    expect(asked(su!, BRUNO, from)).toEqual([`GET /api/calendars/${BRUNO}/assistant 200`, `PUT /api/calendars/${BRUNO}/assistant/global-key 200`]);
    // A super-user keeps the panel, in a calendar without the assistant too.
    await shown(assistantPanel(page).root);
    await press(page, frame(page).toCalendars);
    await shown(all.root);
    await says(all.row('Studio Bruno').keys, words.all.assistant.off);
    await says(all.row('Studio Ada').keys, words.all.assistant.platform);
  });

  check(293, async () => {
    const { page } = alice!;
    const panel = assistantPanel(page);
    // "Calendars" reads again who she is: outside a calendar the panel stays, "Studio Ada" pays.
    await frame(page).toCalendars.click();
    await shown(calendarsScreen(page).root);
    await shown(panel.root);
    await calendarsScreen(page).row('Studio Bruno').open.click();
    await weekScreen(page).loaded();
    await gone(panel.root);
    expect(await pageScrollsSideways(page)).toBe(false);
    await frame(page).toCalendars.click();
    await shown(calendarsScreen(page).root);
    await shown(panel.root);
  });

  consoleIsClean(() => [admin, ...(alice ? [alice] : []), ...(su ? [su] : [])], [{ line: /status of 400/, times: 1 }]);
});
