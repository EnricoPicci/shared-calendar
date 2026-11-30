// The items of the one calendar of before several calendars, found and deleted by their old keys
// (docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.7). The new code never reads them, and they hold
// personal data: the appointments with their notes and usernames. Called by scripts/old-items.sh,
// which resolves the tables and asks the operator before a deletion.
//
//   node scripts/old-items.mjs count <calendar table> <mail table>
//       prints how many old items each kind has, then "total <n>"
//   node scripts/old-items.mjs delete <calendar table> <mail table> <n>
//       counts again, refuses unless the total is <n>, deletes those items one by one, then
//       counts once more and prints what is left, "total 0" when nothing is
//
// Only the keys are read (a Scan that projects PK and SK), and only the kinds and their counts
// are printed: never a key, which would name a person's identifier, never an item's content.
// The old keys are the list OLD_ITEMS below, as the one-calendar code wrote them: the item layout
// of docs/MULTI_CALENDAR_ARCHITECTURE.md section 10.7, read from the git tag of that release
// (backend/src/lib/calendarDb.ts, calendarEvents.ts and mailDb.ts). The script
// refuses to run when an entry of that list could match a key of the new layout (PROTECTED):
// the calendars' list, a calendar's name, a calendar's items and a person's items. What expires
// by itself is left alone: the old daily marks and counts of the table mail, and the table
// assistant, whose items all expire.
//
// DYNAMODB_URL points the client at DynamoDB Local; without it the SDK uses the real endpoint of
// AWS_REGION with the operator's own AWS login. An error prints its name only and exits 1.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { pathToFileURL } from 'node:url';

/**
 * The old layout, one entry per kind of item: its table (`calendar` or `mail`), its name as
 * printed, and its key: a fixed `pk`, or a `pkPrefix` followed by an identifier; with `sk` when
 * the sort key was fixed too.
 */
export const OLD_ITEMS = [
  { table: 'calendar', kind: 'LOCK', pk: 'LOCK', sk: 'LOCK' },
  { table: 'calendar', kind: 'SETTINGS', pk: 'SETTINGS', sk: 'SETTINGS' },
  { table: 'calendar', kind: 'TYPE', pk: 'TYPE' },
  { table: 'calendar', kind: 'PATTERN', pk: 'PATTERN' },
  { table: 'calendar', kind: 'OVERRIDE', pk: 'OVERRIDE' },
  { table: 'calendar', kind: 'WINDOW', pk: 'WINDOW' },
  { table: 'calendar', kind: 'APPT', pk: 'APPT' },
  { table: 'calendar', kind: 'EVENT', pk: 'EVENT' },
  { table: 'calendar', kind: 'APPTID#…', pkPrefix: 'APPTID#', sk: 'APPTID' },
  { table: 'calendar', kind: 'DELETEDUSER#…', pkPrefix: 'DELETEDUSER#', sk: 'DELETEDUSER' },
  { table: 'mail', kind: 'SETTINGS of the daily mail', pk: 'SETTINGS', sk: 'SETTINGS' },
];

/** The partition keys of the new layout, which the script must never touch: fixed, or by prefix. */
export const PROTECTED = [{ pk: 'CALENDARS' }, { pkPrefix: 'CALNAME#' }, { pkPrefix: 'CAL#' }, { pkPrefix: 'PERSON#' }];

// Whether some partition key could be matched by both: two fixed keys when equal, a fixed key and
// a prefix when the key starts with it, two prefixes when one starts with the other.
function overlaps(a, b) {
  if (a.pk !== undefined && b.pk !== undefined) return a.pk === b.pk;
  if (a.pk !== undefined) return a.pk.startsWith(b.pkPrefix);
  if (b.pk !== undefined) return b.pk.startsWith(a.pkPrefix);
  return a.pkPrefix.startsWith(b.pkPrefix) || b.pkPrefix.startsWith(a.pkPrefix);
}

/** The kinds of `list` that could match a protected key: empty when the list is safe to run. */
export function unsafeKinds(list = OLD_ITEMS, guarded = PROTECTED) {
  return list.filter((entry) => guarded.some((key) => overlaps(entry, key))).map((entry) => entry.kind);
}

/** The kind of the old layout an item of `table` with these keys belongs to, or undefined. */
export function kindOf(table, PK, SK, list = OLD_ITEMS) {
  const entry = list.find(
    (e) =>
      e.table === table &&
      (e.pk !== undefined ? PK === e.pk : PK.startsWith(e.pkPrefix) && PK.length > e.pkPrefix.length) &&
      (e.sk === undefined || SK === e.sk),
  );
  return entry?.kind;
}

// Every old item of one table, as { kind, key }, read with a consistent Scan of the keys only.
async function findOld(client, table, tableName) {
  const found = [];
  let start;
  do {
    const page = await client.send(
      new ScanCommand({
        TableName: tableName,
        ProjectionExpression: '#pk, #sk',
        ExpressionAttributeNames: { '#pk': 'PK', '#sk': 'SK' },
        ConsistentRead: true,
        ExclusiveStartKey: start,
      }),
    );
    for (const item of page.Items ?? []) {
      const kind = kindOf(table, String(item.PK), String(item.SK));
      if (kind) found.push({ table, tableName, kind, key: { PK: item.PK, SK: item.SK } });
    }
    start = page.LastEvaluatedKey;
  } while (start);
  return found;
}

/** Both tables' old items: the calendar's first, then the mail's. */
export async function findAll(client, calendarTable, mailTable) {
  const calendar = await findOld(client, 'calendar', calendarTable);
  const mail = await findOld(client, 'mail', mailTable);
  return [...calendar, ...mail];
}

/** The lines printed for a count: one per kind of the list, in its order, then the total. */
export function report(found, list = OLD_ITEMS) {
  const lines = list.map((e) => `${e.table.padEnd(9)}${e.kind.padEnd(28)}${found.filter((f) => f.table === e.table && f.kind === e.kind).length}`);
  return [...lines, `total ${found.length}`];
}

/** Deletes each found item by its key, ten at a time. */
export async function deleteAll(client, found) {
  for (let i = 0; i < found.length; i += 10) {
    await Promise.all(found.slice(i, i + 10).map((f) => client.send(new DeleteCommand({ TableName: f.tableName, Key: f.key }))));
  }
}

async function main(argv) {
  const [action, calendarTable, mailTable, expected] = argv;
  const usage =
    (action === 'count' && argv.length === 3) || (action === 'delete' && argv.length === 4 && /^\d+$/.test(expected ?? ''));
  if (!usage || !calendarTable || !mailTable) {
    console.error('usage: node scripts/old-items.mjs count <calendar table> <mail table> | delete <calendar table> <mail table> <n>');
    return 2;
  }
  const unsafe = unsafeKinds();
  if (unsafe.length > 0) {
    console.error(`refused: these kinds could match a key of the new layout: ${unsafe.join(', ')}`);
    return 2;
  }
  const endpoint = process.env.DYNAMODB_URL || undefined;
  const client = DynamoDBDocumentClient.from(new DynamoDBClient(endpoint ? { endpoint } : {}));
  try {
    const found = await findAll(client, calendarTable, mailTable);
    if (action === 'delete') {
      if (found.length !== Number(expected)) {
        console.error(`refused: ${found.length} old items found now, not ${expected}. Nothing was deleted.`);
        return 1;
      }
      await deleteAll(client, found);
      console.log(`${found.length} deleted. Counted again:`);
      const left = await findAll(client, calendarTable, mailTable);
      console.log(report(left).join('\n'));
      return left.length === 0 ? 0 : 1;
    }
    console.log(report(found).join('\n'));
    return 0;
  } catch (err) {
    console.error(err instanceof Error ? err.name : 'UnknownError');
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
