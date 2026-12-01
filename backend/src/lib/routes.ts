import type { APIGatewayProxyEventV2, Context } from 'aws-lambda';
import { error, type HttpResponse } from './http';
import { log } from './logger';

// A route's handler, as every file of backend/src/handlers that serves a route exports it.
export type RouteHandler = (event: APIGatewayProxyEventV2, context?: Context) => Promise<HttpResponse>;

// The Lambda handler of a function that serves several routes: it looks the event's route key up
// in the table ("GET /me", the method and the path as the template writes them) and calls that
// route's handler with the event and the context untouched, so a handler cannot tell whether it
// runs alone or beside others. Whatever the handler answers or throws goes back as it is.
// A key the table does not hold means the template gives this function a route its entry file
// does not know: the answer is 500 and one error line says which key, with nothing else of the
// request.
export function byRoute(table: Readonly<Record<string, RouteHandler>>): RouteHandler {
  return async (event, context) => {
    const route = event.routeKey;
    const handler = typeof route === 'string' && Object.hasOwn(table, route) ? table[route] : undefined;
    if (!handler) {
      log('error', { requestId: event.requestContext?.requestId ?? 'unknown', route, outcome: 'unknown_route', status: 500 });
      return error(500, 'internal_error', 'No handler for this route');
    }
    return handler(event, context);
  };
}
