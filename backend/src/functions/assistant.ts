import { handler as sendAssistantMessage } from '../handlers/sendAssistantMessage';
import { handler as continueAssistant } from '../handlers/continueAssistant';
import { handler as getConversation } from '../handlers/getConversation';
import { handler as endConversation } from '../handlers/endConversation';
import { handler as declineProposal } from '../handlers/declineProposal';
import { byRoute } from '../lib/routes';

// The function "assistant": the routes of a person's conversation with the assistant, but the
// confirmation of a proposal (docs/ARCHITECTURE.md section 7.1). Its role reads the calendar and
// cannot write it or start the mailer: no handler here changes the calendar or sends a mail, which
// only confirmProposal does, after the person's button (docs/CONVERSATIONAL_ARCHITECTURE.md
// section 8.2). Each route is answered by its own handler.
export const handler = byRoute({
  'POST /assistant/messages': sendAssistantMessage,
  'POST /assistant/continue': continueAssistant,
  'GET /assistant/conversation': getConversation,
  'DELETE /assistant/conversation': endConversation,
  'POST /assistant/proposals/{proposalId}/decline': declineProposal,
});
