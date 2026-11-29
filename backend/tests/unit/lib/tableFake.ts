import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand, type TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';

// A table in memory for the tests of the items that are written in several places at once
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2): it answers the three commands the module
// sends, and a transaction is all or nothing, as DynamoDB's is. It knows the conditions, the
// updates (`SET #name = :value, …`) and the key conditions of a query (a whole partition, from a
// sort key on, between two) that the module writes and no other: an unknown one fails the test.

type Item = Record<string, unknown>;
type Write = NonNullable<TransactWriteCommandInput['TransactItems']>[number];
type Conditioned = { ConditionExpression?: string; ExpressionAttributeValues?: Record<string, unknown> };
type Queried = { KeyConditionExpression?: string; ExpressionAttributeValues: Record<string, unknown> };

export function tableFake() {
  const ddb = mockClient(DynamoDBDocumentClient);
  const items = new Map<string, Item>();
  const id = (key: { PK?: unknown; SK?: unknown }) => `${String(key.PK)}|${String(key.SK)}`;
  // What another writer does between a request's reads and its transaction, when a test sets it.
  let meanwhile: (() => void | Promise<void>) | null = null;

  // Whether the condition of one write holds on the item it names.
  const holds = (part: Conditioned, stored: Item | undefined): boolean => {
    const values = part.ExpressionAttributeValues ?? {};
    switch (part.ConditionExpression) {
      case undefined:
        return true;
      case 'attribute_not_exists(PK)':
        return stored === undefined;
      case '#version = :current':
        return stored?.version === values[':current'];
      case '#state = :active':
        return stored?.state === values[':active'];
      case '#state = :accepted AND #role = :user':
        return stored?.state === values[':accepted'] && stored?.role === values[':user'];
      default:
        throw new Error(`tableFake: unknown condition ${part.ConditionExpression}`);
    }
  };

  const apply = (write: Write): void => {
    if (write.Put) items.set(id(write.Put.Item as Item), { ...(write.Put.Item as Item) });
    if (write.Delete) items.delete(id(write.Delete.Key as Item));
    if (write.Update) {
      const { Key, UpdateExpression, ExpressionAttributeNames: names = {}, ExpressionAttributeValues: values = {} } = write.Update;
      if (!UpdateExpression?.startsWith('SET ')) throw new Error(`tableFake: unknown update ${UpdateExpression}`);
      const set = UpdateExpression.slice('SET '.length).split(', ').map((part) => {
        const [name, value] = part.split(' = ') as [string, string];
        if (!(name in names) || !(value in values)) throw new Error(`tableFake: unknown update ${UpdateExpression}`);
        return [names[name]!, values[value]] as const;
      });
      const key = Key as Item;
      items.set(id(key), { ...(items.get(id(key)) ?? key), ...Object.fromEntries(set) });
    }
  };

  // The items of one partition a key condition selects, in the order of their sort keys.
  const query = (input: Queried): Item[] => {
    const { ':pk': partition, ':from': from, ':to': to } = input.ExpressionAttributeValues;
    const selects: Record<string, (sk: string) => boolean> = {
      'PK = :pk': () => true,
      'PK = :pk AND SK >= :from': (sk) => sk >= String(from),
      'PK = :pk AND SK BETWEEN :from AND :to': (sk) => sk >= String(from) && sk <= String(to),
    };
    const select = selects[input.KeyConditionExpression ?? ''];
    if (!select) throw new Error(`tableFake: unknown key condition ${input.KeyConditionExpression}`);
    return [...items.values()]
      .filter((item) => item.PK === partition && select(String(item.SK)))
      .sort((a, b) => (String(a.SK) < String(b.SK) ? -1 : 1))
      .map((item) => ({ ...item }));
  };

  const install = () => {
    ddb.on(GetCommand).callsFake((input: { Key: Item }) => ({ Item: items.get(id(input.Key)) }));
    ddb.on(QueryCommand).callsFake((input: Queried) => ({ Items: query(input) }));
    ddb.on(TransactWriteCommand).callsFake(async (input: TransactWriteCommandInput) => {
      const writes = input.TransactItems ?? [];
      await meanwhile?.();
      const reasons = writes.map((write) => {
        const part = (write.Put ?? write.Update ?? write.Delete ?? write.ConditionCheck) as Conditioned & { Item?: Item; Key?: Item };
        return { Code: holds(part, items.get(id(part.Item ?? part.Key ?? {}))) ? 'None' : 'ConditionalCheckFailed' };
      });
      if (reasons.some((reason) => reason.Code !== 'None')) {
        throw new TransactionCanceledException({ $metadata: {}, message: 'Transaction cancelled', CancellationReasons: reasons });
      }
      writes.forEach(apply);
      return {};
    });
  };

  return {
    ddb,
    /** Empties the table and answers the three commands again. */
    reset: () => {
      ddb.reset();
      items.clear();
      meanwhile = null;
      install();
    },
    /**
     * Runs `other` just before each transaction is judged, as a writer that got there first; null
     * stops it. A writer that sends a transaction of its own stops itself first, or it would run
     * again before that one.
     */
    meanwhile: (other: (() => void | Promise<void>) | null) => void (meanwhile = other),
    /** Every item, as stored. */
    all: () => [...items.values()],
    get: (PK: string, SK: string) => items.get(id({ PK, SK })),
    put: (item: Item) => void items.set(id(item), item),
    remove: (PK: string, SK: string) => void items.delete(id({ PK, SK })),
    /** The transactions sent, each as its list of writes. */
    transactions: () => ddb.commandCalls(TransactWriteCommand).map((call) => call.args[0].input.TransactItems ?? []),
  };
}
