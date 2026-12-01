import type { APIGatewayProxyEventV2 } from 'aws-lambda';

// The entry files of backend/src/functions, one for each function of several routes in
// FUNCTION_ROUTES of eslint.config.js: each one hands every route of its function to the handler
// that list names. Each handler is replaced by a stand-in that answers its own name, so the test needs no
// table, no pool and no variable; what each handler does is its own unit test's.

const ROOT = new URL('../../../../', import.meta.url);
const { FUNCTION_ROUTES } = (await import(/* @vite-ignore */ new URL('eslint.config.js', ROOT).href)) as {
  FUNCTION_ROUTES: Record<string, Record<string, string>>;
};
const GROUPED = Object.keys(FUNCTION_ROUTES).filter((name) => Object.keys(FUNCTION_ROUTES[name]!).length > 1);

const event = (routeKey: string): APIGatewayProxyEventV2 =>
  ({ routeKey, requestContext: { requestId: 'request-1' } }) as unknown as APIGatewayProxyEventV2;

describe.each(GROUPED)('the entry of the function %s', (name) => {
  const routes = Object.entries(FUNCTION_ROUTES[name]!);

  it.each(routes)('hands %s to its handler %s', async (routeKey, handlerName) => {
    vi.resetModules();
    for (const other of new Set(routes.map(([, file]) => file))) {
      vi.doMock(new URL(`backend/src/handlers/${other}.ts`, ROOT).pathname, () => ({
        handler: async () => ({ statusCode: 200, body: other }),
      }));
    }
    const { handler } = (await import(/* @vite-ignore */ new URL(`backend/src/functions/${name}.ts`, ROOT).href)) as {
      handler: (event: APIGatewayProxyEventV2) => Promise<{ statusCode: number; body?: string }>;
    };
    expect(await handler(event(routeKey))).toEqual({ statusCode: 200, body: handlerName });
  });
});
