import type { Page } from 'playwright';

// The privacy notice of frontend/index.html (`#privacy`), and the two links that lead to it:
// each thing a check looks at or presses, named once.
export function privacyNotice(page: Page) {
  const root = page.locator('#privacy');
  return {
    root,
    heading: root.locator('h1'),
    back: root.locator('a.back'),
    // The headings of its parts, and every paragraph.
    parts: root.locator('h2'),
    paragraphs: root.locator('p'),
    updated: root.locator('p.updated'),
    // The link under the sign-in screen, and the one under every screen of the frame.
    fromLogin: page.locator('#login .legal a'),
    fromFrame: page.locator('#app .legal a'),
  };
}
