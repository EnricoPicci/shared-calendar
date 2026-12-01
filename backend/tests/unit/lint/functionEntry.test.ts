import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';

// The lint rule of the entry files (scripts/eslint-function-entry.mjs): the entry of a function
// that serves several routes imports the module that picks a handler by the route and the
// handlers of its own routes, nothing else.
// The rule is plain JavaScript outside the package: it is loaded by its address, with no types.
const RULE_FILE = new URL('../../../../scripts/eslint-function-entry.mjs', import.meta.url).href;
const { default: rule } = (await import(/* @vite-ignore */ RULE_FILE)) as { default: unknown };

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser as never, ecmaVersion: 2022, sourceType: 'module' } });
const OWN = [{ handlers: ['getMe', 'listCalendars'] }];

const entry = `
import { handler as getMe } from '../handlers/getMe';
import { handler as listCalendars } from '../handlers/listCalendars';
import { byRoute } from '../lib/routes';

export const handler = byRoute({
  'GET /me': getMe,
  'GET /calendars': listCalendars,
});`;

tester.run('function-entry', rule as never, {
  valid: [
    { name: 'an entry of its own handlers', code: entry, options: OWN },
    { name: 'an entry that imports nothing', code: `export const handler = async () => ({ statusCode: 204 });`, options: OWN },
  ],
  invalid: [
    {
      name: 'a handler of another function',
      code: `import { handler as getMe } from '../handlers/getMe';\nimport { handler as updateMe } from '../handlers/updateMe';\nexport const table = { getMe, updateMe };`,
      options: OWN,
      errors: [{ messageId: 'notOwn', data: { name: 'updateMe' } }],
    },
    {
      name: 'any handler, when the function has no list',
      code: `import { handler as getMe } from '../handlers/getMe';\nexport const table = { getMe };`,
      errors: [{ messageId: 'notOwn', data: { name: 'getMe' } }],
    },
    {
      name: 'a module of the assistant',
      code: `import { confirm } from '../assistant/confirm';\nexport const f = confirm;`,
      options: OWN,
      errors: [{ messageId: 'other', data: { from: '../assistant/confirm' } }],
    },
    {
      name: 'a module of src/lib other than routes',
      code: `import { byRoute } from '../lib/routes';\nimport { putMessage } from '../lib/db';\nexport const f = [byRoute, putMessage];`,
      options: OWN,
      errors: [{ messageId: 'other', data: { from: '../lib/db' } }],
    },
    {
      name: 'a package',
      code: `import { ulid } from 'ulid';\nexport const f = ulid;`,
      options: OWN,
      errors: [{ messageId: 'other', data: { from: 'ulid' } }],
    },
    {
      name: 'types only, from a package',
      code: `import type { Context } from 'aws-lambda';\nexport type C = Context;`,
      options: OWN,
      errors: [{ messageId: 'other', data: { from: 'aws-lambda' } }],
    },
    {
      name: 'a handler of its own under another spelling of its path',
      code: `import { handler as getMe } from '../handlers/../handlers/getMe.js';\nexport const f = getMe;`,
      options: OWN,
      errors: [{ messageId: 'other', data: { from: '../handlers/../handlers/getMe.js' } }],
    },
    {
      name: 'a dynamic import()',
      code: `export const handler = async (event) => (await import('../handlers/updateMe')).handler(event);`,
      options: OWN,
      errors: [{ messageId: 'indirect' }],
    },
    {
      name: 'a require',
      code: `const { handler: updateMe } = require('../handlers/updateMe');\nexport const f = updateMe;`,
      options: OWN,
      errors: [{ messageId: 'indirect' }],
    },
    {
      name: 'an import with require',
      code: `import updateMe = require('../handlers/updateMe');\nexport const f = updateMe;`,
      options: OWN,
      errors: [{ messageId: 'indirect' }],
    },
    {
      name: 'an export from another module',
      code: `export { handler } from '../handlers/updateMe';\nexport * from '../handlers/getMe';`,
      options: OWN,
      errors: [{ messageId: 'indirect' }, { messageId: 'indirect' }],
    },
  ],
});
