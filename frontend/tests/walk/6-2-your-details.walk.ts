import { PROFILE_LIMITS } from '@shared-calendar/shared';
import { calendarsScreen } from './page/calendars';
import { firstSignIn } from './page/first';
import { addressOf, frame, typeAddress } from './page/frame';
import { loginScreen } from './page/login';
import { meScreen } from './page/me';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { apiAs, idOf, personOfTheRun, removePerson, setTemporaryPassword } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, TAG } from './support/days';
import { POSTAL } from './support/flows';
import { press, typeIn } from './support/keyboard';
import { inRed, insideWindow, pageScrollsSideways, withinWidth } from './support/layout';
import { becomes, gone, holds, says, shown } from './support/see';
import { signIn, signOut, windowOf } from './support/session';
import { useReset } from './support/stack';
import { inWords, mark, openWindow, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "The first sign-in: Your details" of docs/FRONTEND_WALK.md section 6.2, checks 231 to 238: a
// person invited by `admin` chooses a password, types the three details, accepts the invitation,
// and is removed at the end.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.2 The first sign-in: "Your details"', () => {
  useReset();
  useBrowser();

  const invited = personOfTheRun('e');
  // A second person, who stops at "Your details" for the look at its layout.
  const other = personOfTheRun('f');
  const TEMPORARY = `Walk-${TAG}-Temp-1!`;
  const FAMILY_NAME = `${TAG}-e`;

  let window: Window;
  beforeAll(async () => {
    window = await windowOf('admin');
  });

  const api = (from: number): string[] => since(window, from).filter((request) => request.path.startsWith('/api/')).map(inWords);
  // The sign-in with a temporary password and the choice of a password, by keyboard, as far as
  // "Your details".
  const comeAsFarAsDetails = async (within: Window, person: { email: string; password: string }): Promise<void> => {
    const { page } = within;
    const login = loginScreen(page);
    const first = firstSignIn(page);
    await setTemporaryPassword(person.email, TEMPORARY);
    await typeIn(page, login.email, person.email);
    await typeIn(page, login.password, TEMPORARY);
    await press(page, login.signIn);
    await shown(first.choose.section);
    await typeIn(page, first.choose.next, person.password);
    await typeIn(page, first.choose.again, person.password);
    await press(page, first.choose.submit);
    await shown(first.details.screen);
  };
  // What stands under the three fields after a save with nothing typed: a refusal under each
  // name, none under the postal address, which is optional.
  const emptyRefusals = [words.profile.givenName(PROFILE_LIMITS.nameLength), words.profile.familyName(PROFILE_LIMITS.nameLength), ''];

  check(231, async () => {
    const { page } = window;
    const users = usersScreen(page);
    const { details } = firstSignIn(page);
    const app = frame(page);
    await press(page, app.link(words.frame.nav.users));
    await typeIn(page, users.email, invited.email);
    await press(page, users.invite);
    await press(page, users.inviting.confirm);
    await says(users.inviting.answer, words.users.invitedAnswer(invited.email));
    await press(page, users.inviting.close);
    await press(page, app.signOut);
    await shown(loginScreen(page).form);
    await comeAsFarAsDetails(window, invited);
    // "Your details", alone.
    await says(details.heading, words.html.details.heading);
    await says(details.about, words.html.details.about);
    await becomes(() => details.labels.allInnerTexts(), [words.html.profile.givenName, words.html.profile.familyName, words.html.profile.address]);
    for (const field of [details.givenName, details.familyName, details.address]) await holds(field, '');
    await says(details.save, words.html.common.save);
    // The header: the title, the address and "Sign out"; no calendar's name, no role, no navigation.
    await says(app.title, words.html.frame.title);
    await says(app.username, invited.email);
    await says(app.signOut, words.html.frame.signOut);
    await says(app.calendarName, '');
    await gone(app.role);
    await becomes(() => app.links.count(), 0);
    await becomes(() => addressOf(page), '#/details');
  });

  check(232, async () => {
    const { page } = window;
    const { details } = firstSignIn(page);
    const from = mark(window);
    await press(page, details.save);
    await becomes(() => details.refusals.allInnerTexts(), emptyRefusals);
    for (const refusal of (await details.refusals.all()).slice(0, 2)) expect(await inRed(refusal)).toBe(true);
    await becomes(() => details.marked.count(), 2);
    expect(since(window, from)).toEqual([]);
  });

  check(233, async () => {
    const { page } = window;
    const { details } = firstSignIn(page);
    await typeIn(page, details.givenName, 'W');
    // Its refusal goes at the first key; the last name's stays.
    await becomes(() => details.refusals.allInnerTexts(), ['', emptyRefusals[1], '']);
    await becomes(() => details.marked.count(), 1);
  });

  check(234, async () => {
    const { page } = window;
    const { details } = firstSignIn(page);
    for (const address of ['#/calendars', `#/calendars/${ADA}/week`]) {
      await typeAddress(page, address);
      await becomes(() => addressOf(page), '#/details');
      await shown(details.screen);
      await gone(calendarsScreen(page).root);
    }
  });

  check(235, async () => {
    const { page } = window;
    const first = firstSignIn(page);
    const calendars = calendarsScreen(page);
    await typeIn(page, first.details.givenName, 'Walk');
    await typeIn(page, first.details.familyName, FAMILY_NAME);
    await typeIn(page, first.details.address, POSTAL);
    const from = mark(window);
    await press(page, first.details.save);
    await shown(calendars.root);
    await gone(first.details.screen);
    await becomes(() => first.invitations.names.allInnerTexts(), ['Studio Ada']);
    // One PUT, answered with the person; the shell does not read the person a second time.
    await becomes(() => api(from)[0], 'PUT /api/me 200');
    const answer = JSON.parse(since(window, from).find((request) => request.method === 'PUT')?.answer ?? '{}') as Record<string, unknown>;
    expect(answer).toMatchObject({ email: invited.email, givenName: 'Walk', familyName: FAMILY_NAME, address: POSTAL });
    expect(api(from).filter((request) => request.startsWith('GET /api/me ')).length).toBeLessThanOrEqual(1);
  });

  check(236, async () => {
    const { page } = window;
    const me = meScreen(page);
    // "Your details" with its three refusals, in a window of a second person just invited. An
    // empty postal address is right, so one too long is typed to see the third refusal.
    const admin = await apiAs('admin');
    await admin('POST', `/calendars/${ADA}/users`, { email: other.email });
    const second = await openWindow();
    await comeAsFarAsDetails(second, other);
    const { details } = firstSignIn(second.page);
    await details.address.fill('x'.repeat(PROFILE_LIMITS.addressLength + 1));
    await details.save.click();
    await becomes(() => details.refusals.allInnerTexts(), [emptyRefusals[0], emptyRefusals[1], words.profile.address(PROFILE_LIMITS.addressLength)]);
    for (const thing of [details.screen, details.about, ...(await details.fields.all()), ...(await details.refusals.all()), details.save]) expect(await withinWidth(thing)).toBe(true);
    // Each refusal is under its own field.
    const [fields, refusals] = [await details.fields.all(), await details.refusals.all()];
    for (const [index, field] of fields.entries()) {
      const [above, below] = [(await field.boundingBox())!, (await refusals[index]!.boundingBox())!];
      expect(below.y).toBeGreaterThanOrEqual(above.y + above.height - 1);
    }
    expect(await pageScrollsSideways(second.page)).toBe(false);
    await frame(second.page).signOut.click();
    await removePerson(admin, ADA, await idOf(other.email));
    // "My details" and its Edit dialog, in the first person's window.
    await frame(page).link(words.frame.nav.me).click();
    await shown(me.root);
    await says(me.email, invited.email);
    await says(me.address, POSTAL);
    for (const thing of [me.root, me.email, me.givenName, me.familyName, me.address, me.askEdit, me.language]) expect(await withinWidth(thing)).toBe(true);
    expect(await pageScrollsSideways(page)).toBe(false);
    await me.askEdit.click();
    await shown(me.edit.dialog);
    for (const thing of [me.edit.dialog, me.edit.givenName, me.edit.familyName, me.edit.address, me.edit.cancel, me.edit.save]) expect(await insideWindow(thing)).toBe(true);
    await me.edit.cancel.click();
    await gone(me.edit.dialog);
    await frame(page).link(words.frame.nav.calendars).click();
    await shown(calendarsScreen(page).root);
  });

  check(237, async () => {
    const { page } = window;
    const app = frame(page);
    const me = meScreen(page);
    const login = loginScreen(page);
    await press(page, firstSignIn(page).invitations.row('Studio Ada').accept);
    await gone(firstSignIn(page).invitations.section);
    const from = mark(window);
    await press(page, app.signOut);
    await shown(login.form);
    // The revoking of the session is answered before the page is loaded again: cognito-local
    // answers 400 to it for a session that began with the choice of a password.
    await becomes(() => since(window, from).filter((request) => request.target === 'RevokeToken').map(inWords), ['POST /cognito/ RevokeToken 400']);
    // The page's address with nothing after it.
    await page.goto(page.url().split('#')[0]!);
    await shown(login.form);
    await typeIn(page, login.email, invited.email);
    await typeIn(page, login.password, invited.password);
    await press(page, login.signIn);
    await weekScreen(page).loaded();
    await becomes(() => addressOf(page), `#/calendars/${ADA}/week`);
    await says(app.calendarName, 'Studio Ada');
    await press(page, app.link(words.frame.nav.me));
    await says(me.email, invited.email);
    await says(me.givenName, 'Walk');
    await says(me.familyName, FAMILY_NAME);
    await says(me.address, POSTAL);
    await says(me.askEdit, words.html.common.edit);
  });

  check(238, async () => {
    const { page } = window;
    const users = usersScreen(page);
    await signOut(window);
    await signIn(window, 'admin');
    await frame(page).link(words.frame.nav.users).click();
    const row = users.row(invited.email);
    await says(row.name, invited.shownAs);
    await says(row.address, POSTAL);
    await says(row.status, words.users.status.accepted);
    await row.remove.click();
    await users.removing.remove.click();
    await gone(users.removing.dialog);
    await becomes(() => users.row(invited.email).count(), 0);
  });

  // The browser's own line for that answer 400 (the page signs out all the same).
  consoleIsClean(() => [window], [{ line: /status of 400/, times: 1 }]);
});
