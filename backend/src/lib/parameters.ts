import { DeleteParameterCommand, GetParameterCommand, ParameterNotFound, PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';

// AWS Systems Manager Parameter Store: one named parameter read, written or deleted. The module
// knows nothing of what the parameter is for, keeps nothing in memory and logs nothing: the value
// it reads or writes is a secret.

// Built once per container and reused across invocations. SSM_ENDPOINT points at the fake
// Parameter Store of the local stack; in the cloud the template sets it to '' and the SDK default
// applies.
export const ssmClient = new SSMClient({ endpoint: process.env.SSM_ENDPOINT || undefined });

/**
 * The value of the parameter `name`, decrypted when it is a `SecureString`, or `null` when no
 * such parameter exists. Any other failure (the read refused, the service unreachable) is thrown
 * as the AWS SDK gave it.
 */
export async function readParameter(name: string): Promise<string | null> {
  try {
    const result = await ssmClient.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
    return result.Parameter?.Value ?? null;
  } catch (err) {
    if (err instanceof ParameterNotFound) return null;
    throw err;
  }
}

/**
 * Writes the secret `value` as the parameter `name`, a `SecureString` encrypted with the account's
 * default key for Parameter Store, in the place of the value it held if it existed. A failure is
 * thrown as the AWS SDK gave it.
 */
export async function writeSecretParameter(name: string, value: string): Promise<void> {
  await ssmClient.send(new PutParameterCommand({ Name: name, Value: value, Type: 'SecureString', Overwrite: true }));
}

/**
 * Deletes the parameter `name`. One that does not exist is no failure: the call can be repeated.
 * Any other failure is thrown as the AWS SDK gave it.
 */
export async function deleteParameter(name: string): Promise<void> {
  try {
    await ssmClient.send(new DeleteParameterCommand({ Name: name }));
  } catch (err) {
    if (err instanceof ParameterNotFound) return;
    throw err;
  }
}
