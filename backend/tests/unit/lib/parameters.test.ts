import { DeleteParameterCommand, GetParameterCommand, ParameterNotFound, PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { mockClient } from 'aws-sdk-client-mock';
import { deleteParameter, readParameter, writeSecretParameter } from '../../../src/lib/parameters';

const ssm = mockClient(SSMClient);
const NAME = '/shared-calendar-api/anthropic-api-key';
const notFound = () => new ParameterNotFound({ message: 'Parameter not found', $metadata: {} });
const denied = (action: string) => Object.assign(new Error(`not authorized to perform ssm:${action}`), { name: 'AccessDeniedException' });

beforeEach(() => {
  ssm.reset();
});

describe('readParameter', () => {
  it('asks for the one parameter, decrypted, and gives its value', async () => {
    ssm.on(GetParameterCommand).resolves({ Parameter: { Name: NAME, Type: 'SecureString', Value: 'the-value' } });

    await expect(readParameter(NAME)).resolves.toBe('the-value');

    expect(ssm.commandCalls(GetParameterCommand)).toHaveLength(1);
    expect(ssm.commandCalls(GetParameterCommand)[0]?.args[0].input).toEqual({ Name: NAME, WithDecryption: true });
  });

  it('gives null when the parameter does not exist', async () => {
    ssm.on(GetParameterCommand).rejects(notFound());

    await expect(readParameter(NAME)).resolves.toBeNull();
  });

  it('gives null when the answer carries no value', async () => {
    ssm.on(GetParameterCommand).resolves({});

    await expect(readParameter(NAME)).resolves.toBeNull();
  });

  it('throws any other failure as the AWS SDK gave it', async () => {
    const failure = denied('GetParameter');
    ssm.on(GetParameterCommand).rejects(failure);

    await expect(readParameter(NAME)).rejects.toBe(failure);
  });
});

describe('writeSecretParameter', () => {
  it('writes the value as a SecureString, over the one that was there', async () => {
    ssm.on(PutParameterCommand).resolves({ Version: 2 });

    await expect(writeSecretParameter(NAME, 'the-value')).resolves.toBeUndefined();

    expect(ssm.commandCalls(PutParameterCommand)).toHaveLength(1);
    expect(ssm.commandCalls(PutParameterCommand)[0]?.args[0].input).toEqual({ Name: NAME, Value: 'the-value', Type: 'SecureString', Overwrite: true });
  });

  it('throws a failure as the AWS SDK gave it', async () => {
    const failure = denied('PutParameter');
    ssm.on(PutParameterCommand).rejects(failure);

    await expect(writeSecretParameter(NAME, 'the-value')).rejects.toBe(failure);
  });
});

describe('deleteParameter', () => {
  it('deletes the one parameter', async () => {
    ssm.on(DeleteParameterCommand).resolves({});

    await expect(deleteParameter(NAME)).resolves.toBeUndefined();

    expect(ssm.commandCalls(DeleteParameterCommand)).toHaveLength(1);
    expect(ssm.commandCalls(DeleteParameterCommand)[0]?.args[0].input).toEqual({ Name: NAME });
  });

  it('is done when the parameter does not exist', async () => {
    ssm.on(DeleteParameterCommand).rejects(notFound());

    await expect(deleteParameter(NAME)).resolves.toBeUndefined();
  });

  it('throws any other failure as the AWS SDK gave it', async () => {
    const failure = denied('DeleteParameter');
    ssm.on(DeleteParameterCommand).rejects(failure);

    await expect(deleteParameter(NAME)).rejects.toBe(failure);
  });
});

describe('the client', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('talks to AWS by default, and to the address of SSM_ENDPOINT when the local stack gives one', async () => {
    vi.stubEnv('SSM_ENDPOINT', '');
    vi.resetModules();
    const cloud = await import('../../../src/lib/parameters');
    expect(cloud.ssmClient.config.endpointProvider).toBeDefined();
    expect(await cloud.ssmClient.config.endpoint?.()).toBeUndefined();

    vi.stubEnv('SSM_ENDPOINT', 'http://fake-parameters:9231');
    vi.resetModules();
    const local = await import('../../../src/lib/parameters');
    expect(await local.ssmClient.config.endpoint?.()).toMatchObject({ hostname: 'fake-parameters', port: 9231, protocol: 'http:' });
  });
});
