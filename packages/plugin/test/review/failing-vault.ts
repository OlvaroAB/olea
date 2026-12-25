/** An in-memory vault whose next write can be made to report an error. Synthetic fixtures only. */
import type { VaultPath } from 'olea-core';
import { type MemoryVault, memoryVault } from './memory-vault.js';

export interface FailingVault extends MemoryVault {
  /**
   * The next write whose new text names `text` throws, once. `landed` keeps its bytes all the same;
   * `unread` keeps them too, and the read after it throws as well, so that nobody can see them yet.
   */
  failNextWriteNaming(text: string, how?: 'landed' | 'unread'): void;
}

export function failingVault(): FailingVault {
  const base = memoryVault();
  let armed: { text: string; how: 'landed' | 'unread' | undefined } | null = null;
  let heldReads = 0;
  return {
    ...base,
    async read(path) {
      if (heldReads > 0) {
        heldReads -= 1;
        throw new Error('file is held');
      }
      return base.read(path);
    },
    readBinary: (path) => base.readBinary(path),
    failNextWriteNaming(text, how) {
      armed = { text, how };
    },
    async write(path: VaultPath, content: string) {
      const added = content.slice((base.contentOf(path) ?? '').length);
      if (armed !== null && added.includes(armed.text)) {
        const { how } = armed;
        armed = null;
        if (how !== undefined) await base.write(path, content);
        if (how === 'unread') heldReads = 1;
        throw new Error('vault write failed');
      }
      await base.write(path, content);
    },
  };
}
