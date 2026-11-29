import { CalendarId, type Language, type MyCalendar, type Role } from '@shared-calendar/shared';
import { combineLatest, fromEvent, merge, Subscription } from 'rxjs';
import { distinctUntilChanged, filter, map, skip, startWith, take } from 'rxjs/operators';
import { AppointmentsScreen } from '../logic/appointments.screen';
import { AssistantScreen } from '../logic/assistant.screen';
import { AvailabilityScreen } from '../logic/availability.screen';
import { ChoosePasswordScreen } from '../logic/choose-password.screen';
import { DateScreen } from '../logic/date.screen';
import { DailyMailScreen } from '../logic/daily-mail.screen';
import { firstLanguage, PageLanguage } from '../logic/language';
import { MailScreen } from '../logic/mail.screen';
import { MeScreen } from '../logic/me.screen';
import { PasswordScreen } from '../logic/password.screen';
import { SettingsScreen } from '../logic/settings.screen';
import { failureText } from '../logic/texts';
import { UsersScreen } from '../logic/users.screen';
import { WeekScreen } from '../logic/week.screen';
import { PAGE_TEXTS, type FrameTexts, type PageTexts } from '../texts/texts';
import { LanguageMemory, type LanguageStorage } from '../services/language-memory';
import { LanguageService } from '../services/language.service';
import type { ApiConfig } from '../services/api';
import { AppointmentsService } from '../services/appointments.service';
import { AssistantService } from '../services/assistant.service';
import { AvailabilityRulesService } from '../services/availability-rules.service';
import { AvailabilityTypesService } from '../services/availability-types.service';
import { CalendarSettingsService } from '../services/calendar-settings.service';
import { CalendarService } from '../services/calendar.service';
import { ChangePasswordService } from '../services/change-password.service';
import type { CognitoConfig } from '../services/cognito';
import { LoginService } from '../services/login.service';
import { LogoutService, type Resettable } from '../services/logout.service';
import { MailSettingsService } from '../services/mail-settings.service';
import { MailService } from '../services/mail.service';
import { RefreshService } from '../services/refresh.service';
import { SessionStore } from '../services/session.store';
import { MeService } from '../services/me.service';
import type { MeResult } from '../services/me.types';
import { UsersService } from '../services/users.service';
import { mountAppointments } from './appointments.view';
import { mountAssistant } from './assistant.view';
import { mountConfirm } from './availability.parts';
import { mountAvailability } from './availability.view';
import { mountChoosePassword, type ChoosePasswordDeps } from './choose-password.view';
import { mountDate } from './date.view';
import { mountLogin, type LoginDeps } from './login.view';
import { mountMe } from './me.view';
import { fillPage } from './page-texts';
import { mountPassword } from './password.view';
import { mountDailyMail, mountSettings } from './settings.view';
import { mountUsers } from './users.view';
import { mountWeek } from './week.view';

// The shell (docs/FRONTEND_ARCHITECTURE.md section 6): the start-up, the switch between the
// login and the frame of the application according to the session, and inside the frame the
// switch between the calendars and the screens according to the address.

// The whole configuration, as the entry file hands it over: `cognitoUrl` and `clientId` for the
// login, the refresh and the sign-out, `apiUrl` for the API services of each session, and
// whether the change of a password skips the sign-out everywhere that follows it: true only
// against the local stack, whose Cognito emulator cannot do it (docs/FRONTEND_SERVICES.md
// section 8, decision 67). It is skipped only when `skipGlobalSignOut` is true, so that a
// configuration without it always signs out.
// `testLanguage`, given only by the development server's bundle, makes the padded test language
// out of a language's texts; the page is then shown in it when its address asks for it with
// `?padded` (docs/MULTILANGUAGE_ARCHITECTURE.md section 6.3, rule 4).
// `defaultLanguage` is the bundle's, the page's language when neither this browser's memory nor
// its own languages name one the calendar speaks; `storage` is the browser's, where the language
// chosen is remembered, or null where it cannot be had (docs/MULTILANGUAGE_PLAN.md finding F11).
export type AppConfig = ApiConfig &
  CognitoConfig & {
    skipGlobalSignOut?: boolean;
    testLanguage?: (texts: PageTexts) => PageTexts;
    defaultLanguage: Language;
    storage: LanguageStorage | null;
  };

// What the shell needs of the configuration for each session: the API's address for the API
// services, Cognito's and the skip value for the change of password.
export type ShellConfig = ApiConfig & Pick<CognitoConfig, 'cognitoUrl'> & { skipGlobalSignOut?: boolean };

// Who is signed in, as the header sees it: never the Session, which holds the tokens
// (docs/FRONTEND_ARCHITECTURE.md section 3, rule 11).
export type Person = { email: string };

// The calendar on screen, the one the address names: its identifier, its name for the header, and
// the role the person's screens are drawn for in it, as GET /me answers it
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13). A super-user is linked to no calendar: the
// calendar of the address is shown to one with the Administrator's screens and without a name,
// which GET /me does not hold.
export type ChosenCalendar = Pick<MyCalendar, 'calendarId' | 'name'> & { role: Role };

// What the shell uses of the MeService: the one read of who the person is, made when they arrive.
export type PersonReader = Pick<MeService, 'getMe' | 'meResult$'>;

// What the shell uses of the LogoutService: its one method. No view reads how telling Cognito
// went (docs/FRONTEND_SERVICES.md section 8, decision 50).
export type LogoutDeps = Pick<LogoutService, 'logout'>;

export type ShellDeps = {
  config: ShellConfig; // where the API and Cognito are, for the services of each session
  // The page's language: the page is filled from its texts before anything is shown, and again
  // when the person chooses another on the sign-in screen.
  language: PageLanguage;
  // The whole store: an API service reads the token from it at the moment of each call
  // (docs/FRONTEND_SERVICES.md section 2, rule 9). The shell itself uses `session$` only.
  store: SessionStore;
  login: LoginDeps;
  // "Choose your password", shown in the login's place while the LoginService asks for a new
  // password (docs/FRONTEND_ARCHITECTURE.md section 6): mounted and started with the login view,
  // ended with it. None unless given.
  choose?: ChoosePasswordDeps & Pick<ChoosePasswordScreen, 'start'>;
  logout: LogoutDeps;
  // The services that live as long as the page, put back to their first state after a change of
  // password as "Sign out" puts them back (docs/FRONTEND_SERVICES.md section 8, decision 53):
  // the LoginService and the RefreshService; none unless given.
  pageWide?: readonly Resettable[];
  screens?: readonly Screen[]; // the table of screens; SCREENS unless a test brings its own
  // Makes the service of a person's own language, one per person who signs in: the real one on
  // the store unless a test brings its own (docs/MULTILANGUAGE_PLAN.md finding F11).
  accountLanguage?: () => AccountLanguage;
  // Makes the service that reads who the person is and which calendars they are in, one per
  // person who signs in: the real one on the store unless a test brings its own.
  personReader?: () => PersonReader;
};

// What the shell and "My details" use of the LanguageService.
export type AccountLanguage = Pick<LanguageService, 'read' | 'readResult$' | 'write' | 'writeResult$'>;

// What belongs to one person's stay in one calendar: the API services and the logic objects,
// created when the person enters the calendar and dropped when they leave it, so that nothing of
// one person's data, or of one calendar's, can be replayed to the next
// (docs/FRONTEND_ARCHITECTURE.md section 6, point 4).
// `calendar` is the calendar on screen, and `role` the person's role in it, for the views that
// show a part to one role only. `week`, `list`,
// `settings`, `accounts` and `availability` are the logic objects of the five screens: the
// week, "My appointments", the settings, the users and the availability; `date` is the
// availability's second logic object, for its part about a single date. `users` is the
// service the week's book dialog and the users screen share; `types` and `rules` are the two
// services of the availability, whose view calls their deletes. `assistant` is the logic object
// of the assistant's panel, which is no screen: it is mounted once for the session, beside
// whichever screen is on show. `mail` is the logic object of the week's "E-mail…" dialog. `me`
// is the logic object of "My details". `daily` is the logic object of the settings' "Daily e-mail".
// `password` is the
// logic object of the password screen, and `changes` the service it uses, whose success the
// shell also hears.
export type SessionObjects = {
  calendar: ChosenCalendar;
  role: Role;
  // The page texts of the language in use, for the views that put words with data.
  texts: PageTexts;
  // The person's own language, which "My details" saves.
  account: AccountLanguage;
  week: WeekScreen;
  list: AppointmentsScreen;
  settings: SettingsScreen;
  daily: DailyMailScreen;
  accounts: UsersScreen;
  availability: AvailabilityScreen;
  date: DateScreen;
  appointments: AppointmentsService;
  users: UsersService;
  types: AvailabilityTypesService;
  rules: AvailabilityRulesService;
  assistant: AssistantScreen;
  mail: MailScreen;
  me: MeScreen;
  password: PasswordScreen;
  changes: ChangePasswordService;
};

function sessionObjects(config: ShellConfig, store: SessionStore, chosen: ChosenCalendar, texts: PageTexts, account: AccountLanguage): SessionObjects {
  const { calendarId, role } = chosen;
  const calendar = new CalendarService(config, store, calendarId);
  const appointments = new AppointmentsService(config, store, calendarId);
  const users = new UsersService(config, store, calendarId);
  // One service for the settings: the list screen and the availability screen read them for
  // the calendar's time zone, the settings screen reads and saves them.
  const calendarSettings = new CalendarSettingsService(config, store, calendarId);
  // Notifies each time the page becomes visible again (the person comes back to the tab, or
  // brings the window back up): the screen on show then loads what it shows again, to show
  // what other people booked or cancelled in the meantime. The API cannot push, and nothing is
  // asked on a timer (docs/FRONTEND_VIEW_PLAN.md section 8, decision 11).
  const visible$ = fromEvent(document, 'visibilitychange').pipe(filter(() => document.visibilityState === 'visible'));
  // The assistant's panel. A change it made is one more moment at which the screen on show
  // must load again: the screens are handed one stream for both, and none of them knows the
  // panel (docs/FRONTEND_ARCHITECTURE.md section 6.1). The panel is told the role, as the week
  // is, to say a refused change for it; its service sends the calendar on screen with each
  // message.
  const assistant = new AssistantScreen(new AssistantService(config, store, calendarId), role, texts);
  const again$ = merge(visible$, assistant.changed$);
  const now = () => new Date();
  const week = new WeekScreen(calendar, appointments, role, now, again$, texts);
  // The list screen hands an appointment to move over to the week screen.
  const list = new AppointmentsScreen(calendarSettings, appointments, week, role, now, again$, texts);
  const settings = new SettingsScreen(calendarSettings, texts);
  // The settings' "Daily e-mail": the daily mail's settings through a service of their own, and
  // the calendar's time zone from what the settings screen reads (docs/EMAIL_ARCHITECTURE.md
  // section 11).
  const daily = new DailyMailScreen(new MailSettingsService(config, store, calendarId), calendarSettings, texts);
  const accounts = new UsersScreen(users, again$, texts);
  const types = new AvailabilityTypesService(config, store, calendarId);
  const rules = new AvailabilityRulesService(config, store, calendarId);
  const availability = new AvailabilityScreen(calendarSettings, types, rules, now, again$, texts);
  // The part about a single date reads the calendar view of that one date through a
  // CalendarService of its own: the service has one pair of streams and one pending call, and
  // the week's must keep the week (docs/FRONTEND_SERVICES.md section 18). What the
  // availability screen knows (the time zone, the types, the patterns) is handed over.
  const date = new DateScreen(availability.known$, new CalendarService(config, store, calendarId), types, rules, now, again$, texts);
  // The person's own facts: read through GET /me, the Administrator's saved through the users
  // service, the one the users screen uses (docs/EMAIL_ARCHITECTURE.md section 9.1); and the
  // person's language, saved straight at Cognito.
  const me = new MeScreen(new MeService(config, store), users, role, again$, account, texts);
  // The week's "E-mail…" dialog, with a MeService of its own: it reads the person's address once
  // a mail is asked for, and "My details" must not hear that read as its own.
  const mail = new MailScreen(new MailService(config, store, calendarId), new MeService(config, store), role, texts);
  // The change of the person's own password, straight at Cognito (docs/FRONTEND_SERVICES.md
  // section 22).
  const changes = new ChangePasswordService({ cognitoUrl: config.cognitoUrl, skipGlobalSignOut: config.skipGlobalSignOut === true }, store);
  const password = new PasswordScreen(changes, texts);
  return { calendar: chosen, role, texts, account, week, list, settings, daily, accounts, availability, date, appointments, users, types, rules, assistant, mail, me, password, changes };
}

// A screen of a calendar: the ending of its address (the URL's hash, after the calendar), its
// name in the navigation, the roles that may see it, its element in index.html, and how it is shown: the view is mounted on
// the element, then its logic object is started (docs/FRONTEND_ARCHITECTURE.md section 6,
// point 5). The subscription returned holds both.
export type Screen = {
  path: string;
  label: (frame: FrameTexts) => string;
  roles: readonly Role[];
  element: string;
  show: (root: HTMLElement, objects: SessionObjects) => Subscription;
};

const WEEK_PATH = '/week';

// The address of the screens' place while no calendar is on screen, and the address of a screen of
// a calendar: the calendar's identifier is in it, so that a page loaded again stays on its
// calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13).
const CALENDARS_HASH = '#/calendars';
export function screenHash(calendarId: string, path: string): string {
  return `${CALENDARS_HASH}/${calendarId}${path}`;
}
// The calendar's identifier and the screen's ending in an address, each empty when the address
// holds none.
function placeIn(hash: string): { calendarId: string; path: string } {
  const match = /^#\/calendars\/([^/]+)(\/.*)?$/.exec(hash);
  return { calendarId: match?.[1] ?? '', path: match?.[2] ?? '' };
}

// The table of screens, in the order of the navigation. A role's first screen is the one shown
// for an empty, unknown or forbidden address.
export const SCREENS: readonly Screen[] = [
  {
    path: WEEK_PATH,
    label: (frame) => frame.nav.week,
    roles: ['admin', 'user'],
    element: '#week',
    show: (root, { week, appointments, users, mail, role, texts }) => {
      const subscription = mountWeek(root, { screen: week, appointments, users, mail, role, texts });
      subscription.add(week.start());
      subscription.add(mail.start());
      return subscription;
    },
  },
  {
    path: '/appointments',
    label: (frame) => frame.nav.appointments,
    roles: ['user'],
    element: '#appointments',
    show: (root, { list, appointments, calendar, texts }) => {
      // The view is handed the way to the week, for an appointment it sends there to be moved:
      // a change of address, which the shell follows like any other.
      const showWeek = () => {
        window.location.hash = screenHash(calendar.calendarId, WEEK_PATH);
      };
      const subscription = mountAppointments(root, { screen: list, appointments, showWeek, texts });
      subscription.add(list.start());
      return subscription;
    },
  },
  {
    path: '/settings',
    label: (frame) => frame.nav.settings,
    roles: ['admin'],
    element: '#settings',
    // The settings screen reads once, when it is shown, and has nothing to load again on. When
    // the assistant made a change while it is on show, it is started afresh: the form is filled
    // with what the server holds, and values typed and not saved are gone, as on leaving. Its part
    // "Daily e-mail" is mounted and started beside it, after it, so that it hears the time zone
    // the settings read; the assistant changes nothing of the mail, so the part is not restarted.
    show: (root, { settings, daily, assistant, texts }) => {
      const subscription = mountSettings(root, settings, texts);
      subscription.add(mountDailyMail(root, daily, texts));
      let started = settings.start();
      subscription.add(daily.start());
      subscription.add(
        assistant.changed$.subscribe(() => {
          started.unsubscribe();
          started = settings.start();
        }),
      );
      subscription.add(() => started.unsubscribe());
      return subscription;
    },
  },
  {
    path: '/users',
    label: (frame) => frame.nav.users,
    roles: ['admin'],
    element: '#users',
    show: (root, { accounts, users, texts }) => {
      const subscription = mountUsers(root, { screen: accounts, users, texts });
      subscription.add(accounts.start());
      return subscription;
    },
  },
  {
    path: '/availability',
    label: (frame) => frame.nav.availability,
    roles: ['admin'],
    element: '#availability',
    // One screen, two views and two logic objects: the types and the patterns, and a single
    // date. Both views open the one dialog that confirms, mounted here and handed to each.
    // The availability screen is started first: its three reads leave, and the object of a
    // single date, which reads nothing until a date is shown, then takes what it knows.
    show: (root, { availability, date, types, rules, texts }) => {
      const confirm = mountConfirm(root);
      const subscription = mountAvailability(root, { screen: availability, types, rules, confirm, texts });
      subscription.add(mountDate(root, { screen: date, confirm }));
      subscription.add(confirm.subscription);
      subscription.add(availability.start());
      subscription.add(date.start());
      return subscription;
    },
  },
  {
    // For both roles, just before the password: each person reads their own facts; the
    // Administrator also changes them (docs/EMAIL_ARCHITECTURE.md section 11).
    path: '/me',
    label: (frame) => frame.nav.me,
    roles: ['admin', 'user'],
    element: '#me',
    show: (root, { me }) => {
      const subscription = mountMe(root, me);
      subscription.add(me.start());
      return subscription;
    },
  },
  {
    // Last in the navigation, for both roles: each person changes their own password, and only
    // theirs (docs/CHANGE_PASSWORD_PLAN.md section 2, decisions D1 and D3).
    path: '/password',
    label: (frame) => frame.nav.password,
    roles: ['admin', 'user'],
    element: '#password',
    show: (root, { password }) => {
      const subscription = mountPassword(root, password);
      subscription.add(password.start());
      return subscription;
    },
  },
];

// The start-up, called once by the entry file: creates the store and the three services that
// live as long as the page, starts the automatic refresh (docs/FRONTEND_SERVICES.md section
// 11.6) and mounts the shell on the page. The sign-out service is given the other two, which it
// puts back to their first state at a sign-out. It is not ended with the shell: a request that
// tells Cognito of a sign-out ends by itself (docs/FRONTEND_SERVICES.md section 8, decision 48).
export function runShell(config: AppConfig): Subscription {
  // The language this browser remembers, else its own, else the bundle's; its texts padded when
  // the development server's page asks for the padded test language.
  const padded = config.testLanguage !== undefined && window.location.search === '?padded';
  const memory = new LanguageMemory(config.storage);
  const first = firstLanguage(memory.read(), window.navigator.languages, config.defaultLanguage);
  const language = new PageLanguage(first, (code) => (padded ? config.testLanguage!(PAGE_TEXTS[code]) : PAGE_TEXTS[code]), memory);
  const store = new SessionStore();
  const login = new LoginService(config, store);
  const refresh = new RefreshService(config, store);
  const logout = new LogoutService(config, store, [login, refresh]);
  // Lives as long as the page, as the LoginService it follows does.
  const choose = new ChoosePasswordScreen(login, () => language.state.texts);
  refresh.start();
  const subscription = mountShell(document.body, { config, language, store, login, choose, logout, pageWide: [login, refresh] });
  subscription.add(() => refresh.stop());
  return subscription;
}

// Shows the login or the frame at every change of person, and in the frame the calendar and the
// screen of the address. `root` holds the elements #login and #app of index.html.
export function mountShell(
  root: HTMLElement,
  {
    config,
    language,
    store,
    login,
    choose,
    logout,
    pageWide = [],
    screens: table = SCREENS,
    accountLanguage = () => new LanguageService(config, store),
    personReader = () => new MeService(config, store),
  }: ShellDeps,
): Subscription {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const loginRoot = find('#login');
  const frame = find('#app');
  const username = find('#app .username');
  const role = find('#app .role');
  const calendarName = find('#app .calendar-name');
  const nav = find('#app .nav');
  const linkTemplate = find<HTMLTemplateElement>('#tpl-nav-link');
  const panel = find('#assistant');
  const nowhere = find('#calendars');
  const unread = find('#calendars .failure');
  const none = find('#calendars .empty');

  // "Sign out" calls the service and nothing else (docs/FRONTEND_ARCHITECTURE.md section 6,
  // point 2): the service clears the store during the call, and the screen changes because the
  // session stream then notifies null. Cognito is told after, and its answer is shown nowhere.
  find('#app .sign-out').onclick = () => logout.logout();

  // What the login says the next time it is shown: "Password changed" after a change, set below
  // and given to the login view once, in the words of the language in use.
  let notice = (_texts: PageTexts) => '';

  // One calendar on screen, for one person: the header's name and role, the navigation, the
  // assistant's panel and whatever belongs to this stay in the calendar are made here, and end
  // with `leave` (docs/FRONTEND_ARCHITECTURE.md section 6, points 4 to 6). `go` shows the screen
  // whose address ends in `path`, or the role's first screen for an empty, unknown or forbidden
  // ending, and answers the screen's whole address.
  const open = (chosen: ChosenCalendar, account: AccountLanguage): { go: (path: string) => string; leave: () => void } => {
    const { texts } = language.state;
    calendarName.textContent = chosen.name;
    role.textContent = texts.frame.roles[chosen.role];
    const objects = sessionObjects(config, store, chosen, texts, account);

    // The navigation: one link per screen this role may see.
    const screens = table.filter((screen) => screen.roles.includes(chosen.role));
    const links = screens.map((screen) => {
      const link = linkTemplate.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
      link.href = screenHash(chosen.calendarId, screen.path);
      link.textContent = screen.label(texts.frame);
      return link;
    });
    nav.replaceChildren(...links);

    // The assistant's panel is no screen: it has no address and no link, and is mounted here,
    // once, for as long as the calendar is on screen, whichever screens are shown meanwhile. View
    // first, then its logic object, as for a screen (docs/FRONTEND_ARCHITECTURE.md section 3,
    // rule 8).
    panel.hidden = false;
    const assistant = mountAssistant(panel, objects.assistant);
    assistant.add(objects.assistant.start());

    // A change of password that succeeded. The service says so before it clears the store, so
    // this runs while the person is still signed in: the page-wide services are put back to their
    // first state, as at a sign-out, and the login shown a moment later says "Password changed"
    // (docs/FRONTEND_ARCHITECTURE.md section 6). The service is this stay's own, created just
    // above: its result stream has nothing earlier to replay.
    const changed = objects.changes.changePasswordResult$.pipe(filter((result) => result.status === 'success')).subscribe(() => {
      pageWide.forEach((service) => service.reset());
      notice = (words) => words.password.changed;
    });

    // The screen on show, with its logic object.
    let current: Screen | undefined;
    let shown: Subscription | undefined;

    const go = (path: string): string => {
      const screen = screens.find((candidate) => candidate.path === path) ?? screens[0]!;
      const address = screenHash(chosen.calendarId, screen.path);
      if (screen === current) return address; // an address put right while its screen is on show changes nothing
      shown?.unsubscribe(); // leaves the screen before
      current = screen;
      links.forEach((link, i) => {
        if (screens[i] === screen) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      // On a phone the navigation is a strip that scrolls sideways in its own box, and drawn
      // again it may stand where the link on show is out of sight: the strip alone is scrolled
      // just enough to show that link whole, the page itself never.
      const strip = nav.getBoundingClientRect();
      const link = links[screens.indexOf(screen)]!.getBoundingClientRect();
      nav.scrollLeft += Math.min(0, link.left - strip.left) + Math.max(0, link.right - strip.right);
      const element = find(screen.element);
      element.hidden = false;
      shown = screen.show(element, objects);
      shown.add(() => {
        element.hidden = true;
      });
      return address;
    };

    const leave = () => {
      shown?.unsubscribe();
      changed.unsubscribe();
      assistant.unsubscribe();
      panel.hidden = true;
      nav.replaceChildren();
      calendarName.textContent = '';
      role.textContent = '';
    };
    return { go, leave };
  };

  // The frame for one person, once GET /me has said who they are: the header is filled here and
  // emptied when the person leaves, and the calendar and the screen on show follow the address.
  // The calendar of the address is one of the person's, or any calendar for a super-user; for an
  // address that names none, or another's, it is the person's first calendar by name. A person
  // with no calendar to show, and one whose calendars could not be read, stands at the address of
  // no calendar, where the page says so: the first is told that their account is in no calendar,
  // the second what went wrong, and a super-user, who reaches a calendar by its address, nothing.
  // Every address is put right in place, without a new step in the browser's history: the back
  // button does not come back to the wrong one.
  const enter = (person: Person, account: AccountLanguage, me: MeResult): Subscription => {
    const { texts } = language.state;
    username.textContent = person.email;
    // A language saved in "My details" becomes the page's, and this browser's memory: the frame
    // is then entered again in it (below, in `arrive`). The result stream replays the last write,
    // the first sign-in's or the one that brought the frame here: its language is the one in use,
    // and choosing it again changes nothing.
    const saved = account.writeResult$.subscribe((result) => {
      if (result.status === 'success') language.choose(result.language);
    });

    const known = me.status === 'success' ? me.me : null;
    const calendars = [...(known?.calendars ?? [])].sort((a, b) => a.name.localeCompare(b.name, language.state.language));
    const chosenBy = (calendarId: string): ChosenCalendar | undefined => {
      const own = calendars.find((calendar) => calendar.calendarId === calendarId);
      if (own !== undefined) return own;
      if (known?.superuser === true && CalendarId.safeParse(calendarId).success) return { calendarId, name: '', role: 'admin' };
      return calendars[0];
    };

    // The calendar on screen, if any.
    let inside: (ReturnType<typeof open> & { calendarId: string }) | undefined;

    const session = fromEvent(window, 'hashchange')
      .pipe(startWith(null))
      .subscribe(() => {
        const place = placeIn(window.location.hash);
        const chosen = chosenBy(place.calendarId);
        if (inside !== undefined && inside.calendarId !== chosen?.calendarId) {
          inside.leave();
          inside = undefined;
        }
        let address = CALENDARS_HASH;
        if (chosen === undefined) {
          nowhere.hidden = false;
          unread.hidden = me.status === 'success';
          unread.textContent = me.status === 'success' ? '' : failureText(texts.failures, me.reason);
          none.hidden = known === null || known.superuser;
          none.textContent = none.hidden ? '' : texts.failures.reasons.no_role;
        } else {
          nowhere.hidden = true;
          inside ??= { ...open(chosen, account), calendarId: chosen.calendarId };
          address = inside.go(place.path);
        }
        if (window.location.hash !== address) window.history.replaceState(null, '', address);
      });

    session.add(() => {
      inside?.leave();
      saved.unsubscribe();
      nowhere.hidden = true;
      unread.hidden = true;
      unread.textContent = '';
      none.hidden = true;
      none.textContent = '';
      username.textContent = '';
    });
    return session;
  };

  // The login view, with "Choose your password" beside it when given: view first, then its logic
  // object (docs/FRONTEND_ARCHITECTURE.md section 3, rule 8).
  const showLogin = (): Subscription => {
    const shown = mountLogin(loginRoot, login, language, notice);
    if (choose) {
      shown.add(mountChoosePassword(loginRoot, choose));
      shown.add(choose.start());
    }
    return shown;
  };

  // A person who signs in: the login and the frame stay hidden while their account's language is
  // read at Cognito (docs/MULTILANGUAGE_PLAN.md finding F11) and GET /me is asked who they are
  // and which calendars they are in (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2), then the
  // frame is entered. A language of the calendar becomes the page's, and this browser's memory.
  // None, or a word that is not one: the page writes its own language to the account, once,
  // without waiting for the answer; a write that fails is made again at the next sign-in, and
  // says nothing. A read that fails: the frame in the page's language, nothing written. While
  // the person stays, a language saved in "My details" enters the frame again, in it, at the
  // same address, so in the same calendar (docs/MULTILANGUAGE_PLAN.md decision D1).
  const arrive = (person: Person): Subscription => {
    const account = accountLanguage();
    const reader = personReader();
    let entered: Subscription | undefined;
    let me: MeResult | undefined;
    // The two reads' own subscription ends with their answers: the person's stay is another.
    const arrival = new Subscription();
    arrival.add(
      combineLatest([account.readResult$.pipe(take(1)), reader.meResult$.pipe(take(1))]).subscribe(([result, answer]) => {
        if (result.status === 'success' && result.language !== null) language.choose(result.language);
        else if (result.status === 'success') account.write(language.state.language);
        frame.hidden = false;
        me = answer;
        entered = enter(person, account, answer);
      }),
    );
    arrival.add(
      language.state$.pipe(skip(1)).subscribe(() => {
        if (entered === undefined || me === undefined) return;
        entered.unsubscribe();
        entered = enter(person, account, me);
      }),
    );
    arrival.add(() => {
      entered?.unsubscribe();
      frame.hidden = true;
    });
    account.read();
    reader.getMe();
    return arrival;
  };

  // What is on screen: the login view, or one person's frame.
  let current: Subscription | undefined;

  // The page's fixed texts and its `<html lang>`, from the language in use: first before anything
  // is shown, again at each language chosen on the sign-in screen.
  const filled = language.state$.subscribe((state) => fillPage(root.ownerDocument, state.texts.html, state.language));

  const subscription = store.session$
    .pipe(
      // The tokens stop here: only the address goes further.
      map((session): Person | null => session && { email: session.email }),
      // A refreshed session is the same person: the screen stays as it is
      // (docs/FRONTEND_ARCHITECTURE.md section 6, point 3).
      distinctUntilChanged((a, b) => a?.email === b?.email),
    )
    .subscribe((person) => {
      current?.unsubscribe(); // leaves the login view or the previous person's frame
      loginRoot.hidden = person !== null;
      frame.hidden = true;
      current = person === null ? showLogin() : arrive(person);
      notice = () => ''; // said once
    });

  // Ending the shell leaves whatever is on screen and hides both.
  subscription.add(() => {
    current?.unsubscribe();
    filled.unsubscribe();
    loginRoot.hidden = true;
    frame.hidden = true;
  });
  return subscription;
}
