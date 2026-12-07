import { deleteParameter, readParameter, writeSecretParameter } from './parameters';

// Where a calendar's own Anthropic API key is kept (docs/CALENDAR_KEYS_ARCHITECTURE.md section 7):
// one parameter of Parameter Store per calendar, named by the calendar's identifier under the path
// the deployment gives in CALENDAR_KEYS_PATH. The module logs nothing and keeps nothing in memory:
// what it reads and writes is a secret. The calendar's identifier always comes from the calendar a
// handler entered or the core chose, never from a request's body.

/** A broken deployment: the path of the calendars' keys is not set. Thrown on use, never at import. */
export class AssistantKeyStoreConfigError extends Error {
  constructor() {
    super('CALENDAR_KEYS_PATH is not set');
    this.name = 'AssistantKeyStoreConfigError';
  }
}

// The name of a calendar's parameter. A calendar's identifier is a ULID, letters and digits alone,
// so it cannot leave the path.
function parameterOf(calendarId: string): string {
  const path = process.env.CALENDAR_KEYS_PATH;
  if (!path) throw new AssistantKeyStoreConfigError();
  return `${path}/${calendarId}`;
}

/** Throws `AssistantKeyStoreConfigError` when the deployment names no path: asked before anything is done. */
export function assistantKeyStoreConfig(): void {
  parameterOf('');
}

/** Keeps `key` as the calendar's own key, in the place of the one it had. */
export async function storeAssistantKey(calendarId: string, key: string): Promise<void> {
  await writeSecretParameter(parameterOf(calendarId), key);
}

/** The calendar's own key, or null when none is kept. A read that fails is thrown. */
export async function readStoredAssistantKey(calendarId: string): Promise<string | null> {
  return readParameter(parameterOf(calendarId));
}

/** Forgets the calendar's own key; no failure when none is kept. */
export async function removeStoredAssistantKey(calendarId: string): Promise<void> {
  await deleteParameter(parameterOf(calendarId));
}
