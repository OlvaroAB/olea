/**
 * A write whose error is checked against the file (`ol-egov.141.89.122.213.202.52`).
 *
 * A synced folder can report an error for a write whose text has landed. The two event logs ask
 * the file once before they believe such an error, inside the path's queue: the caller holds it.
 */

import type { VaultPath, VaultSource } from './types.js';

/**
 * Writes `text` to `path`. Resolves when the write did, or when the file holds exactly `text`
 * although the write reported an error; otherwise rejects with that error.
 *
 * PROTECTION. Input: a line that reached the file under a write reported as failed. Result without
 * it: the screen stays where it was, she answers again, and one of her two answers goes unheard.
 * A file that cannot be read keeps the error: nobody then knows that the line stands.
 */
export async function writeAndLook(
  vault: VaultSource,
  path: VaultPath,
  text: string,
): Promise<void> {
  try {
    await vault.write(path, text);
  } catch (error) {
    if (!(await holdsText(vault, path, text))) throw error;
  }
}

async function holdsText(vault: VaultSource, path: VaultPath, text: string): Promise<boolean> {
  try {
    return (await vault.read(path)) === text;
  } catch {
    return false;
  }
}
