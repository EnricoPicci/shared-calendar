import { evalRequests } from '../../eval/requests';
import { CALENDAR_KEYS, paperWorld, type CalendarKey, type Who } from '../../eval/week';

// The list of the evaluation (docs/CONVERSATIONAL_ARCHITECTURE.md section 12.3), built on a world
// of made-up ids: what can be said of it without a stack and without Claude.
const requests = evalRequests(paperWorld('2026-11-29', 'Europe/Rome'));
// The calendars each person of the known week has; the super-user sees all three.
const CALENDARS_OF: Record<Who, CalendarKey[]> = { admin: ['first'], anna: ['first', 'second'], bruno: ['first'], mira: ['first', 'third'], superuser: ['first', 'second', 'third'] };

describe('the list of the evaluation', () => {
  it('names each request once', () => {
    const ids = requests.map((request) => request.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('holds the requests asked with the first calendar on the screen, then those where the calendar is chosen, in both languages', () => {
    const chosen = requests.filter((request) => request.kind === 'calendars');
    const others = requests.filter((request) => request.kind !== 'calendars');
    expect(others).toHaveLength(69);
    expect(others.every((request) => request.screen === 'first')).toBe(true);
    expect(chosen).toHaveLength(25);
    expect(chosen.filter((request) => request.language === 'it')).toHaveLength(13);
    expect(requests.filter((request) => request.language === 'it')).toHaveLength(45);
    expect(requests.filter((request) => request.language === 'en')).toHaveLength(49);
  });

  it('puts on a screen, and lets Claude choose, only calendars the person has', () => {
    for (const request of requests) {
      const mine = CALENDARS_OF[request.who];
      const allowed = request.calendars ?? (request.screen ? [request.screen] : []);
      expect(allowed.length, request.id).toBeGreaterThan(0);
      for (const key of [...allowed, ...(request.screen ? [request.screen] : []), ...(request.without ? [request.without] : [])]) {
        expect(CALENDAR_KEYS, request.id).toContain(key);
        expect(mine, request.id).toContain(key);
      }
    }
  });

  it('has, where the calendar is chosen, every case of the design: no calendar named, a type of the same name, everything of a week, off the screen, busy elsewhere, the wrong role, the super-user, a calendar without the assistant', () => {
    const ids = requests.filter((request) => request.kind === 'calendars').map((request) => request.id.split('-')[0]);
    expect([...new Set(ids)]).toEqual(['none', 'same', 'everything', 'off', 'busy', 'wrong', 'right', 'super', 'without']);
    expect(requests.filter((request) => request.who === 'superuser')).toHaveLength(6);
    expect(requests.filter((request) => request.who === 'mira')).toHaveLength(5);
  });

  it('gives every request something to check, and a message', () => {
    for (const request of requests) {
      expect(request.checks.length, request.id).toBeGreaterThan(0);
      expect(request.messages.length, request.id).toBeGreaterThan(0);
    }
  });

  // Section numbers are those of docs/CALENDAR_KEYS_ARCHITECTURE.md.
  it('asks about a calendar without the assistant (5) in both languages: a read, a change, everything of a week, and a super-user, who is not limited; the paying calendar is never the one without', () => {
    const without = requests.filter((request) => request.without !== undefined);
    expect(without.map((request) => request.id)).toEqual(['without-read', 'without-annulli', 'without-everything', 'without-super']);
    expect(new Set(without.map((request) => request.language))).toEqual(new Set(['en', 'it']));
    for (const request of without) {
      expect(request.ends, request.id).toBe('answer');
      // A person's message is paid by the calendar on the screen: it must have the assistant.
      if (request.who !== 'superuser') expect(request.screen, request.id).not.toBe(request.without);
    }
  });
});
