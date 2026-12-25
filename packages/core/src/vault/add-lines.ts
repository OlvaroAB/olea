/**
 * The one way a line reaches a JSONL log (`ol-egov.141.89.122.213.202.52`, INV-2).
 *
 * Every log under `.olea/` holds many lines in one file. Writing such a file anew replaces it, and
 * a replacement that stops halfway (a full disk, a killed app, a closed lid) takes earlier lines
 * with it. So a line joins a file that exists through `VaultSource.append`, which sends only the
 * new bytes. A first line is written, and a host with no `append` still writes the file anew.
 *
 * The caller holds the path's queue (`./path-queue.ts`) from its read to this call.
 */

import type { VaultPath, VaultSource } from './types.js';

/** The bytes to add: the lines, after one `\n` that closes off a line an earlier stop cut. */
function addition(before: string | null, lines: string): string {
  return before !== null && before.length > 0 && !before.endsWith('\n') ? `\n${lines}` : lines;
}

/**
 * Adds `lines` to the file at `path`. `before` is its text as just read, `null` when there is no
 * file.
 *
 * PROTECTION. Input: a save that stops after part of its bytes are out. Result without it: the file
 * is left holding the first part of its new text, and lines saved earlier that day are gone.
 */
export async function addLines(
  vault: VaultSource,
  path: VaultPath,
  before: string | null,
  lines: string,
): Promise<void> {
  // PROTECTION. Input: a file that exists and reads as empty. Result without it: it is written
  // anew, over whatever a sync program had not yet shown.
  if (before !== null && vault.append !== undefined) {
    await vault.append(path, addition(before, lines));
    return;
  }
  await vault.write(path, (before ?? '') + addition(before, lines));
}

/**
 * {@link addLines}, resolving also when the file holds exactly the new text although the call
 * reported an error. A synced folder can report an error for text that has landed.
 *
 * PROTECTION. Input: a line that reached the file under a save reported as failed. Result without
 * it: the screen stays where it was, she answers again, and one of her two answers goes unheard.
 * A file that cannot be read keeps the error: nobody then knows that the line stands.
 */
export async function addLinesAndLook(
  vault: VaultSource,
  path: VaultPath,
  before: string | null,
  lines: string,
): Promise<void> {
  try {
    await addLines(vault, path, before, lines);
  } catch (error) {
    if (!(await holdsText(vault, path, (before ?? '') + addition(before, lines)))) throw error;
  }
}

async function holdsText(vault: VaultSource, path: VaultPath, text: string): Promise<boolean> {
  try {
    return (await vault.read(path)) === text;
  } catch {
    return false;
  }
}
