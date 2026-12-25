/**
 * The D7.1 review-log writer (C5.2, P2-T03, INV-4).
 *
 * This is the cornerstone INV-4 exists to protect: the record cannot be
 * backfilled, so every append here (a) stamps the fields the schema reserves
 * for the writer (`schemaVersion`, `eventId`, and — since D-020 — `kind` for
 * review records; contracts' review-log.ts doc), (b) validates the *whole*
 * record against its own frozen schema before a single byte reaches the vault,
 * and (c) only ever adds bytes to the target file, never rewrites any that were
 * already there (INV-2).
 *
 * **Two writers, one append path (D-020).** `appendReviewLogRecord` writes
 * review events and `appendSuspendRecord` writes suspend/unsuspend events, into
 * the same daily file, through the same `appendEntryLine` below. They differ
 * only in which schema validates them and which fields are stamped versus
 * supplied; the durability discipline described here is shared, not copied.
 *
 * **Why (c) needs care beyond "read then write the concatenation":** if a
 * previous append was interrupted mid-write (crash, killed app), the file on
 * disk can end without its terminating `\n` — the last line is a partial
 * JSON fragment. Concatenating this append's line directly onto that would
 * weld a well-formed record onto garbage, corrupting the *new* line too and
 * making it unrecoverable along with the old one. Instead, exactly one `\n`
 * is added first to close the corrupt line off as its own (still-corrupt,
 * still fully present) line — the same "extend, never rewrite" technique
 * `../uid/stamp.ts`'s `appendEmptyEntry` uses for an unterminated frontmatter
 * entry, for the identical reason: every pre-existing byte survives,
 * unmodified, as a literal prefix of the new content. `../review-log/parse.ts`
 * is what makes that corrupt line harmless: it fails schema validation and
 * is reported, not thrown, while every record before and after it is intact.
 */

import {
  type DisputeLogRecord,
  disputeLogRecord,
  type ExplainBackOfferLogRecord,
  type ExplainBackOfferTrigger,
  type ExplainBackPromptShape,
  explainBackOfferLogRecord,
  type MisconceptionObservedLogRecord,
  misconceptionObservedLogRecord,
  REVIEW_LOG_SCHEMA_VERSION,
  type RetrospectiveOfferLogRecord,
  type ReviewLogEntry,
  type ReviewLogRecord,
  retrospectiveOfferLogRecord,
  reviewLogEntry,
  reviewLogRecord,
  type SourceRegisteredLogRecord,
  type SuccessionLogRecord,
  type SuspendLogRecord,
  sourceRegisteredLogRecord,
  successionLogRecord,
  suspendLogRecord,
  type VerdictLogRecord,
  verdictLogRecord,
} from 'olea-contracts';
import { readReviewLogHistory } from '../session/history.js';
import { listFolder } from '../vault/list-folder.js';
import { withPathQueue } from '../vault/path-queue.js';
import type { VaultPath, VaultSource } from '../vault/types.js';
import { writeContentRecord } from './content-store.js';
import type { DisputeLogRecordInput } from './contest-record.js';
import { mergeReviewLogRecords } from './merge.js';
import { parseReviewLog } from './parse.js';
import { REVIEW_LOG_FOLDER, reviewLogPath } from './path.js';
import {
  type PassagesShownInView,
  type PracticeExplanationLogRecord,
  practiceExplanationForAttempt,
  practiceExplanationSupportShown,
} from './practice-explanation.js';
import { readReviewLogFile } from './read.js';

export type { DisputeLogRecordInput } from './contest-record.js';

/**
 * Every `ReviewLogRecord` field the caller supplies; the writer stamps the
 * rest. `kind` is stamped, not asked for: `appendReviewLogRecord` writes review
 * events and only review events, so letting a caller pass `kind` would only
 * ever create the possibility of it passing the wrong one.
 */
export type ReviewLogRecordInput = Omit<ReviewLogRecord, 'schemaVersion' | 'eventId' | 'kind'>;

/**
 * Every `SuspendLogRecord` field the caller supplies (D-020, F2.6).
 *
 * `kind` **is** part of the input here, unlike above — it is the caller's
 * actual decision, `'suspend'` or `'unsuspend'`, not a constant the writer
 * knows. Unsuspending is a second appended event, never a retraction of the
 * first, so both directions go through this same call.
 */
export type SuspendLogRecordInput = Omit<SuspendLogRecord, 'schemaVersion' | 'eventId'>;

/**
 * Every `VerdictLogRecord` field the caller supplies; the writer stamps the
 * rest (`ol-548w`, INV-6). `kind` is stamped, not asked for — the same reason
 * `ReviewLogRecordInput` stamps it: this writer produces verdict events and
 * only verdict events.
 */
export type VerdictLogRecordInput = Omit<VerdictLogRecord, 'schemaVersion' | 'eventId' | 'kind'>;

/**
 * Every `SuccessionLogRecord` field the caller supplies (`[D-133]`); the
 * writer stamps the rest. `kind` is stamped, not asked for — the same
 * reason `VerdictLogRecordInput` stamps it: this writer produces succession
 * events and only succession events.
 */
export type SuccessionLogRecordInput = Omit<
  SuccessionLogRecord,
  'schemaVersion' | 'eventId' | 'kind'
>;

export interface AppendReviewLogOptions {
  /**
   * Stable per-install identifier. Becomes part of the file name (C5.2: one
   * file per day per device) — never written into the record itself, since
   * the schema doesn't carry a device field and doesn't need one: `eventId`
   * alone is what makes a two-device merge idempotent (contracts' doc).
   */
  readonly deviceId: string;
  /** Event id generator, injectable for deterministic tests. Defaults to `crypto.randomUUID()`. */
  readonly generateEventId?: () => string;
}

/** {@link appendReviewLogRecord}'s options: what every append takes, plus what makes a named review safe to write again. */
export interface AppendReviewOptions extends AppendReviewLogOptions {
  /**
   * Her log as the caller has just read it, when it names the review's id
   * itself (`generateEventId`): a review already there under that id is
   * returned and nothing is written. The day file is checked either way; this
   * is what finds an answer written before midnight and tried again after it.
   */
  readonly loggedEntries?: readonly ReviewLogEntry[];
}

export interface AppendReviewLogResult {
  /**
   * The full, validated record the log holds for this review (schemaVersion
   * and eventId included): the one just written, or, when the log already held
   * a review under the id the caller named, that one as it was written.
   */
  readonly record: ReviewLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

export interface AppendSuspendLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: SuspendLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

export interface AppendVerdictLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: VerdictLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

export interface AppendSuccessionLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: SuccessionLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

export interface AppendDisputeLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: DisputeLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

/**
 * Every `RetrospectiveOfferLogRecord` field the caller supplies (`[D-134]`
 * Q5); the writer stamps the rest. `kind` **is** part of the input, unlike
 * `ReviewLogRecordInput`/`VerdictLogRecordInput`/`SuccessionLogRecordInput` —
 * the same reason `SuspendLogRecordInput` carries it: which of the three
 * (`retrospective-offered`/`-opened`/`-dismissed`) happened is the caller's
 * actual decision, not a constant this writer knows.
 */
export type RetrospectiveOfferLogRecordInput = Omit<
  RetrospectiveOfferLogRecord,
  'schemaVersion' | 'eventId'
>;

export interface AppendRetrospectiveOfferLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: RetrospectiveOfferLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

/**
 * Every `ExplainBackOfferLogRecord` field the caller supplies (`[D-178 /
 * LOG-3]` item 2); the writer stamps the rest. `kind` **is** part of the
 * input, unlike `ReviewLogRecordInput`/`VerdictLogRecordInput` — the same
 * reason `SuspendLogRecordInput`/`RetrospectiveOfferLogRecordInput` carry it:
 * which of `'explain-back-offered'`/`'explain-back-declined'` happened is the
 * caller's actual decision, not a constant this writer knows.
 */
export type ExplainBackOfferLogRecordInput = Omit<
  ExplainBackOfferLogRecord,
  'schemaVersion' | 'eventId'
>;

export interface AppendExplainBackOfferLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: ExplainBackOfferLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

/**
 * Every `MisconceptionObservedLogRecord` field the caller supplies (`[D-202]`,
 * `ol-egov.92`); the writer stamps the rest. `kind` is stamped, not asked
 * for — this writer produces `misconception-observed` events and only those,
 * the same reason `ReviewLogRecordInput`/`VerdictLogRecordInput`/
 * `SuccessionLogRecordInput` stamp `kind` above. `misconceptionId` is ALSO
 * stamped, not supplied — see this function's own doc for why the mint
 * happens here rather than at the call site.
 */
export type MisconceptionObservedLogRecordInput = Omit<
  MisconceptionObservedLogRecord,
  'schemaVersion' | 'kind' | 'eventId' | 'misconceptionId'
>;

export interface AppendMisconceptionObservedOptions extends AppendReviewLogOptions {
  /** Misconception id generator, injectable for deterministic tests. Defaults to `crypto.randomUUID()` — the same default `packages/core/src/misconception/events.ts`'s `buildObservationEvent` already uses for its own `generateMisconceptionId` option. */
  readonly generateMisconceptionId?: () => string;
}

export interface AppendMisconceptionObservedLogResult {
  /** The full, validated record the log holds for this pick (schemaVersion, eventId and misconceptionId included). */
  readonly record: MisconceptionObservedLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

/**
 * Every `SourceRegisteredLogRecord` field the caller supplies ([D-226]
 * ruling 1); the writer stamps the rest. `kind` is stamped, not asked for —
 * the same reason `ReviewLogRecordInput`/`VerdictLogRecordInput`/
 * `SuccessionLogRecordInput` stamp it: this writer produces
 * `source-registered` events and only those.
 */
export type SourceRegisteredLogRecordInput = Omit<
  SourceRegisteredLogRecord,
  'schemaVersion' | 'eventId' | 'kind'
>;

export interface AppendSourceRegisteredLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: SourceRegisteredLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

/**
 * The contracts `nonAttemptLogRecordV5` shape (`[D-273]`, F5.7), read off the
 * current union rather than imported by name — the same record, narrowed on
 * its own `kind` literal.
 */
type NonAttemptLogRecord = Extract<ReviewLogEntry, { readonly kind: 'non-attempt' }>;

/**
 * Every non-attempt field the caller supplies (`[D-273]`, `[D-306]`); the
 * writer stamps the rest. `kind` is stamped, not asked for — there is one
 * non-attempt kind whichever way she left the prompt (`[D-306]`), so the
 * caller has no choice to make and no field through which to say which exit
 * she took.
 */
export type NonAttemptLogRecordInput = Omit<
  NonAttemptLogRecord,
  'schemaVersion' | 'eventId' | 'kind'
>;

export interface AppendNonAttemptLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: NonAttemptLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

/**
 * The contracts `explainBackSetAsideLogRecordV6` shape (`[D-416]`), read off
 * the current union and narrowed on its own `kind` literal, the same way
 * `NonAttemptLogRecord` above is.
 */
type ExplainBackSetAsideLogRecord = Extract<
  ReviewLogEntry,
  { readonly kind: 'explain-back-set-aside' }
>;

/**
 * Every set-aside field the caller supplies (`[D-416]`); the writer stamps
 * `schemaVersion`, `kind`, `eventId` and `acceptance` — there is one
 * acceptance value for this kind, so the caller has no choice to make.
 */
export type ExplainBackSetAsideLogRecordInput = Omit<
  ExplainBackSetAsideLogRecord,
  'schemaVersion' | 'eventId' | 'kind' | 'acceptance'
>;

export interface AppendExplainBackSetAsideLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: ExplainBackSetAsideLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

/**
 * The contracts `explainBackFeedbackShownLogRecordV6` shape (`[D-460]`), read
 * off the current union and narrowed on its own `kind` literal, the same way
 * `ExplainBackSetAsideLogRecord` above is.
 */
type ExplainBackFeedbackShownLogRecord = Extract<
  ReviewLogEntry,
  { readonly kind: 'explain-back-feedback-shown' }
>;

/**
 * Every feedback-exposure-marker field the caller supplies (`[D-460]`): the
 * time, the question and the attempt. The writer stamps `schemaVersion`,
 * `kind` and `eventId`.
 */
export type ExplainBackFeedbackShownLogRecordInput = Omit<
  ExplainBackFeedbackShownLogRecord,
  'schemaVersion' | 'eventId' | 'kind'
>;

export interface AppendExplainBackFeedbackShownLogResult {
  /** The full, validated record actually written (schemaVersion and eventId included). */
  readonly record: ExplainBackFeedbackShownLogRecord;
  /** The vault path it was appended to. */
  readonly path: VaultPath;
}

function defaultGenerateEventId(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * True when the review log already holds an ordinary review of `instrumentId`
 * — the `[D-391]` derivation `appendReviewLogRecord`'s origin doc describes,
 * scanning every device's file under `REVIEW_LOG_FOLDER` rather than trusting
 * a store that can vanish (the paper record's own hand-off list, which
 * disappears with the paper file — the exact fragility `[D-391]` names).
 *
 * Only `kind: 'review'` entries count: a suspend, verdict, succession or
 * dispute event naming the same instrument is not a review of it. Any prior
 * review counts, whichever `origin` it carries or lacks — the question is
 * only ever "has this instrument been reviewed before", never "was it
 * reviewed a particular way".
 *
 * A listing failure (a host that cannot walk a dot-prefixed folder at all) is
 * treated as "found nothing", the same degraded-not-fatal posture
 * `packages/plugin/src/today/data-source.ts`'s `readReviewHistory` already
 * takes for the identical listing call — never a thrown error out of a write
 * path, and never a reason this function's caller cannot proceed with the
 * append itself. It does mean a host in that degraded state can mislabel a
 * second review as a first on the device that cannot see the first review's
 * file; that gap belongs to the listing capability (`ol-yk1c`), not to this
 * derivation.
 */
async function hasEarlierReviewForInstrument(
  vault: VaultSource,
  instrumentId: string,
): Promise<boolean> {
  let paths: readonly VaultPath[];
  try {
    paths = await listFolder(vault, REVIEW_LOG_FOLDER, { extensions: ['jsonl'] });
  } catch {
    return false;
  }
  for (const path of paths) {
    const { records } = await readReviewLogFile(vault, path);
    if (
      records.some((record) => record.kind === 'review' && record.instrumentId === instrumentId)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * The calendar day a record belongs to, taken verbatim from its own
 * timestamp's date portion — never recomputed via `../dates.ts`'s UTC
 * normalisation, which exists for scheduling arithmetic (FSRS due-dates),
 * not for "which local day did this happen". The schema requires an offset
 * on every timestamp precisely so this is a straight substring, not a
 * timezone calculation.
 */
function localDateOf(timestamp: string): string {
  const t = timestamp.indexOf('T');
  // Unreachable once `timestamp` has passed `reviewLogRecord`'s zod
  // validation (`z.string().datetime({ offset: true })` always produces a
  // `T` separator) — guarded anyway rather than trusting that invariant
  // silently across a future schema change.
  if (t === -1) {
    throw new Error(
      `review-log append: not a valid ISO-8601 timestamp: ${JSON.stringify(timestamp)}`,
    );
  }
  return timestamp.slice(0, t);
}

/**
 * The single append path, shared by every kind of review-log event.
 *
 * Both public writers below reduce to this: the whole append/idempotency
 * discipline documented at the top of this file — one file per day per device,
 * the crash-safe `\n` separator, extend-never-rewrite — exists exactly once, so
 * a suspend event cannot acquire subtly different durability properties from a
 * review event by having its own copy of the logic. The record is already
 * validated by the time it arrives here.
 *
 * Takes `ReviewLogEntry` alone (not `ReviewLogEntry | DisputeLogRecord` as
 * before `ol-qs72`) — `disputeLogRecordV5` is now a member of the contracts
 * union, so every kind this file writes already fits the one type.
 *
 * The read and the write run as one task on the day file's queue
 * (`../vault/path-queue.ts`, `ol-egov.141.89.104.2`): two appends that overlap
 * on one install both land, in the order they were made, instead of the
 * second discarding the first one's line.
 */
async function appendEntryLine(
  vault: VaultSource,
  entry: ReviewLogEntry,
  deviceId: string,
): Promise<VaultPath> {
  return (await appendEntryLineUnlessPresent(vault, entry, deviceId, () => undefined)).path;
}

/**
 * {@link appendEntryLine}'s one implementation, with one addition for a writer
 * that may be asked to write one thing twice (the practice explanation, on its
 * attempt, `[D-614]`; a review, on an id its caller named; the misconception
 * entry of a wrong pick, on its review): `findExisting` reads the day file's
 * current text inside the same queued task, and when it finds an existing
 * record nothing is appended and that record is returned. Every other writer
 * passes a `findExisting` that finds nothing without parsing the text, so its
 * append is exactly the one documented above.
 */
async function appendEntryLineUnlessPresent<T>(
  vault: VaultSource,
  entry: ReviewLogEntry,
  deviceId: string,
  findExisting: (dayFileText: string) => T | undefined,
): Promise<{ readonly path: VaultPath; readonly existing: T | undefined }> {
  const path = reviewLogPath(localDateOf(entry.timestamp), deviceId);
  const line = `${JSON.stringify(entry)}\n`;

  const existing = await withPathQueue(path, async () => {
    const text = (await vault.exists(path)) ? await vault.read(path) : '';
    const found = findExisting(text);
    if (found !== undefined) return found;
    const needsSeparator = text.length > 0 && !text.endsWith('\n');
    const prefix = needsSeparator ? `${text}\n` : text;
    try {
      await vault.write(path, prefix + line);
    } catch (error) {
      if (!(await holdsText(vault, path, prefix + line))) throw error;
    }
    return undefined;
  });

  return { path, existing };
}

/**
 * Whether the file at `path` holds exactly `text`: what a write that reported an error has to be
 * asked, since a synced folder can report one after the text has landed.
 *
 * PROTECTION. Input: a line that reached the file under a write reported as failed. Result without
 * it: the screen stays where it was, she answers again, and one of her two answers goes unheard.
 * A file that cannot be read answers `false`: nobody then knows that the line stands.
 */
async function holdsText(vault: VaultSource, path: VaultPath, text: string): Promise<boolean> {
  try {
    return (await vault.read(path)) === text;
  } catch {
    return false;
  }
}

/**
 * What counts, by `./merge.ts`, of the lines `entries` holds for `record`'s
 * answer; `undefined` when there is none or none counts.
 *
 * Throws when the id stands on something else (another kind of event, or a
 * review of another instrument): writing would put two different acts under
 * one id, and returning it would lose this answer without a word.
 */
function answerUnderSameId(
  entries: readonly ReviewLogEntry[],
  record: ReviewLogRecord,
): ReviewLogRecord | undefined {
  const lines = entries.filter((entry) => entry.eventId === record.eventId);
  if (lines.some((e) => e.kind !== 'review' || e.instrumentId !== record.instrumentId)) {
    throw new Error(
      `appendReviewLogRecord: eventId ${JSON.stringify(record.eventId)} already names another event`,
    );
  }
  return mergeReviewLogRecords(lines).records.find((entry) => entry.kind === 'review');
}

/** The part of an answer that is her own choice. */
function herChoice({ rating, wasUnsure, correctness }: ReviewLogRecord): string {
  return JSON.stringify([rating, wasUnsure, correctness]);
}

/**
 * Validates, stamps, and append-only-writes one review-log record.
 *
 * **Idempotent on an id the caller names.** A caller that hands in the id
 * (`generateEventId`) can ask again after a failure it cannot see into: if her
 * log already holds this answer with the same choice, nothing is written. If
 * she has chosen something else since, that is a second line under the same id,
 * and `./merge.ts` reads the two as one answer: her last choice, at the time of
 * the first. Either way the answer is returned as it now counts, so what is
 * written about it next is dated as it is.
 *
 * Throws — before any write — if the fully-stamped record fails the frozen
 * schema. This is the one guard standing between a future caller bug (a
 * dropped field, a wrong type, an *omitted* nullable key where D7.1 requires
 * an explicit `null` — see contracts' review-log.ts doc on why omission and
 * `null` are not interchangeable here) and a permanently corrupt semester of
 * history.
 *
 * **The review origin (`[D-367]`, first-only per `[D-391]`).** `input.origin`
 * is a caller's *candidate* — "this review's item entered ordinary review
 * through a practice-paper hand-off" — never a caller-guaranteed fact about
 * *this particular* line: the caller may pass `'practice-paper'` on every
 * review of an item it knows was handed off, not only the first, because this
 * writer is what turns "may have been handed off" into "is the record the
 * hand-off's own label belongs on". A candidate of `'practice-paper'` is kept
 * only when `hasEarlierReviewForInstrument` (above) finds no earlier
 * `kind: 'review'` record for `input.instrumentId` anywhere in the log; found
 * one, and the candidate is silently dropped — not a validation failure, the
 * intended labelling rule, and never a thrown error, since a caller passing
 * it on a later review by design (rather than tracking "was this the first"
 * itself) is the whole point of this split. **This derivation never depends
 * on the paper record's own hand-off list or the paper file's continued
 * existence** (`[D-391]`'s binding condition): it reads only the review log
 * itself, which this writer already appends to and which — unlike a paper
 * record — is never retired or deleted. No line already on disk is ever
 * relabelled after the fact (every append adds one line and rewrites
 * nothing), so at most one review of a given instrument ever carries the
 * field, and it is always the earliest one on record.
 *
 * A caller with no hand-off behind the review passes nothing, and the record
 * then carries no such key at all; an `undefined` value that reaches here
 * past the types is dropped rather than kept as a key, so the returned
 * record's absence is a true absence and the line is byte-identical to one
 * written before the field existed. A value outside the ruled enum, `null`, an
 * empty string or a boolean is refused before any byte is written — that
 * validation is unchanged and happens whether or not the first-only check
 * above ever ran.
 *
 * **Reachability of the origin.** No production caller passes a candidate
 * yet: the plugin's `createVaultReviewLogPort`
 * (`packages/plugin/src/review/ports.ts`) builds its record field by field
 * and has no origin to forward until the paper view's per-item hand-off
 * (F4.11) is wired to the ordinary review path, which in turn needs the
 * entered instrument's own `paper-origin` block field
 * (`packages/core/src/instrument/mcq-format.ts`'s `McqInstrument.paperOrigin`)
 * threaded onto `ReviewInstrument`/`RecordReviewInput` — the follow-up to
 * `ol-0r92.118`/`ol-0r92.134`, not this writer's; see `ol-0r92.134`'s bead
 * notes for the exact edit that follow-up needs.
 */
export async function appendReviewLogRecord(
  vault: VaultSource,
  input: ReviewLogRecordInput,
  options: AppendReviewOptions,
): Promise<AppendReviewLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const { origin: candidateOrigin, ...fields } = input;
  // `[D-391]`: a `'practice-paper'` candidate is honoured only on the first
  // ordinary review of this instrument — see this function's own doc above.
  // Any other value (including `undefined`, and every value the schema will
  // go on to refuse) passes through unchanged; the log is never scanned for
  // those, since only the ruled literal can ever survive to be written.
  const origin =
    candidateOrigin === 'practice-paper' &&
    (await hasEarlierReviewForInstrument(vault, input.instrumentId))
      ? undefined
      : candidateOrigin;
  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'review',
    eventId: generateEventId(),
    ...fields,
    ...(origin !== undefined ? { origin } : {}),
  };

  const parsed = reviewLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendReviewLogRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  // `[D-386]`: the nested `explainBackGrade.correctness` is a legacy carry —
  // the v6 schema keeps it only so v5 history crosses the upgrade verbatim.
  // No v6 writer produces it; a verdict goes to the top-level
  // `explainBackCorrectness`, with its own stamp.
  if (record.explainBackGrade?.correctness !== undefined) {
    throw new Error(
      'appendReviewLogRecord: a new record never carries the nested explainBackGrade.correctness ' +
        '([D-386]); write the verdict to explainBackCorrectness with its own stamp',
    );
  }
  // PROTECTION. Input: the same answer handed in again under the id it was
  // written with, because the write after it failed, or because Next was tapped
  // twice. Result without it: the answer stands in her log twice.
  let lines: readonly ReviewLogEntry[] = [];
  const { path, existing } = await appendEntryLineUnlessPresent(
    vault,
    record,
    options.deviceId,
    (text) => {
      lines = options.loggedEntries ?? [];
      if (text.includes(JSON.stringify(record.eventId))) {
        const { records, disputes } = parseReviewLog(text);
        lines = [...lines, ...records, ...disputes];
      }
      const logged = answerUnderSameId(lines, record);
      return logged !== undefined && herChoice(logged) === herChoice(record) ? logged : undefined;
    },
  );
  if (existing !== undefined) {
    return {
      record: existing,
      path: reviewLogPath(localDateOf(existing.timestamp), options.deviceId),
    };
  }
  return { record: answerUnderSameId([...lines, record], record) ?? record, path };
}

/**
 * Validates, stamps, and append-only-writes one suspend or unsuspend event
 * (D-020, F2.6's durable half).
 *
 * The sibling of `appendReviewLogRecord`, sharing its append path exactly:
 * suspension events live in the *same* daily file as reviews, in the same
 * append-only order, and are told apart on read by `kind` alone. Nothing is
 * rewritten and nothing is removed — unsuspending appends a second event, so
 * the log keeps the whole history of what she stopped and restarted studying,
 * and the suspended set stays a projection (`./suspension.ts`) rather than
 * state anyone has to keep correct.
 *
 * **This function has no production caller today (`ol-xvmx`, `ol-97u2`), and
 * that is a defect in the port above it, not in this writer.** The plugin's
 * `SuspendPort.suspend` takes an instrument id alone, while the frozen suspend
 * record requires the concept set as well — deliberately, because the
 * instrument→concept binding is not reconstructible after the fact (see the
 * record's own doc in contracts). So no implementation of that port can produce
 * a conforming record, and F2.6's durable half is unwired rather than unbuilt.
 * The plugin and workbench both stop at an honest `Notice` for this reason.
 *
 * Do not read that as an invitation to delete this. INV-4's whole claim is that
 * the recording discipline lands *before* the data it records: a suspension not
 * written while this is unwired is not a bug that can be fixed later, it is an
 * instruction she gave that left no trace. `./suspension.ts`'s projection and
 * the Today due filter already read these events; removing the only writer
 * would leave live readers of an event nothing can emit. The fix is widening
 * the port to carry `conceptIds` — an interface change within the current
 * contract version, not a schema change, and `ReviewInstrument` already carries
 * the field at the call site.
 */
export async function appendSuspendRecord(
  vault: VaultSource,
  input: SuspendLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendSuspendLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    eventId: generateEventId(),
    ...input,
  };

  const parsed = suspendLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendSuspendRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one accept/edit/reject verdict
 * (`ol-548w`, INV-6).
 *
 * The third sibling of `appendReviewLogRecord`/`appendSuspendRecord`, sharing
 * the same append path and the same durability discipline: one file per day
 * per device, crash-safe `\n` separation, and every byte validated against
 * the frozen schema before it reaches the vault.
 *
 * **Reachability.** Wired (`ol-mfn0`, wave-2 round-3): called from
 * `packages/plugin/src/generation/accept.ts`'s `DraftAcceptPort.accept`/
 * `.reject` (:106 and :137), reached from `review/session.ts`'s
 * `resolveDraftAt` (:356-366) off the real keypress/click dispatch in
 * `review/view.ts` (:257-261) — the same operation that does the
 * accept-to-vault write, never emitted ahead of it.
 */
export async function appendVerdictRecord(
  vault: VaultSource,
  input: VerdictLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendVerdictLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'verdict',
    eventId: generateEventId(),
    ...input,
  };

  const parsed = verdictLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendVerdictRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one succession event
 * (`[D-133]`, `ol-w00s` / `ol-2zfj.37`).
 *
 * The fourth sibling of `appendReviewLogRecord`/`appendSuspendRecord`/
 * `appendVerdictRecord`, sharing the same append path and the same
 * durability discipline. Records only the fact of succession — which
 * instrument this superseded, which instrument superseded it, and when —
 * never a copy of the chain itself, which lives in the successor's own
 * `predecessor:` field (`../instrument/mcq-format.ts`'s
 * `MCQ_FIELD_PREDECESSOR`; `packages/plugin/src/instrument-blocks/
 * predecessor.ts` for the block-agnostic write).
 *
 * **Reachability.** Composed from `packages/plugin/src/generation/
 * materialize-mcq.ts`'s `materializeAcceptedDraft`, when its caller supplies
 * a `predecessorInstrumentId` — see that file's module doc for the current
 * caller state.
 */
export async function appendSuccessionRecord(
  vault: VaultSource,
  input: SuccessionLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendSuccessionLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'succession',
    eventId: generateEventId(),
    ...input,
  };

  const parsed = successionLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendSuccessionRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one **dispute** event — the
 * "recorded either way" half of `[D-046]` clause 4, shaped by `[D-095]`
 * (`ol-fgba` [DISP-1]).
 *
 * The fifth sibling of `appendReviewLogRecord`/`appendSuspendRecord`/
 * `appendVerdictRecord`/`appendSuccessionRecord`, sharing the same append path
 * and the same durability discipline. Used for BOTH the opening dispute and
 * its later resolution: a resolution is a second record carrying `resolves`
 * and `outcome`, never an edit to the first, which is what lets the
 * compensating event name her contest as its catalyst by a durable event id.
 *
 * **The schema it validates against lives in `packages/contracts/src/
 * review-log.ts` (`disputeLogRecordV5`), moved there by `ol-qs72`** — a
 * fifth `kind` literal, additive to `reviewLogEntryV5`, no version bump.
 * `./contest-record.ts` re-exports the same names it always did, so this
 * function's own body is unchanged by the move beyond which schema
 * `disputeLogRecord` resolves to.
 *
 * **Recording is not optional garnish.** Every caller of `contestClaim`
 * appends through here; an affordance that computed an effect and wrote
 * nothing would be the dismiss button `[D-046]` clause 4 exists to rule out.
 */
export async function appendDisputeRecord(
  vault: VaultSource,
  input: DisputeLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendDisputeLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'dispute',
    eventId: generateEventId(),
    ...input,
  };

  const parsed = disputeLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendDisputeRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one **retrospective-offer**
 * event — `offered`, `opened` or `dismissed` (`[D-134]` Q5, F8.8).
 *
 * The sixth sibling of `appendReviewLogRecord`/`appendSuspendRecord`/
 * `appendVerdictRecord`/`appendSuccessionRecord`/`appendDisputeRecord`,
 * sharing the same append path and the same durability discipline. `kind`
 * is part of `input`, not stamped — the same reason `appendSuspendRecord`
 * takes it: which of the three happened is the caller's actual decision.
 *
 * **Moved here from the interim per-install store (`ol-0r92.16`).**
 * `ol-r68l`'s round-27 build wrote these events into `packages/plugin/src/
 * retrospective/offer-store.ts`'s `data.json` because `packages/contracts/`
 * and this file sat outside that lane's ownership. `[D-134]` Q5's own words
 * — "ordinary events in the local event log... no new storage, second
 * device converges" — name exactly this file's append path; the interim
 * store is deleted by the same bead that adds this function.
 *
 * **Reachability.** Called from `packages/plugin/src/retrospective/
 * offer-events.ts`'s `createRetrospectiveOfferEventLog(...).append`, itself
 * called from `packages/plugin/src/retrospective/provider.ts`'s
 * `markOpened`/`markDismissed` and from `../home/provider.ts` /
 * `../grove/provider.ts`'s `dismiss` (both delegate to the same
 * `provider.ts` method — see that file's own module doc).
 */
export async function appendRetrospectiveOfferRecord(
  vault: VaultSource,
  input: RetrospectiveOfferLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendRetrospectiveOfferLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    eventId: generateEventId(),
    ...input,
  };

  const parsed = retrospectiveOfferLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendRetrospectiveOfferRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one **explain-back-offer** event —
 * `explain-back-offered` or `explain-back-declined` (`[D-178 / LOG-3]` item 2,
 * `ol-3ux7.5.6`, `ol-0r92.13`).
 *
 * The seventh sibling of `appendReviewLogRecord`/`appendSuspendRecord`/
 * `appendVerdictRecord`/`appendSuccessionRecord`/`appendDisputeRecord`/
 * `appendRetrospectiveOfferRecord`, sharing the same append path and the same
 * durability discipline. `kind` is part of `input`, not stamped — the same
 * reason `appendSuspendRecord`/`appendRetrospectiveOfferRecord` take it: which
 * of the two happened is the caller's actual decision.
 *
 * **Records that an offer happened, and — separately — that it went
 * untaken.** F2.14a rules that declining changes nothing and is not itself a
 * state; this writer does not contradict that, because an append-only event
 * is a record of something that *happened*, never a state she is in. There is
 * no `accepted` counterpart to call here — an accepted offer is evidenced by
 * the `explain-back` review record `appendReviewLogRecord` already produces —
 * and calling this function is not itself a decline: it is called once for
 * the offer and, only when the offer goes untaken, a second time with
 * `kind: 'explain-back-declined'` naming the first record's `eventId` as
 * `answers`.
 *
 * **Reachability.** `packages/plugin/src/review/ports.ts`'s
 * `createVaultExplainBackOfferLogPort` is the production caller — its
 * `recordOffered`/`recordDeclined` call this function directly (`ports.ts:
 * 381` and `:394`). That port is wired from `packages/plugin/src/main.ts:840`
 * (`explainBackOfferLog: createVaultExplainBackOfferLogPort(vault,
 * deviceId)`), and `review/session.ts` calls `deps.explainBackOfferLog
 * .recordOffered`/`.recordDeclined` from the F2.12 banner's offer/decline
 * paths (`session.ts:876`, `:895`, `:941`, `:961`, `:1011`, `:1030`).
 */
export async function appendExplainBackOfferRecord(
  vault: VaultSource,
  input: ExplainBackOfferLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendExplainBackOfferLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    eventId: generateEventId(),
    ...input,
  };

  const parsed = explainBackOfferLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendExplainBackOfferRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one **misconception-observed**
 * event — a wrong MCQ pick (`[D-202]`, `ol-egov.92`; `ol-0r92.44`).
 *
 * The eighth sibling of `appendReviewLogRecord`/`appendSuspendRecord`/
 * `appendVerdictRecord`/`appendSuccessionRecord`/`appendDisputeRecord`/
 * `appendRetrospectiveOfferRecord`/`appendExplainBackOfferRecord`, sharing
 * the same append path and the same durability discipline.
 *
 * **This is the one mint site for `misconceptionId`, and it always mints
 * fresh — it never looks anything up first.** `[D-202]`'s own words: "a
 * never-matched record stays as written... reconciles at read time, never
 * by rewriting the event." Unlike `packages/core/src/misconception/
 * events.ts`'s `buildObservationEvent` (the OTHER misconception stream, fed
 * by explain-back's free-text findings), which runs an M1 embedding match
 * BEFORE minting because a spoken explanation's wording is ambiguous, an MCQ
 * pick is a deterministic choice among a fixed, already-known distractor
 * set — there is nothing to compare here, so this function accepts no
 * candidates and calls no matcher. Reconciling occurrences of "the same"
 * misconception across records is `ol-pjs7`'s aggregation, a read-time
 * projection concern this writer does not implement or anticipate.
 *
 * **One per review.** A review is one pick, so when the day file already holds
 * an entry for `reviewEventId`, nothing is written and that entry is returned.
 * The caller dates it as it dated the review, so both stand in one file.
 *
 * **Reachability.** Called from `packages/plugin/src/review/ports.ts`'s
 * `createVaultReviewLogPort.recordReview`, immediately after the paired
 * review record's own append (whose `eventId` becomes this record's
 * `reviewEventId`) — see that port's own doc. Triggered from
 * `packages/plugin/src/review/session.ts`'s `mcqNext`, the same call that
 * computes `[D-205]`'s `correctness`, only when the pick was wrong AND the
 * chosen option's `McqOption` carries provenance (`believes`/`source_says`)
 * — which today no generation/materialize producer populates yet (a
 * separate, larger plumbing gap filed as its own bead; see this bead's
 * close notes). That makes this function correctly reachable and correct
 * whenever data exists, and a safe no-op otherwise — the same "declared seam
 * awaiting its phase" shape `packages/core/src/misconception/
 * observe.ts`'s own module doc states for `buildObservationEventWithEmbedding`.
 */
export async function appendMisconceptionObservedRecord(
  vault: VaultSource,
  input: MisconceptionObservedLogRecordInput,
  options: AppendMisconceptionObservedOptions,
): Promise<AppendMisconceptionObservedLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;
  const generateMisconceptionId = options.generateMisconceptionId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'misconception-observed',
    eventId: generateEventId(),
    misconceptionId: generateMisconceptionId(),
    ...input,
  };

  const parsed = misconceptionObservedLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendMisconceptionObservedRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  // PROTECTION. Input: the review's second entry asked for again. Result
  // without it: one wrong pick counts as having happened twice.
  const { path, existing } = await appendEntryLineUnlessPresent(
    vault,
    record,
    options.deviceId,
    (text) =>
      parseReviewLog(text).records.find(
        (entry): entry is MisconceptionObservedLogRecord =>
          entry.kind === 'misconception-observed' && entry.reviewEventId === record.reviewEventId,
      ),
  );

  return { record: existing ?? record, path };
}

/**
 * Validates, stamps, and append-only-writes one **source-registered** event
 * — [D-226] ruling 1's persistence mechanism: naming a non-markdown document
 * as a course's objectives or past paper, or correcting an earlier naming.
 *
 * The ninth sibling of `appendReviewLogRecord`/`appendSuspendRecord`/
 * `appendVerdictRecord`/`appendSuccessionRecord`/`appendDisputeRecord`/
 * `appendRetrospectiveOfferRecord`/`appendExplainBackOfferRecord`/
 * `appendMisconceptionObservedRecord`, sharing the same append path and the
 * same durability discipline. `kind` is stamped, not asked for — this writer
 * produces `source-registered` events and only those, the same reason
 * `appendReviewLogRecord`/`appendVerdictRecord`/`appendSuccessionRecord`/
 * `appendMisconceptionObservedRecord` all stamp their own fixed `kind`.
 *
 * **Correction is the same call, not a different one.** F1.5's "correcting a
 * document's classification is the same gesture as making it" means a
 * caller simply appends a second event naming the same `path` with a new
 * `role` — `./register.js#projectRegisteredFiles` folds "latest event per
 * path wins," so the correction outranks the declaration without this
 * writer, or the schema, needing to know which call is which.
 *
 * **Reachability.** `packages/plugin/src/grove/provider.ts`'s
 * `createLocalGroveProvider(...).registerSource` (S1, the grove's evidenced
 * no-source action) and `packages/plugin/src/course-setup/
 * register-source-wiring.ts#wireDocumentSourceRegistration` (S2, the
 * document's own file-menu control) are the two production callers — see
 * each module's own doc.
 */
export async function appendSourceRegisteredRecord(
  vault: VaultSource,
  input: SourceRegisteredLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendSourceRegisteredLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'source-registered',
    eventId: generateEventId(),
    ...input,
  };

  const parsed = sourceRegisteredLogRecord.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendSourceRegisteredRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one **non-attempt** event — an
 * explain-back prompt she opened that produced no explanation (`[D-273]`,
 * F5.7, D7.1).
 *
 * The tenth sibling of `appendReviewLogRecord` and the rest, sharing the same
 * append path and the same durability discipline. `kind` is stamped, not
 * asked for: a named skip and a prompt closed without an answer are one event
 * kind, and the record does not say which exit she took (`[D-306]`).
 *
 * **What calling this does not do.** It sends no answer, asks for no verdict
 * and writes no grade — a skip grades nothing (`[D-273]`). It is never the
 * route for an answer the declared local check flagged: that answer is graded
 * and recorded as the review it is (`[D-304]`). Nothing that reports what she
 * knows reads the record this writes (F5.7, knowledge model R7 and M5); its
 * one reader is the per-offer counting, never shown to her (`[D-305]`).
 *
 * **Validated against the current union `reviewLogEntry`**, the exact schema
 * `./parse.ts` reads a v5 line back with, then narrowed on its `kind` literal:
 * a record this writer accepts is by construction one the reader returns as a
 * non-attempt, never an `invalidLines` entry.
 *
 * **The offer reference (`[D-369]`).** `input.offerEventId` is the
 * `explain-back-offered` record's own `eventId`, passed only when a real offer
 * record stands behind the prompt she left — the id `recordOffered` returned
 * when the offer was written. This writer never looks one up, derives one or
 * defaults one: a caller with no offer passes nothing, and the record then
 * carries no such key at all, never `null` or an empty string (the schema
 * refuses both). A self-initiated prompt (`trigger: 'on-demand'`) carrying one
 * is refused before any byte is written. An `undefined` value that reaches
 * here past the types is dropped rather than kept as a key, so the returned
 * record's absence is a true absence.
 *
 * **Reachability.** Production caller: `packages/plugin/src/main.ts`'s
 * `recordExplainBackNonAttempt`, reached from the explain-back modal's named
 * skip and close handler (`ol-0r92.104`). That caller does not yet thread an
 * offer reference, so every record it writes today carries none — true, and
 * never a fabricated link; threading the offer's id through is the plugin's
 * follow-up to `[D-369]`, not this writer's.
 */
export async function appendNonAttemptRecord(
  vault: VaultSource,
  input: NonAttemptLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendNonAttemptLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const { offerEventId, ...fields } = input;
  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'non-attempt',
    eventId: generateEventId(),
    ...fields,
    ...(offerEventId !== undefined ? { offerEventId } : {}),
  };

  const parsed = reviewLogEntry.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendNonAttemptRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  if (record.kind !== 'non-attempt') {
    // Reachable only if a caller forced a `kind` in through a cast (the input
    // type omits it): these same fields with `kind: 'explain-back-offered'`
    // are a valid offer record, which the union alone would accept. Refused
    // before any byte is written, like every other validation failure here.
    throw new Error(
      `appendNonAttemptRecord: record failed schema validation: kind ${JSON.stringify(record.kind)} is not a non-attempt`,
    );
  }
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one **explain-back-set-aside**
 * event (`[D-416]`, ruled 2026-09-28): an explain-back attempt she chose Try
 * again on, kept as its own record so Try again never erases the attempt
 * sequence.
 *
 * The sibling of `appendNonAttemptRecord`, sharing the same append path and
 * durability discipline. `kind` and `acceptance: 'not-accepted'` are stamped,
 * not asked for. `followsAttemptId` and `supportLevelShown` are written only
 * when supplied: an `undefined` value reaching here past the types is dropped
 * rather than kept as a key, so absence stays a true absence (the first
 * attempt at a question; an unknown rung).
 *
 * **What calling this does not do.** It writes no review, no rating and no
 * grade that any fold reads: an unaccepted grade is not learning evidence
 * (`[D-416]`). It takes no answer text, feedback or passage (D-005) — the
 * input type has no place for any.
 *
 * **Validated against the current union `reviewLogEntry`**, then narrowed on
 * its `kind` literal, so a record this writer accepts is by construction one
 * `./parse.ts` returns as this kind, never an `invalidLines` entry.
 *
 * **Reachability.** Reached from the explain-back view's Try again
 * (`packages/plugin/src/explain-back/modal.ts`'s `discardGrading`, through
 * `ExplainBackModalDeps.recordSetAsideAttempt`), once the plugin's
 * composition root wires that dependency.
 */
export async function appendExplainBackSetAsideRecord(
  vault: VaultSource,
  input: ExplainBackSetAsideLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendExplainBackSetAsideLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const { followsAttemptId, supportLevelShown, ...fields } = input;
  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'explain-back-set-aside',
    eventId: generateEventId(),
    ...fields,
    ...(followsAttemptId !== undefined ? { followsAttemptId } : {}),
    acceptance: 'not-accepted',
    ...(supportLevelShown !== undefined ? { supportLevelShown } : {}),
  };

  const parsed = reviewLogEntry.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendExplainBackSetAsideRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  if (record.kind !== 'explain-back-set-aside') {
    // Reachable only through a cast that forced a `kind` in; refused before
    // any byte is written, like every other validation failure here.
    throw new Error(
      `appendExplainBackSetAsideRecord: record failed schema validation: kind ${JSON.stringify(record.kind)} is not an explain-back-set-aside`,
    );
  }
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Validates, stamps, and append-only-writes one **explain-back feedback
 * exposure marker** (`[D-460]`, ruled 2026-09-30; shape from
 * `ol-egov.141.89.6.86`): the fact that an explain-back attempt's graded
 * result was displayed, holding the question, the attempt and the time.
 *
 * The sibling of `appendExplainBackSetAsideRecord`, sharing the same append
 * path and durability discipline. `kind` is stamped, not asked for.
 *
 * **When it is called.** By the explain-back view BEFORE the graded result
 * renders (`packages/plugin/src/explain-back/modal.ts`'s `submitAnswer`,
 * through `ExplainBackModalDeps.recordFeedbackShown`), so a reload after the
 * result appeared cannot hide that she read it. A rejection is the caller's to
 * absorb: the view still shows her the result and holds the exposure as shown
 * for the session; see that method's own doc.
 *
 * **Writing it twice is harmless.** Each call appends its own line under its
 * own `eventId`; readers treat every marker for one attempt as one fact
 * (`./feedback-shown.ts`'s `explainBackFeedbackShownAttempts`). So a caller
 * may retry a write that failed without first finding out whether it landed.
 *
 * **What calling this does not do.** It writes no review, no rating and no
 * grade, and no fold that reports what she knows reads it (knowledge model §4:
 * a persisted fact beside the review event, never one). It takes no answer
 * text, feedback, verdict or passage (D-005): the input type has no place for
 * any, and a key smuggled past the types is stripped by the schema.
 *
 * **Validated against the current union `reviewLogEntry`**, then narrowed on
 * its `kind` literal, so a record this writer accepts is by construction one
 * `./parse.ts` returns as this kind, never an `invalidLines` entry.
 */
export async function appendExplainBackFeedbackShownRecord(
  vault: VaultSource,
  input: ExplainBackFeedbackShownLogRecordInput,
  options: AppendReviewLogOptions,
): Promise<AppendExplainBackFeedbackShownLogResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;

  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'explain-back-feedback-shown',
    eventId: generateEventId(),
    timestamp: input.timestamp,
    instrumentId: input.instrumentId,
    attemptId: input.attemptId,
  };

  const parsed = reviewLogEntry.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendExplainBackFeedbackShownRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  if (record.kind !== 'explain-back-feedback-shown') {
    // Unreachable: `kind` is set above and the input cannot override it.
    // Checked anyway, so the narrowing is proved rather than asserted.
    throw new Error(
      `appendExplainBackFeedbackShownRecord: record failed schema validation: kind ${JSON.stringify(record.kind)} is not an explain-back-feedback-shown`,
    );
  }
  const path = await appendEntryLine(vault, record, options.deviceId);

  return { record, path };
}

/**
 * Every practice-explanation field the caller supplies to the record-level
 * writer (`[D-614]`); the writer stamps `schemaVersion`, `kind` and `eventId`.
 * The keys a grade would arrive under are typed as absent by the contract, so
 * none can be passed.
 */
export type PracticeExplanationLogRecordInput = Omit<
  PracticeExplanationLogRecord,
  'schemaVersion' | 'eventId' | 'kind'
>;

export interface AppendPracticeExplanationOptions extends AppendReviewLogOptions {
  /**
   * Files to read beside the folder listing when looking for a record of the
   * same attempt, for a host whose listing cannot see `.olea/reviews/`
   * (`../session/history.ts`'s `additionalPaths`). This device's file for the
   * record's own day is always read.
   */
  readonly additionalPaths?: readonly VaultPath[];
}

/**
 * What a practice-explanation write did. `written: false` is the idempotent
 * case: her log already holds a record for this attempt, returned as it was
 * written, and nothing was appended.
 */
export type AppendPracticeExplanationResult =
  | {
      readonly written: true;
      /** The full, validated record actually written (schemaVersion and eventId included). */
      readonly record: PracticeExplanationLogRecord;
      /** The vault path it was appended to. */
      readonly path: VaultPath;
    }
  | {
      readonly written: false;
      /** The record her log already held for this attempt. */
      readonly record: PracticeExplanationLogRecord;
    };

/** A copy without `undefined`-valued keys, so an absent optional field stays a true absence. */
function withoutUndefined(fields: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

/**
 * Stamps and validates one practice explanation against the current union,
 * then narrows on its `kind`, so a record accepted here is by construction one
 * `./parse.ts` returns as this kind. Throws before any byte is written.
 */
function validatePracticeExplanation(
  input: PracticeExplanationLogRecordInput,
  eventId: string,
): PracticeExplanationLogRecord {
  const candidate: unknown = {
    schemaVersion: REVIEW_LOG_SCHEMA_VERSION,
    kind: 'practice-explanation',
    eventId,
    ...withoutUndefined({ ...input }),
  };
  const parsed = reviewLogEntry.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `appendPracticeExplanationRecord: record failed schema validation: ${parsed.error.message}`,
    );
  }
  const record = parsed.data;
  if (record.kind !== 'practice-explanation') {
    // Unreachable: `kind` is set above and the input type has no place for one.
    throw new Error(
      `appendPracticeExplanationRecord: record failed schema validation: kind ${JSON.stringify(record.kind)} is not a practice-explanation`,
    );
  }
  return record;
}

/**
 * The append itself, idempotent on the attempt: inside the day file's queue
 * the file is read again and, if it already holds a practice explanation for
 * the same `attemptId` (two writes racing on one install), nothing is
 * appended. Otherwise it is the shared append path, unchanged
 * ({@link appendEntryLineUnlessPresent}).
 */
async function appendPracticeExplanationLine(
  vault: VaultSource,
  record: PracticeExplanationLogRecord,
  deviceId: string,
): Promise<AppendPracticeExplanationResult> {
  const { path, existing } = await appendEntryLineUnlessPresent(vault, record, deviceId, (text) =>
    practiceExplanationForAttempt(parseReviewLog(text).records, record.attemptId),
  );
  return existing === undefined
    ? { written: true, record, path }
    : { written: false, record: existing };
}

/**
 * Validates, stamps, and append-only-writes one **practice explanation**
 * (D7.1, `[D-603]`, `[D-614]`), **once per attempt**: when her log already
 * holds a practice explanation with the same `attemptId`, on any device's
 * file, nothing is written and that record is returned (`written: false`).
 * That is what makes reopening or reloading the view write no second entry.
 *
 * The record-level sibling of `appendExplainBackSetAsideRecord`, for a caller
 * that already holds the support shown and a `contentRef`. The view's own
 * call is {@link recordPracticeExplanation}, which works both out (the
 * support from her log as well as the view, the `contentRef` by writing her
 * text to the content store) and then appends through the same path.
 *
 * **What calling this does not do.** It writes no review, no rating and no
 * grade, and no fold that reports what she knows reads the record (F5.5,
 * knowledge model §3). It takes no answer or passage text (D-005).
 */
export async function appendPracticeExplanationRecord(
  vault: VaultSource,
  input: PracticeExplanationLogRecordInput,
  options: AppendPracticeExplanationOptions,
): Promise<AppendPracticeExplanationResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;
  const record = validatePracticeExplanation(input, generateEventId());
  const ownPath = reviewLogPath(localDateOf(record.timestamp), options.deviceId);
  const history = await readReviewLogHistory(vault, {
    additionalPaths: [ownPath, ...(options.additionalPaths ?? [])],
  });
  const existing = practiceExplanationForAttempt(history.entries, record.attemptId);
  if (existing !== undefined) return { written: false, record: existing };
  return appendPracticeExplanationLine(vault, record, options.deviceId);
}

/**
 * What the explain-back view knows when she leaves one saved answer by
 * "Done" or "Try again" (D7.1, `[D-614]`): the attempt, the prompt, the offer
 * behind it, the timing, her text, the local check's flag, and the passages
 * the view itself showed after each of its earlier attempts at this prompt.
 */
export interface RecordPracticeExplanationInput {
  /** ISO-8601 with offset: the moment she left the answer (the record's date). */
  readonly timestamp: string;
  /** The question: the id the view's `[D-460]` markers for this prompt carry. */
  readonly instrumentId: string;
  /** This answer's attempt id, minted when she submitted it. The write is idempotent on it. */
  readonly attemptId: string;
  /** The concept she explained first; a relation prompt's neighbour may follow. Non-empty. */
  readonly conceptIds: readonly string[];
  readonly promptShape: ExplainBackPromptShape;
  /** The trigger the offer behind the prompt was made under. */
  readonly trigger: ExplainBackOfferTrigger;
  /** The `explain-back-offered` record's `eventId`, only when a real offer stands behind the prompt (`[D-369]`). */
  readonly offerEventId?: string | undefined;
  /** Presented-to-submitted milliseconds, `null` when nothing timed it. */
  readonly durationMs: number | null;
  /** Her text as she saved it. Written to the `[D-077]` content store only, never to the log. */
  readonly answer: string;
  /** `true` when the declared local check flagged the answer (F5.7, `[D-304]`). */
  readonly localCheckFlagged?: boolean | undefined;
  /** The passages this view showed after each of its earlier attempts at this prompt, by digest; `[]` for a first attempt. */
  readonly passagesShownInView: readonly PassagesShownInView[];
}

export interface RecordPracticeExplanationOptions extends AppendPracticeExplanationOptions {
  /** Content id generator, injectable for deterministic tests. Defaults to the content store's own `<deviceId>.<uuid>` form. */
  readonly generateContentId?: () => string;
}

export type RecordPracticeExplanationResult =
  | {
      readonly written: true;
      readonly record: PracticeExplanationLogRecord;
      readonly path: VaultPath;
      /** The content-store id her text was written under: the record's `contentRef`. */
      readonly contentId: string;
    }
  | {
      readonly written: false;
      /** The record her log already held for this attempt; nothing was written. */
      readonly record: PracticeExplanationLogRecord;
    };

/**
 * Records one saved practice explanation (D7.1, `[D-614]`): the call the
 * explain-back view makes once per answer, when she leaves it by "Done" or by
 * "Try again".
 *
 * 1. **Reads her whole log once** (`../session/history.ts`), this device's
 *    file for the day always included.
 * 2. **Idempotent on the attempt.** A practice explanation for `attemptId`
 *    already in the log means this answer was recorded before (the view was
 *    reopened, or the app reloaded and the write was made again): nothing is
 *    written, not even her text, and that record is returned.
 * 3. **The support shown, from the log and the view**
 *    (`./practice-explanation.ts`'s `practiceExplanationSupportShown`): the
 *    passages the view showed after its earlier attempts, by digest, and any
 *    earlier attempt at the same prompt her log marks as shown, in any
 *    session — named when it can be, the coarser fact when it cannot.
 * 4. **Validates the whole record before a byte is written**, then writes her
 *    text to the content store (`./content-store.ts`, write-once) and appends
 *    the record pointing at it. A record is never written pointing at text
 *    that was not stored. Should a second write for the same attempt land on
 *    this install between the read in step 1 and the append (two calls
 *    racing), the append finds it and writes nothing; the text stored in step
 *    4 is then referenced by nothing, which the content store tolerates (it
 *    keeps no index and is only ever read by reference).
 *
 * Rejects when the record fails validation (nothing written), when the
 * content store refuses, or when the vault write fails; the caller decides
 * what the view does then.
 *
 * **Reachability.** No production caller yet: the explain-back view's Done
 * and Try again (`packages/plugin/src/explain-back/`) are wired to it by
 * `ol-egov.141.89.6.129`.
 */
export async function recordPracticeExplanation(
  vault: VaultSource,
  input: RecordPracticeExplanationInput,
  options: RecordPracticeExplanationOptions,
): Promise<RecordPracticeExplanationResult> {
  const generateEventId = options.generateEventId ?? defaultGenerateEventId;
  const ownPath = reviewLogPath(localDateOf(input.timestamp), options.deviceId);
  const history = await readReviewLogHistory(vault, {
    additionalPaths: [ownPath, ...(options.additionalPaths ?? [])],
  });
  const existing = practiceExplanationForAttempt(history.entries, input.attemptId);
  if (existing !== undefined) return { written: false, record: existing };

  const support = practiceExplanationSupportShown({
    history,
    instrumentId: input.instrumentId,
    attemptId: input.attemptId,
    leftAt: input.timestamp,
    passagesShownInView: input.passagesShownInView,
  });
  const contentId =
    options.generateContentId?.() ?? `${options.deviceId}.${globalThis.crypto.randomUUID()}`;
  const record = validatePracticeExplanation(
    {
      timestamp: input.timestamp,
      instrumentId: input.instrumentId,
      attemptId: input.attemptId,
      conceptIds: [...input.conceptIds],
      promptShape: input.promptShape,
      trigger: input.trigger,
      ...(input.offerEventId !== undefined ? { offerEventId: input.offerEventId } : {}),
      durationMs: input.durationMs,
      ...(support.supportLevelShown !== undefined
        ? { supportLevelShown: support.supportLevelShown }
        : {}),
      ...(support.passageFingerprints !== undefined
        ? { passageFingerprints: [...support.passageFingerprints] }
        : {}),
      contentRef: contentId,
      ...(input.localCheckFlagged === true ? { localCheckFlagged: true as const } : {}),
    },
    generateEventId(),
  );

  // No grader ran, so there is no feedback to keep: the content record's required field is empty.
  await writeContentRecord(
    vault,
    { studentAnswer: input.answer, feedback: '' },
    { deviceId: options.deviceId, generateContentId: () => contentId },
  );
  const appended = await appendPracticeExplanationLine(vault, record, options.deviceId);
  return appended.written ? { ...appended, contentId } : appended;
}
