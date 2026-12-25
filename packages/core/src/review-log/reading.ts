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
 *   - two different entries under one `eventId` are named as a conflict, with
 *     the lines they stand on. `./merge.ts` says which of them counts; where
 *     neither does, both are also among the lines that could not be read, so a
 *     reader that already treats such a line as "not known" treats these so;
 *   - a line that cannot be read (damaged, cut off, or of a later schema
 *     version) is reported with its file and never costs the lines around it.
 *
 * Pure, over text someone else read: see `../session/history.ts` for the walk
 * over a vault.
 */

import type { ReviewLogEntry } from 'olea-contracts';
import type { VaultPath } from '../vault/types.js';
import type { DisputeLogRecord } from './contest-record.js';
import { mergeReviewLogRecords, type ReviewLogConflict, type TaggedMergeSource } from './merge.js';
import { type InvalidReviewLogLine, parseReviewLog } from './parse.js';

export interface ReviewLogFileContent {
  readonly path: VaultPath;
  readonly content: string;
}

/** A line of the log, with the file it stands in. */
export interface ReviewLogFileLine {
  readonly path: VaultPath;
  readonly line: InvalidReviewLogLine;
}

export interface ReviewLogFileConflict extends ReviewLogConflict {
  /** Every line that carries the id, in file order. */
  readonly lines: readonly ReviewLogFileLine[];
}

export interface ReviewLogReading {
  /** Every event but disputes, each once, in the merge's order. */
  readonly records: readonly ReviewLogEntry[];
  /** Dispute events, each once, in the same order (`./parse.ts` says why they stand apart). */
  readonly disputes: readonly DisputeLogRecord[];
  readonly invalidLines: readonly ReviewLogFileLine[];
  /** `eventId`s that stood more than once. */
  readonly duplicateEventIds: readonly string[];
  /** Ids that different entries carry (`./merge.ts` says which counts). */
  readonly conflicts: readonly ReviewLogFileConflict[];
}

const DAY_FILE_RE = /^\d{4}-\d{2}-\d{2}\.(.+)\.jsonl$/;

/** The device a `<date>.<deviceId>.jsonl` file is named for; `''` for any other name. */
function deviceIdOfLogPath(path: VaultPath): string {
  return DAY_FILE_RE.exec(path.slice(path.lastIndexOf('/') + 1))?.[1] ?? '';
}

/** The lines that carry `eventId`. Only ever asked about an id in conflict, so it reads the text again. */
function linesCarrying(
  files: readonly ReviewLogFileContent[],
  eventId: string,
): readonly ReviewLogFileLine[] {
  const written = JSON.stringify(eventId);
  return files.flatMap(({ path, content }) =>
    content.split('\n').flatMap((raw, index) => {
      if (!raw.includes(written)) return [];
      const { records, disputes } = parseReviewLog(raw);
      if (![...records, ...disputes].some((entry) => entry.eventId === eventId)) return [];
      const reason = `different entries carry the eventId ${written}`;
      return [{ path, line: { lineNumber: index + 1, raw, reason } }];
    }),
  );
}

export function readReviewLogContents(files: readonly ReviewLogFileContent[]): ReviewLogReading {
  const sources: TaggedMergeSource[] = [];
  const invalidLines: ReviewLogFileLine[] = [];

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
  const conflicts = merged.conflicts.map((conflict) => ({
    ...conflict,
    lines: linesCarrying(files, conflict.eventId),
  }));
  for (const { counted, lines } of conflicts) if (counted === null) invalidLines.push(...lines);

  return {
    records,
    disputes,
    invalidLines,
    duplicateEventIds: merged.duplicateEventIds,
    conflicts,
  };
}
