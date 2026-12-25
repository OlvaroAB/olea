/**
 * `ObsidianSource` — `VaultSource` over Obsidian's `Vault` API (P1-T03, A2.1,
 * A2.2). This file, together with `main.ts`, is the only place in the whole
 * monorepo permitted to import `obsidian` — see INV-1, `scripts/check-inv1.mjs`,
 * and `biome.json`'s `noRestrictedImports` override for `packages/core` and
 * `packages/contracts`.
 *
 * This class imports `obsidian` as a runtime value (`TFile`, for `watch`),
 * which has no entry point outside a real Obsidian install, so vitest can
 * load it only with that module mocked:
 * `obsidian-source-hidden-paths.spec.ts` does, driving the class over fake
 * hosts. What a real host's index and adapter actually do is still checked
 * by hand against a real vault; `FolderSource`'s tests cover the shared
 * `VaultSource` contract this class also implements. `listUnder` below
 * delegates its whole algorithm to
 * `./dot-folder-walk.js`, an `obsidian`-free module against a narrow
 * structural adapter type, precisely so that one capability IS unit-testable
 * — see `dot-folder-walk.spec.ts` (`ol-2zfj.44`). `read`, `readBinary`,
 * `write`, `exists` and `firstSeen` delegate the same way to
 * `./hidden-path-fallback.js` (`ol-egov.141.89.10.57`): the vault index is
 * asked first and anything it resolves goes through the vault API exactly as
 * before; only a hidden (dot-segment) path it does not resolve falls back to
 * the raw adapter, so every `.olea/` store works whether or not a real host's
 * index knows dot paths. That module's doc states the rule;
 * `hidden-path-fallback.spec.ts` runs it against both host shapes.
 */

import { type App, TFile, type Vault } from 'obsidian';
import {
  isVaultPath,
  type ListOptions,
  type Unsubscribe,
  type VaultEvent,
  type VaultPath,
  type VaultSource,
} from 'olea-core';
import { listUnderViaAdapter } from './dot-folder-walk.js';
import {
  appendVaultText,
  readVaultBinary,
  readVaultText,
  vaultFileExists,
  vaultFileFirstSeen,
  writeVaultText,
} from './hidden-path-fallback.js';

export class ObsidianSource implements VaultSource {
  private readonly vault: Vault;

  constructor(app: App) {
    this.vault = app.vault;
  }

  private assertVaultPath(path: VaultPath): void {
    if (!isVaultPath(path)) {
      throw new Error(`ObsidianSource: not a valid vault path: ${JSON.stringify(path)}`);
    }
  }

  async list(options: ListOptions = {}): Promise<readonly VaultPath[]> {
    if (options.under !== undefined && !isVaultPath(options.under)) {
      throw new Error(`ObsidianSource.list: invalid 'under' path: ${options.under}`);
    }
    const under = options.under;
    const extensions = options.extensions?.map((ext) => ext.toLowerCase());

    const paths = this.vault
      .getFiles()
      .map((file) => file.path)
      .filter((path) =>
        under === undefined ? true : path === under || path.startsWith(`${under}/`),
      )
      .filter((path) => {
        if (extensions === undefined) return true;
        const dot = path.lastIndexOf('.');
        const ext = dot > 0 ? path.slice(dot + 1).toLowerCase() : undefined;
        return ext !== undefined && extensions.includes(ext);
      });

    // `VaultSource.list` promises a stable, sorted order regardless of what
    // order `getFiles()` happens to enumerate in.
    return paths.sort();
  }

  async read(path: VaultPath): Promise<string> {
    this.assertVaultPath(path);
    // `vault.read`, not `vault.cachedRead`: this result feeds the
    // read-modify-write round trip (INV-2), and `cachedRead` is documented as
    // "use this if you only want to display the content to the user" — it
    // may serve a stale in-memory cache. `read` always goes to disk, which is
    // the only source of truth a round-trip can be checked against. The
    // hidden-path fallback keeps that: `adapter.read` also goes to disk.
    return readVaultText(this.vault, path);
  }

  async readBinary(path: VaultPath): Promise<Uint8Array> {
    this.assertVaultPath(path);
    return new Uint8Array(await readVaultBinary(this.vault, path));
  }

  async write(path: VaultPath, content: string): Promise<void> {
    if (!isVaultPath(path)) {
      throw new Error(`ObsidianSource.write: not a valid vault path: ${JSON.stringify(path)}`);
    }
    await writeVaultText(this.vault, path, content);
  }

  async append(path: VaultPath, data: string): Promise<void> {
    if (!isVaultPath(path)) {
      throw new Error(`ObsidianSource.append: not a valid vault path: ${JSON.stringify(path)}`);
    }
    await appendVaultText(this.vault, path, data);
  }

  async exists(path: VaultPath): Promise<boolean> {
    if (!isVaultPath(path)) return false;
    return vaultFileExists(this.vault, path);
  }

  /**
   * `VaultSource.delete` (`ol-ppxj.15`, promoted from F7.4's narrow
   * `VaultDeletePort` — `packages/plugin/src/privacy/obsidian-adapters.ts`
   * used to build this over `app.vault.adapter.remove` outside this class
   * entirely; that adapter is now gone, folded in here).
   *
   * Goes straight to `this.vault.adapter` (Obsidian's raw filesystem
   * adapter) rather than through `TFile`/`vault.delete`, on purpose: this
   * class's own `list()` never enumerates a dot-prefixed folder
   * (`.olea/reviews/`, `.olea/misconceptions/`, `.olea/drafts/` all are),
   * so a path this class cannot list must still be deletable by exact path
   * — which the adapter's raw `remove` supports and the `TFile`-based API
   * does not (it requires the file to already be known to the vault
   * index). A no-op, never a throw, when the path is already gone.
   */
  async delete(path: VaultPath): Promise<void> {
    if (!isVaultPath(path)) {
      throw new Error(`ObsidianSource: not a valid vault path: ${JSON.stringify(path)}`);
    }
    if (!(await this.vault.adapter.exists(path))) return;
    await this.vault.adapter.remove(path);
  }

  /**
   * `VaultSource.removeEmptyFolder` (`ol-egov.141.8.9`). Goes straight to
   * `this.vault.adapter.rmdir` (the same raw adapter `delete()` and
   * `listUnder()` above already use), passing `recursive: false` — Obsidian's
   * own non-recursive form, documented as requiring the folder to already be
   * empty; a non-empty folder rejects, which this method never catches, so
   * the refusal reaches the caller unchanged. A no-op, never a throw, when
   * the folder is already gone.
   */
  async removeEmptyFolder(path: VaultPath): Promise<void> {
    if (!isVaultPath(path)) {
      throw new Error(`ObsidianSource: not a valid vault path: ${JSON.stringify(path)}`);
    }
    if (!(await this.vault.adapter.exists(path))) return;
    await this.vault.adapter.rmdir(path, false);
  }

  /**
   * ARRIVE-1 (`ol-4pue`): `VaultSource.firstSeen`, over `TFile.stat.ctime` —
   * Obsidian's own record of when it first saw the file (epoch ms), which is
   * the best "arrival" signal this host exposes and is not the same thing as
   * a raw filesystem birthtime (Obsidian sets it itself and keeps it across
   * the moves/renames a raw fs stat would not survive). `null` for a path
   * that does not resolve to a file — no exception, matching the interface
   * doc's "absence is a first-class outcome," same as `exists`. A hidden path
   * the index does not know reads the raw adapter's stat ctime instead
   * (`ol-egov.141.89.10.57`).
   */
  async firstSeen(path: VaultPath): Promise<number | null> {
    if (!isVaultPath(path)) return null;
    return vaultFileFirstSeen(this.vault, path);
  }

  /**
   * Enumerate a caller-named DOT-PREFIXED subtree — the `ObsidianSource` half
   * of the gap `ol-yk1c` (C5.2a) and `FolderSource.listUnder` (`ol-df19`,
   * DF-19) both name. `this.vault.getFiles()` (what `list()` above is built
   * on) never returns dot-prefixed paths at all — a real Obsidian host
   * limitation, not a choice this file makes — so `list({ under: '.olea/...'
   * })` always came back empty on a real vault regardless of what was
   * actually on disk. This method goes around `getFiles()` entirely and
   * walks `this.vault.adapter.list()` (the raw filesystem adapter, same one
   * `delete()` above already uses for the same reason) recursively from
   * `dotPath` as the walk's root, so `.olea` is never "seen" as an entry to
   * skip — it is simply where the walk starts.
   *
   * Matches `FolderSource.listUnder`'s contract exactly: `dotPath` must be
   * dot-prefixed (guards against accidental use on an ordinary folder —
   * plain subtree restriction is `list({ under })`'s job); a dot-entry
   * nested *inside* `dotPath` is still skipped, so this cannot smuggle
   * `.obsidian/` or `.trash/` content out through some deeper path; a
   * missing subtree returns `[]` rather than throwing; results come back in
   * the same stable sorted order. Not part of the `VaultSource` contract —
   * see the interface doc's own note that this capability is currently
   * source-specific.
   */
  async listUnder(
    dotPath: VaultPath,
    options: { readonly extensions?: readonly string[] } = {},
  ): Promise<readonly VaultPath[]> {
    return listUnderViaAdapter(this.vault.adapter, dotPath, options);
  }

  /**
   * Subscribes to the vault's own `create` | `modify` | `delete` | `rename`
   * events (C1.5) and maps them onto `VaultEvent`, forwarding only file
   * events (folder create/modify/delete/rename are not part of this
   * contract's surface). `rename`'s `oldPath` argument maps directly onto
   * `VaultEvent.oldPath`, which is the one case Obsidian gives us that
   * `FolderSource` cannot (`node:fs.watch` never reports the old name).
   */
  watch(handler: (event: VaultEvent) => void): Unsubscribe {
    const refs = [
      this.vault.on('create', (file) => {
        if (file instanceof TFile) handler({ kind: 'create', path: file.path });
      }),
      this.vault.on('modify', (file) => {
        if (file instanceof TFile) handler({ kind: 'modify', path: file.path });
      }),
      this.vault.on('delete', (file) => {
        if (file instanceof TFile) handler({ kind: 'delete', path: file.path });
      }),
      this.vault.on('rename', (file, oldPath) => {
        if (file instanceof TFile) handler({ kind: 'rename', path: file.path, oldPath });
      }),
    ];

    let closed = false;
    return () => {
      if (closed) return;
      closed = true;
      for (const ref of refs) this.vault.offref(ref);
    };
  }
}
