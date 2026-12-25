/**
 * The one reading of the review log (C5.2, D-020).
 *
 * Every reader that takes more than one line's worth of her log takes it from
 * here, so that they agree on what the log says:
 *
 *   - an event that stands twice (within one file, or in two) is one event,
 *     by `eventId`;
 *   - events are in the order `./merge.ts` rules, with the device id each file
 *     is named for (`./path.ts`) breaking a same-instant tie;
 *   - two different events under one `eventId` are refused, by the merge;
 *   - a line that cannot be read (damaged, cut off, or of a later schema
 *     version) is reported with its file and never costs the lines around it.
 *
 * Pure, over text someone else read: see `../session/history.ts` for the walk
 * over a vault.
 */

import type { ReviewLogEntry } from 'olea-contracts';
import type { VaultPath } from '../vault/types.js';
import type { DisputeLogRecord } from './contest-record.js';
import { mergeReviewLogRecords, type TaggedMergeSource } from './merge.js';
import { type InvalidReviewLogLine, parseReviewLog } from './parse.js';

export interface ReviewLogFileContent {
  readonly path: VaultPath;
  readonly content: string;
}

export interface ReviewLogReading {
  /** Every event but disputes, each once, in the merge's order. */
  readonly records: readonly ReviewLogEntry[];
  /** Dispute events, each once, in the same order (`./parse.ts` says why they stand apart). */
  readonly disputes: readonly DisputeLogRecord[];
  readonly invalidLines: readonly {
    readonly path: VaultPath;
    readonly line: InvalidReviewLogLine;
  }[];
  /** `eventId`s that stood more than once. */
  readonly duplicateEventIds: readonly string[];
}

const DAY_FILE_RE = /^\d{4}-\d{2}-\d{2}\.(.+)\.jsonl$/;

/** The device a `<date>.<deviceId>.jsonl` file is named for; `''` for any other name. */
function deviceIdOfLogPath(path: VaultPath): string {
  return DAY_FILE_RE.exec(path.slice(path.lastIndexOf('/') + 1))?.[1] ?? '';
}

export function readReviewLogContents(files: readonly ReviewLogFileContent[]): ReviewLogReading {
  const sources: TaggedMergeSource[] = [];
  const invalidLines: { path: VaultPath; line: InvalidReviewLogLine }[] = [];

  for (const { path, content } of files) {
    const parsed = parseReviewLog(content);
    sources.push({
      deviceId: deviceIdOfLogPath(path),
      records: [...parsed.records, ...parsed.disputes],
    });
    for (const line of parsed.invalidLines) invalidLines.push({ path, line });
  }

  const merged = mergeReviewLogRecords(...sources);
  const records: ReviewLogEntry[] = [];
  const disputes: DisputeLogRecord[] = [];
  for (const entry of merged.records) {
    if (entry.kind === 'dispute') disputes.push(entry);
    else records.push(entry);
  }
  return { records, disputes, invalidLines, duplicateEventIds: merged.duplicateEventIds };
}
