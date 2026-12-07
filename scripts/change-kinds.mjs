// The kinds of change and the checks each needs (docs/TEST_LEVELS_PLAN.md section 3): one table,
// read by `npm run check` (scripts/check.mjs) before a commit. Data and functions alone: no file
// read, no command run.
//
// A change is the list of its files, each `{ path, symlink, scriptsOnly }`, with the path
// relative to the repository's root; `scriptsOnly` marks a `package.json` whose dependencies did
// not change (dependenciesChanged below), which is then of the kind `tooling`. A moved file is two paths, its old one and its new one: the diff is read
// with renames off, so a move can never hide where a file came from. A file in no row of the
// table, and any symbolic link, is of the kind `other`, which asks for every check.

// The kinds, each with what it holds in words, in the order the checks are printed.
export const KINDS = {
  documents: 'documents: never deployed, read by the lint for the references of the comments',
  tests: 'tests: never deployed',
  screen: 'a screen: its view, logic, words, markup or style',
  plumbing: 'the page\'s plumbing: the services, the shell, the bundle\'s entry, the page\'s scripts',
  shared: 'shared/: the code the API and the page both bundle',
  backend: 'the back end\'s code',
  template: 'a template or its settings: the resources, the permissions, the security headers',
  tooling: 'scripts and tooling: what checks, builds and deploys',
  dependencies: 'the dependencies',
  other: 'in no row of the table: every check',
};

// The rows, first match wins: a path's kind.
const ROWS = [
  ['tooling', /^frontend\/tests\/walk\/[^/]+\.mjs$/],
  // Claude Code's hooks are code that runs before the agent's commands: never a document. Its
  // rules, skills and agents are instructions in words: documents.
  ['tooling', /^\.claude\/hooks\//],
  ['documents', /^(docs|prompts|\.claude)\//],
  ['documents', /\.md$/],
  ['tests', /^(backend|frontend|shared)\/tests\//],
  ['plumbing', /^frontend\/src\/views\/shell\.ts$/],
  ['screen', /^frontend\/src\/(views|logic|texts)\//],
  ['screen', /^frontend\/(style\.css|index\.html)$/],
  ['plumbing', /^frontend\/src\//],
  ['plumbing', /^frontend\/scripts\//],
  ['shared', /^shared\/src\//],
  ['backend', /^backend\/src\//],
  ['template', /^(backend|frontend)\/(template\.yaml|samconfig\.toml)$/],
  ['dependencies', /(^|\/)package(-lock)?\.json$/],
  ['dependencies', /^\.nvmrc$/],
  ['tooling', /^(scripts|backend\/scripts|backend\/docker)\//],
  ['tooling', /^backend\/docker-compose\.yml$/],
  ['tooling', /(^|\/)(eslint\.config\.js|vitest\.config\.ts|tsconfig(\.[a-z]+)?\.json|\.editorconfig|\.gitignore)$/],
];

// The kind of one file of a change.
export function kindOf({ path, symlink, scriptsOnly }) {
  if (symlink) return 'other';
  if (scriptsOnly && /(^|\/)package\.json$/.test(path)) return 'tooling';
  return ROWS.find(([, pattern]) => pattern.test(path))?.[0] ?? 'other';
}

// The kinds of a change, each with the first of its files that is of it, in the order of KINDS.
export function kindsOf(changes) {
  const first = new Map();
  for (const change of changes) {
    const kind = kindOf(change);
    if (!first.has(kind)) first.set(kind, change.path);
  }
  return Object.keys(KINDS).filter((kind) => first.has(kind)).map((kind) => ({ kind, path: first.get(kind) }));
}

// The checks, in the order they run. `stack` names what must answer before the check starts:
// the local stack (`api`), the mailer's invoke too (`lambda`), the page (`page`).
export const CHECKS = {
  lint: { name: 'the repository\'s lint', command: ['npm', 'run', 'lint'], stack: [] },
  typecheck: { name: 'the typecheck of every package', command: ['npm', 'run', 'typecheck'], stack: [] },
  templates: { name: 'the lint of both templates', command: null, stack: [] },
  audit: { name: 'the audit of the dependencies', command: ['npm', 'run', 'audit', '-w', 'backend'], stack: [] },
  unit: { name: 'the unit tests of every package, with their coverage', command: ['npm', 'run', 'test:unit'], stack: [] },
  backendJourneys: { name: 'the back end\'s journeys', command: null, stack: ['api', 'lambda'] },
  frontendJourneys: { name: 'the front end\'s integration tests', command: null, stack: ['api', 'lambda'] },
  walk: { name: 'the walk the change asks for', command: null, stack: ['api', 'lambda', 'page'] },
};

const STATIC = ['lint', 'typecheck', 'unit'];
// What each kind asks for before a commit. `backendJourneys` and `frontendJourneys` are filled
// in by journeysOf: the files changed, or every file.
const ASKS = {
  documents: ['lint'],
  tests: [...STATIC, 'walk'],
  screen: [...STATIC, 'walk'],
  plumbing: [...STATIC, 'frontendJourneys', 'walk'],
  shared: [...STATIC, 'backendJourneys', 'walk'],
  backend: [...STATIC],
  template: [...STATIC, 'templates'],
  tooling: [...STATIC, 'walk'],
  dependencies: [...STATIC, 'audit', 'backendJourneys'],
  other: [...STATIC, 'templates', 'audit', 'backendJourneys', 'frontendJourneys', 'walk'],
};

// The journeys of one package a change asks for: `all`, a list of test files, or none (`[]`).
// A changed journey file asks for itself; a changed helper of the journeys (the set-up, the fake
// Claude's answers) for every file of its package.
function journeysOf(paths, folder) {
  const own = paths.filter((path) => path.startsWith(`${folder}/`));
  if (own.some((path) => !/^[^/]+\.test\.ts$/.test(path.slice(folder.length + 1)))) return 'all';
  return own;
}

// The checks a change asks for before a commit, in the order of CHECKS, each with the kind that
// asked for it first and, for the journeys, which files. `existing` says whether a path is in the
// working tree, so that a journey file deleted is not asked to run.
export function checksOf(changes, existing = () => true) {
  const kinds = kindsOf(changes);
  const wanted = new Map();
  for (const { kind } of kinds) for (const check of ASKS[kind]) if (!wanted.has(check)) wanted.set(check, kind);
  const paths = changes.map(({ path }) => path).filter(existing);
  const journeys = {
    backendJourneys: journeysOf(paths, 'backend/tests/integration'),
    frontendJourneys: journeysOf(paths, 'frontend/tests/integration'),
  };
  // The back end's local stack is a helper of every journey of both packages.
  if (paths.some((path) => /^backend\/(docker\/|docker-compose\.yml$)/.test(path))) {
    journeys.backendJourneys = 'all';
    journeys.frontendJourneys = 'all';
  }
  for (const name of ['backendJourneys', 'frontendJourneys']) {
    if (wanted.has(name)) journeys[name] = 'all';
    else if (journeys[name] === 'all' || journeys[name].length > 0) wanted.set(name, 'tests');
  }
  return Object.keys(CHECKS).filter((check) => wanted.has(check)).map((check) => ({
    check,
    kind: wanted.get(check),
    ...(check in journeys ? { files: journeys[check] } : {}),
  }));
}

// The files of `git diff --raw --no-renames`, one a line: `:<old mode> <new mode> <old> <new>
// <status>\t<path>`. A file whose new mode is 120000 is a symbolic link.
export function parseRaw(text) {
  return text.split('\n').filter((line) => line.startsWith(':')).map((line) => {
    const [meta, path] = line.split('\t');
    return { path, symlink: meta.split(' ')[1] === '120000' };
  });
}

// The fields of a package.json that install code: a change elsewhere (its scripts, its name)
// installs nothing.
const INSTALLING = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'overrides', 'workspaces', 'engines'];

// Whether a package.json's dependencies differ between two of its texts; `null` for a file that
// is not there, and a text that is not JSON counts as a change.
export function dependenciesChanged(before, after) {
  if (before === null || after === null) return true;
  try {
    const [a, b] = [JSON.parse(before), JSON.parse(after)];
    return INSTALLING.some((field) => JSON.stringify(a[field]) !== JSON.stringify(b[field]));
  } catch {
    return true;
  }
}

// The kinds that are never deployed: a stamp of a commit stays valid for a later commit whose
// change since it holds only these (docs/TEST_LEVELS_PLAN.md section 4.3).
export const NEVER_DEPLOYED = ['documents', 'tests'];

// The first file of a change that may be deployed, or null when none may.
export function firstDeployed(changes) {
  return changes.find((change) => !NEVER_DEPLOYED.includes(kindOf(change)))?.path ?? null;
}

// The kinds a release of the page by the fast lane may hold since the latest release `vX.Y.0`
// (docs/TEST_LEVELS_PLAN.md section 4.3): its proof is then the walk of the change. Anything else
// takes the full lane.
export const FAST_LANE = ['documents', 'tests', 'screen'];

// The lane of a release of the page: `{ lane: 'fast' }`, or `{ lane: 'full', path }` with the
// first file outside the fast lane.
export function pageLaneOf(changes) {
  const outside = changes.find((change) => !FAST_LANE.includes(kindOf(change)));
  return outside === undefined ? { lane: 'fast' } : { lane: 'full', path: outside.path };
}

const RELEASE = /^v(\d+)\.(\d+)\.0$/;
const byVersion = (a, b) => a[0] - b[0] || a[1] - b[1];

// The baseline among a list of tags: the highest `vX.Y.0` by version, each number compared as a
// number and not as text, or null. A patch tag `vX.Y.Z` with Z above 0, or a tag of another
// shape, is never one.
export function baselineOf(tags) {
  const releases = tags.map((tag) => [RELEASE.exec(tag), tag]).filter(([match]) => match !== null)
    .map(([match, tag]) => [Number(match[1]), Number(match[2]), tag]);
  return releases.sort(byVersion).at(-1)?.[2] ?? null;
}

// The next patch tag after a baseline `vX.Y.0`, above every `vX.Y.Z` the list holds.
export function nextPatchTag(tags, baseline) {
  const [, major, minor] = RELEASE.exec(baseline);
  const patch = new RegExp(`^v${major}\\.${minor}\\.(\\d+)$`);
  const highest = Math.max(0, ...tags.map((tag) => patch.exec(tag)?.[1]).filter((z) => z !== undefined).map(Number));
  return `v${major}.${minor}.${highest + 1}`;
}
