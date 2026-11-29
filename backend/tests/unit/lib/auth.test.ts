import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { getClaims } from '../../../src/lib/auth';

// Only requestContext matters to getClaims; the rest of the event is irrelevant here.
function eventWith(lambda: unknown): Parameters<typeof getClaims>[0] {
  return { requestContext: { authorizer: { lambda } } } as unknown as Parameters<typeof getClaims>[0];
}

describe('getClaims', () => {
  it('reads sub and the groups JSON array from the authorizer context', () => {
    const result = getClaims(eventWith({ sub: 'sub-1', groups: '["superuser"]' }));
    expect(result).toEqual({ ok: true, value: { sub: 'sub-1', groups: ['superuser'] } });
  });

  it('accepts an empty group list, a person in no group', () => {
    const result = getClaims(eventWith({ sub: 'sub-1', groups: '[]' }));
    expect(result).toEqual({ ok: true, value: { sub: 'sub-1', groups: [] } });
  });

  it('passes on nothing else the context holds', () => {
    const result = getClaims(eventWith({ sub: 'sub-1', username: 'alice', groups: '[]' }));
    expect(result).toEqual({ ok: true, value: { sub: 'sub-1', groups: [] } });
  });

  it.each([
    ['no authorizer at all', { requestContext: {} } as unknown as APIGatewayProxyEventV2],
    ['no requestContext', {} as unknown as APIGatewayProxyEventV2],
    ['an empty context', eventWith({})],
    ['a missing sub', eventWith({ groups: '[]' })],
    ['an empty sub', eventWith({ sub: '', groups: '[]' })],
    ['missing groups', eventWith({ sub: 'sub-1' })],
    ['groups that are not JSON', eventWith({ sub: 'sub-1', groups: 'superuser' })],
    ['groups that are not an array of strings', eventWith({ sub: 'sub-1', groups: '[1]' })],
  ])('returns 401 for %s', (_case, event) => {
    const result = getClaims(event);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.response.statusCode).toBe(401);
    expect(JSON.parse(result.response.body as string).error).toBe('unauthorized');
  });
});
