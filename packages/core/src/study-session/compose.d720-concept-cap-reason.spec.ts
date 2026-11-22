/**
 * `[D-720]` (`ol-egov.141.89.116.72`, ruled 2026-11-22; task `ol-egov.141.89.116.73`): when F2.17's
 * one-instrument-per-concept cap holds an instrument back, the composer gives that its own reason,
 * at its account's instrument grain, as `'concept-already-in-session'`. Scenarios:
 * `features/F2-review.md`, "F2.17 / [D-720]" (olea-service).
 *
 * A dedicated file, not an addition to `compose.spec.ts`, which other lanes co-own. Fixture
 * helpers are copied from `compose.d583-same-day.spec.ts`, not imported.
 *
 * INV-3: every concept, course, path and id below is coined for this test file.
 */

import { describe, expect, it } from 'vitest';
import type { AssessmentRecord } from '../assessment/types.js';
import type { GapClass, GapRow } from '../gap/build.js';
import type { AssessmentFormat } from '../gap/readiness.js';
import type { ReplayResult } from '../session/replay.js';
import type { QaInstrumentRecord } from '../session/types.js';
import type { VaultPath } from '../vault/types.js';
import { buildStudySession } from './build.js';
import {
  type BuildComposedStudySessionInput,
  buildComposedStudySession,
  extendComposedStudySessionWithAccount,
} from './compose.js';
import {
  buildCompositionRecord,
  mintOpaqueCompositionId,
  parseCompositionRecord,
  serializeCompositionRecord,
} from './composition-record.js';
import type { DurationModel } from './duration.js';
import { buildConceptInstrumentIndex } from './instrument-index.js';
import { SET_ASIDE_INSTRUMENT_REASONS, type SetAsideInstrument } from './types.js';

const AS_OF = '2026-09-14';
const REASON = 'concept-already-in-session';

function row(conceptKey: string, gapScore: number, rank: number): GapRow {
  return {
    conceptName: conceptKey,
    conceptKey,
    course: 'CRS101',
    gapClass: 'mastery-gap' as GapClass,
    rank,
    oracleRank: rank,
    priorityScore: gapScore,
    gapScore,
    readiness: {
      assessmentFormat: 'unknown' as AssessmentFormat,
      recognitionEvidence: false,
      recognitionOnly: false,
      applied: false,
      weight: 1,
    },
    masteryState: 'seed',
    targetAssessmentPath: null,
    assessmentFormat: 'unknown' as AssessmentFormat,
    citations: [],
    distinctSourceCount: 1,
    reasoning: 'Because the evidence says so.',
    notePaths: [],
    instrumentCount: 1,
    affordances: ['open-concept', 'build-session'],
  };
}

function qa(instrumentId: string, conceptIds: readonly string[]): QaInstrumentRecord {
  return {
    instrumentId,
    instrumentType: 'qa',
    conceptIds,
    courses: ['CRS101'],
    notePath: `synthetic/${instrumentId}.md` as VaultPath,
    noteTitle: instrumentId,
    noteUid: null,
    blockId: null,
    heading: null,
    ordinal: 1,
    card: {
      type: 'qa',
      style: 'single-line',
      front: 'Front?',
      back: 'Back.',
      reversed: false,
      raw: 'Front?::Back.',
      span: { start: 0, end: 13 },
      blockId: null,
      foreignScheduling: null,
    },
  };
}

function flatDurations(seconds: number): DurationModel {
  const estimates = (['qa', 'cloze', 'mcq'] as const).map((instrumentType) => ({
    instrumentType,
    seconds,
    source: 'assumed' as const,
    sampleCount: 0,
  }));
  return {
    estimates,
    basis: 'assumed',
    totalSampleCount: 0,
    secondsFor: () => seconds,
    sourceFor: () => 'assumed',
  };
}

function emptyReplay(): ReplayResult {
  return { states: new Map(), replayedCount: 0, skippedCount: 0 };
}

function quiz(due: string): AssessmentRecord {
  return {
    path: 'synthetic/quiz-1.md' as VaultPath,
    course: 'CRS101',
    type: 'Quiz',
    weight: 5,
    weightRaw: '5',
    due,
    status: 'upcoming',
  };
}

/** One concept with two instruments, budget for both, no assessment to open a final week. */
function twoOnOne(
  extra: Partial<BuildComposedStudySessionInput> = {},
): BuildComposedStudySessionInput {
  return {
    rows: [row('concept-a', 9, 1)],
    instruments: buildConceptInstrumentIndex([qa('a1', ['concept-a']), qa('a2', ['concept-a'])]),
    replay: emptyReplay(),
    durations: flatDurations(60),
    asOf: AS_OF,
    budgetMinutes: 20,
    ...extra,
  };
}

const ids = (items: readonly { readonly instrumentId: string }[]) =>
  items.map((i) => i.instrumentId);

const capped = (entries: readonly SetAsideInstrument[] | undefined) =>
  (entries ?? []).filter((entry) => entry.reason === REASON);

describe('[D-720] an instrument the per-concept cap holds back is set aside with its own reason', () => {
  it('names the held-back instrument under its concept, with the reason concept-already-in-session', () => {
    const session = buildComposedStudySession(twoOnOne());
    expect(ids(session.model.items)).toEqual(['a1']);
    expect(session.setAside?.instruments).toEqual([
      { instrumentId: 'a2', conceptKey: 'concept-a', reason: REASON },
    ]);
    // The concept is in the session, so it is in no concept-grain list.
    expect(session.setAside?.concepts).toEqual([]);
  });

  it('is a recorded value: the composition record keeps it and its strict reader accepts it', () => {
    expect(SET_ASIDE_INSTRUMENT_REASONS).toContain(REASON);
    const session = buildComposedStudySession(twoOnOne());
    const record = buildCompositionRecord(session, {
      compositionId: mintOpaqueCompositionId(() => 'nonce-d720'),
      composedAt: '2026-09-14T09:00:00.000-04:00',
      planVersion: null,
      reentry: false,
    });
    expect(record.setAside.instruments).toEqual([
      { instrumentId: 'a2', conceptKey: 'concept-a', reason: REASON },
    ]);
    const parsed = parseCompositionRecord(JSON.parse(serializeCompositionRecord(record)));
    expect(parsed).not.toBeNull();
    expect(parsed?.setAside.instruments).toEqual(record.setAside.instruments);
  });

  it('inside the final week the cap lifts, so both are served and nothing carries the reason', () => {
    // AS_OF is 2026-09-14; 2026-09-21 is seven days out, the boundary, inclusive.
    const session = buildComposedStudySession(twoOnOne({ assessments: [quiz('2026-09-21')] }));
    expect(ids(session.model.items)).toEqual(['a1', 'a2']);
    expect(capped(session.setAside?.instruments)).toEqual([]);
  });

  it('the cap holds eight days out, and the reason with it', () => {
    const session = buildComposedStudySession(twoOnOne({ assessments: [quiz('2026-09-22')] }));
    expect(ids(session.model.items)).toEqual(['a1']);
    expect(capped(session.setAside?.instruments)).toEqual([
      { instrumentId: 'a2', conceptKey: 'concept-a', reason: REASON },
    ]);
  });

  it('never lists an instrument in the session, and lists a held-back one once, under the first concept that held it', () => {
    // s1 practises both concepts and is served for concept-a; concept-b is served through b1. x
    // practises both and is held back by both caps: it is listed once, under concept-a, which the
    // fill reached first.
    const session = buildComposedStudySession({
      rows: [row('concept-a', 9, 1), row('concept-b', 8, 2)],
      instruments: buildConceptInstrumentIndex([
        qa('s1', ['concept-a', 'concept-b']),
        qa('b1', ['concept-b']),
        qa('x', ['concept-a', 'concept-b']),
      ]),
      replay: emptyReplay(),
      durations: flatDurations(60),
      asOf: AS_OF,
      budgetMinutes: 20,
    });
    expect(ids(session.model.items)).toEqual(['s1', 'b1']);
    expect(session.setAside?.instruments).toEqual([
      { instrumentId: 'x', conceptKey: 'concept-a', reason: REASON },
    ]);
  });

  it('a withheld instrument keeps its own reason, never the cap’s', () => {
    const session = buildComposedStudySession({
      ...twoOnOne(),
      instruments: buildConceptInstrumentIndex([
        qa('a1', ['concept-a']),
        qa('a2', ['concept-a']),
        qa('a3', ['concept-a']),
      ]),
      citationFreshness: new Map([['a1', 'stale']]),
    });
    expect(ids(session.model.items)).toEqual(['a2']);
    // The fill's own set-asides first, then the selection's — the order the concept grain keeps.
    expect(session.setAside?.instruments).toEqual([
      { instrumentId: 'a3', conceptKey: 'concept-a', reason: REASON },
      { instrumentId: 'a1', conceptKey: 'concept-a', reason: 'cited-passage-changed' },
    ]);
  });

  it('travels through an extension, less whatever the extension serves', () => {
    const input: BuildComposedStudySessionInput = {
      rows: [row('concept-a', 9, 1), row('concept-b', 8, 2)],
      instruments: buildConceptInstrumentIndex([
        qa('a1', ['concept-a']),
        qa('a2', ['concept-a']),
        qa('b1', ['concept-b']),
      ]),
      replay: emptyReplay(),
      durations: flatDurations(60),
      asOf: AS_OF,
      budgetMinutes: 1,
    };
    const previous = buildComposedStudySession(input);
    expect(ids(previous.model.items)).toEqual(['a1']);
    expect(capped(previous.setAside?.instruments)).toEqual([
      { instrumentId: 'a2', conceptKey: 'concept-a', reason: REASON },
    ]);

    const extended = extendComposedStudySessionWithAccount(
      { ...input, budgetMinutes: 10 },
      previous,
    );
    expect(ids(extended.model.items)).toEqual(['a1', 'b1']);
    expect(extended.setAside?.instruments).toEqual([
      { instrumentId: 'a2', conceptKey: 'concept-a', reason: REASON },
    ]);
    const served = new Set(ids(extended.model.items));
    expect((extended.setAside?.instruments ?? []).some((e) => served.has(e.instrumentId))).toBe(
      false,
    );
  });

  it('leaves the plain study-session model unchanged: no new field, the same omissions', () => {
    const input = twoOnOne();
    const plain = buildStudySession(input);
    const composed = buildComposedStudySession(input);
    const MODEL_KEYS = [
      'asOf',
      'budgetMinutes',
      'budgetSeconds',
      'consideredRowCount',
      'durationBasis',
      'explainBackItems',
      'focusConcept',
      'formatPreference',
      'items',
      'leftOut',
      'leftOutInstrumentCount',
      'nextAssessment',
      'plannedSeconds',
    ];
    expect(Object.keys(plain).sort()).toEqual(MODEL_KEYS);
    expect(Object.keys(composed.model).sort()).toEqual(MODEL_KEYS);
    expect(ids(plain.items)).toEqual(['a1']);
    expect(plain.leftOut).toEqual([]);
    expect(plain.leftOutInstrumentCount).toBe(1);
    expect(composed.model.leftOut).toEqual(plain.leftOut);
  });
});
