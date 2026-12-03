import { weekScreen } from './page/week';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, addDays, useOneDay } from './support/days';
import { book, cancelAt, showWeekOf } from './support/flows';
import { hasKeyboard, press, tabTo, typeDate } from './support/keyboard';
import { inside, insideWindow, keyboardInside, pageScrollsSideways, sideBySide } from './support/layout';
import { mailsTo, mailWords, mineSubject, sheetOf } from './support/mail';
import { becomes, gone, holds, outOfUse, says, shown, usable } from './support/see';
import { windowOf } from './support/session';
import { addressOf as mailOf, useReset } from './support/stack';
import { hold, mark, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The mail of two dates" of docs/FRONTEND_WALK.md section 3.5, checks 45 to 52, as `alice` in
// "Studio Ada". Before them she books an appointment in next week and cancels it, so that the
// file has a cancelled row to show. The checks leave her with none of her five mails of the day.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('3.5 The mail of two dates', () => {
  useReset();
  useBrowser();
  useOneDay();

  const next = DATES.nextMonday;
  const nextSunday = addDays(next, 6);
  const wednesday = addDays(next, 2);
  const cancelledNote = `walk-${TAG} cancelled`;
  const onItsWay = words.mail.sentTo('a•••@example.com');
  const mailRequests = (from: number): string[] => since(alice, from).map((request) => `${request.method} ${request.path} ${request.status}`);

  let alice: Window;
  let carla: Window | undefined;
  // How many appointments of hers the week shows in next week: the cancelled one is not among them.
  let shownNextWeek: number;
  beforeAll(async () => {
    alice = await windowOf('alice');
    await alice.page.goto(`${alice.page.url().split('#')[0]}#/calendars/${ADA}/week`);
    const week = weekScreen(alice.page);
    await week.loaded();
    await book(alice, wednesday, '10:00', cancelledNote);
    await cancelAt(alice, wednesday, '10:00');
    shownNextWeek = await week.appointments.count();
    await showWeekOf(alice, DATES.monday);
  }, 120_000);

  check(45, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const { dialog, title, what, from, to, close, send } = week.mail;
    // After "›", the button "E-mail…": one Tab leads from the first to the second.
    await tabTo(page, week.next);
    await page.keyboard.press('Tab');
    expect(await hasKeyboard(week.mailOpen)).toBe(true);
    await says(week.mailOpen, words.html.week.mailOpen);
    await press(page, week.mailOpen);
    await shown(dialog);
    await says(title, words.html.mail.title);
    await says(what, words.mail.what.user);
    await holds(from, DATES.monday);
    await holds(to, addDays(DATES.monday, 6));
    expect(await sideBySide(from, to)).toBe(true);
    await says(close, words.html.common.close);
    await says(send, words.html.mail.send);
    expect(await keyboardInside(dialog)).toBe(true);
  });

  check(46, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    await press(page, week.mail.close);
    await gone(week.mail.dialog);
    await press(page, week.next);
    await week.shows(next);
    await press(page, week.mailOpen);
    await shown(week.mail.dialog);
    await holds(week.mail.from, next);
    await holds(week.mail.to, nextSunday);
  });

  check(47, async () => {
    const { page } = alice;
    const { from, send, failure } = weekScreen(page).mail;
    const before = mark(alice);
    await typeDate(page, from, addDays(nextSunday, 5));
    await holds(from, addDays(nextSunday, 5));
    await press(page, send);
    await says(failure, words.failures.mailRefused(366));
    expect(since(alice, before)).toEqual([]);
  });

  check(48, async () => {
    const { page } = alice;
    const { dialog, from, send, sent, failure } = weekScreen(page).mail;
    await typeDate(page, from, next);
    await holds(from, next);
    const before = mark(alice);
    // The mail's call is held, so that "Send" is looked at while the call is under way.
    const release = await hold(alice, `**/api/calendars/${ADA}/mail`);
    await press(page, send);
    await outOfUse(send);
    await release();
    await says(sent, onItsWay);
    await usable(send);
    await says(failure, '');
    await shown(dialog);
    await becomes(() => mailRequests(before), [`POST /api/calendars/${ADA}/mail 202`, 'GET /api/me 200']);
  });

  check(49, async () => {
    // The mailer sends after the page has its answer: the mail is awaited at the fake mail.
    await becomes(async () => (await mailsTo(mailOf('alice'))).length, 1);
    const [mail] = await mailsTo(mailOf('alice'));
    expect(mail!.subject).toBe(mineSubject(next, nextSunday));
    expect(mail!.to).toEqual([mailOf('alice')]);
    const fileName = mailWords.files.mine(next, nextSunday);
    expect(mail!.attachments.map((file) => file.fileName)).toEqual([fileName]);
    const sheet = await sheetOf(mail!, fileName);
    expect(sheet.name).toBe(mailWords.sheet);
    const { date, start, end, type, status, cancelReason, note, bookedAt } = mailWords.headings;
    const [headings, ...rows] = sheet.rows;
    // No column names a person.
    expect(headings).toEqual([date, start, end, type, status, cancelReason, note, bookedAt]);
    // One row for each appointment of hers in that week in "Studio Ada", the cancelled one too,
    // and not her appointment of "Studio Bruno".
    expect(rows).toHaveLength(shownNextWeek + 1);
    const cancelled = rows.filter((row) => row[6] === cancelledNote);
    expect(cancelled.map((row) => [row[1], row[2], row[3], row[4]])).toEqual([['10:00', '11:00', 'Studio', mailWords.statuses.cancelled]]);
    expect(rows.map((row) => row[6])).not.toContain('In the other calendar');
    expect(new Set(rows.map((row) => row[3]))).not.toContain('Sala');
  });

  check(50, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const { dialog, what, from, to, sent, failure, close } = week.mail;
    await press(page, close);
    await gone(dialog);
    await press(page, week.mailOpen);
    await shown(dialog);
    await says(what, words.mail.what.user);
    await holds(from, next);
    await holds(to, nextSunday);
    await says(sent, '');
    await says(failure, '');
  });

  check(51, async () => {
    const { page } = alice;
    const { send, sent, failure } = weekScreen(page).mail;
    for (let more = 1; more <= 4; more += 1) {
      const before = mark(alice);
      await press(page, send);
      await becomes(() => mailRequests(before), [`POST /api/calendars/${ADA}/mail 202`, 'GET /api/me 200']);
      await says(sent, onItsWay);
      await usable(send);
    }
    const before = mark(alice);
    await press(page, send);
    await says(failure, words.failures.reasons.mail_limit_reached);
    await says(sent, '');
    await becomes(() => mailRequests(before).slice(0, 1), [`POST /api/calendars/${ADA}/mail 429`]);
    // Five mails for her, not six, once the mailer has sent them all.
    await becomes(async () => (await mailsTo(mailOf('alice'))).length, 5);
  });

  check(52, async () => {
    const { page } = alice;
    const week = weekScreen(page);
    const { dialog, from, to, failure } = week.mail;
    // `alice` has no mail of the day left to send, so "On its way to …" is looked at in the
    // dialog of `carla`, whose first mail of the day this is.
    carla = await windowOf('carla');
    const hers = weekScreen(carla.page);
    await hers.loaded();
    await hers.mailOpen.click();
    await hers.mail.send.click();
    await says(hers.mail.sent, words.mail.sentTo('c•••@example.com'));
    expect(await insideWindow(hers.mail.dialog)).toBe(true);
    expect(await sideBySide(hers.mail.from, hers.mail.to)).toBe(true);
    expect(await inside(hers.mail.sent, hers.mail.dialog)).toBe(true);
    expect(await inside(hers.mail.send, hers.mail.dialog)).toBe(true);
    expect(await pageScrollsSideways(carla.page)).toBe(false);
    // And the dialog of `alice`, with its refusal on show.
    expect(await insideWindow(dialog)).toBe(true);
    expect(await sideBySide(from, to)).toBe(true);
    expect(await inside(failure, dialog)).toBe(true);
    expect(await pageScrollsSideways(page)).toBe(false);
    // Her mail at the fake mail: the file does not end with a mail still being sent, which
    // would arrive after the reset that follows the walk and spoil the state it leaves.
    await becomes(async () => (await mailsTo(mailOf('carla'))).length, 1);
  });

  // The browser's own line for the sixth mail, refused.
  consoleIsClean(() => [alice, ...(carla ? [carla] : [])], [{ line: /status of 429/, times: 1 }]);
});
