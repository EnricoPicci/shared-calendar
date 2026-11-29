import { readFileSync } from 'node:fs';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';

// The lint rule of the gate (scripts/eslint-calendar-gate.mjs): a handler of a route that names a
// calendar calls resolveAccess before any function that touches a calendar
// (docs/MULTI_CALENDAR_ARCHITECTURE.md sections 8.1 and 12.1).
// The rule is plain JavaScript outside the package: it is loaded by its address, with no types.
const RULE_FILE = new URL('../../../../scripts/eslint-calendar-gate.mjs', import.meta.url).href;
const { default: rule } = (await import(/* @vite-ignore */ RULE_FILE)) as { default: unknown };

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser as never, ecmaVersion: 2022, sourceType: 'module' } });
const OPEN = [{ open: ['calendarConfig', 'mailConfig'] }];

const gatedHandler = `
import { resolveAccess } from '../lib/access';
import { calendarConfig, getSettings, ConcurrentUpdateError } from '../lib/calendarDb';
export const handler = async (event) => {
  calendarConfig();
  const access = await resolveAccess(event.pathParameters.calendarId, caller);
  if (!access) return notFound();
  try {
    return ok(await getSettings(access.calendar.calendarId));
  } catch (err) {
    if (err instanceof ConcurrentUpdateError) return busy();
    throw err;
  }
};`;

tester.run('calendar-gate', rule as never, {
  valid: [
    { name: 'the gate first, then the calendar', code: gatedHandler, options: OPEN },
    {
      name: 'a handler that touches no calendar needs no gate',
      code: `import { getClaims } from '../lib/auth';\nexport const handler = async (event) => getClaims(event);`,
    },
    {
      name: 'types and classes of the modules are not calls',
      code: `import type { CalendarConfig } from '../lib/calendarDb';\nimport { type Locked, ConcurrentUpdateError } from '../lib/calendarDb';\nexport const f = (e) => e instanceof ConcurrentUpdateError;`,
    },
    {
      name: 'a function named in "open" is called without the gate',
      code: `import { calendarConfig } from '../lib/calendarDb';\nexport const handler = async () => calendarConfig();`,
      options: OPEN,
    },
    {
      name: 'enterCalendar is the gate too, and the people of a calendar are read after it',
      code: `import { enterCalendar } from '../lib/access';\nimport { usersOfCalendar } from '../lib/calendarPeople';\nexport const handler = async (e) => { const entered = await enterCalendar(e.id, e.caller); return entered.ok && usersOfCalendar(e.id); };`,
    },
    {
      name: 'the mail table of a calendar, after the gate',
      code: `import { resolveAccess as gate } from '../lib/access.js';\nimport { getMailSettings } from '../lib/mailDb.js';\nexport const handler = async (e) => { const a = await gate(e.id, e.caller); return a && getMailSettings(a.calendar.calendarId); };`,
    },
  ],
  invalid: [
    {
      name: 'the calendar read with no gate at all',
      code: `import { getSettings } from '../lib/calendarDb';\nexport const handler = async (event) => getSettings(event.pathParameters.calendarId);`,
      errors: [{ messageId: 'noGate', data: { name: 'getSettings' } }],
    },
    {
      name: 'the people of a calendar read with no gate',
      code: `import { usersOfCalendar } from '../lib/calendarPeople';\nexport const handler = async (e) => usersOfCalendar(e.id);`,
      errors: [{ messageId: 'noGate', data: { name: 'usersOfCalendar' } }],
    },
    {
      name: 'the gate imported and never called',
      code: `import { resolveAccess } from '../lib/access';\nimport { listTypes } from '../lib/calendarDb';\nexport const handler = async (event) => listTypes(event.id);`,
      errors: [{ messageId: 'noGate', data: { name: 'listTypes' } }],
    },
    {
      name: 'the calendar read before the gate',
      code: `import { resolveAccess } from '../lib/access';\nimport { getSettings, listTypes } from '../lib/calendarDb';\nexport const handler = async (e) => { const s = await getSettings(e.id); const a = await resolveAccess(e.id, e.caller); return a && listTypes(e.id) && s; };`,
      errors: [{ messageId: 'late', data: { name: 'getSettings' } }],
    },
    {
      name: 'a function of the same name from another module is not the gate',
      code: `import { resolveAccess } from '../lib/somethingElse';\nimport { getMailSettings } from '../lib/mailDb';\nexport const handler = async (e) => { await resolveAccess(e.id); return getMailSettings(e.id); };`,
      errors: [{ messageId: 'noGate', data: { name: 'getMailSettings' } }],
    },
    {
      name: 'without "open", the configuration needs the gate too',
      code: `import { calendarConfig } from '../lib/calendarDb';\nexport const handler = async () => calendarConfig();`,
      errors: [{ messageId: 'noGate', data: { name: 'calendarConfig' } }],
    },
    {
      name: 'the interim calendar is not imported',
      code: `import { resolveAccess } from '../lib/access';\nimport { INTERIM_CALENDAR_ID } from '../lib/interimCalendar';\nimport { getSettings } from '../lib/calendarDb';\nexport const handler = async (e) => { await resolveAccess(e.id, e.caller); return getSettings(INTERIM_CALENDAR_ID); };`,
      errors: [{ messageId: 'interim' }],
    },
  ],
});

// The list the rule is switched on for (eslint.config.js) against the routes of the template: the
// handler of every route whose path names a calendar is in the list, and nothing else is. The
// routes under /me that name a calendar, a person's answer to an invitation and their leaving,
// ask no gate: they act only on the caller's own link
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 9.2).
describe('the handlers the rule is switched on for', () => {
  it('are the handlers of every route of the template under /calendars/{calendarId}', async () => {
    const root = new URL('../../../../', import.meta.url);
    const { GATED_HANDLERS } = (await import(/* @vite-ignore */ new URL('eslint.config.js', root).href)) as { GATED_HANDLERS: string[] };
    const template = readFileSync(new URL('backend/template.yaml', root), 'utf8');
    const named: string[] = [];
    // A function's block runs from its "Handler:" to the next one; its route is the "Path:" inside.
    for (const block of template.split(/\n {6}Handler: /).slice(1)) {
      const handler = block.slice(0, block.indexOf('.handler'));
      const path = /\n {12}Path: (\S+)/.exec(block)?.[1];
      if (path?.startsWith('/calendars/{calendarId}')) named.push(`backend/src/handlers/${handler}.ts`);
    }
    expect(named.length).toBeGreaterThan(20);
    expect([...GATED_HANDLERS].sort()).toEqual(named.sort());
    // No route names a calendar anywhere else in its path but those of a person's own link.
    const others = [...template.matchAll(/\n {12}Path: (\S+)/g)].map((m) => m[1]!).filter((p) => p.includes('{calendarId}') && !p.startsWith('/calendars/{calendarId}'));
    expect(others.sort()).toEqual(['/me/calendars/{calendarId}', '/me/invitations/{calendarId}/accept', '/me/invitations/{calendarId}/decline']);
  });
});
