// npm run seed:local -w frontend: gives the LOCAL calendars a week to look at, through the local
// API (cognito-local on 9229, the API on 3000: npm run local:up -w backend, then
// npm run local:api -w backend).
//
// In the first local calendar, as its seeded Administrator (admin@example.com): two availability
// types, "Studio" and "Piscina", and a few weekly patterns of each, valid for 60 days from today,
// so that the dates the front end's integration journeys use (from today + 330 days) stay free.
// Then, as the seeded User alice@example.com: a few appointments on free slots of the week of
// today and of the next one, some with a note. In the second local calendar, as its Administrator
// (bruno@example.com): one type, "Sala", with its patterns, and one appointment of alice, who is
// a User of both, at a time she is free in the first: that time then shows in the first calendar
// as busy elsewhere. alice books for herself, so the server offers and accepts only what the
// current settings allow; no setting is changed. Each person's calendar is the one GET /me names.
//
// It only adds, and it can be run again: a type that exists by its name is kept, a pattern that
// would overlap one that is there is left out, and alice gets appointments in a calendar only
// while she has none to come in it. It refuses any address that is not on this machine. It prints
// what it created, never a token or a password. Appointments cannot be deleted through the API:
// a calendar as it was comes back only on a new local stack (the table is in memory), seeded
// again.
//
// The date arithmetic is shared/src/calendar/time.ts itself (Node runs it, stripping its
// types), so "today" and the weeks are those of the calendar's time zone, not the machine's.
import { readFile } from 'node:fs/promises';
import { addDays, localDateOf, localTimeOf, weekdayOf } from '../../shared/src/calendar/time.ts';

const API = process.env.SEED_API_URL ?? 'http://127.0.0.1:3000';
const COGNITO = process.env.SEED_COGNITO_URL ?? 'http://localhost:9229/';

function stop(message) {
  console.error(`seed: ${message}`);
  process.exit(1);
}

for (const address of [API, COGNITO]) {
  let host;
  try {
    host = new URL(address).hostname;
  } catch {
    stop(`"${address}" is not an address.`);
  }
  if (host !== 'localhost' && host !== '127.0.0.1') stop(`refused: ${address} is not on this machine. The seed is for the local stack only.`);
}

// The app client and the accounts that backend/scripts/local-seed.sh creates in cognito-local.
// Their passwords are the local stack's fixed ones, written in that script and in
// docs/COMMANDS.md section 3.
let clientId;
try {
  const env = JSON.parse(await readFile(new URL('../../backend/env.local.json', import.meta.url), 'utf8'));
  clientId = env.AuthorizerFunction.CLIENT_ID;
} catch {
  stop('cannot read the client id from backend/env.local.json. Start the local stack first: npm run local:up -w backend');
}
const PASSWORDS = { admin: 'Admin-Local-Pass-1!', bruno: 'Bruno-Local-Pass-1!', alice: 'Alice-Local-Pass-1!' };

// Signs in by e-mail address and returns the function that calls the API as that person. The
// token stays inside it.
async function signIn(name) {
  let answer;
  try {
    answer = await fetch(COGNITO, {
      method: 'POST',
      headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'AWSCognitoIdentityProviderService.InitiateAuth' },
      body: JSON.stringify({ AuthFlow: 'USER_PASSWORD_AUTH', ClientId: clientId, AuthParameters: { USERNAME: `${name}@example.com`, PASSWORD: PASSWORDS[name] } }),
    });
  } catch {
    throw new Error(`cognito-local is not reachable at ${COGNITO} (npm run local:up -w backend)`);
  }
  const token = (await answer.json().catch(() => ({}))).AuthenticationResult?.AccessToken;
  if (!token) throw new Error(`${name} could not sign in (HTTP ${answer.status}); npm run local:up -w backend restores the local passwords`);

  // One API call: the parsed answer, or an error with the status and the API's error code.
  return async function call(method, path, body) {
    let response;
    try {
      response = await fetch(API + path, {
        method,
        headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error(`the local API is not reachable at ${API} (npm run local:api -w backend)`);
    }
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status} ${json.error ?? ''} ${json.message ?? ''}`.trim());
    return json;
  };
}

// The calendar a seeded Administrator runs, as GET /me names it.
async function calendarOf(administrator, name) {
  const { calendars } = await administrator('GET', '/me');
  const own = calendars.find((calendar) => calendar.role === 'admin');
  if (!own) throw new Error(`${name} is the Administrator of no calendar; npm run local:up -w backend seeds the local calendars`);
  return own;
}

// The types named, each kept when the calendar has one of that name and created otherwise.
async function typesOf(administrator, base, names) {
  const { types } = await administrator('GET', `${base}/types`);
  const made = [];
  const byName = new Map();
  for (const name of names) {
    let type = types.find((candidate) => candidate.name === name);
    if (!type) {
      type = await administrator('POST', `${base}/types`, { name });
      made.push(name);
    }
    byName.set(name, type);
  }
  console.log(made.length > 0 ? `Created the type${made.length === 1 ? '' : 's'} ${made.map((name) => `"${name}"`).join(' and ')}.` : `The type${names.length === 1 ? '' : 's'} ${names.map((name) => `"${name}"`).join(' and ')} existed already.`);
  return byName;
}

// The weekly patterns given, valid for 60 days from today. One that overlaps a pattern already
// there, as every one does when the script is run again, is left out.
async function patternsOf(administrator, base, patterns, today, timeZone) {
  const validUntil = addDays(today, 60);
  let created = 0;
  for (const pattern of patterns) {
    try {
      await administrator('POST', `${base}/patterns`, { ...pattern, validFrom: today, validUntil });
      created++;
    } catch (error) {
      if (!error.message.includes('availability_overlap')) throw error;
    }
  }
  const left = created < patterns.length ? '; the others would overlap patterns that are there already' : '';
  console.log(`Created ${created} of ${patterns.length} weekly patterns, valid ${today} to ${validUntil} (${timeZone})${left}.`);
}

// Books for alice the slots wanted in the two weeks from `monday`, while she has no appointment to
// come in the calendar: [week, the n-th day of that week that has a free slot, the n-th slot of
// that day, the note]. A week with fewer days or a day with fewer slots gives fewer appointments,
// and so does a time at which she is busy in the other calendar.
async function book(alice, base, wanted, monday, timeZone, names) {
  const { appointments } = await alice('GET', `${base}/appointments?upcoming=true`);
  if (appointments.length > 0) {
    console.log(`alice has ${appointments.length} appointment${appointments.length === 1 ? '' : 's'} to come here already: none booked.`);
    return;
  }
  const calendar = await alice('GET', `${base}/view?from=${monday}&to=${addDays(monday, 13)}`);
  let booked = 0;
  for (const [week, day, nth, note] of wanted) {
    const days = calendar.days.slice(week * 7, week * 7 + 7).filter((candidate) => candidate.slots.length > 0);
    const slot = days[day]?.slots[nth];
    if (!slot) continue;
    const when = `${localDateOf(slot.start, timeZone)} ${localTimeOf(slot.start, timeZone)}`;
    try {
      await alice('POST', `${base}/appointments`, { start: slot.start, ...(note ? { note } : {}) });
      booked++;
      console.log(`Booked for alice: ${when}, ${names.get(slot.typeId)}${note ? `, note "${note}"` : ''}.`);
    } catch (error) {
      console.log(`Not booked (${when}): ${error.message}`);
    }
  }
  if (booked === 0) console.log('No appointment was booked: the current settings leave alice no free slot in these two weeks, or she could not book. The types and the patterns are there.');
}

// One calendar: its types and patterns as its Administrator, then alice's appointments. `patterns`
// makes the patterns from the types by name.
async function seed(administratorName, typeNames, patterns, wanted, alice) {
  const administrator = await signIn(administratorName);
  const { calendarId, name } = await calendarOf(administrator, administratorName);
  const base = `/calendars/${calendarId}`;
  console.log(`\n${name}, as ${administratorName}@example.com:`);
  // "Today" in the calendar's own time zone, which the settings name.
  const { timeZone } = await administrator('GET', `${base}/settings`);
  const today = localDateOf(new Date().toISOString(), timeZone);
  const types = await typesOf(administrator, base, typeNames);
  await patternsOf(administrator, base, patterns((typeName) => types.get(typeName).typeId), today, timeZone);
  const monday = addDays(today, 1 - weekdayOf(today));
  try {
    // Every type of the calendar by its identifier, to name the type of a slot booked: a calendar
    // that held types before has slots of them too.
    const all = (await administrator('GET', `${base}/types`)).types;
    await book(alice, base, wanted, monday, timeZone, new Map(all.map((type) => [type.typeId, type.name])));
  } catch (error) {
    console.log(`No appointment could be booked for alice: ${error.message}`);
  }
}

try {
  const alice = await signIn('alice');

  // The first calendar. Studio: Monday to Friday mornings. Piscina: Tuesday and Thursday
  // afternoons, Saturday morning.
  await seed(
    'admin',
    ['Studio', 'Piscina'],
    (typeId) => [
      ...[1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '09:00', end: '13:00', typeId: typeId('Studio') })),
      ...[2, 4].map((weekday) => ({ weekday, start: '15:00', end: '18:00', typeId: typeId('Piscina') })),
      { weekday: 6, start: '10:00', end: '12:00', typeId: typeId('Piscina') },
    ],
    [
      [0, 0, 0, 'First lesson'],
      [0, 1, 1, null],
      [1, 0, 2, 'Bring the forms'],
      [1, 2, 0, null],
      [1, 3, 1, 'Second lesson'],
    ],
    alice,
  );

  // The second calendar. Sala: Monday to Friday mornings, the hours of the first calendar's
  // Studio, and one appointment of alice in the next week, on a day and at a time the first
  // calendar leaves her free: there it shows as a time she is busy elsewhere.
  await seed(
    'bruno',
    ['Sala'],
    (typeId) => [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '09:00', end: '13:00', typeId: typeId('Sala') })),
    [[1, 1, 0, 'In the other calendar']],
    alice,
  );
} catch (error) {
  stop(error.message);
}
