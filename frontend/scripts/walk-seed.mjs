// What backend/scripts/local-seed.sh gives the local stack, as data: the six people with their
// local passwords and details, and the items of the two calendars and their links. The walk's
// reset writes them itself, in a second, where the seed takes half a minute; the walk's own test
// of the reset (frontend/tests/walk/0-reset.walk.ts) compares the two results item by item, so
// that a change to the seed that is not made here is found. No network here.

// The moment the seeded calendars and links say they were made at.
export const SEEDED_AT = '2026-01-01T00:00:00.000Z';

// The six people. The passwords are the local stack's fixed ones (docs/COMMANDS.md section 3);
// the details are invented: example.com receives no mail, and nobody lives there.
export const SEEDED_PEOPLE = [
  { email: 'superuser@example.com', password: 'Super-Local-Pass-1!', givenName: 'Grace', familyName: 'Hopper', address: 'Via del Compilatore 9\n10100 Torino' },
  { email: 'admin@example.com', password: 'Admin-Local-Pass-1!', givenName: 'Ada', familyName: 'Lovelace', address: 'Via dei Calcoli 1\n00100 Roma' },
  { email: 'bruno@example.com', password: 'Bruno-Local-Pass-1!', givenName: 'Bruno', familyName: 'Munari', address: 'Via delle Macchine 3\n20100 Milano' },
  { email: 'alice@example.com', password: 'Alice-Local-Pass-1!', givenName: 'Alice', familyName: 'Liddell', address: 'Piazza delle Meraviglie 7\n20100 Milano' },
  { email: 'carla@example.com', password: 'Carla-Local-Pass-1!', givenName: 'Carla', familyName: 'Fracci', address: 'Via della Scala 2\n20100 Milano' },
  { email: 'dario@example.com', password: 'Dario-Local-Pass-1!', givenName: 'Dario', familyName: 'Fo', address: 'Via del Mistero 5\n21100 Varese' },
];

// The two calendars: the identifier, the name, the Administrator and the Users, by address.
export const SEEDED_CALENDARS = [
  { id: '00000000000000000000000000', name: 'Studio Ada', administrator: 'admin@example.com', users: ['alice@example.com', 'carla@example.com'] },
  { id: '00000000000000000000000001', name: 'Studio Bruno', administrator: 'bruno@example.com', users: ['alice@example.com', 'dario@example.com'] },
];

// The attributes the seed gives an account, as cognito-local takes them.
export function attributesOf(person) {
  return [
    { Name: 'given_name', Value: person.givenName },
    { Name: 'family_name', Value: person.familyName },
    { Name: 'address', Value: person.address },
  ];
}

// The items of the table `calendar` the seed writes, as backend/src/lib/calendarDb.ts stores
// them: each calendar, the item that holds its name, and each link twice, by calendar and by
// person, every link accepted. `idOf` gives the identifier of a person's account by address.
export function calendarItems(idOf) {
  const S = (value) => ({ S: value });
  const actor = { M: { id: S(idOf('superuser@example.com')), role: S('superuser') } };
  const items = [];
  const link = (calendarId, email, role) => {
    const personId = idOf(email);
    const fields = {
      calendarId: S(calendarId),
      personId: S(personId),
      role: S(role),
      state: S('accepted'),
      invitedAt: S(SEEDED_AT),
      invitedBy: actor,
      acceptedAt: S(SEEDED_AT),
      declinedAt: { NULL: true },
    };
    items.push({ PK: S(`CAL#${calendarId}#LINK`), SK: S(personId), ...fields });
    items.push({ PK: S(`PERSON#${personId}#LINK`), SK: S(calendarId), ...fields });
  };
  for (const calendar of SEEDED_CALENDARS) {
    const nameKey = calendar.name.toLowerCase();
    items.push({ PK: S(`CALNAME#${nameKey}`), SK: S('CALNAME'), calendarId: S(calendar.id) });
    items.push({
      PK: S('CALENDARS'),
      SK: S(calendar.id),
      name: S(calendar.name),
      nameKey: S(nameKey),
      state: S('active'),
      administratorId: S(idOf(calendar.administrator)),
      createdAt: S(SEEDED_AT),
      createdBy: actor,
      globalKeyAllowed: { BOOL: true },
    });
    link(calendar.id, calendar.administrator, 'admin');
    for (const user of calendar.users) link(calendar.id, user, 'user');
  }
  return items;
}
