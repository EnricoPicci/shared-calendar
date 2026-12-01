import { CalendarPrivacyService } from '../../src/services/calendar-privacy.service';
import type { SessionStore } from '../../src/services/session.store';
import { API, CALENDAR, outcome, signedIn } from './local';

// A calendar's own privacy notice (docs/ARCHITECTURE.md section 4, "A calendar's own privacy
// notice"): CalendarPrivacyService against the back end's local stack
// (docs/FRONTEND_SERVICES.md section 29). Runs only with RUN_INTEGRATION=1.
//
// The notice is the calendar's own, here the first seeded one's: the file reads the one it
// finds, changes it, and writes back what it found at the end. What a person with a pending
// invitation and a person of another calendar are answered is the back end's journey.

const NOTICE = 'Studio Ada keeps your appointments for two years.\nWrite to the desk to have yours deleted.';

let admin: SessionStore;
let alice: SessionStore;
let found: string | null | undefined;

const read = (store: SessionStore) => {
  const service = new CalendarPrivacyService(API, store);
  return outcome(service.privacyResult$, () => service.getPrivacy(CALENDAR.id));
};
const save = (store: SessionStore, notice: string | null) => {
  const service = new CalendarPrivacyService(API, store);
  return outcome(service.saveResult$, () => service.savePrivacy(CALENDAR.id, notice));
};
const answered = (privacyNotice: string | null) => ({ status: 'success', calendarId: CALENDAR.id, privacyNotice });

// Explained in simple words in docs/journeys/frontend/calendar-privacy.md.
describe('the privacy notice of a calendar', () => {
  beforeAll(async () => {
    admin = await signedIn('admin');
    alice = await signedIn('alice');
    const result = await read(admin);
    if (result.status !== 'success') throw new Error(`could not read the privacy notice: ${JSON.stringify(result)}`);
    found = result.privacyNotice;
  });
  afterAll(async () => {
    if (found !== undefined) expect(await save(admin, found)).toEqual(answered(found));
    for (const store of [admin, alice]) store.clear(); // stops the expiry timers
  });

  it('the Administrator saves a notice, typed with spaces around it and a Windows line end, and it is read back trimmed, by a User too', async () => {
    expect(await save(admin, `  ${NOTICE.replace('\n', '\r\n')} `)).toEqual(answered(NOTICE));
    expect(await read(admin)).toEqual(answered(NOTICE));
    expect(await read(alice)).toEqual(answered(NOTICE));
  });

  it('a notice of 5 001 characters is refused before any request; the notice is unchanged', async () => {
    const before = await read(admin);
    expect(await save(admin, 'x'.repeat(5001))).toMatchObject({ status: 'failure', reason: 'invalid_request' });
    expect(await read(admin)).toEqual(before);
  });

  it('a User may not write it: forbidden, and the notice is unchanged', async () => {
    const before = await read(admin);
    expect(await save(alice, 'Taken over')).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await save(alice, null)).toMatchObject({ status: 'failure', reason: 'forbidden' });
    expect(await read(admin)).toEqual(before);
  });

  it('null takes the notice away: the calendar has none, for the Administrator and for a User', async () => {
    expect(await save(admin, null)).toEqual(answered(null));
    expect(await read(alice)).toEqual(answered(null));
  });
});
