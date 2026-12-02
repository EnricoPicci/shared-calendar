import { readFileSync } from 'node:fs';

// style.css itself, read as text: the tests of the views apply no style, so what a rule of the
// sheet must hold is checked here.
const SHEET = readFileSync(`${import.meta.dirname}/../../../style.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// The rules of the phone's block, `@media (max-width: 40rem)`, as selector and declarations.
function phoneRules(): { selector: string; body: string }[] {
  const start = SHEET.indexOf('@media (max-width: 40rem)');
  expect(start).toBeGreaterThan(-1);
  const block = SHEET.slice(SHEET.indexOf('{', start) + 1);
  return [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector!.trim(), body: body! }));
}

describe('style.css', () => {
  // Safari on an iPhone zooms the page into a field whose text is under 16 px when it is tapped,
  // and stays zoomed: docs/ASSISTANT_PHONE_PLAN.md section 2 says how that cut the page.
  it('gives every field 16 px text at a phone width', () => {
    const fields = phoneRules().find((rule) => rule.selector.split(',').map((s) => s.trim()).sort().join() === 'input,select,textarea');
    expect(fields?.body).toMatch(/font-size:\s*16px/);
  });

  it('sets no other size on a field after it', () => {
    const rule = 'input, select, textarea { font-size: 16px; }';
    expect(SHEET).toContain(rule);
    const after = SHEET.slice(SHEET.indexOf(rule) + rule.length);
    const later = [...after.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, selector, body]) => /\b(input|select|textarea)\b/.test(selector!) && /font(-size)?:/.test(body!));
    expect(later).toEqual([]);
  });
});
