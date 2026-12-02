// npm run dev -w frontend [-- <port>] [-- --lan]: the page on http://localhost:5173, against the
// back end's local stack. For local work only.
//
// With --lan it is also offered to a phone on the same Wi-Fi: it listens on each private address
// of this machine too (lan.mjs) and prints the one to type, so that a change of a screen is tried
// on a real phone with an edit and a reload, before any deploy (docs/TEST_LEVELS_PLAN.md section
// 5). The network then reaches the local stack and its made-up accounts, until Ctrl-C. It
// refuses when the machine has no private address, and when backend/env.local.json does not wire
// the fake Claude: anybody on the network could spend the real one's key.
//
// It serves three addresses: / (index.html, also as /?padded, the padded test language), /style.css
// and /app.js. The last is not a file: it is
// src/main.ts bundled at every request, so an edit shows after a reload of the page. It passes
// /api/… on to the local API and /cognito/… to cognito-local, so that the browser sees one
// origin: the API answers no cross-origin request (docs/FRONTEND_SERVICES.md section 10.3).
//
// It never prints a request's body or headers: the login's body holds a password, and the API
// calls carry a token.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { networkInterfaces } from 'node:os';
import { bundleOptions, path } from './bundle.mjs';
import { devArguments, fakeClaudeWired, lanAddresses } from './lan.mjs';

const args = devArguments(process.argv.slice(2));
if (args === null) {
  console.error('usage: npm run dev -w frontend [-- <port>] [-- --lan]');
  process.exit(1);
}
const { port, lan } = args;

const API = 'http://127.0.0.1:3000'; // npm run local:api -w backend
const COGNITO = 'http://localhost:9229'; // cognito-local of npm run local:up -w backend

// The app client id of the local user pool, which the back end's local seed writes.
const ENV_FILE = path('../backend/env.local.json');
async function clientId() {
  const env = JSON.parse(await readFile(ENV_FILE, 'utf8'));
  return env.AuthorizerFunction.CLIENT_ID;
}
try {
  await clientId();
} catch {
  console.error('dev: cannot read the client id from backend/env.local.json.');
  console.error('     Start the local stack first: npm run local:up -w backend');
  process.exit(1);
}

// The phone's addresses, and the two refusals of --lan.
const LAN = lan ? lanAddresses(networkInterfaces()) : [];
if (lan && LAN.length === 0) {
  console.error('dev: --lan: this machine has no private network address (10.x, 172.16-31.x, 192.168.x): is the Wi-Fi on?');
  process.exit(1);
}
if (lan && !fakeClaudeWired(JSON.parse(await readFile(ENV_FILE, 'utf8')).Parameters)) {
  console.error('dev: --lan: backend/env.local.json does not wire the fake Claude, so anybody on the network could spend');
  console.error('     the real one\'s key. Run npm run local:up -w backend in a shell without ANTHROPIC_API_KEY, restart local:api.');
  process.exit(1);
}

// The bundle for this server. The two addresses have no host: the browser completes them with
// the origin the page came from, whichever name it reached this server by (localhost, or a
// forwarded port of a Codespace). The sign-out everywhere after a change of password is skipped:
// cognito-local does not implement GlobalSignOut (docs/ARCHITECTURE.md section 8). The padded
// test language is offered: http://localhost:5173/?padded shows the page in it
// (docs/MULTILANGUAGE_ARCHITECTURE.md section 6.3, rule 4). The default language is English: a
// browser that names neither language shows the page in it.
async function bundle() {
  const config = { API_URL: '/api', COGNITO_URL: '/cognito/', CLIENT_ID: await clientId(), SKIP_GLOBAL_SIGN_OUT: true, TEST_LANGUAGE: true, DEFAULT_LANGUAGE: 'en' };
  const result = await build({ ...bundleOptions(config), sourcemap: 'inline', write: false });
  return result.outputFiles[0].text;
}

const NO_STORE = { 'cache-control': 'no-store' }; // every reload asks again

function send(res, type, body, headers = {}) {
  res.writeHead(200, { 'content-type': type, ...NO_STORE, ...headers }).end(body);
}

function refuse(res, status, text) {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', ...NO_STORE }).end(text);
}

// Sends the request on to the local stack and the answer back, both as they are.
function pass(req, res, target) {
  const headers = { ...req.headers, host: new URL(target).host };
  const upstream = request(target, { method: req.method, headers }, (answer) => {
    res.writeHead(answer.statusCode ?? 502, { ...answer.headers, ...NO_STORE });
    answer.pipe(res);
  });
  upstream.on('error', (error) => {
    console.error(`dev: ${new URL(target).origin} not reachable (${error.code ?? error.message})`);
    refuse(res, 502, 'The local stack is not reachable: npm run local:up -w backend, then npm run local:api -w backend');
  });
  req.pipe(upstream);
}

async function serve(req, res) {
  const url = req.url ?? '/';
  if (url.startsWith('/api/')) return pass(req, res, API + url.slice('/api'.length));
  if (url.startsWith('/cognito/')) return pass(req, res, COGNITO + url.slice('/cognito'.length));
  if (req.method !== 'GET') return refuse(res, 405, 'Only GET here');
  try {
    if (url === '/' || url === '/?padded') {
      // A strict policy: this origin's script and style sheet only, nothing inline
      // (docs/FRONTEND_ARCHITECTURE.md section 3, rule 6), no other site may show the page in
      // a frame, and the page may hold no <base> element. The words the deployed page gets
      // (docs/FRONTEND_ARCHITECTURE.md section 13.4), without Cognito's address: here the
      // login goes through this server.
      const policy = { 'content-security-policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'" };
      return send(res, 'text/html; charset=utf-8', await readFile(path('index.html')), policy);
    }
    if (url === '/style.css') return send(res, 'text/css; charset=utf-8', await readFile(path('style.css')));
    if (url === '/app.js') return send(res, 'text/javascript; charset=utf-8', await bundle());
    // A browser asks for the icon by itself; the page has none. An empty answer rather than a
    // 404, which the browser would report in its console.
    if (url === '/favicon.ico') return res.writeHead(204, NO_STORE).end();
    refuse(res, 404, 'Not found');
  } catch (error) {
    // A file that cannot be read, or code that esbuild refuses: said here and to the browser,
    // where the page stays blank.
    console.error(`dev: ${url}: ${error.message}`);
    refuse(res, 500, error.message);
  }
}

// One server per address, all answering alike: this machine, and with --lan each private
// address of it, never every address (0.0.0.0).
function listen(host) {
  return new Promise((done) => {
    const server = createServer(serve);
    server.on('error', (error) => {
      console.error(`dev: cannot listen on ${host}:${port} (${error.code ?? error.message})`);
      process.exit(1);
    });
    server.listen(port, host, done);
  });
}
await listen('127.0.0.1');
for (const host of LAN) await listen(host);
console.log(`Shared calendar on http://localhost:${port}  (API → ${API}, Cognito → ${COGNITO})`);
if (lan) {
  for (const host of LAN) console.log(`On a phone on this network: http://${host}:${port}`);
  console.log('This network can now reach the local stack and its made-up accounts, until Ctrl-C.');
}
console.log('Stop with Ctrl-C.');
