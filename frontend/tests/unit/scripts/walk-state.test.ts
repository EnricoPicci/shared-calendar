// The deciding part of the walk's reset (frontend/scripts/walk-state.mjs): which accounts it
// ends, which addresses it may write to, and what a state read from the local stack differs in
// from the one docs/FRONTEND_WALK.md section 1 asks for.

const SCRIPTS = `${import.meta.dirname}/../../../scripts`;

type Account = { username: string; email?: string; locale?: string };
type Calendar = { name: string; people: Record<string, string>; types: string[]; patterns: number; aliceNotes: string[] };
type State = {
  accounts: { email?: string; locale?: string }[];
  calendars: Record<string, Calendar>;
  strangeItems: Record<string, number>;
  assistantItems: number;
  mailItems: number;
  mails: number;
};
type Item = Record<string, { S?: string; N?: string }>;
type Module = {
  SEEDED_ACCOUNTS: string[];
  EXPECTED_CALENDARS: Record<string, Calendar>;
  accountsToEnd: (accounts: Account[]) => string[];
  isLocal: (address: string) => boolean;
  differences: (state: State) => string[];
  kindOf: (partitionKey: string) => string;
  stateOf: (read: { accounts: Account[]; calendarItems: Item[]; assistantItems: number; mailItems: number; mails: number }) => State;
};
// A path held in a variable: the compiler does not look for types of a Node script.
const file = `${SCRIPTS}/walk-state.mjs`;
const { SEEDED_ACCOUNTS, EXPECTED_CALENDARS, accountsToEnd, isLocal, differences, kindOf, stateOf } = (await import(file)) as Module;

const ADA = '00000000000000000000000000';
const BRUNO = '00000000000000000000000001';

// The state the two seeds give, as a new object each time.
function seeded(): State {
  return {
    accounts: SEEDED_ACCOUNTS.map((email) => ({ email })),
    calendars: structuredClone(EXPECTED_CALENDARS),
    strangeItems: {},
    assistantItems: 0,
    mailItems: 0,
    mails: 0,
  };
}

describe('the walk\'s reset: what it may touch', () => {
  it('ends every account that is not a seeded one, an account with no address too', () => {
    const accounts = [
      { username: 'id-alice', email: 'alice@example.com' },
      { username: 'id-walk', email: 'walk-k1-a@example.com' },
      { username: 'id-nobody' },
      { username: 'id-super', email: 'superuser@example.com' },
    ];
    expect(accountsToEnd(accounts)).toEqual(['id-walk', 'id-nobody']);
    expect(accountsToEnd(SEEDED_ACCOUNTS.map((email) => ({ username: email, email })))).toEqual([]);
  });

  it('writes to this machine only', () => {
    expect(isLocal('http://localhost:8002/')).toBe(true);
    expect(isLocal('http://127.0.0.1:3000')).toBe(true);
    expect(isLocal('https://dynamodb.eu-north-1.amazonaws.com/')).toBe(false);
    expect(isLocal('http://localhost.example.com/')).toBe(false);
    expect(isLocal('not an address')).toBe(false);
  });
});

describe('the walk\'s reset: the state read back', () => {
  it('finds nothing to say about the state of the two seeds', () => {
    expect(differences(seeded())).toEqual([]);
  });

  it('names an account missing, one too many and one that holds a language, without the stranger\'s address', () => {
    const state = seeded();
    state.accounts = state.accounts.filter((account) => account.email !== 'dario@example.com');
    state.accounts.push({ email: 'walk-k1-a@example.com' });
    state.accounts.find((account) => account.email === 'alice@example.com')!.locale = 'it';
    expect(differences(state)).toEqual([
      'Accounts missing: dario@example.com.',
      'Accounts that are not the seed\'s: 1.',
      'Accounts that hold a language: alice@example.com.',
    ]);
  });

  it('names what a calendar differs in', () => {
    const state = seeded();
    const ada = state.calendars[ADA]!;
    ada.name = 'Studio Ada two';
    ada.people['carla@example.com'] = 'user, invited';
    ada.types.push('walk early');
    ada.patterns = 9;
    ada.aliceNotes.pop();
    expect(differences(state)).toEqual([
      `The calendar ${ADA} is named "Studio Ada two", not "Studio Ada".`,
      '"Studio Ada" has 3 people where the seed gives admin@example.com (admin), alice@example.com (user), carla@example.com (user).',
      '"Studio Ada" has the types Piscina, Studio, walk early, not Piscina, Studio.',
      '"Studio Ada" has 9 weekly patterns, not 8.',
      'In "Studio Ada" alice has 4 appointments to come, not the seed\'s 5 with their notes.',
    ]);
  });

  it('names a calendar too many or too few, and goes on with the ones it knows', () => {
    const state = seeded();
    delete state.calendars[BRUNO];
    state.calendars['01M8P2BN22NBPDNMHC3P6MBPWJ'] = { name: 'Walk two', people: {}, types: [], patterns: 0, aliceNotes: [] };
    expect(differences(state)).toEqual([`The calendars are ${ADA}, 01M8P2BN22NBPDNMHC3P6MBPWJ, not the two of the seed.`]);
    expect(differences({ ...seeded(), calendars: {} })).toEqual(['The calendars are none, not the two of the seed.']);
  });

  it('names what is left of a day: items neither seed makes, conversations, counts, mails', () => {
    const state = { ...seeded(), strangeItems: { SETTINGS: 1, WINDOW: 4 }, assistantItems: 36, mailItems: 2, mails: 7 };
    expect(differences(state)).toEqual([
      'The table "calendar" holds what neither seed makes: 1 of the kind SETTINGS, 4 of the kind WINDOW.',
      'The table "assistant" holds 36 items: the day\'s counts have not started again.',
      'The table "mail" holds 2 items: the day\'s counts have not started again.',
      'The fake mail keeps 7 mails.',
    ]);
  });
});

describe('the walk\'s reset: the state from the tables', () => {
  it('reads the kind of an item from its partition key', () => {
    expect(kindOf(`CAL#${ADA}#TYPE`)).toBe('TYPE');
    expect(kindOf(`CAL#${ADA}#APPTID#01M8PFGMSCEBV7CFM9NXZ6FGNV`)).toBe('APPTID');
    expect(kindOf('PERSON#id-alice#BUSY')).toBe('BUSY');
    expect(kindOf('CALNAME#studio ada')).toBe('CALNAME');
    expect(kindOf('CALENDARS')).toBe('CALENDARS');
    expect(kindOf('CAL')).toBe('CAL');
  });

  it('builds the calendars, their people by address, and counts what neither seed makes', () => {
    const accounts = [
      { username: 'id-alice', email: 'alice@example.com', locale: 'it' },
      { username: 'id-admin', email: 'admin@example.com' },
    ];
    const link = (personId: string, role: string, state: string): Item => ({ PK: { S: `CAL#${ADA}#LINK` }, SK: { S: personId }, role: { S: role }, state: { S: state } });
    const appointment = (userId: string, status: string, note?: string): Item => ({
      PK: { S: `CAL#${ADA}#APPT` }, SK: { S: 'at' }, userId: { S: userId }, status: { S: status }, ...(note === undefined ? {} : { note: { S: note } }),
    });
    const state = stateOf({
      accounts,
      calendarItems: [
        { PK: { S: 'CALENDARS' }, SK: { S: ADA }, name: { S: 'Studio Ada' } },
        { PK: { S: 'CALNAME#studio ada' }, SK: { S: 'CALNAME' } },
        link('id-admin', 'admin', 'accepted'),
        link('id-alice', 'user', 'invited'),
        link('id-gone', 'user', 'accepted'),
        { PK: { S: 'PERSON#id-alice#LINK' }, SK: { S: ADA }, role: { S: 'user' }, state: { S: 'invited' } },
        { PK: { S: `CAL#${ADA}#TYPE` }, SK: { S: 't1' }, name: { S: 'Studio' } },
        { PK: { S: `CAL#${ADA}#PATTERN` }, SK: { S: 'p1' } },
        { PK: { S: `CAL#${ADA}#PATTERN` }, SK: { S: 'p2' } },
        appointment('id-alice', 'booked', 'First lesson'),
        appointment('id-alice', 'booked'),
        appointment('id-alice', 'cancelled', 'gone'),
        appointment('id-admin', 'booked', 'not hers'),
        { PK: { S: `CAL#${ADA}#SETTINGS` }, SK: { S: 'SETTINGS' } },
        { PK: { S: `CAL#${ADA}#WINDOW` }, SK: { S: 'w1' } },
        { PK: { S: `CAL#${ADA}#WINDOW` }, SK: { S: 'w2' } },
      ],
      assistantItems: 3,
      mailItems: 2,
      mails: 1,
    });
    expect(state).toEqual({
      accounts: [{ email: 'alice@example.com', locale: 'it' }, { email: 'admin@example.com', locale: undefined }],
      calendars: {
        [ADA]: {
          name: 'Studio Ada',
          people: { 'admin@example.com': 'admin', 'alice@example.com': 'user, invited', 'an account that is gone': 'user' },
          types: ['Studio'],
          patterns: 2,
          aliceNotes: ['First lesson', ''],
        },
      },
      strangeItems: { SETTINGS: 1, WINDOW: 2 },
      assistantItems: 3,
      mailItems: 2,
      mails: 1,
    });
  });
});
