import tseslint from 'typescript-eslint';
import calendarGate from './scripts/eslint-calendar-gate.mjs';
import docReferences from './scripts/eslint-doc-references.mjs';
import functionEntry from './scripts/eslint-function-entry.mjs';

// The handlers of the routes that name a calendar in their path (the rule local/calendar-gate below).
export const GATED_HANDLERS = [
  'bookAppointment',
  'cancelAppointment',
  'changeAppointment',
  'checkAssistantKey',
  'createAvailabilityType',
  'createOneOffWindow',
  'createPattern',
  'deleteAvailabilityType',
  'deleteCalendar',
  'deleteOneOffWindow',
  'deleteOverride',
  'deletePattern',
  'getCalendar',
  'getCalendarAssistant',
  'getCalendarPrivacy',
  'getCalendarSettings',
  'getMailSettings',
  'inviteAdministrator',
  'inviteUser',
  'listAppointments',
  'listAvailabilityTypes',
  'listCalendarUsers',
  'listPatterns',
  'removeAssistantKey',
  'removeUser',
  'renameAvailabilityType',
  'renameCalendar',
  'resendInvitation',
  'sendCalendarMail',
  'setAssistantKey',
  'setCalendarPrivacy',
  'setGlobalKeyAllowed',
  'setOverride',
  'updateAppointmentNote',
  'updateCalendarSettings',
  'updateMailSettings',
  'updatePattern',
].map((name) => `backend/src/handlers/${name}.ts`);

// The Lambda functions that serve the routes of the API: for each function its routes, and for
// each route (the method and the path as backend/template.yaml writes them) the file of
// backend/src/handlers that answers it. A function holds the routes that may share one role; a
// new route is one line here, one event in the template and, in a function of several routes,
// one line in its entry file backend/src/functions/<name>.ts. A function of one route
// (deleteCalendar, confirmProposal) starts at its handler's file and has no entry file. The test
// backend/tests/unit/lint/functionRoutes.test.ts holds the template and the entry files to this
// list, and the rule local/function-entry below lets an entry import the handlers of its own
// function alone.
export const FUNCTION_ROUTES = {
  read: {
    'GET /me': 'getMe',
    'GET /calendars': 'listCalendars',
    'GET /calendars/{calendarId}/settings': 'getCalendarSettings',
    'GET /calendars/{calendarId}/types': 'listAvailabilityTypes',
    'GET /calendars/{calendarId}/patterns': 'listPatterns',
    'GET /calendars/{calendarId}/view': 'getCalendar',
    'GET /calendars/{calendarId}/appointments': 'listAppointments',
    'GET /calendars/{calendarId}/users': 'listCalendarUsers',
    'GET /calendars/{calendarId}/mail/settings': 'getMailSettings',
    'GET /calendars/{calendarId}/privacy': 'getCalendarPrivacy',
    'GET /calendars/{calendarId}/assistant': 'getCalendarAssistant',
  },
  calendarWrite: {
    'PUT /calendars/{calendarId}/settings': 'updateCalendarSettings',
    'POST /calendars/{calendarId}/types': 'createAvailabilityType',
    'PUT /calendars/{calendarId}/types/{typeId}': 'renameAvailabilityType',
    'DELETE /calendars/{calendarId}/types/{typeId}': 'deleteAvailabilityType',
    'POST /calendars/{calendarId}/patterns': 'createPattern',
    'PUT /calendars/{calendarId}/patterns/{patternId}': 'updatePattern',
    'DELETE /calendars/{calendarId}/patterns/{patternId}': 'deletePattern',
    'PUT /calendars/{calendarId}/overrides/{date}': 'setOverride',
    'DELETE /calendars/{calendarId}/overrides/{date}': 'deleteOverride',
    'POST /calendars/{calendarId}/windows': 'createOneOffWindow',
    'DELETE /calendars/{calendarId}/windows/{windowId}': 'deleteOneOffWindow',
    'PUT /calendars/{calendarId}': 'renameCalendar',
    'PUT /calendars/{calendarId}/privacy': 'setCalendarPrivacy',
    'PUT /calendars/{calendarId}/assistant/global-key': 'setGlobalKeyAllowed',
    'POST /calendars/{calendarId}/appointments': 'bookAppointment',
    'PATCH /calendars/{calendarId}/appointments/{appointmentId}': 'updateAppointmentNote',
    'POST /calendars/{calendarId}/appointments/{appointmentId}/cancel': 'cancelAppointment',
    'POST /calendars/{calendarId}/appointments/{appointmentId}/change': 'changeAppointment',
    'POST /me/invitations/{calendarId}/accept': 'acceptInvitation',
    'POST /me/invitations/{calendarId}/decline': 'declineInvitation',
  },
  mailStart: {
    'POST /calendars/{calendarId}/users/{userId}/invitation': 'resendInvitation',
    'POST /calendars/{calendarId}/administrator/invitation': 'inviteAdministrator',
    'POST /calendars/{calendarId}/mail': 'sendCalendarMail',
    'PUT /calendars/{calendarId}/mail/settings': 'updateMailSettings',
  },
  accounts: {
    'POST /calendars': 'createCalendar',
    'POST /calendars/{calendarId}/users': 'inviteUser',
    'DELETE /calendars/{calendarId}/users/{userId}': 'removeUser',
    'DELETE /me/calendars/{calendarId}': 'leaveCalendar',
  },
  me: {
    'PUT /me': 'updateMe',
    'POST /hello': 'hello',
  },
  assistant: {
    'POST /assistant/messages': 'sendAssistantMessage',
    'POST /assistant/continue': 'continueAssistant',
    'GET /assistant/conversation': 'getConversation',
    'DELETE /assistant/conversation': 'endConversation',
    'POST /assistant/proposals/{proposalId}/decline': 'declineProposal',
  },
  assistantKey: {
    'PUT /calendars/{calendarId}/assistant/key': 'setAssistantKey',
    'DELETE /calendars/{calendarId}/assistant/key': 'removeAssistantKey',
    'POST /calendars/{calendarId}/assistant/key/check': 'checkAssistantKey',
  },
  deleteCalendar: {
    'DELETE /calendars/{calendarId}': 'deleteCalendar',
  },
  confirmProposal: {
    'POST /assistant/proposals/{proposalId}/confirm': 'confirmProposal',
  },
};

const NODE_GLOBALS = ['process', 'Buffer', 'global', 'require', '__dirname', '__filename'].map((name) => ({
  name,
  message: 'Node global: frontend/src runs in the browser.',
}));

export default tseslint.config(
  // '**/' so that the patterns apply inside every package (backend/, shared/), not only at the root.
  // The .mjs files of frontend/tests/walk/ are the walk's runner and its report: plain scripts
  // run by node, kept out of the lint (frontend/tests/walk/README.md). The folder's .ts files
  // are linted.
  { ignores: ['**/node_modules/', '**/.aws-sam/', '**/dist/', '**/coverage/', 'frontend/tests/walk/*.mjs'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      // A leading underscore marks a parameter that is deliberately unused.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // The comment rule of CLAUDE.md ("Comments"): a reference names its document; no history tags.
    plugins: { local: { rules: { ...docReferences.rules, 'calendar-gate': calendarGate, 'function-entry': functionEntry } } },
    rules: { 'local/doc-references': 'error' },
  },
  {
    // The gate (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 12.1): a handler of a route
    // that names a calendar calls resolveAccess before any function that touches a calendar's
    // tables. The list holds the handlers
    // of the routes that name a calendar in their path, and the
    // rule is checked by backend/tests/unit/lint/calendarGate.test.ts.
    files: GATED_HANDLERS.length > 0 ? GATED_HANDLERS : ['backend/src/handlers/no-such-handler.ts'],
    rules: { 'local/calendar-gate': ['error', { open: ['calendarConfig', 'mailConfig'] }] },
  },
  {
    // An entry file of a function (backend/src/functions/<name>.ts) is the whole of what its
    // function bundles: it imports the module that picks a handler by the route and the handlers
    // of its own routes in FUNCTION_ROUTES, nothing else (scripts/eslint-function-entry.mjs, checked
    // by backend/tests/unit/lint/functionEntry.test.ts). This first block refuses every handler to
    // a file of that folder; the blocks after it give each function its own list.
    files: ['backend/src/functions/*.ts'],
    rules: { 'local/function-entry': ['error', { handlers: [] }] },
  },
  ...Object.entries(FUNCTION_ROUTES).map(([name, routes]) => ({
    files: [`backend/src/functions/${name}.ts`],
    rules: { 'local/function-entry': ['error', { handlers: Object.values(routes) }] },
  })),
  {
    // The Anthropic SDK is imported by one module only, backend/src/lib/anthropic.ts, the one door
    // to Claude (docs/CONVERSATIONAL_ARCHITECTURE.md section 7.2), and by that module's unit test,
    // which replaces the SDK's sending method. Everything else asks Claude through the module.
    // This block comes before the front end's: for frontend/src the stricter list below applies.
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    ignores: ['backend/src/lib/anthropic.ts', 'backend/tests/unit/lib/anthropic.test.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: '^@anthropic-ai/sdk(/.*)?$',
          message: 'The Anthropic SDK is imported only by backend/src/lib/anthropic.ts: ask Claude through that module.',
        }],
      }],
    },
  },
  {
    // The Excel library is imported by one module only, backend/src/lib/excel.ts, so that it is
    // bundled into the mailer alone (docs/EMAIL_ARCHITECTURE.md section 6.3), and by that module's
    // unit test. It is typescript-eslint's twin of the rule above: the blocks below set the core
    // rule for some folders, which would replace this list there; a rule of its own is never replaced.
    files: ['**/*.ts', '**/*.js', '**/*.mjs'],
    ignores: ['backend/src/lib/excel.ts', 'backend/tests/unit/lib/excel.test.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', {
        patterns: [{
          regex: '^write-excel-file(/.*)?$',
          message: 'The Excel library is imported only by backend/src/lib/excel.ts: make a file through that module.',
        }],
      }],
    },
  },
  {
    // The assistant's core reaches the calendar through a route's handler only, so that every
    // rule of the calendar stays in one place (docs/CONVERSATIONAL_ARCHITECTURE.md section 8.1):
    // it imports neither the module that knows the calendar table nor the two that hold the
    // calendar's checks and events. A block that sets this rule replaces the one above for the
    // files it matches, so the Anthropic SDK is refused here again.
    files: ['backend/src/assistant/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            regex: '^@anthropic-ai/sdk(/.*)?$',
            message: 'The Anthropic SDK is imported only by backend/src/lib/anthropic.ts: ask Claude through that module.',
          },
          {
            regex: '(^|/)lib/(calendarDb|calendarRules|calendarEvents)(\\.[jt]s)?$',
            message: "The assistant's core reaches the calendar through a route's handler (backend/src/handlers), never through the calendar's own modules.",
          },
          {
            regex: '(^|/)handlers/(bookAppointment|cancelAppointment|changeAppointment|updateAppointmentNote|createAvailabilityType|renameAvailabilityType|deleteAvailabilityType|createPattern|updatePattern|deletePattern|setOverride|deleteOverride|createOneOffWindow|deleteOneOffWindow|updateCalendarSettings|sendCalendarMail|createUser|deleteUser)(\\.[jt]s)?$',
            message: "A handler that changes the calendar or sends a mail is imported only by backend/src/assistant/tools/changeHandlers.ts: no function that reads free text or asks Claude may carry it.",
          },
          {
            regex: '(^|/)changeHandlers(\\.[jt]s)?$',
            message: 'The handlers that change the calendar are reached only from backend/src/assistant/confirm.ts, the confirmation of a proposal.',
          },
          {
            regex: '(^|/)confirm(\\.[jt]s)?$',
            message: 'The confirmation of a proposal is imported only by its handler, backend/src/handlers/confirmProposal.ts.',
          },
        ],
      }],
    },
  },
  {
    // No request of Claude and no text anybody typed runs a change
    // (docs/CONVERSATIONAL_ARCHITECTURE.md section 5.5, rule 1): the handlers of the routes that
    // change the calendar are imported by one module of the assistant, changeHandlers.ts, and
    // that module by one other, confirm.ts, which only the handler of the confirmation imports.
    // The rule above refuses both imports everywhere else in the assistant; these two blocks
    // open each of the two doors and repeat the rest, since a block that sets the rule replaces
    // the ones before it.
    files: ['backend/src/assistant/tools/changeHandlers.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
          {
            regex: '^@anthropic-ai/sdk(/.*)?$',
            message: 'The Anthropic SDK is imported only by backend/src/lib/anthropic.ts: ask Claude through that module.',
          },
          {
            regex: '(^|/)lib/(calendarDb|calendarRules|calendarEvents)(\\.[jt]s)?$',
            message: "The assistant's core reaches the calendar through a route's handler (backend/src/handlers), never through the calendar's own modules.",
          },
      ] }],
    },
  },
  {
    files: ['backend/src/assistant/confirm.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
          {
            regex: '^@anthropic-ai/sdk(/.*)?$',
            message: 'The Anthropic SDK is imported only by backend/src/lib/anthropic.ts: ask Claude through that module.',
          },
          {
            regex: '(^|/)lib/(calendarDb|calendarRules|calendarEvents)(\\.[jt]s)?$',
            message: "The assistant's core reaches the calendar through a route's handler (backend/src/handlers), never through the calendar's own modules.",
          },
          {
            regex: '(^|/)handlers/(bookAppointment|cancelAppointment|changeAppointment|updateAppointmentNote|createAvailabilityType|renameAvailabilityType|deleteAvailabilityType|createPattern|updatePattern|deletePattern|setOverride|deleteOverride|createOneOffWindow|deleteOneOffWindow|updateCalendarSettings|sendCalendarMail|createUser|deleteUser)(\\.[jt]s)?$',
            message: "A handler that changes the calendar or sends a mail is imported only by backend/src/assistant/tools/changeHandlers.ts: no function that reads free text or asks Claude may carry it.",
          },
      ] }],
    },
  },
  {
    // The confirmation's core is imported by its handler alone: the other handlers of the
    // assistant, which take free text or ask Claude on their own, must not reach the code that
    // changes the calendar.
    files: ['backend/src/handlers/*.ts'],
    ignores: ['backend/src/handlers/confirmProposal.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [
          {
            regex: '^@anthropic-ai/sdk(/.*)?$',
            message: 'The Anthropic SDK is imported only by backend/src/lib/anthropic.ts: ask Claude through that module.',
          },
          {
            regex: '(^|/)assistant/(confirm|tools/changeHandlers)(\\.[jt]s)?$',
            message: 'Only backend/src/handlers/confirmProposal.ts imports the confirmation of a proposal.',
          },
      ] }],
    },
  },
  {
    // The front end's code runs in the browser (docs/FRONTEND_SERVICES.md section 2, rule 2). The
    // compiler cannot stop a Node import here: vitest's type declarations pull in @types/node.
    // So: only rxjs, @shared-calendar/shared and relative imports, and no Node globals. The
    // scripts under frontend/scripts/ run in Node and are not matched.
    files: ['frontend/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: '^(?!(rxjs|rxjs/fetch|rxjs/operators|@shared-calendar/shared|\\.{1,2}/.*)$)',
          message: 'frontend/src imports only rxjs, rxjs/fetch, rxjs/operators, @shared-calendar/shared and relative paths.',
        }],
      }],
      'no-restricted-globals': ['error', ...NODE_GLOBALS],
      // Text reaches the page through textContent only: a username or a note is typed by one
      // person and shown to another (docs/FRONTEND_ARCHITECTURE.md section 3, rule 5).
      'no-restricted-syntax': ['error', {
        selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/], MemberExpression[property.value=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]',
        message: 'No innerHTML, outerHTML or insertAdjacentHTML in frontend/src: text goes in through textContent.',
      }],
    },
  },
  {
    // The views and the logic layer get every service from the shell, which alone creates them,
    // the session store with the tokens among them (docs/FRONTEND_ARCHITECTURE.md section 2): from
    // a service's file they import its types only, values only from a `.types` file. So a change
    // of a screen cannot reach the tokens, which is why it may be released by the walk of the
    // screens instead of the whole gate (docs/TEST_LEVELS_PLAN.md section 3).
    files: ['frontend/src/views/**/*.ts', 'frontend/src/logic/**/*.ts'],
    ignores: ['frontend/src/views/shell.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': ['error', {
        patterns: [{
          regex: '^\\.\\./services/(?!.*\\.types$)',
          allowTypeImports: true,
          message: 'A view or the logic imports a service only as a type (import type): the shell creates the services.',
        }],
      }],
    },
  },
  {
    // The services, the logic layer and the page texts never touch the DOM
    // (docs/FRONTEND_ARCHITECTURE.md section 2): no global document or window there. A parameter or
    // a variable with one of these names is not the global and is allowed. This block's list
    // replaces the one above for these files, so it repeats the Node globals.
    files: ['frontend/src/services/**/*.ts', 'frontend/src/logic/**/*.ts', 'frontend/src/texts/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error',
        ...NODE_GLOBALS,
        ...['document', 'window'].map((name) => ({
          name,
          message: 'DOM global: the services and the logic layer have no DOM; only the views and the shell do.',
        })),
      ],
    },
  },
);
