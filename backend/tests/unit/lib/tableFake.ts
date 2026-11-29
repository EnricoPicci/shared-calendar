import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand, type TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';

// A table in memory for the tests of the items that are written in several places at once
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2): it answers the three commands the module
// sends, and a transaction is all or nothing, as DynamoDB's is. It knows the conditions the
// module writes and no other: an unknown one fails the test.

type Item = Record<string, unknown>;
type Write = NonNullable<TransactWriteCommandInput['TransactItems']>[number];
type Conditioned = { ConditionExpression?: string; ExpressionAttributeValues?: Record<string, unknown> };

export function tableFake() {
  const ddb = mockClient(DynamoDBDocumentClient);
  const items = new Map<string, Item>();
  const id = (key: { PK?: unknown; SK?: unknown }) => `${String(key.PK)}|${String(key.SK)}`;
  // What another writer does between a request's reads and its transaction, when a test sets it.
  let meanwhile: (() => void) | null = null;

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
      default:
        throw new Error(`tableFake: unknown condition ${part.ConditionExpression}`);
    }
  };

  const apply = (write: Write): void => {
    if (write.Put) items.set(id(write.Put.Item as Item), { ...(write.Put.Item as Item) });
    if (write.Delete) items.delete(id(write.Delete.Key as Item));
    if (write.Update) {
      const key = write.Update.Key as Item;
      items.set(id(key), { ...(items.get(id(key)) ?? key), version: write.Update.ExpressionAttributeValues?.[':next'] });
    }
  };

  const install = () => {
    ddb.on(GetCommand).callsFake((input: { Key: Item }) => ({ Item: items.get(id(input.Key)) }));
    ddb.on(QueryCommand).callsFake((input: { ExpressionAttributeValues: Record<string, unknown> }) => ({
      Items: [...items.values()].filter((item) => item.PK === input.ExpressionAttributeValues[':pk']).sort((a, b) => (String(a.SK) < String(b.SK) ? -1 : 1)),
    }));
    ddb.on(TransactWriteCommand).callsFake((input: TransactWriteCommandInput) => {
      const writes = input.TransactItems ?? [];
      meanwhile?.();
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
    /** Runs `other` just before each transaction is judged, as a writer that got there first; null stops it. */
    meanwhile: (other: (() => void) | null) => void (meanwhile = other),
    /** Every item, as stored. */
    all: () => [...items.values()],
    get: (PK: string, SK: string) => items.get(id({ PK, SK })),
    put: (item: Item) => void items.set(id(item), item),
    /** The transactions sent, each as its list of writes. */
    transactions: () => ddb.commandCalls(TransactWriteCommand).map((call) => call.args[0].input.TransactItems ?? []),
  };
}
