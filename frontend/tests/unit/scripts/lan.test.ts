import { FAKE_CLAUDE_BASE_URL as JOURNEYS_URL, FAKE_CLAUDE_KEY as JOURNEYS_KEY } from '../../integration/claude';

// The deciding part of `npm run dev -w frontend -- --lan` (frontend/scripts/lan.mjs): its
// arguments, the addresses a phone may reach, and whether the local stack wires the fake Claude.

type Entry = { address: string; family: string; internal: boolean };
type Module = {
  devArguments: (argv: string[]) => { port: number; lan: boolean } | null;
  lanAddresses: (interfaces: Record<string, Entry[] | undefined>) => string[];
  fakeClaudeWired: (parameters: Record<string, unknown> | undefined) => boolean;
  FAKE_CLAUDE_BASE_URL: string;
  FAKE_CLAUDE_KEY: string;
};
// A path held in a variable: the compiler does not look for types of a Node script.
const file = `${import.meta.dirname}/../../../scripts/lan.mjs`;
const { devArguments, lanAddresses, fakeClaudeWired, FAKE_CLAUDE_BASE_URL, FAKE_CLAUDE_KEY } = (await import(file)) as Module;

describe('the arguments of the dev server', () => {
  it('a port, --lan, both in either order, or neither', () => {
    expect(devArguments([])).toEqual({ port: 5173, lan: false });
    expect(devArguments(['5174'])).toEqual({ port: 5174, lan: false });
    expect(devArguments(['--lan'])).toEqual({ port: 5173, lan: true });
    expect(devArguments(['--lan', '5174'])).toEqual({ port: 5174, lan: true });
    expect(devArguments(['5174', '--lan'])).toEqual({ port: 5174, lan: true });
  });

  it('refuses a port that is not one, and a word too many', () => {
    for (const argv of [['0'], ['65536'], ['x'], ['5173', '5174'], ['--lan', 'x']]) expect(devArguments(argv)).toBeNull();
  });
});

describe('the addresses a phone may reach', () => {
  const v4 = (address: string, internal = false): Entry => ({ address, family: 'IPv4', internal });

  it('the private IPv4 addresses, sorted, each once', () => {
    expect(lanAddresses({
      en0: [v4('192.168.1.23'), { address: 'fe80::1', family: 'IPv6', internal: false }],
      en1: [v4('10.0.0.5'), v4('192.168.1.23')],
      utun3: [v4('172.20.1.2')],
    })).toEqual(['10.0.0.5', '172.20.1.2', '192.168.1.23']);
  });

  it('never the loopback, a link-local, a shared, a public address or one just outside the private ranges', () => {
    expect(lanAddresses({
      lo0: [v4('127.0.0.1', true)],
      en0: [v4('169.254.10.1'), v4('100.64.0.1'), v4('8.8.8.8'), v4('172.15.0.1'), v4('172.32.0.1'), v4('192.169.0.1'), v4('11.0.0.1')],
      none: undefined,
    })).toEqual([]);
  });
});

describe('whether the local stack wires the fake Claude', () => {
  it('its address and its placeholder key, the same the journeys look for', () => {
    expect([FAKE_CLAUDE_BASE_URL, FAKE_CLAUDE_KEY]).toEqual([JOURNEYS_URL, JOURNEYS_KEY]);
    expect(fakeClaudeWired({ ANTHROPIC_BASE_URL: FAKE_CLAUDE_BASE_URL, ANTHROPIC_API_KEY: FAKE_CLAUDE_KEY })).toBe(true);
  });

  it('anything else may be the real one: no address, another address, a real key, no parameters', () => {
    expect(fakeClaudeWired({ ANTHROPIC_API_KEY: 'sk-ant-real' })).toBe(false);
    expect(fakeClaudeWired({ ANTHROPIC_BASE_URL: 'http://elsewhere:9230', ANTHROPIC_API_KEY: FAKE_CLAUDE_KEY })).toBe(false);
    expect(fakeClaudeWired({ ANTHROPIC_BASE_URL: FAKE_CLAUDE_BASE_URL, ANTHROPIC_API_KEY: 'sk-ant-real' })).toBe(false);
    expect(fakeClaudeWired(undefined)).toBe(false);
  });
});
