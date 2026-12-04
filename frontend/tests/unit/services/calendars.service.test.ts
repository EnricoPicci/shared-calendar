import { CalendarsService } from '../../../src/services/calendars.service';
import type { SessionStore } from '../../../src/services/session.store';
import { json } from './fixtures';
import { CONFIG, describeMethod, type MethodSpec } from './suite';

// The five calls of a calendar's life (docs/ARCHITECTURE.md section 4, "A calendar's life")
// through the per-method suite. A real SessionStore; fetch stubbed with real Responses; every test
// subscribes first, then calls.

const CALENDAR = '01M6DMBE00CA1ENDAR00000001';

// The calendars as the route answers them: one whose Administrator accepted, one whose invitation
// waits, and one being deleted, whose Administrator's link is gone.
const ADA = { calendarId: CALENDAR, name: 'Studio Ada', state: 'active', createdAt: '2026-11-01T09:00:00.000Z', administrator: { email: 'admin@example.com', status: 'accepted' }, userCount: 2, assistant: { ownKey: false, globalKeyAllowed: true } };
const NEW = { calendarId: '01M6DMBE00CA1ENDAR00000002', name: 'Studio Nuovo', state: 'active', createdAt: '2026-11-20T09:00:00.000Z', administrator: { email: 'nuova@example.com', status: 'pending' }, userCount: 0, assistant: { ownKey: false, globalKeyAllowed: true } };
const GOING = { calendarId: '01M6DMBE00CA1ENDAR00000003', name: 'Studio Vecchio', state: 'deleting', createdAt: '2026-10-01T09:00:00.000Z', administrator: { email: '', status: 'declined' }, userCount: 0, assistant: { ownKey: false, globalKeyAllowed: true } };
const INVITED = { userId: '00000000-0000-4000-8000-00000000000f', email: NEW.administrator.email, status: 'pending' };

const listCalendars: MethodSpec<CalendarsService> = {
  name: 'listCalendars',
  result$: (s) => s.listCalendarsResult$,
  state$: (s) => s.listCalendarsState$,
  call: (s) => s.listCalendars(),
  pending: { status: 'pending' },
  request: { method: 'GET', path: '/calendars' },
  // A field the contract does not have is not kept, of a calendar or of its Administrator.
  ok: () => json(200, { calendars: [{ ...ADA, lock: 'not-kept' }, { ...NEW, administrator: { ...NEW.administrator, userId: 'not-kept' } }, GOING] }),
  success: { status: 'success', calendars: [ADA, NEW, GOING] },
  wrong: [
    ['200 without calendars', () => json(200, {})],
    ['an element that is no object', () => json(200, { calendars: ['Studio'] })],
    ['an element without its identifier', () => json(200, { calendars: [{ ...ADA, calendarId: undefined }] })],
    ['an element without its name', () => json(200, { calendars: [{ ...ADA, name: undefined }] })],
    ['an element without the day it was created', () => json(200, { calendars: [{ ...ADA, createdAt: undefined }] })],
    ['an element in a state that is none', () => json(200, { calendars: [{ ...ADA, state: 'closed' }] })],
    ['an element whose number of Users is no number', () => json(200, { calendars: [{ ...ADA, userCount: '2' }] })],
    ['an element without its Administrator', () => json(200, { calendars: [{ ...ADA, administrator: undefined }] })],
    ['an Administrator without an address', () => json(200, { calendars: [{ ...ADA, administrator: { status: 'accepted' } }] })],
    ['an Administrator in a state that is none', () => json(200, { calendars: [{ ...ADA, administrator: { email: 'admin@example.com', status: 'invited' } }] })],
    ['an element that says nothing of its assistant', () => json(200, { calendars: [{ ...ADA, assistant: undefined }] })],
    ['an assistant without the own key', () => json(200, { calendars: [{ ...ADA, assistant: { globalKeyAllowed: true } }] })],
    ['an assistant whose switch is no yes or no', () => json(200, { calendars: [{ ...ADA, assistant: { ownKey: true, globalKeyAllowed: 'on' } }] })],
    ['201', () => json(201, { calendars: [ADA] })],
  ],
  codes: ['forbidden', 'internal_error'],
  notCodes: ['calendar_not_found'],
};

const createCalendar: MethodSpec<CalendarsService> = {
  name: 'createCalendar',
  result$: (s) => s.createCalendarResult$,
  state$: (s) => s.createCalendarState$,
  call: (s) => s.createCalendar('  Studio Nuovo ', ' Nuova@Example.com'),
  pending: { status: 'pending', name: '  Studio Nuovo ', administratorEmail: ' Nuova@Example.com' },
  request: { method: 'POST', path: '/calendars', body: { name: 'Studio Nuovo', administratorEmail: 'nuova@example.com' } }, // the schema's output
  ok: () => json(201, { ...NEW, account: 'not-kept' }),
  success: { status: 'success', calendar: NEW },
  wrong: [
    ['200 instead of 201', () => json(200, NEW)],
    ['201 without the name', () => json(201, { ...NEW, name: undefined })],
    ['201 with nothing', () => new Response(null, { status: 201 })],
  ],
  codes: ['forbidden', 'mail_unavailable', 'invalid_request', 'calendar_name_taken', 'administrator_not_allowed', 'concurrent_update', 'internal_error'],
  notCodes: ['name_mismatch', 'already_invited'],
  invalid: [
    ['a name that is empty', (s) => s.createCalendar('   ', 'nuova@example.com'), 'name: 1 to 60 characters'],
    ['a text that is no address', (s) => s.createCalendar('Studio Nuovo', 'nuova'), 'administratorEmail: not an e-mail address'],
  ],
};

const renameCalendar: MethodSpec<CalendarsService> = {
  name: 'renameCalendar',
  result$: (s) => s.renameCalendarResult$,
  state$: (s) => s.renameCalendarState$,
  call: (s) => s.renameCalendar(CALENDAR, ' Studio Ada Due '),
  pending: { status: 'pending', calendarId: CALENDAR, name: ' Studio Ada Due ' },
  request: { method: 'PUT', path: `/calendars/${CALENDAR}`, body: { name: 'Studio Ada Due' } },
  ok: () => json(200, { calendarId: CALENDAR, name: 'Studio Ada Due', state: 'not-kept' }),
  success: { status: 'success', calendarId: CALENDAR, name: 'Studio Ada Due' },
  wrong: [
    ['201 instead of 200', () => json(201, { calendarId: CALENDAR, name: 'Studio Ada Due' })],
    ['200 without the name', () => json(200, { calendarId: CALENDAR })],
    ['200 without the identifier', () => json(200, { name: 'Studio Ada Due' })],
  ],
  codes: ['invalid_request', 'calendar_not_found', 'forbidden', 'calendar_name_taken', 'concurrent_update', 'internal_error'],
  notCodes: ['name_mismatch'],
  invalid: [
    ['an identifier that is no calendar\'s', (s) => s.renameCalendar('studio', 'Studio'), 'calendarId: expected a calendar identifier'],
    ['a name that is too long', (s) => s.renameCalendar(CALENDAR, 'x'.repeat(61)), 'name: 1 to 60 characters'],
  ],
};

const deleteCalendar: MethodSpec<CalendarsService> = {
  name: 'deleteCalendar',
  result$: (s) => s.deleteCalendarResult$,
  state$: (s) => s.deleteCalendarState$,
  call: (s) => s.deleteCalendar(CALENDAR, ' studio ada '),
  pending: { status: 'pending', calendarId: CALENDAR },
  // The name goes as typed, but trimmed: the server compares it without case.
  request: { method: 'DELETE', path: `/calendars/${CALENDAR}`, body: { name: 'studio ada' } },
  ok: () => json(202, { state: 'deleting' }),
  success: { status: 'success', calendarId: CALENDAR, state: 'deleting' },
  wrong: [
    ['204 instead of 202', () => new Response(null, { status: 204 })],
    ['202 in another state', () => json(202, { state: 'active' })],
    ['202 with nothing', () => new Response(null, { status: 202 })],
  ],
  codes: ['invalid_request', 'calendar_not_found', 'forbidden', 'mail_unavailable', 'name_mismatch', 'internal_error'],
  notCodes: ['calendar_name_taken'],
  invalid: [
    ['an identifier that is no calendar\'s', (s) => s.deleteCalendar('studio', 'Studio'), 'calendarId: expected a calendar identifier'],
    ['no name typed', (s) => s.deleteCalendar(CALENDAR, ''), 'name: 1 to 60 characters'],
  ],
};

const resendAdministratorInvitation: MethodSpec<CalendarsService> = {
  name: 'resendAdministratorInvitation',
  result$: (s) => s.resendAdministratorResult$,
  state$: (s) => s.resendAdministratorState$,
  call: (s) => s.resendAdministratorInvitation(NEW.calendarId),
  pending: { status: 'pending', calendarId: NEW.calendarId },
  request: { method: 'POST', path: `/calendars/${NEW.calendarId}/administrator/invitation` },
  ok: () => json(202, { ...INVITED, account: 'not-kept' }),
  success: { status: 'success', user: INVITED },
  wrong: [
    ['200 instead of 202', () => json(200, INVITED)],
    ['202 without the identifier', () => json(202, { email: INVITED.email, status: 'pending' })],
    ['202 without the address', () => json(202, { userId: INVITED.userId, status: 'pending' })],
    ['202 in another state', () => json(202, { ...INVITED, status: 'accepted' })],
  ],
  codes: ['invalid_request', 'calendar_not_found', 'forbidden', 'mail_unavailable', 'not_pending', 'invitation_limit_reached', 'user_not_found', 'internal_error'],
  notCodes: ['already_invited'],
  invalid: [['an identifier that is no calendar\'s', (s) => s.resendAdministratorInvitation('studio'), 'calendarId: expected a calendar identifier']],
};

const make = (store: SessionStore) => new CalendarsService(CONFIG, store);
describeMethod(make, listCalendars, createCalendar);
describeMethod(make, createCalendar, renameCalendar);
describeMethod(make, renameCalendar, deleteCalendar);
describeMethod(make, deleteCalendar, resendAdministratorInvitation);
describeMethod(make, resendAdministratorInvitation, listCalendars);
