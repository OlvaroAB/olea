/**
 * The one guard on where accepting a draft may write (INV-2, INV-6).
 *
 * A materializer reads its target as text, inserts a block and writes it back. On anything but a
 * markdown note that rewrites the file as text, so its bytes are lost. Both materializers call
 * this before their first read.
 */
import type { VaultPath } from 'olea-core';
import { isMarkdown } from '../ingestion/processed-revisions/current-revisions.js';

/**
 * A draft named a file that is not a markdown note. Deliberately not a
 * `StaleSourceRevisionError`: nothing about the draft is rejected, it stays pending.
 */
export class NotANoteError extends Error {
  constructor(caller: string) {
    // No path in the message: an error nobody catches reaches the console (D-005).
    super(`${caller}: the draft's target is not a markdown note; nothing was read or written`);
    this.name = 'NotANoteError';
  }
}

export function assertNoteTarget(path: VaultPath, caller: string): void {
  if (!isMarkdown(path)) throw new NotANoteError(caller);
}
