import { calendarsScreen } from './page/calendars';
import { frame } from './page/frame';
import { calendarPrivacy } from './page/privacy';
import { SETTINGS, settingsScreen } from './page/settings';
import { weekScreen } from './page/week';
import { startDailyMail } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, DATES, TODAY, ZONE, addDays, useOneDay } from './support/days';
import { readSettings, showWeekOf, type Settings } from './support/flows';
import { press, tabTo, typeIn } from './support/keyboard';
import { inRed, pageScrollsSideways, withinWidth } from './support/layout';
import { mailsTo, sheetOf, mailWords } from './support/mail';
import { becomes, gone, holds, keyboardOn, outOfUse, says, saysLike, shaped, shown, usable } from './support/see';
import { signIn, windowOf } from './support/session';
import { addressOf as mailOf, useReset } from './support/stack';
import { inWords, mark, offline, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "Settings" of docs/FRONTEND_WALK.md section 4.3, checks 99 to 112c, as `admin`: the calendar's
// settings, the daily e-mail, the calendar's name and the calendar's own privacy notice. `alice` looks at her weeks in a second
// window at check 104. It leaves the settings as found, the daily mail's hour as saved, and
// the daily mails in the fake mail.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('4.3 "Settings": the calendar\'s settings, the daily e-mail, the calendar\'s name', () => {
  useReset();
  useBrowser();
  useOneDay();

  const LIMITS = { cancellationNoticeHours: [0, 720], minBookingNoticeHours: [0, 720], bookingHorizonDays: [1, 365], maxFutureAppointmentsPerUser: [1, 100] } as const;
  const range = (name: (typeof SETTINGS)[number]): string => words.settings.ranges[name](LIMITS[name][0], LIMITS[name][1]);
  const refusalOf = (name: (typeof SETTINGS)[number]): string => words.settings.refusals[name](LIMITS[name][0], LIMITS[name][1]);
  // The hour and the minute on the clock of the calendar's zone, now.
  const clock = (moment = new Date()): string => new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(moment);

  let admin: Window;
  let alice: Window | undefined;
  let found: Settings;
  // The daily mail's hour check 108 saves: the hour of the clock when it is walked.
  let dailyHour: string;
  beforeAll(async () => {
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
  });

  const puts = (from: number): string[] => since(admin, from).filter((request) => request.method === 'PUT').map(inWords);
  // "Save" pressed and the saving awaited: the sentence, and one PUT answered 200.
  const save = async (): Promise<void> => {
    const settings = settingsScreen(admin.page);
    const from = mark(admin);
    await press(admin.page, settings.save);
    await shown(settings.saved);
    await says(settings.saved, words.html.settings.saved);
    expect(puts(from)).toEqual([`PUT /api/calendars/${ADA}/settings 200`]);
  };

  check(99, async () => {
    const { page } = admin;
    const settings = settingsScreen(page);
    await press(page, frame(page).link(words.frame.nav.settings));
    await shown(settings.form);
    const html = words.html.settings;
    await becomes(() => settings.labels.allInnerTexts(), [html.cancellationNotice, html.minBookingNotice, html.bookingHorizon, html.maxUpcoming]);
    await becomes(() => settings.ranges.allInnerTexts(), SETTINGS.map(range));
    await says(settings.noLimitLabel, html.noLimit);
    await says(settings.zone, `${html.zoneBefore} ${ZONE}${html.zoneAfter}`);
    // Nobody has saved them on a stack as seeded.
    await says(settings.lastSaved, words.settings.defaults);
    await becomes(() => settings.parts.allInnerTexts(), [words.html.daily.heading, words.html.settings.assistantHeading, words.html.all.name, words.html.settings.privacyHeading]);
    found = await readSettings(admin);
  });

  check(100, async () => {
    const { page } = admin;
    const settings = settingsScreen(page);
    const from = mark(admin);
    await typeIn(page, settings.field('cancellationNoticeHours'), '721');
    await typeIn(page, settings.field('minBookingNoticeHours'), '-1');
    await typeIn(page, settings.field('bookingHorizonDays'), '');
    await press(page, settings.save);
    for (const name of ['cancellationNoticeHours', 'minBookingNoticeHours', 'bookingHorizonDays'] as const) {
      await says(settings.refusal(name), refusalOf(name));
      expect(await inRed(settings.refusal(name))).toBe(true);
      await becomes(() => settings.marked(settings.field(name)), true);
    }
    await says(settings.refusal('maxFutureAppointmentsPerUser'), '');
    await typeIn(page, settings.field('cancellationNoticeHours'), '1.5');
    await typeIn(page, settings.field('minBookingNoticeHours'), 'e');
    await press(page, settings.save);
    await says(settings.refusal('cancellationNoticeHours'), refusalOf('cancellationNoticeHours'));
    await says(settings.refusal('minBookingNoticeHours'), refusalOf('minBookingNoticeHours'));
    await gone(settings.saved);
    expect(since(admin, from)).toEqual([]);
  });

  check(101, async () => {
    const { page } = admin;
    const settings = settingsScreen(page);
    const less = Number(found.bookingHorizonDays) - 1;
    await typeIn(page, settings.field('cancellationNoticeHours'), String(found.cancellationNoticeHours));
    await typeIn(page, settings.field('minBookingNoticeHours'), String(found.minBookingNoticeHours));
    await typeIn(page, settings.field('bookingHorizonDays'), String(less));
    const before = clock();
    await save();
    // The line about the last save says this minute, and names nobody.
    const when = (minute: string): string => words.settings.lastSaved(`${words.dates.shortDate(TODAY)}, ${minute}`);
    await saysLike(settings.lastSaved, shaped(words.settings.lastSaved));
    expect([when(before), when(clock())]).toContain(await settings.lastSaved.innerText());
    await press(page, frame(page).signOut);
    await signIn(admin, 'admin');
    await press(page, frame(page).link(words.frame.nav.settings));
    await shown(settings.form);
    await holds(settings.field('bookingHorizonDays'), String(less));
    await typeIn(page, settings.field('bookingHorizonDays'), String(found.bookingHorizonDays));
    await save();
    // Typing in a field takes the sentence away.
    await tabTo(page, settings.field('cancellationNoticeHours'));
    await page.keyboard.type('1');
    await gone(settings.saved);
    await typeIn(page, settings.field('cancellationNoticeHours'), String(found.cancellationNoticeHours));
  });

  check(102, async () => {
    const { page } = admin;
    const settings = settingsScreen(page);
    const number = settings.field('maxFutureAppointmentsPerUser');
    // "No limit" is ticked on a stack as seeded: its number cannot be typed in.
    await becomes(() => settings.noLimit.isChecked(), true);
    await outOfUse(number);
    await tabTo(page, settings.noLimit);
    await page.keyboard.press('Space');
    await usable(number);
    await typeIn(page, number, '3');
    let from = mark(admin);
    await save();
    expect(JSON.parse(since(admin, from).find((request) => request.method === 'PUT')?.body ?? '{}')).toMatchObject({ maxFutureAppointmentsPerUser: 3 });
    await tabTo(page, settings.noLimit);
    await page.keyboard.press('Space');
    await outOfUse(number);
    from = mark(admin);
    await save();
    // The second save sends no number for it.
    expect(JSON.parse(since(admin, from).find((request) => request.method === 'PUT')?.body ?? '{}')).toMatchObject({ maxFutureAppointmentsPerUser: null });
  });

  check(103, async () => {
    const settings = settingsScreen(admin.page);
    const field = settings.field('cancellationNoticeHours');
    const changed = String(Number(found.cancellationNoticeHours) + 1);
    await offline(admin, true);
    await field.fill(changed);
    await settings.save.click();
    await says(settings.failure, words.failures.reasons.network);
    await holds(field, changed);
    await gone(settings.saved);
    await offline(admin, false);
    await settings.save.click();
    await shown(settings.saved);
    await says(settings.failure, '');
  });

  check(104, async () => {
    const settings = settingsScreen(admin.page);
    await settings.field('bookingHorizonDays').fill('3');
    await settings.save.click();
    await shown(settings.saved);
    alice = await windowOf('alice');
    const week = weekScreen(alice.page);
    const calendars = calendarsScreen(alice.page);
    await calendars.row('Studio Ada').open.click();
    await week.loaded();
    // No free slot later than three days from today, in this week or in the next.
    const horizon = addDays(TODAY, 3);
    for (const monday of [DATES.monday, DATES.nextMonday]) {
      await showWeekOf(alice, monday);
      for (let weekday = 0; weekday < 7; weekday += 1) {
        const date = addDays(monday, weekday);
        if (date > horizon) await becomes(() => week.slotsOf(date).count(), 0);
      }
    }
    // The setting is this calendar's: in "Studio Bruno" next week has its free slots.
    await frame(alice.page).toCalendars.click();
    await calendars.row('Studio Bruno').open.click();
    await week.loaded();
    await showWeekOf(alice, DATES.nextMonday);
    await becomes(async () => (await week.slots.count()) > 0, true);
    await becomes(async () => (await alice!.page.evaluate(() => location.hash)).includes(BRUNO), true);
    await settings.field('bookingHorizonDays').fill(String(found.bookingHorizonDays));
    await settings.save.click();
    await shown(settings.saved);
  });

  check(105, async () => {
    const settings = settingsScreen(admin.page);
    for (const name of SETTINGS) {
      if (found[name] !== null) await settings.field(name).fill(String(found[name]));
    }
    await settings.noLimit.setChecked(found.maxFutureAppointmentsPerUser === null);
    await settings.save.click();
    await shown(settings.saved);
    await says(settings.saved, words.html.settings.saved);
    expect(await readSettings(admin)).toEqual(found);
  });

  check(106, async () => {
    const { daily } = settingsScreen(admin.page);
    await shown(daily.form);
    await says(daily.enabledLabel, words.html.daily.enabled);
    await becomes(() => daily.enabled.isChecked(), true);
    await says(daily.hourLabel, words.html.daily.hour);
    await holds(daily.hour, '07:00');
    await says(daily.range, words.settings.daily.rangeIn(ZONE));
    await says(daily.about, words.html.daily.about);
    await says(daily.save, words.html.daily.submit);
  });

  check(107, async () => {
    const { page } = admin;
    const { daily } = settingsScreen(page);
    const from = mark(admin);
    for (const hour of ['7:30', '24']) {
      await typeIn(page, daily.hour, hour);
      await press(page, daily.save);
      await says(daily.refusal, words.settings.daily.refusal);
      await becomes(async () => (await daily.hour.getAttribute('aria-invalid')) === 'true', true);
      await gone(daily.saved);
    }
    expect(since(admin, from)).toEqual([]);
  });

  check(108, async () => {
    const { page } = admin;
    const settings = settingsScreen(page);
    const { daily } = settings;
    const hour = clock().slice(0, 2);
    dailyHour = hour;
    const from = mark(admin);
    await typeIn(page, daily.hour, hour);
    await press(page, daily.save);
    await shown(daily.saved);
    await says(daily.saved, words.html.daily.saved);
    await holds(daily.hour, `${hour}:00`);
    await says(daily.refusal, '');
    // One PUT of the mail's settings, then one GET of the same; the calendar's own settings
    // above sent nothing and are as they were.
    await becomes(() => since(admin, from).map(inWords), [`PUT /api/calendars/${ADA}/mail/settings 200`, `GET /api/calendars/${ADA}/mail/settings 200`]);
    expect(await readSettings(admin)).toEqual(found);
    // An edit takes the sentence away.
    await tabTo(page, daily.hour);
    await page.keyboard.type('1');
    await gone(daily.saved);
    await typeIn(page, daily.hour, `${hour}:00`);
  });

  check(109, async () => {
    const printed = startDailyMail();
    // The starter sends at the hour it runs in: when the clock has left the hour check 108 saved,
    // "Studio Ada" is not due, and the result is "run again", not "no".
    if (clock().slice(0, 2) !== dailyHour) throw new Error(`The hour turned after check 108 saved ${dailyHour}:00: run this file again.`);
    // The starter goes over every calendar.
    expect(printed).toMatch(/"outcome":\s*"started"/);
    expect(printed).toMatch(/"calendarCount":\s*2/);
    // "Studio Ada", whose hour has come, gets its mail, to its Administrator, with two files.
    await becomes(async () => (await mailsTo(mailOf('admin'))).length, 1);
    const [mail] = await mailsTo(mailOf('admin'));
    expect(mail!.subject).toContain('"Studio Ada"');
    const lastMonth = `${addDays(`${TODAY.slice(0, 8)}01`, -1).slice(0, 8)}01`;
    const files = mail!.attachments.map((attachment) => attachment.fileName).sort();
    expect(files).toHaveLength(2);
    const backupFile = files.find((file) => file.includes(lastMonth))!;
    const nextFile = files.find((file) => file.includes(TODAY))!;
    expect(new Set([backupFile, nextFile]).size).toBe(2);
    for (const file of files) expect(file).toMatch(/\.xlsx$/);
    // The next seven days: the booked appointments, each with its person after the type.
    const columns = mailWords.headings;
    const next = await sheetOf(mail!, nextFile);
    const headings = next.rows[0]!;
    expect(headings.slice(headings.indexOf(columns.type), headings.indexOf(columns.type) + 4)).toEqual([columns.type, columns.email, columns.givenName, columns.familyName]);
    const backup = await sheetOf(mail!, backupFile);
    // Only the appointments of "Studio Ada": `alice`'s of the other calendar is in neither file.
    for (const sheet of [next, backup]) {
      const notes = sheet.rows.slice(1).map((row) => row[sheet.rows[0]!.indexOf(columns.note)]);
      expect(notes).not.toContain('In the other calendar');
      for (const row of sheet.rows.slice(1)) expect(row[sheet.rows[0]!.indexOf(columns.email)]).toBe(mailOf('alice'));
    }
    expect(backup.rows.length).toBeGreaterThanOrEqual(next.rows.length);
    expect(backup.rows.length).toBeGreaterThan(1);
    // "Studio Bruno" gets its own, to its own Administrator, in its own hour only: 07:00.
    const brunos = await mailsTo(mailOf('bruno'));
    expect(brunos.length).toBe(clock().slice(0, 2) === '07' ? 1 : 0);
    for (const one of brunos) expect(one.subject).toContain('"Studio Bruno"');
  });

  check(110, async () => {
    const before = [(await mailsTo(mailOf('admin'))).length, (await mailsTo(mailOf('bruno'))).length];
    const printed = startDailyMail();
    expect(printed).toMatch(/"outcome":\s*"started"/);
    // The page's own mail on demand shows that the mailer has worked through what came before
    // it: one mail more to `admin`, and it is not a second daily one.
    const week = weekScreen(admin.page);
    await frame(admin.page).link(words.frame.nav.week).click();
    await week.loaded();
    await week.mailOpen.click();
    await week.mail.send.click();
    await becomes(async () => (await mailsTo(mailOf('admin'))).length, before[0]! + 1);
    const subjects = (await mailsTo(mailOf('admin'))).map((mail) => mail.subject);
    expect(subjects.filter((subject) => subject === subjects[0])).toHaveLength(1);
    expect((await mailsTo(mailOf('bruno'))).length).toBe(before[1]);
    await week.mail.close.click();
    await frame(admin.page).link(words.frame.nav.settings).click();
    await shown(settingsScreen(admin.page).form);
  });

  check(111, async () => {
    const { daily } = settingsScreen(admin.page);
    // The part fits the window under the calendar's settings, at a phone's width as at a desk's.
    await shown(daily.form);
    for (const thing of [daily.hour, daily.range, daily.about, daily.save]) expect(await withinWidth(thing)).toBe(true);
    expect(await pageScrollsSideways(admin.page)).toBe(false);
  });

  check(112, async () => {
    const { page } = admin;
    const { naming } = settingsScreen(page);
    await holds(naming.name, 'Studio Ada');
    await says(naming.label, words.html.availability.name);
    await says(naming.save, words.html.settings.saveName);
    let from = mark(admin);
    await typeIn(page, naming.name, '');
    await press(page, naming.save);
    await says(naming.refusal, words.all.nameRefusal(60));
    expect(await inRed(naming.refusal)).toBe(true);
    expect(since(admin, from)).toEqual([]);
    from = mark(admin);
    await typeIn(page, naming.name, 'studio bruno');
    await press(page, naming.save);
    await says(naming.failure, words.failures.reasons.calendar_name_taken);
    await becomes(() => since(admin, from).map(inWords), [`PUT /api/calendars/${ADA} 409`]);
    await says(frame(page).calendarName, 'Studio Ada');
    await typeIn(page, naming.name, 'Studio Ada');
    await gone(naming.saved);
  });

  // The two lines the Administrator types as the calendar's notice, and the request of a save.
  const NOTICE = ['Studio Ada keeps your appointments.', 'Write to the desk.'];
  const count = (used: number): string => words.settings.privacy.count(used, 5000);

  check('112a', async () => {
    const { page } = admin;
    const { noticing } = settingsScreen(page);
    await says(noticing.about, words.html.settings.privacyAbout);
    await says(noticing.label, words.html.settings.privacyLabel);
    await holds(noticing.text, '');
    await says(noticing.count, count(0));
    await says(noticing.save, words.html.settings.savePrivacy);
    const from = mark(admin);
    await typeIn(page, noticing.text, NOTICE.join('\n'));
    await says(noticing.count, count(54));
    await press(page, noticing.save);
    await says(noticing.saved, words.html.settings.privacySaved);
    await becomes(() => since(admin, from).map(inWords), [`PUT /api/calendars/${ADA}/privacy 200`]);
    await holds(noticing.text, NOTICE.join('\n'));
    await tabTo(page, noticing.text);
    await page.keyboard.press('End');
    await page.keyboard.type('x');
    await gone(noticing.saved);
    await page.keyboard.press('Backspace');
  });

  check('112b', async () => {
    const { page } = admin;
    const own = calendarPrivacy(page);
    const from = mark(admin);
    await says(own.fromFrame, words.html.calendarPrivacy.open);
    await press(page, own.fromFrame);
    await shown(own.dialog);
    await says(own.title, words.html.calendarPrivacy.open);
    await says(own.name, 'Studio Ada');
    await says(own.notice, NOTICE.join('\n'));
    await becomes(() => since(admin, from).map(inWords), [`GET /api/calendars/${ADA}/privacy 200`]);
    await keyboardOn(own.close);
    await page.keyboard.press('Escape');
    await gone(own.dialog);
    await keyboardOn(own.fromFrame);
  });

  check('112c', async () => {
    const { page } = admin;
    const { noticing } = settingsScreen(page);
    const own = calendarPrivacy(page);
    const from = mark(admin);
    await typeIn(page, noticing.text, '');
    await press(page, noticing.save);
    await says(noticing.saved, words.html.settings.privacySaved);
    await becomes(() => since(admin, from).map(inWords), [`PUT /api/calendars/${ADA}/privacy 200`]);
    await says(noticing.count, count(0));
    await press(page, own.fromFrame);
    await says(own.none, words.html.calendarPrivacy.none);
    await gone(own.notice);
    await press(page, own.close);
    await gone(own.dialog);
  });

  // The browser's own lines: the save that found no network and the reading of the settings
  // the page tries after it, and the name another calendar has.
  consoleIsClean(() => [admin, ...(alice ? [alice] : [])], [{ line: /ERR_INTERNET_DISCONNECTED/, times: 2 }, { line: /status of 409/, times: 1 }]);
});
