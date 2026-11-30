import { ForgotPasswordService } from '../../../src/services/forgot-password.service';
import type { ConfirmPasswordResult, ConfirmPasswordState, ForgotPasswordConfig, RequestCodeResult, RequestCodeState } from '../../../src/services/forgot-password.types';
import { call, cognitoError, json } from './fixtures';

// The unit tests of ForgotPasswordService, docs/FRONTEND_SERVICES.md section 28.8: fetch stubbed
// with real Response objects. Every test subscribes first, then calls.

const CONFIG: ForgotPasswordConfig = { cognitoUrl: 'http://cognito.test/', clientId: 'client-1' };
const ADDRESS = 'carla@example.com';
const CODE = '483920';
const NEXT = 'Next-Password-2?';

// Cognito's answer to a request that succeeded: 200 with a JSON object.
function ok(body: unknown = {}): Response {
  return json(200, body, 'application/x-amz-json-1.1');
}

let fetchMock: ReturnType<typeof vi.fn>;
// Every value a stream emitted in a test, for the leak check of each test.
let emitted: unknown[];

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  emitted = [];
});
afterEach(() => {
  // No value holds the address, the code or the password (docs/FRONTEND_SERVICES.md section 2,
  // rule 6).
  const text = JSON.stringify(emitted);
  for (const secret of [ADDRESS, 'carla', CODE, NEXT]) expect(text).not.toContain(secret);
  vi.unstubAllGlobals();
});

type Run = {
  service: ForgotPasswordService;
  requests: RequestCodeResult[];
  requestStates: RequestCodeState[];
  confirms: ConfirmPasswordResult[];
  confirmStates: ConfirmPasswordState[];
};

function make(): Run {
  const service = new ForgotPasswordService(CONFIG);
  const run: Run = { service, requests: [], requestStates: [], confirms: [], confirmStates: [] };
  const keep = <T>(list: T[]) => (value: T) => {
    list.push(value);
    emitted.push(value);
  };
  service.requestCodeResult$.subscribe(keep(run.requests));
  service.requestCodeState$.subscribe(keep(run.requestStates));
  service.confirmPasswordResult$.subscribe(keep(run.confirms));
  service.confirmPasswordState$.subscribe(keep(run.confirmStates));
  return run;
}

async function requested(run: Run, count = 1): Promise<RequestCodeResult> {
  await vi.waitFor(() => expect(run.requests).toHaveLength(count));
  return run.requests.at(-1) as RequestCodeResult;
}

async function confirmed(run: Run, count = 1): Promise<ConfirmPasswordResult> {
  await vi.waitFor(() => expect(run.confirms).toHaveLength(count));
  return run.confirms.at(-1) as ConfirmPasswordResult;
}

function sent(i = 0): { target: string | undefined; body: unknown } {
  const [url, init] = call(fetchMock, i);
  expect(url).toBe(CONFIG.cognitoUrl);
  return { target: (init.headers as Record<string, string>)['X-Amz-Target'], body: JSON.parse(init.body as string) };
}

describe('ForgotPasswordService', () => {
  describe('requestCode', () => {
    it('sends ForgotPassword with the client and the address, trimmed and in lower case, and says success', async () => {
      const run = make();
      fetchMock.mockResolvedValueOnce(ok({ CodeDeliveryDetails: { Destination: 'c***@e***', DeliveryMedium: 'EMAIL', AttributeName: 'email' } }));
      run.service.requestCode('  Carla@Example.COM ');
      expect(await requested(run)).toEqual({ status: 'success' });
      expect(run.requestStates).toEqual([{ status: 'idle' }, { status: 'pending' }, { status: 'success' }]);
      expect(sent()).toEqual({ target: 'AWSCognitoIdentityProviderService.ForgotPassword', body: { ClientId: 'client-1', Username: ADDRESS } });
    });

    it.each(['UserNotFoundException', 'NotAuthorizedException', 'InvalidParameterException'])('%s is the same success: nothing says whether the address has an account', async (type) => {
      const run = make();
      fetchMock.mockResolvedValueOnce(cognitoError(type, `About ${ADDRESS}`));
      run.service.requestCode(ADDRESS);
      expect(await requested(run)).toEqual({ status: 'success' });
    });

    it('a text that is no address is not sent, and answers the same success', async () => {
      const run = make();
      run.service.requestCode('carla');
      expect(await requested(run)).toEqual({ status: 'success' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['LimitExceededException', 400, 'too_many_attempts', 'Cognito answered 400 LimitExceededException'],
      ['TooManyRequestsException', 400, 'too_many_attempts', 'Cognito answered 400 TooManyRequestsException'],
      ['InternalErrorException', 500, 'server', 'Cognito answered 500'],
      ['ResourceNotFoundException', 400, 'unexpected', 'Cognito answered 400'],
      // A reason of the other request is not one of this request.
      ['CodeMismatchException', 400, 'unexpected', 'Cognito answered 400 CodeMismatchException'],
    ])('%s is the failure %s, with a message that quotes nothing of Cognito', async (type, status, reason, message) => {
      const run = make();
      fetchMock.mockResolvedValueOnce(json(status, { __type: type, message: `About ${ADDRESS}` }));
      run.service.requestCode(ADDRESS);
      expect(await requested(run)).toEqual({ status: 'failure', reason, message });
    });

    it('an answer that is not JSON is the failure server, and a fetch that rejects is network', async () => {
      const run = make();
      fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 502 })).mockRejectedValueOnce(new TypeError('Failed to fetch'));
      run.service.requestCode(ADDRESS);
      expect(await requested(run)).toEqual({ status: 'failure', reason: 'server', message: 'Cognito answered 502 without JSON' });
      run.service.requestCode(ADDRESS);
      expect(await requested(run, 2)).toEqual({ status: 'failure', reason: 'network', message: 'TypeError: Failed to fetch' });
    });

    it('a second call abandons the first: one outcome', async () => {
      const run = make();
      let answerFirst!: (response: Response) => void;
      fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (answerFirst = resolve))).mockResolvedValueOnce(cognitoError('LimitExceededException', 'x'));
      run.service.requestCode(ADDRESS);
      run.service.requestCode(ADDRESS);
      answerFirst(ok());
      expect((await requested(run)).status).toBe('failure');
      expect(run.requests).toHaveLength(1);
    });
  });

  describe('confirmPassword', () => {
    it('sends ConfirmForgotPassword with the client, the address, the code without the spaces around it and the password, and says success', async () => {
      const run = make();
      fetchMock.mockResolvedValueOnce(ok());
      run.service.confirmPassword(' Carla@example.com', ` ${CODE}\n`, NEXT);
      expect(await confirmed(run)).toEqual({ status: 'success' });
      expect(run.confirmStates).toEqual([{ status: 'idle' }, { status: 'pending' }, { status: 'success' }]);
      expect(sent()).toEqual({
        target: 'AWSCognitoIdentityProviderService.ConfirmForgotPassword',
        body: { ClientId: 'client-1', Username: ADDRESS, ConfirmationCode: CODE, Password: NEXT },
      });
    });

    it('a password the shared rule refuses is not sent: its problems', async () => {
      const run = make();
      run.service.confirmPassword(ADDRESS, CODE, 'short');
      const result = await confirmed(run);
      expect(result).toMatchObject({ status: 'failure', reason: 'new_password_refused' });
      expect(result.status === 'failure' && result.reason === 'new_password_refused' && result.problems).toContain('too_short');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('a text that is no address is not sent: the code is refused', async () => {
      const run = make();
      run.service.confirmPassword('nobody', CODE, NEXT);
      expect(await confirmed(run)).toMatchObject({ status: 'failure', reason: 'code_refused' });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['CodeMismatchException', 400, 'code_refused'],
      ['ExpiredCodeException', 400, 'code_refused'],
      ['UserNotFoundException', 400, 'code_refused'],
      ['NotAuthorizedException', 400, 'code_refused'],
      ['InvalidParameterException', 400, 'code_refused'],
      ['InvalidPasswordException', 400, 'password_refused'],
      ['LimitExceededException', 400, 'too_many_attempts'],
      ['TooManyRequestsException', 400, 'too_many_attempts'],
      ['TooManyFailedAttemptsException', 400, 'too_many_attempts'],
      ['InternalErrorException', 500, 'server'],
      ['UserLambdaValidationException', 400, 'unexpected'],
    ])('%s is the failure %s', async (type, status, reason) => {
      const run = make();
      fetchMock.mockResolvedValueOnce(json(status, { __type: type, message: `About ${ADDRESS} and ${CODE}` }));
      run.service.confirmPassword(ADDRESS, CODE, NEXT);
      expect(await confirmed(run)).toMatchObject({ status: 'failure', reason });
    });

    it('a fetch that rejects is the failure network', async () => {
      const run = make();
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      run.service.confirmPassword(ADDRESS, CODE, NEXT);
      expect(await confirmed(run)).toEqual({ status: 'failure', reason: 'network', message: 'TypeError: Failed to fetch' });
    });
  });

  it('reset: both states idle, a request in flight never reports, and nothing is replayed to a late subscriber', async () => {
    const run = make();
    fetchMock.mockResolvedValueOnce(ok()).mockResolvedValueOnce(ok());
    run.service.requestCode(ADDRESS);
    await requested(run);
    run.service.confirmPassword(ADDRESS, CODE, NEXT);
    await confirmed(run);
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined));
    run.service.requestCode(ADDRESS);
    run.service.confirmPassword(ADDRESS, CODE, NEXT);
    run.service.reset();
    expect(run.requestStates.at(-1)).toEqual({ status: 'idle' });
    expect(run.confirmStates.at(-1)).toEqual({ status: 'idle' });
    const late: unknown[] = [];
    run.service.requestCodeResult$.subscribe((result) => late.push(result));
    run.service.confirmPasswordResult$.subscribe((result) => late.push(result));
    expect(late).toEqual([]);
    expect([run.requests, run.confirms].map((list) => list.length)).toEqual([1, 1]);
  });
});
