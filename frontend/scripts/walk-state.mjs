// The state docs/FRONTEND_WALK.md section 1 asks for before a walk, and what a state read from
// the local stack differs from it in. No network here: walk-reset.mjs reads the state and prints
// the differences.

// The six accounts of backend/scripts/local-seed.sh, by address.
export const SEEDED_ACCOUNTS = [
  'admin@example.com',
  'alice@example.com',
  'bruno@example.com',
  'carla@example.com',
  'dario@example.com',
  'superuser@example.com',
];

// What the two seeds give each calendar: its name, its people with their role, the names of its
// types, how many weekly patterns, and the notes of the appointments alice has to come (an empty
// note for one without).
export const EXPECTED_CALENDARS = {
  '00000000000000000000000000': {
    name: 'Studio Ada',
    people: { 'admin@example.com': 'admin', 'alice@example.com': 'user', 'carla@example.com': 'user' },
    types: ['Piscina', 'Studio'],
    patterns: 8,
    aliceNotes: ['', '', 'Bring the forms', 'First lesson', 'Second lesson'],
  },
  '00000000000000000000000001': {
    name: 'Studio Bruno',
    people: { 'alice@example.com': 'user', 'bruno@example.com': 'admin', 'dario@example.com': 'user' },
    types: ['Sala'],
    patterns: 5,
    aliceNotes: ['In the other calendar'],
  },
};

const list = (values) => (values.length > 0 ? values.join(', ') : 'none');
const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

// Which accounts of cognito-local a reset ends: every one whose address is not a seeded one. An
// account without an address is ended too: the seed makes none.
export function accountsToEnd(accounts) {
  return accounts.filter((account) => !SEEDED_ACCOUNTS.includes(account.email)).map((account) => account.username);
}

// Whether an address is on this machine: the only kind a reset may write to.
export function isLocal(address) {
  let host;
  try {
    host = new URL(address).hostname;
  } catch {
    return false;
  }
  return host === 'localhost' || host === '127.0.0.1';
}

// The differences between a state and the one the walk needs, each one sentence; none when the
// state is right. `state`: the accounts (address and the language the account holds, if any),
// the calendars by identifier (as EXPECTED_CALENDARS), the kinds of item of the table `calendar`
// that neither seed makes (saved settings, a window on a date) with how many of each, the number
// of items of the tables `assistant` and `mail`, and of the mails the fake mail keeps.
export function differences(state) {
  const out = [];

  const addresses = state.accounts.map((account) => account.email).sort();
  const missing = SEEDED_ACCOUNTS.filter((email) => !addresses.includes(email));
  const extra = addresses.filter((email) => !SEEDED_ACCOUNTS.includes(email));
  if (missing.length > 0) out.push(`Accounts missing: ${list(missing)}.`);
  if (extra.length > 0) out.push(`Accounts that are not the seed's: ${extra.length}.`);
  const withLanguage = state.accounts.filter((account) => account.locale).map((account) => account.email).sort();
  if (withLanguage.length > 0) out.push(`Accounts that hold a language: ${list(withLanguage)}.`);

  const ids = Object.keys(state.calendars).sort();
  const expectedIds = Object.keys(EXPECTED_CALENDARS);
  if (!same(ids, expectedIds)) out.push(`The calendars are ${list(ids)}, not the two of the seed.`);
  for (const id of expectedIds) {
    const found = state.calendars[id];
    if (!found) continue;
    const expected = EXPECTED_CALENDARS[id];
    const name = expected.name;
    if (found.name !== name) out.push(`The calendar ${id} is named "${found.name}", not "${name}".`);
    const people = Object.entries(found.people).map(([email, role]) => `${email} (${role})`).sort();
    const expectedPeople = Object.entries(expected.people).map(([email, role]) => `${email} (${role})`).sort();
    if (!same(people, expectedPeople)) out.push(`"${name}" has ${people.length} people where the seed gives ${list(expectedPeople)}.`);
    const types = [...found.types].sort();
    if (!same(types, expected.types)) out.push(`"${name}" has the types ${list(types)}, not ${list(expected.types)}.`);
    if (found.patterns !== expected.patterns) out.push(`"${name}" has ${found.patterns} weekly patterns, not ${expected.patterns}.`);
    const notes = [...found.aliceNotes].sort();
    if (!same(notes, expected.aliceNotes)) out.push(`In "${name}" alice has ${notes.length} appointments to come, not the seed's ${expected.aliceNotes.length} with their notes.`);
  }
  const strange = Object.entries(state.strangeItems).map(([kind, count]) => `${count} of the kind ${kind}`);
  if (strange.length > 0) out.push(`The table "calendar" holds what neither seed makes: ${list(strange)}.`);

  if (state.assistantItems > 0) out.push(`The table "assistant" holds ${state.assistantItems} items: the day's counts have not started again.`);
  if (state.mailItems > 0) out.push(`The table "mail" holds ${state.mailItems} items: the day's counts have not started again.`);
  if (state.mails > 0) out.push(`The fake mail keeps ${state.mails} mails.`);
  return out;
}

// The kinds of item of the table `calendar` that the two seeds make: a calendar and its name,
// the links by calendar and by person, the types, the weekly patterns, alice's appointments with
// their index, their events and her busy times, and the locks a booking leaves.
const SEEDED_KINDS = ['CALENDARS', 'CALNAME', 'LINK', 'TYPE', 'PATTERN', 'APPT', 'APPTID', 'EVENT', 'BUSY', 'LOCK'];

// The kind of an item of the table `calendar`, from its partition key: "CAL#<id>#TYPE" is TYPE,
// "CAL#<id>#APPTID#<id>" is APPTID, "PERSON#<id>#BUSY" is BUSY, "CALNAME#studio ada" is CALNAME.
export function kindOf(partitionKey) {
  const parts = partitionKey.split('#');
  if (parts[0] === 'CAL' || parts[0] === 'PERSON') return parts[2] ?? parts[0];
  return parts[0];
}

// The state of the walk from what the stack holds: the accounts of cognito-local (username,
// address, language), the items of the table `calendar` as DynamoDB answers them, the counts of
// the two other tables and of the fake mail.
export function stateOf({ accounts, calendarItems, assistantItems, mailItems, mails }) {
  const emailOf = new Map(accounts.map((account) => [account.username, account.email]));
  const alice = accounts.find((account) => account.email === 'alice@example.com')?.username;
  const calendars = {};
  const strangeItems = {};
  const calendar = (id) => (calendars[id] ??= { name: '', people: {}, types: [], patterns: 0, aliceNotes: [] });
  for (const item of calendarItems) {
    const pk = item.PK.S;
    const kind = kindOf(pk);
    if (!SEEDED_KINDS.includes(kind)) {
      strangeItems[kind] = (strangeItems[kind] ?? 0) + 1;
      continue;
    }
    const id = pk.split('#')[1];
    if (kind === 'CALENDARS') calendar(item.SK.S).name = item.name.S;
    else if (kind === 'LINK' && pk.startsWith('CAL#')) calendar(id).people[emailOf.get(item.SK.S) ?? 'an account that is gone'] = item.state.S === 'accepted' ? item.role.S : `${item.role.S}, ${item.state.S}`;
    else if (kind === 'TYPE') calendar(id).types.push(item.name.S);
    else if (kind === 'PATTERN') calendar(id).patterns += 1;
    else if (kind === 'APPT' && item.userId.S === alice && item.status.S === 'booked') calendar(id).aliceNotes.push(item.note?.S ?? '');
  }
  return {
    accounts: accounts.map(({ email, locale }) => ({ email, locale })),
    calendars,
    strangeItems,
    assistantItems,
    mailItems,
    mails,
  };
}

// What the stack holds, as sorted lines that two seedings can be compared by: every item of the
// three tables and every account, with what differs by nature between two seedings set aside:
// an identifier made at random (not a calendar's, which the seed fixes) and a moment of writing
// (an instant with seconds or a fraction; an appointment starts on a whole minute).
export function comparable({ tables, accounts, mails }) {
  const plain = (text) => text
    .replace(/(?<![0-9A-Z])(?!0{25}[01])[0-9A-HJKMNP-TV-Z]{26}(?![0-9A-Z])/g, '<id>')
    .replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:(?!00\.000Z)\d\d\.\d{3}Z/g, '<moment>');
  const sorted = (value) => {
    if (Array.isArray(value)) return value.map(sorted);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]));
    return value;
  };
  const lines = [];
  for (const [table, items] of Object.entries(tables)) {
    for (const item of items) lines.push(`${table} ${plain(JSON.stringify(sorted(item)))}`);
  }
  for (const account of accounts) lines.push(`account ${JSON.stringify(sorted(account))}`);
  lines.push(`fake mail: ${mails} mails`);
  return lines.sort();
}
