import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// What a file of the walk asks of the local stack itself, not of the page.

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..');

// The local accounts' passwords (docs/COMMANDS.md section 3): each account is named by the part
// of its address before the @.
export const PASSWORDS = {
  alice: 'Alice-Local-Pass-1!',
  admin: 'Admin-Local-Pass-1!',
  bruno: 'Bruno-Local-Pass-1!',
  carla: 'Carla-Local-Pass-1!',
  dario: 'Dario-Local-Pass-1!',
  superuser: 'Super-Local-Pass-1!',
} as const;
export type Who = keyof typeof PASSWORDS;
export const addressOf = (who: Who): string => `${who}@example.com`;

// The state docs/FRONTEND_WALK.md section 1 asks for, made before the first check of a file
// (frontend/scripts/walk-reset.mjs): a file never starts from what another one left.
export function useReset(): void {
  beforeAll(() => {
    const done = spawnSync(process.execPath, [resolve(REPO, 'frontend', 'scripts', 'walk-reset.mjs')], { cwd: REPO, encoding: 'utf8' });
    if (done.status !== 0) throw new Error(`The reset failed:\n${done.stdout}\n${done.stderr}`);
  }, 120_000);
}

// The code cognito-local made for an account that asked for a new password. It sends no mail:
// until the code is used it is in the pool's file under backend/.cognito/db, as the account's
// `ConfirmationCode`. Undefined when the account has none.
export function confirmationCodeOf(email: string): string | undefined {
  const folder = resolve(REPO, 'backend', '.cognito', 'db');
  for (const file of readdirSync(folder).filter((name) => name.startsWith('local_') && name.endsWith('.json'))) {
    const pool = JSON.parse(readFileSync(resolve(folder, file), 'utf8')) as { Users?: Record<string, { Attributes?: { Name: string; Value: string }[]; ConfirmationCode?: string }> };
    for (const user of Object.values(pool.Users ?? {})) {
      if (user.Attributes?.some((attribute) => attribute.Name === 'email' && attribute.Value === email) && user.ConfirmationCode) return user.ConfirmationCode;
    }
  }
  return undefined;
}
