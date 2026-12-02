// The deciding part of `npm run dev -w frontend -- --lan` (dev.mjs), which lets a phone on the
// same Wi-Fi open the page against the local stack (docs/TEST_LEVELS_PLAN.md section 5). Data and
// functions alone: no address is listened on and no file is read here.

// The arguments of dev.mjs: an optional port, and `--lan` before or after it.
export function devArguments(argv) {
  const lan = argv.includes('--lan');
  const rest = argv.filter((word) => word !== '--lan');
  const port = Number(rest[0] ?? 5173);
  if (rest.length > 1 || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { port, lan };
}

// The private IPv4 addresses of this machine (10/8, 172.16/12, 192.168/16), sorted, each once,
// from what os.networkInterfaces() gives. The loopback, a link-local address, a public one and
// any IPv6 one are left out: the page is offered to the home network, never further.
export function lanAddresses(interfaces) {
  const isPrivate = (address) => {
    const [a, b] = address.split('.').map(Number);
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  };
  const found = Object.values(interfaces).flat()
    .filter((entry) => entry && entry.family === 'IPv4' && !entry.internal && isPrivate(entry.address))
    .map((entry) => entry.address);
  return [...new Set(found)].sort();
}

// What `npm run local:up -w backend` writes in backend/env.local.json when no key of Anthropic
// is set in its shell (frontend/tests/integration/claude.ts holds the same two, and the test of
// this file holds them equal).
export const FAKE_CLAUDE_BASE_URL = 'http://fake-claude:9230';
export const FAKE_CLAUDE_KEY = 'not-a-key-the-fake-claude-checks-none';

// Whether the parameters of backend/env.local.json wire the fake Claude. Anything else may be the
// real one, whose key anybody on the network could then spend through the assistant's panel.
export function fakeClaudeWired(parameters) {
  return parameters?.ANTHROPIC_BASE_URL === FAKE_CLAUDE_BASE_URL && parameters?.ANTHROPIC_API_KEY === FAKE_CLAUDE_KEY;
}
