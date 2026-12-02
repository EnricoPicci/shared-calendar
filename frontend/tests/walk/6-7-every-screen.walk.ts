import { allCalendarsScreen } from './page/all';
import { appointmentsScreen } from './page/appointments';
import { assistantPanel } from './page/assistant';
import { availabilityScreen } from './page/availability';
import { calendarsScreen } from './page/calendars';
import { detailDialog } from './page/detail';
import { frame, headerPieces } from './page/frame';
import { meScreen } from './page/me';
import { passwordScreen } from './page/password';
import { calendarPrivacy, privacyNotice } from './page/privacy';
import { settingsScreen } from './page/settings';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { apiAs, personOfTheRun } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, DATES, TAG, addDays, useOneDay } from './support/days';
import { showDate, showWeekOf } from './support/flows';
import { buttonsAtTheEnd, daysAreLaidOut, headerIsLaidOut, insideWindow, noneOverAnother, onOneLineAtAPhone, onOneLineWhereThereIsRoom, pageScrollsSideways, showsItsValue, sideBySide, wholeWhereItCan } from './support/layout';
import { holdsWords, looks, whenPadded } from './support/look';
import { becomes, gone, says, shown } from './support/see';
import { signIn, windowOf } from './support/session';
import { useReset } from './support/stack';
import { openWindow, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// Every screen and its dialogs, looked at in the language and at the width of the run:
// docs/FRONTEND_WALK.md section 6.7, checks 271, 272, 275, 277 and 283. The runner walks this
// file in English, in Italian and in the padded test language, at the desktop's width and at
// the phone's: each person's account holds no language after the reset and takes the page's at
// its sign-in. In a padded run checks 271 and 272 are the first two parts of check 277, whose
// own test walks the super-user's screens. What a look asks is in support/look.ts.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.7 Every screen, in the language and at the width of the run', () => {
  useReset();
  useBrowser();
  useOneDay();

  const invited = personOfTheRun('i');
  // An address and a name long enough to need the whole width of a dialog at a phone's width.
  const LONG = `walk-${TAG}-a-rather-long-address-for-a-phone@example.com`;
  const LONG_NAME = `Walk ${TAG} a name long enough to wrap`;
  const monday = DATES.nextMonday;
  const tuesday = addDays(monday, 1);

  let admin: Window;
  let alice: Window;
  let superuser: Window;
  beforeAll(async () => {
    await (await apiAs('admin'))('POST', `/calendars/${ADA}/users`, { email: invited.email });
    admin = await windowOf('admin');
    alice = await windowOf('alice');
    superuser = await openWindow();
  }, 120_000);

  // The header as support/layout.ts asks it, by the rows its pieces stand on at a phone's width.
  const headerOf = (window: Window, rows: string[][]): Promise<void> => headerIsLaidOut(headerPieces(window.page), rows);

  check(271, async () => {
    const { page } = admin;
    const app = frame(page);
    const week = weekScreen(page);
    const detail = detailDialog(page);
    const settings = settingsScreen(page);
    const users = usersScreen(page);
    const availability = availabilityScreen(page);
    const me = meScreen(page);
    const panel = assistantPanel(page);
    const seen = looks(admin, 'admin');
    const { nav } = words.frame;
    await becomes(() => app.links.allInnerTexts(), [nav.week, nav.settings, nav.users, nav.availability, nav.me, nav.password]);
    await says(app.role, words.frame.roles.admin);
    // The week: next week, a slot's book dialog, an appointment's detail, a move, the mail.
    await showWeekOf(admin, monday);
    await daysAreLaidOut(page, week.daysBox);
    await seen.at('the week', whenPadded(week.tabPlaces));
    await week.slotsOf(tuesday).first().click();
    await shown(week.book.dialog);
    await holdsWords(week.book.dialog, [words.html.book.forUser, words.html.book.start, words.html.book.end]);
    await seen.at('the book dialog', whenPadded(week.tabPlaces));
    await week.book.close.click();
    await gone(week.book.dialog);
    await week.appointments.first().click();
    await shown(detail.dialog);
    await says(detail.title, words.html.detail.title);
    await seen.at('the detail of an appointment', whenPadded(week.tabPlaces));
    await detail.change.click();
    await shown(week.moving.banner);
    await says(week.moving.keep, words.html.week.keep);
    await seen.at('the banner of a move', whenPadded(week.tabPlaces));
    await week.moving.keep.click();
    await gone(week.moving.banner);
    await week.mailOpen.click();
    await says(week.mail.title, words.html.mail.title);
    await seen.at('the mail dialog', whenPadded(week.tabPlaces));
    await week.mail.close.click();
    await gone(week.mail.dialog);
    // "Settings" with a refused value, "Daily e-mail" and "Calendar name".
    await app.link(nav.settings).click();
    await shown(settings.form);
    const notice = await settings.field('cancellationNoticeHours').inputValue();
    await settings.field('cancellationNoticeHours').fill('100000');
    await settings.save.click();
    await becomes(async () => (await settings.refusal('cancellationNoticeHours').innerText()) !== '', true);
    expect(await settings.parts.allInnerTexts()).toEqual(expect.arrayContaining([words.html.daily.heading]));
    await says(settings.naming.save, words.html.settings.saveName);
    await seen.at('the settings with a refused value');
    await settings.field('cancellationNoticeHours').fill(notice);
    // "Users": a removal, an invitation sent again, the last look of an invitation.
    await app.link(nav.users).click();
    const row = users.row(invited.email);
    await says(row.status, words.users.status.pending);
    await says(row.resend, words.html.users.resend);
    await says(row.remove, words.html.users.remove);
    await seen.at('the users');
    await row.remove.click();
    await says(users.removing.title, words.html.users.removeTitle);
    await says(users.removing.keep, words.html.users.keep);
    await seen.at('the dialog of a removal');
    await users.removing.keep.click();
    await gone(users.removing.dialog);
    await row.resend.click();
    await says(users.inviting.title, words.html.users.inviteTitle);
    await says(users.inviting.question, words.users.inviteQuestion(invited.email));
    await seen.at('an invitation sent again');
    await users.inviting.back.click();
    await gone(users.inviting.dialog);
    await users.email.fill(LONG);
    await users.invite.click();
    await says(users.inviting.question, words.users.inviteQuestion(LONG));
    await seen.at('the last look of an invitation');
    await users.inviting.back.click();
    await gone(users.inviting.dialog);
    // "Availability": a single date, "This day only…", the dialog that confirms, and the two
    // dialogs of a type and of a pattern.
    await app.link(nav.availability).click();
    await shown(availability.root);
    await showDate(admin, DATES.walkDate);
    await seen.at('availability with a single date');
    await says(availability.date.now.edit, words.html.availability.editDay);
    await availability.date.now.edit.click();
    await says(availability.date.draft.heading, words.html.availability.thisDayOnly);
    const { draft } = availability.date;
    for (const list of [draft.start, draft.startMinute, draft.end, draft.type]) expect(await showsItsValue(list)).toBe(true);
    await seen.at('this day only');
    await draft.discard.click();
    await gone(draft.box);
    await availability.date.now.close.click();
    await says(availability.confirming.title, words.html.availability.confirmTitle);
    await seen.at('the dialog that confirms');
    await availability.confirming.keep.click();
    await gone(availability.confirming.dialog);
    await availability.types.row('Studio').edit.click();
    await says(availability.editing.title, words.html.availability.editType);
    await seen.at('the dialog of a type');
    await availability.editing.close.click();
    await gone(availability.editing.dialog);
    await availability.patterns.firstChange.click();
    await says(availability.changing.title, words.html.availability.changePattern);
    await seen.at('the dialog of a pattern');
    await availability.changing.close.click();
    await gone(availability.changing.dialog);
    // "My details" with its dialog, "Password", "Calendars", the assistant's panel open.
    await app.link(nav.me).click();
    await shown(me.root);
    await says(me.askEdit, words.html.common.edit);
    await says(me.languageLabel, words.html.me.language);
    await seen.at('my details');
    await me.askEdit.click();
    await says(me.edit.title, words.html.me.editTitle);
    await seen.at('the dialog of my details');
    await me.edit.cancel.click();
    await gone(me.edit.dialog);
    await app.link(nav.password).click();
    await shown(passwordScreen(page).form);
    await seen.at('password');
    await app.toCalendars.click();
    await says(calendarsScreen(page).heading, words.html.calendars.heading);
    await seen.at('calendars');
    await calendarsScreen(page).row('Studio Ada').open.click();
    await week.loaded();
    await panel.heading.click();
    await shown(panel.talk);
    await says(panel.processed, words.html.assistant.processed);
    await says(panel.remaining, words.assistant.remaining(10));
    await seen.at('the panel open');
    await panel.heading.click();
    await gone(panel.talk);
    expect(seen.found).toEqual([]);
  });

  check(272, async () => {
    const { page } = alice;
    const app = frame(page);
    const calendars = calendarsScreen(page);
    const week = weekScreen(page);
    const detail = detailDialog(page);
    const appointments = appointmentsScreen(page);
    const me = meScreen(page);
    const panel = assistantPanel(page);
    const seen = looks(alice, 'alice');
    const { nav } = words.frame;
    // "Calendars" with the dialog "Leave this calendar".
    await says(calendars.heading, words.html.calendars.heading);
    await says(calendars.yoursHeading, words.html.calendars.yours);
    await seen.at('calendars');
    await calendars.row('Studio Ada').leave.click();
    await says(calendars.leaving.title, words.html.calendars.leaveTitle);
    await says(calendars.leaving.stay, words.html.calendars.stay);
    await seen.at('the dialog of leaving');
    await calendars.leaving.stay.click();
    await gone(calendars.leaving.dialog);
    // The week of each calendar.
    await calendars.row('Studio Bruno').open.click();
    await week.loaded();
    await showWeekOf(alice, monday);
    await seen.at('the week of the other calendar');
    await app.toCalendars.click();
    await calendars.row('Studio Ada').open.click();
    await week.loaded();
    await becomes(() => app.links.allInnerTexts(), [nav.week, nav.appointments, nav.me, nav.password]);
    await says(app.role, words.frame.roles.user);
    await showWeekOf(alice, monday);
    await daysAreLaidOut(page, week.daysBox);
    await seen.at('the week');
    // A booking, and the detail of an appointment.
    await week.slotsOf(tuesday).first().click();
    await shown(week.book.dialog);
    await says(week.book.submit, words.html.book.submit);
    await seen.at('the book dialog');
    await week.book.close.click();
    await gone(week.book.dialog);
    await week.appointments.first().click();
    await shown(detail.dialog);
    await says(detail.title, words.html.detail.title);
    await seen.at('the detail of an appointment');
    await detail.close.click();
    await gone(detail.dialog);
    // "Appointments": the two lists, and a period refused.
    await app.link(nav.appointments).click();
    await says(appointments.upcoming, words.html.appointments.upcoming);
    await says(appointments.history, words.html.appointments.history);
    await seen.at('the appointments to come');
    await appointments.history.click();
    await shown(appointments.period.form);
    // The history brings its own period once it knows the calendar's time zone: only then is
    // a date taken out of it.
    await becomes(async () => (await appointments.period.from.inputValue()) !== '', true);
    await appointments.period.from.fill('');
    await appointments.period.show.click();
    await says(appointments.period.refusal, words.list.bothDates);
    await seen.at('the history with a period refused');
    // "My details" with its dialog and a refusal in it, "Password", the panel.
    await app.link(nav.me).click();
    await shown(me.root);
    await seen.at('my details');
    await me.askEdit.click();
    await says(me.edit.title, words.html.me.editTitle);
    await me.edit.familyName.fill('');
    await me.edit.save.click();
    await says(me.edit.familyNameRefusal, words.profile.familyName(100));
    await seen.at('the dialog of my details with a refusal');
    await me.edit.cancel.click();
    await gone(me.edit.dialog);
    await app.link(nav.password).click();
    await shown(passwordScreen(page).form);
    await seen.at('password');
    await panel.heading.click();
    await shown(panel.talk);
    await seen.at('the panel open');
    await panel.heading.click();
    await gone(panel.talk);
    expect(seen.found).toEqual([]);
  });

  check(275, async () => {
    const { page } = admin;
    const week = weekScreen(page);
    const detail = detailDialog(page);
    const users = usersScreen(page);
    // The detail's three buttons, each whole and inside the dialog, none over another.
    await frame(page).link(words.frame.nav.week).click();
    await showWeekOf(admin, monday);
    await week.appointments.first().click();
    await shown(detail.dialog);
    await says(detail.close, words.html.common.close);
    await says(detail.change, words.html.common.change);
    await says(detail.cancel, words.html.detail.cancelAppointment);
    for (const button of [detail.close, detail.change, detail.cancel]) expect(await showsItsValue(button)).toBe(true);
    expect(await noneOverAnother([detail.close, detail.change, detail.cancel])).toBe(true);
    await detail.close.click();
    await gone(detail.dialog);
    // The narrow tab beside an appointment says "Full", whole but in the padded language.
    await says(week.tabPlaces.first(), words.week.full);
    expect(await wholeWhereItCan(week.fullTabs.first())).toBe(true);
    // A row of "Users": its buttons together at its right end, on the row's own line at a
    // desktop's width and under its words at a phone's.
    await frame(page).link(words.frame.nav.users).click();
    for (const name of ['Alice Liddell', invited.email]) {
      const row = users.row(name);
      await shown(row);
      expect(await buttonsAtTheEnd(row, name === invited.email ? row.email : row.name, row.buttons)).toBe(true);
    }
    const accepted = users.row('Alice Liddell');
    expect(await onOneLineWhereThereIsRoom(accepted.name, accepted.buttons)).toBe(true);
  });

  check(277, async () => {
    const { page } = superuser;
    const app = frame(page);
    const all = allCalendarsScreen(page);
    const seen = looks(superuser, 'superuser');
    await seen.at('the sign-in screen');
    // The privacy notice, read from the sign-in screen.
    const notice = privacyNotice(page);
    await notice.fromLogin.click();
    await says(notice.heading, words.html.privacy.heading);
    await seen.at('the privacy notice');
    await notice.back.click();
    await gone(notice.root);
    await signIn(superuser, 'superuser');
    await says(all.heading, words.html.all.heading);
    await shown(all.row('Studio Bruno'));
    await headerOf(superuser, [['title'], ['username', 'signOut']]);
    await seen.at('all calendars');
    // The three dialogs: the last look of a new calendar, the renaming, the deletion.
    await all.create.name.fill(LONG_NAME);
    await all.create.email.fill(LONG);
    await all.create.submit.click();
    await says(all.looking.question, words.all.createQuestion(LONG_NAME, LONG));
    await seen.at('the last look of a new calendar');
    await all.looking.back.click();
    await gone(all.looking.dialog);
    const row = all.row('Studio Bruno');
    await row.rename.click();
    await says(all.renaming.title, words.html.all.renameTitle);
    await seen.at('the dialog of a renaming');
    await all.renaming.cancel.click();
    await gone(all.renaming.dialog);
    await row.delete.click();
    await says(all.deleting.title, words.html.all.deleteTitle);
    await seen.at('the dialog of a deletion');
    await all.deleting.keep.click();
    await gone(all.deleting.dialog);
    // Inside a calendar: the header with the role, and "Settings" with "Calendar name".
    await all.row('Studio Ada').open.click();
    await weekScreen(page).loaded();
    await says(app.role, words.frame.superuser);
    await headerOf(superuser, [
      ['title', 'calendarName', 'toCalendars'],
      ['username', 'role', 'signOut'],
    ]);
    await app.link(words.frame.nav.settings).click();
    await says(settingsScreen(page).naming.save, words.html.settings.saveName);
    await seen.at('the settings inside a calendar');
    // The dialog of the calendar's own privacy notice, for a calendar that has none.
    const own = calendarPrivacy(page);
    await own.fromFrame.click();
    await says(own.none, words.html.calendarPrivacy.none);
    await seen.at("the dialog of a calendar's privacy notice");
    await own.close.click();
    await gone(own.dialog);
    expect(seen.found).toEqual([]);
  });

  check(283, async () => {
    const { page } = alice;
    const app = frame(page);
    const calendars = calendarsScreen(page);
    const week = weekScreen(page);
    // "Calendars": a row's name and role on a first line, its buttons together at its right
    // end, on a second line at a phone's width; the dialog fits the window.
    await app.toCalendars.click();
    await shown(calendars.root);
    await headerOf(alice, [['title'], ['username', 'signOut']]);
    for (const name of ['Studio Ada', 'Studio Bruno']) {
      const row = calendars.row(name);
      expect(await sideBySide(row.name, row.role)).toBe(true);
      expect(await sideBySide(row.open, row.leave)).toBe(true);
      expect(await buttonsAtTheEnd(row.root, row.name, row.leave)).toBe(true);
    }
    await calendars.row('Studio Ada').leave.click();
    await shown(calendars.leaving.dialog);
    expect(await insideWindow(calendars.leaving.dialog)).toBe(true);
    await calendars.leaving.stay.click();
    await gone(calendars.leaving.dialog);
    expect(await pageScrollsSideways(page)).toBe(false);
    // Inside a calendar: the header, and the striped block's words on one line.
    await calendars.row('Studio Ada').open.click();
    await week.loaded();
    await headerOf(alice, [
      ['title', 'calendarName', 'toCalendars'],
      ['username', 'role', 'signOut'],
    ]);
    await showWeekOf(alice, monday);
    const stripe = week.elsewhere(tuesday, '09:00');
    await shown(stripe);
    expect(await onOneLineAtAPhone(stripe)).toBe(true);
    expect(await pageScrollsSideways(page)).toBe(false);
  });

  consoleIsClean(() => [admin, alice, superuser]);
});
