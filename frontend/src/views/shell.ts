import { PRIVACY_HASH, type CalendarSummary, type Language, type MyCalendar, type PersonResponse, type Role } from '@shared-calendar/shared';
import { combineLatest, fromEvent, merge, Subject, Subscription, type Observable } from 'rxjs';
import { distinctUntilChanged, filter, map, skip, startWith, take } from 'rxjs/operators';
import { AllCalendarsScreen } from '../logic/all-calendars.screen';
import { AppointmentsScreen } from '../logic/appointments.screen';
import { AssistantSettingsScreen } from '../logic/assistant-settings.screen';
import { AssistantScreen } from '../logic/assistant.screen';
import { AvailabilityScreen } from '../logic/availability.screen';
import { CalendarNameScreen } from '../logic/calendar-name.screen';
import { CalendarPrivacyScreen } from '../logic/calendar-privacy.screen';
import { PrivacyNoticeScreen } from '../logic/privacy-notice.screen';
import { CalendarPrivacyService } from '../services/calendar-privacy.service';
import { CalendarsScreen } from '../logic/calendars.screen';
import { ChoosePasswordScreen } from '../logic/choose-password.screen';
import { ForgotPasswordScreen } from '../logic/forgot-password.screen';
import { DateScreen } from '../logic/date.screen';
import { DailyMailScreen } from '../logic/daily-mail.screen';
import { DetailsScreen } from '../logic/details.screen';
import { firstLanguage, PageLanguage } from '../logic/language';
import { MailScreen } from '../logic/mail.screen';
import { MeScreen } from '../logic/me.screen';
import { PasswordScreen } from '../logic/password.screen';
import { lacksDetails } from '../logic/profile.model';
import { SettingsScreen } from '../logic/settings.screen';
import { UsersScreen } from '../logic/users.screen';
import { WeekScreen } from '../logic/week.screen';
import { PAGE_TEXTS, type FrameTexts, type PageTexts } from '../texts/texts';
import { LanguageMemory, type LanguageStorage } from '../services/language-memory';
import { LanguageService } from '../services/language.service';
import type { ApiConfig } from '../services/api';
import { AppointmentsService } from '../services/appointments.service';
import { AssistantSettingsService } from '../services/assistant-settings.service';
import { AssistantService } from '../services/assistant.service';
import { AvailabilityRulesService } from '../services/availability-rules.service';
import { AvailabilityTypesService } from '../services/availability-types.service';
import { CalendarSettingsService } from '../services/calendar-settings.service';
import { CalendarService } from '../services/calendar.service';
import { CalendarsService } from '../services/calendars.service';
import { ChangePasswordService } from '../services/change-password.service';
import type { CognitoConfig } from '../services/cognito';
import { ForgotPasswordService } from '../services/forgot-password.service';
import { LoginService } from '../services/login.service';
import { LogoutService, type Resettable } from '../services/logout.service';
import { MailSettingsService } from '../services/mail-settings.service';
import { MailService } from '../services/mail.service';
import { RefreshService } from '../services/refresh.service';
import { SessionStore } from '../services/session.store';
import { MeService } from '../services/me.service';
import { UsersService } from '../services/users.service';
import { mountAllCalendars } from './all-calendars.view';
import { mountAppointments } from './appointments.view';
import { mountAssistantSettings } from './assistant-settings.view';
import { mountAssistant, showPayer } from './assistant.view';
import { mountConfirm } from './availability.parts';
import { mountAvailability } from './availability.view';
import { mountCalendarPrivacy } from './calendar-privacy.view';
import { mountCalendars } from './calendars.view';
import { mountChoosePassword, type ChoosePasswordDeps } from './choose-password.view';
import { mountForgotPassword, type ForgotPasswordDeps } from './forgot-password.view';
import { mountDate } from './date.view';
import { mountDetails } from './details.view';
import { mountLogin, type LoginDeps, type LoginForgot } from './login.view';
import { mountMe } from './me.view';
import { fillPage } from './page-texts';
import { mountPassword } from './password.view';
import { mountCalendarName, mountDailyMail, mountPrivacyNotice, mountSettings } from './settings.view';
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
// calendar of the address is shown to one with the Administrator's screens, under the name
// GET /calendars gives it, and `superuser` says so, for the header, which names the person as
// what they are.
export type ChosenCalendar = Pick<MyCalendar, 'calendarId' | 'name'> & { role: Role; superuser: boolean };

// What the shell uses of the MeService of a person's stay: the read of who the person is, made
// when they arrive; the person of every later answer, which says anew which calendars are theirs;
// the calls of "Calendars" and of "Your details", which this one service makes; and the result of
// a leaving, which may have ended the account.
export type PersonReader = Pick<
  MeService,
  'getMe' | 'meResult$' | 'person$' | 'saveDetails' | 'saveDetailsResult$' | 'answerInvitation' | 'answerInvitationResult$' | 'leaveCalendar' | 'leaveCalendarResult$'
>;

// What the shell uses of the CalendarsService of a person's stay, which only a super-user's stay
// calls: the list of every calendar, read when a super-user arrives, which says which calendars one
// may enter and under which name; and the calls of "All calendars", which this one service makes.
export type AllCalendarsReader = Pick<
  CalendarsService,
  | 'listCalendars'
  | 'listCalendarsResult$'
  | 'createCalendar'
  | 'createCalendarResult$'
  | 'renameCalendar'
  | 'renameCalendarResult$'
  | 'deleteCalendar'
  | 'deleteCalendarResult$'
  | 'resendAdministratorInvitation'
  | 'resendAdministratorResult$'
>;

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
  // The forgotten password, shown in the login's place from "Forgot your password?" until the
  // new password is set or the person goes back (docs/FRONTEND_ARCHITECTURE.md section 6):
  // mounted and started with the login view, ended with it. None unless given.
  forgot?: ForgotPasswordDeps & LoginForgot & Pick<ForgotPasswordScreen, 'start'>;
  logout: LogoutDeps;
  // The services that live as long as the page, put back to their first state after a change of
  // password as "Sign out" puts them back (docs/FRONTEND_SERVICES.md section 8, decision 53):
  // the LoginService and the RefreshService; none unless given.
  pageWide?: readonly Resettable[];
  screens?: readonly Screen[]; // the table of screens; SCREENS unless a test brings its own
  // The table of the screens outside a calendar; PERSON_SCREENS unless a test brings its own.
  personScreens?: readonly PersonScreen[];
  // Makes the service of a person's own language, one per person who signs in: the real one on
  // the store unless a test brings its own (docs/MULTILANGUAGE_PLAN.md finding F11).
  accountLanguage?: () => AccountLanguage;
  // Makes the service that reads who the person is and which calendars they are in, one per
  // person who signs in: the real one on the store unless a test brings its own.
  personReader?: () => PersonReader;
  // Makes the service of every calendar, one per person who signs in: the real one on the store
  // unless a test brings its own.
  allCalendars?: () => AllCalendarsReader;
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
// is the logic object of "My details", which is also a screen outside a calendar. `daily` is the logic object of the settings' "Daily e-mail".
// `naming` is the logic object of the settings' "Calendar name", and `renames` the service it
// uses, whose success the shell also hears, for the header. `notice` is the logic object of the
// settings' "Privacy notice of this calendar", and `privacy` the one of the dialog that shows a
// calendar's own privacy notice, which is no screen.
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
  naming: CalendarNameScreen;
  renames: CalendarsService;
  notice: PrivacyNoticeScreen;
  // The settings' part "Assistant": the calendar's own key and whether it may use the platform's.
  keys: AssistantSettingsScreen;
  privacy: CalendarPrivacyScreen;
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
  // The settings' "Calendar name", through a CalendarsService of its own: the rename is the one
  // call of a calendar's life that its Administrator may make.
  const renames = new CalendarsService(config, store);
  const naming = new CalendarNameScreen(renames, chosen, texts);
  // The calendar's own privacy notice: the settings' part that writes it and the dialog that
  // shows it, each with a service of its own, so that neither hears the other's read.
  const notice = new PrivacyNoticeScreen(new CalendarPrivacyService(config, store), calendarId, texts);
  const privacy = new CalendarPrivacyScreen(new CalendarPrivacyService(config, store), texts);
  // The settings' "Assistant": the five routes of the calendar's assistant through a service of
  // their own, and the calendar's time zone from what the settings screen reads. A super-user
  // changes the switch, anybody else reads it (docs/CALENDAR_KEYS_ARCHITECTURE.md section 11).
  const keys = new AssistantSettingsScreen(new AssistantSettingsService(config, store), calendarSettings, calendarId, chosen.superuser, texts);
  const accounts = new UsersScreen(users, again$, texts);
  const types = new AvailabilityTypesService(config, store, calendarId);
  const rules = new AvailabilityRulesService(config, store, calendarId);
  const availability = new AvailabilityScreen(calendarSettings, types, rules, now, again$, texts);
  // The part about a single date reads the calendar view of that one date through a
  // CalendarService of its own: the service has one pair of streams and one pending call, and
  // the week's must keep the week (docs/FRONTEND_SERVICES.md section 18). What the
  // availability screen knows (the time zone, the types, the patterns) is handed over.
  const date = new DateScreen(availability.known$, new CalendarService(config, store, calendarId), types, rules, now, again$, texts);
  // The person's own details, read through GET /me and saved through PUT /me, with a MeService of
  // their own; and the person's language, saved straight at Cognito.
  const me = new MeScreen(new MeService(config, store), again$, account, texts);
  // The week's "E-mail…" dialog, with a MeService of its own: it reads the person's address once
  // a mail is asked for, and "My details" must not hear that read as its own.
  const mail = new MailScreen(new MailService(config, store, calendarId), new MeService(config, store), role, texts);
  // The change of the person's own password, straight at Cognito (docs/FRONTEND_SERVICES.md
  // section 22).
  const changes = new ChangePasswordService({ cognitoUrl: config.cognitoUrl, skipGlobalSignOut: config.skipGlobalSignOut === true }, store);
  const password = new PasswordScreen(changes, texts);
  return { calendar: chosen, role, texts, account, week, list, settings, daily, naming, renames, notice, keys, privacy, accounts, availability, date, appointments, users, types, rules, assistant, mail, me, password, changes };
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

// The address of "Calendars", the screen outside every calendar, and the address of a screen of
// a calendar: the calendar's identifier is in it, so that a page loaded again stays on its
// calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13).
const CALENDARS_HASH = '#/calendars';
// The address of "Your details", while the person's account lacks one of the three.
const DETAILS_HASH = '#/details';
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
    // The part "Calendar name" is mounted and started beside them, and reads nothing; the part
    // "Privacy notice of this calendar" after it, and reads the notice; the part "Assistant"
    // after the settings, so that it hears the time zone they read, and reads the calendar's
    // assistant.
    show: (root, { settings, daily, naming, notice, keys, assistant, texts }) => {
      const subscription = mountSettings(root, settings, texts);
      subscription.add(mountDailyMail(root, daily, texts));
      subscription.add(mountCalendarName(root, naming));
      let started = settings.start();
      subscription.add(daily.start());
      subscription.add(naming.start());
      subscription.add(mountPrivacyNotice(root, notice));
      subscription.add(notice.start());
      subscription.add(mountAssistantSettings(root, keys));
      subscription.add(keys.start());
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
    // For both roles, just before the password: each person reads and changes their own details
    // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13).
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

// What belongs to one person's stay outside every calendar: the logic objects of the screens
// there, created when the person comes out of a calendar, or arrives in none, and dropped when
// they enter one. `calendars` is the logic object of "Calendars", on the MeService of the person's
// stay, and `all` that of "All calendars", a super-user's, on the CalendarsService of the stay;
// `me` and `password` are those of "My details" and "Password", as inside a calendar, and
// `changes` the service of the change of password, whose success the shell also hears.
// `assistant` is the logic object of the assistant's panel, mounted outside a calendar too.
// `privacy` is the logic object of the dialog that shows a calendar's own privacy notice, which
// an invitation of "Calendars" opens.
export type PersonObjects = {
  texts: PageTexts;
  calendars: CalendarsScreen;
  privacy: CalendarPrivacyScreen;
  all: AllCalendarsScreen;
  assistant: AssistantScreen;
  me: MeScreen;
  password: PasswordScreen;
  changes: ChangePasswordService;
};

function personObjects(
  config: ShellConfig,
  store: SessionStore,
  reader: PersonReader,
  everyCalendar: AllCalendarsReader,
  known: PersonResponse | null,
  texts: PageTexts,
  account: AccountLanguage,
): PersonObjects {
  const visible$ = fromEvent(document, 'visibilitychange').pipe(filter(() => document.visibilityState === 'visible'));
  // The assistant's panel outside a calendar: its service sends no calendar with a message, so the
  // assistant works over every calendar of the person, and asks which one when it must
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 11.1). No calendar is on screen to take the
  // person's role from: a refused change is worded as for an Administrator for a super-user and
  // for a person who administers a calendar, as for a User for anybody else.
  const administers = known !== null && (known.superuser || known.calendars.some((calendar) => calendar.role === 'admin'));
  const assistant = new AssistantScreen(new AssistantService(config, store), administers ? 'admin' : 'user', texts);
  // The screens outside a calendar load again what they show each time the page becomes visible,
  // and after a change the assistant made.
  const again$ = merge(visible$, assistant.changed$);
  const calendars = new CalendarsScreen(reader, again$, texts);
  const all = new AllCalendarsScreen(everyCalendar, again$, texts);
  const me = new MeScreen(new MeService(config, store), again$, account, texts);
  const changes = new ChangePasswordService({ cognitoUrl: config.cognitoUrl, skipGlobalSignOut: config.skipGlobalSignOut === true }, store);
  const password = new PasswordScreen(changes, texts);
  const privacy = new CalendarPrivacyScreen(new CalendarPrivacyService(config, store), texts);
  return { texts, calendars, privacy, all, assistant, me, password, changes };
}

// A screen outside every calendar: its whole address, its name in the navigation, who may see it,
// its element in index.html, and how it is shown, as a calendar's screen is. `known` is the person
// as GET /me last answered them, or null when it never did.
export type PersonScreen = {
  hash: string;
  label: (frame: FrameTexts) => string;
  offered: (known: PersonResponse | null) => boolean;
  element: string;
  show: (root: HTMLElement, objects: PersonObjects) => Subscription;
};

// The table of the screens outside a calendar, in the order of the navigation: "Calendars" first,
// the one shown for any address that names no other. At its address a super-user finds "All
// calendars" in its place, under the same name in the navigation
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13); the other screens are offered to every person.
export const PERSON_SCREENS: readonly PersonScreen[] = [
  {
    hash: CALENDARS_HASH,
    label: (frame) => frame.nav.calendars,
    offered: (known) => known?.superuser !== true,
    element: '#calendars',
    show: (root, { calendars, privacy }) => {
      const subscription = mountCalendars(root, {
        screen: calendars,
        addressOf: (calendarId) => screenHash(calendarId, ''),
        privacy: (calendarId, name) => privacy.open(calendarId, name),
      });
      subscription.add(calendars.start());
      return subscription;
    },
  },
  {
    hash: CALENDARS_HASH,
    label: (frame) => frame.nav.calendars,
    offered: (known) => known?.superuser === true,
    element: '#all-calendars',
    show: (root, { all }) => {
      const subscription = mountAllCalendars(root, { screen: all, addressOf: (calendarId) => screenHash(calendarId, '') });
      subscription.add(all.start());
      return subscription;
    },
  },
  {
    // "My details" and "Password" are every person's, also of one with no calendar: outside a
    // calendar they have an address of their own, and are shown on the elements a calendar's
    // screens of the same names use.
    hash: '#/me',
    label: (frame) => frame.nav.me,
    offered: () => true,
    element: '#me',
    show: (root, { me }) => {
      const subscription = mountMe(root, me);
      subscription.add(me.start());
      return subscription;
    },
  },
  {
    hash: '#/password',
    label: (frame) => frame.nav.password,
    offered: () => true,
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
  // Lives as long as the page too, with its service, which no other object uses: the screen puts
  // it back to its first state whenever the login is shown or left.
  const forgot = new ForgotPasswordScreen(new ForgotPasswordService(config), () => language.state.texts);
  refresh.start();
  const subscription = mountShell(document.body, { config, language, store, login, choose, forgot, logout, pageWide: [login, refresh] });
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
    forgot,
    logout,
    pageWide = [],
    screens: table = SCREENS,
    personScreens: people = PERSON_SCREENS,
    accountLanguage = () => new LanguageService(config, store),
    personReader = () => new MeService(config, store),
    allCalendars = () => new CalendarsService(config, store),
  }: ShellDeps,
): Subscription {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const loginRoot = find('#login');
  const frame = find('#app');
  const username = find('#app .username');
  const role = find('#app .role');
  const calendarName = find('#app .calendar-name');
  // A calendar's own privacy notice: its dialog, and the button under a calendar's screens.
  const privacyDialog = find<HTMLDialogElement>('#calendar-privacy');
  const ownNotice = find('#app .legal .calendar-privacy');
  // View first, then its logic object (docs/FRONTEND_ARCHITECTURE.md section 3, rule 8).
  const showPrivacy = (screen: CalendarPrivacyScreen): Subscription => {
    const mounted = mountCalendarPrivacy(privacyDialog, screen);
    mounted.add(screen.start());
    return mounted;
  };
  const nav = find('#app .nav');
  const linkTemplate = find<HTMLTemplateElement>('#tpl-nav-link');
  const panel = find('#assistant');
  const toCalendars = find('#app .to-calendars');
  const gate = find('#details');

  // "Sign out" calls the service and nothing else (docs/FRONTEND_ARCHITECTURE.md section 6,
  // point 2): the service clears the store during the call, and the screen changes because the
  // session stream then notifies null. Cognito is told after, and its answer is shown nowhere.
  find('#app .sign-out').onclick = () => logout.logout();

  // The address the person was at before the privacy notice, which its "Back" leads to: the last
  // one typed or followed, or the one the frame put in its place, which sends no event.
  let before = '#/';

  // What the login says the next time it is shown: "Password changed" after a change, or that
  // the account was ended with its last calendar, set below and given to the login view once, in
  // the words of the language in use.
  let notice = (_texts: PageTexts) => '';

  // A change of password that succeeded. The service says so before it clears the store, so
  // this runs while the person is still signed in: the page-wide services are put back to their
  // first state, as at a sign-out, and the login shown a moment later says "Password changed"
  // (docs/FRONTEND_ARCHITECTURE.md section 6). The service is the stay's own, just created: its
  // result stream has nothing earlier to replay.
  const hearChange = (changes: ChangePasswordService): Subscription =>
    changes.changePasswordResult$.pipe(filter((result) => result.status === 'success')).subscribe(() => {
      pageWide.forEach((service) => service.reset());
      notice = (words) => words.password.changed;
    });

  // The navigation and the screen on show of one place, a calendar or the screens outside one:
  // one link per screen, and `go`, which shows the screen at `index`, leaving the one before,
  // unless it is on show already. `end` leaves the screen on show and empties the navigation.
  const navigation = <S extends { label: (frame: FrameTexts) => string; element: string }>(
    screens: readonly S[],
    addressOf: (screen: S) => string,
    show: (screen: S, element: HTMLElement) => Subscription,
  ): { go: (index: number) => string; end: () => void } => {
    const { texts } = language.state;
    const links = screens.map((screen) => {
      const link = linkTemplate.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
      link.href = addressOf(screen);
      link.textContent = screen.label(texts.frame);
      return link;
    });
    nav.replaceChildren(...links);
    let current: S | undefined;
    let shown: Subscription | undefined;
    const go = (index: number): string => {
      const screen = screens[index]!;
      const address = addressOf(screen);
      if (screen === current) return address; // an address put right while its screen is on show changes nothing
      shown?.unsubscribe(); // leaves the screen before
      current = screen;
      links.forEach((link, i) => {
        if (i === index) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      // On a phone the navigation is a strip that scrolls sideways in its own box, and drawn
      // again it may stand where the link on show is out of sight: the strip alone is scrolled
      // just enough to show that link whole, the page itself never.
      const strip = nav.getBoundingClientRect();
      const link = links[index]!.getBoundingClientRect();
      nav.scrollLeft += Math.min(0, link.left - strip.left) + Math.max(0, link.right - strip.right);
      const element = find(screen.element);
      element.hidden = false;
      shown = show(screen, element);
      shown.add(() => {
        element.hidden = true;
      });
      return address;
    };
    const end = () => {
      shown?.unsubscribe();
      nav.replaceChildren();
    };
    return { go, end };
  };

  // Where a person stands in the frame: `go` shows the screen an address asks for and answers the
  // address that screen has; `leave` ends everything of the place.
  // `know` is told what is known of the person each time it is read: the place then shows the
  // assistant's panel or not, and the panel's line.
  type Place = { go: (path: string) => string; know: (me: PersonResponse | null) => void; leave: () => void };

  // The assistant's panel of a place (docs/CALENDAR_KEYS_ARCHITECTURE.md section 11). It is no
  // screen: it has no address and no link, and stays mounted for as long as it is offered,
  // whichever screens are shown meanwhile. `show` mounts it when it is offered and was not, view
  // first, then its logic object, as for a screen (docs/FRONTEND_ARCHITECTURE.md section 3, rule
  // 8), and ends it when it is no longer offered, which forgets the conversation on the page;
  // `own` chooses the line under its heading. `end` is the place's leaving.
  const offer = (screen: AssistantScreen) => {
    let mounted: Subscription | null = null;
    const end = () => {
      mounted?.unsubscribe();
      mounted = null;
      panel.hidden = true;
    };
    const show = (offered: boolean, own: boolean) => {
      if (!offered) return end();
      showPayer(panel, own);
      if (mounted !== null) return;
      panel.hidden = false;
      mounted = mountAssistant(panel, screen);
      mounted.add(screen.start());
    };
    return { show, end };
  };

  // One calendar on screen, for one person: the header's name, role and way back to "Calendars",
  // the navigation, the assistant's panel and whatever belongs to this stay in the calendar are
  // made here, and end with `leave` (docs/FRONTEND_ARCHITECTURE.md section 6, points 4 to 6).
  // `go` shows the screen whose address ends in `path`, or the role's first screen for an empty,
  // unknown or forbidden ending. A super-user is shown the Administrator's screens, and named a
  // super-user in the header. A rename made in the settings puts the new name in the header at
  // once, and `renamed` then reads again what the shell knows of the person's calendars; a change
  // of the calendar's key or of its switch reads it again too, since the panel follows it. `me`
  // is what is known of the person on arriving.
  const open = (chosen: ChosenCalendar, account: AccountLanguage, renamed: () => void, me: PersonResponse | null): Place => {
    const { texts } = language.state;
    calendarName.textContent = chosen.name;
    role.textContent = chosen.superuser ? texts.frame.superuser : texts.frame.roles[chosen.role];
    toCalendars.hidden = false;
    const objects = sessionObjects(config, store, chosen, texts, account);
    const naming = objects.renames.renameCalendarResult$.subscribe((result) => {
      if (result.status !== 'success') return;
      calendarName.textContent = result.name;
      renamed();
    });

    // The navigation: one link per screen this role may see.
    const screens = table.filter((screen) => screen.roles.includes(chosen.role));
    const shown = navigation(
      screens,
      (screen) => screenHash(chosen.calendarId, screen.path),
      (screen, element) => screen.show(element, objects),
    );

    // The assistant's panel: offered when the calendar has the assistant, and always to a
    // super-user, whose messages the platform's key pays. Its line names the Administrator's
    // account when the calendar has a key of its own, which then pays the person's messages
    // (docs/CALENDAR_KEYS_ARCHITECTURE.md sections 4.1 and 11).
    const assistant = offer(objects.assistant);
    const know = (person: PersonResponse | null) => {
      const mine = person?.calendars.find((calendar) => calendar.calendarId === chosen.calendarId);
      if (chosen.superuser) assistant.show(true, false);
      else assistant.show(mine?.assistant === true, mine?.assistantOwnKey === true);
    };
    know(me);
    const keyed = objects.keys.changed$.subscribe(() => renamed());

    const changed = hearChange(objects.changes);

    // The dialog of the calendar's own privacy notice, mounted as the panel is, and the button
    // under every screen that opens it for the calendar on screen, by the name the header shows.
    const privacy = showPrivacy(objects.privacy);
    ownNotice.hidden = false;
    ownNotice.onclick = () => objects.privacy.open(chosen.calendarId, calendarName.textContent);
    privacy.add(() => {
      ownNotice.hidden = true;
      ownNotice.onclick = null;
    });

    const leave = () => {
      shown.end();
      changed.unsubscribe();
      naming.unsubscribe();
      privacy.unsubscribe();
      keyed.unsubscribe();
      assistant.end();
      calendarName.textContent = '';
      role.textContent = '';
      toCalendars.hidden = true;
    };
    return { go: (path) => shown.go(Math.max(0, screens.findIndex((candidate) => candidate.path === path))), know, leave };
  };

  // The screens outside every calendar, for one person: their navigation, the assistant's panel
  // and their logic objects are made here, and end with `leave`. `go` shows the screen of the
  // address `hash`, or "Calendars", the first, for any other address.
  const outside = (reader: PersonReader, everyCalendar: AllCalendarsReader, account: AccountLanguage, known: PersonResponse | null): Place => {
    const objects = personObjects(config, store, reader, everyCalendar, known, language.state.texts, account);
    const screens = people.filter((screen) => screen.offered(known));
    const shown = navigation(
      screens,
      (screen) => screen.hash,
      (screen, element) => screen.show(element, objects),
    );
    // The assistant's panel, as inside a calendar. With no calendar on screen a message is paid
    // by the calendar GET /me names: the panel is offered when there is one, to a super-user, and
    // to a person of whom nothing could be read, whom the server answers; its line names the
    // Administrator's account when that calendar has a key of its own.
    const assistant = offer(objects.assistant);
    const know = (person: PersonResponse | null) => {
      const payer = person?.calendars.find((calendar) => calendar.calendarId === person.assistantPayer);
      assistant.show(person === null || person.superuser || payer !== undefined, payer?.assistantOwnKey === true);
    };
    know(known);
    const changed = hearChange(objects.changes);
    const privacy = showPrivacy(objects.privacy);
    const leave = () => {
      shown.end();
      changed.unsubscribe();
      privacy.unsubscribe();
      assistant.end();
    };
    return { go: (hash) => shown.go(Math.max(0, screens.findIndex((candidate) => candidate.hash === hash))), know, leave };
  };

  // "Your details", alone in the frame, with no navigation: the person cannot go on before the
  // three details are saved, and can sign out (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.2).
  // View first, then its logic object. The save is made by the MeService of the person's stay,
  // whose answer the shell hears: once it carries the details, the frame goes on by itself.
  const asking = (reader: PersonReader): Place => {
    const screen = new DetailsScreen(reader, language.state.texts);
    gate.hidden = false;
    const shown = mountDetails(gate, screen);
    shown.add(screen.start());
    const leave = () => {
      shown.unsubscribe();
      gate.hidden = true;
    };
    return { go: () => DETAILS_HASH, know: () => {}, leave };
  };

  // The frame for one person, once GET /me was asked who they are: the header is filled here and
  // emptied when the person leaves, and what is on show follows the address and what is known of
  // the person, read anew through `known` each time either changes (`changed$`).
  // - A person whose account lacks one of the three details stands at "Your details", whatever
  //   the address, until they are saved; a super-user is asked for none
  //   (docs/MULTI_CALENDAR_ARCHITECTURE.md section 4.3).
  // - An address of a calendar that is the person's, or for a super-user of any calendar of
  //   `listed`, the list GET /calendars last answered, that is not being deleted, shows that
  //   calendar. A calendar being deleted, or gone, answers 404 on every route
  //   (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2): its address leads to "Calendars".
  // - The address of a screen outside a calendar shows that screen.
  // - Any other address, the empty one of a sign-in above all, is the landing: the calendar of a
  //   person who has exactly one and no invitation waiting, "Calendars" for anybody else, also for
  //   a person whose calendars could not be read, who finds there what went wrong and the way to
  //   try again (docs/MULTI_CALENDAR_ARCHITECTURE.md section 13).
  // Every address is put right in place, without a new step in the browser's history: the back
  // button does not come back to the wrong one.
  const enter = (
    person: Person,
    account: AccountLanguage,
    reader: PersonReader,
    everyCalendar: AllCalendarsReader,
    known: () => PersonResponse | null,
    listed: () => readonly CalendarSummary[] | null,
    changed$: Observable<unknown>,
  ): Subscription => {
    username.textContent = person.email;
    // A language saved in "My details" becomes the page's, and this browser's memory: the frame
    // is then entered again in it (below, in `arrive`). The result stream replays the last write,
    // the first sign-in's or the one that brought the frame here: its language is the one in use,
    // and choosing it again changes nothing.
    const saved = account.writeResult$.subscribe((result) => {
      if (result.status === 'success') language.choose(result.language);
    });

    const chosenBy = (calendarId: string, me: PersonResponse | null): ChosenCalendar | undefined => {
      const own = me?.calendars.find((calendar) => calendar.calendarId === calendarId);
      if (own !== undefined) return { ...own, superuser: false };
      if (me?.superuser !== true) return undefined;
      const any = listed()?.find((calendar) => calendar.calendarId === calendarId && calendar.state === 'active');
      return any === undefined ? undefined : { calendarId, name: any.name, role: 'admin', superuser: true };
    };
    // After a rename: a super-user's calendars are read again from GET /calendars, anybody else's
    // from GET /me, so that the name is the new one wherever the shell shows it next.
    const renamed = () => {
      if (known()?.superuser === true) everyCalendar.listCalendars();
      else reader.getMe();
    };

    // Where the person stands: a calendar, by its identifier, the screens outside one, or "Your
    // details".
    let here: (Place & { key: string }) | undefined;
    const stand = (key: string, make: () => Place): Place => {
      if (here?.key !== key) {
        here?.leave();
        here = { ...make(), key };
      }
      return here;
    };

    const session = merge(fromEvent(window, 'hashchange'), changed$)
      .pipe(startWith(null))
      .subscribe(() => {
        const me = known();
        const hash = window.location.hash;
        // While the privacy notice is read the frame stays as it is, and so does the address.
        if (hash === PRIVACY_HASH) return;
        const place = placeIn(hash);
        let address: string;
        if (me !== null && !me.superuser && lacksDetails(me)) {
          address = stand('details', () => asking(reader)).go('');
        } else {
          const only = me !== null && !me.superuser && me.calendars.length === 1 && me.invitations.length === 0 ? me.calendars[0] : undefined;
          const landing: ChosenCalendar | undefined = only && { ...only, superuser: false };
          const elsewhere = people.some((screen) => screen.hash === hash);
          const chosen = chosenBy(place.calendarId, me) ?? (elsewhere ? undefined : landing);
          // Outside a calendar a super-user's screens are not anybody else's: the place is made
          // anew when a later read says the person is one.
          if (chosen === undefined) address = stand(me?.superuser === true ? 'all' : '', () => outside(reader, everyCalendar, account, me)).go(hash);
          else address = stand(chosen.calendarId, () => open(chosen, account, renamed, me)).go(chosen.calendarId === place.calendarId ? place.path : '');
        }
        here?.know(me);
        if (window.location.hash !== address) window.history.replaceState(null, '', address);
        before = address;
      });

    session.add(() => {
      here?.leave();
      saved.unsubscribe();
      username.textContent = '';
    });
    return session;
  };

  // The login view, with "Choose your password" and the forgotten password beside it when given:
  // view first, then its logic object (docs/FRONTEND_ARCHITECTURE.md section 3, rule 8).
  const showLogin = (): Subscription => {
    const shown = mountLogin(loginRoot, login, language, notice, forgot);
    if (choose) {
      shown.add(mountChoosePassword(loginRoot, choose));
      shown.add(choose.start());
    }
    if (forgot) {
      shown.add(mountForgotPassword(loginRoot, forgot));
      shown.add(forgot.start());
    }
    return shown;
  };

  // A person who signs in: the login and the frame stay hidden while their account's language is
  // read at Cognito (docs/MULTILANGUAGE_PLAN.md finding F11) and GET /me is asked who they are
  // and which calendars they are in (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2), then the
  // frame is entered. For a super-user GET /calendars is asked too, and awaited, a failure
  // included: it says which calendars one may enter, and under which name
  // (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.1). A language of the calendar becomes the page's, and this browser's memory.
  // None, or a word that is not one: the page writes its own language to the account, once,
  // without waiting for the answer; a write that fails is made again at the next sign-in, and
  // says nothing. A read that fails: the frame in the page's language, nothing written. While
  // the person stays:
  // - a language saved in "My details" enters the frame again, in it, at the same address, so in
  //   the same calendar (docs/MULTILANGUAGE_PLAN.md decision D1);
  // - every later answer of the stay's MeService that carries the person, a read of "Calendars",
  //   an invitation answered, a calendar left, the details saved, is what is known of them from
  //   then on, and the frame looks again at where the person stands; so is every later list of
  //   the stay's CalendarsService, for a super-user, while a list that could not be read leaves
  //   the one before;
  // - a leaving that ended the account with its last calendar (docs/MULTI_CALENDAR_ARCHITECTURE.md
  //   section 4.4) signs the person out, and the login then says why.
  const arrive = (person: Person): Subscription => {
    const account = accountLanguage();
    const reader = personReader();
    const everyCalendar = allCalendars();
    let entered: Subscription | undefined;
    let known: PersonResponse | null = null;
    let listed: readonly CalendarSummary[] | null = null;
    const changed$ = new Subject<void>();
    const inFrame = () => enter(person, account, reader, everyCalendar, () => known, () => listed, changed$);
    // The reads' own subscription ends with their answers: the person's stay is another.
    const arrival = new Subscription();
    arrival.add(
      everyCalendar.listCalendarsResult$.subscribe((result) => {
        if (result.status === 'success') listed = result.calendars;
        if (entered !== undefined) changed$.next();
      }),
    );
    arrival.add(
      combineLatest([account.readResult$.pipe(take(1)), reader.meResult$.pipe(take(1))]).subscribe(([result, answer]) => {
        if (result.status === 'success' && result.language !== null) language.choose(result.language);
        else if (result.status === 'success') account.write(language.state.language);
        if (answer.status === 'success') known = answer.me;
        const go = () => {
          frame.hidden = false;
          entered = inFrame();
        };
        if (known?.superuser === true) {
          arrival.add(everyCalendar.listCalendarsResult$.pipe(take(1)).subscribe(go));
          everyCalendar.listCalendars();
        } else go();
      }),
    );
    arrival.add(
      reader.person$.subscribe((me) => {
        known = me;
        if (entered !== undefined) changed$.next();
      }),
    );
    arrival.add(
      reader.leaveCalendarResult$.subscribe((result) => {
        if (entered === undefined || result.status !== 'success' || result.me !== null) return;
        notice = (words) => words.calendars.accountEnded;
        logout.logout();
      }),
    );
    arrival.add(
      language.state$.pipe(skip(1)).subscribe(() => {
        if (entered === undefined) return;
        entered.unsubscribe();
        entered = inFrame();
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

  // The privacy notice, on show for as long as the address is its own, for anybody: the login or
  // the frame stays under it, hidden by the style sheet, and is found again as it was. "Back"
  // leads to the address the person was at before, or to the page's start for a person who
  // arrived at the notice from a mail. The heading takes the keyboard, so that a screen reader
  // starts reading there (docs/GDPR_ANALYSIS.md section 6, G1).
  const privacy = find('#privacy');
  const back = find<HTMLAnchorElement>('#privacy .back');
  const reading = fromEvent(window, 'hashchange')
    .pipe(startWith(null))
    .subscribe(() => {
      const hash = window.location.hash;
      const asked = hash === PRIVACY_HASH;
      if (asked) back.setAttribute('href', before);
      else if (hash !== '') before = hash;
      if (asked && privacy.hidden) {
        privacy.hidden = false;
        find('#privacy h1').focus();
      } else if (!asked) privacy.hidden = true;
    });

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
    reading.unsubscribe();
    privacy.hidden = true;
    back.setAttribute('href', '#/');
    loginRoot.hidden = true;
    frame.hidden = true;
  });
  return subscription;
}
