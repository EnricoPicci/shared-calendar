// What the test of the routes (functionRoutes.test.ts) is made of: a reader of the template, a
// reader of an entry file, and the comparison of both with the list FUNCTION_ROUTES of
// eslint.config.js. All three are pure, text or values in and values out, so that the test can
// try them on small made-up cases before it trusts them with the real files. The template is read
// as text, in the layout SAM's own examples use and backend/template.yaml keeps: two spaces a level.

// A function of the template that serves at least one route of the API.
export type TemplateFunction = {
  // Its name among the template's resources, "GetMeFunction".
  resource: string;
  // The file esbuild starts from, "src/handlers/getMe.ts"; null when the function names none.
  entry: string | null;
  // Its routes, each as the method and the path: "GET /me".
  routes: string[];
};

// FUNCTION_ROUTES: for each function its routes, each with the name of its handler's file.
export type FunctionRoutes = Record<string, Record<string, string>>;

// The table of an entry file: for each route the name of the handler's file it calls, or null
// when the line names something the file does not import as a handler.
export type EntryTable = Record<string, string | null>;

const indentOf = (line: string): number => line.length - line.trimStart().length;

// The functions of a template that have an event of the HTTP API, in the order of the text.
// A resource starts at a name two spaces in and ends where the next one starts; inside it the
// events are the names eight spaces in under "Events:", and an event of the type HttpApi gives
// one route. Comments and empty lines are skipped wherever they stand.
export function readTemplate(text: string): TemplateFunction[] {
  const lines = text.split('\n').filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));
  const found: TemplateFunction[] = [];
  let at = 0;
  while (at < lines.length) {
    const name = /^ {2}([A-Za-z0-9]+):\s*$/.exec(lines[at]!)?.[1];
    at += 1;
    if (name === undefined) continue;
    const block: string[] = [];
    while (at < lines.length && indentOf(lines[at]!) > 2) {
      block.push(lines[at]!);
      at += 1;
    }
    if (!block.some((line) => /^ {4}Type: AWS::Serverless::Function\s*$/.test(line))) continue;

    let entry: string | null = null;
    const routes: string[] = [];
    for (let i = 0; i < block.length; i += 1) {
      if (/^ {8}EntryPoints:\s*$/.test(block[i]!)) entry = /^ {10}- (\S+)\s*$/.exec(block[i + 1] ?? '')?.[1] ?? null;
      if (!/^ {6}Events:\s*$/.test(block[i]!)) continue;
      // One event: its name eight spaces in, then its lines, deeper.
      let j = i + 1;
      while (j < block.length && indentOf(block[j]!) >= 8) {
        const event: string[] = [];
        j += 1;
        while (j < block.length && indentOf(block[j]!) > 8) {
          event.push(block[j]!);
          j += 1;
        }
        if (!event.some((line) => /^ {10}Type: HttpApi\s*$/.test(line))) continue;
        const method = event.map((line) => /^ {12}Method: (\S+)\s*$/.exec(line)?.[1]).find((value) => value !== undefined);
        const path = event.map((line) => /^ {12}Path: (\S+)\s*$/.exec(line)?.[1]).find((value) => value !== undefined);
        // An event with no method or no path would catch every request no other route takes.
        routes.push(method !== undefined && path !== undefined ? `${method.toUpperCase()} ${path}` : '$default');
      }
    }
    if (routes.length > 0) found.push({ resource: name, entry, routes });
  }
  return found;
}

// The table of an entry file, read from its text: the handlers it imports, each as
// `import { handler as getMe } from '../handlers/getMe'`, and the lines of its table, each as
// `'GET /me': getMe,` on a line of its own.
export function readEntry(text: string): EntryTable {
  const imported = new Map<string, string>();
  for (const match of text.matchAll(/import\s*\{\s*handler\s+as\s+(\w+)\s*\}\s*from\s*'\.\.\/handlers\/(\w+)'/g)) {
    imported.set(match[1]!, match[2]!);
  }
  const table: EntryTable = {};
  for (const match of text.matchAll(/^\s*'([^']+)'\s*:\s*(\w+)\s*,?\s*$/gm)) {
    table[match[1]!] = imported.get(match[2]!) ?? null;
  }
  return table;
}

export type Compared = {
  template: TemplateFunction[];
  map: FunctionRoutes;
  // The entry files found in backend/src/functions, by name without the extension.
  entries: Record<string, EntryTable>;
};

const entryOf = (name: string): string => `src/functions/${name}.ts`;

// Every way the template, the entry files and the list disagree, one sentence each; none when
// they agree. A function of the list with several routes is served from an entry file, one with
// a single route from its handler's file. The rules:
// - a route of the template is in the list, once, and a route of the list is in the template,
//   on one function; so a function of the template that serves a route is one of the list;
// - a function of several routes is one function of the template, whose entry is its entry
//   file, whose events are exactly its routes, and whose entry file's table has the same routes,
//   each with the handler the list names;
// - the route of a function of one route is alone on a function whose entry is its handler's
//   file;
// - an entry file belongs to a function of several routes.
export function compare({ template, map, entries }: Compared): string[] {
  const problems: string[] = [];
  const grouped = Object.keys(map).filter((name) => Object.keys(map[name]!).length > 1);

  const inMap = new Map<string, string[]>();
  for (const [name, routes] of Object.entries(map)) {
    for (const route of Object.keys(routes)) inMap.set(route, [...(inMap.get(route) ?? []), name]);
  }
  const inTemplate = new Map<string, TemplateFunction[]>();
  for (const fn of template) {
    for (const route of fn.routes) inTemplate.set(route, [...(inTemplate.get(route) ?? []), fn]);
  }

  for (const [route, names] of inMap) {
    if (names.length > 1) problems.push(`Route ${route} is in the list more than once: ${names.join(', ')}.`);
    if (!inTemplate.has(route)) problems.push(`Route ${route} of the list (${names.join(', ')}) has no event in the template.`);
  }
  for (const [route, fns] of inTemplate) {
    const resources = fns.map((fn) => fn.resource).join(', ');
    if (fns.length > 1) problems.push(`Route ${route} has more than one event in the template: ${resources}.`);
    if (!inMap.has(route)) problems.push(`Route ${route} of the template (${resources}) is in no function of the list.`);
  }

  for (const name of grouped) {
    const routes = map[name]!;
    const fns = template.filter((fn) => fn.entry === entryOf(name));
    if (fns.length !== 1) {
      problems.push(`The function ${name} of several routes must be one function of the template with the entry ${entryOf(name)}: ${fns.length} have it.`);
    } else {
      const fn = fns[0]!;
      for (const route of Object.keys(routes)) {
        if (!fn.routes.includes(route)) problems.push(`${fn.resource} has no event for route ${route} of ${name}.`);
      }
      for (const route of fn.routes) {
        if (!(route in routes)) problems.push(`${fn.resource} has an event for route ${route}, which is not a route of ${name}.`);
      }
    }
    const table = entries[name];
    if (table === undefined) {
      problems.push(`The function ${name} of several routes has no entry file backend/${entryOf(name)}.`);
      continue;
    }
    for (const [route, handler] of Object.entries(routes)) {
      if (!(route in table)) problems.push(`The entry of ${name} has no line for route ${route}.`);
      else if (table[route] !== handler) {
        problems.push(`The entry of ${name} answers route ${route} with ${table[route] ?? 'something it does not import as a handler'}: the list names ${handler}.`);
      }
    }
    for (const route of Object.keys(table)) {
      if (!(route in routes)) problems.push(`The entry of ${name} has a line for route ${route}, which is not a route of ${name}.`);
    }
  }

  for (const [name, routes] of Object.entries(map)) {
    if (grouped.includes(name)) continue;
    for (const [route, handler] of Object.entries(routes)) {
      const fns = inTemplate.get(route) ?? [];
      // A route with no event, or with several, is said above.
      if (fns.length !== 1) continue;
      const fn = fns[0]!;
      if (fn.routes.length > 1) problems.push(`Route ${route} shares ${fn.resource} with other routes, and ${name} is a function of one route.`);
      if (fn.entry !== `src/handlers/${handler}.ts`) {
        problems.push(`Route ${route} is served from ${fn.entry ?? 'no entry'} (${fn.resource}): the list names src/handlers/${handler}.ts.`);
      }
    }
  }

  for (const name of Object.keys(entries)) {
    if (!grouped.includes(name)) problems.push(`backend/${entryOf(name)} is the entry of no function of several routes.`);
  }

  return problems;
}
