import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { ok } from '../../../src/lib/http';
import { byRoute } from '../../../src/lib/routes';

function eventOf(routeKey: string | undefined, requestId: string | null = 'req-1'): APIGatewayProxyEventV2 {
  return { routeKey, requestContext: requestId === null ? undefined : { requestId }, body: '{"note":"private"}' } as unknown as APIGatewayProxyEventV2;
}

function captureLines(): { lines: () => Record<string, unknown>[]; restore: () => void } {
  const write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  return {
    lines: () => write.mock.calls.map(([chunk]) => JSON.parse(String(chunk)) as Record<string, unknown>),
    restore: () => write.mockRestore(),
  };
}

describe('byRoute', () => {
  it('calls the handler of the event\'s route with the event and the context untouched, and answers what it answers', async () => {
    const answer = ok(200, { who: 'me' });
    const getMe = vi.fn().mockResolvedValue(answer);
    const updateMe = vi.fn();
    const handler = byRoute({ 'GET /me': getMe, 'PUT /me': updateMe });
    const event = eventOf('GET /me');
    const context = { awsRequestId: 'lambda-1' } as Context;
    const out = captureLines();
    try {
      expect(await handler(event, context)).toBe(answer);
      expect(out.lines()).toEqual([]);
    } finally {
      out.restore();
    }
    expect(getMe).toHaveBeenCalledTimes(1);
    expect(getMe.mock.calls[0]![0]).toBe(event);
    expect(getMe.mock.calls[0]![1]).toBe(context);
    expect(updateMe).not.toHaveBeenCalled();
  });

  it('answers 500 for a key the table does not hold, and logs the key and nothing else of the request', async () => {
    const getMe = vi.fn();
    const out = captureLines();
    let response;
    try {
      response = await byRoute({ 'GET /me': getMe })(eventOf('DELETE /me'));
      expect(out.lines()).toEqual([
        { timestamp: expect.any(String), level: 'error', requestId: 'req-1', route: 'DELETE /me', outcome: 'unknown_route', status: 500 },
      ]);
    } finally {
      out.restore();
    }
    expect(response.statusCode).toBe(500);
    expect(JSON.parse(response.body!)).toEqual({ error: 'internal_error', message: 'No handler for this route' });
    expect(getMe).not.toHaveBeenCalled();
  });

  it('answers 500 for an event with no route key and no request context', async () => {
    const out = captureLines();
    try {
      const response = await byRoute({ 'GET /me': vi.fn() })(eventOf(undefined, null));
      expect(response.statusCode).toBe(500);
      expect(out.lines()).toEqual([{ timestamp: expect.any(String), level: 'error', requestId: 'unknown', outcome: 'unknown_route', status: 500 }]);
    } finally {
      out.restore();
    }
  });

  it('does not take a name every object has for a route', async () => {
    const out = captureLines();
    try {
      expect((await byRoute({})(eventOf('toString'))).statusCode).toBe(500);
      expect((await byRoute({})(eventOf('constructor'))).statusCode).toBe(500);
    } finally {
      out.restore();
    }
  });

  it('does not catch what a handler throws', async () => {
    const broken = new Error('the table is gone');
    const handler = byRoute({ 'GET /me': vi.fn().mockRejectedValue(broken) });
    await expect(handler(eventOf('GET /me'))).rejects.toBe(broken);
  });
});
