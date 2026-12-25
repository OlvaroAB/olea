/**
 * Reading the **whole** review log out of the vault (C5.2, D-020).
 *
 * The one piece of I/O the session pipeline does beyond reading notes, kept in
 * its own thin file so `replay.ts` and `suspension.ts` stay pure functions over
 * entries and so a caller that already holds the log (the workbench, a test)
 * can skip this entirely.
 *
 * ## Whole, not windowed
 *
 * The streak only cares about recent days, but scheduling state and suspension
 * cannot be read that way: an instrument reviewed four months ago still has the
 * state that review produced, and a suspend from last term is still in force. A
 * windowed read would silently un-suspend it and silently reset its schedule to
 * "never reviewed", which is the worst kind of bug — it looks like new material.
 * The Today panel (`plugin/today/data-source.ts`) takes this same read.
 *
 * So this reads every log file it can see, and takes the folder listing as its
 * only discovery mechanism. The listing goes through `../vault/list-folder.ts`,
 * which reaches `.olea/reviews/` on `ObsidianSource` via its adapter walk
 * (`listUnder`) rather than `list()`, which never sees a dot folder there
 * (`ol-egov.141.89.10.52`). A host with neither route still sees nothing, so
 * `additionalPaths` stays: pass the files a caller knows exist by name (this
 * device's own, via `reviewLogPath`).
 *
 * ## Tolerant, per line
 *
 * `parseReviewLog` already guarantees that one bad line costs that line and
 * nothing else, and nothing here throws a file away wholesale. `invalidLines`
 * is surfaced for diagnostics; a crash-truncated final line is the expected
 * case, not corruption. What the files then say is
 * `../review-log/reading.ts`'s: this module only finds and reads them.
 */

import type { ReviewLogEntry } from 'olea-contracts';
import type { DisputeLogRecord } from '../review-log/contest-record.js';
import { REVIEW_LOG_FOLDER } from '../review-log/path.js';
import {
  type ReviewLogFileContent,
  type ReviewLogReading,
  readReviewLogContents,
} from '../review-log/reading.js';
import { listFolder } from '../vault/list-folder.js';
import type { VaultPath, VaultSource } from '../vault/types.js';

/** The extension every C5.2 log file carries. */
export const REVIEW_LOG_EXTENSION = 'jsonl';

export interface ReadReviewLogHistoryOptions {
  /**
   * Folder to list. Defaults to `.olea/reviews/`.
   *
   * Overridable for exactly one reason, and it is not "point the product
   * somewhere else": a harness may keep a *synthetic* history in its own
   * namespace and want it composed. The write side's guard against synthetic
   * records reaching `.olea/` is a separate mechanism and is untouched by this
   * option — this reads, it does not write.
   */
  readonly folder?: VaultPath;
  /** Files the caller knows by name, for hosts whose `list` hides the folder. Deduplicated against the listing. */
  readonly additionalPaths?: readonly VaultPath[];
  /**
   * When set, a file that exists but cannot be read is named in
   * `unreadableFiles` and left out, rather than failing the whole read.
   */
  readonly skipUnreadableFiles?: boolean;
}

export interface ReviewLogHistory {
  /** Every entry but disputes, each once by `eventId`, in `../review-log/merge.ts`'s order. */
  readonly entries: readonly ReviewLogEntry[];
  /** Dispute events, each once. */
  readonly disputes: readonly DisputeLogRecord[];
  /** Lines that did not parse, with the file they came from. Diagnostics only. */
  readonly invalidLines: ReviewLogReading['invalidLines'];
  /** Ids that different entries carry, with the lines they stand on (`../review-log/merge.ts` says which counts). */
  readonly conflicts: ReviewLogReading['conflicts'];
  /** Files found to exist, sorted. */
  readonly files: readonly VaultPath[];
  /** The log files the folder listing named; empty when the host cannot list the folder. */
  readonly listedFiles: readonly VaultPath[];
  /** Files among `files` that could not be read (`skipUnreadableFiles` only). */
  readonly unreadableFiles: readonly VaultPath[];
}

/** Every review-log entry the vault can show us, each once and in order. */
export async function readReviewLogHistory(
  vault: VaultSource,
  options: ReadReviewLogHistoryOptions = {},
): Promise<ReviewLogHistory> {
  const folder = options.folder ?? REVIEW_LOG_FOLDER;

  let listedFiles: readonly VaultPath[] = [];
  try {
    // `listFolder`, not `vault.list`: on `ObsidianSource` only `listUnder` can see `.olea/reviews/`
    // (`ol-egov.141.89.10.52`); a non-dot harness folder still goes through plain `list`.
    listedFiles = await listFolder(vault, folder, { extensions: [REVIEW_LOG_EXTENSION] });
  } catch {
    // A host that refuses to list a dot-prefixed folder is an expected case,
    // not an error condition — `additionalPaths` is the guaranteed route.
  }
  const paths = new Set<VaultPath>([...(options.additionalPaths ?? []), ...listedFiles]);

  const contents: ReviewLogFileContent[] = [];
  const files: VaultPath[] = [];
  const unreadableFiles: VaultPath[] = [];

  for (const path of [...paths].sort()) {
    if (!(await vault.exists(path))) continue;
    files.push(path);
    try {
      contents.push({ path, content: await vault.read(path) });
    } catch (error) {
      if (options.skipUnreadableFiles !== true) throw error;
      unreadableFiles.push(path);
    }
  }

  const reading = readReviewLogContents(contents);
  return {
    entries: reading.records,
    disputes: reading.disputes,
    invalidLines: reading.invalidLines,
    conflicts: reading.conflicts,
    files,
    listedFiles,
    unreadableFiles,
  };
}
