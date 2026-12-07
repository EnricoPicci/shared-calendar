import { readFileSync } from 'node:fs';

// The permissions of the two templates, held to the rules of the root CLAUDE.md ("Hard rules
// from the design") and docs/ARCHITECTURE.md section 7.1, row "Least privilege IAM": no wildcard
// in an action or a resource, but the log streams of a function's own log group and the
// parameters of the calendars' own Anthropic API keys (docs/CALENDAR_KEYS_ARCHITECTURE.md section
// 10.1: a calendar is data, so its parameter's name is not known to the template), which a role
// may hold for the three named actions of Parameter Store and no other; no
// `NotAction` or `NotResource`; one role of its own per function. `sam validate --lint` looks at
// none of this. The readers are tried on made-up cases first, then on the real files. The
// templates are read as text, in the layout they keep: two spaces a level, one key a line.

type Permission = { resource: string; key: string; value: string };
type Function = { resource: string; role: string | null; policies: boolean };

const indentOf = (line: string): number => line.length - line.trimStart().length;
const code = (text: string): string[] => text.split('\n').filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));

// The value of a key on its line, or the items of the list under it, each without its tag
// (`!Sub`, `!GetAtt`, …) and its quotes. A list written inline (`[a, b]`) is split at its commas.
function valuesAt(lines: string[], at: number): string[] {
  const line = lines[at]!;
  const clean = (value: string) => value.trim().replace(/^!\w+\s+/, '').replace(/^['"]|['"]$/g, '');
  const inline = line.slice(line.indexOf(':') + 1).trim();
  if (inline !== '') return inline.startsWith('[') ? inline.slice(1, -1).split(',').map(clean) : [clean(inline)];
  const values: string[] = [];
  for (let next = at + 1; next < lines.length && indentOf(lines[next]!) > indentOf(line); next += 1) {
    const item = /^\s*-\s+(.*)$/.exec(lines[next]!)?.[1];
    if (item !== undefined) values.push(clean(item));
  }
  return values;
}

// Every action and resource of a template's permissions, with the resource of the template that
// holds it: the keys Action, NotAction, Resource and NotResource, wherever they stand.
export function readPermissions(text: string): Permission[] {
  const lines = code(text);
  const found: Permission[] = [];
  let resource = '';
  lines.forEach((line, at) => {
    const name = /^ {2}([A-Za-z0-9]+):\s*$/.exec(line)?.[1];
    if (name !== undefined) resource = name;
    const key = /^\s*(?:-\s+)?(Action|NotAction|Resource|NotResource):/.exec(line)?.[1];
    if (key !== undefined) for (const value of valuesAt(lines, at)) found.push({ resource, key, value });
  });
  return found;
}

// The functions of a template, each with the role it names and whether it asks SAM for a role of
// its own making (`Policies:`).
export function readFunctions(text: string): Function[] {
  const lines = code(text);
  const found: Function[] = [];
  lines.forEach((line, at) => {
    const name = /^ {2}([A-Za-z0-9]+):\s*$/.exec(line)?.[1];
    if (name === undefined) return;
    const block: string[] = [];
    for (let next = at + 1; next < lines.length && indentOf(lines[next]!) > 2; next += 1) block.push(lines[next]!);
    if (!block.some((inner) => /^ {4}Type:\s*AWS::Serverless::Function\s*$/.test(inner))) return;
    const role = block.map((inner) => /^ {6}Role:\s*!GetAtt\s+([A-Za-z0-9]+)\.Arn\s*$/.exec(inner)?.[1]).find(Boolean) ?? null;
    found.push({ resource: name, role, policies: block.some((inner) => /^ {6}Policies:/.test(inner)) });
  });
  return found;
}

// The one resource with a wildcard beside the log streams: the parameters of the calendars' keys,
// written exactly so. A role that names it may hold these actions of Parameter Store and no other.
export const CALENDAR_KEYS = 'arn:${AWS::Partition}:ssm:${AWS::Region}:${AWS::AccountId}:parameter/${AWS::StackName}/calendar-anthropic-keys/*';
export const CALENDAR_KEY_ACTIONS = ['ssm:GetParameter', 'ssm:PutParameter', 'ssm:DeleteParameter'];

// What breaks the rules, one sentence a problem.
export function problems(permissions: Permission[], functions: Function[]): string[] {
  const found: string[] = [];
  const keyHolders = new Set(permissions.filter(({ key, value }) => key === 'Resource' && value === CALENDAR_KEYS).map(({ resource }) => resource));
  for (const { resource, key, value } of permissions) {
    if (key.startsWith('Not')) found.push(`${resource}: ${key} grants all but what it names`);
    else if (key === 'Action' && value.startsWith('ssm:') && keyHolders.has(resource) && !CALENDAR_KEY_ACTIONS.includes(value)) {
      found.push(`${resource}: the action ${value} beside the calendars' keys is not one of ${CALENDAR_KEY_ACTIONS.join(', ')}`);
    } else if (!value.includes('*')) continue;
    else if (key === 'Action') found.push(`${resource}: the action ${value} is a wildcard`);
    else if (/:log-group:\$\{[A-Za-z0-9]+LogGroup\}:log-stream:\*$/.test(value)) continue;
    else if (value === CALENDAR_KEYS) continue;
    else found.push(`${resource}: the resource ${value} is a wildcard`);
  }
  const roles = new Map<string, string>();
  for (const { resource, role, policies } of functions) {
    if (policies) found.push(`${resource}: Policies makes a role SAM writes, not one of the template`);
    if (role === null) { found.push(`${resource}: names no role of the template (Role: !GetAtt <name>.Arn)`); continue; }
    if (roles.has(role)) found.push(`${resource}: shares the role ${role} with ${roles.get(role)}`);
    roles.set(role, resource);
  }
  return found;
}

const TEMPLATE = `
Resources:
  # A shared policy.
  ReadPolicy:
    Type: AWS::IAM::ManagedPolicy
    Properties:
      PolicyDocument:
        Statement:
          - Effect: Allow
            Action:
              - dynamodb:GetItem
              - 'dynamodb:Query'
            Resource: !GetAtt Table.Arn
  OneFunction:
    Type: AWS::Serverless::Function
    Properties:
      Role: !GetAtt OneRole.Arn
  OneRole:
    Type: AWS::IAM::Role
    Properties:
      Policies:
        - PolicyName: write-own-logs
          PolicyDocument:
            Statement:
              - Effect: Allow
                Action: [logs:CreateLogStream, logs:PutLogEvents]
                Resource: !Sub arn:\${AWS::Partition}:logs:\${AWS::Region}:\${AWS::AccountId}:log-group:\${OneLogGroup}:log-stream:*
`;

describe('readPermissions', () => {
  it('reads an inline value, a list and an inline list, each with its resource, tags and quotes left out', () => {
    expect(readPermissions(TEMPLATE)).toEqual([
      { resource: 'ReadPolicy', key: 'Action', value: 'dynamodb:GetItem' },
      { resource: 'ReadPolicy', key: 'Action', value: 'dynamodb:Query' },
      { resource: 'ReadPolicy', key: 'Resource', value: 'Table.Arn' },
      { resource: 'OneRole', key: 'Action', value: 'logs:CreateLogStream' },
      { resource: 'OneRole', key: 'Action', value: 'logs:PutLogEvents' },
      { resource: 'OneRole', key: 'Resource', value: 'arn:${AWS::Partition}:logs:${AWS::Region}:${AWS::AccountId}:log-group:${OneLogGroup}:log-stream:*' },
    ]);
  });
});

describe('readFunctions', () => {
  it('gives each function the role it names, or none', () => {
    expect(readFunctions(TEMPLATE)).toEqual([{ resource: 'OneFunction', role: 'OneRole', policies: false }]);
    expect(readFunctions('Resources:\n  Two:\n    Type: AWS::Serverless::Function\n    Properties:\n      Policies:\n        - AWSLambdaBasicExecutionRole\n'))
      .toEqual([{ resource: 'Two', role: null, policies: true }]);
  });
});

describe('problems', () => {
  const allowed = (resource: string, key: string, value: string) => ({ resource, key, value });

  it('none for the made-up template', () => {
    expect(problems(readPermissions(TEMPLATE), readFunctions(TEMPLATE))).toEqual([]);
  });

  it('refuses a wildcard action, whole or of a service', () => {
    expect(problems([allowed('R', 'Action', '*'), allowed('R', 'Action', 'dynamodb:*'), allowed('R', 'Action', 'dynamodb:Get*')], []))
      .toEqual(['R: the action * is a wildcard', 'R: the action dynamodb:* is a wildcard', 'R: the action dynamodb:Get* is a wildcard']);
  });

  it('refuses a wildcard resource, but the streams of a function\'s own log group', () => {
    expect(problems([allowed('R', 'Resource', '*'), allowed('R', 'Resource', 'arn:aws:dynamodb:*:*:table/x')], []))
      .toEqual(['R: the resource * is a wildcard', 'R: the resource arn:aws:dynamodb:*:*:table/x is a wildcard']);
    expect(problems([allowed('R', 'Resource', 'arn:aws:logs:x:1:log-group:*')], [])).toHaveLength(1);
  });

  it('refuses every identity of the account, for the mailer as for any role', () => {
    const identity = 'arn:${AWS::Partition}:ses:${AWS::Region}:${AWS::AccountId}:identity/*';
    expect(problems([allowed('MailerRole', 'Resource', identity)], [])).toEqual([`MailerRole: the resource ${identity} is a wildcard`]);
    expect(problems([allowed('ReadRole', 'Resource', identity)], [])).toEqual([`ReadRole: the resource ${identity} is a wildcard`]);
  });

  it('allows the parameters of the calendars\' keys, for the three named actions of Parameter Store alone', () => {
    const named = CALENDAR_KEY_ACTIONS.map((action) => allowed('KeyRole', 'Action', action));
    expect(problems([...named, allowed('KeyRole', 'Action', 'dynamodb:GetItem'), allowed('KeyRole', 'Resource', CALENDAR_KEYS)], [])).toEqual([]);
    // The same actions on a parameter named whole, in a role that holds no calendar's key, are no matter of this rule.
    expect(problems([allowed('OtherRole', 'Action', 'ssm:GetParametersByPath'), allowed('OtherRole', 'Resource', 'arn:aws:ssm:x:1:parameter/stack/one')], [])).toEqual([]);
    expect(problems([allowed('KeyRole', 'Action', 'ssm:GetParametersByPath'), allowed('KeyRole', 'Action', 'ssm:*'), allowed('KeyRole', 'Resource', CALENDAR_KEYS)], [])).toEqual([
      'KeyRole: the action ssm:GetParametersByPath beside the calendars\' keys is not one of ssm:GetParameter, ssm:PutParameter, ssm:DeleteParameter',
      'KeyRole: the action ssm:* beside the calendars\' keys is not one of ssm:GetParameter, ssm:PutParameter, ssm:DeleteParameter',
    ]);
  });

  it('refuses anything wider than the calendars\' keys, or beside them', () => {
    const wider = [
      'arn:${AWS::Partition}:ssm:${AWS::Region}:${AWS::AccountId}:parameter/${AWS::StackName}/*',
      'arn:${AWS::Partition}:ssm:${AWS::Region}:${AWS::AccountId}:parameter/*',
      'arn:${AWS::Partition}:ssm:${AWS::Region}:${AWS::AccountId}:parameter/${AWS::StackName}/calendar-anthropic-keys*',
      'arn:${AWS::Partition}:ssm:*:${AWS::AccountId}:parameter/${AWS::StackName}/calendar-anthropic-keys/*',
      'arn:${AWS::Partition}:ssm:${AWS::Region}:${AWS::AccountId}:parameter/${AWS::StackName}/anthropic-api-key*',
    ];
    expect(problems(wider.map((value) => allowed('KeyRole', 'Resource', value)), [])).toEqual(wider.map((value) => `KeyRole: the resource ${value} is a wildcard`));
  });

  it('refuses NotAction and NotResource', () => {
    expect(problems([allowed('R', 'NotAction', 's3:DeleteObject'), allowed('R', 'NotResource', 'x')], [])).toHaveLength(2);
  });

  it('refuses a function with no role of the template, with Policies, or sharing a role', () => {
    expect(problems([], [
      { resource: 'A', role: 'ARole', policies: false },
      { resource: 'B', role: 'ARole', policies: false },
      { resource: 'C', role: null, policies: true },
    ])).toEqual([
      'B: shares the role ARole with A',
      'C: Policies makes a role SAM writes, not one of the template',
      'C: names no role of the template (Role: !GetAtt <name>.Arn)',
    ]);
  });
});

describe('the real templates', () => {
  const read = (path: string) => readFileSync(`${import.meta.dirname}/${path}`, 'utf8');
  const BACKEND = read('../../../template.yaml');
  const FRONTEND = read('../../../../frontend/template.yaml');

  it('the back end\'s: every permission and every function by the rules', () => {
    expect(readPermissions(BACKEND).length).toBeGreaterThan(50);
    expect(readFunctions(BACKEND).length).toBeGreaterThan(10);
    expect(problems(readPermissions(BACKEND), readFunctions(BACKEND))).toEqual([]);
  });

  it('the back end\'s: the calendars\' keys are held by the role of their three routes, to read alone by the two that ask Claude and, to delete alone, by the eraser\'s', () => {
    const permissions = readPermissions(BACKEND);
    const holders = permissions.filter(({ key, value }) => key === 'Resource' && value === CALENDAR_KEYS).map(({ resource }) => resource);
    expect(holders.sort()).toEqual(['AssistantKeyRole', 'AssistantRole', 'ConfirmProposalRole', 'EraserRole']);
    const ssmOf = (role: string) => permissions.filter(({ resource, key, value }) => resource === role && key === 'Action' && value.startsWith('ssm:')).map(({ value }) => value);
    expect(ssmOf('AssistantKeyRole').sort()).toEqual([...CALENDAR_KEY_ACTIONS].sort());
    expect(ssmOf('EraserRole')).toEqual(['ssm:DeleteParameter']);
    // The two functions that ask Claude read a key and can do nothing else to one: the same
    // action serves the platform's key, named whole.
    expect(new Set(ssmOf('AssistantRole'))).toEqual(new Set(['ssm:GetParameter']));
    expect(new Set(ssmOf('ConfirmProposalRole'))).toEqual(new Set(['ssm:GetParameter']));
  });

  // docs/CALENDAR_KEYS_ARCHITECTURE.md sections 6.4 and 10.2.
  it('the back end\'s: the function that reads free text can start the function of the failing key\'s mail and no other; that function starts the mailer alone', () => {
    const permissions = readPermissions(BACKEND);
    // What a role may start: the resources of its statements, since `lambda:InvokeFunction` is the one action a role holds on a function.
    const startedBy = (role: string) => permissions.filter(({ resource, key, value }) => resource === role && key === 'Resource' && /Function\.Arn$/.test(value)).map(({ value }) => value).sort();
    expect(startedBy('AssistantRole')).toEqual(['KeyAlertFunction.Arn']);
    expect(startedBy('ConfirmProposalRole')).toEqual(['KeyAlertFunction.Arn', 'MailerFunction.Arn']);
    expect(startedBy('KeyAlertRole')).toEqual(['MailerFunction.Arn']);
    // The function in between holds its log streams and that start, nothing else.
    expect(permissions.filter(({ resource, key }) => resource === 'KeyAlertRole' && key === 'Action').map(({ value }) => value).sort()).toEqual(['lambda:InvokeFunction', 'logs:CreateLogStream', 'logs:PutLogEvents', 'sts:AssumeRole']);
    // Nobody else starts it.
    expect(permissions.filter(({ key, value }) => key === 'Resource' && value === 'KeyAlertFunction.Arn').map(({ resource }) => resource).sort()).toEqual(['AssistantRole', 'ConfirmProposalRole']);
  });

  it('the page\'s: the bucket\'s policy names its four files', () => {
    expect(readPermissions(FRONTEND).filter(({ key }) => key === 'Resource')).toHaveLength(4);
    expect(problems(readPermissions(FRONTEND), readFunctions(FRONTEND))).toEqual([]);
  });
});
