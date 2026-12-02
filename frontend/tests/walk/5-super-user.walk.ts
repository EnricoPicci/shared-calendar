import { closingMailText } from '@shared-calendar/shared';
import { allCalendarsScreen } from './page/all';
import { assistantPanel } from './page/assistant';
import { availabilityScreen } from './page/availability';
import { calendarsScreen } from './page/calendars';
import { firstSignIn } from './page/first';
import { addressOf, frame, typeAddress } from './page/frame';
import { loginScreen } from './page/login';
import { meScreen } from './page/me';
import { passwordScreen } from './page/password';
import { settingsScreen } from './page/settings';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { personOfTheRun } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, TODAY, useOneDay } from './support/days';
import { comeIn, showWeekOf } from './support/flows';
import { choose, press, tabTo, typeIn } from './support/keyboard';
import { inGreen, inRed, insideWindow, pageScrollsSideways, withinWidth } from './support/layout';
import { mailsTo, mailWords } from './support/mail';
import { MODE } from './support/mode';
import { becomes, gone, holds, keyboardOn, says, shown } from './support/see';
import { PASSWORDS, addressOf as mailOf, useReset } from './support/stack';
import { inWords, mark, openWindow, since, useBrowser, type Window } from './support/window';
import { LANGUAGE_NAMES, OTHER_LANGUAGE, otherWords, words } from './support/words';

// "A super-user" of docs/FRONTEND_WALK.md section 5, checks 203 to 220: `superuser` makes a
// calendar of the run, renames it, sees it accepted and renamed by its Administrator in a second
// window, and deletes it. The two seeded calendars are never renamed, deleted or written in.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('5 A super-user', () => {
  useReset();
  useBrowser();
  useOneDay();

  const NAME = `Walk ${TAG}`;
  const keeper = personOfTheRun('z');
  const HELLO = 'Hello, can you hear me?';
  const HELLO_BACK = 'Hello. I am the assistant of the shared calendar.';

  let su: Window;
  let second: Window;
  // The identifier of the calendar of the run, read from its row's link.
  let calendarId = '';
  beforeAll(async () => {
    su = await openWindow();
    second = await openWindow();
  });

  const api = (from: number): string[] => since(su, from).filter((request) => request.path.startsWith('/api/')).map(inWords);
  const theRow = (name: string) => allCalendarsScreen(su.page).row(name);
  // The form filled by keyboard and "New calendar" pressed.
  const ask = async (name: string, email: string): Promise<void> => {
    const { create } = allCalendarsScreen(su.page);
    await typeIn(su.page, create.name, name);
    await typeIn(su.page, create.email, email);
    await press(su.page, create.submit);
    await shown(allCalendarsScreen(su.page).looking.dialog);
  };
  const toAllCalendars = async (): Promise<void> => {
    // Inside a calendar the way back is the header's link, outside one the navigation's.
    const app = frame(su.page);
    await ((await app.toCalendars.isVisible()) ? app.toCalendars : app.link(words.frame.nav.calendars)).click();
    await shown(allCalendarsScreen(su.page).root);
  };

  check(203, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const app = frame(page);
    const login = loginScreen(page);
    await page.reload();
    await shown(login.form);
    const from = mark(su);
    await typeIn(page, login.email, mailOf('superuser'));
    await typeIn(page, login.password, PASSWORDS.superuser);
    await press(page, login.signIn);
    await shown(all.root);
    await becomes(() => addressOf(page), '#/calendars');
    await says(all.heading, words.html.all.heading);
    await says(all.create.nameLabel, words.html.all.name);
    await says(all.create.emailLabel, words.html.all.keeperEmail);
    await says(all.create.submit, words.html.all.create);
    await becomes(() => all.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
    for (const [name, who] of [['Studio Ada', 'admin'], ['Studio Bruno', 'bruno']] as const) {
      const row = all.row(name);
      await says(row.keeper, words.all.administrator(mailOf(who), words.users.status.accepted));
      await says(row.users, words.all.users(2));
      await says(row.open, words.html.calendars.open);
      await says(row.rename, words.html.all.rename);
      await says(row.delete, words.html.common.delete);
      await gone(row.resend);
    }
    // The frame outside a calendar: three links, no calendar's name, no role, no link "Calendars".
    await becomes(() => app.links.allInnerTexts(), [words.frame.nav.calendars, words.frame.nav.me, words.frame.nav.password]);
    await says(app.calendarName, '');
    await gone(app.role);
    await gone(app.toCalendars);
    await shown(assistantPanel(page).heading);
    // The person, the calendars before anything is shown, and the calendars once more by the screen.
    await becomes(() => api(from), ['GET /api/me 200', 'GET /api/calendars 200', 'GET /api/calendars 200']);
  });

  check(204, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const { create } = all;
    const from = mark(su);
    await press(page, create.submit);
    await says(create.nameRefusal, words.all.nameRefusal(60));
    await says(create.emailRefusal, words.profile.email(254));
    expect(await inRed(create.nameRefusal)).toBe(true);
    expect(await inRed(create.emailRefusal)).toBe(true);
    await gone(all.looking.dialog);
    expect(since(su, from)).toEqual([]);
    // Each refusal goes as its own field becomes right.
    await typeIn(page, create.name, 'x');
    await says(create.nameRefusal, '');
    await says(create.emailRefusal, words.profile.email(254));
    await typeIn(page, create.email, 'x@example.com');
    await says(create.emailRefusal, '');
  });

  check(205, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const { looking } = all;
    const from = mark(su);
    await ask('studio ada', keeper.email);
    await says(looking.title, words.html.availability.confirmTitle);
    await says(looking.question, words.all.createQuestion('studio ada', keeper.email));
    await says(looking.back, words.html.common.back);
    await says(looking.confirm, words.html.common.confirm);
    await keyboardOn(looking.back);
    expect(since(su, from)).toEqual([]);
    await press(page, looking.confirm);
    await says(looking.failure, words.failures.reasons.calendar_name_taken);
    await shown(looking.title);
    await shown(looking.back);
    await shown(looking.confirm);
    await press(page, looking.back);
    await gone(looking.dialog);
    await holds(all.create.name, 'studio ada');
    await holds(all.create.email, keeper.email);
  });

  check(206, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const { looking } = all;
    await ask(NAME, mailOf('superuser'));
    await press(page, looking.confirm);
    await says(looking.failure, words.failures.reasons.administrator_not_allowed);
    await press(page, looking.back);
    await gone(looking.dialog);
    await becomes(() => all.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
  });

  check(207, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const { looking } = all;
    // With the spaces and the capitals: the question names both as they will be kept.
    await ask(` ${NAME} `, ` Walk-${TAG}-Z@Example.com `);
    await says(looking.question, words.all.createQuestion(NAME, keeper.email));
    const from = mark(su);
    await press(page, looking.confirm);
    await says(looking.answer, words.all.createdAnswer(NAME, keeper.email));
    await gone(looking.title);
    await gone(looking.back);
    await gone(looking.confirm);
    await keyboardOn(looking.close);
    await becomes(() => api(from).filter((request) => request.startsWith('POST')), ['POST /api/calendars 201']);
    await holds(all.create.name, '');
    await holds(all.create.email, '');
    await becomes(() => all.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno', NAME]);
    const row = theRow(NAME);
    await says(row.keeper, words.all.administrator(keeper.email, words.users.status.pending));
    await says(row.users, words.all.users(0));
    for (const button of [row.open, row.resend, row.rename, row.delete]) await shown(button);
    await says(row.resend, words.html.users.resend);
    await press(page, looking.close);
    await gone(looking.dialog);
    calendarId = ((await row.open.getAttribute('href')) ?? '').split('/')[2] ?? '';
    expect(calendarId).toMatch(/^[0-9A-Z]{26}$/);
  });

  check(208, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const { looking } = all;
    await press(page, theRow(NAME).resend);
    await shown(looking.dialog);
    await says(looking.question, words.all.resendQuestion(NAME, keeper.email));
    await press(page, looking.confirm);
    // cognito-local cannot send Cognito's invitation again to a person who never signed in.
    await says(looking.failure, words.failures.reasons.internal_error);
    await shown(looking.title);
    await shown(looking.back);
    await shown(looking.confirm);
    await press(page, looking.back);
    await gone(looking.dialog);
    for (const name of ['Studio Ada', 'Studio Bruno']) await gone(theRow(name).resend);
  });

  check(209, async () => {
    const { page } = su;
    const { renaming } = allCalendarsScreen(page);
    await press(page, theRow(NAME).rename);
    await shown(renaming.dialog);
    await says(renaming.title, words.html.all.renameTitle);
    await says(renaming.label, words.html.all.name);
    await holds(renaming.name, NAME);
    await keyboardOn(renaming.name);
    await says(renaming.cancel, words.html.common.cancel);
    await says(renaming.save, words.html.common.save);
    let from = mark(su);
    await typeIn(page, renaming.name, '');
    await press(page, renaming.save);
    await says(renaming.refusal, words.all.nameRefusal(60));
    expect(since(su, from)).toEqual([]);
    await typeIn(page, renaming.name, 'Studio Bruno');
    await press(page, renaming.save);
    await says(renaming.failure, words.failures.reasons.calendar_name_taken);
    await shown(renaming.dialog);
    await holds(renaming.name, 'Studio Bruno');
    from = mark(su);
    await typeIn(page, renaming.name, `${NAME} two`);
    await press(page, renaming.save);
    await gone(renaming.dialog);
    await shown(theRow(`${NAME} two`));
    await becomes(() => api(from).filter((request) => request.startsWith('PUT')), [`PUT /api/calendars/${calendarId} 200`]);
    // "Rename" again, then Escape: nothing renamed.
    from = mark(su);
    await press(page, theRow(`${NAME} two`).rename);
    await shown(renaming.dialog);
    await page.keyboard.press('Escape');
    await gone(renaming.dialog);
    await shown(theRow(`${NAME} two`));
    expect(api(from).filter((request) => request.startsWith('PUT'))).toEqual([]);
  });

  check(210, async () => {
    const { page } = su;
    const app = frame(page);
    const week = weekScreen(page);
    const nav = words.frame.nav;
    await press(page, theRow(`${NAME} two`).open);
    await week.loaded();
    await becomes(() => addressOf(page), `#/calendars/${calendarId}/week`);
    await says(app.calendarName, `${NAME} two`);
    await says(app.toCalendars, words.html.frame.calendars);
    await says(app.username, mailOf('superuser'));
    await says(app.role, words.frame.superuser);
    await becomes(() => app.links.allInnerTexts(), [nav.week, nav.settings, nav.users, nav.availability, nav.me, nav.password]);
    // The six screens of a calendar just made: each says what it has, none a failure.
    await becomes(() => week.slots.count(), 0);
    await says(week.failure, '');
    await press(page, app.link(nav.settings));
    await says(settingsScreen(page).lastSaved, words.settings.defaults);
    await press(page, app.link(nav.users));
    await says(usersScreen(page).empty, words.users.noUsers);
    await press(page, app.link(nav.availability));
    await says(availabilityScreen(page).types.empty, words.availability.noTypes);
    await press(page, app.link(nav.me));
    await says(meScreen(page).email, mailOf('superuser'));
    await press(page, app.link(nav.password));
    await shown(passwordScreen(page).form);
    // "Studio Ada" the same way: its appointments, each with its User's name.
    await press(page, app.toCalendars);
    await shown(allCalendarsScreen(page).root);
    await press(page, theRow('Studio Ada').open);
    await week.loaded();
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await showWeekOf(su, DATES.nextMonday, 'keyboard');
    const owners = await week.owners.allInnerTexts();
    expect(owners).toContain('Alice Liddell');
    expect(owners).not.toContain(words.appointment.you);
  });

  check(211, async () => {
    const { page } = su;
    const app = frame(page);
    const { naming } = settingsScreen(page);
    await press(page, app.toCalendars);
    await shown(allCalendarsScreen(page).root);
    await press(page, theRow(`${NAME} two`).open);
    await weekScreen(page).loaded();
    await press(page, app.link(words.frame.nav.settings));
    await holds(naming.name, `${NAME} two`);
    await says(naming.label, words.html.availability.name);
    await says(naming.save, words.html.settings.saveName);
    let from = mark(su);
    await typeIn(page, naming.name, '');
    await press(page, naming.save);
    await says(naming.refusal, words.all.nameRefusal(60));
    expect(since(su, from)).toEqual([]);
    await typeIn(page, naming.name, NAME);
    from = mark(su);
    await press(page, naming.save);
    await says(naming.saved, words.html.settings.nameSaved);
    expect(await inGreen(naming.saved)).toBe(true);
    // The header at once; the calendars read again, the person not.
    await says(app.calendarName, NAME);
    await becomes(() => api(from), [`PUT /api/calendars/${calendarId} 200`, 'GET /api/calendars 200']);
    await tabTo(page, naming.name);
    // The keyboard arrives with the whole name selected. The right arrow puts the caret after
    // it; the End key would not where the page has more below the field to scroll to.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('x');
    await gone(naming.saved);
    await page.keyboard.press('Backspace');
    await holds(naming.name, NAME);
    expect(api(from).filter((request) => request.includes('/api/me'))).toEqual([]);
  });

  check(212, async () => {
    const { page } = second;
    const app = frame(page);
    const calendars = calendarsScreen(page);
    const { naming } = settingsScreen(page);
    const nav = words.frame.nav;
    await comeIn(second, keeper, `${TAG}-z`);
    const invitation = firstSignIn(page).invitations.row(NAME);
    await says(invitation.role, words.frame.roles.admin);
    await shown(invitation.accept);
    await shown(invitation.decline);
    await invitation.accept.click();
    await calendars.row(NAME).open.click();
    await weekScreen(page).loaded();
    await says(app.role, words.frame.roles.admin);
    await becomes(() => app.links.allInnerTexts(), [nav.week, nav.settings, nav.users, nav.availability, nav.me, nav.password]);
    await app.link(nav.settings).click();
    await holds(naming.name, NAME);
    await naming.name.fill(`${NAME} three`);
    const from = mark(second);
    await naming.save.click();
    await says(naming.saved, words.html.settings.nameSaved);
    await says(app.calendarName, `${NAME} three`);
    // An Administrator's calendars are the person's: one read of the person follows.
    await becomes(() => since(second, from).filter((request) => request.path === '/api/me').map(inWords), ['GET /api/me 200']);
    await app.toCalendars.click();
    await says(calendars.row(`${NAME} three`).name, `${NAME} three`);
    // The super-user's list, read again, has the new name and the Administrator who accepted.
    await frame(su.page).link(nav.me).click();
    await shown(meScreen(su.page).root);
    await toAllCalendars();
    const row = theRow(`${NAME} three`);
    await says(row.keeper, words.all.administrator(keeper.email, words.users.status.accepted));
    await gone(row.resend);
  });

  check(213, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const { deleting } = all;
    await press(page, theRow(`${NAME} three`).delete);
    await shown(deleting.dialog);
    await says(deleting.title, words.html.all.deleteTitle);
    await says(deleting.question, words.all.deleteQuestion(`${NAME} three`));
    await says(deleting.label, words.html.all.typedName);
    await holds(deleting.typed, '');
    await says(deleting.keep, words.html.users.keep);
    await says(deleting.delete, words.html.common.delete);
    let from = mark(su);
    await press(page, deleting.delete);
    await says(deleting.failure, words.failures.reasons.name_mismatch);
    expect(since(su, from)).toEqual([]);
    // Another calendar's name: the server refuses.
    await typeIn(page, deleting.typed, 'Studio Ada');
    from = mark(su);
    await press(page, deleting.delete);
    await becomes(() => api(from).filter((request) => request.startsWith('DELETE')), [`DELETE /api/calendars/${calendarId} 409`]);
    await says(deleting.failure, words.failures.reasons.name_mismatch);
    await shown(deleting.dialog);
    await press(page, deleting.keep);
    await gone(deleting.dialog);
    await becomes(() => all.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno', `${NAME} three`]);
  });

  check(214, async () => {
    const { page } = su;
    const { deleting } = allCalendarsScreen(page);
    const row = theRow(`${NAME} three`);
    await press(page, row.delete);
    await shown(deleting.dialog);
    // In small letters: the name is compared whatever its capitals.
    await typeIn(page, deleting.typed, `walk ${TAG} three`);
    const from = mark(su);
    await press(page, deleting.delete);
    await gone(deleting.dialog);
    const sent = since(su, from).filter((request) => request.method === 'DELETE');
    expect(sent.map(inWords)).toEqual([`DELETE /api/calendars/${calendarId} 202`]);
    expect(JSON.parse(sent[0]!.body ?? '{}')).toEqual({ name: `walk ${TAG} three` });
    // While the calendar is being erased its row says so, and offers only to start again.
    await says(row.status, words.all.deleting);
    expect(await inRed(row.status)).toBe(true);
    await says(row.deleteAgain, words.html.all.deleteAgain);
    await gone(row.open);
    await gone(row.rename);
    for (const name of ['Studio Ada', 'Studio Bruno']) {
      await shown(theRow(name).open);
      await says(theRow(name).status, '');
    }
  });

  check(215, async () => {
    const { page } = su;
    const { deleting } = allCalendarsScreen(page);
    await press(page, theRow(`${NAME} three`).deleteAgain);
    await shown(deleting.dialog);
    await says(deleting.question, words.all.deleteAgainQuestion(`${NAME} three`));
    await holds(deleting.typed, '');
    await press(page, deleting.keep);
    await gone(deleting.dialog);
  });

  check(216, async () => {
    const { page } = su;
    const all = allCalendarsScreen(page);
    const login = loginScreen(second.page);
    // The list is read again each time the screen is entered: entered again and again, until
    // the deletion has ended and the list read has two rows.
    let names: string[] = [];
    for (const until = Date.now() + 45_000; names.length !== 2 && Date.now() < until; ) {
      await frame(page).link(words.frame.nav.me).click();
      await shown(meScreen(page).root);
      await toAllCalendars();
      await becomes(async () => (await all.names.count()) >= 2, true);
      names = await all.names.allInnerTexts();
    }
    expect(names).toEqual(['Studio Ada', 'Studio Bruno']);
    // A calendar that is gone is not entered.
    await typeAddress(page, `#/calendars/${calendarId}/week`);
    await becomes(() => addressOf(page), '#/calendars');
    await shown(all.root);
    // Its Administrator's account ended with their only calendar.
    await frame(second.page).signOut.click();
    await shown(login.form);
    await login.email.fill(keeper.email);
    await login.password.fill(keeper.password);
    await login.signIn.click();
    await says(login.error, words.failures.reasons.invalid_credentials);
  });

  check(217, async () => {
    const subject = closingMailText(MODE.language, { name: `${NAME} three`, count: 0, file: '' }).subject;
    for (const address of [mailOf('superuser'), keeper.email]) {
      // One mail each, and no second after "Delete again" was not confirmed.
      await becomes(async () => (await mailsTo(address)).filter((mail) => mail.subject === subject).length, 1);
      const [mail] = (await mailsTo(address)).filter((one) => one.subject === subject);
      expect(mail!.attachments.map((file) => file.fileName)).toEqual([mailWords.files.closing(TODAY)]);
    }
  });

  check(218, async () => {
    const { page } = su;
    const panel = assistantPanel(page);
    const app = frame(page);
    await tabTo(page, panel.field);
    await shown(panel.talk);
    await says(panel.remaining, words.assistant.remaining(10));
    const from = mark(su);
    await typeIn(page, panel.field, HELLO);
    await page.keyboard.press('Enter');
    await becomes(() => panel.texts.allInnerTexts(), [HELLO, HELLO_BACK]);
    // The text and the language, and no calendar.
    const body = JSON.parse(since(su, from).find((request) => request.path === '/api/assistant/messages')?.body ?? '{}') as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['language', 'text']);
    for (const screen of [words.frame.nav.me, words.frame.nav.password, words.frame.nav.calendars]) {
      await press(page, app.link(screen));
      await says(app.currentLink, screen);
      await shown(panel.heading);
      await shown(panel.field);
    }
    // Inside a calendar the same conversation is read again.
    await press(page, theRow('Studio Ada').open);
    await weekScreen(page).loaded();
    await tabTo(page, panel.field);
    await becomes(() => panel.texts.allInnerTexts(), [HELLO, HELLO_BACK]);
    await press(page, panel.heading);
    await gone(panel.talk);
  });

  check(219, async () => {
    const { page } = su;
    const app = frame(page);
    const all = allCalendarsScreen(page);
    const me = meScreen(page);
    const other = otherWords;
    // The other language of the two, chosen in "My details".
    await press(page, app.toCalendars);
    await shown(all.root);
    await press(page, app.link(words.frame.nav.me));
    await shown(me.root);
    await becomes(() => addressOf(page), '#/me');
    await choose(page, me.language, LANGUAGE_NAMES[OTHER_LANGUAGE]);
    await becomes(() => app.links.allInnerTexts(), [other.frame.nav.calendars, other.frame.nav.me, other.frame.nav.password]);
    await press(page, app.link(other.frame.nav.calendars));
    await says(all.heading, other.html.all.heading);
    await says(all.create.nameLabel, other.html.all.name);
    await says(all.create.emailLabel, other.html.all.keeperEmail);
    await says(all.create.submit, other.html.all.create);
    const row = theRow('Studio Ada');
    await says(row.keeper, other.all.administrator(mailOf('admin'), other.users.status.accepted));
    await says(row.users, other.all.users(2));
    await says(row.open, other.html.calendars.open);
    await says(row.rename, other.html.all.rename);
    await says(row.delete, other.html.common.delete);
    // The three dialogs: the last look ("Back" closes it and nothing is made), the renaming, the deletion.
    const from = mark(su);
    await typeIn(page, all.create.name, NAME);
    await typeIn(page, all.create.email, keeper.email);
    await press(page, all.create.submit);
    await says(all.looking.title, other.html.availability.confirmTitle);
    await says(all.looking.question, other.all.createQuestion(NAME, keeper.email));
    await press(page, all.looking.back);
    await gone(all.looking.dialog);
    await press(page, row.rename);
    await says(all.renaming.title, other.html.all.renameTitle);
    await press(page, all.renaming.cancel);
    await gone(all.renaming.dialog);
    await press(page, row.delete);
    await says(all.deleting.title, other.html.all.deleteTitle);
    await says(all.deleting.label, other.html.all.typedName);
    await press(page, all.deleting.keep);
    await gone(all.deleting.dialog);
    expect(api(from).filter((request) => !request.startsWith('GET'))).toEqual([]);
    await becomes(() => all.names.allInnerTexts(), ['Studio Ada', 'Studio Bruno']);
    // The header inside a calendar, and "Settings" with "Calendar name".
    await press(page, row.open);
    await weekScreen(page).loaded();
    await says(app.role, other.frame.superuser);
    await press(page, app.link(other.frame.nav.settings));
    await says(settingsScreen(page).naming.save, other.html.settings.saveName);
    // The two languages do say these things in different words.
    expect(other.html.all.heading).not.toBe(words.html.all.heading);
    expect(other.frame.superuser).not.toBe(words.frame.superuser);
    // The language put back.
    await press(page, app.link(other.frame.nav.me));
    await choose(page, me.language, LANGUAGE_NAMES[MODE.language]);
    await becomes(() => app.links.last().innerText(), words.frame.nav.password);
  });

  check(220, async () => {
    const { page } = su;
    const app = frame(page);
    const all = allCalendarsScreen(page);
    await app.toCalendars.click();
    await shown(all.root);
    // The form and the rows keep within the page, a row's buttons together at its right end.
    for (const thing of [all.create.name, all.create.email, all.create.submit]) expect(await withinWidth(thing)).toBe(true);
    for (const name of ['Studio Ada', 'Studio Bruno']) {
      const row = theRow(name);
      for (const part of [row.name, row.keeper, row.users, row.buttons, row.open, row.rename, row.delete]) expect(await withinWidth(part)).toBe(true);
      const [buttons, whole] = [(await row.buttons.boundingBox())!, (await row.boundingBox())!];
      expect(whole.x + whole.width - (buttons.x + buttons.width)).toBeLessThan(24);
    }
    // The three dialogs fit the window, the deletion's with its field and both buttons in reach.
    await all.create.name.fill(NAME);
    await all.create.email.fill(keeper.email);
    await all.create.submit.click();
    for (const thing of [all.looking.dialog, all.looking.question, all.looking.back, all.looking.confirm]) expect(await insideWindow(thing)).toBe(true);
    await all.looking.back.click();
    await all.create.name.fill('');
    await all.create.email.fill('');
    await theRow('Studio Ada').rename.click();
    for (const thing of [all.renaming.dialog, all.renaming.name, all.renaming.cancel, all.renaming.save]) expect(await insideWindow(thing)).toBe(true);
    await all.renaming.cancel.click();
    await theRow('Studio Ada').delete.click();
    for (const thing of [all.deleting.dialog, all.deleting.question, all.deleting.typed, all.deleting.keep, all.deleting.delete]) expect(await insideWindow(thing)).toBe(true);
    await all.deleting.keep.click();
    await gone(all.deleting.dialog);
    // The header outside a calendar, and inside one.
    for (const thing of [app.title, app.username, app.signOut]) expect(await withinWidth(thing)).toBe(true);
    expect(await pageScrollsSideways(page)).toBe(false);
    await theRow('Studio Ada').open.click();
    await weekScreen(page).loaded();
    for (const thing of [app.username, app.role, app.signOut]) expect(await withinWidth(thing)).toBe(true);
    await says(app.role, words.frame.superuser);
    expect(await pageScrollsSideways(page)).toBe(false);
  });

  // The browser's own lines: the four refusals of the server (a name taken twice, a super-user's
  // address, a name that is not the calendar's), the invitation cognito-local cannot send again
  // (500), the sign-in of an account that ended (400), and the sign-out before it, where
  // cognito-local answers 400 to the revoking of a session that began with the choice of a
  // password (the page signs out all the same).
  consoleIsClean(() => [su, second], [
    { line: /status of 409/, times: 4 },
    { line: /status of 500/, times: 1 },
    { line: /status of 400/, times: 2 },
  ]);
});
