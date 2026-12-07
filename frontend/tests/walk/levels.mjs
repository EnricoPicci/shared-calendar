// Which walk for which change (docs/FRONTEND_WALK.md section 1, "Which walk for which change"):
// the walk's files with their modes, the sections that are each screen's, the screens each file
// of frontend/src/ belongs to, and from these the files and modes a level walks and the walk a
// list of changed files asks for. Data and functions of it alone: no file read, no command run.
// run.mjs walks what these say; scripts/check-walk.mjs holds the tables against the folders.

// Each file with the modes it is walked in. A file whose section holds a check written for a
// phone's width is walked at 390 too, whole: its checks ask of the layout what the width of the
// run allows (support/layout.ts).
const DESK = ['1280 en'];
const BOTH_WIDTHS = ['1280 en', '390 en'];
export const FILES = [
  // The walk's own ground: the reset leaves what the back end's seed leaves.
  { file: '0-reset', modes: DESK },
  { file: '2-sign-in', modes: ['1280 en', '1280 it', '390 en', '390 it'] },
  { file: '3-1-calendars', modes: DESK },
  { file: '3-2-week', modes: BOTH_WIDTHS },
  { file: '3-3-busy-elsewhere', modes: DESK },
  { file: '3-4-appointments', modes: DESK },
  { file: '3-5-mail', modes: BOTH_WIDTHS },
  { file: '3-6-my-details', modes: DESK },
  { file: '3-7-assistant', modes: DESK },
  { file: '3-8-password', modes: DESK },
  { file: '4-1-calendar', modes: DESK },
  { file: '4-2-week', modes: DESK },
  { file: '4-3-settings', modes: BOTH_WIDTHS },
  { file: '4-4-users', modes: BOTH_WIDTHS },
  { file: '4-5-availability', modes: DESK },
  { file: '4-6-capacity', modes: BOTH_WIDTHS },
  { file: '4-7-five-minutes', modes: BOTH_WIDTHS },
  { file: '4-8-mail', modes: BOTH_WIDTHS },
  { file: '4-9-assistant-tools', modes: DESK },
  { file: '4-10-details-password', modes: DESK },
  // At both widths, and in Italian: the part's sentences are long.
  { file: '4-11-assistant-key', modes: ['1280 en', '1280 it', '390 en'] },
  { file: '5-super-user', modes: BOTH_WIDTHS },
  { file: '6-1-choose-password', modes: BOTH_WIDTHS },
  { file: '6-2-your-details', modes: BOTH_WIDTHS },
  { file: '6-3-invitations', modes: DESK },
  { file: '6-4-leave', modes: DESK },
  { file: '6-5-one-after-another', modes: DESK },
  // Walked only when the run may restart the API: the file does it itself, twice.
  { file: '6-6-mail-off', modes: DESK, mailOff: true },
  // The two languages themselves: the file starts in a browser in English and walks in Italian.
  { file: '6-7-languages', modes: ['1280 it'] },
  // Every screen and its dialogs, looked at in each language and at each width.
  { file: '6-7-every-screen', modes: ['1280 en', '1280 it', '1280 padded', '390 en', '390 it', '390 padded'] },
];

// The file that looks at every screen and dialog, and the modes a screen's walk looks in: the
// phone's width, in English, in Italian and padded.
const LOOK = '6-7-every-screen';
const LOOK_MODES = ['390 en', '390 it', '390 padded'];

// The files of the sections that are each screen's. Where a screen has single checks in a
// section that is another's, that section's file is walked whole: a check stands on the ones
// before it in its file.
export const SCREENS = {
  // Sections 2 and 6.1, and checks 261 to 267.
  login: ['2-sign-in', '6-1-choose-password', '6-7-languages'],
  // Sections 3.1, 4.1, 6.3 and 6.4.
  calendars: ['3-1-calendars', '4-1-calendar', '6-3-invitations', '6-4-leave'],
  // Sections 3.2, 3.3, 4.2, 4.6 and 4.7, and checks 250 to 253.
  week: ['3-2-week', '3-3-busy-elsewhere', '4-2-week', '4-6-capacity', '4-7-five-minutes', '6-5-one-after-another'],
  // Section 3.4.
  appointments: ['3-4-appointments'],
  // Sections 3.5 and 4.8.
  mail: ['3-5-mail', '4-8-mail'],
  // Sections 3.6 and 6.2, and check 201.
  me: ['3-6-my-details', '4-10-details-password', '6-2-your-details'],
  // Sections 3.7, 4.8 and 4.9, and checks 218, 278 and 279.
  assistant: ['3-7-assistant', '4-8-mail', '4-9-assistant-tools', '4-11-assistant-key', '5-super-user', '6-7-languages'],
  // Sections 3.8 and 6.1, and check 202.
  password: ['3-8-password', '4-10-details-password', '6-1-choose-password'],
  // Sections 4.3 and 6.6, and check 211.
  settings: ['4-3-settings', '4-11-assistant-key', '5-super-user', '6-6-mail-off'],
  // Sections 4.4, 6.3 and 6.6.
  users: ['4-4-users', '6-3-invitations', '6-6-mail-off'],
  // Section 4.5, and checks 156 to 159 and 179 to 184.
  availability: ['4-5-availability', '4-6-capacity', '4-7-five-minutes'],
  // Section 5.
  'all-calendars': ['4-11-assistant-key', '5-super-user'],
  // Section 6.7, and check 59.
  language: ['3-6-my-details', '6-7-languages', '6-7-every-screen'],
};

// The sections that read a mail the mailer sent: walked when the mails' texts change.
const MAIL_FILES = ['3-5-mail', '4-3-settings', '4-8-mail', '5-super-user', '6-3-invitations'];

// What a change to each file of frontend/src/views, logic and services asks for: the screens it
// belongs to, or `english`, the whole English walk, for a file that is every screen's.
// scripts/check-walk.mjs fails when a file of those folders has no row here.
const ENGLISH = 'english';
export const SOURCES = {
  'views/all-calendars.view.ts': ['all-calendars'],
  'views/appointments.view.ts': ['appointments'],
  'views/assistant.view.ts': ['assistant'],
  'views/availability.parts.ts': ['availability'],
  'views/availability.view.ts': ['availability'],
  'views/calendar-privacy.view.ts': ['calendars', 'settings'],
  'views/calendars.view.ts': ['calendars'],
  'views/choose-password.view.ts': ['login'],
  'views/date.view.ts': ['availability'],
  'views/detail.view.ts': ['week', 'appointments'],
  'views/details.view.ts': ['me'],
  'views/forgot-password.view.ts': ['login'],
  'views/login.view.ts': ['login'],
  'views/me.view.ts': ['me'],
  'views/page-texts.ts': ENGLISH,
  'views/password.view.ts': ['password'],
  'views/profile.parts.ts': ['me'],
  'views/settings.view.ts': ['settings'],
  'views/assistant-settings.view.ts': ['settings'],
  'views/shell.ts': ENGLISH,
  'views/reveal.parts.ts': ['login', 'password'],
  'views/time.parts.ts': ['week', 'availability'],
  'views/users.view.ts': ['users'],
  'views/week.view.ts': ['week'],
  'logic/all-calendars.model.ts': ['all-calendars'],
  'logic/all-calendars.screen.ts': ['all-calendars'],
  'logic/appointment.detail.ts': ['week', 'appointments'],
  'logic/appointments.model.ts': ['appointments'],
  'logic/appointments.screen.ts': ['appointments'],
  'logic/assistant.model.ts': ['assistant'],
  'logic/assistant.screen.ts': ['assistant'],
  'logic/availability.model.ts': ['availability'],
  'logic/availability.screen.ts': ['availability'],
  'logic/booking.ts': ['week'],
  'logic/calendar-name.screen.ts': ['settings'],
  'logic/calendar-privacy.screen.ts': ['calendars', 'settings'],
  'logic/calendars.model.ts': ['calendars'],
  'logic/calendars.screen.ts': ['calendars'],
  'logic/choose-password.screen.ts': ['login'],
  'logic/conflicts.ts': ['availability'],
  'logic/daily-mail.model.ts': ['settings'],
  'logic/daily-mail.screen.ts': ['settings'],
  'logic/date.model.ts': ['availability'],
  'logic/date.screen.ts': ['availability'],
  'logic/details.screen.ts': ['me'],
  'logic/forgot-password.screen.ts': ['login'],
  'logic/language.ts': ['language'],
  'logic/mail.screen.ts': ['mail'],
  'logic/me.model.ts': ['me'],
  'logic/me.screen.ts': ['me'],
  'logic/password.model.ts': ['password'],
  'logic/password.screen.ts': ['password'],
  'logic/privacy-notice.screen.ts': ['settings'],
  // The model also says the keys of a calendar's assistant in a row of "All calendars".
  'logic/assistant-settings.model.ts': ['settings', 'all-calendars'],
  'logic/assistant-settings.screen.ts': ['settings'],
  'logic/profile.model.ts': ['me'],
  'logic/settings.model.ts': ['settings'],
  'logic/settings.screen.ts': ['settings'],
  // A time, a date and a failure in words, on every screen.
  'logic/texts.ts': ENGLISH,
  'logic/times.ts': ['week', 'availability'],
  'logic/users.model.ts': ['users'],
  'logic/users.screen.ts': ['users'],
  'logic/week.model.ts': ['week'],
  'logic/week.screen.ts': ['week'],
  'services/api.ts': ENGLISH,
  'services/appointments.service.ts': ['week', 'appointments'],
  'services/appointments.types.ts': ['week', 'appointments'],
  'services/assistant.service.ts': ['assistant'],
  'services/assistant.types.ts': ['assistant'],
  'services/availability-rules.service.ts': ['availability'],
  'services/availability-rules.types.ts': ['availability'],
  'services/availability-types.service.ts': ['availability'],
  'services/availability-types.types.ts': ['availability'],
  'services/calendar-settings.service.ts': ['settings'],
  'services/calendar-settings.types.ts': ['settings'],
  'services/calendar.service.ts': ['week', 'availability'],
  'services/calendar.types.ts': ['week', 'availability'],
  'services/calendars.service.ts': ['calendars', 'all-calendars', 'settings'],
  'services/calendars.types.ts': ['calendars', 'all-calendars', 'settings'],
  'services/change-password.service.ts': ['password'],
  'services/change-password.types.ts': ['password'],
  'services/cognito.ts': ENGLISH,
  'services/forgot-password.service.ts': ['login'],
  'services/forgot-password.types.ts': ['login'],
  // The first service, which no screen uses.
  'services/hello.service.ts': [],
  'services/hello.types.ts': [],
  'services/jwt.ts': ENGLISH,
  'services/language-memory.ts': ['language'],
  'services/language.service.ts': ['language'],
  'services/language.types.ts': ['language'],
  'services/login.service.ts': ['login'],
  'services/login.types.ts': ['login'],
  // Signing out and the session kept alive are every screen's.
  'services/logout.service.ts': ENGLISH,
  'services/logout.types.ts': ENGLISH,
  // A calendar's assistant and its keys: the settings' part "Assistant".
  'services/assistant-settings.service.ts': ['settings'],
  'services/assistant-settings.types.ts': ['settings'],
  'services/calendar-privacy.service.ts': ['calendars', 'settings'],
  'services/calendar-privacy.types.ts': ['calendars', 'settings'],
  'services/mail-settings.service.ts': ['settings'],
  'services/mail-settings.types.ts': ['settings'],
  'services/mail.service.ts': ['mail'],
  'services/mail.types.ts': ['mail'],
  'services/me.service.ts': ['me'],
  'services/me.types.ts': ['me'],
  'services/refresh.service.ts': ENGLISH,
  'services/refresh.types.ts': ENGLISH,
  'services/session.store.ts': ENGLISH,
  'services/users.service.ts': ['users'],
  'services/users.types.ts': ['users'],
};

const byName = new Map(FILES.map((entry) => [entry.file, entry]));
const part = (file, mode) => ({ file, mode, mailOff: byName.get(file)?.mailOff === true });
const allModes = (file) => (byName.get(file)?.modes ?? []).map((mode) => part(file, mode));

// The files and modes of a screen's walk: its sections in English, at the phone's width too
// where the section holds a check written for it, a file of section 6.7 as it is written, and
// the look of every screen at the phone's width in English, in Italian and padded.
function screenParts(screen) {
  return [
    ...SCREENS[screen].flatMap((file) =>
      file.startsWith('6-7-') ? allModes(file) : allModes(file).filter(({ mode }) => BOTH_WIDTHS.includes(mode))),
    ...LOOK_MODES.map((mode) => part(LOOK, mode)),
  ];
}

// The texts' walk: section 2 in its four modes and section 6.7 whole, with the look of every
// screen in the six.
function textsParts() {
  return ['2-sign-in', '6-7-languages', LOOK].flatMap(allModes);
}

// The whole English walk: every section, section 6.7 as it is written; section 2 in English
// alone.
function englishParts() {
  return FILES.flatMap(({ file }) => (file === '2-sign-in' ? allModes(file).filter(({ mode }) => BOTH_WIDTHS.includes(mode)) : allModes(file)));
}

// What is asked, as one list of files and modes in the order of FILES, each once. `asks` holds
// any of: `release` or `whole` (every file in every mode), `english`, `texts`, `screens` (names
// of SCREENS) and `files` (names of FILES, each in all its modes).
export function partsOf(asks) {
  const wanted = [
    ...(asks.release || asks.whole ? FILES.flatMap(({ file }) => allModes(file)) : []),
    ...(asks.english ? englishParts() : []),
    ...(asks.texts ? textsParts() : []),
    ...(asks.screens ?? []).flatMap(screenParts),
    ...(asks.files ?? []).flatMap(allModes),
  ];
  const keys = new Set(wanted.map(({ file, mode }) => `${file}|${mode}`));
  return FILES.flatMap(({ file }) => allModes(file)).filter(({ file, mode }) => keys.has(`${file}|${mode}`));
}

// What one changed file asks for, with the reason in words. `path` is relative to the
// repository's root.
export function askOf(path) {
  const src = /^frontend\/src\/(views|logic|services)\/[^/]+$/.test(path) ? path.slice('frontend/src/'.length) : null;
  if (src) {
    const row = SOURCES[src];
    if (row === undefined) return { english: true, why: 'a file of the page with no row in frontend/tests/walk/levels.mjs: the whole English walk' };
    if (row === ENGLISH) return { english: true, why: 'every screen\'s: the whole English walk' };
    if (row.length === 0) return { why: 'no screen uses it: no walk' };
    return { screens: row, why: `the walk of ${row.map((name) => `"${name}"`).join(' and ')}` };
  }
  if (path.startsWith('frontend/src/texts/')) return { texts: true, why: 'the page\'s texts: the texts\' walk' };
  if (/^shared\/src\/mail\/texts\./.test(path)) return { texts: true, files: MAIL_FILES, why: 'the mails\' texts: the texts\' walk and the sections that read a mail' };
  if (/^shared\/src\/assistant\/texts\./.test(path)) return { texts: true, screens: ['assistant'], why: 'the assistant\'s texts: the texts\' walk and the walk of "assistant"' };
  if (path.startsWith('shared/src/language/')) return { english: true, texts: true, why: 'the languages and the words of a date: the whole English walk and the texts\' walk' };
  if (path.startsWith('shared/src/')) return { english: true, why: 'the code the page shares with the back end: the whole English walk' };
  if (path.startsWith('frontend/src/') || path === 'frontend/style.css' || path === 'frontend/index.html') return { english: true, why: 'every screen\'s: the whole English walk' };
  const walkFile = /^frontend\/tests\/walk\/([^/]+)\.walk\.ts$/.exec(path)?.[1];
  if (walkFile) return byName.has(walkFile) ? { files: [walkFile], why: 'a file of the walk: itself, in its modes' } : { why: 'a file of the walk that is gone: no walk' };
  if (/^frontend\/tests\/walk\/(support|page)\//.test(path) || /^frontend\/tests\/walk\/[^/]+\.(ts|mjs)$/.test(path) || /^frontend\/scripts\/walk-[^/]+$/.test(path)) return { english: true, why: 'what every file of the walk stands on: the whole English walk' };
  if (/^backend\/(src|template\.yaml)/.test(path)) return { backend: true, why: 'the back end: no walk, unless it changes a route\'s answer that a screen shows' };
  return { why: 'no walk' };
}

// The walk a list of changed files asks for: what each file asks, and all of it together.
export function askOfChange(paths) {
  const lines = paths.map((path) => ({ path, ...askOf(path) }));
  const screens = [...new Set(lines.flatMap((line) => line.screens ?? []))];
  const files = [...new Set(lines.flatMap((line) => line.files ?? []))];
  return {
    lines,
    asks: { english: lines.some((line) => line.english), texts: lines.some((line) => line.texts), screens, files },
    backend: lines.some((line) => line.backend),
  };
}

// The name of what is asked, for the runner's first line.
export function nameOf(asks) {
  if (asks.release) return 'the release\'s walk';
  if (asks.whole) return 'the whole walk';
  const names = [
    ...(asks.english ? ['the whole English walk'] : []),
    ...(asks.texts ? ['the texts\' walk'] : []),
    ...(asks.screens?.length ? [`the walk of ${asks.screens.map((name) => `"${name}"`).join(', ')}`] : []),
    ...(asks.files?.length ? [`the files ${asks.files.join(', ')}`] : []),
  ];
  return names.length > 0 ? names.join(', ') : 'no walk';
}
