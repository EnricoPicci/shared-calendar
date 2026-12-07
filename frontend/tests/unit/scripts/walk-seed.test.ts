import { readFileSync } from 'node:fs';

// What the walk's reset writes in the place of the back end's seed (frontend/scripts/walk-seed.mjs):
// its people and calendars are those of backend/scripts/local-seed.sh. The walk's own file
// tests/walk/0-reset.walk.ts compares the two results on the stack; here, with no stack, the
// seed's own lines are looked for.

const REPO = `${import.meta.dirname}/../../../..`;

type Person = { email: string; password: string; givenName: string; familyName: string; address: string };
type Calendar = { id: string; name: string; administrator: string; users: string[] };
type Item = Record<string, unknown>;
type Module = {
  SEEDED_AT: string;
  SEEDED_PEOPLE: Person[];
  SEEDED_CALENDARS: Calendar[];
  attributesOf: (person: Person) => { Name: string; Value: string }[];
  calendarItems: (idOf: (email: string) => string) => Item[];
};
// A path held in a variable: the compiler does not look for types of a Node script.
const file = `${REPO}/frontend/scripts/walk-seed.mjs`;
const { SEEDED_AT, SEEDED_PEOPLE, SEEDED_CALENDARS, attributesOf, calendarItems } = (await import(file)) as Module;
const seed = readFileSync(`${REPO}/backend/scripts/local-seed.sh`, 'utf8');

describe('what the walk\'s reset writes for the back end\'s seed', () => {
  it('has the seed\'s six people, each with the password and the details the seed gives', () => {
    expect(SEEDED_PEOPLE).toHaveLength(6);
    for (const person of SEEDED_PEOPLE) {
      const name = person.email.split('@')[0]!.toUpperCase();
      expect(seed).toContain(`${name}_PASSWORD="${person.password}"`);
      const address = person.address.replace('\n', '\\n');
      expect(seed).toContain(`ensure_person ${person.email} "$${name}_PASSWORD" "$(details_of ${person.givenName} ${person.familyName} '${address}')")`);
    }
    expect(seed.match(/=\$\(ensure_person /g)).toHaveLength(6);
  });

  it('has the seed\'s two calendars, their names, identifiers and moment', () => {
    expect(seed).toContain(`SEEDED_AT="${SEEDED_AT}"`);
    expect(SEEDED_CALENDARS.map((calendar) => [calendar.id, calendar.name])).toEqual([
      [/FIRST_CALENDAR_ID="(\d+)"/.exec(seed)?.[1], /FIRST_CALENDAR_NAME="([^"]+)"/.exec(seed)?.[1]],
      [/SECOND_CALENDAR_ID="(\d+)"/.exec(seed)?.[1], /SECOND_CALENDAR_NAME="([^"]+)"/.exec(seed)?.[1]],
    ]);
    // Six links and no more: an Administrator and two Users in each.
    expect(seed.match(/^put_link "\$/gm)).toHaveLength(4);
    expect(seed.match(/^put_calendar "\$/gm)).toHaveLength(2);
  });

  it('gives an account the three details as cognito-local takes them', () => {
    expect(attributesOf(SEEDED_PEOPLE[0]!)).toEqual([
      { Name: 'given_name', Value: 'Grace' },
      { Name: 'family_name', Value: 'Hopper' },
      { Name: 'address', Value: 'Via del Compilatore 9\n10100 Torino' },
    ]);
  });

  it('writes each calendar, its name\'s item and each link twice, by the accounts\' identifiers', () => {
    const items = calendarItems((email) => `id-${email.split('@')[0]}`);
    expect(items).toHaveLength(16);
    const keys = items.map((item) => `${(item.PK as { S: string }).S} | ${(item.SK as { S: string }).S}`);
    expect(new Set(keys).size).toBe(16);
    expect(keys).toContain('CALNAME#studio ada | CALNAME');
    expect(keys).toContain('CALENDARS | 00000000000000000000000001');
    expect(keys).toContain('CAL#00000000000000000000000000#LINK | id-carla');
    expect(keys).toContain('PERSON#id-alice#LINK | 00000000000000000000000001');
    const actor = { M: { id: { S: 'id-superuser' }, role: { S: 'superuser' } } };
    expect(items.find((item) => (item.SK as { S: string }).S === '00000000000000000000000000' && (item.PK as { S: string }).S === 'CALENDARS')).toEqual({
      PK: { S: 'CALENDARS' },
      SK: { S: '00000000000000000000000000' },
      name: { S: 'Studio Ada' },
      nameKey: { S: 'studio ada' },
      state: { S: 'active' },
      administratorId: { S: 'id-admin' },
      createdAt: { S: SEEDED_AT },
      createdBy: actor,
      globalKeyAllowed: { BOOL: true },
    });
    expect(items.find((item) => (item.PK as { S: string }).S === 'PERSON#id-bruno#LINK')).toEqual({
      PK: { S: 'PERSON#id-bruno#LINK' },
      SK: { S: '00000000000000000000000001' },
      calendarId: { S: '00000000000000000000000001' },
      personId: { S: 'id-bruno' },
      role: { S: 'admin' },
      state: { S: 'accepted' },
      invitedAt: { S: SEEDED_AT },
      invitedBy: actor,
      acceptedAt: { S: SEEDED_AT },
      declinedAt: { NULL: true },
    });
  });
});
