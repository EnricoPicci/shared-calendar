import { assistantTexts, maskAddress, toInstant } from '@shared-calendar/shared';
import { assistantPanel } from './page/assistant';
import { availabilityScreen } from './page/availability';
import { calendarsScreen } from './page/calendars';
import { detailDialog } from './page/detail';
import { firstSignIn } from './page/first';
import { addressOf, frame, framesSeen, watchFrame } from './page/frame';
import { loginScreen, pageLanguage, rememberedLanguage } from './page/login';
import { meScreen } from './page/me';
import { settingsScreen } from './page/settings';
import { usersScreen } from './page/users';
import { weekScreen, weekLabel } from './page/week';
import { firstOfMonthBefore } from './dates';
import { apiAs, personOfTheRun, setTemporaryPassword, startDailyMail } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, BRUNO, DATES, TAG, TODAY, ZONE, addDays, useOneDay } from './support/days';
import { POSTAL, cancelAt, comeIn, showDate, showWeekOf } from './support/flows';
import { choose, press, tabTo, typeIn } from './support/keyboard';
import { calendarSubject, dailySubject, mailsTo, mailWords, mineSubject, sheetOf } from './support/mail';
import { MODE } from './support/mode';
import { needsOf } from './support/password';
import { becomes, gone, holds, outOfUse, says, saysInOneLine, saysLike, shaped, shown } from './support/see';
import { signIn } from './support/session';
import { PASSWORDS, addressOf as mailOf, useReset } from './support/stack';
import { hold, mark, offline, openWindow, rememberLoad, since, useBrowser, type Window } from './support/window';
import { LANGUAGE_NAMES, OTHER_LANGUAGE, otherWords, words } from './support/words';

// "The languages" of docs/FRONTEND_WALK.md section 6.7, the checks of the two languages
// themselves: the sign-in screen's list, the account's language, "Language" in "My details", the
// Italian words of the screens of several calendars, the dates, a failure, the assistant's panel,
// the mails and their files. The file is walked in Italian (`1280 it`): `words` are the Italian
// texts and `english` the English ones, and its first window is that of a browser whose own
// language is English, as the document's private window is. The look of every screen in each
// language and at each width is 6-7-every-screen.walk.ts.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.7 The languages', () => {
  useReset();
  useBrowser();
  useOneDay();

  const english = otherWords;
  // Three people invited to "Studio Ada": the first comes in and stays, the second comes in and
  // declines, the third is left invited.
  const stays = personOfTheRun('l');
  const declines = personOfTheRun('i');
  const waits = personOfTheRun('j');
  const NOTE = `walk-${TAG} lingua`;
  const monday = DATES.nextMonday;
  const sunday = addDays(monday, 6);
  const tuesday = addDays(monday, 1);
  const GERMAN = 'Guten Tag, hören Sie mich?';

  // The private window, of a browser in English; then one each for the person who declines, for
  // `alice` and for the person who stays.
  let first: Window;
  let second: Window;
  let hers: Window;
  let theirs: Window;
  // Where the requests of the first sign-in of the person who stays begin.
  let firstSignInFrom = 0;
  beforeAll(async () => {
    const admin = await apiAs('admin');
    for (const person of [stays, declines, waits]) await admin('POST', `/calendars/${ADA}/users`, { email: person.email });
    // `admin` holds English: an account takes the language of the page it first signs in on.
    const once = await openWindow('en-GB');
    await signIn(once, 'admin');
    await becomes(() => toCognito(once, 0).filter((request) => request.startsWith('UpdateUserAttributes')), ['UpdateUserAttributes 200']);
    await once.page.context().close();
    first = await openWindow('en-GB');
  }, 120_000);

  // The requests a window sent to Cognito since a moment: `GetUser 200`.
  const toCognito = (window: Window, from: number): string[] =>
    since(window, from)
      .filter((request) => request.path.startsWith('/cognito'))
      .map((request) => `${request.target} ${request.status ?? 'no answer yet'}`);
  const written = (window: Window, from: number): string[] => toCognito(window, from).filter((request) => request.startsWith('UpdateUserAttributes'));
  const toAssistant = (window: Window, from: number) => since(window, from).filter((request) => request.path.startsWith('/api/assistant'));
  // The sign-in screen says its five things in a language.
  const signInScreenIn = async (window: Window, texts: typeof words): Promise<void> => {
    const login = loginScreen(window.page);
    await says(login.title, texts.html.frame.title);
    await says(login.emailLabel, texts.html.login.email);
    await says(login.passwordLabel, texts.html.login.password);
    await says(login.signIn, texts.html.login.signIn);
    await says(login.languageLabel, texts.html.login.language);
  };
  const lowerCase = (text: string): void => expect(text).toBe(text.toLowerCase());

  check(261, async () => {
    const { page } = first;
    const login = loginScreen(page);
    await shown(login.form);
    await tabTo(page, login.languageList);
    await says(login.languageLabel, english.html.login.language);
    await becomes(() => login.languages.allInnerTexts(), [LANGUAGE_NAMES.en, LANGUAGE_NAMES.it]);
    await holds(login.languageList, OTHER_LANGUAGE);
    // Under the form.
    const [form, language] = [(await login.form.boundingBox())!, (await login.language.boundingBox())!];
    expect(language.y).toBeGreaterThanOrEqual(form.y + form.height - 1);
  });

  check(262, async () => {
    const { page } = first;
    const login = loginScreen(page);
    await typeIn(page, login.email, mailOf('alice'));
    await typeIn(page, login.password, 'Wrong-Pass-1!');
    await press(page, login.signIn);
    await says(login.error, english.failures.reasons.invalid_credentials);
    const sameLoad = await rememberLoad(first);
    await choose(page, login.languageList, LANGUAGE_NAMES[MODE.language]);
    await signInScreenIn(first, words);
    await says(login.error, words.failures.reasons.invalid_credentials);
    await holds(login.email, mailOf('alice'));
    await holds(login.password, 'Wrong-Pass-1!');
    expect(await pageLanguage(page)).toBe(MODE.language);
    expect(await sameLoad()).toBe(true);
    // The two languages do say these things in different words.
    expect(words.html.login.signIn).not.toBe(english.html.login.signIn);
  });

  check(263, async () => {
    const { page } = first;
    const login = loginScreen(page);
    await page.reload();
    await shown(login.form);
    await signInScreenIn(first, words);
    await holds(login.languageList, MODE.language);
    expect(await rememberedLanguage(page)).toBe(MODE.language);
    await login.languageList.selectOption(OTHER_LANGUAGE);
    await signInScreenIn(first, english);
    await page.reload();
    await shown(login.form);
    await signInScreenIn(first, english);
    await holds(login.languageList, OTHER_LANGUAGE);
    await login.languageList.selectOption(MODE.language);
    await signInScreenIn(first, words);
  });

  check(264, async () => {
    // A browser whose first language is Italian, then one whose first language is neither.
    const italian = await openWindow('it-IT');
    await signInScreenIn(italian, words);
    await holds(loginScreen(italian.page).languageList, MODE.language);
    await italian.page.context().close();
    const german = await openWindow('de-DE');
    await signInScreenIn(german, english);
    await holds(loginScreen(german.page).languageList, OTHER_LANGUAGE);
    await german.page.context().close();
  });

  check(265, async () => {
    const { page } = first;
    const login = loginScreen(page);
    const app = frame(page);
    await holds(login.languageList, MODE.language);
    await watchFrame(page);
    const from = mark(first);
    // The reading of the account's language is held: the frame waits for it.
    const release = await hold(first, '**/cognito/**', 'GetUser');
    await login.email.fill(mailOf('admin'));
    await login.password.fill(PASSWORDS.admin);
    await login.signIn.click();
    await becomes(() => toCognito(first, from).filter((request) => request.startsWith('GetUser')), ['GetUser no answer yet']);
    expect(await app.root.isVisible()).toBe(false);
    await release();
    await shown(app.root);
    await weekScreen(page).loaded();
    await says(app.role, english.frame.roles.admin);
    await becomes(() => app.links.first().innerText(), english.frame.nav.week);
    // In English from the first moment: the frame never showed an Italian word.
    expect(await framesSeen(page)).toEqual([english.frame.roles.admin, english.frame.nav.week]);
    expect(toCognito(first, from).filter((request) => request.startsWith('GetUser'))).toEqual(['GetUser 200']);
    expect(written(first, from)).toEqual([]);
    await app.signOut.click();
    await shown(login.form);
    await signInScreenIn(first, english);
    expect(await rememberedLanguage(page)).toBe(OTHER_LANGUAGE);
  });

  check(266, async () => {
    const { page } = first;
    const login = loginScreen(page);
    const { choose: choosing, details, invitations } = firstSignIn(page);
    const calendars = calendarsScreen(page);
    const app = frame(page);
    const temporary = `${stays.password.slice(0, -1)}#`;
    await login.languageList.selectOption(MODE.language);
    await page.reload();
    await shown(login.form);
    await setTemporaryPassword(stays.email, temporary);
    firstSignInFrom = mark(first);
    await login.email.fill(stays.email);
    await login.password.fill(temporary);
    await login.signIn.click();
    // "Choose your password", its conditions too, and no list of languages.
    await says(choosing.heading, words.html.choose.heading);
    await becomes(() => choosing.needs.allInnerTexts(), needsOf(''));
    await gone(login.language);
    await choosing.next.fill(stays.password);
    await choosing.again.fill(stays.password);
    await says(choosing.submit, words.html.choose.submit);
    await choosing.submit.click();
    // "Your details", alone.
    await says(details.heading, words.html.details.heading);
    await says(details.about, words.html.details.about);
    await becomes(() => details.labels.allInnerTexts(), [words.html.profile.givenName, words.html.profile.familyName, words.html.profile.address]);
    await gone(app.root);
    await details.givenName.fill('Walk');
    await details.familyName.fill(`${TAG}-l`);
    await details.address.fill(POSTAL);
    await says(details.save, words.html.common.save);
    await details.save.click();
    // "Calendars", with the invitation.
    await says(calendars.heading, words.html.calendars.heading);
    await says(invitations.heading, words.html.calendars.invitations);
    const invitation = invitations.row('Studio Ada');
    await says(invitation.role, words.frame.roles.user);
    await says(invitation.accept, words.html.calendars.accept);
    await says(invitation.decline, words.html.calendars.decline);
    await invitation.accept.click();
    const row = calendars.row('Studio Ada');
    await says(row.open, words.html.calendars.open);
    await row.open.click();
    await weekScreen(page).loaded();
    await says(app.role, words.frame.roles.user);
    await becomes(() => app.links.allInnerTexts(), [words.frame.nav.week, words.frame.nav.appointments, words.frame.nav.me, words.frame.nav.password]);
    await says(app.toCalendars, words.html.frame.calendars);
    await says(app.signOut, words.html.frame.signOut);
  });

  check(267, async () => {
    const { page } = first;
    const login = loginScreen(page);
    const app = frame(page);
    // After the answer to the new password: the account's language read, found empty, written.
    const afterTheChallenge = (): string[] => {
      const all = toCognito(first, firstSignInFrom);
      return all.slice(all.findIndex((request) => request.startsWith('RespondToAuthChallenge')) + 1);
    };
    await becomes(() => written(first, firstSignInFrom), ['UpdateUserAttributes 200']);
    expect(afterTheChallenge()[0]).toBe('GetUser 200');
    await app.signOut.click();
    await shown(login.form);
    await login.languageList.selectOption(OTHER_LANGUAGE);
    await signInScreenIn(first, english);
    await watchFrame(page);
    const from = mark(first);
    await login.email.fill(stays.email);
    await login.password.fill(stays.password);
    await login.signIn.click();
    await shown(app.root);
    await weekScreen(page).loaded();
    await says(app.role, words.frame.roles.user);
    expect(await framesSeen(page)).toEqual([words.frame.roles.user, words.frame.nav.week]);
    expect(written(first, from)).toEqual([]);
    await app.signOut.click();
    await shown(login.form);
    await signInScreenIn(first, words);
  });

  check(268, async () => {
    const { page } = first;
    const login = loginScreen(page);
    const app = frame(page);
    const me = meScreen(page);
    await typeIn(page, login.email, stays.email);
    await typeIn(page, login.password, stays.password);
    await press(page, login.signIn);
    await weekScreen(page).loaded();
    await press(page, app.link(words.frame.nav.me));
    await shown(me.root);
    await says(me.askEdit, words.html.common.edit);
    await says(me.languageLabel, words.html.me.language);
    await holds(me.language, MODE.language);
    const address = await addressOf(page);
    // The other language, chosen in the list by its first letter; the call to Cognito is held,
    // so that the list is looked at while the call is under way.
    const from = mark(first);
    const release = await hold(first, '**/cognito/**', 'UpdateUserAttributes');
    await tabTo(page, me.language);
    await page.keyboard.type(LANGUAGE_NAMES[OTHER_LANGUAGE].slice(0, 1));
    await outOfUse(me.language);
    await release();
    await says(me.heading, english.html.me.heading);
    await says(me.languageLabel, english.html.me.language);
    await holds(me.language, OTHER_LANGUAGE);
    await says(app.role, english.frame.roles.user);
    await becomes(() => addressOf(page), address);
    await becomes(() => toCognito(first, from), ['UpdateUserAttributes 200']);
    await tabTo(page, me.language);
    await page.keyboard.type(LANGUAGE_NAMES[MODE.language].slice(0, 1));
    await says(me.heading, words.html.me.heading);
    await holds(me.language, MODE.language);
    await becomes(() => addressOf(page), address);
  });

  check(269, async () => {
    const me = meScreen(first.page);
    await offline(first, true);
    await me.language.selectOption(OTHER_LANGUAGE);
    await says(me.languageRefusal, words.profile.languageNotSaved(words.failures.reasons.network));
    await holds(me.language, MODE.language);
    await says(me.heading, words.html.me.heading);
    await offline(first, false);
  });

  check(270, async () => {
    const { page } = first;
    const login = loginScreen(page);
    const app = frame(page);
    const me = meScreen(page);
    const week = weekScreen(page);
    await press(page, app.signOut);
    await shown(login.form);
    await typeIn(page, login.email, mailOf('admin'));
    await typeIn(page, login.password, PASSWORDS.admin);
    await press(page, login.signIn);
    // The sign-out kept the screen: "My details", in the language `admin` holds.
    await shown(me.root);
    await says(me.heading, english.html.me.heading);
    await says(me.askEdit, english.html.common.edit);
    await says(me.languageLabel, english.html.me.language);
    await holds(me.language, OTHER_LANGUAGE);
    // "Language" stands under the details.
    expect((await me.languageLabel.boundingBox())!.y).toBeGreaterThan((await me.address.boundingBox())!.y);
    const address = await addressOf(page);
    await choose(page, me.language, LANGUAGE_NAMES[MODE.language]);
    const { nav } = words.frame;
    await becomes(() => app.links.allInnerTexts(), [nav.week, nav.settings, nav.users, nav.availability, nav.me, nav.password]);
    await says(app.role, words.frame.roles.admin);
    await says(me.heading, words.html.me.heading);
    await says(me.askEdit, words.html.common.edit);
    await says(me.languageLabel, words.html.me.language);
    await holds(me.language, MODE.language);
    await becomes(() => addressOf(page), address);
    // The appointment the mail of check 280 shows, booked by keyboard.
    await showWeekOf(first, monday, 'keyboard');
    await press(page, week.slot(monday, '09:00'));
    await shown(week.book.dialog);
    await choose(page, week.book.forUser, stays.shownAs);
    await typeIn(page, week.book.note, NOTE);
    await press(page, week.book.submit);
    await gone(week.book.dialog);
    await says(week.appointment(monday, '09:00').who, stays.shownAs);
  });

  check(273, async () => {
    // A person with an invitation and no calendar, in a browser whose language is Italian.
    second = await openWindow();
    await comeIn(second, declines, `${TAG}-i`, 'keyboard');
    const waiting = firstSignIn(second.page).invitations;
    const none = calendarsScreen(second.page);
    await says(none.heading, words.html.calendars.heading);
    await says(waiting.heading, words.html.calendars.invitations);
    await says(waiting.row('Studio Ada').accept, words.html.calendars.accept);
    await says(waiting.row('Studio Ada').decline, words.html.calendars.decline);
    await says(none.none, words.calendars.none);
    await press(second.page, waiting.row('Studio Ada').decline);
    await becomes(() => waiting.rows.count(), 0);
    // `alice`, who takes the language of the page at this first sign-in.
    hers = await openWindow();
    const login = loginScreen(hers.page);
    const calendars = calendarsScreen(hers.page);
    const week = weekScreen(hers.page);
    await typeIn(hers.page, login.email, mailOf('alice'));
    await typeIn(hers.page, login.password, PASSWORDS.alice);
    await press(hers.page, login.signIn);
    await says(calendars.heading, words.html.calendars.heading);
    await says(calendars.yoursHeading, words.html.calendars.yours);
    const row = calendars.row('Studio Ada');
    await says(row.open, words.html.calendars.open);
    await says(row.leave, words.html.calendars.leave);
    await press(hers.page, row.leave);
    await says(calendars.leaving.title, words.html.calendars.leaveTitle);
    await says(calendars.leaving.stay, words.html.calendars.stay);
    await press(hers.page, calendars.leaving.stay);
    await gone(calendars.leaving.dialog);
    await press(hers.page, row.open);
    await week.loaded();
    await showWeekOf(hers, tuesday, 'keyboard');
    await saysInOneLine(week.elsewhere(tuesday, '09:00'), `09:00–10:00 ${words.html.week.busyElsewhere}`);
    // "Users", as `admin`: the three states, and a waiting row's two buttons.
    const users = usersScreen(first.page);
    await press(first.page, frame(first.page).link(words.frame.nav.users));
    await says(users.row(stays.shownAs).status, words.users.status.accepted);
    await says(users.row(declines.email).status, words.users.status.declined);
    await says(users.row(waits.email).status, words.users.status.pending);
    await says(users.row(waits.email).resend, words.html.users.resend);
    await says(users.row(waits.email).remove, words.html.users.remove);
  });

  check(274, async () => {
    const { page } = first;
    const week = weekScreen(page);
    const availability = availabilityScreen(page);
    const { dates } = words;
    await showWeekOf(first, monday);
    // The week's label and its days, in small letters.
    await says(week.label, weekLabel(monday));
    lowerCase(weekLabel(monday));
    const days = [0, 1, 2, 3, 4, 5, 6].map((day) => dates.shortDate(addDays(monday, day)));
    await becomes(() => week.dayNames.allInnerTexts(), days);
    days.forEach(lowerCase);
    // The times as in every language, and the legend sorted by name.
    expect(await week.slotTimesOf(tuesday).first().innerText()).toMatch(/^\d\d:\d\d–\d\d:\d\d$/);
    await becomes(() => week.legend.allInnerTexts(), ['Piscina', 'Studio']);
    // Who booked, and when, in the detail of an appointment `alice` booked herself.
    const own = detailDialog(hers.page);
    await weekScreen(hers.page).appointments.first().click();
    await shown(own.dialog);
    await saysLike(
      own.booked,
      shaped((when) => words.appointment.bookedBy(words.appointment.byYou, when)),
    );
    await own.close.click();
    await gone(own.dialog);
    // A date in full under "A single date", and the days of a pattern.
    await frame(page).link(words.frame.nav.availability).click();
    await showDate(first, DATES.walkDate);
    await says(availability.date.inWords, dates.fullDate(DATES.walkDate));
    lowerCase(dates.fullDate(DATES.walkDate));
    const weekdays = [1, 2, 3, 4, 5, 6, 7].map((weekday) => dates.weekdayName(weekday));
    await becomes(() => availability.patterns.create.weekdayNames.allInnerTexts(), weekdays);
    weekdays.forEach(lowerCase);
    // The two languages do write a date in different words.
    expect(dates.fullDate(DATES.walkDate)).not.toBe(english.dates.fullDate(DATES.walkDate));
  });

  check(276, async () => {
    const week = weekScreen(first.page);
    await showWeekOf(first, DATES.monday);
    await offline(first, true);
    await week.next.click();
    await says(week.failure, words.failures.reasons.network);
    await offline(first, false);
    await week.today.click();
    await week.shows(DATES.monday);
    await gone(week.failure);
  });

  check(278, async () => {
    theirs = await openWindow();
    await signIn(theirs, stays);
    const panel = assistantPanel(theirs.page);
    await weekScreen(theirs.page).loaded();
    const from = mark(theirs);
    await panel.heading.click();
    await shown(panel.talk);
    await says(panel.heading, words.html.assistant.toggle);
    await says(panel.newConversation, words.html.assistant.end);
    await becomes(() => panel.headButtons.count(), 2);
    await says(panel.processed, words.html.assistant.processed);
    await says(panel.fieldLabel, words.html.assistant.message);
    await says(panel.send, words.html.assistant.send);
    await says(panel.remaining, words.assistant.remaining(10));
    await becomes(() => panel.messages.count(), 0);
    await becomes(() => toAssistant(theirs, from).map((request) => `${request.method} ${request.path} ${request.status}`), ['GET /api/assistant/conversation 200']);
  });

  check(279, async () => {
    const panel = assistantPanel(theirs.page);
    const notes = assistantTexts(MODE.language).notes;
    const from = mark(theirs);
    await panel.field.fill(GERMAN);
    await panel.send.click();
    await says(panel.remaining, words.assistant.remaining(9));
    const sent = toAssistant(theirs, from).find((request) => request.path === '/api/assistant/messages');
    expect((JSON.parse(sent?.body ?? '{}') as { language?: string }).language).toBe(MODE.language);
    // The fake answers with the application's own line about the conversation's language.
    const answer = await panel.lastText.innerText();
    expect(answer).toContain(`The language of this conversation is ${notes.name}`);
    expect(answer).toContain(notes.address);
    for (const term of Object.values(notes.words)) expect(answer).toContain(term);
    await panel.newConversation.click();
    await becomes(() => panel.messages.count(), 0);
    await panel.heading.click();
    await gone(panel.talk);
  });

  check(280, async () => {
    const { page } = theirs;
    const week = weekScreen(page);
    await showWeekOf(theirs, monday, 'keyboard');
    await press(page, week.mailOpen);
    await shown(week.mail.dialog);
    await holds(week.mail.from, monday);
    await holds(week.mail.to, sunday);
    await press(page, week.mail.send);
    await says(week.mail.sent, words.mail.sentTo(maskAddress(stays.email)));
    expect(maskAddress(stays.email)).toBe('w•••@example.com');
    await press(page, week.mail.close);
    await gone(week.mail.dialog);
    // The mail and its file, in the language the account holds.
    await becomes(async () => (await mailsTo(stays.email)).length, 1);
    const [mail] = await mailsTo(stays.email);
    expect(mail!.subject).toBe(mineSubject(monday, sunday));
    expect(mail!.text).toContain(mailWords.footer);
    const fileName = mailWords.files.mine(monday, sunday);
    expect(mail!.attachments.map((file) => file.fileName)).toEqual([fileName]);
    const sheet = await sheetOf(mail!, fileName);
    expect(sheet.name).toBe(mailWords.sheet);
    const { date, start, end, type, status, cancelReason, note, bookedAt } = mailWords.headings;
    const [headings, ...rows] = sheet.rows;
    expect(headings).toEqual([date, start, end, type, status, cancelReason, note, bookedAt]);
    // The appointment's row: the date and the times written as in every language.
    expect(rows.filter((row) => row[6] === NOTE).map((row) => [row[0], row[1], row[2], row[3], row[4]])).toEqual([[monday, '09:00', '10:00', 'Studio', mailWords.statuses.booked]]);
  });

  check(281, async () => {
    const { page } = first;
    const week = weekScreen(page);
    const settings = settingsScreen(page);
    const mails = (): ReturnType<typeof mailsTo> => mailsTo(mailOf('admin'));
    // The mail of two dates, of the whole calendar.
    await week.mailOpen.click();
    await shown(week.mail.dialog);
    const [from, to] = [await week.mail.from.inputValue(), await week.mail.to.inputValue()];
    await week.mail.send.click();
    await says(week.mail.sent, words.mail.sentTo(maskAddress(mailOf('admin'))));
    await week.mail.close.click();
    await becomes(async () => (await mails()).length, 1);
    const [asked] = await mails();
    expect(asked!.subject).toBe(calendarSubject('Studio Ada', from, to));
    const askedFile = mailWords.files.calendar(from, to);
    expect(asked!.attachments.map((file) => file.fileName)).toEqual([askedFile]);
    const columns = mailWords.headings;
    const headings = (await sheetOf(asked!, askedFile)).rows[0]!;
    expect(headings.slice(headings.indexOf(columns.type), headings.indexOf(columns.type) + 4)).toEqual([columns.type, columns.email, columns.givenName, columns.familyName]);
    // The daily mail, started for tomorrow at the hour "Daily e-mail" holds.
    await frame(page).link(words.frame.nav.settings).click();
    await shown(settings.daily.form);
    const hour = (await settings.daily.hour.inputValue()).slice(0, 5);
    const tomorrow = addDays(TODAY, 1);
    const hourOfBruno = `${String((await (await apiAs('bruno'))('GET', `/calendars/${BRUNO}/mail/settings`)).dailyHour).padStart(2, '0')}:00`;
    for (const time of new Set([hour, hourOfBruno])) expect(startDailyMail(toInstant(tomorrow, time, ZONE))).toMatch(/"outcome":\s*"started"/);
    await becomes(async () => (await mails()).length, 2);
    const daily = (await mails())[1]!;
    expect(daily.subject).toBe(dailySubject(MODE.language, 'Studio Ada', tomorrow));
    const files = [mailWords.files.next7Days(tomorrow), mailWords.files.backup(firstOfMonthBefore(tomorrow))];
    expect(daily.attachments.map((file) => file.fileName).sort()).toEqual([...files].sort());
    for (const file of files) {
      const sheet = await sheetOf(daily, file);
      expect(sheet.name).toBe(mailWords.sheet);
      expect(sheet.rows[0]![0]).toBe(columns.date);
    }
    // "Studio Bruno"'s goes to `bruno`, who holds no language: in the installation's, English.
    await becomes(async () => (await mailsTo(mailOf('bruno'))).length, 1);
    expect((await mailsTo(mailOf('bruno')))[0]!.subject).toBe(dailySubject(OTHER_LANGUAGE, 'Studio Bruno', tomorrow));
  });

  check(282, async () => {
    const { page } = first;
    const app = frame(page);
    const users = usersScreen(page);
    const login = loginScreen(page);
    await cancelAt(first, monday, '09:00');
    await app.link(words.frame.nav.users).click();
    for (const person of [stays.shownAs, declines.email, waits.email]) {
      await users.row(person).remove.click();
      await users.removing.remove.click();
      await becomes(() => users.row(person).count(), 0);
    }
    await becomes(() => users.names.allInnerTexts(), ['Alice Liddell', 'Carla Fracci']);
    // Each account back to English, then the sign-in screen.
    for (const window of [first, hers]) {
      const me = meScreen(window.page);
      await frame(window.page).link(words.frame.nav.me).click();
      await shown(me.root);
      await me.language.selectOption(OTHER_LANGUAGE);
      await says(me.heading, english.html.me.heading);
      await becomes(() => frame(window.page).links.last().innerText(), english.frame.nav.password);
    }
    await says(app.role, english.frame.roles.admin);
    await app.signOut.click();
    await shown(login.form);
    await signInScreenIn(first, english);
    await holds(login.languageList, OTHER_LANGUAGE);
  });

  // The refused sign-in of check 262, and the sign-out of check 267: cognito-local keeps no
  // record of a session that began with the choice of a password, and answers 400 when the page
  // revokes it. The two looks with no network, checks 269 and 276.
  consoleIsClean(() => [first, second, hers, theirs], [
    { line: /status of 400/, times: 2 },
    { line: /ERR_INTERNET_DISCONNECTED/, times: 2 },
  ]);
});
