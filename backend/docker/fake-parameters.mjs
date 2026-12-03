// The fake Parameter Store of the local stack (docs/CALENDAR_KEYS_ARCHITECTURE.md section 13): a
// stand-in for AWS Systems Manager Parameter Store, so that a calendar's own Anthropic API key is
// saved, read and deleted without an AWS account. Plain Node, no dependency. It answers the three
// calls the functions make, PutParameter, GetParameter and DeleteParameter (a POST to / whose
// header X-Amz-Target names the call, as the AWS SDK sends it), checks no signature and keeps the
// values in memory until the container stops. It encrypts nothing: what it holds are the made-up
// keys of the journeys.
//
// What it shows beside:
//   GET    /names            the names of the parameters it holds, as JSON, never a value
//   DELETE /names?under=<p>  forgets the parameters whose name starts with <p>, for the journeys
import { createServer } from 'node:http';

const PORT = 9231;
const parameters = new Map();

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/x-amz-json-1.1', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};
// A failure as Parameter Store words it: the AWS SDK reads the error's name from `__type`.
const failure = (res, status, type, message) => json(res, status, { __type: type, message });

const CALLS = {
  PutParameter(request) {
    const { Name, Value, Overwrite } = request;
    if (typeof Name !== 'string' || !Name.startsWith('/') || typeof Value !== 'string' || Value === '') return { status: 400, type: 'ValidationException', message: 'A name that starts with / and a value are needed.' };
    const held = parameters.get(Name);
    if (held && Overwrite !== true) return { status: 400, type: 'ParameterAlreadyExists', message: 'The parameter already exists.' };
    const version = (held?.version ?? 0) + 1;
    parameters.set(Name, { value: Value, type: request.Type ?? held?.type ?? 'String', version });
    return { body: { Version: version, Tier: 'Standard' } };
  },
  GetParameter(request) {
    const held = parameters.get(request.Name);
    if (!held) return { status: 400, type: 'ParameterNotFound', message: 'The parameter does not exist.' };
    return { body: { Parameter: { Name: request.Name, Type: held.type, Value: held.value, Version: held.version } } };
  },
  DeleteParameter(request) {
    if (!parameters.delete(request.Name)) return { status: 400, type: 'ParameterNotFound', message: 'The parameter does not exist.' };
    return { body: {} };
  },
};

const server = createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    const url = new URL(req.url, 'http://fake-parameters');
    let outcome = 'unknown address';
    if (url.pathname === '/names' && req.method === 'GET') {
      outcome = 'names';
      json(res, 200, { names: [...parameters.keys()].sort() });
    } else if (url.pathname === '/names' && req.method === 'DELETE') {
      const under = url.searchParams.get('under') ?? '';
      let forgotten = 0;
      if (under.startsWith('/')) for (const name of [...parameters.keys()]) if (name.startsWith(under)) forgotten += Number(parameters.delete(name));
      outcome = `forgot ${forgotten}`;
      json(res, 200, { forgotten });
    } else if (url.pathname === '/' && req.method === 'POST') {
      const call = String(req.headers['x-amz-target'] ?? '').replace(/^AmazonSSM\./, '');
      outcome = call || 'no target';
      let request;
      try {
        request = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        request = null;
      }
      if (!Object.hasOwn(CALLS, call) || request === null || typeof request !== 'object') {
        failure(res, 400, 'ValidationException', 'The fake Parameter Store answers PutParameter, GetParameter and DeleteParameter only.');
      } else {
        const done = CALLS[call](request);
        if (done.body) json(res, 200, done.body);
        else failure(res, done.status, done.type, done.message);
        outcome = `${call} ${done.body ? 'ok' : done.type}`;
      }
    } else {
      failure(res, 404, 'UnknownOperationException', 'The fake Parameter Store has no such address.');
    }
    // One line per request, never a name's last part or a value: the method, the path, the outcome.
    console.log(`${new Date().toISOString()} ${req.method} ${url.pathname} ${outcome}`);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`fake Parameter Store listening on ${PORT}`));
// As the container's first process Node ignores the stop signal unless told otherwise.
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close(() => process.exit(0)));
