import { handler as updateMe } from '../handlers/updateMe';
import { handler as hello } from '../handlers/hello';
import { byRoute } from '../lib/routes';

// The function "me": the two routes that write the caller's own things, their details and the
// hello message (docs/ARCHITECTURE.md section 7.1). Its role reads the calendar table, reads and
// writes one account and puts a row of the messages table: no write of the calendar, no account
// made or ended, nothing of the mail. Each route is answered by its own handler.
export const handler = byRoute({
  'PUT /me': updateMe,
  'POST /hello': hello,
});
