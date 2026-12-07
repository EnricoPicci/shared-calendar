// The table of the kinds of change and the checks each asks for before a commit
// (scripts/change-kinds.mjs, run by scripts/check.mjs as `npm run check`).

type Change = { path: string; symlink?: boolean; scriptsOnly?: boolean };
type Check = { check: string; kind: string; files?: string[] | 'all' };
type Module = {
  KINDS: Record<string, string>;
  kindOf: (change: Change) => string;
  kindsOf: (changes: Change[]) => { kind: string; path: string }[];
  checksOf: (changes: Change[], existing?: (path: string) => boolean) => Check[];
  parseRaw: (text: string) => { path: string; symlink: boolean }[];
  dependenciesChanged: (before: string | null, after: string | null) => boolean;
  firstDeployed: (changes: Change[]) => string | null;
  pageLaneOf: (changes: Change[]) => { lane: 'fast' } | { lane: 'full'; path: string };
  baselineOf: (tags: string[]) => string | null;
  nextPatchTag: (tags: string[], baseline: string) => string;
};
// A path held in a variable: the compiler does not look for types of a Node script.
const file = `${import.meta.dirname}/../../../../scripts/change-kinds.mjs`;
const { KINDS, kindOf, kindsOf, checksOf, parseRaw, dependenciesChanged, firstDeployed, pageLaneOf, baselineOf, nextPatchTag } = (await import(file)) as Module;

const names = (changes: Change[]) => checksOf(changes).map(({ check }) => check);

describe('the kind of a file', () => {
  it.each([
    ['docs/ARCHITECTURE.md', 'documents'],
    ['prompts/20-fast-feedback/fast-f01-review-test-levels.md', 'documents'],
    ['prompts/IMG_6361.PNG', 'documents'],
    ['CLAUDE.md', 'documents'],
    ['frontend/CLAUDE.md', 'documents'],
    ['frontend/tests/walk/README.md', 'documents'],
    ['.claude/rules/walk.md', 'documents'],
    ['.claude/agents/second-reader.md', 'documents'],
    ['.claude/skills/explain-journey/SKILL.md', 'documents'],
    ['backend/tests/unit/handlers/bookAppointment.test.ts', 'tests'],
    ['backend/tests/integration/fake-claude/answers.json', 'tests'],
    ['frontend/tests/unit/views/week.view.test.ts', 'tests'],
    ['frontend/tests/walk/3-2-week.walk.ts', 'tests'],
    ['frontend/tests/walk/support/look.ts', 'tests'],
    ['shared/tests/password.test.ts', 'tests'],
    ['frontend/src/views/week.view.ts', 'screen'],
    ['frontend/src/logic/week.model.ts', 'screen'],
    ['frontend/src/texts/texts.it.ts', 'screen'],
    ['frontend/style.css', 'screen'],
    ['frontend/index.html', 'screen'],
    ['frontend/src/views/shell.ts', 'plumbing'],
    ['frontend/src/services/session.store.ts', 'plumbing'],
    ['frontend/src/main.ts', 'plumbing'],
    ['frontend/scripts/deploy.sh', 'plumbing'],
    ['shared/src/api.ts', 'shared'],
    ['backend/src/handlers/bookAppointment.ts', 'backend'],
    ['backend/template.yaml', 'template'],
    ['frontend/template.yaml', 'template'],
    ['backend/samconfig.toml', 'template'],
    ['scripts/deploy-gate.sh', 'tooling'],
    ['backend/scripts/verify.sh', 'tooling'],
    ['backend/docker/fake-claude.mjs', 'tooling'],
    ['backend/docker-compose.yml', 'tooling'],
    ['frontend/tests/walk/run.mjs', 'tooling'],
    ['frontend/tests/walk/levels.mjs', 'tooling'],
    ['.claude/hooks/cloud-lock.mjs', 'tooling'],
    ['.claude/hooks/README.md', 'tooling'],
    ['eslint.config.js', 'tooling'],
    ['frontend/vitest.config.ts', 'tooling'],
    ['tsconfig.base.json', 'tooling'],
    ['.gitignore', 'tooling'],
    ['package.json', 'dependencies'],
    ['backend/package.json', 'dependencies'],
    ['package-lock.json', 'dependencies'],
    ['.nvmrc', 'dependencies'],
    ['LICENSE', 'other'],
    ['frontend/favicon.ico', 'other'],
  ])('%s is of the kind %s', (path, kind) => {
    expect(kindOf({ path })).toBe(kind);
    expect(KINDS[kind]).toBeDefined();
  });

  it('a package.json whose dependencies did not change is tooling; the lock never is', () => {
    expect(kindOf({ path: 'package.json', scriptsOnly: true })).toBe('tooling');
    expect(kindOf({ path: 'frontend/package.json', scriptsOnly: true })).toBe('tooling');
    expect(kindOf({ path: 'package-lock.json', scriptsOnly: true })).toBe('dependencies');
  });

  it('a symbolic link is of the kind other, wherever it is', () => {
    expect(kindOf({ path: 'frontend/src/views/x.ts', symlink: true })).toBe('other');
    expect(kindOf({ path: 'docs/x.md', symlink: true })).toBe('other');
  });
});

describe('the kinds of a change', () => {
  it('lists each kind once, with its first file, in the order of the table', () => {
    expect(kindsOf([
      { path: 'frontend/src/services/api.ts' },
      { path: 'docs/a.md' },
      { path: 'frontend/src/services/jwt.ts' },
      { path: 'frontend/style.css' },
    ])).toEqual([
      { kind: 'documents', path: 'docs/a.md' },
      { kind: 'screen', path: 'frontend/style.css' },
      { kind: 'plumbing', path: 'frontend/src/services/api.ts' },
    ]);
  });

  it('a file moved out of the services is both its paths: the old one keeps the change out of the screens', () => {
    expect(kindsOf([{ path: 'frontend/src/services/api.ts' }, { path: 'frontend/src/views/api.ts' }]).map(({ kind }) => kind))
      .toEqual(['screen', 'plumbing']);
  });
});

describe('the checks before a commit', () => {
  it('documents alone: the lint alone', () => {
    expect(checksOf([{ path: 'docs/RUNBOOK.md' }, { path: 'prompts/x/y.md' }])).toEqual([{ check: 'lint', kind: 'documents' }]);
  });

  it('a screen: the static checks, the unit tests and the walk', () => {
    expect(names([{ path: 'frontend/src/views/week.view.ts' }])).toEqual(['lint', 'typecheck', 'unit', 'walk']);
  });

  it('a service: the front end\'s integration tests too, every file', () => {
    expect(checksOf([{ path: 'frontend/src/services/me.service.ts' }]).find(({ check }) => check === 'frontendJourneys'))
      .toEqual({ check: 'frontendJourneys', kind: 'plumbing', files: 'all' });
  });

  it('shared/: the back end\'s journeys, every file, and the walk', () => {
    expect(names([{ path: 'shared/src/api.ts' }])).toEqual(['lint', 'typecheck', 'unit', 'backendJourneys', 'walk']);
  });

  it('the back end\'s code: the static checks and the unit tests; its journeys only those changed', () => {
    expect(names([{ path: 'backend/src/lib/gate.ts' }])).toEqual(['lint', 'typecheck', 'unit']);
    expect(checksOf([{ path: 'backend/src/lib/gate.ts' }, { path: 'backend/tests/integration/calendar.test.ts' }]))
      .toContainEqual({ check: 'backendJourneys', kind: 'tests', files: ['backend/tests/integration/calendar.test.ts'] });
  });

  it('a helper of the journeys asks for every journey of its package', () => {
    expect(checksOf([{ path: 'backend/tests/integration/fake-claude/answers.json' }]))
      .toContainEqual({ check: 'backendJourneys', kind: 'tests', files: 'all' });
    expect(checksOf([{ path: 'frontend/tests/integration/local.ts' }]))
      .toContainEqual({ check: 'frontendJourneys', kind: 'tests', files: 'all' });
  });

  it('the local stack asks for every journey of both packages', () => {
    const checks = checksOf([{ path: 'backend/docker/fake-mail.mjs' }]);
    expect(checks).toContainEqual({ check: 'backendJourneys', kind: 'tests', files: 'all' });
    expect(checks).toContainEqual({ check: 'frontendJourneys', kind: 'tests', files: 'all' });
  });

  it('a journey file deleted is not asked to run', () => {
    expect(names([{ path: 'backend/tests/integration/gone.test.ts' }])).toContain('backendJourneys');
    expect(checksOf([{ path: 'backend/tests/integration/gone.test.ts' }], () => false).map(({ check }) => check))
      .not.toContain('backendJourneys');
  });

  it('a template: the lint of both templates', () => {
    expect(names([{ path: 'backend/template.yaml' }])).toEqual(['lint', 'typecheck', 'templates', 'unit']);
  });

  it('the dependencies: the audit and the back end\'s journeys', () => {
    expect(names([{ path: 'package-lock.json' }])).toEqual(['lint', 'typecheck', 'audit', 'unit', 'backendJourneys']);
  });

  it('a file in no row asks for every check', () => {
    expect(names([{ path: 'LICENSE' }])).toEqual(['lint', 'typecheck', 'templates', 'audit', 'unit', 'backendJourneys', 'frontendJourneys', 'walk']);
  });

  it('each check is named by the first kind that asked for it', () => {
    expect(checksOf([{ path: 'docs/a.md' }, { path: 'frontend/style.css' }]).slice(0, 2))
      .toEqual([{ check: 'lint', kind: 'documents' }, { check: 'typecheck', kind: 'screen' }]);
  });
});

describe('whether a package.json changes its dependencies', () => {
  const base = { name: 'x', scripts: { lint: 'eslint .' }, devDependencies: { vitest: '^5.0.5' } };
  const text = (value: object) => JSON.stringify(value, null, 2);

  it('a script added or changed: no', () => {
    expect(dependenciesChanged(text(base), text({ ...base, scripts: { lint: 'eslint .', check: 'node scripts/check.mjs' } }))).toBe(false);
  });

  it.each(['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies', 'overrides', 'workspaces', 'engines'])('%s changed: yes', (field) => {
    expect(dependenciesChanged(text(base), text({ ...base, [field]: { vitest: '^6.0.0' } }))).toBe(true);
  });

  it('a file added or removed, or a text that is not JSON: yes', () => {
    expect(dependenciesChanged(null, text(base))).toBe(true);
    expect(dependenciesChanged(text(base), null)).toBe(true);
    expect(dependenciesChanged(text(base), '{ not json')).toBe(true);
  });
});

describe('whether a stamp outlives a change', () => {
  it('documents and tests deploy nothing', () => {
    expect(firstDeployed([])).toBeNull();
    expect(firstDeployed([{ path: 'docs/RUNBOOK.md' }, { path: 'backend/tests/integration/mail.test.ts' }, { path: 'prompts/x.PNG' }])).toBeNull();
  });

  it('anything else is deployed, or builds or checks what is: the first such file is named', () => {
    expect(firstDeployed([{ path: 'docs/a.md' }, { path: 'frontend/style.css' }, { path: 'backend/src/lib/access.ts' }])).toBe('frontend/style.css');
    expect(firstDeployed([{ path: 'frontend/tests/walk/run.mjs' }])).toBe('frontend/tests/walk/run.mjs');
    expect(firstDeployed([{ path: 'docs/a.md', symlink: true }])).toBe('docs/a.md');
  });
});

describe('the lane of a release of the page', () => {
  it('documents, tests and the screens\' files: the fast lane, an empty change too', () => {
    expect(pageLaneOf([])).toEqual({ lane: 'fast' });
    expect(pageLaneOf([
      { path: 'frontend/src/views/week.view.ts' }, { path: 'frontend/src/logic/week.model.ts' }, { path: 'frontend/src/texts/texts.it.ts' },
      { path: 'frontend/style.css' }, { path: 'frontend/index.html' }, { path: 'frontend/tests/walk/3-2-week.walk.ts' },
      { path: 'backend/tests/integration/calendar.test.ts' }, { path: 'docs/RUNBOOK.md' }, { path: 'prompts/x/y.md' },
    ])).toEqual({ lane: 'fast' });
  });

  it.each([
    'frontend/src/views/shell.ts', 'frontend/src/services/api.ts', 'frontend/src/main.ts', 'frontend/template.yaml',
    'frontend/scripts/deploy.sh', 'frontend/tests/walk/run.mjs', 'shared/src/api.ts', 'backend/src/lib/access.ts',
    'scripts/deploy-gate.sh', 'eslint.config.js', 'package-lock.json', 'LICENSE',
  ])('%s sends it through the full lane, named', (path) => {
    expect(pageLaneOf([{ path: 'frontend/style.css' }, { path }])).toEqual({ lane: 'full', path });
  });

  it('a symbolic link among the screens\' files sends it through the full lane', () => {
    expect(pageLaneOf([{ path: 'frontend/src/views/x.ts', symlink: true }])).toEqual({ lane: 'full', path: 'frontend/src/views/x.ts' });
  });
});

describe('the baseline and the patch tag', () => {
  it('the baseline is the highest vX.Y.0 by version; a patch tag or another shape never is', () => {
    expect(baselineOf(['v4.2.0', 'v4.10.0', 'v4.9.0', 'v4.10.3', 'whatsapp-study', 'v5.0.0-rc', 'v1.0.0'])).toBe('v4.10.0');
    expect(baselineOf(['v4.3.1', 'whatsapp-study'])).toBeNull();
    expect(baselineOf([])).toBeNull();
  });

  it('the next patch tag is above every patch of the baseline, and only of the baseline', () => {
    expect(nextPatchTag(['v4.3.0'], 'v4.3.0')).toBe('v4.3.1');
    expect(nextPatchTag(['v4.3.0', 'v4.3.1', 'v4.3.9', 'v4.3.10', 'v4.2.5', 'v4.30.7'], 'v4.3.0')).toBe('v4.3.11');
  });
});

describe('the diff git gives', () => {
  it('reads the path and whether the new file is a symbolic link', () => {
    expect(parseRaw([
      ':100644 100644 aaaaaaa bbbbbbb M\tfrontend/style.css',
      ':000000 120000 0000000 ccccccc A\tfrontend/src/views/link.ts',
      ':100644 000000 ddddddd 0000000 D\tfrontend/src/services/api.ts',
      '',
    ].join('\n'))).toEqual([
      { path: 'frontend/style.css', symlink: false },
      { path: 'frontend/src/views/link.ts', symlink: true },
      { path: 'frontend/src/services/api.ts', symlink: false },
    ]);
  });
});
