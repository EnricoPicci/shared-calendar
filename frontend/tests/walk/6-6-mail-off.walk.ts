import { frame } from './page/frame';
import { settingsScreen } from './page/settings';
import { usersScreen } from './page/users';
import { weekScreen } from './page/week';
import { apiAs, wakeRoutes } from './support/api';
import { check, consoleIsClean } from './support/check';
import { ADA, TAG } from './support/days';
import { invite } from './support/flows';
import { becomes, gone, says, shown } from './support/see';
import { windowOf } from './support/session';
import { mailStage, restartApiWithMail, useReset } from './support/stack';
import { inWords, mark, since, useBrowser, type Window } from './support/window';
import { words } from './support/words';

// "E-mail switched off" of docs/FRONTEND_WALK.md section 6.6, checks 257 to 260: the API is
// restarted with `MAIL_STAGE` `off` for the first two checks and with `on` again for the last
// two. The file restarts the API itself, twice, and leaves e-mail switched on.
// Test names: the section's number is that of docs/FRONTEND_WALK.md.
describe('6.6 E-mail switched off', () => {
  useReset();
  useBrowser();

  // An invitation never made, and one that waits since before e-mail was switched off.
  const OFF = `walk-${TAG}-off@example.com`;
  const WAITING = `walk-${TAG}-w@example.com`;
  // The routes the checks use, called once after each restart.
  const ROUTES: [string, string, unknown?][] = [
    ['GET', '/me'],
    ['GET', '/calendars'],
    ['GET', `/calendars/${ADA}/week`],
    ['GET', `/calendars/${ADA}/settings`],
    ['GET', `/calendars/${ADA}/mail/settings`],
    ['GET', `/calendars/${ADA}/users`],
    ['POST', `/calendars/${ADA}/users`, {}],
    ['POST', `/calendars/${ADA}/users/none/invitation`],
    ['DELETE', `/calendars/${ADA}/users/none`],
  ];

  let admin: Window;
  beforeAll(async () => {
    await (await apiAs('admin'))('POST', `/calendars/${ADA}/users`, { email: WAITING });
    admin = await windowOf('admin');
    await weekScreen(admin.page).loaded();
  });
  // Whatever happened, the stack is left with e-mail switched on.
  afterAll(async () => {
    if (mailStage() === 'off') await restartApiWithMail('on');
  }, 400_000);

  const api = (from: number): string[] => since(admin, from).filter((request) => request.path.startsWith('/api/')).map(inWords);
  const to = async (screen: string): Promise<void> => {
    await frame(admin.page).link(screen).click();
  };

  describe('with e-mail off', () => {
    beforeAll(async () => {
      await restartApiWithMail('off');
      await wakeRoutes('admin', ROUTES);
    }, 400_000);

    check(257, async () => {
      const settings = settingsScreen(admin.page);
      const from = mark(admin);
      await to(words.frame.nav.settings);
      // The calendar's settings and "Calendar name" as before.
      await shown(settings.field('cancellationNoticeHours'));
      await shown(settings.save);
      await shown(settings.naming.name);
      await says(settings.daily.unavailable, words.failures.reasons.mail_unavailable);
      await gone(settings.daily.form);
      await gone(settings.daily.retry);
      await becomes(() => api(from).filter((request) => request.includes('/mail/settings')), [`GET /api/calendars/${ADA}/mail/settings 503`]);
    });

    check(258, async () => {
      const users = usersScreen(admin.page);
      const { inviting } = users;
      await to(words.frame.nav.users);
      await users.email.fill(OFF);
      await users.invite.click();
      const from = mark(admin);
      await inviting.confirm.click();
      await says(inviting.failure, words.failures.reasons.mail_unavailable);
      await becomes(() => api(from).filter((request) => request.startsWith('POST')), [`POST /api/calendars/${ADA}/users 503`]);
      await inviting.back.click();
      await gone(inviting.dialog);
      await becomes(() => users.row(OFF).count(), 0);
      await users.email.fill('');
      // An invitation that waits is not sent again either.
      await users.row(WAITING).resend.click();
      await inviting.confirm.click();
      await says(inviting.failure, words.failures.reasons.mail_unavailable);
      await inviting.back.click();
      await gone(inviting.dialog);
    });
  });

  describe('with e-mail on again', () => {
    beforeAll(async () => {
      await restartApiWithMail('on');
      await wakeRoutes('admin', ROUTES);
    }, 400_000);

    check(259, async () => {
      const settings = settingsScreen(admin.page);
      await to(words.frame.nav.week);
      await to(words.frame.nav.settings);
      await shown(settings.daily.hour);
      await shown(settings.daily.enabled);
      await gone(settings.daily.unavailable);
    });

    check(260, async () => {
      const users = usersScreen(admin.page);
      await to(words.frame.nav.users);
      await invite(admin, OFF);
      await says(users.row(OFF).status, words.users.status.pending);
      // What was made is removed: the two invitations.
      for (const address of [OFF, WAITING]) {
        await users.row(address).remove.click();
        await users.removing.remove.click();
        await gone(users.removing.dialog);
        await becomes(() => users.row(address).count(), 0);
      }
    });
  });

  // The browser's own lines for the three answers 503 while e-mail is off: the daily e-mail's
  // settings, the invitation, the invitation sent again.
  consoleIsClean(() => [admin], [{ line: /status of 503/, times: 3 }]);
});
