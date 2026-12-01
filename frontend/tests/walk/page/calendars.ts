import type { Page } from 'playwright';

// The screen "Calendars" of frontend/index.html (`#calendars`): the invitations that wait, the
// person's calendars, and the dialog that asks before one is left.
export function calendarsScreen(page: Page) {
  const root = page.locator('#calendars');
  const rows = root.locator('section.yours li.calendar-row');
  const leave = root.locator('dialog.leave');
  return {
    root,
    heading: root.locator('h2'),
    invitations: root.locator('section.invitations'),
    yoursHeading: root.locator('section.yours h3'),
    rows,
    // The row of a calendar, by its name.
    row: (name: string) => {
      const row = rows.filter({ has: page.locator('.name', { hasText: name }) });
      return { root: row, name: row.locator('.name'), role: row.locator('.role'), open: row.locator('a.open'), leave: row.locator('button.ask-leave') };
    },
    leaving: {
      dialog: leave,
      title: leave.locator('h3'),
      question: leave.locator('.question'),
      stay: leave.locator('button.keep'),
    },
  };
}
