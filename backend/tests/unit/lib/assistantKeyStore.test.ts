import { DeleteParameterCommand, GetParameterCommand, ParameterNotFound, PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import {
  AssistantKeyStoreConfigError,
  assistantKeyStoreConfig,
  readStoredAssistantKey,
  removeStoredAssistantKey,
  storeAssistantKey,
} from '../../../src/lib/assistantKeyStore';

// Where a calendar's own key is kept (docs/CALENDAR_KEYS_ARCHITECTURE.md section 7): one parameter
// per calendar under the path of the deployment.
const ssm = mockClient(SSMClient);
const PATH = '/shared-calendar-api/calendar-anthropic-keys';
const X = '01M6DMBE008N3QKX5R2D7W9VT4';
const KEY = 'sk-ant-test-key-of-calendar-x-wxyz';

beforeEach(() => {
  ssm.reset();
  vi.stubEnv('CALENDAR_KEYS_PATH', PATH);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('a calendar\'s own key in Parameter Store', () => {
  it('is written as a secret under the calendar\'s identifier', async () => {
    ssm.on(PutParameterCommand).resolves({});
    await storeAssistantKey(X, KEY);
    expect(ssm.commandCalls(PutParameterCommand)[0]?.args[0].input).toEqual({ Name: `${PATH}/${X}`, Value: KEY, Type: 'SecureString', Overwrite: true });
  });

  it('is read decrypted, and is null when none is kept', async () => {
    ssm.on(GetParameterCommand).resolves({ Parameter: { Value: KEY } });
    await expect(readStoredAssistantKey(X)).resolves.toBe(KEY);
    expect(ssm.commandCalls(GetParameterCommand)[0]?.args[0].input).toEqual({ Name: `${PATH}/${X}`, WithDecryption: true });

    ssm.on(GetParameterCommand).rejects(new ParameterNotFound({ message: 'Parameter not found', $metadata: {} }));
    await expect(readStoredAssistantKey(X)).resolves.toBeNull();
  });

  it('is deleted, and a key that is not kept is no failure', async () => {
    ssm.on(DeleteParameterCommand).resolves({});
    await removeStoredAssistantKey(X);
    expect(ssm.commandCalls(DeleteParameterCommand)[0]?.args[0].input).toEqual({ Name: `${PATH}/${X}` });

    ssm.on(DeleteParameterCommand).rejects(new ParameterNotFound({ message: 'Parameter not found', $metadata: {} }));
    await expect(removeStoredAssistantKey(X)).resolves.toBeUndefined();
  });

  it('a failure of Parameter Store is thrown', async () => {
    const failure = Object.assign(new Error('refused'), { name: 'AccessDeniedException' });
    ssm.on(PutParameterCommand).rejects(failure);
    ssm.on(GetParameterCommand).rejects(failure);
    ssm.on(DeleteParameterCommand).rejects(failure);
    await expect(storeAssistantKey(X, KEY)).rejects.toBe(failure);
    await expect(readStoredAssistantKey(X)).rejects.toBe(failure);
    await expect(removeStoredAssistantKey(X)).rejects.toBe(failure);
  });

  it('a deployment that names no path fails before Parameter Store is asked', async () => {
    vi.stubEnv('CALENDAR_KEYS_PATH', '');
    expect(() => assistantKeyStoreConfig()).toThrow(AssistantKeyStoreConfigError);
    await expect(storeAssistantKey(X, KEY)).rejects.toThrow('CALENDAR_KEYS_PATH is not set');
    await expect(readStoredAssistantKey(X)).rejects.toBeInstanceOf(AssistantKeyStoreConfigError);
    await expect(removeStoredAssistantKey(X)).rejects.toBeInstanceOf(AssistantKeyStoreConfigError);
    expect(ssm.calls()).toHaveLength(0);

    vi.stubEnv('CALENDAR_KEYS_PATH', PATH);
    expect(() => assistantKeyStoreConfig()).not.toThrow();
  });
});
