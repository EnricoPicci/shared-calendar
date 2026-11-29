import { isSuperuser } from '../../../../src/lib/access';
import { getClaims } from '../../../../src/lib/auth';
import { toolEvent, type ToolCaller } from '../../../../src/assistant/tools/event';
import recorded from './recorded/sam-local-events.json';

// The events in `recorded/sam-local-events.json` are what `sam local start-api` gave a function
// behind an HTTP API with a Lambda authorizer (simple responses, payload format 2.0), for
// two routes with the paths /calendar?from=…&to=… and /calendar/settings, as the template named
// them when the events were recorded, with the authorizer answering alice,
// a person in no group. The event the assistant builds is compared with them where a handler reads it.

const NOW = '2026-11-21T14:05:00.000Z';
const ALICE: ToolCaller = { sub: 'sub-alice', role: 'user', superuser: false, requestId: recorded.withQuery.requestContext.requestId };
const QUERY = { from: '2026-11-23', to: '2026-11-29' };

// Test names: section numbers are those of docs/CONVERSATIONAL_ARCHITECTURE.md.
describe('toolEvent (8.1)', () => {
  it('builds, for a route with a query string, what API Gateway builds: every field a handler reads', () => {
    const real = recorded.withQuery;
    const built = toolEvent({ routeKey: 'GET /calendar', path: '/calendar', query: QUERY }, ALICE, NOW);

    expect(built.version).toBe(real.version);
    expect(built.routeKey).toBe(real.routeKey);
    expect(built.rawPath).toBe(real.rawPath);
    expect(built.rawQueryString).toBe(real.rawQueryString);
    expect(built.queryStringParameters).toEqual(real.queryStringParameters);
    expect(built.pathParameters).toEqual(real.pathParameters);
    expect(built.isBase64Encoded).toBe(real.isBase64Encoded);
    expect(built.requestContext.requestId).toBe(real.requestContext.requestId);
    expect(built.requestContext.routeKey).toBe(real.requestContext.routeKey);
    expect(built.requestContext.stage).toBe(real.requestContext.stage);
    expect(built.requestContext.http.method).toBe(real.requestContext.http.method);
    expect(built.requestContext.http.path).toBe(real.requestContext.http.path);
    // The identity, exactly as the authorizer attaches it: `groups` is a JSON text.
    expect((built.requestContext as unknown as typeof real.requestContext).authorizer).toEqual(real.requestContext.authorizer);
  });

  it('has no field API Gateway does not have, at the top and in the request context', () => {
    const real = recorded.withQuery;
    const built = toolEvent({ routeKey: 'GET /calendar', path: '/calendar', query: QUERY }, ALICE, NOW);
    for (const key of Object.keys(built)) expect(Object.keys(real)).toContain(key);
    for (const key of Object.keys(built.requestContext)) expect(Object.keys(real.requestContext)).toContain(key);
  });

  it('leaves the query out when there is none, as API Gateway does', () => {
    const real = recorded.withoutQuery;
    expect(real).not.toHaveProperty('queryStringParameters');
    for (const query of [undefined, {}]) {
      const built = toolEvent({ routeKey: 'GET /calendar/settings', path: '/calendar/settings', query }, ALICE, NOW);
      expect(built).not.toHaveProperty('queryStringParameters');
      expect(built.rawQueryString).toBe(real.rawQueryString);
      expect(built.routeKey).toBe(real.routeKey);
      expect(built.rawPath).toBe(real.rawPath);
    }
  });

  it("gives the handlers' own reading of the caller the same answer as the recorded event", () => {
    const built = toolEvent({ routeKey: 'GET /calendar', path: '/calendar', query: QUERY }, ALICE, NOW);
    const fromBuilt = getClaims(built);
    expect(fromBuilt).toEqual(getClaims(recorded.withQuery as never));
    expect(fromBuilt).toEqual({ ok: true, value: { sub: 'sub-alice', groups: [] } });
  });

  // The role is never passed on (docs/MULTI_CALENDAR_ARCHITECTURE.md section 8.1): the handler
  // called reads the person's link in the table, so the Administrator's event carries no group.
  it('passes no role on: the Administrator is a person in no group, as a User is, and no header is carried', () => {
    const built = toolEvent({ routeKey: 'GET /calendar/types', path: '/calendar/types' }, { ...ALICE, sub: 'sub-admin', role: 'admin' }, NOW);
    expect(getClaims(built)).toEqual({ ok: true, value: { sub: 'sub-admin', groups: [] } });
    expect(Object.keys((built.requestContext as unknown as { authorizer: { lambda: object } }).authorizer.lambda).sort()).toEqual(['groups', 'sub']);
    expect(built.headers).toEqual({});
  });

  it("a super-user's event carries the super-user's group and no other, so the handler's gate lets it into every calendar", () => {
    const root = { ...ALICE, sub: 'sub-root', role: 'admin' as const, superuser: true };
    const claims = getClaims(toolEvent({ routeKey: 'GET /calendar/types', path: '/calendar/types' }, root, NOW));
    expect(claims).toEqual({ ok: true, value: { sub: 'sub-root', groups: ['superuser'] } });
    expect(claims.ok && isSuperuser(claims.value)).toBe(true);
  });

  it('carries the path parameters and a body as JSON text, for the routes that have them', () => {
    const built = toolEvent(
      { routeKey: 'POST /calendar/appointments/{appointmentId}/cancel', path: '/calendar/appointments/01A/cancel', pathParameters: { appointmentId: '01A' }, body: { a: 1 } },
      ALICE,
      NOW,
    );
    expect(built.pathParameters).toEqual({ appointmentId: '01A' });
    expect(built.body).toBe('{"a":1}');
    expect(built.requestContext.http.method).toBe('POST');
    expect(built.requestContext.timeEpoch).toBe(Date.parse(NOW));
  });
});
