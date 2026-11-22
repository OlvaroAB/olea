/**
 * The session builder (F4.6, F4.7, F4.8; P5-T06b, `ol-p5t06b`).
 *
 * > **F4.6 Session builder.** From the gap view, assemble a time-bounded
 * > session ("Build a 20-minute session") drawing on the highest-priority gaps.
 * > **F4.7** Exam countdown driving prioritisation.
 * > **F4.8 Assessment-format matching.** Practice should match the format she
 * > will actually face — MCQ drilling for quizzes, etc.
 *
 * ## What this module does NOT do, and the reason matters
 *
 * **It does not rank anything.** `rankOracle` (`../oracle/rank.ts`) already
 * produced the order, `buildGapView` already applied R7's readiness weight to
 * it, and `GapRow.gapScore` is the result. This module *selects a prefix* of
 * that order that fits in a number of minutes. A second scoring pass here
 * would be a second opinion about what is worth studying, competing silently
 * with the one the whole F4 chain exists to produce.
 *
 * **It does not recompute exam proximity (F4.7).** `computeExamProximity` is
 * inside `rank.ts`'s per-edge contribution and is already folded into the
 * `priorityScore` that becomes `gapScore` — the countdown is *already driving
 * prioritisation* before this module is called. What was missing was that she
 * could not SEE it: no surface named the assessment or the number of days.
 * {@link StudySessionModel.nextAssessment} is that surfacing, and it is plain
 * calendar arithmetic on the assessment's own `due` field (`../dates.ts`'s
 * `daysBetween`), never a re-derivation of the score.
 *
 * **It does not decide the format-class table (F4.8).** `assessmentFormatOf`
 * (`../gap/readiness.ts`, delegating to `../assessment/format-class.ts`) maps
 * her free-text `type` to one of three DECLARED classes — `'recall-style'`,
 * `'written'`, `'practical'` — per `[D-246]` / `[VOC-7]`; an unrecognised word
 * falls to `'written'` rather than being guessed at. This module consumes
 * `GapRow.assessmentFormat` verbatim and prefers the kind the one mapping
 * (`../assessment/first-kind.ts`, `[D-550]`) names for it (`typesMatching` below). An `'unknown'`
 * format (no assessment to derive one from at all) expresses no preference
 * and reorders nothing.
 *
 * ## The fill, stated plainly so the result is auditable
 *
 * Rows are taken in gapScore order (highest first) — valid only within one
 * course; `rows` spanning several courses under this default order is
 * rejected outright (XCRS-1, `ol-dq1c`; {@link assertSingleCourseUnderDefaultOrder}),
 * because `gapScore` is never comparable across a course boundary
 * (`packages/contracts/src/study-plan.ts`) — or, when a caller passes
 * `order: 'given'` (`./compose.ts`'s `buildComposedStudySession`,
 * SESS-2/`ol-4a78`), in the order it was handed, already encoding obligation
 * class, cross-course allocation and F2.18's course blocking. The fill runs
 * in **passes**:
 * each pass offers every row one instrument, so a 20-minute session spreads
 * across her top gaps before it considers a second instrument for any single
 * concept. Within a row, instruments matching the preferred format come
 * first (subject to `[D-240]` item 2's override — see `orderedForFormat`),
 * then the enumeration's own vault order.
 *
 * ## F2.17's per-concept cap, made explicit (`[HARD-2b]`, `ol-3ux7.5.57.14.33`)
 *
 * A row that has already won a slot this session takes no more of them: once
 * `queue.chose` is true, later passes skip it outright, rather than letting
 * it compete again whenever the budget still has room. Before this the cap
 * was only the fill-order's side effect — true only as long as every row got
 * at least one instrument before any row got a second, and false the moment
 * a session had spare budget after every concept was covered once (a real
 * pre-flight measured 11 of 21 sittings serving some concept two
 * instruments, 141 days from any assessment — nowhere near F2.17's named
 * exception). The cap is now a real gate, checked before a row is offered
 * anything in a pass at all.
 *
 * **The final week lifts it.** F2.17's own last sentence: "exam-proximity
 * mode may deliberately relax the cap — drilling both forms in the final
 * week is a feature, not redundancy." Each row's cap is lifted when its own
 * course's next unpassed assessment is inside `isWithinFinalWeek`'s
 * seven-day window — computed from {@link BuildStudySessionInput.assessments},
 * the same F4.7/F4.8 countdown input this module already reads for the
 * format preference and the exam countdown, so no caller has anything new to
 * pass. That is the fix for the other half of `[HARD-2b]`: the relaxation
 * could not fire at all on this path because nothing computed "is this the
 * final week" here — it is not that a caller forgot to flip a flag, there
 * was no flag whose value could ever change. See
 * {@link courseNextAssessmentDays} and `../scheduler/serving.ts`'s
 * `isWithinFinalWeek`, the one shared judgment both composers apply once
 * either resolves its own countdown (the queue path's own relaxation stays
 * unwired for a different, pre-existing reason — "exam-proximity mode itself
 * is not built" per `../queue/types.ts`'s own doc — and is out of this
 * bead's scope).
 *
 * The `[D-240]` item 2 recall override (`orderedForFormat`,
 * `recallOutranksFormatPreference`) is unaffected either way: it decides
 * which instrument a row offers FIRST within a pass, never how many passes a
 * row may be offered something in. The cap and the override compose exactly
 * as the queue path's `dedupeByConcept` and `servingPolicy` do — orthogonal
 * inputs to the same fill.
 *
 * **The budget is a declared target, never a cap (`[D-091]`, component
 * register §3.7; `ol-zji3` [BUD-1]).** While the running total is still below
 * the target, the next instrument is taken regardless of its own length — she
 * is "always free to outrun" the target, in the ruling's own words, so the
 * fill rounds up to the item that crosses the line rather than refusing it.
 * Once the running total reaches or passes the target, nothing further is
 * taken. This replaces an earlier ceiling reading
 * (`features/F4-oracle.md`'s `@auto:core/study-session/build.spec` scenario
 * said the opposite, and was stale against `[D-091]`; both are now
 * corrected). The fill stops when a whole pass adds nothing.
 *
 * ## Allocation's share is honoured before the cross-course fill (`[SESS-9]`)
 *
 * `ol-2zfj.77`, C5.5/C5.6. The fill above runs **twice** when a caller
 * supplies {@link BuildStudySessionInput.courseBudgetSeconds}: a **share
 * pass**, in which an item that would take a course past its own allocated
 * seconds waits (its first item always fits, so a share always funds
 * something), and then the ordinary **cross-course pass** over whatever of
 * the session's target is left. C5.6 decides how much each course
 * gets and C5.5 converts that share into seconds; before this the seconds
 * reached only the concept SELECTION (`./compose.ts`'s per-course caps, priced
 * per concept at its *cheapest* instrument) and were then discarded — this
 * fill walked one flat course-blocked list against a single session-wide
 * total. That is sound only while the instrument served is the one the
 * selection priced. Under `[D-240]` item 2 it is not: the overdue recall
 * instrument takes the concept's slot, costs more than the recognition item
 * the selection costed, and the leading course blocks overspend until the
 * budget is gone before the last block is reached at all. The pre-flight
 * measured a course at a 19% share and 19 ranking rows served **zero** items
 * for three consecutive sittings while the two ahead of it took about twice
 * their shares (`findings/frontier-loop-preflight2-2026-09-07.md`, private
 * repo).
 *
 * Two properties are worth stating because they are what make this safe:
 * honouring the share **costs the session no time** — the share bounds the
 * first pass, not the session, so seconds a course cannot use are still spent
 * by the second pass on whoever can; and it is **orthogonal to both rules
 * above it** — `[D-240]`'s override still decides which instrument a concept
 * offers first, F2.17's cap still decides how many, and this decides how much
 * of the session a course receives. Three questions, three rules, no rule
 * standing in for another.
 *
 * **F2.18's blocks survive the multiple passes above (`ol-egov.132.10`
 * [SESS-10]).** The share pass, its redistribution rounds, and the final
 * cross-course pass are each a further walk over `queues` from wherever each
 * row left off — so a course funded across two or three of those passes had
 * its items land at each pass's boundary in `items`, not together: served
 * order read `A B C A B C A C A ...` for three courses, not the one
 * contiguous block per course F2.18 requires. Every pass still selects
 * exactly what it always did — which items, how many per course, the
 * per-concept cap, `[D-240]`'s override, the share fill and this
 * redistribution are all unchanged above. Only the FINAL `items` array is
 * different: it is stable-grouped by `course` — each course's items keep the
 * exact relative order this fill selected them in (the pass-by-pass
 * interleave across that course's own concepts, F2.19's job, is untouched),
 * and the blocks themselves are ordered by whichever course this fill
 * happened to serve first. Two items funded from the very same row (F2.17's
 * final-week relaxation) keep the order they were actually selected in,
 * because the grouping sort is stable. Nothing about WHICH items are chosen
 * changes; only where each lands in `items`. See the reordering step itself,
 * right after the fill's last pass, for the mechanics.
 *
 * Breadth before depth is a **judgement, and a reversible one**: "drawing on
 * the highest-priority gaps" (F4.6, plural) reads as covering several rather
 * than exhausting one, and twenty minutes on one concept is a session she could
 * have built herself. It is not measured against anything and it is not a
 * threshold — swapping it for depth-first is a change to this loop and to
 * nothing else.
 *
 * ## Accepted explain-back (F2.14a, `[D-126]`)
 *
 * `input.acceptedExplainBacks` prices explain-backs she already accepted and
 * produced during this session (`./explain-back.js`) and folds their cost
 * into {@link StudySessionModel.plannedSeconds} and {@link
 * StudySessionModel.explainBackItems} — **never** into `items` or the
 * candidate fill below. They are a given fact, not a candidate: nothing here
 * ranks them against `rows`, and they never compete for or get chosen from a
 * `GapRow`. F2.14a's own requirement is only that "minutes spent inside a
 * time-bounded session come out of that session's declared budget rather
 * than being invisible to the number on screen" — so their total is
 * subtracted from the target before the candidate fill runs (whatever room
 * is left, never negative), and added back into `plannedSeconds` once it is
 * done, so the final total is honest either way. See `./explain-back.js`'s
 * module doc for why this is a separate shape from `StudySessionItem`.
 *
 * ## Leaving out is information, not truncation
 *
 * Every considered row that contributed no instrument appears in
 * {@link StudySessionModel.leftOut} with a machine-readable reason. This is the
 * same rule `ol-cvsc` established one screen over: a list she cannot see the
 * edge of is a claim about her material that nothing established. "Did not
 * fit", "no cards yet" and "already in this session" have different
 * consequences for her, so they are different values rather than one absence.
 *
 * ## Framing
 *
 * Nothing here produces prose. Every string she reads lives in
 * `packages/plugin/src/session-builder/copy.ts`, which is where F4.9's three
 * clauses and principle 12 are asserted — the same split `gap/build.ts` and
 * `gap/copy.ts` hold, for the same reason (`ol-09kf`).
 *
 * **INV-1 / §7.1.** Pure. No `obsidian`, no vault I/O, no clock (`asOf` is an
 * argument), nothing stored.
 */

import { firstKindForFormatClass } from '../assessment/first-kind.js';
import { nearestAssessmentAhead } from '../assessment/nearest-ahead.js';
import type { AssessmentRecord } from '../assessment/types.js';
import type { ConceptSizeBand } from '../concept/size.js';
import { daysBetween } from '../dates.js';
import type { GapClass, GapRow } from '../gap/build.js';
import type { AssessmentFormat } from '../gap/readiness.js';
import { assessmentFormatOf } from '../gap/readiness.js';
import type { SchedulableInstrumentType } from '../instrument/rating.js';
import type { QueueItemReason } from '../queue/types.js';
import type { ServingPolicy } from '../scheduler/serving.js';
import { isWithinFinalWeek, recallOutranksFormatPreference } from '../scheduler/serving.js';
import type { SchedulerState } from '../scheduler/types.js';
import type { VaultInstrumentRecord } from '../session/types.js';
import type { SelfAssessmentFeeling } from '../support-level/self-assessment.js';
import type { SessionSupportOutcome, SupportLadderTier } from '../support-level/types.js';
import type { CalendarDay } from '../today/calendar-day.js';
import { isCalendarDay } from '../today/calendar-day.js';
import type { VaultPath } from '../vault/types.js';
// Type-only, and the one place this module reaches "up" to `./compose.js`
// (which itself imports value bindings from here) — erased at compile time,
// so it introduces no runtime cycle. `ObligationClass` (F6.7, `ol-y237`) is
// `compose.ts`'s own classification, threaded through so a `StudySessionItem`
// can carry it without this module re-deriving or duplicating it.
import type { ObligationClass } from './compose.js';
import type { DurationEstimateSource, DurationModel, DurationModelBasis } from './duration.js';
import {
  type AcceptedExplainBack,
  type ComposedExplainBackItem,
  priceAcceptedExplainBacks,
  totalExplainBackSeconds,
} from './explain-back.js';
import type { ConceptInstrumentIndex } from './instrument-index.js';
import { chooseSupportLevel, type SupportLevelPresentation } from './support-level-chooser.js';

/**
 * Whether a chosen instrument matches the format of the assessment she meets
 * next (F4.8).
 *
 * `'no-preference'` is its own value rather than being folded into
 * `'other-format'`: "this is the format your quiz will use" and "we do not
 * know what format your next assessment takes" are different things to be able
 * to say, and only the first of them is a claim.
 */
export type SessionFormatMatch = 'preferred-format' | 'other-format' | 'no-preference';

/**
 * Row 3.9's chooser input, threaded through composition ([SUPP-2],
 * `ol-95vv.4`). One cell per concept × ladder tier: every outcome from a
 * SESSION that closed **strictly before** the composition instant of the
 * session this fill call is building — never anything from that session
 * itself. This fill loop calls {@link chooseSupportLevel} once per eligible
 * item, in the same step that composes the rest of the session's contents
 * (never at review time), and every item this call produces reads the same
 * frozen `supportHistory` handed in here — so two items on the same concept
 * × tier in one session always agree, and nothing decided for an earlier
 * item in this same fill can feed the later one. See
 * `./support-level-chooser.js`'s module doc and F2.20 (Amended Sep 2026 —
 * `[D-186]`, "Fixed at composition") for why: a lookup that (accidentally or
 * not) folded in an outcome from the session being composed would answer a
 * different, retroactively-wrong question — exactly the mid-session drift
 * the freeze forbids — and neither this module nor the chooser has a clock
 * or a session id to catch the mistake — the discipline is on whatever
 * builds this lookup, stated here rather than left implicit.
 *
 * A cell with no signal (a concept never reviewed at this tier, or a caller
 * with no history to offer) returns an empty array — the chooser's own cold
 * start (`[D-094]`'s `'prompted'`) already covers it; this is not a case
 * this module special-cases.
 */
export interface SupportLevelHistoryLookup {
  outcomesFor(conceptKey: string, tier: SupportLadderTier): readonly SessionSupportOutcome[];
}

/**
 * `SchedulableInstrumentType` -> the ladder tier row 3.9 scores it at, or
 * `null` when the instrument is out of the ladder's scope entirely.
 *
 * `'mcq'` is the only exclusion: `[D-094]`'s own scope clause gives
 * recognition-tier instruments no ladder at all ("its options are its
 * scaffolding"), and `support-level-signal.ts`'s `deriveFailureShape` throws
 * on one for the same reason. `'qa'`/`'cloze'` are both `'recall'` — row
 * 3.9's ladder does not distinguish card format within the recall tier.
 */
function supportLadderTierFor(instrumentType: SchedulableInstrumentType): SupportLadderTier | null {
  return instrumentType === 'mcq' ? null : 'recall';
}

/** Why a considered concept contributed nothing to the session. */
export type StudySessionOmissionReason =
  /** Its instruments exist, and none of them fit in the time that was left. */
  | 'did-not-fit'
  /** No instrument practises it at all — the coverage gap (F4.5) or the material gap (F4.10), told apart by the omission's own `gapClass`. */
  | 'no-instruments'
  /** Every instrument that practises it was already in the session, chosen for a higher-ranked concept its note also names (`ol-t3sd`). */
  | 'already-in-session';

/** One instrument the session offers, with everything that put it there kept inspectable. */
export interface StudySessionItem {
  /** 1-based position in the session, in the order she will meet them. */
  readonly position: number;
  readonly instrumentId: string;
  readonly instrumentType: SchedulableInstrumentType;
  readonly notePath: VaultPath;
  readonly noteTitle: string;
  /** The gap row that selected it. An instrument naming several concepts is attributed to the highest-ranked one that reached it. */
  readonly conceptName: string;
  /**
   * `queue.row.conceptKey` for the same row `conceptName` above is read from
   * (`ol-egov.141.89.10.4`, a `[D-331]` phase-1 follow-up) — the opaque join
   * key, never `conceptName` itself (`ol-63e1`). This fill always knows a
   * definite single row for every item it pushes, so the field is populated
   * on every item this module ever builds; it is declared optional only so a
   * hand-built `StudySessionItem` fixture predating this field, or any future
   * caller that cannot resolve one, stays valid without carrying a
   * fabricated key. An instrument naming several concepts still carries only
   * ONE key here, exactly the one whose row actually claimed the slot — the
   * same row {@link conceptName} already names, restated as its key rather
   * than its display name.
   */
  readonly conceptKey?: string;
  readonly course: string;
  readonly gapClass: GapClass;
  /** `GapRow.rank` — its position within its own course's gap view, so "why is this here" is answerable against the screen she came from. */
  readonly gapRank: number;
  readonly gapScore: number;
  readonly estimatedSeconds: number;
  /** Whether {@link estimatedSeconds} came from her own review history or from Olea's assumption — see `./duration.ts`. */
  readonly durationSource: DurationEstimateSource;
  readonly formatMatch: SessionFormatMatch;
  /**
   * Row 3.9's chooser decision for this item ([SUPP-2], `ol-95vv.4`) — the
   * support level she will be shown, plus why. `undefined` when no decision
   * was made: an `'mcq'` item (out of `[D-094]`'s ladder scope by rule,
   * {@link supportLadderTierFor}) or a caller that supplied no
   * {@link BuildStudySessionInput.supportHistory} at all. Never a fabricated
   * `'independent'`/`'not-offered'` value standing in for "we did not ask" —
   * an absent field says exactly that, the same "state the absence" rule
   * `nextAssessment`/`durationSource` already follow on this shape.
   */
  readonly supportLevel?: SupportLevelPresentation;
  /**
   * SESS-2's obligation classification for this item's own concept (F6.7,
   * `ol-y237`) — which of `'unmet'`/`'recall-due'`/`'baseline-due'`/
   * `'elective'` put it in front of her today, computed once by
   * `./compose.ts`'s `composeSessionRows` and threaded straight through
   * rather than re-derived here (this module "does not rank anything", see
   * the module doc — classifying is ranking's sibling judgement, not this
   * module's to make a second time). Paired with this item's own `notePath`/
   * `noteTitle`, a caller can write F6.7's by-source sentence ("new material
   * from Tuesday's lecture") without touching `ObligationClass` counts or
   * duplicating `classifyObligation`'s logic.
   *
   * `undefined` when no classification was supplied for this row's
   * `conceptKey` — no {@link BuildStudySessionInput.obligationClasses} map at
   * all (every caller before `ol-y237`, and every caller other than
   * `buildComposedStudySession`), or a map that has no entry for this
   * concept. Never a fabricated class standing in for "we did not classify
   * this" — the same "state the absence" rule `supportLevel` above already
   * follows on this shape.
   */
  readonly obligationClass?: ObligationClass;
  /**
   * `[SESS-8.9]` (`ol-egov.132.9`): this row's own `[D-240]` item 2 override
   * (`ol-2zfj.71` [SESS-7]'s `recallOutranksFormatPreference`, shared with
   * `../queue/compose.ts`'s `dedupeRank`), stated the same "derived from the
   * outcome, never re-run" way `[SESS-6]`'s `QueueItem.dedupeReason` already
   * is: `'recall-overdue'` when {@link orderedForFormat} placed this item
   * ahead of format preference AND the row actually had a preference-matched
   * instrument for the override to beat (`recallOverrodePreferenceIds` in
   * that function's return) — never re-derived from `recallOutranksFormatPreference`
   * a second time here, so this can never disagree with the order the fill
   * actually walked. `undefined` in every other case: no preference in
   * force, the override did not fire, or (`'preference-off'`) it could not.
   * Only `'recall-overdue'` is ever produced on this path — `'format-match'`
   * is the ordinary "preference wins, nothing overdue" case this module
   * already expresses through {@link SessionFormatMatch}, and `copy.ts`'s
   * `dedupeReasonLine` only renders a sentence for `'recall-overdue'` anyway
   * (see `queue/types.ts`'s `QueueItemReason` doc for both values).
   */
  readonly dedupeReason?: QueueItemReason;
  /**
   * `oracle.rank.v1`'s one-clause reasoning for this item's concept
   * (olea-service's `src/tasks/oracleRank.ts`, prompt v1.2.0,
   * `ol-3ux7.5.57.14.44` [HARD-23]) — model-authored, citation-grounded,
   * disciplined to one clause naming the decisive factor. `undefined` when
   * the caller supplied no {@link BuildStudySessionInput.rankedReasons} for
   * this row's `conceptKey` — **every caller today**, since `oracle.rank.v1`
   * has no production caller anywhere in either repo yet (that task's own
   * module doc; `ol-egov.142.2` is filed to give it one).
   *
   * **Never `GapRow.reasoning` / `ConceptPriority.reasoning`.** Those name
   * the deterministic core's own mechanically-assembled audit trail
   * (`../oracle/rank.ts`'s `buildReasoning`) — STY-2
   * (`packages/plugin/src/gap/copy.ts`'s `masteryGapLine`) already bans that
   * string from display, and this field is never populated from it, derived
   * from it, or a synonym for it: a wholly separate producer, and this
   * module never reads `row.reasoning` to fill it.
   *
   * **Held, not shown by default (F2.22).** "Per-item reasons are available
   * on request and never shown by default... The reason exists for every
   * item and she can always ask for it; what is ruled here is where it is
   * displayed, not whether it is held." This field is the holding; F2.22's
   * on-request render call site is `ol-3ux7.5.57.14.54`, not this module —
   * nothing here decides or builds a surface for it.
   */
  readonly rankedReason?: string;
}

/** One considered concept the session does not contain, and why. */
export interface StudySessionOmission {
  readonly conceptName: string;
  readonly course: string;
  readonly gapClass: GapClass;
  readonly gapRank: number;
  readonly reason: StudySessionOmissionReason;
}

/**
 * The assessment she meets next among the ones this session's rows are ranked
 * against (F4.7) — surfaced, never re-scored. See the module doc.
 */
export interface SessionAssessmentCountdown {
  readonly assessmentPath: VaultPath;
  /** The record's own `due`, verbatim, or `null` when it has none. Never reformatted here — R1/R2. */
  readonly due: string | null;
  /**
   * Whole calendar days from `asOf` to `due`, or **`null`** when `due` is
   * absent or not a `YYYY-MM-DD` day.
   *
   * `null` rather than `0`, and this is the one number on this model most
   * likely to be got wrong by a later edit: "we cannot read when this is" and
   * "this is today" are different facts, and rendering the first as the second
   * is a false urgency Olea invented.
   */
  readonly daysUntil: number | null;
  /** The record's own `type`, verbatim, or `null`. The copy layer names the assessment with it; nothing branches on it here. */
  readonly type: string | null;
  /** What {@link type} resolves to under `assessmentFormatOf` — carried so the surface never has to re-derive the format map. */
  readonly format: AssessmentFormat;
}

export interface StudySessionModel {
  readonly asOf: CalendarDay;
  readonly budgetMinutes: number;
  readonly budgetSeconds: number;
  /**
   * Sum of the chosen items' estimates, **plus every accepted explain-back's
   * price** (F2.14a, `[D-126]`) — the number on screen accounts for both.
   *
   * **May exceed {@link budgetSeconds}** — `[D-091]` (component register
   * §3.7) rules the budget "a declared target never a cap", and she is
   * "always free to outrun it". The candidate fill (see the module doc)
   * keeps taking items while its running total is still below whatever of
   * the target remains after `explainBackItems` and stops once it is at or
   * past it, so at most one candidate item's worth of overshoot is possible
   * from the fill (`ol-zji3` [BUD-1]) — an accepted explain-back can push the
   * total further past target on top of that, honestly, because F2.14a
   * prices it rather than disclaiming it.
   */
  readonly plannedSeconds: number;
  readonly items: readonly StudySessionItem[];
  /**
   * Every explain-back she accepted and produced during this session,
   * priced (F2.14a, `[D-126]`). **Never a member of {@link items}** and
   * never chosen by the fill below — see `./explain-back.js`'s module doc
   * for why this is a separate array rather than a fourth `StudySessionItem`
   * shape. Optional so a hand-built `StudySessionModel` fixture predating
   * F2.14a remains valid; `buildStudySession` always sets it, empty when the
   * caller reports no accepted explain-backs.
   */
  readonly explainBackItems?: readonly ComposedExplainBackItem[];
  readonly leftOut: readonly StudySessionOmission[];
  /** Instruments across the considered rows that the session does not contain. A count, because naming every unchosen card is a different screen. */
  readonly leftOutInstrumentCount: number;
  /**
   * How many gap rows this fill looked at.
   *
   * **Zero is a distinct state from an empty `items` list**, and the surface
   * has to be able to tell them apart: zero rows means the oracle had nothing
   * to rank (every course abstained, or her material yielded no evidence),
   * which is "we have nothing to build from" — a very different sentence from
   * "nothing fit in twenty minutes".
   */
  readonly consideredRowCount: number;
  /**
   * The format {@link nextAssessment} prefers (F4.8) — the session's own
   * "what does she meet next, across every course here" countdown, derived
   * exactly as {@link nextAssessment} is. `'unknown'` prefers nothing and
   * reorders nothing.
   *
   * **Not what any one item's `formatMatch` was chosen against**
   * (`ol-v7r5.42` [COMP-1]): each course's own block is filled against that
   * course's own nearest assessment's format, resolved separately inside the
   * fill, so a composed multi-course session can read `'recall-style'` here
   * (its soonest assessment overall) while a course whose own nearest
   * assessment is an essay still shows `'no-preference'` on every one of its
   * items — correctly. This field stays useful for F4.7's countdown sentence;
   * a caller that wants to know whether format matching actually fired for a
   * given item reads that item's own {@link StudySessionItem.formatMatch}.
   */
  readonly formatPreference: AssessmentFormat;
  readonly nextAssessment: SessionAssessmentCountdown | null;
  /**
   * Whether the times above rest on her review history or on Olea's
   * assumptions — `./duration.ts`'s own basis for the candidate items,
   * folded with the accepted explain-back's own source when
   * {@link explainBackItems} is non-empty (a session with only measured
   * cards and one 'assumed' explain-back honestly reads `'mixed'`, never
   * silently `'measured'`).
   */
  readonly durationBasis: DurationModelBasis;
  /** The concept the caller asked the session to start from, if any (the gap view's `build-session` affordance). Echoed so the surface can say what it did. */
  readonly focusConcept: string | null;
}

export interface BuildStudySessionInput {
  /**
   * The gap rows to draw from.
   *
   * **Under the default order (`'gapScore'`), `rows` must come from ONE
   * course.** `packages/contracts/src/study-plan.ts`'s `weight` doc is
   * explicit that a per-course score is "never compared across courses", and
   * `rankOracle`/`buildGapView` both honour that by ranking each course
   * separately (`GapViewModel.courses`) — `allGapRows(model)` exists for
   * *display* (the coverage screen's flat list) and concatenates course by
   * course, it does **not** produce a cross-course score order. Handing that
   * straight to this function with the default order used to silently re-sort
   * it by `gapScore` across the course boundary — the exact defect XCRS-1
   * (`ol-dq1c`) names. {@link buildStudySession} now throws instead (see
   * {@link assertSingleCourseUnderDefaultOrder}) rather than doing that
   * comparison. A caller with rows from several courses needs
   * `composeSessionRows`/`buildComposedStudySession` (`./compose.ts`,
   * SESS-2), which allocates across courses first and calls this function
   * with `order: 'given'`.
   */
  readonly rows: readonly GapRow[];
  readonly instruments: ConceptInstrumentIndex;
  /** Must be finite and greater than zero. */
  readonly budgetMinutes: number;
  readonly durations: DurationModel;
  /** The day the session is being built for, `YYYY-MM-DD` — the countdown's origin. Must be a calendar day. */
  readonly asOf: CalendarDay;
  /**
   * The assessments the rows' `targetAssessmentPath`s point into —
   * `AssessmentReadReport.records`, unmodified. Omitted entirely means no
   * countdown and no format preference, which weights and reorders nothing.
   */
  readonly assessments?: readonly AssessmentRecord[];
  /**
   * Start from this concept (the gap view's `build-session` affordance).
   *
   * It moves the row to the front of the fill and **changes nothing else** —
   * not its gapScore, not the other rows' order, not what the countdown says.
   * A concept absent from `rows` is not an error: the session is built without
   * it and `focusConcept` still echoes what was asked for, so the surface can
   * say "we could not find that in your gap view" rather than silently
   * pretending it was honoured.
   */
  readonly focusConceptName?: string;
  /**
   * Whether {@link rows} should be re-sorted by gapScore (the default,
   * `'gapScore'`) or trusted as already in the order the fill should walk
   * them (`'given'`).
   *
   * `'given'` exists for `buildComposedStudySession` (`./compose.ts`,
   * SESS-2/`ol-4a78`), which hands over an order that already encodes
   * obligation class, cross-course allocation and F2.18's course-block
   * presentation — re-deriving gapScore order here would discard all three.
   * Every other caller keeps the default; `focusConceptName`'s front-lift
   * still applies either way.
   */
  readonly order?: 'gapScore' | 'given';
  /**
   * Explain-backs she already accepted and produced during this session
   * (F2.14a, `[D-126]`) — a given fact, never a candidate the fill selects.
   * Omitted or empty means none happened; see the module doc's "Accepted
   * explain-back" section and `./explain-back.js`.
   */
  readonly acceptedExplainBacks?: readonly AcceptedExplainBack[];
  /**
   * Row 3.9's chooser input ([SUPP-2], `ol-95vv.4`) — see
   * {@link SupportLevelHistoryLookup}. Omitted entirely means no support
   * level is computed for any item: every {@link StudySessionItem} carries
   * `supportLevel: undefined`, exactly today's (pre-`ol-95vv.4`) behaviour,
   * so every existing caller and fixture needs no change.
   */
  readonly supportHistory?: SupportLevelHistoryLookup;
  /**
   * The session's one pre-session self-assessment (row 3.9's transient,
   * per-session input, F2.20). `ol-7883` left "per item or per session"
   * undecided for the LEVEL; the self-assessment INPUT itself is
   * unambiguously singular ("her pre-session self-assessment"), so the same
   * feeling is applied to every item this fill scores. Ignored entirely when
   * {@link supportHistory} is not supplied — there is nothing for it to
   * adjust.
   */
  readonly supportSelfAssessment?: SelfAssessmentFeeling;
  /**
   * SESS-2 (`./compose.ts`, F6.7, `ol-y237`): each concept's own
   * {@link ObligationClass}, keyed by `conceptKey` — `buildComposedStudySession`
   * always supplies its own `composeSessionRows` output here (overriding
   * anything a caller passed, since it is derived rather than a caller
   * input; see `BuildComposedStudySessionInput`'s `Omit`). **Omitted entirely
   * means no item carries `obligationClass` at all** — exactly today's
   * (pre-`ol-y237`) behaviour for every plain `buildStudySession` caller,
   * none of which classifies obligations. A `conceptKey` absent from the map
   * behaves the same as an absent map for that one item.
   */
  readonly obligationClasses?: ReadonlyMap<string, ObligationClass>;
  /**
   * `oracle.rank.v1`'s one-clause reasoning per concept, keyed by
   * `conceptKey` (`ol-3ux7.5.57.14.53`) — a caller-supplied lookup exactly
   * like {@link obligationClasses} above and {@link arrivalDays} below, never
   * a member of `GapRow` and never re-derived from one. **Omitted entirely
   * means every item's {@link StudySessionItem.rankedReason} is `undefined`**
   * — every caller today, since `oracle.rank.v1` has no production caller
   * yet (see that field's doc). A `conceptKey` absent from the map behaves
   * the same as an absent map, for that one item only.
   *
   * **Never `GapRow.reasoning`.** That field is `ConceptPriority`'s own
   * mechanically-assembled audit trail (the deterministic core's, computed
   * with no model call), already banned from display by STY-2
   * (`packages/plugin/src/gap/copy.ts`'s `masteryGapLine`); this map's
   * values come from a wholly different producer — `oracle.rank.v1`'s
   * model-authored, citation-grounded, one-clause `reasoning` (prompt
   * v1.2.0, `ol-3ux7.5.57.14.44` [HARD-23]) — and this module never reads
   * `GapRow.reasoning` to populate it.
   */
  readonly rankedReasons?: ReadonlyMap<string, string>;
  /**
   * `[D-240]` item 2 (`ol-2zfj.71` [SESS-7]): every instrument's replayed FSRS
   * state, keyed by `instrumentId` — `ReplayResult.states` folded to its
   * `state` — for the one thing this module asks of it, whether format
   * preference may still defer a concept's recall card (see
   * {@link orderedForFormat} and `../scheduler/serving.ts`). An instrument
   * absent from the map is "never reviewed", exactly as `ReplayResult` means
   * absence, and the map itself may be omitted: then every instrument reads as
   * never reviewed, which is a no-op unless {@link arrivalDays} is supplied
   * too. `buildComposedStudySession` always supplies it from its own `replay`.
   *
   * It is **not** a scheduling input. Nothing here schedules, rates or writes
   * state; this module reads `due`/`scheduledDays` to answer an ordering
   * question and nothing else.
   */
  readonly schedulerStates?: ReadonlyMap<string, SchedulerState>;
  /**
   * `[D-583]` (`ol-egov.141.89.10.137`): the instruments whose last review falls on this session's
   * own calendar day, held back from the fill. The caller supplies it only while another instrument
   * can be served; omitted means none is held back, exactly the behaviour before the rule. `buildComposedStudySession`
   * always supplies it, derived from its own `replay`; it is never a caller input there.
   */
  readonly answeredTodayInstrumentIds?: ReadonlySet<string>;
  /**
   * ARRIVE-1's arrival day per `conceptKey` — the day a concept's material
   * arrived. Read here only by `[D-240]` item 2's never-reviewed branch (the
   * wait a card never yet asked is measured from; see
   * `../scheduler/serving.ts`). Omitted, or missing an entry, is "no signal"
   * and never day zero — the same no-op posture `composeSessionRows` takes for
   * the identical map, which is where `buildComposedStudySession` passes it
   * from.
   */
  readonly arrivalDays?: ReadonlyMap<string, CalendarDay>;
  /**
   * `[D-240]` item 2/4: which serving rule this fill applies — see
   * `../scheduler/serving.ts`'s `ServingPolicy`. Defaults to
   * `'interval-bound'`, the amended rule, identically to `composeQueue`'s own
   * default, so a caller that says nothing gets the contract's behaviour on
   * either path.
   */
  readonly servingPolicy?: ServingPolicy;
  /**
   * [SESS-9] (`ol-2zfj.77`, C5.5/C5.6): allocation's own seconds per course —
   * A2.5's contracted share-to-seconds conversion, already computed by
   * `composeSessionRows` (`./compose.ts`'s `courseSeconds`), never re-derived
   * here. C5.5 is explicit that composition "converts each course's carried
   * share into seconds against her session budget, then fills each course's
   * seconds from that course's own ranking", and this is the input that makes
   * the second half of that sentence true of the INSTRUMENT fill rather than
   * only of the concept selection above it.
   *
   * **Omitted entirely is today's single-budget fill**, and that is the right
   * default rather than a degradation: every plain `buildStudySession` caller
   * is single-course by construction (see {@link rows}), where a per-course
   * bound is the session bound. `buildComposedStudySession` always supplies
   * it from the composition it just ran. A course absent from the map is
   * unbounded — "no signal", the same posture {@link arrivalDays} and
   * {@link schedulerStates} take, never a zero share.
   *
   * Denominated against `budgetMinutes`; F2.14a's accepted explain-backs are
   * netted off proportionally inside the fill, so a session that already
   * spent part of its target on explain-back does not hand the fill a set of
   * course seconds that sums past what is left.
   */
  readonly courseBudgetSeconds?: ReadonlyMap<string, number>;
}

const SECONDS_PER_MINUTE = 60;

/**
 * How many times [SESS-9]'s share pass may widen every course's bound by its
 * share of the seconds still unspent before the fill falls through to its
 * final, unbounded pass. A guard against a pathological input, never a tuning
 * knob: each round either adds an item or stops, so the ordinary session
 * settles in one or two.
 */
const MAX_SHARE_REDISTRIBUTION_ROUNDS = 8;

/**
 * How much more of the session's budget a `'coarse'` concept's slot costs
 * against a `'fine'` one's, at the same instrument type (F2.17, `[D-066]`;
 * `ol-urvq` [SIZE-2]).
 *
 * **Declared, not derived** (the component register's declared/derived
 * rule — `docs/Olea_component_register.md`, and `concept/size.ts`'s own
 * `COARSE_EXTENT_FLOOR` sets the precedent for this module). Plain-English
 * defence: `concept/size.ts` already establishes that a `'coarse'` concept is
 * grounded across more of her material than a `'fine'` one — by construction,
 * more than `COARSE_EXTENT_FLOOR` separately-authored notes or passages. A
 * single card cannot honestly stand for that much material at the same cost
 * as a card that stands for one or two places; pricing it at one and a half
 * times prices the slot without inventing a second instrument type or a
 * per-concept minimum count (the module doc's two rejected alternatives).
 * Never fitted against the vault or a corpus — `size.spec.ts`'s own
 * discipline, carried here.
 *
 * A concept with no size reading at all (`GapRow.conceptSize` absent) prices
 * as `'fine'` — the same err-fine asymmetry `concept/size.ts` defends: merging
 * two concepts later is cheap, so understating breadth costs nothing that
 * cannot be corrected, and overstating it would silently shrink a session for
 * no material reason.
 */
export const CONCEPT_SIZE_SECONDS_MULTIPLIER: Readonly<Record<ConceptSizeBand, number>> =
  Object.freeze({
    fine: 1,
    coarse: 1.5,
  });

/** Whole calendar days from `asOf` to `due`, or `null` when either is unreadable. See {@link SessionAssessmentCountdown.daysUntil}. */
function daysUntilDue(asOf: CalendarDay, due: string | undefined): number | null {
  if (due === undefined || !isCalendarDay(due) || !isCalendarDay(asOf)) return null;
  return daysBetween(new Date(`${asOf}T00:00:00.000Z`), new Date(`${due}T00:00:00.000Z`));
}

/**
 * F2.17's final-week relaxation input: the soonest still-ahead assessment for
 * ONE course, in whole days from `asOf` — `null` when that course has no
 * assessment record with a readable, still-ahead date.
 *
 * The same "soonest by date, never one already behind her" reading
 * {@link nextAssessmentOf} applies for the whole session's format
 * preference, scoped instead to a single course: F2.17's final week is
 * per-course, because two courses can sit on different timetables, and
 * `../scheduler/serving.ts`'s `isWithinFinalWeek` takes exactly this number.
 * `record.course === course` matches verbatim (R1/R2) — the same exact-string
 * course matching every other clause in this package uses.
 */
function courseNextAssessmentDays(
  course: string,
  assessments: readonly AssessmentRecord[] | undefined,
  asOf: CalendarDay,
): number | null {
  let soonest: number | null = null;
  for (const record of assessments ?? []) {
    if (record.course !== course) continue;
    const days = daysUntilDue(asOf, record.due);
    if (days === null || days < 0) continue;
    if (soonest === null || days < soonest) soonest = days;
  }
  return soonest;
}

/**
 * `rows` under the default (`'gapScore'`) order, by distinct `course` —
 * XCRS-1 (`ol-dq1c`)'s check. **Never called for `order: 'given'`**: a
 * caller using `'given'` (`composeSessionRows`/`buildComposedStudySession`)
 * has already allocated across courses without comparing `gapScore` or
 * `overdueDays` across the boundary, which is exactly what this guard exists
 * to force for everyone else.
 */
function assertSingleCourseUnderDefaultOrder(rows: readonly GapRow[]): void {
  const courses = new Set(rows.map((row) => row.course));
  if (courses.size <= 1) return;
  throw new Error(
    `buildStudySession: rows span ${courses.size} courses (${[...courses].sort().join(', ')}) under the default 'gapScore' order. ` +
      "gapScore is never compared across courses (packages/contracts/src/study-plan.ts's `weight` doc; XCRS-1 / ol-dq1c) — " +
      'sort within one course before calling this, or use composeSessionRows/buildComposedStudySession (./compose.ts) ' +
      "to allocate across courses first and pass its result here with order: 'given'.",
  );
}

/**
 * Rows in the order the fill will walk them: gapScore descending, then the
 * gap view's own tiebreak (rank, then concept name) — valid only within one
 * course, which {@link assertSingleCourseUnderDefaultOrder} enforces before
 * this ever runs — or, when `order` is `'given'`, the caller's own order
 * untouched (see {@link BuildStudySessionInput.order}). `focusConceptName`,
 * when it names a row, is lifted to the front afterwards either way.
 */
function fillOrder(
  rows: readonly GapRow[],
  focusConceptName: string | undefined,
  order: 'gapScore' | 'given',
): readonly GapRow[] {
  const sorted =
    order === 'given'
      ? [...rows]
      : [...rows].sort((a, b) => {
          if (a.gapScore !== b.gapScore) return b.gapScore - a.gapScore;
          if (a.rank !== b.rank) return a.rank - b.rank;
          if (a.course !== b.course) return a.course < b.course ? -1 : 1;
          return a.conceptName < b.conceptName ? -1 : a.conceptName > b.conceptName ? 1 : 0;
        });
  if (focusConceptName === undefined) return sorted;
  const at = sorted.findIndex((row) => row.conceptName === focusConceptName);
  const focused = at <= 0 ? undefined : sorted[at];
  if (focused === undefined) return sorted;
  return [focused, ...sorted.slice(0, at), ...sorted.slice(at + 1)];
}

/**
 * The assessment she meets next in the courses this session covers (F4.7), and
 * therefore the format she will actually face (F4.8).
 *
 * **"Next" is the soonest by DATE, not the highest-contributing.** This is the
 * one place where the session builder deliberately reads something other than
 * `GapRow.targetAssessmentPath`, and the reason is in the contract's own
 * wording: F4.8 says practice should match the format she *will actually face*,
 * and F4.7 is a *countdown*. Both are questions about the calendar.
 * `targetAssessmentPath` answers a different question — which assessment drove
 * this concept's score — and on a real timetable those diverge routinely: a
 * heavily-weighted final three months out can out-contribute a small quiz
 * tomorrow while the quiz is still the thing she sits next. Counting down to
 * the final, and drilling in the final's format, would be the wrong answer to
 * both clauses.
 *
 * The divergence is deliberate and is worth stating beside R7's: the gap view
 * weights *readiness* against the assessment that drove the score, and this
 * matches *format* against the assessment she meets next. They are different
 * questions and may legitimately name different papers.
 *
 * Scoped to the courses the rows are actually about, so a quiz in a course this
 * session contains nothing from never sets its format. An assessment already
 * past is never chosen — `rank.ts` scores it 0 for the same reason, and a
 * countdown to a date behind her is the clearest possible way to be wrong.
 *
 * **`status` is not consulted.** It is her free text (`AssessmentRecord.status`
 * is preserved verbatim and never normalised), and branching on values nobody
 * has enumerated is the guess this pipeline refuses everywhere else. The date
 * filter does the work.
 *
 * When no assessment record has a readable future date, the highest-priority
 * row's own target is named instead, with an explicit `daysUntil: null` — so
 * the surface can still say what the ranking is aimed at without inventing a
 * countdown.
 */
function nextAssessmentOf(
  rows: readonly GapRow[],
  assessments: readonly AssessmentRecord[] | undefined,
  asOf: CalendarDay,
): SessionAssessmentCountdown | null {
  if (rows.length === 0) return null;
  const byPath = new Map<VaultPath, AssessmentRecord>();
  for (const record of assessments ?? []) byPath.set(record.path, record);
  const courses = new Set(rows.map((row) => row.course));

  // The shared reading (`../assessment/nearest-ahead.ts`, `ol-egov.141.89.105.15`): soonest
  // not-yet-passed, a same-day tie by path. The no-future fallback below stays here.
  const ahead = nearestAssessmentAhead(assessments ?? [], courses, asOf);
  const soonest = ahead?.record ?? null;
  const soonestDays = ahead?.daysUntil ?? 0;

  if (soonest !== null) {
    return {
      assessmentPath: soonest.path,
      due: soonest.due ?? null,
      daysUntil: soonestDays,
      type: soonest.type ?? null,
      format: assessmentFormatOf(soonest.type),
    };
  }

  // Nothing with a readable future date. Name what the top row is aimed at,
  // with an explicit null countdown — see this function's doc.
  const top = rows.find((row) => row.targetAssessmentPath !== null);
  if (top === undefined || top.targetAssessmentPath === null) return null;
  const record = byPath.get(top.targetAssessmentPath);
  return {
    assessmentPath: top.targetAssessmentPath,
    due: record?.due ?? null,
    daysUntil: daysUntilDue(asOf, record?.due),
    type: record?.type ?? null,
    // The gap row's own reading, verbatim — this branch has no record to
    // resolve a format from, and the row already resolved one.
    format: top.assessmentFormat,
  };
}

/**
 * Instrument types that satisfy an `AssessmentFormat`.
 *
 * Reads the one mapping (`../assessment/first-kind.ts`, F4.8 as amended by `[D-550]`): recall-style
 * prefers `'mcq'`; written and practical prefer the question-and-answer card (`'qa'`), the same
 * kind the primary-kind producer asks for, so the item she is shown is the kind her course
 * generated first. `'unknown'` (no assessment at all) expresses no preference. This changes only
 * which of a concept's already-built instruments wins a same-day slot (F2.17); it adds or removes
 * no item from the session mix (`[D-187]`).
 */
function typesMatching(format: AssessmentFormat): readonly SchedulableInstrumentType[] {
  return format === 'unknown' ? [] : [firstKindForFormatClass(format)];
}

/**
 * One row's instruments in fill order: the ones format preference may no
 * longer defer first (`[D-240]` item 2), then the preferred format, then the
 * enumeration's own order. A stable partition, not a sort — the vault order
 * `enumerateVaultInstruments` guarantees survives inside every part.
 *
 * ## `[D-240]` item 2 (`ol-egov.130`), `ol-2zfj.71` [SESS-7]
 *
 * This is the study-session composer's analogue of `../queue/compose.ts`'s
 * `dedupeRank`: the fill takes one instrument per row per pass, so whichever
 * instrument this function puts first is the one that concept is practised
 * with in a session that has room for only one — a de-facto per-concept
 * dedupe with format preference on top, which is exactly the arbitration
 * F2.17 governs. Before [SESS-7] it applied preference unbounded, so a
 * concept's recall card could be deferred for ever while its MCQ was served
 * every session; the pre-flight found that on a real course, and readiness
 * (C5.6, recall-tier only) stayed at zero while the mastery label climbed.
 *
 * **The rule is not restated here.** `recallOutranksFormatPreference`
 * (`../scheduler/serving.ts`) is the one implementation, shared with the
 * queue composer — see that module's doc for the bound, the never-reviewed
 * case, and why one rule may not have two homes (C5.7's principle, applied to
 * serving).
 *
 * `'preference-off'` returns the records untouched, which is what "as if no
 * preference were supplied" means on this path — the same thing an
 * `'unknown'` format has always done.
 *
 * ## `[SESS-8.9]` (`ol-egov.132.9`) — `recallOverrodePreferenceIds`
 *
 * The `[D-240]` item 5 reason surface (`[SESS-6]`) names *why* an item won
 * its slot, and `../queue/compose.ts`'s `dedupeReasonFor` derives that from
 * which type actually lost the slot to the winner — never from re-running
 * the override. This function is the one place on this path that KNOWS
 * that, at the moment it partitions: an id lands in `undeferrable` only when
 * the override fired, and it only actually beat something when `first` is
 * non-empty (a preference-matched instrument existed for this row to lose
 * its slot to). So `recallOverrodePreferenceIds` is exactly
 * `undeferrable`'s ids, returned ONLY when `first.length > 0` — the same
 * "no real competitor, no reason" case `dedupeReasonFor` states as
 * `beatenTypes.size === 0`. The caller (`buildStudySession`'s fill) attaches
 * `'recall-overdue'` to a chosen item's {@link StudySessionItem.dedupeReason}
 * iff its id is in this set — one more read, never a second decision.
 */
function orderedForFormat(
  records: readonly VaultInstrumentRecord[],
  format: AssessmentFormat,
  servingPolicy: ServingPolicy,
  schedulerStates: ReadonlyMap<string, SchedulerState> | undefined,
  arrivalDay: CalendarDay | null,
  now: Date,
): { records: readonly VaultInstrumentRecord[]; recallOverrodePreferenceIds: ReadonlySet<string> } {
  const none = { records, recallOverrodePreferenceIds: new Set<string>() };
  if (servingPolicy === 'preference-off') return none;
  const preferred = typesMatching(format);
  if (preferred.length === 0) return none;
  const undeferrable: VaultInstrumentRecord[] = [];
  const first: VaultInstrumentRecord[] = [];
  const rest: VaultInstrumentRecord[] = [];
  for (const record of records) {
    if (
      recallOutranksFormatPreference(
        {
          instrumentType: record.instrumentType,
          state: schedulerStates?.get(record.instrumentId) ?? null,
          arrivalDay,
        },
        now,
        servingPolicy,
        preferred.length > 0,
      )
    ) {
      undeferrable.push(record);
    } else if (preferred.includes(record.instrumentType)) first.push(record);
    else rest.push(record);
  }
  return {
    records: [...undeferrable, ...first, ...rest],
    recallOverrodePreferenceIds:
      first.length > 0
        ? new Set(undeferrable.map((record) => record.instrumentId))
        : new Set<string>(),
  };
}

function formatMatchOf(
  instrumentType: SchedulableInstrumentType,
  format: AssessmentFormat,
): SessionFormatMatch {
  const preferred = typesMatching(format);
  if (preferred.length === 0) return 'no-preference';
  return preferred.includes(instrumentType) ? 'preferred-format' : 'other-format';
}

/**
 * Build a time-bounded study session from the gap view.
 *
 * Pure: same inputs, same session, always. Throws on a budget that is not a
 * positive finite number of minutes, on an `asOf` that is not a calendar
 * day, and — under the default order — on `rows` spanning more than one
 * course (XCRS-1, `ol-dq1c`; see {@link assertSingleCourseUnderDefaultOrder})
 * — all three are caller errors that would otherwise produce a confidently
 * wrong session, which is the failure mode this whole surface is built to
 * avoid. Everything else that can go missing (no rows, no instruments, no
 * assessments, no history) is an ordinary state with an honest answer.
 */
export function buildStudySession(input: BuildStudySessionInput): StudySessionModel {
  return buildStudySessionWithDeferrals(input).model;
}

/**
 * `[D-720]`: one instrument F2.17's per-concept cap held back. Its row won the concept's one slot
 * outside the final week, so the fill offered the row nothing further, and the finished session
 * does not contain this instrument. `conceptKey` is the row that held it back, the key the fill
 * walked it under.
 */
export interface ConceptCapDeferral {
  readonly instrumentId: string;
  readonly conceptKey: string;
}

/**
 * {@link buildStudySession}'s fill, returning beside the model what F2.17's cap held back
 * (`[D-720]`, `ol-egov.141.89.116.73`). The model is exactly the one {@link buildStudySession}
 * returns; the deferrals are kept off it so that no surface reading the model changes. The
 * composer (`./compose.ts`'s `buildComposedStudySession`) carries them into its account's
 * instrument grain with their reason; nothing else reads them.
 *
 * Listed in fill order, each instrument once, under the first row that held it back. Read after
 * the last pass, so an instrument another row went on to serve is never listed. A row inside its
 * course's final week is not capped and lists nothing; an instrument held back by `[D-583]`
 * (answered today) never reached a row's walk and is not listed either.
 */
export function buildStudySessionWithDeferrals(input: BuildStudySessionInput): {
  readonly model: StudySessionModel;
  readonly conceptCapDeferrals: readonly ConceptCapDeferral[];
} {
  const { rows, instruments, budgetMinutes, durations, asOf } = input;
  const order = input.order ?? 'gapScore';

  if (!Number.isFinite(budgetMinutes) || budgetMinutes <= 0) {
    throw new Error(
      `buildStudySession: budgetMinutes must be a finite number greater than 0, got ${budgetMinutes}`,
    );
  }
  if (!isCalendarDay(asOf)) {
    throw new Error(
      `buildStudySession: asOf must be a YYYY-MM-DD day, got ${JSON.stringify(asOf)}`,
    );
  }
  if (order === 'gapScore') {
    assertSingleCourseUnderDefaultOrder(rows);
  }

  const ordered = fillOrder(rows, input.focusConceptName, order);
  const nextAssessment = nextAssessmentOf(ordered, input.assessments, asOf);
  const formatPreference: AssessmentFormat = nextAssessment?.format ?? 'unknown';
  // `[D-240]` item 2 (`ol-2zfj.71` [SESS-7]): same default as `composeQueue`'s,
  // so the two composers apply the same rule unless a caller (the harness's
  // three-arm sweep) selects otherwise. `asOfInstant` is the session's own day
  // as an instant — this module is handed a calendar day, and the shared rule
  // measures in `dates.ts`'s UTC-normalised whole days, so the two meet at UTC
  // midnight of `asOf` and no time-of-day enters the answer.
  const servingPolicy: ServingPolicy = input.servingPolicy ?? 'interval-bound';
  const asOfInstant = new Date(`${asOf}T00:00:00.000Z`);
  const budgetSeconds = budgetMinutes * SECONDS_PER_MINUTE;

  // F2.14a (`[D-126]`): priced here, never selected — see the module doc's
  // "Accepted explain-back" section and `./explain-back.js`. Their total
  // comes out of the declared target before the candidate fill below runs,
  // so the fill sees however much of the budget genuinely remains.
  const explainBackItems = priceAcceptedExplainBacks(input.acceptedExplainBacks ?? [], durations);
  const explainBackSeconds = totalExplainBackSeconds(explainBackItems);
  const candidateBudgetSeconds = Math.max(0, budgetSeconds - explainBackSeconds);

  // [SESS-9]: the allocation's course seconds, scaled by whatever share of
  // the declared target the candidate fill actually has left after F2.14a
  // above — the same netting the session bound already gets, applied to the
  // per-course bounds so the two are denominated in the same seconds.
  const courseBudgetSeconds: ReadonlyMap<string, number> | null =
    input.courseBudgetSeconds === undefined
      ? null
      : new Map(
          [...input.courseBudgetSeconds].map(([course, seconds]) => [
            course,
            budgetSeconds > 0 ? seconds * (candidateBudgetSeconds / budgetSeconds) : 0,
          ]),
        );

  // F2.17's final week, resolved once per course rather than once per row —
  // `courseNextAssessmentDays` is a plain scan of `input.assessments`, and
  // every row in a course shares the same answer. `[HARD-2b]`'s fix: this is
  // the seam that never existed on this path before, computed here rather
  // than left to a caller that (per the queue path's own history) never
  // passes it.
  const finalWeekByCourse = new Map<string, boolean>();
  function isFinalWeekForCourse(course: string): boolean {
    const cached = finalWeekByCourse.get(course);
    if (cached !== undefined) return cached;
    const finalWeek = isWithinFinalWeek(courseNextAssessmentDays(course, input.assessments, asOf));
    finalWeekByCourse.set(course, finalWeek);
    return finalWeek;
  }

  // F2.17/F4.8's format preference, resolved once per course rather than
  // once for the whole session (`ol-v7r5.42` [COMP-1]). Reuses
  // `nextAssessmentOf` itself, scoped to one course's own rows: the "soonest
  // by date, never one already behind her" rule and its no-future-assessment
  // fallback (that course's own top-ranked row) stay byte-identical to the
  // session-level computation above — only the set of rows/assessments
  // considered narrows to one course. Before this, every course's block
  // shared `formatPreference` below (the single soonest assessment across
  // EVERY course this session covers), so a course whose own nearest
  // assessment is an essay was served MCQ-first whenever some other course in
  // the same session had a quiz sooner — the defect this bead fixes. The
  // session-level `formatPreference`/`nextAssessment` (returned below) are
  // untouched: they still answer "what does she meet next, across this whole
  // session" (F4.7's countdown), a different question from "which format does
  // THIS course's own block prefer" (F4.8's matching, answered per course
  // here).
  const formatPreferenceByCourse = new Map<string, AssessmentFormat>();
  function formatPreferenceForCourse(course: string): AssessmentFormat {
    const cached = formatPreferenceByCourse.get(course);
    if (cached !== undefined) return cached;
    const courseRows = ordered.filter((row) => row.course === course);
    const preference = nextAssessmentOf(courseRows, input.assessments, asOf)?.format ?? 'unknown';
    formatPreferenceByCourse.set(course, preference);
    return preference;
  }

  // Per row: its instruments in fill order, and how far the fill has walked
  // that list. Built once so the passes below are a walk rather than a
  // repeated lookup.
  const queues = ordered.map((row) => {
    // `row.conceptKey`, not `row.conceptName` (`ol-63e1`) — `instruments`
    // indexes `VaultInstrumentRecord.conceptIds`, which `session/enumerate.ts`
    // now mints as the opaque key; a display-name lookup here would silently
    // find nothing for every row.
    const rowFormatPreference = formatPreferenceForCourse(row.course);
    const { records, recallOverrodePreferenceIds } = orderedForFormat(
      instruments.instrumentsFor(row.conceptKey),
      rowFormatPreference,
      servingPolicy,
      input.schedulerStates,
      input.arrivalDays?.get(row.conceptKey) ?? null,
      asOfInstant,
    );
    // `[D-583]`: an instrument answered today is not served again today. The caller passes the set
    // only while another instrument can be served; otherwise it is omitted and nothing is held back.
    const answeredToday = input.answeredTodayInstrumentIds;
    return {
      row,
      records:
        answeredToday === undefined
          ? records
          : records.filter((record) => !answeredToday.has(record.instrumentId)),
      /** `[SESS-8.9]` — ids `orderedForFormat` placed ahead of format preference with a real competitor to beat. See {@link StudySessionItem.dedupeReason}. */
      recallOverrodePreferenceIds,
      /** This row's own course's format preference (`ol-v7r5.42`) — what {@link orderedForFormat} above actually used, and what {@link formatMatchOf} below must use too, so an item's `formatMatch` never disagrees with the order it was actually selected in. */
      formatPreference: rowFormatPreference,
      at: 0,
      chose: false,
      /** Set when a row still had instruments left that the remaining budget could not take. */
      blockedByBudget: false,
      /** F2.17's final-week relaxation (`[HARD-2b]`) — see the module doc. */
      finalWeek: isFinalWeekForCourse(row.course),
    };
  });

  const chosenInstrumentIds = new Set<string>();
  const items: StudySessionItem[] = [];
  let candidatePlannedSeconds = 0;
  /** Seconds this fill has already committed to each course — the quantity the share pass bounds. */
  const spentByCourse = new Map<string, number>();

  /**
   * One fill, run to exhaustion. `courseCapSeconds` is [SESS-9]'s share pass:
   * a course may be offered nothing further once it has reached its own
   * allocated seconds, so no course spends past its share while another
   * course with a share and servable rows is still empty. `null` is the
   * cross-course pass — the flat walk this fill always was, bounded only by
   * the session's own target.
   *
   * `markBlocked` is set only on the LAST pass to run: a row the share pass
   * could not afford is not "did not fit" if the cross-course pass then
   * serves it, and `leftOut` must describe the finished session rather than
   * an intermediate state of it.
   */
  function runFill(
    courseCapSeconds: ReadonlyMap<string, number> | null,
    markBlocked: boolean,
  ): void {
    for (;;) {
      let addedThisPass = false;
      for (const queue of queues) {
        // F2.17's per-concept cap, made explicit (`[HARD-2b]`): a row that
        // already won this session's one slot for its concept takes no more of
        // them, unless the final-week relaxation lifted the cap for its
        // course. Checked before anything else in the pass, so a capped row
        // can never be marked budget-blocked either.
        if (queue.chose && !queue.finalWeek) continue;
        let taken = false;
        let sawUnaffordable = false;
        // Walk from where this row left off. Instruments already in the session
        // (chosen for a higher-ranked concept the same note names) are consumed
        // silently — F2.17's dedupe, over the concept SET, applied to a session
        // instead of a queue.
        while (queue.at < queue.records.length) {
          const record = queue.records[queue.at];
          if (record === undefined) break;
          if (chosenInstrumentIds.has(record.instrumentId)) {
            queue.at += 1;
            continue;
          }
          // `[D-091]` (component register §3.7): the budget is a declared
          // target, never a cap, and she is "always free to outrun" it. Once
          // the running total has REACHED the target nothing further is taken;
          // until then, the next instrument is taken regardless of its own
          // length, so the fill rounds up to the item that crosses the line
          // rather than refusing it (`ol-zji3` [BUD-1]). Measured against
          // `candidateBudgetSeconds`, not `budgetSeconds` — F2.14a already
          // spent `explainBackSeconds` of the declared target before this loop
          // started.
          if (candidatePlannedSeconds >= candidateBudgetSeconds) {
            // Do NOT advance `at`: this instrument is still a candidate if a
            // later pass has room, and skipping past it would drop it silently.
            sawUnaffordable = true;
            break;
          }
          const sizeBand = queue.row.conceptSize?.band ?? 'fine';
          const seconds = Math.round(
            durations.secondsFor(record.instrumentType) * CONCEPT_SIZE_SECONDS_MULTIPLIER[sizeBand],
          );
          // [SESS-9] (`ol-2zfj.77`, C5.5/C5.6): this course's own allocated
          // seconds, on the share pass. It does NOT read like the session
          // target above, and the difference is deliberate: the session target
          // is hers to outrun (`[D-091]`), while a course's share is what the
          // OTHER courses are owed, so an item that would take a course past
          // its share waits for the cross-course pass rather than rounding up
          // into someone else's seconds.
          //
          // One exception, and it is C5.6's own argument: a course's FIRST item
          // is always affordable. A share that cannot fund a single instrument
          // — a small share against a long recall card — would otherwise serve
          // that course nothing at all, which is the failure this pass exists
          // to end, not a fairness it enforces ("a floor whose window total
          // cannot fund one real retrieval session is not a floor, it is an
          // ornament"). `undefined` for a course the allocation does not name
          // is no bound at all, the same no-signal posture every optional input
          // on this path takes.
          if (courseCapSeconds !== null) {
            const cap = courseCapSeconds.get(queue.row.course);
            const alreadySpent = spentByCourse.get(queue.row.course) ?? 0;
            if (cap !== undefined && alreadySpent > 0 && alreadySpent + seconds > cap) {
              sawUnaffordable = true;
              break;
            }
          }
          queue.at += 1;
          chosenInstrumentIds.add(record.instrumentId);
          candidatePlannedSeconds += seconds;
          spentByCourse.set(queue.row.course, (spentByCourse.get(queue.row.course) ?? 0) + seconds);
          // Row 3.9's chooser ([SUPP-2]): computed only when a caller supplied
          // history to compute it from, and only for a tier the ladder scores
          // at all — see `supportLadderTierFor` and `SupportLevelHistoryLookup`.
          const supportTier = supportLadderTierFor(record.instrumentType);
          const supportLevel: SupportLevelPresentation | undefined =
            supportTier === null || input.supportHistory === undefined
              ? undefined
              : chooseSupportLevel(
                  input.supportHistory.outcomesFor(queue.row.conceptKey, supportTier),
                  input.supportSelfAssessment ?? null,
                );
          // SESS-2 (F6.7, `ol-y237`): threaded through verbatim, never
          // re-derived — see `StudySessionItem.obligationClass`'s doc.
          const obligationClass = input.obligationClasses?.get(queue.row.conceptKey);
          // `[SESS-8.9]` (`ol-egov.132.9`): a read of the set `orderedForFormat`
          // already decided this row's fill order from — never a second call
          // to `recallOutranksFormatPreference` — see `StudySessionItem.dedupeReason`'s doc.
          const dedupeReason: QueueItemReason | undefined = queue.recallOverrodePreferenceIds.has(
            record.instrumentId,
          )
            ? 'recall-overdue'
            : undefined;
          // `ol-3ux7.5.57.14.53`: `oracle.rank.v1`'s one-clause reasoning,
          // threaded through verbatim from the caller's own lookup — never
          // `queue.row.reasoning` (the deterministic core's own, STY-2-banned
          // from display). See `StudySessionItem.rankedReason`'s doc.
          const rankedReason = input.rankedReasons?.get(queue.row.conceptKey);
          items.push({
            position: items.length + 1,
            instrumentId: record.instrumentId,
            instrumentType: record.instrumentType,
            notePath: record.notePath,
            noteTitle: record.noteTitle,
            conceptName: queue.row.conceptName,
            conceptKey: queue.row.conceptKey,
            course: queue.row.course,
            gapClass: queue.row.gapClass,
            gapRank: queue.row.rank,
            gapScore: queue.row.gapScore,
            estimatedSeconds: seconds,
            durationSource: durations.sourceFor(record.instrumentType),
            formatMatch: formatMatchOf(record.instrumentType, queue.formatPreference),
            ...(supportLevel !== undefined ? { supportLevel } : {}),
            ...(obligationClass !== undefined ? { obligationClass } : {}),
            ...(dedupeReason !== undefined ? { dedupeReason } : {}),
            ...(rankedReason !== undefined ? { rankedReason } : {}),
          });
          queue.chose = true;
          taken = true;
          break;
        }
        if (taken) addedThisPass = true;
        else if (sawUnaffordable && markBlocked) queue.blockedByBudget = true;
      }
      if (!addedThisPass) break;
    }
  }

  // [SESS-9]: the share pass first — C5.5's "fills each course's seconds from
  // that course's own ranking" — and then, while seconds are left over,
  // C5.5's own redistribution rule: "a dry queue redistributes its remaining
  // seconds under the same plan's shares". Each round widens every course's
  // bound by its share of what is still unspent, so a course that could not
  // use its seconds funds the others in proportion to their shares rather
  // than in the order the blocks happen to sit. The final, unbounded pass is
  // what keeps `[D-091]`'s "target, never a cap" true of the session as a
  // whole. Honouring the share therefore costs the session no time.
  //
  // With no allocation supplied there is only that last pass, which is
  // byte-identical to this fill before [SESS-9].
  if (courseBudgetSeconds !== null) {
    let caps = courseBudgetSeconds;
    const shareTotal = [...courseBudgetSeconds.values()].reduce((n, v) => n + v, 0);
    // Bounded because every round either adds seconds or stops; the count is
    // a guard against a pathological input, never a tuning knob.
    for (let round = 0; round < MAX_SHARE_REDISTRIBUTION_ROUNDS; round += 1) {
      const spentBefore = candidatePlannedSeconds;
      runFill(caps, false);
      if (candidatePlannedSeconds === spentBefore && round > 0) break;
      const remaining = candidateBudgetSeconds - candidatePlannedSeconds;
      if (remaining <= 0 || shareTotal <= 0) break;
      caps = new Map(
        [...courseBudgetSeconds].map(([course, seconds]) => [
          course,
          (spentByCourse.get(course) ?? 0) + remaining * (seconds / shareTotal),
        ]),
      );
    }
  }
  runFill(null, true);

  // F2.18 (`ol-egov.132.10` [SESS-10]): selection above is finished and
  // unchanged from here — every item, its course, and the set served are
  // fixed. What is NOT yet right is ORDER: the share pass and its
  // redistribution rounds (`[SESS-9]`), and F2.17's final-week relaxation
  // (`[HARD-2b]`) funding a row's SECOND instrument only once a later pass
  // reaches it again, each run a further pass over the same `queues`, so a
  // course (or, inside one course, a single concept fed across two passes)
  // has its items scattered at each pass's boundary — served order reads
  // A B C A B C A C A ... rather than staying in the one contiguous block
  // per course F2.18 requires.
  //
  // The fix moves items across a course boundary, never within one. Group
  // the finished `items` by `course`, stably: each course keeps every one of
  // its items in the exact relative order this fill already selected them
  // in — the same pass-by-pass interleave across that course's own concepts
  // F2.19 already produced (and, on the composed path, `composeSessionRows`
  // (`./compose.ts`) already fed this fill a row order encoding that
  // grouping) — and blocks are ordered by whichever course this fill
  // happened to serve first, i.e. "blocks in the order the first fill
  // produced". Nothing here re-derives F2.18/F2.19's grouping judgement; it
  // only stops one course's block from being interrupted by another's.
  // `position` is the only field that changes on any item.
  const courseOrder: string[] = [];
  for (const item of items) {
    if (!courseOrder.includes(item.course)) courseOrder.push(item.course);
  }
  const servedOrder = [...items]
    .sort((a, b) => courseOrder.indexOf(a.course) - courseOrder.indexOf(b.course))
    .map((item, index) => ({ ...item, position: index + 1 }));
  items.length = 0;
  items.push(...servedOrder);

  const leftOut: StudySessionOmission[] = [];
  let leftOutInstrumentCount = 0;
  for (const queue of queues) {
    const unchosen = queue.records.filter(
      (record) => !chosenInstrumentIds.has(record.instrumentId),
    ).length;
    leftOutInstrumentCount += unchosen;
    if (queue.chose) continue;
    const reason: StudySessionOmissionReason =
      queue.records.length === 0
        ? 'no-instruments'
        : queue.blockedByBudget || unchosen > 0
          ? 'did-not-fit'
          : 'already-in-session';
    leftOut.push({
      conceptName: queue.row.conceptName,
      course: queue.row.course,
      gapClass: queue.row.gapClass,
      gapRank: queue.row.rank,
      reason,
    });
  }

  // `[D-720]`: what F2.17's cap held back — see `buildStudySessionWithDeferrals`'s doc. A row the
  // cap closed (it won its slot, outside the final week) was skipped by every later pass before
  // anything else was read, so each of its instruments the session does not contain was held back
  // by the cap and by nothing else.
  const conceptCapDeferrals: ConceptCapDeferral[] = [];
  const deferredIds = new Set<string>();
  for (const queue of queues) {
    if (!queue.chose || queue.finalWeek) continue;
    for (const record of queue.records) {
      if (chosenInstrumentIds.has(record.instrumentId) || deferredIds.has(record.instrumentId)) {
        continue;
      }
      deferredIds.add(record.instrumentId);
      conceptCapDeferrals.push({
        instrumentId: record.instrumentId,
        conceptKey: queue.row.conceptKey,
      });
    }
  }

  return {
    model: {
      asOf,
      budgetMinutes,
      budgetSeconds,
      plannedSeconds: candidatePlannedSeconds + explainBackSeconds,
      items,
      explainBackItems,
      leftOut,
      leftOutInstrumentCount,
      consideredRowCount: ordered.length,
      formatPreference,
      nextAssessment,
      durationBasis: combinedDurationBasis(durations.basis, durations, explainBackItems),
      focusConcept: input.focusConceptName ?? null,
    },
    conceptCapDeferrals,
  };
}

/**
 * Folds the accepted explain-back's own source into the candidate basis
 * (see {@link StudySessionModel.durationBasis}'s doc). Returns
 * `candidateBasis` untouched when no explain-back was accepted this session
 * — its estimate source is not a fact about "the times above" when nothing
 * priced by it appears there.
 */
function combinedDurationBasis(
  candidateBasis: DurationModelBasis,
  durations: DurationModel,
  explainBackItems: readonly ComposedExplainBackItem[],
): DurationModelBasis {
  if (explainBackItems.length === 0) return candidateBasis;
  const explainBackSource = durations.sourceFor('explain-back');
  if (candidateBasis === 'mixed') return 'mixed';
  return candidateBasis === explainBackSource ? candidateBasis : 'mixed';
}
