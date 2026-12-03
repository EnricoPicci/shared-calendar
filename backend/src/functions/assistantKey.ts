import { handler as checkAssistantKey } from '../handlers/checkAssistantKey';
import { handler as removeAssistantKey } from '../handlers/removeAssistantKey';
import { handler as setAssistantKey } from '../handlers/setAssistantKey';
import { byRoute } from '../lib/routes';

// The function "assistantKey": the three routes that hold a calendar's own Anthropic API key
// (docs/ARCHITECTURE.md section 7.1), the only ones that may write or delete one in Parameter
// Store. Each route is answered by its own handler.
export const handler = byRoute({
  'PUT /calendars/{calendarId}/assistant/key': setAssistantKey,
  'DELETE /calendars/{calendarId}/assistant/key': removeAssistantKey,
  'POST /calendars/{calendarId}/assistant/key/check': checkAssistantKey,
});
