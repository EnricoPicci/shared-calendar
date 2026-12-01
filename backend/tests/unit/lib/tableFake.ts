import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, QueryCommand, TransactWriteCommand, type TransactWriteCommandInput } from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';

// A table in memory for the tests of the items that are written in several places at once
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.2): it answers the three commands the module
// sends, and a transaction is all or nothing, as DynamoDB's is. It knows the conditions, the
// updates (`SET #name = :value, …`, `REMOVE #name`, and `ADD #name :value` of a set to a set) and the key conditions of a query (a whole partition, from a
// sort key on, before a sort key, between two, with or without a limit) that the module writes and no other: an
// unknown one fails the test.
//
// The table `mail` is a second table in the same fake, for the erasing of a calendar
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 7.2), which empties both: a command that names
// MAIL_TABLE_FAKE reads and writes it, any other the first table. The erasing reads it with a
// query and deletes its items one by one, the fourth command answered here.

/** The name of the table `mail` of this fake: what a test gives as MAIL_TABLE. */
export const MAIL_TABLE_FAKE = 'mail-fake';

type Item = Record<string, unknown>;
type Write = NonNullable<TransactWriteCommandInput['TransactItems']>[number];
type Conditioned = { ConditionExpression?: string; ExpressionAttributeValues?: Record<string, unknown> };
type Queried = { TableName?: string; KeyConditionExpression?: string; ExpressionAttributeValues: Record<string, unknown>; Limit?: number };

export function tableFake() {
  const ddb = mockClient(DynamoDBDocumentClient);
  const items = new Map<string, Item>();
  const mailItems = new Map<string, Item>();
  const storeOf = (tableName: string | undefined) => (tableName === MAIL_TABLE_FAKE ? mailItems : items);
  const id = (key: { PK?: unknown; SK?: unknown }) => `${String(key.PK)}|${String(key.SK)}`;
  // What another writer does between a request's reads and its transaction, when a test sets it.
  let meanwhile: (() => void | Promise<void>) | null = null;
  // How many more writes (a transaction, a delete) go through before every write fails, when a
  // test sets it: a run cut off half way.
  let writesLeft: number | null = null;
  const countWrite = () => {
    if (writesLeft === null) return;
    if (writesLeft === 0) throw new Error('tableFake: the writes are stopped');
    writesLeft -= 1;
  };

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
      case '#state = :deleting':
        return stored?.state === values[':deleting'];
      case '#state = :active AND #nameKey = :held':
        return stored?.state === values[':active'] && stored?.nameKey === values[':held'];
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
      // The members of a set added to the set an attribute holds, or to none: each member once.
      const added = /^ADD (#\w+) (:\w+)$/.exec(UpdateExpression ?? '');
      if (added && added[1]! in names && values[added[2]!] instanceof Set) {
        const stored = items.get(id(Key as Item)) ?? (Key as Item);
        const name = names[added[1]!]!;
        items.set(id(Key as Item), { ...stored, [name]: new Set([...((stored[name] as Set<unknown> | undefined) ?? []), ...(values[added[2]!] as Set<unknown>)]) });
        return;
      }
      // One attribute taken away.
      const removed = /^REMOVE (#\w+)$/.exec(UpdateExpression ?? '');
      if (removed && removed[1]! in names) {
        const kept = { ...(items.get(id(Key as Item)) ?? (Key as Item)) };
        delete kept[names[removed[1]!]!];
        items.set(id(Key as Item), kept);
        return;
      }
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
    const { ':pk': partition, ':from': from, ':to': to, ':before': before } = input.ExpressionAttributeValues;
    const selects: Record<string, (sk: string) => boolean> = {
      'PK = :pk': () => true,
      'PK = :pk AND SK >= :from': (sk) => sk >= String(from),
      'PK = :pk AND SK < :before': (sk) => sk < String(before),
      'PK = :pk AND SK BETWEEN :from AND :to': (sk) => sk >= String(from) && sk <= String(to),
    };
    const select = selects[input.KeyConditionExpression ?? ''];
    if (!select) throw new Error(`tableFake: unknown key condition ${input.KeyConditionExpression}`);
    return [...storeOf(input.TableName).values()]
      .filter((item) => item.PK === partition && select(String(item.SK)))
      .sort((a, b) => (String(a.SK) < String(b.SK) ? -1 : 1))
      .map((item) => ({ ...item }));
  };

  const install = () => {
    ddb.on(GetCommand).callsFake((input: { TableName?: string; Key: Item }) => ({ Item: storeOf(input.TableName).get(id(input.Key)) }));
    // With a limit, the first items alone, and the key of the last one when more follow.
    ddb.on(QueryCommand).callsFake((input: Queried) => {
      const found = query(input);
      if (input.Limit === undefined || found.length <= input.Limit) return { Items: found };
      const page = found.slice(0, input.Limit);
      return { Items: page, LastEvaluatedKey: { PK: page.at(-1)!.PK, SK: page.at(-1)!.SK } };
    });
    ddb.on(DeleteCommand).callsFake((input: { TableName?: string; Key: Item }) => {
      countWrite();
      storeOf(input.TableName).delete(id(input.Key));
      return {};
    });
    ddb.on(TransactWriteCommand).callsFake(async (input: TransactWriteCommandInput) => {
      const writes = input.TransactItems ?? [];
      await meanwhile?.();
      countWrite();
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
      mailItems.clear();
      meanwhile = null;
      writesLeft = null;
      install();
    },
    /**
     * Lets `left` more writes through, a transaction or a delete each, then fails every write;
     * null lets them all through again.
     */
    stopWritesAfter: (left: number | null) => void (writesLeft = left),
    /** The table `mail`: every item as stored, and one put in. */
    mail: { all: () => [...mailItems.values()], put: (item: Item) => void mailItems.set(id(item), item) },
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
