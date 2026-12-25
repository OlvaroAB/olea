/**
 * Merges review-log records from any number of sources — typically one file
 * per device for the same day (C5.2) — into one deduplicated,
 * deterministically ordered list, **without any coordination** between the
 * devices that produced them (this bead's own acceptance clause).
 *
 * `eventId` is the merge key (contracts' review-log.ts doc): two records
 * that share an `eventId` are the same event, however many times, in
 * whatever file, in whatever order they were seen — every occurrence after
 * the first is dropped. Sorting the surviving records by `(instant,
 * deviceId, eventId)` rather than by input order is what makes the merge
 * order-independent: `merge(a, b)`, `merge(b, a)`, and
 * `merge(a, b, a, b)` all produce the exact same array. That is the concrete
 * property the "two-device same-day merge" acceptance criterion tests —
 * idempotent and commutative with zero coordination between devices.
 *
 * **The total order, ruled 2026-08-26 (`ol-egov.20`, no `[D-*]` alias
 * assigned).** `(instant, deviceId, eventId)`, all three ascending:
 *
 * 1. **`instant`** — `Date.parse(timestamp)`. Does almost all the work: two
 *    events far enough apart in wall-clock time never reach the tiebreak.
 * 2. **`deviceId`** — a stable per-device id, ascending lexicographically.
 *    Only reached when two records share an instant exactly.
 * 3. **`eventId`** — ascending lexicographically, same as before this
 *    ruling. Only reached when two records from the *same* device (or two
 *    untagged sources) share an instant, which the deviceId step cannot
 *    break.
 *
 * **Where the device id comes from, and why this is not a schema change.**
 * C5.2 already puts one device's day in its own file, named
 * `<date>.<deviceId>.jsonl` (`./path.ts`). The device id therefore already
 * exists, in the file name — nothing is added to the persisted event, and
 * `ReviewLogEntry` is untouched. `{@link TaggedMergeSource}` is the shape a
 * caller uses to carry that filename-derived id the short distance from "the
 * path I read" to "the source I am merging"; a caller that does not have (or
 * does not care about) a device id may still pass a bare
 * `readonly ReviewLogEntry[]`, exactly as before this ruling — it is treated
 * as carrying the empty string, which reproduces the pre-ruling
 * `(instant, eventId)` order exactly. `./reading.ts` tags each file it
 * is given this way, and is what every reader of the files goes through.
 *
 * A duplicated `eventId` that reaches this function tagged with two
 * *different* device ids (the same event content already synced onto more
 * than one device's own file) is tagged, for tiebreak purposes, with the
 * **lexicographically smallest** of the device ids it was seen under —
 * computed independently of which source happened to be read first, so that
 * edge case cannot reintroduce the input-order-dependence this whole ruling
 * exists to remove.
 *
 * **Clock skew.** This function has no clock and does no correction — it
 * sorts the `timestamp` each record already carries, and a device whose
 * clock runs minutes fast or slow shifts **every one of that device's
 * events by the same wholesale offset**, not selectively. That can genuinely
 * interleave a skewed device's events with another device's around the
 * boundary of what a later consumer treats as one sitting (a burst of
 * reviews close together in time) — sorting by wall-clock instant cannot
 * distinguish "actually interleaved in time" from "looks interleaved because
 * one clock is wrong", and nothing in this module tries to. What the
 * deviceId tiebreak *does* guarantee, skew or no skew: for a **fixed** set of
 * timestamps, the fold is the same array every time, regardless of which
 * device's file was read first. A sitting-clustering consumer reading the
 * folded order therefore sees one deterministic clustering per set of
 * events, never a clustering that flips depending on file read order — see
 * `merge.spec.ts`'s clock-skew describe block for the test that pins this
 * down.
 *
 * **Two different entries under one `eventId`** are a conflict: named in
 * {@link MergeReviewLogResult.conflicts} with every entry that carries the id,
 * never dropped in silence, never rewritten, and never a reason to lose the
 * rest of the log. One id is one act of hers, and one act counts once, at the
 * time of its first line and with her last word (the knowledge model's
 * "Recorded learning evidence", [D-824]: capture repeats idempotently by event
 * identity, and the original event keeps its original position).
 *
 *   - **They say the same thing**, and differ only in what is worked out at the
 *     moment of writing ({@link SET_AT_THE_WRITE}): one act, written again. The
 *     **earliest** counts, once. That is the pair a retry used to leave (she
 *     tapped Next, the entry was written, the write after it failed, she tapped
 *     Next again): she did answer, and she answered then.
 *   - **They are answers to one instrument that say different things at
 *     different times**: she chose again on a screen that had not moved, because
 *     the first save looked as if it had failed. Every try takes the time of its
 *     own tap, so the latest line carries her last word; when it was, how long
 *     the question had been open and what Olea believed are the first line's.
 *   - **Anything else** (two choices at one time, which is a line changed by
 *     hand; another instrument; a suspend against an unsuspend): **neither**
 *     counts. The log cannot say which of them happened, so nothing is claimed
 *     from either. `./reading.ts` reports both as lines it could not use.
 *
 * **Every kind of entry merges the same way (D-020).** Suspend and unsuspend
 * events are merged alongside review events with no special case: `eventId`
 * idempotency applies identically, so two devices that saw the same suspension
 * collapse it to one event, while a suspend on one device and an unsuspend on
 * another are two distinct events and both survive. Deciding which of those
 * *won* is not the merger's job — that is the projection's
 * (`./suspension.ts`), over a list this function has already put in
 * chronological order.
 */

import type { ReviewLogEntry } from 'olea-contracts';

export interface MergeReviewLogResult {
  /** Deduplicated entries, sorted by `(timestamp instant, deviceId, eventId)` — see the module doc. */
  readonly records: readonly ReviewLogEntry[];
  /** `eventId`s that appeared more than once across the merged inputs — detected, not swallowed. */
  readonly duplicateEventIds: readonly string[];
  /** Ids that more than one *different* entry carries, sorted by id — see the module doc. */
  readonly conflicts: readonly ReviewLogConflict[];
}

/** One `eventId` that different entries carry. */
export interface ReviewLogConflict {
  readonly eventId: string;
  /** Every different entry under the id, earliest first. At least two. */
  readonly entries: readonly ReviewLogEntry[];
  /** What stands in `records` for them, see the module doc; `null` when nothing does. */
  readonly counted: ReviewLogEntry | null;
}

/**
 * One source's records, tagged with the stable id of the device that wrote
 * them. See the module doc: the id lives in the C5.2 file name, never in the
 * persisted event, so tagging a source costs no schema change.
 */
export interface TaggedMergeSource {
  readonly deviceId: string;
  readonly records: readonly ReviewLogEntry[];
}

/**
 * What one call to {@link mergeReviewLogRecords} accepts for a single source:
 * either a bare record array (no known device id — the pre-ruling shape,
 * still fully supported) or a {@link TaggedMergeSource}.
 */
export type MergeSource = readonly ReviewLogEntry[] | TaggedMergeSource;

function isTaggedSource(source: MergeSource): source is TaggedMergeSource {
  return !Array.isArray(source);
}

function recordsOf(source: MergeSource): readonly ReviewLogEntry[] {
  return isTaggedSource(source) ? source.records : source;
}

function deviceIdOf(source: MergeSource): string {
  return isTaggedSource(source) ? source.deviceId : '';
}

function sameContent(a: ReviewLogEntry, b: ReviewLogEntry): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The fields that are worked out when an entry is written, so that writing one
 * act a second time changes them: when, how long the card had been open, what
 * Olea believed just before, and the label only the first review of an item
 * carries. A field that is not named here makes two entries contradict each
 * other, so a field added later is never waved through by this list.
 */
const SET_AT_THE_WRITE: ReadonlySet<string> = new Set([
  'timestamp',
  'durationMs',
  'masteryAtTime',
  'origin',
]);

function whatItSays(entry: ReviewLogEntry): string {
  return JSON.stringify(Object.entries(entry).filter(([field]) => !SET_AT_THE_WRITE.has(field)));
}

/** Two lines of one answer: the same kind of entry, in the same form, about the same instrument. */
function sameAnswer(a: ReviewLogEntry, b: ReviewLogEntry): boolean {
  return (
    a.kind === 'review' &&
    b.kind === 'review' &&
    a.instrumentId === b.instrumentId &&
    a.schemaVersion === b.schemaVersion
  );
}

/** What `last` says, with everything that belongs to the moment of writing taken from `first`. */
function saidLastAtTheFirstTime(first: ReviewLogEntry, last: ReviewLogEntry): ReviewLogEntry {
  return Object.fromEntries([
    ...Object.entries(last).filter(([field]) => !SET_AT_THE_WRITE.has(field)),
    ...Object.entries(first).filter(([field]) => SET_AT_THE_WRITE.has(field)),
  ]) as unknown as ReviewLogEntry;
}

/** What counts for one id's different entries, earliest first — see the module doc. */
function countedOf(entries: readonly ReviewLogEntry[]): ReviewLogEntry | null {
  const first = entries[0];
  const last = entries.at(-1);
  if (first === undefined || last === undefined) return null;
  if (new Set(entries.map(whatItSays)).size === 1) return first;
  // PROTECTION. Input: two choices at the latest time, or an id that also stands on another
  // question. Result without it: the order of two lines of one time decides what she is told she
  // chose, or an answer to one question is taken for her last word on another.
  const latest = entries.filter((e) => Date.parse(e.timestamp) === Date.parse(last.timestamp));
  if (new Set(latest.map(whatItSays)).size > 1) return null;
  if (!entries.every((entry) => sameAnswer(entry, first))) return null;
  return saidLastAtTheFirstTime(first, last);
}

/** Resolves one id's different entries. The same answer in whatever order they were read. */
function conflictOf(eventId: string, found: readonly ReviewLogEntry[]): ReviewLogConflict {
  const entries = [...found].sort((a, b) => {
    const byInstant = Date.parse(a.timestamp) - Date.parse(b.timestamp);
    if (byInstant !== 0) return byInstant;
    return JSON.stringify(a) < JSON.stringify(b) ? -1 : 1;
  });
  return { eventId, entries, counted: countedOf(entries) };
}

/**
 * The single-device projection of the ruled total order `(instant, deviceId,
 * eventId)` — compares by `(instant, eventId)` only, dropping the middle
 * term. That is a sound projection, not an approximation, whenever every
 * record being compared shares one deviceId: the deviceId step in the full
 * comparator only ever *breaks a tie*, so for two records tagged with the
 * same id (including the implicit `''` every bare-array source carries,
 * see the module doc) it can never distinguish them and dropping it changes
 * nothing about the result.
 *
 * Exported so a caller that genuinely has no device id to sort by — a
 * single-device array, or an array already merged elsewhere so any distinct
 * device identity has already been folded away — shares this module's ruled
 * order instead of keeping a private copy that silently falls one step
 * behind the next time the order itself moves (`ol-2jod.15`: exactly that
 * had already happened once, when `ol-egov.20` added the `deviceId` term
 * here and `session/replay.ts` kept its own pre-ruling `(instant, eventId)`
 * comparator).
 */
export function compareByInstantThenEventId(a: ReviewLogEntry, b: ReviewLogEntry): number {
  const instantA = Date.parse(a.timestamp);
  const instantB = Date.parse(b.timestamp);
  if (instantA !== instantB) return instantA - instantB;
  return a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0;
}

export function mergeReviewLogRecords(...sources: readonly MergeSource[]): MergeReviewLogResult {
  const byEventId = new Map<string, ReviewLogEntry>();
  // The smallest deviceId this eventId has been seen tagged with, across all
  // sources — see the module doc on why "smallest" rather than "first seen".
  const deviceIdByEventId = new Map<string, string>();
  const duplicateEventIds = new Set<string>();
  const differing = new Map<string, ReviewLogEntry[]>();

  for (const source of sources) {
    const deviceId = deviceIdOf(source);
    for (const record of recordsOf(source)) {
      const prior = byEventId.get(record.eventId);
      if (prior !== undefined) {
        duplicateEventIds.add(record.eventId);
        const found = differing.get(record.eventId) ?? [prior];
        if (!found.some((entry) => sameContent(entry, record))) {
          differing.set(record.eventId, [...found, record]);
        }
      } else {
        byEventId.set(record.eventId, record);
      }
      const priorDevice = deviceIdByEventId.get(record.eventId);
      if (priorDevice === undefined || deviceId < priorDevice) {
        deviceIdByEventId.set(record.eventId, deviceId);
      }
    }
  }

  // PROTECTION. Input: two different entries under one id. Result without it:
  // whichever file was read first decides what she is told she did.
  const conflicts = [...differing]
    .map(([eventId, found]) => conflictOf(eventId, found))
    .sort((a, b) => (a.eventId < b.eventId ? -1 : 1));
  for (const { eventId, counted } of conflicts) {
    if (counted === null) byEventId.delete(eventId);
    else byEventId.set(eventId, counted);
  }

  const records = [...byEventId.values()].sort((a, b) => {
    const instantA = Date.parse(a.timestamp);
    const instantB = Date.parse(b.timestamp);
    if (instantA !== instantB) return instantA - instantB;
    const deviceA = deviceIdByEventId.get(a.eventId) ?? '';
    const deviceB = deviceIdByEventId.get(b.eventId) ?? '';
    if (deviceA !== deviceB) return deviceA < deviceB ? -1 : 1;
    // deviceId ties (including both '') fall through to the shared
    // (instant, eventId) projection — see compareByInstantThenEventId.
    return compareByInstantThenEventId(a, b);
  });

  return { records, duplicateEventIds: [...duplicateEventIds].sort(), conflicts };
}
