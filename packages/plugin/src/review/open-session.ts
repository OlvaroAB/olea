/**
 * From a vault to a `ReviewSession` the view can render (F2.2, F2.5, F2.14,
 * F2.17, C5.2, D7.1).
 *
 * This is the join `view.ts` was missing. `ReviewView` has been a complete,
 * working `ItemView` since P2-T08 — seven screens, a real keymap, real ports —
 * and `main.ts` never registered it, never constructed it, and answered "Olea:
 * Start today's review" with a Notice saying the feature was not built. Every
 * piece it needed existed: `olea-core`'s `buildReviewSession` composes the
 * queue, `queue-adapter.ts` turns it into what the view renders, and
 * `obsidian-ports.ts`/`ports.ts` hold the real ports. Nothing joined them.
 *
 * **Obsidian-free on purpose.** `main.ts` and `view.ts` cannot be unit-tested —
 * `obsidian` has no runtime outside a real host — so the composition itself
 * lives here, where `open-session.spec.ts` drives it against an in-memory
 * `VaultSource` and real core. What is left in `main.ts` is workspace glue
 * (which leaf, which tab) and nothing that can be wrong about *what she is
 * shown*. Same split as `today/data-source.ts` vs `today/view.ts`.
 *
 * ## Three decisions this module makes, and one it refuses to
 *
 * **One clock for composition and for the session.** `now` is read once from
 * the injected `Clock` and used both as `buildReviewSession`'s instant and,
 * through the same port, by the running session. A queue composed at one
 * instant and rated against another is a queue that can offer an item its own
 * interval preview then disagrees with.
 *
 * **A failure is reported, not rendered as an empty queue.** If the walk throws,
 * this returns `{ ok: false }` rather than a session over zero items. The
 * difference is the whole point: an empty session renders *"You're caught up."*,
 * which is a claim, and a vault that could not be read supports no claim at all.
 * `today/panel.ts` draws the identical line between `null` and a computed zero,
 * for the identical reason.
 *
 * **An empty queue still opens.** `{ ok: true }` with nothing in it is the
 * normal, correct case for a caught-up morning, and `ReviewSession` already has
 * an `empty` phase for it. Refusing to open would make "nothing is due" and
 * "the command is broken" the same experience.
 *
 * **It does not decide what is offered.** `[SESS-8.4]` (`ol-egov.132.4`,
 * `docs/dev/one-assembly-path.md` — F4.6/F6.4's "one assembly path, not
 * two", `[D-033]` as amended by `[D-223]`): order and selection are the
 * study-session composer's, arriving settled through {@link
 * OpenReviewSessionInput.studySessionHolder} — this module runs no
 * `composeQueue` selection step of its own. What `buildReviewSession` still
 * does here is the KEPT half: the vault enumeration and its by-id records
 * (`instruments`, `recordsById`, `entries`, `candidates`, `replay`,
 * `suspended`) — an enumeration a plan join needs, not a composition (see
 * the design note §4). Due-state and suspension for an item the composer
 * chose are read off that kept enumeration by {@link
 * queueItemsFromComposedSession}, never recomputed here.
 *
 * ## `[SESS-8.4]`: she gets a composition, not a different one
 *
 * The held sitting is read when active; when {@link
 * OpenReviewSessionInput.studySessionHolder} is idle, this module calls
 * {@link OpenReviewSessionInput.composeDefaultStudySession} — the SAME
 * composer Home and the session builder call, with no steering and the
 * default budget (design note §3c) — exactly once, and enters the result
 * into the holder before reading it, so a second call this same open never
 * composes twice. `null` back from that port (the study plan is not
 * configured) is treated as a composition failure, the same `{ ok: false }`
 * posture an unreadable vault already gets — see "a failure is reported"
 * above.
 *
 * ## P5-T07 / `[SESS-8.3]`: the plan, when there is one
 *
 * The study-session composer never prioritises across courses by a plan
 * (see its own module doc). Ordering by a published study plan is
 * `olea-core`'s `executeStudyPlanOverComposedRows` (`[SESS-8.3]`,
 * `ol-egov.132.3`) — C5.5's "core executes it", and the composed-rows twin
 * of `executeStudyPlan` that adds no cross-course sort of its own (C5.7,
 * F6.4) — and this is the composition's only caller in production: every
 * composed session's rows are run through it, `plan` included or `null`. A
 * `null` plan is not a special case here; `execute.ts`'s own doc calls the
 * `executeStudyPlan` twin's null-plan result "the Phase A shape", and the
 * composed-rows entry produces the identical shape (rows' own order, an
 * explicit `(null, null, null)` selection context) through the same path
 * Phase B does, rather than a second branch that could drift from it.
 *
 * **Which course, and which plan (`ol-egov.141.89.10.45`, C5.7, C5.8/`[D-193]`).**
 * `courseId` is always {@link ComposedStudySession.courseShares}'s one key
 * (F2.18/C5.6: the composer is always exactly one course) — so a concept the
 * plan also ranks in one of her OTHER courses is still read here, against
 * this course's own entry, never left unranked for want of it. `plan` is
 * never simply `input.plan`: a fresh sitting captures it (via {@link
 * StudySessionHolder.enter}'s `plan` argument) at the instant it is entered,
 * and every later read of that same sitting — a plain resume, or an
 * `[SESS-8.6]` outrun extension — reads that captured value back (via
 * {@link StudySessionHolder.resolveCompositionPlan}), never whatever
 * `input.plan` this call happens to carry. A queue that stamped a held
 * item's `yieldRank`/`planWeight`/`examProximity` against a plan that
 * refreshed since she opened would be silently disagreeing with the
 * interval preview it showed her minutes earlier over the SAME item — the
 * identical reasoning this module's own `now` doc gives for one clock.
 * **The fresh-entry side of the same capture (`ol-egov.141.89.10.4.1`, bug
 * fix).** `.45` fixed the RESUME half; the fresh-sitting `enter()` call
 * itself captured `input.plan ?? null` — a value the caller
 * (`main.ts`'s `buildReviewSessionInput`) fixes once, when it builds this
 * input object, before {@link OpenReviewSessionInput.composeDefaultStudySession}
 * is ever called. A plan refresh landing while that call is in flight left
 * the sitting entered against a plan the composition never actually saw —
 * the exact race `main.ts`'s `lastComposedSessionPlan` field already closed
 * for `enterStudySessionHolderForStart`'s Start path. {@link
 * OpenReviewSessionInput.composedSessionPlan}, read AFTER that call settles,
 * closes it here too; see that port's own doc.
 *
 * ## C5.3 / `[D-090]`: a duplicated item id's losing copy is withheld (`ol-v7r5.88`)
 *
 * When one item id is found in more than one note, `olea-core`'s
 * `resolveInstrumentDuplications` runs over the kept enumeration: the copy
 * the walk keeps is the one she is served, the losing copy never reaches her
 * queue, and each losing note gets a confirmation entry, persisted by
 * `./duplication-confirmation-store.ts` in its own dot folder (`[D-380]`),
 * never in the automatic processing queue and never in her notes. The
 * withholding is computed from the live collision on every open, whatever a
 * stored record's status says — "one scheduling history is never fed by two
 * physical items" holds while the entry waits and after she answers. Nothing
 * here asks her anything: no clause defines an affordance to confirm or
 * decline, so this stops at the record. A failed write of that record never
 * costs her the review; the next open writes it.
 *
 * ## F2.22's `rankedReason` closes `queue-adapter.ts`'s named strip point (`ol-3ux7.5.57.14.58`, `[D-331]`/`[D-374]`)
 *
 * `olea-core`'s `study-session/build.ts` computes `StudySessionItem.rankedReason`
 * at composition time, keyed by concept, but `session/build.ts`'s
 * `queueItemsFromComposedSession` — the one production translator into this
 * adapter's `QueueItem[]` input — builds each row from an explicit field list
 * that does not name it, and neither `QueueItem` nor `PlannedQueueItem` has a
 * field to carry it. `queue-adapter.ts`'s own module doc names the fix this
 * module makes: `rankedReasonsById` is built HERE, straight off the SAME
 * `composedItems` array (`withholdLosingCopies`'s own output) that
 * `queueItemsFromComposedSession` already reads, keyed by `instrumentId` —
 * never a second composition, never a second walk. Only an item whose
 * `rankedReason` is actually present contributes an entry; nothing here
 * computes, defaults or paraphrases one (F2.22: "the reason exists for every
 * item... what is ruled here is where it is displayed, not whether it is
 * held"). `adaptExecutedReviewQueue` reads the map and never fabricates a
 * reason for a key it does not find. Until `oracle.rank.v1` has a production
 * caller (`ol-egov.142.2`, open), every real `StudySessionItem.rankedReason`
 * is `undefined` and this map is empty — honest, not a regression this
 * module introduces.
 *
 * ## `[D-323]`'s instrument-standing reader (`ol-egov.141.89.6.4`, `ol-egov.141.89.10.45`, `ol-egov.141.89.6.54`)
 *
 * `./session.ts`'s `logAndAdvance` withholds an F2.12 explain-back offer and
 * routes to item repair instead when the just-graded instrument's own
 * recorded standing is suspect — but the port's own doc says the real reader
 * belongs here, where the whole review log is already in hand. Two of the
 * ruling's six named concerns are real, wired production reads today,
 * unconditionally: `rejected` (a `rejected` verdict or a defect suspension —
 * `validity.provenInvalid`; **a grade dispute resolved `corrected` is NOT
 * folded onto it since row 14 of David's 2026-09-29 rulings**, see {@link
 * readInstrumentStanding}'s own doc) folds straight off the SAME
 * `composed.entries` this module already reads for
 * `replayUnconsumedSchedulingObservations`/
 * `buildSupportLevelHistoryLookup`, no second parse. `contested` (an open,
 * unresolved grade dispute) needs one MORE fact `composed.entries` does not
 * carry — `review-log/parse.ts`'s own doc: a dispute line is deliberately
 * pulled OUT of `entries` into a separate `disputes` array, and
 * `readReviewLogHistory` (what `buildReviewSession` calls) discards that
 * array entirely (`today/data-source.ts`'s own `TodayPanelInput.disputes`
 * doc names the identical gap) — so this module re-reads the SAME
 * `additionalPaths` files a second time, the same "duplicated rather than
 * shared: different bead's owns, and this is six lines" precedent
 * `today/data-source.ts`'s own `disputesFromFiles` already sets in this
 * package, rather than widen `session/history.ts` (core, outside this
 * lane's owns). See {@link disputesFromReviewLog}.
 *
 * **Two more are real, wired reads, each conditional on a caller actually
 * supplying its own optional input (`ol-egov.141.89.6.54`) — absent means
 * exactly today's behaviour, never guessed toward clear:** `pending-
 * revalidation` reads {@link OpenReviewSessionInput.citationHashStore} when
 * supplied (mirroring `session-builder/provider.ts`'s own
 * `resolveCitationPendingRevalidation`, duplicated rather than shared for
 * the identical reason `disputesFromReviewLog` is); `safety-information-
 * unavailable` reads {@link OpenReviewSessionInput.safetyUnavailableInstrumentIds}
 * when supplied — a bare passed-through set, because (unlike pending-
 * revalidation) this module's OWN same-open enumeration can never supply it
 * itself; see that field's own doc for why. The remaining two concerns
 * (`changed-source-passage`, `flagged`) stay genuinely unread — matching
 * this port's own "an honest gap, not a guessed false" doc — see {@link
 * readInstrumentStanding}'s own doc for exactly why each of the four
 * caller-dependent-or-unreached concerns is where it is, and the follow-up
 * each one needs.
 */

import type { StudyPlanEnvelope } from 'olea-contracts';
import type {
  AssessmentRecord,
  ComposedStudySession,
  ConceptRecord,
  ConceptRelation,
  ConfusionRoutingDecision,
  ConfusionRoutingInput,
  DeletedInstrumentMatch,
  DeletedInstrumentRecord,
  DisputeLogRecord,
  DistractorProvenance,
  InstrumentStanding,
  InstrumentStandingConcern,
  InstrumentValidityProjection,
  QueueFilter,
  RandomSource,
  Scheduler,
  SittingScopeSnapshot,
  SittingStalenessInput,
  StudySessionItem,
  VaultInstrumentRecord,
  VaultPath,
  VaultSource,
} from 'olea-core';
import {
  buildReviewSession,
  calendarDaysEndingOn,
  diffSittingScopeSnapshots,
  EMPTY_SITTING_SCOPE_SNAPSHOT,
  executeStudyPlanOverComposedRows,
  hashContent,
  listFolder,
  matchDeletedInstrumentIds,
  projectInstrumentValidity,
  queueItemsFromComposedSession,
  REVIEW_LOG_EXTENSION,
  REVIEW_LOG_FOLDER,
  readDistractorProvenance,
  readInstrumentCitation,
  readInstrumentCitationRecord,
  readReviewLogFile,
  readReviewLogHistory,
  replayedStateOf,
  replayUnconsumedSchedulingObservations,
  resolveInstrumentDuplications,
  resolveInstrumentRepair,
  reviewLogPath,
  suspendedInstrumentIds,
} from 'olea-core';
import type { DraftAcceptPort } from '../generation/accept.js';
import type { DraftCacheStore } from '../generation/cache-store.js';
import {
  draftedInstrumentIdsOf,
  draftInputNotesHold,
  keptInputNotesHold,
  type PathNow,
} from '../generation/input-notes.js';
import { toDraftReviewQueueItem } from '../generation/review-adapter.js';
import { stripOleaFrontmatterWrites } from '../generation/strip-olea-frontmatter.js';
import type { DraftRecord } from '../generation/types.js';
import {
  evaluateInstrumentStanding,
  evaluateSchedulingObservationRouting,
} from '../grading/wiring.js';
import { canonicalizeForMateriality } from '../ingestion/materiality/canonical.js';
import {
  type CitationHashStore,
  readHeldDraftIds,
} from '../ingestion/materiality/citation-hash-store.js';
import { stripQuestionBlocks } from '../ingestion/materiality/citation-material.js';
import {
  citedPassagePath,
  HIDDEN_PATH_SEGMENT,
  notesFollowedByAnchor,
} from '../ingestion/materiality/citation-revision-wiring.js';
import { resolveAnchoredPassage } from '../ingestion/materiality/passage-grain.js';
import { transcriptAnchorCheck } from '../ingestion/materiality/transcript-grain.js';
import { createStampOnFirstSightPort } from '../instrument-stamping/port.js';
import { writeBackSilentRepair } from '../instrument-stamping/repair-write-back.js';
import { createVaultMisconceptionStore } from '../misconception/store.js';
import {
  type CompositionRecorder,
  compositionIdentityOf,
  createCompositionRecorder,
} from '../session/composition-recorder.js';
import type { StudySessionHolder } from '../session/holder.js';
import { localToday, SCHEDULING_HISTORY_PROBE_DAYS } from '../today/data-source.js';
import type { GradeContestPort } from './contest.js';
import { type DuplicateContentSetAside, setAsideDuplicateContent } from './duplicate-content.js';
import {
  type DuplicationConfirmationEntryInput,
  proposeDuplicationConfirmations,
  proposeRepairChoiceConfirmations,
  type RepairChoiceConfirmationEntryInput,
} from './duplication-confirmation-store.js';
import type { ExplainWhyPort } from './explainWhy.js';
import { describeInterval } from './interval.js';
import { createItemValidationProposalReader } from './item-validation-wiring.js';
import {
  type Clock,
  createVaultResolutionEvidenceAppendPort,
  type EditPort,
  type ExplainBackOfferLogPort,
  type NoteExistsPort,
  type ReviewLogPort,
  type SuspendPort,
} from './ports.js';
import { createPrerequisiteEvidenceReader } from './prerequisite-evidence-wiring.js';
import {
  adaptExecutedReviewQueue,
  buildSupportLevelHistoryLookup,
  createFrozenReviewQueue,
  type FrozenReviewQueue,
} from './queue-adapter.js';
import {
  buildRepairChoice,
  type RepairChoiceCandidate,
  repairCandidateDigests,
} from './repair-choice.js';
import { type ContestRegradeEnqueuePort, ReviewSession } from './session.js';
import { createStrongRecallProposalReader } from './strong-recall-wiring.js';
import type { ReviewQueueItem } from './types.js';

/** The five side-effecting seams plus the clock, exactly as `ReviewSessionDeps` names them. */
export interface ReviewSessionPorts {
  readonly reviewLog: ReviewLogPort;
  readonly suspendPort: SuspendPort;
  readonly editPort: EditPort;
  readonly noteExists: NoteExistsPort;
  readonly clock: Clock;
  /** F3.3/`[D-097]`'s accept-at-first-presentation seam (`ol-p3t07a`, `ol-mfn0`). */
  readonly draftAcceptPort: DraftAcceptPort;
  /**
   * F2.7's on-demand explain-why port (`ol-sn1q`). Optional; absent means AI
   * features are "greyed" (F7.8, plan §7.1) — same posture
   * `ReviewSessionDeps.explainWhyPort` documents, threaded straight through.
   */
  readonly explainWhyPort?: ExplainWhyPort;
  /**
   * F2.12's confusion-routing decision (`ol-h2bx`). Optional; absent reads
   * as "never offer" — same posture `ReviewSessionDeps.evaluateConfusionRouting`
   * documents, threaded straight through.
   */
  readonly evaluateConfusionRouting?: (input: ConfusionRoutingInput) => ConfusionRoutingDecision;
  /**
   * `[D-046]` clause 4 / `[D-095]` (`ol-fgba` [DISP-1]): the grade the session
   * asserts about an answered MCQ carries the same contest gesture every other
   * claim carries. Optional; absent means the gesture is not drawn at all —
   * never drawn and inert. Threaded straight through, same posture as the two
   * ports above.
   */
  readonly gradeContestPort?: GradeContestPort;
  /**
   * `[D-360]` (`ol-egov.141.89.9.34`): the queued regrading workflow's
   * moment-of-dispute trigger, called by the session right after
   * `gradeContestPort` records a dispute. Optional; absent means a contest is
   * still recorded and simply enqueues nothing — `ReviewSessionDeps
   * .contestRegradeEnqueuer`'s own posture, threaded straight through. Inert
   * until `main.ts` supplies it.
   */
  readonly contestRegradeEnqueuer?: ContestRegradeEnqueuePort;
  /**
   * The D7.1 write path for F2.12's explain-back offer and its paired
   * decline (`[D-178 / LOG-3]` item 2, `ol-0r92.28`). Optional; absent means
   * the offer still renders and simply writes nothing — same posture
   * `ReviewSessionDeps.explainBackOfferLog` documents, threaded straight
   * through. `ports.ts`'s `createVaultExplainBackOfferLogPort(vault,
   * deviceId)` is the real implementation; wiring it into this field is the
   * caller's job (`main.ts`, alongside `reviewLog`/`suspendPort` a few lines
   * above it), not this module's.
   */
  readonly explainBackOfferLog?: ExplainBackOfferLogPort;
}

export interface OpenReviewSessionInput {
  /** `ol-egov.141.89.5.41`: told the exact text of each first-sight stamp write, so the materiality watch can tell Olea's own stamp from her edit. */
  readonly onStampWrite?: (path: VaultPath, writtenText: string) => void;
  readonly vault: VaultSource;
  readonly scheduler: Scheduler;
  /** Names this device's own log files for the probe below (C5.2). */
  readonly deviceId: string;
  readonly ports: ReviewSessionPorts;
  /** F2.5. Omitted means no filter — the whole due set. */
  readonly filter?: QueueFilter;
  /** Injected for deterministic MCQ sampling under test; production takes `Math.random`. */
  readonly random?: RandomSource;
  /** Overridable for tests. Defaults to the same window the Today panel probes. */
  readonly probeDays?: number;
  /**
   * The cached study plan, or `null`/omitted when there is none (F2.8's Phase
   * A: never configured, never refreshed successfully, or C5.5's plan simply
   * has not published for this vault yet). Always run through
   * `executeStudyPlan` — see the module doc for why `null` is not a special
   * case here.
   */
  readonly plan?: StudyPlanEnvelope | null;
  /**
   * F3.3/`[D-097]`'s "new" badge (`ol-p3t07a`): every `status: 'pending'`
   * record is read fresh and merged into today's queue, AFTER the
   * instruments the session builder chose (`[D-568]`). Omitted means no drafts are offered — a
   * caller with no generation pipeline wired (a test, the workbench) gets
   * exactly the queue `buildReviewSession` composed, unchanged.
   */
  readonly draftCache?: DraftCacheStore;
  /**
   * `ol-egov.141.89.5.108` ([D-508]): told of each rewritten question's successor draft the session
   * sets aside because the transcript or file it cites no longer has the version it was drafted
   * from, so the revision job drafts it again against the source as it stands (`main.ts` composes
   * the ingestion wiring's `redraftSetAsideSuccessor`). The draft is set aside either way; a
   * failure here never changes that. Omitted: set aside, nothing more, as before.
   */
  readonly redraftSetAsideSuccessor?: (draft: DraftRecord) => Promise<void>;
  /**
   * `ol-egov.141.89.2.39` (finding F; `[D-576]`, `[D-628]`): where a recorded input-note path stands
   * now, given a rename Olea saw whose moves are still being written (`main.ts` composes the citation
   * pass's `renamedPathOf`). The presentation checks read an input note through it, so a rename alone
   * never sets a question aside. Omitted: every path is read as recorded.
   */
  readonly renamedPathOf?: (path: VaultPath) => VaultPath;
  /**
   * `part-of` edges available at composition time (C7.9; `ol-v7r5.7`) —
   * forwarded straight to `buildReviewSession`'s `relations` input, which
   * runs `session/build.ts`'s containment co-presence filter over them.
   * Omitted means none, the same real no-op `buildReviewSession` itself
   * documents rather than a degraded mode this module invents.
   */
  readonly relations?: readonly ConceptRelation[];
  /**
   * `ol-egov.141.51.1.1` [INTERV-16]: the concept records
   * `relations`' names join against — `../concept/prerequisite-order.js`'s
   * `resolvePrerequisiteConceptKeys` own name→key fold, the same join
   * `prerequisite-order.spec.ts` documents. Omitted or empty means the
   * prerequisite-aware F2.12 branch below never resolves an edge (the
   * ordinary offer stands), the same real no-op {@link relations} above
   * documents when IT is omitted — this module invents no degraded mode
   * of its own. `main.ts` already holds this list (`this.conceptRecords`,
   * refreshed on the same ingestion tick as the relations it forwards to
   * {@link relations}) but does not yet pass it here. Threading one more
   * line at its existing `relations: this.servedRelationEdges()` call site
   * would make the branch below fully live; `main.ts` is outside this
   * bead's owned paths (`../concept/prerequisite-order.js`,
   * `../mastery/rollup.js`, this file only), so that line is filed as a
   * follow-up rather than done here.
   */
  readonly concepts?: readonly ConceptRecord[];
  /**
   * F2.19 (`ol-vr8z`): assessment records, forwarded straight to
   * `buildReviewSession`'s `assessments` input, which resolves them (against
   * its own concept enumeration) into the `assessmentContext` map
   * `session/build.ts`'s containment-adjacent F2.19 grouping reads — the same
   * real no-op posture `relations` above documents when omitted. This module
   * has no settings store of its own to source the assignments-base path
   * `session-builder/provider.ts` reads assessments from (`ObsidianStudyPlanSettingsStore`
   * via `ObsidianDataHost`) — deliberately, per this file's own "Obsidian-free
   * on purpose" doc — so the caller (`main.ts`, which already holds that host)
   * is the one that resolves the array and hands it over, same shape as
   * `relations`.
   */
  readonly assessments?: readonly AssessmentRecord[];
  /**
   * C5.8's freeze seam (`ol-v7r5.35`, `[D-193]`): when supplied, the queue's
   * already-executed items route through this queue's `open`/`extend` verb
   * (per {@link OpenReviewSessionInput.frozenQueueMode}) instead of a bare,
   * always-recomposing `adaptExecutedReviewQueue` call — see
   * `queue-adapter.ts`'s `createFrozenReviewQueue`. Omitted (every test in
   * `open-session.spec.ts`, and the workbench) keeps today's per-call
   * recompose; only a caller that constructs ONE instance per opened tab
   * ({@link createReviewSessionOpener} below) and threads it through every
   * call for that tab actually holds a session still.
   */
  readonly frozenQueue?: FrozenReviewQueue;
  /** `'open'` (the default) or `'extend'` — which {@link frozenQueue} verb this call routes through. Ignored when `frozenQueue` is omitted. */
  readonly frozenQueueMode?: 'open' | 'extend';
  /**
   * `'open'`-mode-only: the frozen sitting's own material-change facts,
   * computed by the caller ({@link createReviewSessionOpener}) from data this
   * module has no way to remember between calls. See `queue-adapter.ts`'s
   * `OpenFrozenReviewQueueInput.staleness` doc.
   */
  readonly frozenQueueStaleness?: SittingStalenessInput;
  /**
   * `[SESS-8.4]` (`ol-egov.132.4`, `docs/dev/one-assembly-path.md` §3a/§3c):
   * the one plugin-wide `SittingState<ComposedStudySession>` holder — "Home,
   * the session builder, Today and the review tab all read that one
   * holder." When it already holds an active sitting (Start committed one,
   * or an earlier open of this tab composed one via {@link
   * composeDefaultStudySession} below), this module reads it verbatim and
   * runs no selection step of its own. `main.ts` constructs exactly one
   * instance for the whole plugin and passes it here unchanged.
   */
  readonly studySessionHolder: StudySessionHolder;
  /**
   * `[D-395]` (`ol-egov.141.89.10.65`): the one writer of composition records — see
   * `session/composition-recorder.ts`. This module is the door every answer passes through, so it
   * records a session as it becomes actual: a fresh composition as it enters the holder, a sitting
   * Start entered without a record (before any answer), and a keep going that changed the list.
   * Omitted (every caller today, `main.ts` included) builds one over this call's own
   * {@link vault} and {@link deviceId}; a test supplies its own to observe or fail the writes.
   */
  readonly compositionRecorder?: CompositionRecorder;
  /**
   * `[SESS-8.4]` (§3c): composes a fresh `ComposedStudySession` with no
   * course/topic/concept steering and C5.5's default budget — the SAME
   * assembly Home and the session builder use
   * (`session-builder/provider.ts`'s `composeStudySessionForRequest`),
   * reached through `main.ts`'s own port rather than a second, differently-
   * assembled call. Called ONLY when {@link studySessionHolder} is found
   * idle, and the result is entered into it before this module reads it —
   * "she gets a composition, not a different one." `null` means the study
   * plan is not configured yet (the same `'unavailable'` state Home and the
   * session builder already surface); this module treats that as a
   * composition failure, the same posture an unreadable vault already gets
   * (see the module doc).
   */
  readonly composeDefaultStudySession: () => Promise<ComposedStudySession | null>;
  /**
   * `ol-egov.141.89.10.4.1` (bug fix): the plan value the fresh compose
   * above actually read, called ONLY after {@link composeDefaultStudySession}
   * settles, and read in its place for the fresh-sitting entry below — never
   * `input.plan` there. `plan` is captured by the caller
   * (`main.ts`'s `buildReviewSessionInput`) once, when this input object is
   * built, which is BEFORE `composeDefaultStudySession` is ever called — the
   * exact same defect `main.ts`'s `lastComposedSessionPlan` field (see its
   * own doc) already fixes for `enterStudySessionHolderForStart`'s Start
   * path: a `refreshCachedStudyPlan` tick landing while the compose await is
   * in flight left the entered sitting's stamped plan disagreeing with the
   * plan the composition actually joined against. Omitted (every fixture in
   * `open-session.spec.ts` that does not exercise this exact race) falls
   * back to `input.plan ?? null` — today's behaviour, unchanged.
   */
  readonly composedSessionPlan?: () => StudyPlanEnvelope | null;
  /**
   * `[SESS-8.6]` (`ol-egov.132.6`, `[SESS-11]`'s own close notes): F2.17/
   * C5.8's "outrun the target" growth for the held composition. Called ONLY
   * when {@link studySessionHolder} holds an active sitting AND
   * {@link frozenQueueMode} is `'extend'` — the "Keep going" path
   * ({@link ReviewSessionOpener.extend}) — with the sitting's own
   * `ComposedStudySession` as `previous`. Composes a wider candidate list
   * through the SAME assembly {@link composeDefaultStudySession} uses
   * (`session-builder/provider.ts`'s `composeStudySessionForRequest`) and
   * calls `olea-core`'s `extendComposedStudySession(input, previous)` at a
   * wider `budgetMinutes` — see `main.ts`'s `extendDefaultStudySession` for
   * the wiring. `null` means the same "nothing to compose" condition
   * {@link composeDefaultStudySession} already reports (vault wiring not up,
   * or the study plan is not configured); this module then keeps the
   * sitting's existing items unchanged rather than treating it as a
   * failure — an outrun that finds nothing new is not an error, the same
   * posture `queue-adapter.ts`'s own `FrozenReviewQueue.extend` already
   * takes for "every candidate already present." Omitted entirely (every
   * test in `open-session.spec.ts` that does not exercise this path) keeps
   * today's behaviour: an active sitting's items never grow on `extend`.
   */
  readonly extendDefaultStudySession?: (
    previous: ComposedStudySession,
  ) => Promise<ComposedStudySession | null>;
  /**
   * `[D-351]`/`[D-323]` (`ol-egov.141.89.6.54`): the plugin's own citation
   * pending-revalidation store — the SAME `CitationHashStore` interface
   * `session-builder/provider.ts`'s `citationHashStore`/
   * `resolveCitationPendingRevalidation` already read for the identical
   * store (see that file). When supplied, {@link readInstrumentStanding}'s
   * `pending-revalidation` concern becomes a real, wired read: an
   * instrument this open's own `composed.instruments.records` still
   * schedules, whose PERSISTED `pendingRevalidation` fact the store
   * confirms current right now (`isPendingRevalidationCurrent`, re-checked
   * per instrument rather than trusted from `loadAll()`'s snapshot alone —
   * the identical "a late result for an earlier edit must not clear a newer
   * pending state" argument that provider's own resolver doc gives), reads
   * suspect. This module builds its own copy of those same few lines rather
   * than importing that provider's resolver — the "duplicated rather than
   * shared: different bead's owns, and this is six lines" precedent {@link
   * disputesFromReviewLog} above already sets in this file.
   *
   * Omitted — every test in `open-session.spec.ts`, and every caller before
   * this bead — keeps today's behaviour exactly: `pending-revalidation`
   * stays genuinely unread, never guessed toward clear (this module's own
   * "an honest gap, not a guessed false" doc). `main.ts:2035` already
   * constructs one (`this.citationHashStore = new
   * ObsidianCitationHashStore(this)`) for a different consumer
   * (`citation-revision-wiring.ts`'s tick); threading that SAME instance
   * here too is `main.ts`'s own one-line follow-up (see this bead's
   * report) — the store's persisted state is one truth regardless of who
   * reads it.
   */
  readonly citationHashStore?: CitationHashStore;
  /**
   * `[D-323]`'s `safety-information-unavailable` (M5, C5.3) concern
   * (`ol-egov.141.89.6.4`, `ol-egov.141.89.6.54`): every instrument id
   * currently withheld somewhere for an unresolved embedded asset — the
   * CALLER's job to supply, never this module's own `composed.instruments
   * .invalidMcqBlocks`/`.invalidCardBlocks` from the SAME open. Those two
   * lists can never name the instrument {@link readInstrumentStanding} is
   * actually asked about: `session/build.ts`'s
   * `queueItemsFromComposedSession` drops any queue item whose id is
   * missing from THIS SAME `composed.recordsById` before grading is even
   * possible, so an id gradable in this open's queue and an id M5-invalid
   * in this open's own walk are disjoint by construction — the identical
   * "an instrument reading stale AT COMPOSITION can never be the
   * just-graded instrument this function is asked about" argument this
   * module's doc already gives for `changed-source-passage`. A real signal
   * needs a SEPARATE, independently-timed observation (a background walk
   * `main.ts` keeps between opens, the same role {@link citationHashStore}
   * plays for pending-revalidation) — not built yet; no `main.ts` value
   * exists today to supply it (see this bead's report; a persisted tracker
   * would itself be Class C, not this lane's to invent unprompted).
   *
   * Omitted — every caller before this bead — reads exactly as before:
   * genuinely unread, never guessed toward clear, same posture as every
   * other absent concern here.
   */
  readonly safetyUnavailableInstrumentIds?: ReadonlySet<string>;
  /**
   * C5.3 / `[D-090]`'s deleted-id repair, the matching half's other input (`ol-v7r5.91`): what the
   * PREVIOUS open's own walk observed of every instrument, so THIS walk can find an id that
   * disappeared since and either repair it silently at near-certainty or — per `[D-392]` — offer
   * her one grouped choice, persisted by {@link resolveDeletedInstrumentIds} into
   * `./duplication-confirmation-store.ts`'s shared folder. {@link createReviewSessionOpener} is the
   * one caller that holds this across opens, in memory, for the SAME tab's lifetime — the identical
   * "in-memory, per-tab, between opens" role its own `scope`/`snapshot` already play, and the same
   * "omitted stays genuinely unread" posture {@link citationHashStore} documents: a persisted
   * cross-restart tracker would itself be a Class C schema this lane does not invent unprompted
   * (see `safetyUnavailableInstrumentIds`'s own doc above for the identical call). Omitted — every
   * caller before this bead, and every FIRST open of a tab — runs no repair matching at all, exactly
   * today's behaviour: nothing here treats "nothing to compare against yet" as a deleted id.
   *
   * Each entry also carries the type the walk observed (`ol-v7r5.105`): the silent near-certain
   * repair writes the id back only onto an item of the type that earned its history.
   */
  readonly previousInstrumentEnumeration?: readonly EnumeratedInstrument[];
}

export type OpenReviewSessionOutcome =
  | {
      readonly ok: true;
      readonly session: ReviewSession;
      /** What she will actually be shown, for a caller that wants to say so. */
      readonly itemCount: number;
      /**
       * The frozen-eligible portion of the session's queue — `scheduled`
       * below, BEFORE any pending drafts are appended. {@link
       * createReviewSessionOpener} reads this to track what the freeze
       * already holds (`extend`'s diff base) and to build the next
       * material-arrival watermark. Never rendered directly by a view.
       */
      readonly scheduledQueue: readonly ReviewQueueItem[];
      /** F2.17's deferrals — a second instrument on a concept already represented. */
      readonly deferredCount: number;
      /**
       * This open's own enumeration, shaped for {@link
       * OpenReviewSessionInput.previousInstrumentEnumeration}'s NEXT call — {@link
       * createReviewSessionOpener} is the one caller that threads it through; every other caller
       * may ignore it. Every instrument this walk observed, whatever its duplication/repair fate.
       */
      readonly instrumentEnumeration: readonly EnumeratedInstrument[];
      /**
       * `[D-627]` (`ol-3ux7.5.57.98`): each queue item withheld because an earlier item has the
       * same content, with the reason and both copies' ids and concept ids. In memory only, never
       * persisted; empty when nothing repeated. See `./duplicate-content.ts`.
       */
      readonly duplicateContentSetAside: readonly DuplicateContentSetAside[];
    }
  | { readonly ok: false; readonly error: unknown };

/**
 * "today" / "tomorrow" / "in 6 days" for the empty screen's *next* item.
 *
 * **Whole local calendar days, not elapsed hours.** An item due at 18:00 when
 * it is 14:00 is due *today*, and an hours-based rounding would call it
 * tomorrow. Her day is a fact about the device she is sitting at (the same
 * reasoning `today/data-source.ts`'s `endOfLocalDay` gives), so both instants
 * are collapsed to local midnight before the difference is taken.
 *
 * This is the one forward-looking sentence in the review view, and it is safe
 * in exactly the state it appears in: the queue is empty, so there is nothing
 * she can rate that would move the date while she is reading it. Compare the
 * design-mock line §8.2 rejected, which named a specific future weekday as the
 * next scheduled point: that was both a completeness claim over the whole deck
 * and falsified by the next rating. This names one instant already on record
 * and claims nothing about what else exists.
 */
export function nextDueLabel(now: Date, nextDue: Date | null): string | null {
  if (nextDue === null) return null;
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(nextDue) - midnight(now)) / 86_400_000);
  return describeInterval(days);
}

/**
 * Compose today's session over a real vault.
 *
 * Never throws: every failure mode of the walk, the log read and the replay
 * comes back as `{ ok: false }` carrying the original error, so the caller
 * decides what to say rather than an exception escaping into a view's
 * `onOpen`.
 */
export async function openReviewSession(
  input: OpenReviewSessionInput,
): Promise<OpenReviewSessionOutcome> {
  const now = input.ports.clock.now();

  try {
    // `.olea/reviews/` is dot-prefixed, and Obsidian's `vault.getFiles()` does
    // not return dot-prefixed trees — so a listing-blind host finds this
    // device's own log only by exact path. The window is the Today panel's
    // constant rather than a second number: the panel counting one set and the
    // queue offering another is the failure F6.1's `@manual` scenario ("the
    // count she reads is the session she gets") exists to catch.
    const probeDays = input.probeDays ?? SCHEDULING_HISTORY_PROBE_DAYS;
    const additionalPaths: readonly VaultPath[] = calendarDaysEndingOn(
      localToday(now),
      probeDays,
    ).map((day) => reviewLogPath(day, input.deviceId));

    // `[SESS-8.4]`: kept for its vault enumeration ONLY — `instruments`,
    // `recordsById`, `entries`, `candidates`, `replay`, `suspended`. Its own
    // `composed.queue` (`composeQueue`'s selection) is deliberately never
    // read below; row 6 (`ol-egov.132.6`) retires the call once nothing
    // production reads it anywhere. See the module doc.
    // `ol-egov.141.89.5.59`: re-read at each presentation, never the frozen `composed.entries`,
    // because a suspension appended after this open is exactly what it must see.
    const suspendedAtPresentation = async (): Promise<ReadonlySet<string>> =>
      suspendedInstrumentIds(
        (await readReviewLogHistory(input.vault, { additionalPaths })).entries,
      );
    const reviewSessionBuild: Parameters<typeof buildReviewSession>[0] = {
      vault: input.vault,
      scheduler: input.scheduler,
      now,
      reviewLog: { additionalPaths },
      // `[D-357]`: every review this opens is logged under each concept's permanent key (the
      // `.olea/concepts/` sidecar), the key Today, the registry, the grove and the plan read too —
      // never the content-derived stand-in.
      instruments: { concepts: { stampConceptKeys: true } },
      ...(input.filter !== undefined ? { filter: input.filter } : {}),
      ...(input.relations !== undefined ? { relations: input.relations } : {}),
      ...(input.assessments !== undefined ? { assessments: input.assessments } : {}),
    };
    let composed = await buildReviewSession(reviewSessionBuild);

    // C5.3 / `[D-090]`/`[D-392]` (`ol-v7r5.91`, `ol-v7r5.105`): find every id that disappeared
    // since `input.previousInstrumentEnumeration` and, for each with at least one candidate,
    // decide silent repair vs. her grouped choice — see that field's own doc for why "no
    // previous enumeration supplied" is an honest "nothing to compare against yet," never a
    // guessed "nothing deleted." A grouped choice is only ever recorded; a silent near-certain
    // repair writes the id back into its successor's own metadata position. When that write
    // changed a note, the walk is taken once more, so THIS open already serves the item under
    // its recovered id and history rather than logging a rating under a fresh identity; an open
    // that wrote nothing walks once, exactly as before. Serving the raw candidate item itself
    // while a choice is open is unruled (open question, not this bead's to invent): today's
    // behaviour is unchanged — nothing here withholds or reorders a queue row the way
    // `withholdLosingCopies` does for a duplicate.
    if (input.previousInstrumentEnumeration !== undefined) {
      const repair = await resolveDeletedInstrumentIds(
        input.vault,
        input.previousInstrumentEnumeration,
        composed.instruments.records,
        now.getTime(),
      );
      if (repair.wroteNote) composed = await buildReviewSession(reviewSessionBuild);
    }

    // C5.3 / `[D-090]` (`ol-v7r5.88`): withhold every duplicated id's losing
    // copy, off the SAME kept enumeration, and record each losing note's
    // confirmation entry (`[D-380]`) — see the module doc. Pure, then one
    // store call that reads and writes nothing in the ordinary, duplicate-free
    // case.
    const duplication = resolveInstrumentDuplications({
      records: composed.instruments.records,
      duplicateInstrumentIds: composed.duplicateInstrumentIds,
      candidates: composed.candidates,
      now: now.getTime(),
    });
    await recordDuplicationConfirmations(
      input.vault,
      composed.instruments.records,
      duplication.confirmationQueueEntries,
    );

    // `[D-090]`/`[D-392]` (`ol-v7r5.91`): this open's own enumeration, in the shape
    // `matchDeletedInstrumentIds` needs on BOTH sides — `input.previousInstrumentEnumeration`'s
    // next call reads it back as `previous` (see that field's own doc). Off the SAME
    // `composed.instruments.records` above, after any repair write-back's re-walk.
    const instrumentEnumeration = enumerateInstruments(composed.instruments.records);
    const duplicatedInstrumentIds = new Set(
      composed.duplicateInstrumentIds.map((duplicate) => duplicate.instrumentId),
    );

    // `[SESS-8.4]` (design note §3a/§3c): she gets the ONE composition, not
    // a private selection step. Reads the held sitting when active; composes
    // once through the port when idle and enters the result before reading
    // it — see the module doc's "she gets a composition, not a different
    // one".
    const sitting = input.studySessionHolder.getSitting();
    // `[D-395]`: see `compositionRecorder`'s own doc. A write that fails never blocks the session;
    // the recorder hands the session back with its record queued under the same identity for the
    // next occasion (`ol-egov.141.89.10.93`), and it is served exactly as before.
    const compositionRecorder =
      input.compositionRecorder ??
      createCompositionRecorder({ vault: input.vault, deviceId: input.deviceId });
    let composedSession: ComposedStudySession;
    // C5.8/`[D-193]` (`ol-egov.141.89.10.45`): the plan this open joins
    // against, decided by the SAME branch below that decides whether this is
    // a fresh sitting or a resume — a fresh entry captures whatever `plan`
    // this call carries (the plan in force right now); every later read of
    // that sitting (a plain resume, or an outrun extension, which keeps the
    // same sitting) reads the FROZEN value `studySessionHolder` already
    // captured instead, never this call's own `plan` — see
    // `StudySessionHolder.resolveCompositionPlan`'s doc for the one
    // lazy-capture exception (a sitting entered elsewhere with no plan yet,
    // e.g. `main.ts`'s `enterStudySessionHolderForStart`).
    let compositionPlan: StudyPlanEnvelope | null;
    if (sitting.status === 'active') {
      // `[SESS-8.6]`: outrunning the target (`frozenQueueMode === 'extend'`,
      // the "Keep going" path) is the one case an active sitting's own items
      // may grow — never reorder, never drop, never duplicate, per C5.8 and
      // `extendComposedStudySession`'s own contract. Every other read of an
      // active sitting (a plain re-`open`, Home's preview, Today's render)
      // takes `sitting.items` verbatim, unchanged.
      const extended =
        input.frozenQueueMode === 'extend' && input.extendDefaultStudySession !== undefined
          ? await input.extendDefaultStudySession(sitting.items)
          : null;
      if (extended !== null) {
        // `[D-395]` condition 2: a keep going that changed the list appends its own extension
        // record under the same session; one that changed nothing appends nothing.
        composedSession = (await compositionRecorder.recordExtension(sitting.items, extended, now))
          .session;
        // The freeze clock does not restart on an extension — `enteredAt`
        // still marks when she opened THIS sitting, the same discipline
        // `queue-adapter.ts`'s own `FrozenReviewQueue.extend` states for the
        // identical reason (C5.8's idle threshold measures from when she
        // opened, not when the list was last topped up). `growActiveSitting`,
        // unlike `enter`, leaves the captured composition plan untouched —
        // an outrun grows the SAME sitting under the same plan's shares.
        input.studySessionHolder.growActiveSitting(sitting.enteredAt, composedSession);
      } else {
        // `[D-395]` condition 4: Start on Home entered this sitting (`main.ts`) and revealed this
        // tab; the record is written here, as the tab opens and before any answer. This is also
        // the occasion a record left queued by a failed write is retried, under the identity it
        // was first built with (`ol-egov.141.89.10.93`); a session already recorded with nothing
        // queued comes back unchanged. Whenever the recorder hands back a different session
        // object (a record landed), the held session is swapped for it in place — same sitting,
        // same `enteredAt`, same captured plan — so the holder keeps the object any still-queued
        // record is attached to.
        const outcome = await compositionRecorder.recordStart(sitting.items, now);
        composedSession = outcome.session;
        if (composedSession !== sitting.items) {
          input.studySessionHolder.growActiveSitting(sitting.enteredAt, composedSession);
        }
      }
      compositionPlan = input.studySessionHolder.resolveCompositionPlan(input.plan ?? null);
    } else {
      const fresh = await input.composeDefaultStudySession();
      if (fresh === null) {
        throw new Error(
          'openReviewSession: the study plan is not configured, so there is nothing for the study-session composer to build from',
        );
      }
      // `[D-395]`: opening review onto an idle session starts one — its record is appended before
      // the session enters the holder, so the held session always carries it.
      composedSession = (await compositionRecorder.recordStart(fresh, now)).session;
      // `ol-egov.141.89.10.4.1` (bug fix): `composedSessionPlan`, when
      // supplied, is read AFTER `composeDefaultStudySession` above has
      // settled — the plan the composition actually joined against — never
      // `input.plan`, which the caller captured before that call even ran
      // (see `composedSessionPlan`'s own doc). Falls back to `input.plan`
      // when the port is absent, unchanged from before this fix.
      compositionPlan = input.composedSessionPlan?.() ?? input.plan ?? null;
      // Captured beside the sitting, at the instant it begins.
      input.studySessionHolder.enter(now, composedSession, compositionPlan);
    }

    // `[D-323]` (`ol-egov.141.89.6.4`, `ol-egov.141.89.10.45`): `entries` is
    // the SAME `composed.entries` this module reads for
    // `liveSchedulingObservations`/`buildSupportLevelHistoryLookup` below —
    // no second parse there. `disputes` IS a second, deliberate read (see
    // `disputesFromReviewLog`'s own doc for why `composed.entries` cannot
    // carry them). See this module's doc's "`[D-323]`'s instrument-standing
    // reader" section and `readInstrumentStanding`'s own doc for exactly
    // which of the ruling's six concerns this covers. Folded here, ahead of
    // the join below, because the present-time check reads it too
    // (`ol-egov.141.89.2.14`, next comment).
    const disputes = await disputesFromReviewLog(input.vault, additionalPaths);
    const instrumentValidity = projectInstrumentValidity(composed.entries, disputes);

    // `[SESS-8.4]`/`[SESS-8.3]`: the composer's own ordered rows, translated
    // into the plan join's input off the SAME kept enumeration above (no
    // second vault walk, no second replay), then executed — C5.5's "core
    // executes it", with no cross-course sort of its own (C5.7, F6.4). A
    // `null` plan is the Phase A shape, not a branch — see the module doc.
    // A held item whose instrument left the enumeration since composition
    // (her note was deleted) is dropped, not thrown on, and reported in
    // droppedMissingRecordInstrumentIds (ol-egov.141.89.10.24); nothing reads
    // that report yet. A duplicated id's rows are cut to one before the join
    // (`withholdLosingCopies`), and the join reads the resolution's candidates,
    // which carry at most one per duplicated id (C5.3, `ol-v7r5.88`).
    //
    // `ol-egov.141.89.2.14`, the present-time check: a held sitting was
    // composed earlier, so a row naming an instrument that has since become
    // proven invalid — above all one she has since rejected (C5.3 as amended
    // by `[D-396]`: only her own deliberate restore returns it to
    // circulation) — is dropped here, as she opens the tab, never served. A
    // fresh composition already excludes it (`session-builder/provider.ts`'s
    // instrument index reads the same fold); this covers the sitting that
    // outlived her rejection. The rows keep their order; nothing is added.
    const composedItems = withholdLosingCopies(
      composedSession.model.items,
      duplicatedInstrumentIds,
    ).filter((item) => !instrumentValidity.provenInvalid.has(item.instrumentId));
    const { items: queueItems } = queueItemsFromComposedSession({
      items: composedItems,
      recordsById: duplication.recordsById,
      candidates: duplication.candidates,
      now,
    });
    // F2.22 (`ol-3ux7.5.57.14.58`, `[D-331]`/`[D-374]`): closes the strip
    // point `queue-adapter.ts`'s own module doc names — see this module's
    // doc's "F2.22's rankedReason" section. Off the SAME `composedItems`
    // array just read above, never a second walk; only an item that actually
    // carries a recorded reason contributes an entry, so a key absent here
    // reads as "no reason recorded" (never a generated or defaulted one) at
    // both `queue-adapter.ts` and `session.ts`'s hops.
    const rankedReasonsById = new Map<string, string>();
    for (const item of composedItems) {
      if (item.rankedReason !== undefined) {
        rankedReasonsById.set(item.instrumentId, item.rankedReason);
      }
    }
    // C5.7 (`ol-egov.141.89.10.18`, `ol-egov.141.89.10.45`, fixed by
    // `ol-egov.141.89.10.54`): NOT `courseShares.keys().next().value` —
    // `courseShares` carries a zero entry for every course in the wider
    // candidate pool whenever nothing narrowed the rows first, so its FIRST
    // key can name a course the session is not about (the exact defect
    // `.45` introduced; found by `.15`; see
    // `test/review/open-session.spec.ts`'s "the session's own dominant
    // course, not the first course-share key" suite). `dominantCourse`
    // (`ComposedStudySession.dominantCourse`, `study-session/compose.ts`) is
    // the unambiguous signal instead — the same field the outrun-extend fix
    // (`extend-outrun-course-filter.ts`) already reads for the identical
    // reason. Optional only in the degenerate case `focusPolicy ===
    // 'every-course'` ran (never this package's own callers) or no course
    // was eligible at all; `undefined` there degrades to `null`, the same
    // "no course named" honest-unranked posture `execute.ts`'s `resolveIndex`
    // already takes when more than one course claims a concept.
    const courseId = composedSession.dominantCourse ?? null;
    const executed = executeStudyPlanOverComposedRows({
      items: queueItems,
      plan: compositionPlan,
      courseId,
    });

    // `[D-220]`'s read side (`ol-yfyi`): one vault read per `mcq` instrument
    // in this enumeration, off the SAME `composed.instruments.records` this
    // module already has in hand — no second walk. Absent for every
    // instrument with no sidecar (nothing generated it, or it predates
    // D-220), which `queue-adapter.ts` reads as "no provenance" and never
    // fabricates.
    const distractorProvenanceById = await distractorProvenanceLookupFor(
      input.vault,
      composed.instruments.records,
    );

    // M2 resolution evidence (`ol-egov.141.89.6.35`, discovered-from
    // `ol-egov.141.89.6.32`/`ol-egov.141.89.6.19`): the local misconception
    // projection, read ONCE at composition time over `input.vault`/
    // `input.deviceId` — the same "needs the whole local misconception
    // projection, which a per-review-write port neither holds nor should
    // learn to compute" reason `ports.ts`'s `MisconceptionLookupPort` doc
    // gives for assigning this read to exactly this module, the same
    // per-vault-state pattern `liveSchedulingObservations` below follows for
    // `evaluateSchedulingObservationRouting`. `createVaultMisconceptionStore`
    // is the same store `main.ts` already calls for
    // `assessmentErrorAdjacency`: `load()` folds BOTH streams
    // (`.olea/misconceptions/` and the review log's `misconception-observed`
    // picks) through `olea-core`'s `projectMisconceptionsFromAllSources`, so
    // a wrong-MCQ-pick misconception counts here exactly as an authored one
    // does. `null` (an unreadable vault) reads as "no open misconception
    // known" — the same honest-absence posture `main.ts` already takes for
    // the identical `load()` result — never fabricated as "yes".
    const misconceptionRecords = await createVaultMisconceptionStore({
      vault: input.vault,
      deviceId: input.deviceId,
      now: () => now,
    }).load();
    const openMisconceptionConceptIds = new Set(
      (misconceptionRecords ?? [])
        .filter((record) => record.status === 'active' || record.status === 'fading')
        .map((record) => record.conceptId),
    );

    const compositionIdentity = compositionIdentityOf(composedSession);
    const adapterInput = {
      items: executed.items,
      recordsById: composed.recordsById,
      supportHistory: buildSupportLevelHistoryLookup(composed.entries),
      distractorProvenanceById,
      rankedReasonsById,
      ...(input.random !== undefined ? { random: input.random } : {}),
      // `[D-395]` condition 5 (`ol-egov.141.89.10.65`): the record THIS open
      // served this session under — its first record, or the latest
      // extension once she outran the target — stamped onto every item this
      // call's adapter builds (`queue-adapter.ts`'s
      // `AdaptExecutedReviewQueueInput.compositionId`). `ol-egov.141.89.10.93`:
      // read through `compositionIdentityOf`, so a record still queued for a
      // retry stamps the id it will be written under, and the review resolves
      // once the write lands. Absent on a preview or any composition the
      // recorder could not record at all (no provenance, or a caller outside
      // this module) — exactly `[D-395]`'s "absence is never a prompt to join
      // by time".
      ...(compositionIdentity !== undefined ? { compositionId: compositionIdentity } : {}),
    };
    // `ol-v7r5.35` (`[D-193]`): a caller-supplied `frozenQueue` routes this
    // call through C5.8's freeze instead of a bare, always-recomposing
    // `adaptExecutedReviewQueue` — see `OpenReviewSessionInput.frozenQueue`'s
    // doc. Every existing caller (this suite, the workbench) omits it and
    // gets today's unfrozen behaviour, unchanged.
    const scheduled = await markOleaGeneratedCards(
      input.vault,
      input.frozenQueue === undefined
        ? adaptExecutedReviewQueue(adapterInput)
        : input.frozenQueueMode === 'extend'
          ? input.frozenQueue.extend(adapterInput)
          : input.frozenQueue.open({
              ...adapterInput,
              ...(input.frozenQueueStaleness !== undefined
                ? { staleness: input.frozenQueueStaleness }
                : {}),
            }),
    );

    // F5.3a / R7's third trigger (`ol-0r92.11`, `[D-083]`/`[D-087]`): read
    // once per opened session, off the SAME `composed.entries` this module
    // already reads for `buildSupportLevelHistoryLookup` above — no second
    // vault or log read. This is the composition site `grading/wiring.ts`'s
    // module doc names: `evaluateSchedulingObservationRouting` there is
    // per-call pure, but the `liveObservations` map it needs is per-vault,
    // so it is closed over HERE rather than threaded in from a caller the
    // way `ReviewSessionPorts.evaluateConfusionRouting` is — no `VaultSource`
    // exists at `main.ts`'s plugin-construction time to read it from there.
    // Never queue composition: this changes nothing about `scheduled`,
    // `queue`, `executed` or `composed` above — only whether `ReviewSession`
    // proposes the reciprocal offer once she reaches the neighbour concept.
    const liveSchedulingObservations = replayUnconsumedSchedulingObservations(composed.entries);

    // `[D-351]` (`ol-egov.141.89.6.54`): a real read of the caller's citation
    // pending-revalidation store, when one is supplied — see
    // `OpenReviewSessionInput.citationHashStore`'s doc for why this concern
    // (unlike `safety-information-unavailable` below) is reachable from a
    // just-graded instrument's own id. Scoped to THIS open's own schedulable
    // instruments, which covers every id `readInstrumentStanding` could ever
    // actually be asked about. No store supplied reads as no pending ids —
    // genuinely unread, never guessed toward clear.
    const pendingRevalidationInstrumentIds = input.citationHashStore
      ? await pendingRevalidationInstrumentIdsFrom(
          input.citationHashStore,
          composed.instruments.records.map((record) => record.instrumentId),
        )
      : EMPTY_INSTRUMENT_ID_SET;

    // F3.3/`[D-097]`'s new-badge merge (`ol-p3t07a`): every still-pending
    // draft, read fresh, AFTER the instruments the session builder chose
    // (`[D-568]`, `ol-egov.141.89.10.130`; before it they went first with no
    // limit, so 403 drafts sat ahead of the due instruments). Drafts keep their
    // own order and are all kept (no new cap) except an exact repeat ([D-627],
    // below); see `OpenReviewSessionInput.draftCache`'s
    // doc. `[]` when no cache is wired, so this never removes or reorders
    // anything `composeQueue`/`executeStudyPlan` decided.
    const allDrafts = input.draftCache ? await input.draftCache.list() : [];
    const listedDrafts = allDrafts.filter((record) => record.status === 'pending');
    // `ol-zjke.2` (decision sheet v87 row 4, `[D-473]`, `[D-625]`): a pending draft held for a
    // lecturer's correction (its draft hold key in the citation store) is not offered, before it
    // could be presented or passively accepted ([D-097]), as the session builder leaves out a held
    // instrument. Read from the persisted store, so the hold stands across a restart. No store
    // supplied: nothing is read, as for the instruments.
    const heldDrafts =
      input.citationHashStore !== undefined && listedDrafts.length > 0
        ? await readHeldDraftIds(
            input.citationHashStore,
            listedDrafts.map((record) => record.draftId),
          )
        : EMPTY_INSTRUMENT_ID_SET;
    const pendingDrafts = listedDrafts.filter((record) => !heldDrafts.has(record.draftId));
    // `[D-628]` (`ol-egov.141.89.2.39`): the kept items Olea drafted through a draft record, by
    // provenance that survives a purge of the draft cache (finding E): the accept or edit verdict
    // her review log holds for each, read from the same `composed.entries` this module already
    // holds, with the cache's accepted and edited records added (`draftedInstrumentIdsOf`). Only
    // these are protected as drafted items with no input notes recorded; her own question blocks and
    // a practice paper's items carry no such verdict and are untouched.
    const draftedInstrumentIds = draftedInstrumentIdsOf(composed.entries, allDrafts);
    const pathNow: PathNow = input.renamedPathOf ?? ((path) => path);
    const draftItems = pendingDrafts.map((record) => toDraftReviewQueueItem(record, input.random));
    // `[D-627]` (`ol-3ux7.5.57.98`): exact duplicate content is served once, the first occurrence
    // kept, so a due instrument wins over a pending draft. Nothing is merged or written; see
    // `./duplicate-content.ts`. `scheduledQueue` below is the kept part of `scheduled`: the
    // guard is stable as a queue grows, so it is the prefix of `queue`, and `extend`'s diff
    // base keeps counting the same items.
    const deduplicated = setAsideDuplicateContent([...scheduled, ...draftItems]);
    const queue = deduplicated.queue;
    const scheduledKept = setAsideDuplicateContent(scheduled).queue;

    const session = new ReviewSession({
      queue,
      scheduler: input.scheduler,
      reviewLog: input.ports.reviewLog,
      suspendPort: input.ports.suspendPort,
      editPort: input.ports.editPort,
      noteExists: input.ports.noteExists,
      clock: input.ports.clock,
      draftAcceptPort: input.ports.draftAcceptPort,
      nextDueLabel: nextDueLabel(now, earliestFutureDue(composed, now)),
      ...(input.ports.explainWhyPort ? { explainWhyPort: input.ports.explainWhyPort } : {}),
      ...(input.ports.evaluateConfusionRouting
        ? { evaluateConfusionRouting: input.ports.evaluateConfusionRouting }
        : {}),
      ...(input.ports.gradeContestPort ? { gradeContestPort: input.ports.gradeContestPort } : {}),
      ...(input.ports.contestRegradeEnqueuer
        ? { contestRegradeEnqueuer: input.ports.contestRegradeEnqueuer }
        : {}),
      ...(input.ports.explainBackOfferLog
        ? { explainBackOfferLog: input.ports.explainBackOfferLog }
        : {}),
      // `[D-323]` (`ol-egov.141.89.6.4`, `ol-egov.141.89.10.45`,
      // `ol-egov.141.89.6.54`): closes over the SAME `instrumentValidity`
      // projection and `pendingRevalidationInstrumentIds` just built above,
      // plus `input.safetyUnavailableInstrumentIds` (absent reads as no
      // ids) — always wired, unconditionally, same "computed HERE, no
      // caller-omission case" posture `evaluateSchedulingObservationRouting`
      // just below states for itself: the whole review log, and (when
      // supplied) the citation store, are already in hand here, which
      // `session.ts` neither holds nor should learn to compute. See
      // `readInstrumentStanding`'s own doc for exactly which of the
      // ruling's six named concerns this real reader covers today, and
      // which two of those are conditional on a caller actually supplying
      // their input.
      resolveInstrumentStanding: readInstrumentStanding(
        instrumentValidity,
        pendingRevalidationInstrumentIds,
        input.safetyUnavailableInstrumentIds ?? EMPTY_INSTRUMENT_ID_SET,
      ),
      // The ruling's own decision, delegated to `grading/wiring.ts`'s pure
      // `evaluateInstrumentStanding` — mirroring `evaluateConfusionRouting`'s
      // own "keeps this class swappable in a test" reason (`session.ts`'s own
      // doc). Wiring it here rather than leaving it absent is a no-op change
      // in production (the delegate reproduces `evaluateRepeatedFailureStandingCheck`
      // byte-for-byte); it is wired anyway so the real reader just above has
      // a real decision to feed, not only a type-reachable one.
      evaluateInstrumentStanding,
      // `[D-455]`/`[D-456]` (`ol-egov.141.89.5.45`; suspension read added by `ol-egov.141.89.5.59`): the presentation-time changed-source check,
      // read fresh from the same store, so a check that went unanswered mid-sitting sets the
      // question aside as could-not-check. Absent store: every item shows, as before.
      // `[D-626]`/`[D-628]` (`ol-egov.141.89.2.39`): and every note a drafted item was drawn from.
      ...(input.citationHashStore
        ? {
            checkSourceAtPresentation: sourceCheckAtPresentation(
              input.citationHashStore,
              suspendedAtPresentation,
              {
                vault: input.vault,
                recordOf: (instrumentId) =>
                  composed.instruments.records.find(
                    (record) => record.instrumentId === instrumentId,
                  ),
              },
              { vault: input.vault, draftedInstrumentIds, pathNow },
            ),
          }
        : {
            checkSourceAtPresentation: sourceCheckAtPresentation(
              undefined,
              suspendedAtPresentation,
              {
                vault: input.vault,
                recordOf: (instrumentId) =>
                  composed.instruments.records.find(
                    (record) => record.instrumentId === instrumentId,
                  ),
              },
              { vault: input.vault, draftedInstrumentIds, pathNow },
            ),
          }),
      // `ol-egov.141.89.5.73` ([D-515]): a pending draft on a non-markdown source, against its own citation.
      // `ol-egov.141.89.5.108`: a successor so set aside goes back to the revision job.
      // `ol-zjke.2`: and a draft held since the session opened, read fresh from the same store.
      checkDraftSourceAtPresentation: draftSourceCheckAtPresentation(
        input.vault,
        pendingDrafts,
        input.redraftSetAsideSuccessor,
        input.citationHashStore,
        // `ol-egov.141.89.2.39` (finding F): each draft read afresh at its presentation, so a rename
        // Olea moved onto its record meanwhile is seen, and one still being moved is followed.
        { ...(input.draftCache ? { cache: input.draftCache } : {}), pathNow },
      ),
      // Always wired, unconditionally — unlike the caller-supplied ports
      // above, this is computed HERE (see `liveSchedulingObservations`
      // above) rather than threaded in through `ReviewSessionPorts`, so
      // there is no caller-omission case to guard with a conditional
      // spread: every real session this module opens gets a real evaluator.
      evaluateSchedulingObservationRouting: (routingInput) =>
        evaluateSchedulingObservationRouting({
          conceptIds: routingInput.conceptIds,
          liveObservations: liveSchedulingObservations,
        }),
      // `ol-2zfj.53`'s first-sight stamping trigger: closes over the SAME
      // `composed.recordsById` this module already built for
      // `adaptExecutedReviewQueue` above — no second vault walk just to make
      // stamping possible. Always wired, unconditionally, same posture as
      // `evaluateSchedulingObservationRouting` just above: this is not an AI
      // feature with an "un-greyed" gate, only a durability upgrade to an id
      // a real vault write already exists for.
      stampOnFirstSight: createStampOnFirstSightPort(
        input.vault,
        composed.recordsById,
        input.onStampWrite !== undefined ? { onOwnWrite: input.onStampWrite } : {},
      ),
      // F2.21's third trigger (`ol-v7r5.40`): closes over the SAME
      // `composed.entries` `buildSupportLevelHistoryLookup` and
      // `liveSchedulingObservations` above already read — no third log read,
      // and no vault walk. Always wired, unconditionally, same posture as
      // `evaluateSchedulingObservationRouting` above: the decision is pure
      // and synchronous, not an AI feature with an un-greying gate.
      //
      // Never queue composition (F2.21's own words): this changes nothing
      // about `queue`, `scheduled`, `executed` or `composed` — only whether
      // `ReviewSession` proposes an explain-back after a grade. The reader
      // itself replays the scheduler once, on the first grade, and folds one
      // concept at a time; see its module doc for the cost argument and for
      // why the review being written right now is deliberately not in
      // `entries`.
      // `validity: instrumentValidity` (`ol-egov.141.89.9.69`): the SAME
      // projection already built above for `resolveInstrumentStanding`, over
      // the same `composed.entries`/`disputes` — the reader folds its own
      // otherwise (`strong-recall-wiring.ts`'s own doc), so this is a second
      // I/O-free fold avoided, not a behaviour change (rejections and defect
      // suspensions already reached this reader; a corrected contest now
      // does too, on the same "the whole review log is already in hand
      // here" posture this block states for itself throughout).
      evaluateStrongRecallProposal: createStrongRecallProposalReader({
        entries: composed.entries,
        scheduler: input.scheduler,
        now,
        validity: instrumentValidity,
      }),
      // F2.12's prerequisite-aware branch (`[D-265]` ruling 2,
      // `ol-egov.141.51.1.1` [INTERV-16]): closes over the SAME
      // `composed.entries` `evaluateStrongRecallProposal` above already
      // reads — no third log parse. Always wired, unconditionally, same
      // "computed HERE, no caller-omission case" posture as every other
      // reader in this block: `input.relations`/`input.concepts` absent or
      // empty (today's default, until `main.ts` threads `concepts` — see
      // that field's own doc) makes every resolution a no-op, byte-identical
      // to this port being absent entirely. See
      // `./prerequisite-evidence-wiring.ts`'s module doc for the
      // classification this bead's own close evidence flags Class B, and
      // for why `deps.relations` already carries rel.md §3's Default 4
      // freshness gate (this module never reads a raw `RelationSet`).
      // `validity: instrumentValidity`, same reasoning as
      // `evaluateStrongRecallProposal` just above.
      resolvePrerequisiteEvidence: createPrerequisiteEvidenceReader({
        entries: composed.entries,
        scheduler: input.scheduler,
        now,
        relations: input.relations ?? [],
        concepts: input.concepts ?? [],
        validity: instrumentValidity,
      }),
      // F2.23's mismatch trigger (`[D-265]` ruling 3, `ol-egov.141.53.1`
      // [INTERV-11]): closes over the SAME `composed.entries` every other
      // reader in this block reads, plus `input.vault` for the citation
      // sidecar (`readInstrumentCitation`) — no third log parse, no second
      // vault walk. Always wired, unconditionally, same "computed HERE, no
      // caller-omission case" posture as `resolveInstrumentStanding` above:
      // `judge: null` today (no Worker task exists yet for F2.23 — see
      // `./item-validation-wiring.ts`'s own doc) makes every warranted check
      // report `judge-unavailable`, honestly, rather than never being wired
      // at all.
      checkItemValidationMismatch: createItemValidationProposalReader({
        entries: composed.entries,
        vault: input.vault,
        // `olea-core`'s `Clock.now()` returns epoch ms; `input.ports.clock`
        // (`./ports.js`'s own `Clock`) returns a `Date` — the same seam this
        // package draws everywhere else it hands a plugin-side clock to a
        // core-side port. Adapted here rather than in `item-validation-
        // wiring.ts`, which stays agnostic of the plugin's own `Clock` shape.
        clock: { now: () => input.ports.clock.now().getTime() },
        judge: null,
      }),
      // M2 resolution evidence: always wired, unconditionally, same posture
      // as `evaluateSchedulingObservationRouting`/`stampOnFirstSight` above —
      // this is a durability write onto an already-decided outcome
      // (`decideResolutionEvidence`, pure, lives in `session.ts`), not an AI
      // feature with an "un-greyed" gate. `misconceptionLookup` closes over
      // the SAME `openMisconceptionConceptIds` projection read once above;
      // `resolutionEvidenceAppend` is `ports.ts`'s real, `VaultSource`-backed
      // append path, over the same `input.vault`/`input.deviceId` every
      // other real port in this call already uses.
      misconceptionLookup: {
        hasOpenMisconceptionOnConcept: (conceptId) => openMisconceptionConceptIds.has(conceptId),
      },
      resolutionEvidenceAppend: createVaultResolutionEvidenceAppendPort(
        input.vault,
        input.deviceId,
      ),
    });

    return {
      ok: true,
      session,
      itemCount: queue.length,
      scheduledQueue: scheduledKept,
      deferredCount: executed.deferred.length,
      instrumentEnumeration,
      duplicateContentSetAside: deduplicated.setAside,
    };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * `[D-555]` (`ol-egov.141.89.105.19`): marks each scheduled question-and-answer card that has a
 * citation record as Olea-generated, so its reveal carries no "From your own note" label. One
 * sidecar read per card at session open; in memory only. A failed read leaves the item unmarked.
 */
async function markOleaGeneratedCards(
  vault: VaultSource,
  items: readonly ReviewQueueItem[],
): Promise<readonly ReviewQueueItem[]> {
  return Promise.all(
    items.map(async (item) => {
      if (item.instrument.type !== 'qa' || item.instrument.draftId !== null) return item;
      try {
        const citation = await readInstrumentCitation(vault, item.instrument.instrumentId);
        if (citation === undefined) return item;
        return { ...item, instrument: { ...item.instrument, oleaGenerated: true } };
      } catch {
        return item;
      }
    }),
  );
}

/**
 * C5.3 / `[D-090]` (`ol-v7r5.88`): at most one of the composition's rows per
 * duplicated id — the first, in the composer's own order, the same "keep the
 * first instance" rule `resolveInstrumentDuplications` applies to candidates.
 * Every surviving row is joined against the KEPT record (`recordsById`), so
 * she is served the kept copy whichever copy's note path the row carried; a
 * second row for the same id would be the losing copy reaching her queue — two
 * presentations feeding one scheduling history. Rows for every other id pass
 * through untouched and in order.
 */
function withholdLosingCopies(
  items: readonly StudySessionItem[],
  duplicatedInstrumentIds: ReadonlySet<string>,
): readonly StudySessionItem[] {
  if (duplicatedInstrumentIds.size === 0) return items;
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!duplicatedInstrumentIds.has(item.instrumentId)) return true;
    if (seen.has(item.instrumentId)) return false;
    seen.add(item.instrumentId);
    return true;
  });
}

/**
 * `[D-380]` (`ol-v7r5.88`): persists this open's confirmation entries through
 * `./duplication-confirmation-store.ts`, with each copy's `olea-uid` read off
 * the SAME enumeration (never stamped). Best-effort by design: the
 * withholding above does not depend on the record, the store is idempotent,
 * and the next open writes what this one could not — so a failed write must
 * never turn into a review that will not open. Nothing is logged (D-005: the
 * error carries note paths).
 */
async function recordDuplicationConfirmations(
  vault: VaultSource,
  records: readonly VaultInstrumentRecord[],
  entries: readonly DuplicationConfirmationEntryInput[],
): Promise<void> {
  if (entries.length === 0) return;
  const noteUidByPath = new Map(records.map((record) => [record.notePath, record.noteUid]));
  try {
    await proposeDuplicationConfirmations(vault, entries, {
      noteUidOf: (notePath) => noteUidByPath.get(notePath) ?? null,
    });
  } catch {
    // See the doc above: the record is retried on the next open.
  }
}

/**
 * One instrument as a walk observed it: {@link DeletedInstrumentRecord}'s three fields plus the
 * type, so a later open can write a silently repaired id back only onto the same kind of item.
 */
export interface EnumeratedInstrument extends DeletedInstrumentRecord {
  readonly instrumentType: VaultInstrumentRecord['instrumentType'];
}

function enumerateInstruments(
  records: readonly VaultInstrumentRecord[],
): readonly EnumeratedInstrument[] {
  return records.map((record) => ({
    instrumentId: record.instrumentId,
    raw: record.instrumentType === 'mcq' ? record.mcq.raw : record.card.raw,
    notePath: record.notePath,
    instrumentType: record.instrumentType,
  }));
}

function enumeratedKey(instrumentId: string, notePath: VaultPath): string {
  return `${instrumentId}\u0000${notePath}`;
}

/**
 * `[D-090]`/`[D-392]` (`ol-v7r5.91`, `ol-v7r5.105`): matches every id that disappeared between
 * `previous` and `currentRecords`, and for each one `matchDeletedInstrumentIds` paired with at
 * least one candidate decides silent repair vs. her grouped choice (`./repair-choice.ts`'s
 * `buildRepairChoice`).
 *
 * - **`'choice-needed'`** is persisted through `./duplication-confirmation-store.ts`'s shared
 *   folder (`[D-392]` part 2) and nothing else: her note is untouched until she answers.
 * - **`'silent'`** is written back into the successor's own metadata position through
 *   `../instrument-stamping/repair-write-back.ts`'s `writeBackSilentRepair`, which re-checks the
 *   text and file conditions itself and refuses on any doubt. Only when the previous walk's type
 *   for the deleted id is known; an unknown type writes nothing.
 *
 * **A deleted id with no candidate at all writes nothing** — `buildRepairChoice` throws on an
 * empty `candidates` array (there is nothing for her to choose among), so this never calls it for
 * one; `matchDeletedInstrumentIds`'s own doc names this as the honest "no candidate found" case.
 *
 * Best-effort by design, the same posture as {@link recordDuplicationConfirmations} above: a
 * failed write must never turn into a review that will not open, and both writes are idempotent,
 * so the next open writes what this one could not. `wroteNote` is true exactly when a note she
 * authored now carries a recovered id it did not carry before.
 */
async function resolveDeletedInstrumentIds(
  vault: VaultSource,
  previous: readonly EnumeratedInstrument[],
  currentRecords: readonly VaultInstrumentRecord[],
  now: number,
): Promise<{ readonly wroteNote: boolean }> {
  const matches: readonly DeletedInstrumentMatch[] = matchDeletedInstrumentIds({
    previous,
    current: enumerateInstruments(currentRecords),
  });
  const typeOf = new Map(
    previous.map((record) => [
      enumeratedKey(record.instrumentId, record.notePath),
      record.instrumentType,
    ]),
  );
  const entries: RepairChoiceConfirmationEntryInput[] = [];
  let wroteNote = false;

  for (const match of matches) {
    if (match.candidates.length === 0) continue; // no candidate found — nothing to propose.

    // `[D-409]`: a digest of each candidate's block text plus heading path, so the persisted
    // grouped choice (and, once she answers, `../instrument-stamping/repair-write-back.ts`) can
    // tell two candidates in the same note apart. `undefined` when a candidate's own record
    // carries no heading path (a hand-built record) — the persisted half writes v1 for that entry
    // rather than guess one.
    const digests = await repairCandidateDigests(
      match.candidates,
      currentRecords,
      new Set(previous.map((record) => record.instrumentId)),
    );
    const choiceCandidates: RepairChoiceCandidate[] = match.candidates.map((candidate, index) => ({
      notePath: candidate.notePath,
      // `[D-090]`'s own three-condition test, computed by the REAL `resolveInstrumentRepair`
      // rather than reimplemented here: `'repaired'` is the only outcome that met all three
      // conditions — `'duplication'` (claimed elsewhere) and `'surfaced'` (text changed or
      // moved) both fall short of near-certainty and must go to her the same way, per
      // `[D-392]`'s binding condition 3's "otherwise it too goes to her."
      meetsCertaintyTest:
        resolveInstrumentRepair({ deletedId: match.deletedId, candidate, now }).kind === 'repaired',
      ...(digests[index] !== undefined ? { digest: digests[index] } : {}),
    }));

    const outcome = buildRepairChoice({
      instrumentId: match.deletedId.instrumentId,
      candidates: choiceCandidates,
      now,
    });
    if (outcome.kind === 'choice-needed') {
      entries.push({
        instrumentId: outcome.proposal.instrumentId,
        candidates: outcome.proposal.candidates,
        proposedAt: now,
      });
      continue;
    }

    const recoveredInstrumentType = typeOf.get(
      enumeratedKey(match.deletedId.instrumentId, match.deletedId.notePath),
    );
    const [successor] = match.candidates;
    if (recoveredInstrumentType === undefined || successor === undefined) continue;
    try {
      const written = await writeBackSilentRepair(vault, {
        repair: outcome,
        deleted: match.deletedId,
        recoveredInstrumentType,
        candidateRaw: successor.raw,
        currentRecords,
      });
      if (written.kind === 'written') wroteNote = true;
    } catch {
      // Best-effort: the next open finds the same deleted id and tries again.
    }
  }

  if (entries.length > 0) {
    try {
      await proposeRepairChoiceConfirmations(vault, entries);
    } catch {
      // Best-effort, the same posture as `recordDuplicationConfirmations`: retried on the next open.
    }
  }
  return { wroteNote };
}

/**
 * The soonest instant any enumerated, unsuspended instrument comes due after
 * `now`, or `null` when none does.
 *
 * Read off the *replayed* state, which is the only record of a due instant
 * there is (plan §7.1: scheduling state is a projection of the log, never
 * stored). A never-reviewed instrument has no state and is due immediately, so
 * it is never "later" and never wins this comparison — if one existed the queue
 * would have offered it and the empty screen would not be showing.
 */
function earliestFutureDue(
  composed: Awaited<ReturnType<typeof buildReviewSession>>,
  now: Date,
): Date | null {
  let earliest: number | null = null;
  for (const record of composed.instruments.records) {
    if (composed.suspended.has(record.instrumentId)) continue;
    const state = replayedStateOf(composed.replay, record.instrumentId);
    if (state === null) continue;
    const due = Date.parse(state.due);
    if (Number.isNaN(due) || due <= now.getTime()) continue;
    if (earliest === null || due < earliest) earliest = due;
  }
  return earliest === null ? null : new Date(earliest);
}

/**
 * D-220's read side (`ol-yfyi`, discovered-from `ol-0r92.52`): one
 * `readDistractorProvenance` call per `mcq` instrument in the composed
 * enumeration, folded into the `instrumentId -> DistractorProvenance` map
 * `queue-adapter.ts`'s `distractorProvenanceById` expects.
 *
 * Vault I/O, so it happens here rather than inside `queue-adapter.ts`'s pure
 * sync functions — the same reason `supportHistory` above is built by this
 * module and only handed in. Every non-`mcq` record is skipped without a
 * read; an `mcq` record with no sidecar reads as `undefined` and is simply
 * omitted from the map, the same "absent, never fabricated" posture
 * `readDistractorProvenance` itself documents — never a second place that
 * decides what counts as missing.
 */
async function distractorProvenanceLookupFor(
  vault: VaultSource,
  records: readonly VaultInstrumentRecord[],
): Promise<ReadonlyMap<string, DistractorProvenance>> {
  const mcqIds = records
    .filter((record) => record.instrumentType === 'mcq')
    .map((record) => record.instrumentId);
  const entries = await Promise.all(
    mcqIds.map(async (id) => [id, await readDistractorProvenance(vault, id)] as const),
  );
  const byId = new Map<string, DistractorProvenance>();
  for (const [id, provenance] of entries) {
    if (provenance !== undefined) byId.set(id, provenance);
  }
  return byId;
}

/**
 * `[D-323]`'s `contested` concern needs `DisputeLogRecord`s, which
 * `composed.entries` never carries — `review-log/parse.ts`'s own doc: a
 * dispute line is pulled OUT of `records`/`entries` into its own array on
 * purpose, and `session/history.ts`'s `readReviewLogHistory` (what
 * `buildReviewSession` calls) discards that array entirely. Rather than
 * widen `session/history.ts` (core, outside this lane's owns), this re-reads
 * the SAME files `additionalPaths` already names, a second time — the exact
 * "duplicated rather than shared: different bead's owns, and this is six
 * lines" precedent `today/data-source.ts`'s own `disputesFromFiles` already
 * sets in this package, for the identical reason. Every file this walk
 * cannot find reads as no disputes (`readReviewLogFile`'s own "never
 * written reads as no records" posture), never an error that would cost her
 * the review.
 */
async function disputesFromReviewLog(
  vault: VaultSource,
  additionalPaths: readonly VaultPath[],
): Promise<readonly DisputeLogRecord[]> {
  const paths = new Set<VaultPath>(additionalPaths);
  try {
    for (const path of await listFolder(vault, REVIEW_LOG_FOLDER, {
      extensions: [REVIEW_LOG_EXTENSION],
    })) {
      paths.add(path);
    }
  } catch {
    // Same posture as `session/history.ts`'s own `readReviewLogHistory`: a
    // host that refuses to list a dot-prefixed folder is expected, not an
    // error — `additionalPaths` is the guaranteed route either way.
  }
  const reads = await Promise.all([...paths].map((path) => readReviewLogFile(vault, path)));
  return reads.flatMap((read) => read.disputes);
}

/**
 * `[D-323]`'s real instrument-standing reader (`ol-egov.141.89.6.4`,
 * `ol-egov.141.89.10.45`, `ol-egov.141.89.6.54`) — see this module's own
 * doc's "`[D-323]`'s instrument-standing reader" section for the summary;
 * this is the detail.
 *
 * **Two of the six named concerns are real, wired reads, both folded from
 * the SAME `InstrumentValidityProjection` (`olea-core`'s `mastery/validity.ts`,
 * built once per open from `composed.entries` plus {@link disputesFromReviewLog}'s
 * real disputes), unconditionally — no caller-omission case:**
 *
 * - `contested`: the projection's own `contested` set — an OPEN, unresolved
 *   grade dispute (`[D-095]`'s "quarantines"; `review-log/contest.ts`'s
 *   `quarantinedGradeInstrumentIds`). This is exactly D-323's own "a
 *   contest" ground.
 * - `rejected`: the projection's `provenInvalid` map alone — a verdict of
 *   `rejected` (D-323's own "a rejection" ground, named literally) or a
 *   suspension recorded as a defect. Each is a recorded fact about the
 *   instrument itself. (The present-time check at the top of this open,
 *   `ol-egov.141.89.2.14`, already keeps such an instrument out of the
 *   sitting it composes, so this read is the standing-side statement of the
 *   same fact rather than a second gate.)
 *
 *   **A grade dispute resolved `corrected` does NOT raise `rejected`
 *   (row 14 of David's rulings of 2026-09-29, `ol-egov.141.89.9.71`; it
 *   changes the earlier default of `ol-egov.141.89.9.66`).** A grading error
 *   alone does not mark the instrument defective: the correction lives in
 *   `validity.correctedEvidence`, keyed by the one corrected review's event
 *   id (`ol-egov.141.89.9.68`), and that review and the evidence built on it
 *   stay corrected wherever `validity` is read. An instrument-level concern
 *   is kept only when the correction shows a problem with the question, the
 *   answer key, the source or the grading specification — the cause decides
 *   what becomes suspect — and that is exactly a rejection or a defect
 *   suspension, which `provenInvalid` already carries. **No surface records
 *   a cause on a contest today** (a contest resolution carries `outcome`
 *   only, so a cause would be a persisted-schema change), so a corrected
 *   contest is read as a grading error alone; the gap is an open question on
 *   `ol-egov.141.89.9.71`. The earlier fold onto `rejected`
 *   (`correctedGradeInstrumentIds`, the closing dispute's own `instrumentId`
 *   read directly, attribution or not) is gone, and with it the case where
 *   an UNATTRIBUTABLE correction still withheld an explain-back offer:
 *   `validity.unattributedCorrectionCount` counts that correction and
 *   nothing more, which is the ruling's "preserve historical ambiguity".
 *
 * **A third is a real, wired read, conditional on a caller actually
 * supplying its input (`ol-egov.141.89.6.54`):**
 *
 * - `pending-revalidation`: `pendingRevalidationInstrumentIds`, resolved by
 *   {@link pendingRevalidationInstrumentIdsFrom} against
 *   `OpenReviewSessionInput.citationHashStore` when one is supplied — see
 *   that field's own doc. Unlike `changed-source-passage`/
 *   `safety-information-unavailable` below, this concern IS reachable from a
 *   just-graded instrument's own id: `[D-351]`'s pending fact lives in a
 *   store keyed by `instrumentId`, entirely independent of THIS open's own
 *   `composed.recordsById` schedulability walk, so the two data sources
 *   never collide the way a same-open enumeration would. No store supplied
 *   (every caller before this bead) reads as no pending ids — genuinely
 *   unread, never guessed toward clear, matching this port's own "an honest
 *   gap, not a guessed false" doc.
 *
 * **The remaining two stay genuinely unread — never guessed toward clear,
 * matching this port's own "an honest gap, not a guessed false" doc:**
 *
 * - `changed-source-passage`: `readInstrumentCitation` (`olea-core`'s
 *   `instrument/citation-store.ts`) is a plain vault read this module could
 *   make, but classifying it (`classifyCitationFreshness`) needs a CURRENT
 *   passage digest to compare the stored one against, and nothing in this
 *   repo computes one outside the extraction-plus-materiality-hash pipeline
 *   (`ingestion/materiality/`) main.ts's background tick owns — a heavier
 *   dependency than a vault read, not reachable from here today.
 *   `composedSession.citationRevalidationPending`/`citationRecheckQueued`
 *   do not substitute: `study-session/compose.ts` WITHHOLDS a `'stale'`
 *   instrument from `model.items` at compose time (`[D-330]`), so an
 *   instrument reading stale AT COMPOSITION can never be the "just-graded"
 *   instrument this function is asked about — the gap this concern would
 *   close is staleness discovered mid-sitting, after composition, which
 *   needs a live digest computed right now, not a set computed once at
 *   open. Follow-up: a real reader needs a new, cheap "current digest for
 *   this one citation" capability threaded in from wherever the materiality
 *   pipeline already runs (`main.ts`) — more than a single wiring line.
 * - `flagged`: no reader anywhere in this codebase (searched; confirmed by
 *   `ol-egov.141.89.6.4`'s own investigation, restated by this bead's own) —
 *   not a wiring gap, a missing mechanism entirely (a new persisted concept,
 *   Class C, not this lane's to invent).
 *
 * **`safety-information-unavailable` (M5, C5.3) is now a real, wired read,
 * ALSO conditional on a caller supplying its input — but for a different
 * reason than `pending-revalidation` above.** `ol-egov.141.89.6.4` added
 * `instrumentId` to `InvalidMcqReport`/`InvalidCardReport`, so the id
 * exists — but `OpenReviewSessionInput.safetyUnavailableInstrumentIds`'s own
 * doc explains why this module's own `composed.instruments.invalidMcqBlocks`/
 * `.invalidCardBlocks` from the SAME open can never be the source: an id
 * gradable in THIS open's queue and an id M5-invalid in THIS open's own walk
 * are disjoint by construction (`session/build.ts`'s
 * `queueItemsFromComposedSession` drops any queue item missing from THIS
 * SAME `composed.recordsById`) — the identical "an instrument reading stale
 * AT COMPOSITION can never be the just-graded instrument this function is
 * asked about" argument `changed-source-passage` above already makes. So
 * unlike `pending-revalidation`, no in-module computation could ever make
 * this one real; it is a bare passed-through set, real once a caller
 * supplies one from a SEPARATE, independently-timed observation (no such
 * observation exists in `main.ts` today — see that field's doc). Absent
 * (every caller before this bead) reads as no ids — genuinely unread, never
 * guessed toward clear.
 *
 * Every one of the two truly-unreachable concerns above is simply absent
 * from `concerns` — the difference between "checked, found nothing" (the
 * three wired-when-supplied concerns) and "not checked at all" (these two)
 * is stated here, in the one place a reader can see it, rather than
 * collapsed into one boolean.
 */
function readInstrumentStanding(
  validity: InstrumentValidityProjection,
  pendingRevalidationInstrumentIds: ReadonlySet<string>,
  safetyUnavailableInstrumentIds: ReadonlySet<string>,
): (instrumentId: string) => InstrumentStanding {
  return (instrumentId: string): InstrumentStanding => {
    const concerns: InstrumentStandingConcern[] = [];
    if (validity.contested.has(instrumentId)) concerns.push('contested');
    // Row 14 (`ol-egov.141.89.9.71`): `provenInvalid` ONLY. A corrected grade
    // contest is a grading error alone — it corrects one review through
    // `validity.correctedEvidence` and marks nothing here; an instrument-level
    // concern needs a recorded fact about the instrument (a rejection or a
    // defect suspension), which is what `provenInvalid` holds. See this
    // function's doc, "`rejected`".
    if (validity.provenInvalid.has(instrumentId)) concerns.push('rejected');
    if (pendingRevalidationInstrumentIds.has(instrumentId)) concerns.push('pending-revalidation');
    if (safetyUnavailableInstrumentIds.has(instrumentId)) {
      concerns.push('safety-information-unavailable');
    }
    return { concerns };
  };
}

/**
 * `[D-351]` (`ol-egov.141.89.6.54`): mirrors `session-builder/provider.ts`'s
 * `resolveCitationPendingRevalidation` — duplicated rather than shared (that
 * file is a different lane's `owns`, and this is a few lines — the same
 * "duplicated rather than shared: different bead's owns, and this is six
 * lines" precedent {@link disputesFromReviewLog} above already sets in this
 * module). Re-checks each candidate's PERSISTED currency via
 * `isPendingRevalidationCurrent` rather than trusting `loadAll()`'s snapshot
 * alone — the identical "a late result for an earlier edit must not clear a
 * newer pending state" reason that provider's own resolver doc gives; see it
 * for the fuller argument. An instrument with no pending fact at all, or one
 * the store no longer confirms current, is simply absent from the result —
 * `[D-330]`'s "unknown never withholds on its own", encoded as an omission,
 * never a fabricated `false`.
 */
async function pendingRevalidationInstrumentIdsFrom(
  store: CitationHashStore,
  instrumentIds: readonly string[],
): Promise<ReadonlySet<string>> {
  const anchors = await store.loadAll();
  const result = new Set<string>();
  await Promise.all(
    instrumentIds.map(async (instrumentId) => {
      const pending = anchors.get(instrumentId)?.pendingRevalidation;
      if (pending === undefined) return;
      const isCurrent = await store.isPendingRevalidationCurrent(
        instrumentId,
        pending.sinceContentHash,
      );
      if (isCurrent) result.add(instrumentId);
    }),
  );
  return result;
}

/**
 * `[D-455]`/`[D-456]` (`ol-egov.141.89.5.45`): the presentation-time changed-source check. An
 * instrument whose persisted `pendingRevalidation` fact is still current right now has a check
 * of its source that has not been answered (in flight, lost, failed, its one `[D-400]` retry
 * spent, or withheld for a passage that cannot be found), so it is `'check-failed'`: set aside
 * for this sitting, nothing written, the fact left for the `[D-400]` recovery.
 *
 * An established change does NOT remove the item from an open session: the revised path
 * (`citation-revision-wiring.ts`) retires the pending fact, removes the passage record and
 * appends a suspend record to the review log, so the pending-fact read above finds nothing and
 * reads clear. `ol-egov.141.89.5.59` (`[D-343]`, `[D-511]`): the suspension is therefore read
 * here too, from the log, and a suspended instrument is `'suspended'` (dropped silently, as a
 * fresh composition excludes it). The suspension read throwing propagates, which the session
 * reads as `'check-failed'` (fail closed).
 */
export function sourceCheckAtPresentation(
  store: CitationHashStore | undefined,
  readSuspended?: () => Promise<ReadonlySet<string>>,
  currentPassage?: CurrentPassageReader,
  inputNotes?: InputNotesAtPresentation,
): (
  instrumentId: string,
  onPassageVerified?: (passageDigest: string) => void,
) => Promise<'clear' | 'check-failed' | 'suspended'> {
  return async (instrumentId, onPassageVerified) => {
    if (readSuspended !== undefined && (await readSuspended()).has(instrumentId)) {
      return 'suspended';
    }
    // `ol-egov.141.89.2.39` (findings A, B): the notes the anchor's own checks judged this
    // presentation, left out of the input-note comparison below as the citation pass leaves them
    // out (`notesFollowedByAnchor`); `undefined` when no anchor was read.
    let followedByAnchor: ReadonlySet<string> | undefined;
    // A lecture-transcript anchor that read as it holds: its reading decides the transcript, and
    // changed bytes alone never withhold (below).
    let transcriptCleared = false;
    // `[D-358]`: the anchored passage's digest, kept only where its passage was read and matched
    // here; reported only if every later check also reads clear. A transcript anchor or a
    // whole-note citation reports none (unknown).
    let verifiedDigest: string | undefined;
    if (store !== undefined) {
      const anchor = (await store.loadAll()).get(instrumentId);
      if (anchor !== undefined) {
        const pending = anchor.pendingRevalidation;
        if (
          pending !== undefined &&
          (await store.isPendingRevalidationCurrent(instrumentId, pending.sinceContentHash))
        ) {
          return 'check-failed';
        }
        if (currentPassage !== undefined) {
          // `ol-egov.141.89.5.97` ([D-567], [D-543]): a lecture-transcript anchor is read at its own
          // grain, as the citation pass reads it: its part's passage, or the whole transcript when
          // the citation names no part. That reading decides the transcript; changed bytes alone
          // never withhold. `ol-egov.141.89.2.39` (finding A): it does not decide the item's other
          // input notes, which are still compared below whatever the citation's kind.
          const transcript = await transcriptAnchorAtPresentation(
            instrumentId,
            anchor,
            currentPassage,
          );
          if (transcript === false) return 'check-failed';
          if (transcript === undefined) {
            if (!(await citedPassageUnchanged(instrumentId, anchor, currentPassage))) {
              return 'check-failed';
            }
            verifiedDigest = anchor.passageDigest;
          } else {
            transcriptCleared = true;
          }
          const record = currentPassage.recordOf(instrumentId);
          if (record !== undefined) {
            followedByAnchor = notesFollowedByAnchor(anchor.sourcePath, record);
          }
        }
      }
    }
    // `[D-626]`/`[D-628]` (`ol-egov.141.89.2.39`): every note a drafted item was drawn from, read
    // afresh and compared by fingerprint, whether or not a store is supplied, and whatever its
    // citation's kind (finding A).
    if (
      inputNotes !== undefined &&
      !(await inputNotesHoldAtPresentation(instrumentId, inputNotes, followedByAnchor))
    ) {
      return 'check-failed';
    }
    if (transcriptCleared) return 'clear';
    // `ol-egov.141.89.5.73` ([D-515]): last, after every check above, and whether or not a store
    // is supplied. Nothing is cached: one sidecar read and one file read per presentation.
    if (currentPassage === undefined) return 'clear';
    if (!(await nonMarkdownSourceUnchanged(instrumentId, currentPassage))) return 'check-failed';
    if (verifiedDigest !== undefined) onPassageVerified?.(verifiedDigest);
    return 'clear';
  };
}

/**
 * `[D-626]`/`[D-628]` (`ol-egov.141.89.2.39`): what the presentation check needs to protect a kept
 * item by every note it was drafted from. `draftedInstrumentIds` is provenance (the kept items Olea
 * drafted through a draft record: the accept or edit verdicts in her review log, with the draft
 * cache's accepted and edited records added, `draftedInstrumentIdsOf`), never inferred from an
 * absent list.
 */
export interface InputNotesAtPresentation {
  readonly vault: VaultSource;
  readonly draftedInstrumentIds: ReadonlySet<string>;
  /** `ol-egov.141.89.2.39` (finding F): see `OpenReviewSessionInput.renamedPathOf`. Omitted: as recorded. */
  readonly pathNow?: PathNow;
}

/**
 * `[D-626]`/`[D-628]` (functional scope C5.3): whether a kept item's input notes all still read as
 * they did when it was drafted. Its citation record's input notes are each read afresh and compared
 * by fingerprint (`keptInputNotesHold`), so a change to any of them past the code's free exits
 * withholds it, at whole-note grain, as a change to its cited note does; the notes its anchor
 * follows are judged by the anchor's own checks above (the single-passage case at passage grain). A missing note, or a record that cannot be read, withholds.
 * An item recorded before input notes were (no list on its record) is withheld only when it was
 * drafted through a draft record (`draftedInstrumentIds`); any other item (her own question block,
 * a practice paper's item) has nothing here to check and is clear. Reads only.
 */
async function inputNotesHoldAtPresentation(
  instrumentId: string,
  reader: InputNotesAtPresentation,
  followedByAnchor: ReadonlySet<string> | undefined,
): Promise<boolean> {
  try {
    const record = await readInstrumentCitationRecord(reader.vault, instrumentId);
    const notes = record?.inputNotes;
    if (record === undefined || notes === undefined) {
      return !reader.draftedInstrumentIds.has(instrumentId);
    }
    // `ol-egov.141.89.2.39` (findings A, B): with an anchor read, the notes it follows are its own
    // to judge (the single-passage note at passage grain, with its free exits), never a second
    // digest lookup here; every other note by fingerprint (`keptInputNotesHold`).
    return await keptInputNotesHold(reader.vault, record, notes, followedByAnchor, reader.pathNow);
  } catch {
    return false;
  }
}

/**
 * `ol-egov.141.89.5.97` ([D-567], [D-543]): the presentation-time reading of a lecture-transcript
 * anchor (`transcript-grain.ts`, `transcriptAnchorCheck`): `undefined` when the anchor is not one
 * (the other checks apply), otherwise whether its part's passage, or the whole transcript for a
 * citation that names no part, still reads as the anchor holds it. A failure to read is `false`.
 */
async function transcriptAnchorAtPresentation(
  instrumentId: string,
  anchor: {
    readonly text: string;
    readonly sourcePath: VaultPath;
    readonly passageDigest?: string | undefined;
  },
  reader: CurrentPassageReader,
): Promise<boolean | undefined> {
  try {
    const record = reader.recordOf(instrumentId);
    if (record === undefined) return undefined;
    return await transcriptAnchorCheck(reader.vault, record, anchor);
  } catch {
    return false;
  }
}

/**
 * `ol-egov.141.89.5.73` ([D-515]): whether a question built on a non-markdown source (anything
 * but a `.md` file that is not the question's own note) still has that file's bytes. Reads the
 * citation sidecar's `sourceRevision` and hashes the current bytes the way the writer did
 * (`hashContent` over `readBinary`). A missing revision, an unreadable sidecar, a missing or
 * unreadable file, or a different hash is `false`: the caller withholds with the existing
 * could-not-check outcome. A markdown source, or a record with no source, is `true` (not this
 * check's), except a Markdown citation that records a version (`ol-egov.141.89.5.97`: only a
 * declared-Markdown transcript's does), which is checked against it the same way. Reached for a
 * transcript only before the citation pass has anchored it: its first sighting is then presented
 * exactly when the file is the version it was drafted from. Reads only, never writes.
 */
async function nonMarkdownSourceUnchanged(
  instrumentId: string,
  reader: CurrentPassageReader,
): Promise<boolean> {
  try {
    const record = reader.recordOf(instrumentId);
    const sourcePath = record?.sourceProvenance?.sourcePath;
    if (record === undefined || sourcePath === undefined) return true;
    if (sourcePath === record.notePath) return true;
    const markdown = sourcePath.toLowerCase().endsWith('.md');
    const citation = await readInstrumentCitation(reader.vault, instrumentId);
    if (markdown && citation?.sourceRevision === undefined) return true;
    return await bytesMatchRevision(reader.vault, sourcePath, citation?.sourceRevision);
  } catch {
    return false;
  }
}

async function bytesMatchRevision(
  vault: VaultSource,
  sourcePath: string,
  expected: string | undefined,
): Promise<boolean> {
  if (expected === undefined) return false;
  try {
    return (await hashContent(await vault.readBinary(sourcePath))) === expected;
  } catch {
    return false;
  }
}

/**
 * `ol-egov.141.89.5.73` ([D-515]): the same comparison for a pending draft, against the draft's
 * own `DraftRecord.sourceCitation` (a draft has no sidecar yet). Drafts are indexed once per
 * session open (the records are already in hand); each presentation still reads the file afresh.
 * A draft with no citation, a markdown source, or the draft's own note reads `'clear'`; an
 * unknown draft id reads `'clear'` (it is not a draft this session holds). A Markdown citation
 * that records a version (`ol-egov.141.89.5.97`: a declared-Markdown transcript's) is checked
 * against it, as a plain-text transcript's is.
 *
 * `ol-egov.141.89.5.108` ([D-508]): a rewritten question's successor (`predecessorInstrumentId`)
 * set aside here is handed to `redraftSetAside` before the outcome is returned, so the revision job
 * drafts it again against the source as it stands (`revision-job-runner.ts`,
 * `redraftSetAsideSuccessor`, which decides whether anything is queued and bounds it). The draft is
 * set aside whatever that does, and a failure in it is swallowed.
 *
 * `ol-zjke.2` (decision sheet v87 row 4, `[D-473]`, `[D-625]`): first, a draft whose draft hold key
 * carries a current fact in `holds` (a lecturer's correction judged to invalidate its slide claim
 * since the session opened) is `'check-failed'`, as a held instrument is at its presentation, so it
 * is neither shown nor passively accepted. Read fresh at each presentation; a store that cannot be
 * read throws, which the session reads as `'check-failed'`. Absent `holds`: not read.
 */
export function draftSourceCheckAtPresentation(
  vault: VaultSource,
  drafts: readonly DraftRecord[],
  redraftSetAside?: (draft: DraftRecord) => Promise<void>,
  holds?: CitationHashStore,
  current: DraftsAtPresentation = {},
): (draftId: string) => Promise<'clear' | 'check-failed'> {
  const byId = new Map(drafts.map((draft) => [draft.draftId, draft]));
  const pathNow: PathNow = current.pathNow ?? ((path) => path);
  // `ol-egov.141.89.2.39` (finding F): the record as it stands when the draft is shown, so a rename
  // Olea moved onto it after the session opened is read at the note's new path. The session's own
  // copy stands in when the cache cannot answer (unreadable, or purged meanwhile).
  const draftNow = async (draftId: string): Promise<DraftRecord | undefined> => {
    const held = byId.get(draftId);
    if (held === undefined || current.cache === undefined) return held;
    try {
      const fresh = await current.cache.get(draftId);
      return fresh !== null && fresh.status === 'pending' ? fresh : held;
    } catch {
      return held;
    }
  };
  const setAside = async (draft: DraftRecord): Promise<'check-failed'> => {
    if (redraftSetAside !== undefined && draft.predecessorInstrumentId !== undefined) {
      try {
        await redraftSetAside(draft);
      } catch {
        // The set-aside stands; the next presentation asks again.
      }
    }
    return 'check-failed';
  };
  return async (draftId) => {
    // `ol-zjke.2`: a draft held for a lecturer's correction since the session opened, read fresh.
    if (holds !== undefined && (await readHeldDraftIds(holds, [draftId])).has(draftId)) {
      return 'check-failed';
    }
    const draft = await draftNow(draftId);
    if (draft === undefined) return 'clear';
    // `[D-626]`/`[D-628]` (`ol-egov.141.89.2.39`): every note the draft was drawn from must read as
    // it did when drafted (passage grain for the single-passage case). A draft recorded before input
    // notes were cannot show it and is withheld; the sweep drafts it again (`cache-store.ts`).
    if (!(await draftInputNotesHold(vault, draft.sourceCitation, draft.inputNotes, pathNow))) {
      return setAside(draft);
    }
    const citation = draft.sourceCitation;
    if (citation === undefined) return 'clear';
    if (
      citation.sourcePath === draft.sourcePath ||
      (citation.sourcePath.toLowerCase().endsWith('.md') && citation.sourceRevision === undefined)
    ) {
      return 'clear';
    }
    if (await bytesMatchRevision(vault, pathNow(citation.sourcePath), citation.sourceRevision)) {
      return 'clear';
    }
    return setAside(draft);
  };
}

/**
 * `ol-egov.141.89.2.39` (finding F): what the pending-draft presentation check reads beside the
 * session's own copy of its drafts — the draft cache, so each draft is read as it stands when shown
 * (a rename Olea saw moves its input-note paths on the record), and where a note a rename is still
 * moving stands now (`OpenReviewSessionInput.renamedPathOf`). Both optional: omitted, the session's
 * copy is read as recorded, as before.
 */
export interface DraftsAtPresentation {
  readonly cache?: Pick<DraftCacheStore, 'get'>;
  readonly pathNow?: PathNow;
}

/**
 * `ol-egov.141.89.5.72` (`[D-514]` item c): what the presentation-time passage check reads. The
 * vault (read fresh at every presentation, never cached) and the instrument's record, for the
 * note it lives in and the source its citation names.
 */
export interface CurrentPassageReader {
  readonly vault: VaultSource;
  readonly recordOf: (instrumentId: string) => VaultInstrumentRecord | undefined;
}

/**
 * Whether an anchored citation's own cited passage still reads as the baseline, by the batch
 * pass's own free code exits and nothing else: passage grain asks `resolveAnchoredPassage`
 * (`passage-grain.ts:136`, the call at `citation-revision-wiring.ts:690`) and whole-note grain
 * reads the note minus instrument spans (`citation-revision-wiring.ts:617`). Identical text, or
 * equal under `canonicalizeForMateriality` (`canonical.ts:99`, the pass's comparison at
 * `citation-revision-wiring.ts:759-763`), is unchanged; a passage found elsewhere exactly
 * (`relocated`) is the pass's silent heal, unchanged. Everything else, and every failure to
 * read or resolve, is `false`: the caller withholds, and the next pass records and routes the
 * change. Reads only, never writes.
 */
async function citedPassageUnchanged(
  instrumentId: string,
  anchor: {
    readonly text: string;
    readonly sourcePath: VaultPath;
    readonly passageDigest?: string | undefined;
  },
  reader: CurrentPassageReader,
): Promise<boolean> {
  try {
    const record = reader.recordOf(instrumentId);
    if (record === undefined) return false;
    const citedPath = citedPassagePath(record);
    const { vault } = reader;
    const material = async (path: VaultPath): Promise<string> => {
      // `ol-egov.141.89.5.114`: the citation pass's own strip (one rule, so the two cannot drift).
      return stripQuestionBlocks(await vault.read(path));
    };
    if (anchor.passageDigest === undefined) {
      const current = await material(citedPath);
      return (
        current === anchor.text ||
        canonicalizeForMateriality(current) === canonicalizeForMateriality(anchor.text) ||
        // `ol-egov.141.89.2.39` (finding D; `[D-626]`): the frontmatter Olea writes itself is not a
        // change to her material — the citation pass's own exit (`olea-frontmatter-writes`), one
        // rule (`stripOleaFrontmatterWrites`, as the input-note fingerprint reads), both sides
        // stripped so an anchor saved before still reads.
        canonicalizeForMateriality(stripOleaFrontmatterWrites(current)) ===
          canonicalizeForMateriality(stripOleaFrontmatterWrites(anchor.text))
      );
    }
    const resolution = await resolveAnchoredPassage(
      {
        text: anchor.text,
        passageDigest: anchor.passageDigest,
        anchorPath: anchor.sourcePath,
        citedPath,
      },
      {
        exists: (path) => vault.exists(path),
        material,
        markdownPaths: async () =>
          (await vault.list({ extensions: ['md'] })).filter(
            (path) => !HIDDEN_PATH_SEGMENT.test(path),
          ),
      },
    );
    if (resolution.kind === 'relocated') return true;
    if (resolution.kind !== 'present') return false;
    return (
      resolution.text === anchor.text ||
      canonicalizeForMateriality(resolution.text) === canonicalizeForMateriality(anchor.text)
    );
  } catch {
    return false;
  }
}

/** Shared, never mutated — the "no store/ids supplied" reading both new `[D-323]` concerns fall back to. */
const EMPTY_INSTRUMENT_ID_SET: ReadonlySet<string> = new Set();

// ---------------------------------------------------------------------------
// `ol-v7r5.35` (`[D-193]`) — the reachable wiring `queue-adapter.ts`'s own
// `createFrozenReviewQueue` doc names as owed here: ONE frozen queue per
// opened review tab, composing through its three verbs across the tab's own
// lifecycle. `main.ts` constructs one `ReviewSessionOpener` per leaf, inside
// its `registerView` factory; `view.ts` routes `onOpen` through `open`, the
// "Keep going" continue path through `extend`, and `onClose` through
// `close` — see each of those call sites for the wiring itself.
// ---------------------------------------------------------------------------

/** One opened review tab's frozen-queue lifecycle — see this section's module doc. */
export interface ReviewSessionOpener {
  /** `view.ts`'s `onOpen` — the tab's own `ReviewSessionProvider`. */
  readonly open: (input: OpenReviewSessionInput) => Promise<OpenReviewSessionOutcome>;
  /**
   * `view.ts`'s "Keep going" continue path (`ReviewView.continueSessionAfterComplete`):
   * composes a fresh candidate list under the SAME frozen sitting and
   * returns only what is genuinely new — never the whole merged list, which
   * is what `queue-adapter.ts`'s `FrozenReviewQueue.extend` itself returns.
   * A caller handing `FrozenReviewQueue.extend`'s raw return straight to
   * `ReviewSession.continueWith` would re-append everything the session
   * already holds; this diffs against what THIS opener already handed out
   * (`knownCount` below) so the caller never has to.
   */
  readonly extend: (input: OpenReviewSessionInput) => Promise<readonly ReviewQueueItem[]>;
  /** `view.ts`'s `onClose` — releases the freeze; the next `open` recomposes unconditionally. */
  readonly close: () => void;
}

export interface CreateReviewSessionOpenerDeps {
  /** Same posture as every other production `now` in this package (`session-builder/provider.ts`'s own `deps.now`): `() => new Date()`. Injected for deterministic tests. */
  readonly now: () => Date;
  /** Overridable for tests; production leaves it at `createFrozenReviewQueue`'s own default. */
  readonly idleThresholdMs?: number;
}

/** The frozen sitting's own material-arrival scope — see {@link buildReviewScopeSnapshot}. */
interface FrozenReviewScope {
  readonly vault: VaultSource;
  readonly notePaths: readonly VaultPath[];
}

/**
 * A `SittingScopeSnapshot` carrying only the material-arrival-watermark half
 * of `[D-162]`'s three facts — `dueConceptKeys`/`assessmentProximityBands`
 * stay at `EMPTY_SITTING_SCOPE_SNAPSHOT`'s empty values, since this module
 * has no obligation-classifier or assessment join of its own (those live in
 * `session-builder/provider.ts`, over a different candidate shape; wiring
 * them here is a follow-up, not this bead). Reuses `session-builder/
 * provider.ts`'s own `Math.min(vault.firstSeen(...))` reading rather than
 * inventing a second one, over the frozen scope's own note paths —
 * `firstSeen` absent (a host that cannot say) reads as "no arrival signal",
 * never a fabricated day, same as that module.
 */
async function buildReviewScopeSnapshot(scope: FrozenReviewScope): Promise<SittingScopeSnapshot> {
  const firstSeen = scope.vault.firstSeen?.bind(scope.vault);
  if (firstSeen === undefined) return EMPTY_SITTING_SCOPE_SNAPSHOT;

  const stats = await Promise.all(scope.notePaths.map((path) => firstSeen(path)));
  const known = stats.filter((ms): ms is number => ms !== null);
  if (known.length === 0) return EMPTY_SITTING_SCOPE_SNAPSHOT;

  return {
    ...EMPTY_SITTING_SCOPE_SNAPSHOT,
    materialArrivalWatermark: localToday(new Date(Math.min(...known))),
  };
}

/**
 * `main.ts` constructs ONE of these per opened review tab, inside its
 * `registerView` leaf factory — the same "one per surface across
 * renders/opens, not just per call" scope `ol-e228`'s acceptance criteria
 * already state for `createLocalSessionBuilderProvider`. Everything below is
 * held in THIS closure, never on the plugin instance, which is shared
 * across every open tab — the same "held per instance" scope
 * `createFrozenReviewQueue`'s own doc requires of it.
 */
export function createReviewSessionOpener(
  deps: CreateReviewSessionOpenerDeps,
): ReviewSessionOpener {
  const frozenQueue: FrozenReviewQueue = createFrozenReviewQueue({
    now: deps.now,
    ...(deps.idleThresholdMs !== undefined ? { idleThresholdMs: deps.idleThresholdMs } : {}),
  });
  // The frozen sitting's own material-arrival scope and its freeze-time
  // snapshot — `undefined` exactly when nothing has been composed yet (or
  // since the last `close()`). Refreshed after every successful `open`/
  // `extend`, over that call's OWN `scheduledQueue` — never a second,
  // independent vault walk.
  let scope: FrozenReviewScope | undefined;
  let snapshot: SittingScopeSnapshot | undefined;
  // How many of `scheduledQueue`'s items were already frozen as of the last
  // `open`/`extend` — `extend`'s own diff base, so ITS caller is handed only
  // what is genuinely new (see `ReviewSessionOpener.extend`'s own doc).
  let knownCount = 0;
  // `[D-090]`/`[D-392]` (`ol-v7r5.91`): the previous walk's own enumeration, for
  // `openReviewSession`'s deleted-id repair matching — `undefined` exactly when nothing has
  // been walked yet (or since the last `close()`), the same "in-memory, per-tab, between
  // opens" role `scope`/`snapshot` above already play, never a persisted tracker. Refreshed
  // after every successful `open`/`extend`, over that SAME call's own `instrumentEnumeration` —
  // never a second, independent vault walk. See `OpenReviewSessionInput
  // .previousInstrumentEnumeration`'s own doc.
  let previousInstruments: readonly EnumeratedInstrument[] | undefined;

  /** `undefined` exactly when there is nothing yet to compare against — an honest "nothing changed" the same way an omitted `staleness` already reads to `queue-adapter.ts`. */
  async function stalenessSinceLastCall(): Promise<SittingStalenessInput | undefined> {
    if (scope === undefined || snapshot === undefined) return undefined;
    const current = await buildReviewScopeSnapshot(scope);
    return diffSittingScopeSnapshots(snapshot, current);
  }

  async function rememberScope(
    scheduledQueue: readonly ReviewQueueItem[],
    vault: VaultSource,
  ): Promise<void> {
    const notePaths = [...new Set(scheduledQueue.map((item) => item.instrument.sourcePath))];
    scope = { vault, notePaths };
    snapshot = await buildReviewScopeSnapshot(scope);
  }

  return {
    async open(input) {
      const staleness = await stalenessSinceLastCall();
      const outcome = await openReviewSession({
        ...input,
        frozenQueue,
        frozenQueueMode: 'open',
        ...(staleness !== undefined ? { frozenQueueStaleness: staleness } : {}),
        ...(previousInstruments !== undefined
          ? { previousInstrumentEnumeration: previousInstruments }
          : {}),
      });
      if (outcome.ok) {
        knownCount = outcome.scheduledQueue.length;
        await rememberScope(outcome.scheduledQueue, input.vault);
        previousInstruments = outcome.instrumentEnumeration;
      }
      return outcome;
    },
    async extend(input) {
      const outcome = await openReviewSession({
        ...input,
        frozenQueue,
        frozenQueueMode: 'extend',
        ...(previousInstruments !== undefined
          ? { previousInstrumentEnumeration: previousInstruments }
          : {}),
      });
      if (!outcome.ok) return [];
      const merged = outcome.scheduledQueue;
      const additions = merged.slice(knownCount);
      knownCount = merged.length;
      await rememberScope(merged, input.vault);
      previousInstruments = outcome.instrumentEnumeration;
      return additions;
    },
    close() {
      frozenQueue.close();
      scope = undefined;
      snapshot = undefined;
      knownCount = 0;
      previousInstruments = undefined;
    },
  };
}
