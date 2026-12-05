// npm run seed:local -w frontend: gives the LOCAL calendars a week to look at, through the local
// API (cognito-local on 9229, the API on 3000: npm run local:up -w backend, then
// npm run local:api -w backend).
//
// In the first local calendar, as its seeded Administrator (admin@example.com): two availability
// types, "Studio" and "Piscina", and a few weekly patterns of each, valid for 60 days from today,
// so that the dates the front end's integration journeys use (from today + 330 days) stay free.
// Then, as the seeded User alice@example.com: five appointments at fixed times of next week, the
// week after the one of today, some with a note. Next week is wholly to come whatever the day
// and the hour, so the seed leaves the same appointments on every day; the week of today, late
// in the week, has too few slots left. In the second local calendar, as its Administrator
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
// SEED_TODAY=YYYY-MM-DD makes the seed take that date as today, to try it as on another day of
// the week: a date not earlier than the real today, since the server keeps its own clock and
// would refuse a slot already past.
import { readFile } from 'node:fs/promises';
import { addDays, localDateOf, localTimeOf, weekdayOf } from '../../shared/src/calendar/time.ts';

const API = process.env.SEED_API_URL ?? 'http://127.0.0.1:3000';
const COGNITO = process.env.SEED_COGNITO_URL ?? 'http://localhost:9229/';
const SEED_TODAY = process.env.SEED_TODAY;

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
if (SEED_TODAY !== undefined && !/^\d{4}-\d\d-\d\d$/.test(SEED_TODAY)) stop(`SEED_TODAY "${SEED_TODAY}" is not a date written YYYY-MM-DD.`);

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

// Books for alice the times wanted in next week, from `nextMonday`, while she has no appointment
// to come in the calendar: [the day of the week, 0 for Monday, the slot's start, the note]. A time
// the calendar does not offer her is reported and left out, and the walk's reset then finds the
// state is not the one it needs.
async function book(alice, base, wanted, nextMonday, timeZone, names) {
  const { appointments } = await alice('GET', `${base}/appointments?upcoming=true`);
  if (appointments.length > 0) {
    console.log(`alice has ${appointments.length} appointment${appointments.length === 1 ? '' : 's'} to come here already: none booked.`);
    return;
  }
  const calendar = await alice('GET', `${base}/view?from=${nextMonday}&to=${addDays(nextMonday, 6)}`);
  const slots = calendar.days.flatMap((day) => day.slots);
  for (const [weekday, time, note] of wanted) {
    const date = addDays(nextMonday, weekday);
    const when = `${date} ${time}`;
    const slot = slots.find((candidate) => localDateOf(candidate.start, timeZone) === date && localTimeOf(candidate.start, timeZone) === time);
    if (!slot) {
      console.log(`Not booked (${when}): no free slot there for alice.`);
      continue;
    }
    try {
      await alice('POST', `${base}/appointments`, { start: slot.start, ...(note ? { note } : {}) });
      console.log(`Booked for alice: ${when}, ${names.get(slot.typeId)}${note ? `, note "${note}"` : ''}.`);
    } catch (error) {
      console.log(`Not booked (${when}): ${error.message}`);
    }
  }
}

// One calendar: its types and patterns as its Administrator, then alice's appointments. `patterns`
// makes the patterns from the types by name.
async function seed(administratorName, typeNames, patterns, wanted, alice) {
  const administrator = await signIn(administratorName);
  const { calendarId, name } = await calendarOf(administrator, administratorName);
  const base = `/calendars/${calendarId}`;
  console.log(`\n${name}, as ${administratorName}@example.com:`);
  // "Today" in the calendar's own time zone, which the settings name, or the date SEED_TODAY gives.
  const { timeZone } = await administrator('GET', `${base}/settings`);
  const realToday = localDateOf(new Date().toISOString(), timeZone);
  if (SEED_TODAY !== undefined && SEED_TODAY < realToday) throw new Error(`SEED_TODAY ${SEED_TODAY} is before today, ${realToday}: its next week could be past.`);
  const today = SEED_TODAY ?? realToday;
  const types = await typesOf(administrator, base, typeNames);
  await patternsOf(administrator, base, patterns((typeName) => types.get(typeName).typeId), today, timeZone);
  const nextMonday = addDays(today, 8 - weekdayOf(today));
  try {
    // Every type of the calendar by its identifier, to name the type of a slot booked: a calendar
    // that held types before has slots of them too.
    const all = (await administrator('GET', `${base}/types`)).types;
    await book(alice, base, wanted, nextMonday, timeZone, new Map(all.map((type) => [type.typeId, type.name])));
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
    // alice's five, all in Studio's hours, at times the walk's files leave alone
    // (docs/FRONTEND_WALK.md section 1).
    [
      [0, '11:00', 'Bring the forms'],
      [1, '12:00', null],
      [2, '09:00', null],
      [3, '10:00', 'Second lesson'],
      [4, '09:00', 'First lesson'],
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
    [[1, '09:00', 'In the other calendar']],
    alice,
  );
} catch (error) {
  stop(error.message);
}
