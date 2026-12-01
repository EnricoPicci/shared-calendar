import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { compare, readEntry, readTemplate, type Compared, type FunctionRoutes } from './functionRoutes';

// The test of the routes: every route of backend/template.yaml is tied to its function, to that
// function's entry file and to the handler that answers it, through the one written list
// FUNCTION_ROUTES of eslint.config.js. The reader and the comparison are tried on made-up cases
// first, then run on the real files, which must give no problem.

const ONE_FUNCTION = `
Resources:
  # The caller's own account.
  GetMeFunction:
    Type: AWS::Serverless::Function
    Properties:
      Handler: getMe.handler
      Events:
        GetMe:
          Type: HttpApi
          Properties:
            ApiId: !Ref HttpApi
            Method: GET
            Path: /me
    Metadata:
      BuildMethod: esbuild
      BuildProperties:
        Minify: true
        EntryPoints:
          - src/handlers/getMe.ts

  GetMeLogGroup:
    Type: AWS::Logs::LogGroup
    Properties:
      LogGroupName: !Sub /aws/lambda/\${AWS::StackName}-getMe
`;

describe('readTemplate', () => {
  it('gives a function its entry file and its one route', () => {
    expect(readTemplate(ONE_FUNCTION)).toEqual([{ resource: 'GetMeFunction', entry: 'src/handlers/getMe.ts', routes: ['GET /me'] }]);
  });

  it('gives a function of several events all its routes, with comments and empty lines between', () => {
    const text = `
Resources:
  ReadFunction:
    Type: AWS::Serverless::Function
    Properties:
      Handler: read.handler
      Events:
        # The caller's own account.
        GetMe:
          Type: HttpApi
          Properties:
            ApiId: !Ref HttpApi
            # The method, then the path.
            Method: get
            Path: /me

        ListCalendars:
          Type: HttpApi
          Properties:
            Path: /calendars
            Method: GET
            ApiId: !Ref HttpApi
        GetCalendar:
          Type: HttpApi
          Properties:
            ApiId: !Ref HttpApi
            Method: GET
            Path: /calendars/{calendarId}/view
    Metadata:
      BuildProperties:
        EntryPoints:
          # The one file esbuild starts from.
          - src/functions/read.ts
`;
    expect(readTemplate(text)).toEqual([
      { resource: 'ReadFunction', entry: 'src/functions/read.ts', routes: ['GET /me', 'GET /calendars', 'GET /calendars/{calendarId}/view'] },
    ]);
  });

  it('leaves out a function with no event of the API, and what is not a function', () => {
    const text = `
Parameters:
  MailStage:
    Type: String
Resources:
  MailerFunction:
    Type: AWS::Serverless::Function
    Properties:
      Handler: mailer.handler
    Metadata:
      BuildProperties:
        EntryPoints:
          - src/handlers/mailer.ts
  DailyStarterFunction:
    Type: AWS::Serverless::Function
    Properties:
      Handler: dailyStarter.handler
      Events:
        EveryHour:
          Type: ScheduleV2
          Properties:
            ScheduleExpression: rate(1 hour)
  HttpApi:
    Type: AWS::Serverless::HttpApi
    Properties:
      Method: GET
      Path: /not-a-route
Outputs:
  ApiUrl:
    Value: !Sub https://\${HttpApi}.execute-api.\${AWS::Region}.amazonaws.com
`;
    expect(readTemplate(text)).toEqual([]);
  });

  it('reads a function under a condition, and several functions in the order of the text', () => {
    const text = `${ONE_FUNCTION}
  SendCalendarMailFunction:
    Type: AWS::Serverless::Function
    Condition: MailOn
    Properties:
      Handler: sendCalendarMail.handler
      Events:
        SendCalendarMail:
          Type: HttpApi
          Properties:
            ApiId: !Ref HttpApi
            Method: POST
            Path: /calendars/{calendarId}/mail
        Nightly:
          Type: ScheduleV2
          Properties:
            ScheduleExpression: rate(1 day)
    Metadata:
      BuildProperties:
        EntryPoints:
          - src/handlers/sendCalendarMail.ts
`;
    expect(readTemplate(text)).toEqual([
      { resource: 'GetMeFunction', entry: 'src/handlers/getMe.ts', routes: ['GET /me'] },
      { resource: 'SendCalendarMailFunction', entry: 'src/handlers/sendCalendarMail.ts', routes: ['POST /calendars/{calendarId}/mail'] },
    ]);
  });

  it('names a function that has a route and no entry file, and an event that catches every request', () => {
    const text = `
Resources:
  LooseFunction:
    Type: AWS::Serverless::Function
    Properties:
      Events:
        Everything:
          Type: HttpApi
          Properties:
            ApiId: !Ref HttpApi
`;
    expect(readTemplate(text)).toEqual([{ resource: 'LooseFunction', entry: null, routes: ['$default'] }]);
  });
});

describe('readEntry', () => {
  it('gives each route of the table the handler file its line names', () => {
    const text = `
import { handler as getMe } from '../handlers/getMe';
import { handler as calendars } from '../handlers/listCalendars';
import { byRoute } from '../lib/routes';

// The reads.
export const handler = byRoute({
  'GET /me': getMe,
  'GET /calendars': calendars,
  'GET /calendars/{calendarId}/view': getCalendar
});`;
    expect(readEntry(text)).toEqual({ 'GET /me': 'getMe', 'GET /calendars': 'listCalendars', 'GET /calendars/{calendarId}/view': null });
  });

  it('gives an empty table for a file with none', () => {
    expect(readEntry(`export const handler = async () => ({ statusCode: 204 });`)).toEqual({});
  });
});

describe('compare', () => {
  // read has several routes, me one.
  const MAP: FunctionRoutes = {
    read: { 'GET /me': 'getMe', 'GET /calendars': 'listCalendars' },
    me: { 'PUT /me': 'updateMe' },
  };
  const alone = (resource: string, handler: string, route: string) => ({ resource, entry: `src/handlers/${handler}.ts`, routes: [route] });
  // The two routes of read on one function with its entry file, the route of me on its own.
  const AGREED: Compared = {
    template: [{ resource: 'ReadFunction', entry: 'src/functions/read.ts', routes: ['GET /me', 'GET /calendars'] }, alone('UpdateMeFunction', 'updateMe', 'PUT /me')],
    map: MAP,
    entries: { read: { 'GET /me': 'getMe', 'GET /calendars': 'listCalendars' } },
  };
  const READ = AGREED.template[0]!;
  const UPDATE_ME = AGREED.template[1]!;

  it('finds no problem when a function of several routes has its entry and a function of one route its handler', () => {
    expect(compare(AGREED)).toEqual([]);
  });

  it('a route of the template that is in no function of the list', () => {
    const template = [...AGREED.template, alone('NewFunction', 'newThing', 'POST /new')];
    expect(compare({ ...AGREED, template })).toEqual(['Route POST /new of the template (NewFunction) is in no function of the list.']);
  });

  it('a route of the list with no event in the template', () => {
    expect(compare({ ...AGREED, template: [READ] })).toEqual(['Route PUT /me of the list (me) has no event in the template.']);
  });

  it('a route on two functions of the template', () => {
    const template = [...AGREED.template, alone('SecondUpdateMeFunction', 'updateMe', 'PUT /me')];
    expect(compare({ ...AGREED, template })).toEqual(['Route PUT /me has more than one event in the template: UpdateMeFunction, SecondUpdateMeFunction.']);
  });

  it('a route in two functions of the list', () => {
    const map = { ...MAP, other: { 'PUT /me': 'updateMe' } };
    expect(compare({ ...AGREED, map })).toEqual(['Route PUT /me is in the list more than once: me, other.']);
  });

  it('the route of a function of one route served from another file than its handler\'s, or from none', () => {
    expect(compare({ ...AGREED, template: [READ, alone('UpdateMeFunction', 'getMe', 'PUT /me')] })).toEqual([
      'Route PUT /me is served from src/handlers/getMe.ts (UpdateMeFunction): the list names src/handlers/updateMe.ts.',
    ]);
    expect(compare({ ...AGREED, template: [READ, { ...UPDATE_ME, entry: null }] })).toEqual([
      'Route PUT /me is served from no entry (UpdateMeFunction): the list names src/handlers/updateMe.ts.',
    ]);
  });

  it('the routes of a function of several routes each on a function of its own', () => {
    const template = [alone('GetMeFunction', 'getMe', 'GET /me'), alone('ListCalendarsFunction', 'listCalendars', 'GET /calendars'), UPDATE_ME];
    expect(compare({ ...AGREED, template, entries: {} })).toEqual([
      'The function read of several routes must be one function of the template with the entry src/functions/read.ts: 0 have it.',
      'The function read of several routes has no entry file backend/src/functions/read.ts.',
    ]);
  });

  it('a function of several routes whose events are not exactly its routes', () => {
    const template = [{ ...READ, routes: ['GET /me', 'PUT /me'] }, alone('ListCalendarsFunction', 'listCalendars', 'GET /calendars')];
    expect(compare({ ...AGREED, template })).toEqual([
      'ReadFunction has no event for route GET /calendars of read.',
      'ReadFunction has an event for route PUT /me, which is not a route of read.',
      'Route PUT /me shares ReadFunction with other routes, and me is a function of one route.',
      'Route PUT /me is served from src/functions/read.ts (ReadFunction): the list names src/handlers/updateMe.ts.',
    ]);
  });

  it('a function of several routes with no entry file', () => {
    expect(compare({ ...AGREED, entries: {} })).toEqual(['The function read of several routes has no entry file backend/src/functions/read.ts.']);
  });

  it('an entry whose table names another handler, or nothing it imports', () => {
    expect(compare({ ...AGREED, entries: { read: { 'GET /me': 'updateMe', 'GET /calendars': null } } })).toEqual([
      'The entry of read answers route GET /me with updateMe: the list names getMe.',
      'The entry of read answers route GET /calendars with something it does not import as a handler: the list names listCalendars.',
    ]);
  });

  it('an entry whose table lacks a route, or holds one that is not its function\'s', () => {
    expect(compare({ ...AGREED, entries: { read: { 'GET /me': 'getMe', 'PUT /me': 'updateMe' } } })).toEqual([
      'The entry of read has no line for route GET /calendars.',
      'The entry of read has a line for route PUT /me, which is not a route of read.',
    ]);
  });

  it('an entry file of a function of one route, or of no function', () => {
    expect(compare({ ...AGREED, entries: { ...AGREED.entries, me: {}, write: {} } })).toEqual([
      'backend/src/functions/me.ts is the entry of no function of several routes.',
      'backend/src/functions/write.ts is the entry of no function of several routes.',
    ]);
  });
});

describe('the template, the entry files and the list', () => {
  it('agree: every route has its function, its entry and its handler', async () => {
    const root = new URL('../../../../', import.meta.url);
    const { FUNCTION_ROUTES } = (await import(/* @vite-ignore */ new URL('eslint.config.js', root).href)) as { FUNCTION_ROUTES: FunctionRoutes };
    const template = readTemplate(readFileSync(new URL('backend/template.yaml', root), 'utf8'));
    const folder = new URL('backend/src/functions/', root);
    const entries: Compared['entries'] = {};
    for (const file of existsSync(folder) ? readdirSync(folder) : []) {
      entries[file.replace(/\.ts$/, '')] = readEntry(readFileSync(new URL(file, folder), 'utf8'));
    }

    // The reader found the API: a reader that found nothing would agree with an empty list.
    const routes = template.flatMap((fn) => fn.routes);
    expect(routes.length).toBeGreaterThan(40);
    expect(routes.length).toBe(Object.values(FUNCTION_ROUTES).reduce((count, of) => count + Object.keys(of).length, 0));
    expect((readFileSync(new URL('backend/template.yaml', root), 'utf8').match(/^\s+Type: HttpApi\s*$/gm) ?? []).length).toBe(routes.length);

    expect(compare({ template, map: FUNCTION_ROUTES, entries })).toEqual([]);

    // Every handler the list names is a file.
    for (const handler of Object.values(FUNCTION_ROUTES).flatMap((of) => Object.values(of))) {
      expect(existsSync(new URL(`backend/src/handlers/${handler}.ts`, root)), handler).toBe(true);
    }
  });
});
