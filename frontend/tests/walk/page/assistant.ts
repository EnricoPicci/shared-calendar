import type { Page } from 'playwright';

// The assistant's panel of frontend/index.html (`#assistant`), at the bottom of every screen of
// a signed-in person: collapsed it is a bar (the heading, the field, "Send"), open it shows the
// conversation above them.
export function assistantPanel(page: Page) {
  const root = page.locator('#assistant');
  const talk = root.locator('#assistant-talk');
  const proposal = talk.locator('.proposal');
  return {
    root,
    // The heading, a button that opens and collapses the panel: open, the one button that
    // collapses it. The heading's buttons on show: the heading, and "New conversation" when open.
    heading: root.locator('button.toggle'),
    newConversation: root.locator('button.end'),
    headButtons: root.locator('.assistant-head button:visible'),
    // What the open panel shows above the field.
    talk,
    processed: talk.locator('p.processed'),
    // The line in its place when the conversation is paid with a calendar's own key.
    processedOwn: talk.locator('p.processed-own'),
    // The conversation: the list, its messages, and who says each and what.
    conversation: talk.locator('ol.messages'),
    messages: talk.locator('ol.messages li.message'),
    authors: talk.locator('ol.messages li.message .author'),
    texts: talk.locator('ol.messages li.message .text'),
    lastAuthor: talk.locator('ol.messages li.message').last().locator('.author'),
    lastText: talk.locator('ol.messages li.message').last().locator('.text'),
    progress: talk.locator('p.progress'),
    // The status a screen reader hears, not on show in the page.
    news: talk.locator('p.news'),
    proposal: {
      block: proposal,
      asks: proposal.locator('.asks'),
      changes: proposal.locator('li.proposed'),
      summaries: proposal.locator('li.proposed .summary'),
      outcomes: proposal.locator('li.proposed .outcome'),
      confirm: proposal.locator('button.confirm'),
      decline: proposal.locator('button.decline'),
    },
    failure: talk.locator('p.error'),
    remaining: talk.locator('p.remaining'),
    fieldLabel: root.locator('form.compose label span'),
    field: root.locator('form.compose input[name=message]'),
    send: root.locator('form.compose button.send'),
  };
}
