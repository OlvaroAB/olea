/**
 * `ReviewSession` behavioural coverage for F2.2, F2.4/F2.6-adjacent state
 * transitions, and F2.16's rating mapping as actually wired into a session.
 * Session-continuity-across-restarts (F2.2) and the dark-theme scenarios
 * (F2.4) stay `@manual` in `features/F2-review.md` — this file covers the
 * parts of those features that are pure state-machine logic, not the
 * cross-process or rendered-pixel parts.
 */
import { type DisputeLogRecord, mapMcqRating } from 'olea-core';
import { describe, expect, it, vi } from 'vitest';
import { StaleSourceRevisionError } from '../../src/generation/materialize-mcq.js';
import type { GradeContestPort } from '../../src/review/contest.js';
import {
  ReviewSession,
  type ReviewSessionDeps,
  WITHHELD_CHECK_FAILED_NOTICE,
  WITHHELD_PASSAGE_CHANGED_NO_ANSWER_NOTICE,
  WITHHELD_PASSAGE_CHANGED_NOTICE,
  withheldLaterNoticeText,
  withheldNoticeText,
} from '../../src/review/session.js';
import {
  clozeFixture,
  fakeDraftAcceptPort,
  fakeEditPort,
  fakeExplainBackOfferLog,
  fakeNoteExists,
  fakeReviewLog,
  fakeScheduler,
  fakeSuspendPort,
  fixedClock,
  mcqFixture,
  qaFixture,
  queueItem,
} from './fixtures.js';

function baseDeps(overrides: Partial<ReviewSessionDeps> = {}): ReviewSessionDeps {
  return {
    queue: [],
    scheduler: fakeScheduler(),
    reviewLog: fakeReviewLog(),
    suspendPort: fakeSuspendPort(),
    editPort: fakeEditPort(),
    noteExists: fakeNoteExists(),
    clock: fixedClock('2026-08-10T09:00:00Z'),
    draftAcceptPort: fakeDraftAcceptPort(),
    ...overrides,
  };
}

describe('F2.2 — nothing due', () => {
  it('an empty queue from the start is the empty state, never session-complete', async () => {
    const session = new ReviewSession(baseDeps({ queue: [], nextDueLabel: 'tomorrow at 9am' }));
    await session.start();
    expect(session.getViewModel()).toEqual({ phase: 'empty', nextDueLabel: 'tomorrow at 9am' });
  });
});

describe('F2.2 — nothing is ratable before reveal, reveal unlocks all four', () => {
  it('a fresh Q&A card starts on the front, unrevealed', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
  });

  it('rating before reveal is a no-op', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.rate('good');

    expect(session.getViewModel().phase).toBe('front');
    expect(reviewLog.calls).toHaveLength(0);
  });

  it('reveal moves to the reveal phase with all four rating previews', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    session.reveal();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('reveal');
    if (vm.phase === 'reveal') {
      expect(vm.ratingPreviews.map((p) => p.rating)).toEqual(['again', 'hard', 'good', 'easy']);
    }
  });

  it('Space again (flip-back) returns to the front before rating', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();
    session.reveal();
    session.flipBack();
    expect(session.getViewModel().phase).toBe('front');
  });
});

// `[D-240]` item 5 (`ol-egov.130`), `ol-2zfj.67` [SESS-6]: `ReviewQueueItem.dedupeReason`
// reaches the `'front'` view model verbatim, and only that phase — see
// `ReviewViewModel`'s own doc for why `'reveal'` does not carry it.
describe('front carries dedupeReason — [D-240] item 5', () => {
  it("threads 'recall-overdue' through to the front phase", async () => {
    const item = queueItem(qaFixture(), { dedupeReason: 'recall-overdue' });
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') expect(vm.dedupeReason).toBe('recall-overdue');
  });

  it('is absent (never fabricated) when the queue item carried no reason', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') {
      expect(vm.dedupeReason).toBeUndefined();
      expect(Object.hasOwn(vm, 'dedupeReason')).toBe(false);
    }
  });

  it('does not carry onto the reveal phase — asked once, never argued a second time', async () => {
    const item = queueItem(qaFixture(), { dedupeReason: 'recall-overdue' });
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();
    session.reveal();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('reveal');
    expect(Object.hasOwn(vm, 'dedupeReason')).toBe(false);
  });
});

// F2.22's per-item "why is this here" (`[D-331]`, `[D-374]`, `ol-3ux7.5.57.14.58`):
// `ReviewQueueItem.rankedReason` reaches the `'front'` view model verbatim, and
// only that phase — mirrors the `dedupeReason` coverage just above exactly.
describe('front carries rankedReason — F2.22, ol-3ux7.5.57.14.58', () => {
  it('threads a recorded reason through to the front phase', async () => {
    const item = {
      ...queueItem(qaFixture()),
      rankedReason: 'It is overdue and blocks two later concepts.',
    };
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') {
      expect(vm.rankedReason).toBe('It is overdue and blocks two later concepts.');
    }
  });

  it('is absent (never fabricated) when the queue item carried no reason', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') {
      expect(vm.rankedReason).toBeUndefined();
      expect(Object.hasOwn(vm, 'rankedReason')).toBe(false);
    }
  });

  it('does not carry onto the reveal phase — asked once, never argued a second time', async () => {
    const item = {
      ...queueItem(qaFixture()),
      rankedReason: 'It is overdue and blocks two later concepts.',
    };
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();
    session.reveal();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('reveal');
    expect(Object.hasOwn(vm, 'rankedReason')).toBe(false);
  });
});

describe('F2.2 — advancing is immediate', () => {
  it('rating an item immediately presents the next one', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'a' })),
      queueItem(qaFixture({ instrumentId: 'b' })),
    ];
    const session = new ReviewSession(baseDeps({ queue: items }));
    await session.start();
    session.reveal();

    await session.rate('good');

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') expect(vm.instrument.instrumentId).toBe('b');
  });

  it('rating the last item reaches session-complete', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();
    session.reveal();

    await session.rate('good');

    expect(session.getViewModel().phase).toBe('complete');
  });
});

describe('[D-091] ol-0r92.32 — continuing past a completed queue is never a cap', () => {
  async function completedSession(
    courseCode = 'PSYC210',
  ): Promise<{ session: ReviewSession; item: ReturnType<typeof queueItem> }> {
    const item = queueItem(qaFixture({ instrumentId: 'first', courseCode }));
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();
    session.reveal();
    await session.rate('good');
    expect(session.getViewModel().phase).toBe('complete');
    return { session, item };
  }

  it('continueWith resumes a complete session into the items it is handed, verbatim and in order', async () => {
    const { session } = await completedSession();
    const more = [
      queueItem(qaFixture({ instrumentId: 'second', courseCode: 'HIST150' })),
      queueItem(qaFixture({ instrumentId: 'third', courseCode: 'HIST150' })),
    ];

    const extended = await session.continueWith(more);

    expect(extended).toBe(true);
    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    // Never a second policy: the FIRST of what it was handed comes up next,
    // in the order the caller supplied — this class reorders nothing of its
    // own (`[D-091]` point 1, "never a second proportional policy").
    if (vm.phase === 'front') expect(vm.instrument.instrumentId).toBe('second');
  });

  it('the session it resumes into is the SAME session — counters accumulate rather than restarting at zero', async () => {
    const { session } = await completedSession('PSYC210');
    const more = [queueItem(qaFixture({ instrumentId: 'second', courseCode: 'HIST150' }))];
    await session.continueWith(more);

    session.reveal();
    await session.rate('good');

    const vm = session.getViewModel();
    expect(vm.phase).toBe('complete');
    if (vm.phase === 'complete') {
      // Both the original item and the extension's item counted toward the
      // ONE sitting's summary — a fresh, second `ReviewSession` would have
      // reported only 1 and only HIST150.
      expect(vm.summary.reviewedCount).toBe(2);
      expect(vm.summary.courseCodes).toEqual(['HIST150', 'PSYC210']);
    }
  });

  it('is a no-op when there is nothing to continue into — nothing due is the honest state, not a dead extension', async () => {
    const { session } = await completedSession();
    const extended = await session.continueWith([]);
    expect(extended).toBe(false);
    expect(session.getViewModel().phase).toBe('complete');
  });

  it('is a no-op outside the complete phase — continuing mid-card is meaningless', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    const extended = await session.continueWith([queueItem(qaFixture({ instrumentId: 'x' }))]);

    expect(extended).toBe(false);
    expect(session.getViewModel().phase).toBe('front');
  });

  it('queueSnapshot is a defensive copy of the queue as it stands, growing across continueWith', async () => {
    const { session, item } = await completedSession();
    expect(session.queueSnapshot).toEqual([item]);

    const more = [queueItem(qaFixture({ instrumentId: 'second' }))];
    await session.continueWith(more);

    const snapshot = session.queueSnapshot;
    expect(snapshot.map((q) => q.instrument.instrumentId)).toEqual(['first', 'second']);

    // Mutating the returned array does nothing to the live session.
    (snapshot as unknown as unknown[]).pop();
    expect(session.queueSnapshot).toHaveLength(2);
  });
});

describe('F2.16 — MCQ rating mapping, as wired through the session', () => {
  it('correct with no tap logs Good and never offers Easy', async () => {
    const item = queueItem(mcqFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(0); // the fixture's correct option
    await session.mcqNext();

    expect(reviewLog.calls).toHaveLength(1);
    expect(reviewLog.calls[0]?.rating).toBe('good');
    expect(reviewLog.calls[0]?.wasUnsure).toBe(false);
  });

  it('correct with "wasn\'t sure / guessed" logs Hard', async () => {
    const item = queueItem(mcqFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(0);
    session.mcqToggleGuessed();
    await session.mcqNext();

    expect(reviewLog.calls[0]?.rating).toBe('hard');
    expect(reviewLog.calls[0]?.wasUnsure).toBe(true);
  });

  it('a wrong answer logs Again regardless of the tap', async () => {
    const item = queueItem(mcqFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(1); // wrong option in the fixture
    session.mcqToggleGuessed();
    await session.mcqNext();

    expect(reviewLog.calls[0]?.rating).toBe('again');
  });

  it('the "wasn\'t sure" tap never blocks advancing — Space always advances once answered', async () => {
    const items = [
      queueItem(mcqFixture({ instrumentId: 'm1' })),
      queueItem(qaFixture({ instrumentId: 'q1' })),
    ];
    const session = new ReviewSession(baseDeps({ queue: items }));
    await session.start();

    await session.mcqAnswer(0);
    await session.mcqNext(); // no tap at all

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') expect(vm.instrument.instrumentId).toBe('q1');
  });
});

describe('F2.6 — suspend', () => {
  it('suspending the current item removes it from the rest of this session immediately', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'a' })),
      queueItem(qaFixture({ instrumentId: 'b' })),
      queueItem(qaFixture({ instrumentId: 'c' })),
    ];
    const suspendPort = fakeSuspendPort();
    const session = new ReviewSession(baseDeps({ queue: items, suspendPort }));
    await session.start(); // showing 'a'

    await session.suspend();

    // The concept set travels with the id (`ol-xvmx`) — it is not
    // reconstructible later if the instrument's note moves or is deleted.
    expect(suspendPort.calls).toEqual([{ instrumentId: 'a', conceptIds: ['concept-1'] }]);
    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') expect(vm.instrument.instrumentId).toBe('b');
  });

  it('suspending does not touch the review log — no rating is recorded', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.suspend();

    expect(reviewLog.calls).toHaveLength(0);
  });

  it('suspending the only remaining item reaches session-complete, not empty', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();

    await session.suspend();

    expect(session.getViewModel().phase).toBe('complete');
  });

  it('progress total shrinks after a suspend (F2.2 progress reflects what is actually left)', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'a' })),
      queueItem(qaFixture({ instrumentId: 'b' })),
    ];
    const session = new ReviewSession(baseDeps({ queue: items }));
    await session.start();

    let vm = session.getViewModel();
    expect(vm.phase === 'front' && vm.progress).toEqual({ position: 1, total: 2 });

    await session.suspend();
    vm = session.getViewModel();
    expect(vm.phase === 'front' && vm.progress).toEqual({ position: 1, total: 1 });
  });

  it('edit calls the EditPort with the current instrument and does not advance', async () => {
    const item = queueItem(qaFixture());
    const editPort = fakeEditPort();
    const session = new ReviewSession(baseDeps({ queue: [item], editPort }));
    await session.start();

    await session.edit();

    expect(editPort.calls).toHaveLength(1);
    expect(session.getViewModel().phase).toBe('front');
  });
});

describe('F2.6 — source note deleted since scheduling', () => {
  it('an item whose note is gone presents note-missing instead of crashing', async () => {
    const item = queueItem(qaFixture({ sourcePath: 'Courses/PSYC210/gone.md' }));
    const session = new ReviewSession(
      baseDeps({ queue: [item], noteExists: fakeNoteExists(['Courses/PSYC210/gone.md']) }),
    );
    await session.start();

    expect(session.getViewModel().phase).toBe('note-missing');
  });

  it('skipping a missing note moves to the next item without logging anything', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'gone', sourcePath: 'Courses/PSYC210/gone.md' })),
      queueItem(qaFixture({ instrumentId: 'ok' })),
    ];
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(
      baseDeps({
        queue: items,
        reviewLog,
        noteExists: fakeNoteExists(['Courses/PSYC210/gone.md']),
      }),
    );
    await session.start();

    await session.skipMissingNote();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('front');
    if (vm.phase === 'front') expect(vm.instrument.instrumentId).toBe('ok');
    expect(reviewLog.calls).toHaveLength(0);
  });

  it('removing a missing note also advances, and shrinks total the same way suspend does', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'gone', sourcePath: 'Courses/PSYC210/gone.md' })),
      queueItem(qaFixture({ instrumentId: 'ok' })),
    ];
    const session = new ReviewSession(
      baseDeps({ queue: items, noteExists: fakeNoteExists(['Courses/PSYC210/gone.md']) }),
    );
    await session.start();

    await session.removeMissingNote();

    const vm = session.getViewModel();
    expect(vm.phase === 'front' && vm.progress.total).toBe(1);
  });
});

describe('session-complete summary', () => {
  it('counts reviewed items, distinct course codes, and items due today/tomorrow — no rating tally (rejected at DP-1)', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'a', courseCode: 'PSYC210' })),
      queueItem(clozeFixture({ instrumentId: 'b', courseCode: 'PSYC210' })),
      queueItem(qaFixture({ instrumentId: 'c', courseCode: 'HIST150' })),
    ];
    const session = new ReviewSession(baseDeps({ queue: items }));
    await session.start();

    session.reveal();
    await session.rate('again'); // interval 0 -> due today, counts as "due soon"
    session.reveal();
    await session.rate('easy'); // interval 14 -> not due soon
    session.reveal();
    await session.rate('hard'); // interval 2 -> not due soon

    const vm = session.getViewModel();
    expect(vm.phase).toBe('complete');
    if (vm.phase === 'complete') {
      expect(vm.summary).toEqual({
        reviewedCount: 3,
        courseCodes: ['HIST150', 'PSYC210'],
        dueSoonCount: 1,
      });
      // The DP-1-rejected element was a per-rating tally (Again/Hard/Good/Easy counts)
      // badged "Speculative". Nothing in this shape carries a per-rating breakdown.
      expect(Object.keys(vm.summary).sort()).toEqual([
        'courseCodes',
        'dueSoonCount',
        'reviewedCount',
      ]);
    }
  });

  it('a suspended item contributes nothing to the summary', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'a' })),
      queueItem(qaFixture({ instrumentId: 'b' })),
    ];
    const session = new ReviewSession(baseDeps({ queue: items }));
    await session.start();

    await session.suspend(); // 'a' suspended
    session.reveal();
    await session.rate('good'); // 'b' reviewed

    const vm = session.getViewModel();
    if (vm.phase === 'complete') expect(vm.summary.reviewedCount).toBe(1);
  });
});

describe('review-log write shape (D7.1, F2.14)', () => {
  it("passes the queue item's own selectionContext straight through, untouched", async () => {
    const selectionContext = {
      dueState: 'overdue' as const,
      examProximity: 3,
      yieldRank: null,
      instrumentTypesOffered: ['qa' as const],
      planVersion: null,
    };
    const item = queueItem(qaFixture(), { selectionContext });
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(reviewLog.calls[0]?.selectionContext).toEqual(selectionContext);
  });

  it('records a non-negative durationMs measured from presentation to rating', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const clock = fixedClock('2026-08-10T09:00:00Z');
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog, clock }));
    await session.start();
    session.reveal();
    clock.advance(4200);
    await session.rate('good');

    expect(reviewLog.calls[0]?.durationMs).toBe(4200);
  });

  // [SUPP-3] (`ol-lpl4`): `queue-adapter.ts` computes `instrument.supportLevel`
  // at adaptation time; this is the write-seam half — `logAndAdvance` must
  // carry it straight into `RecordReviewInput.supportLevel` unchanged, the
  // same seam `ports.ts` already merges into `supportLevelShown` ([SUPP-2]).
  it('records the support shown, not the chooser’s offer, into RecordReviewInput.supportLevel ([D-517])', async () => {
    const item = queueItem(
      qaFixture({ supportLevel: { level: 'guided', provenance: 'evidence-thin' } }),
    );
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();
    await session.rate('good');

    // No recall screen shows a prompt, so the offered 'guided' is not recorded as shown.
    expect(reviewLog.calls[0]?.supportLevel).toEqual({
      level: 'independent',
      provenance: 'not-offered',
    });
  });

  it('an instrument with no chooser decision writes no supportLevel field at all', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'supportLevel')).toBe(false);
  });

  it('an MCQ item (no ladder tier, [D-094]) writes no supportLevel field either', async () => {
    const item = queueItem(mcqFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();

    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'supportLevel')).toBe(false);
  });

  // `[D-395]` condition 5 (review-log v6's `compositionId`, `ol-egov.141.89.10.65`):
  // `queue-adapter.ts` stamps `ReviewQueueItem.compositionId` at adaptation
  // time; this is the write-seam half — `logAndAdvance` must carry it
  // straight into `RecordReviewInput.compositionId` unchanged, read off the
  // CURRENT item (`stamped`), never off a session-wide dep.
  describe("carries the queue item's compositionId verbatim (D-395)", () => {
    it('a review inside a composed session carries the id', async () => {
      const item = { ...queueItem(qaFixture()), compositionId: 'composition-key1:nonce-1' };
      const reviewLog = fakeReviewLog();
      const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
      await session.start();
      session.reveal();
      await session.rate('good');

      expect(reviewLog.calls[0]?.compositionId).toBe('composition-key1:nonce-1');
    });

    it('one outside a composed session carries none — never fabricated, never joined by time', async () => {
      const item = queueItem(qaFixture());
      const reviewLog = fakeReviewLog();
      const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
      await session.start();
      session.reveal();
      await session.rate('good');

      expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'compositionId')).toBe(false);
    });

    // `continueWith` (F2.19/`ol-0r92.32`) can merge a second, freshly-opened
    // session's queue onto this one's `items` mid-sitting. Where the ruling
    // says the id stays the same (an item this session already held keeps
    // whatever it was built with) that is exactly what happens; a genuinely
    // NEW item the extension brings in keeps its own, different id — this
    // class derives neither, it only ever passes each item's own through.
    it("an extension keeps the same session's id for items already held, and its own for what it adds", async () => {
      const first = {
        ...queueItem(qaFixture({ instrumentId: 'first' })),
        compositionId: 'composition-key1:nonce-1',
      };
      const second = {
        ...queueItem(qaFixture({ instrumentId: 'second' })),
        compositionId: 'composition-key1:nonce-1',
      };
      const reviewLog = fakeReviewLog();
      const session = new ReviewSession(baseDeps({ queue: [first, second], reviewLog }));
      await session.start();

      session.reveal();
      await session.rate('good');
      expect(reviewLog.calls[0]?.compositionId).toBe('composition-key1:nonce-1');

      session.reveal();
      await session.rate('good');
      expect(reviewLog.calls[1]?.compositionId).toBe('composition-key1:nonce-1');
      expect(session.getViewModel().phase).toBe('complete');

      // The extension's own record — a genuinely different id, per `[D-395]`
      // condition 2 (a keep going that changed the list appends its own
      // extension record).
      const third = {
        ...queueItem(qaFixture({ instrumentId: 'third' })),
        compositionId: 'composition-key1:nonce-2',
      };
      await session.continueWith([third]);
      session.reveal();
      await session.rate('good');

      expect(reviewLog.calls[2]?.compositionId).toBe('composition-key1:nonce-2');
    });
  });

  // F5.3a / C5.11's grade-write half, widened kind-general by `[D-185]`
  // (`ol-0r92.41`): `evaluateSchedulingObservationForGradeWrite` is the raw,
  // caller-decided input `logAndAdvance` forwards verbatim into
  // `RecordReviewInput.schedulingObservationInput` — the same "caller
  // decides, port writes" split `supportLevel` above already proves. No
  // production composer wires this evaluator yet for any of the three kinds
  // this suite exercises (`session.ts`'s own doc names that as a follow-up);
  // these three cases prove the plumbing this bead is responsible for.
  it('forwards the grade-write evaluator’s decision into RecordReviewInput.schedulingObservationInput, on an MCQ review', async () => {
    const item = queueItem(mcqFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        reviewLog,
        evaluateSchedulingObservationForGradeWrite: () => ({
          neighbourUseDemonstrated: true,
          neighbourConceptId: 'concept-neighbour',
        }),
      }),
    );
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();

    expect(reviewLog.calls[0]?.schedulingObservationInput).toEqual({
      neighbourUseDemonstrated: true,
      neighbourConceptId: 'concept-neighbour',
    });
  });

  it('forwards a "nothing demonstrated" decision verbatim too — this class makes no judgement of its own', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        reviewLog,
        evaluateSchedulingObservationForGradeWrite: () => ({
          neighbourUseDemonstrated: undefined,
        }),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');

    // Forwarded as-is, `neighbourUseDemonstrated: undefined` and all —
    // `createVaultReviewLogPort` (ports.spec.ts) is what turns this into "no
    // schedulingObservation field", never this class.
    expect(reviewLog.calls[0]?.schedulingObservationInput).toEqual({
      neighbourUseDemonstrated: undefined,
    });
  });

  it('an absent evaluator writes no schedulingObservationInput field at all — the "simply cannot offer it" posture', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'schedulingObservationInput')).toBe(false);
  });
});

// F3.3 / `[D-205 / SIG-2]` (`ol-yj0k`, `ol-egov.96`) — MCQ correctness is
// persisted on the review-log record, captured at the exact point `mcqNext`
// already computes the self-rating from `option?.correct`. Forwarded
// verbatim into `RecordReviewInput.correctness`; `createVaultReviewLogPort`
// (`ports.spec.ts`) is what merges it into the actual write, never this
// class — same "caller decides, port writes" split `schedulingObservation`
// above already proves.
describe('[D-205 / SIG-2] MCQ correctness — the behavioural signal beside the self-rating (ol-yj0k, ol-egov.96)', () => {
  it('a correct MCQ answer records the chosen index and matchedKey: true', async () => {
    const item = queueItem(mcqFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(0); // the fixture's correct option
    await session.mcqNext();

    expect(reviewLog.calls[0]?.correctness).toEqual({ chosenIndex: 0, matchedKey: true });
  });

  it('a wrong MCQ answer records the chosen index and matchedKey: false — the rating mapping is untouched', async () => {
    const item = queueItem(mcqFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(1); // wrong option in the fixture
    await session.mcqNext();

    expect(reviewLog.calls[0]?.correctness).toEqual({ chosenIndex: 1, matchedKey: false });
    // The rating mapping this rides beside is unchanged — same `mcqRating`
    // logic, unaffected by this bead.
    expect(reviewLog.calls[0]?.rating).toBe('again');
  });

  it('a Q&A review writes no correctness field at all — the signal only exists for mcq', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();

    await session.rate('good');

    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'correctness')).toBe(false);
  });

  it('a cloze review writes no correctness field either', async () => {
    const item = queueItem(clozeFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();

    await session.rate('good');

    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'correctness')).toBe(false);
  });
});

// F3.3 / `[D-202]` (`ol-egov.92`, `ol-0r92.44`) — a wrong MCQ pick carries the
// chosen distractor's misconception provenance beside `[D-205]`'s
// correctness, computed at the same spot `mcqNext` already reads the option.
// Forwarded verbatim into `RecordReviewInput.misconceptionDistractor`;
// `createVaultReviewLogPort` (`ports.spec.ts`) is what turns it into a
// SEPARATE `misconception-observed` append, never this class — same
// "caller decides, port writes" split `[D-205]`'s own describe block above
// proves for `correctness`.
describe('[D-202] misconception-observed distractor provenance — computed beside correctness (ol-egov.92, ol-0r92.44)', () => {
  it('a wrong pick whose option carries provenance forwards it verbatim', async () => {
    const item = queueItem(
      mcqFixture({
        options: [
          { id: 'a', label: 'A letter written by a participant', correct: true },
          {
            id: 'b',
            label: 'A textbook summarising the event',
            correct: false,
            believes: 'she believes a summary counts as a primary source',
            source_says: 'the source material distinguishes primary from secondary explicitly',
          },
        ],
      }),
    );
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(1); // the provenance-carrying wrong option
    await session.mcqNext();

    expect(reviewLog.calls[0]?.misconceptionDistractor).toEqual({
      text: 'A textbook summarising the event',
      believes: 'she believes a summary counts as a primary source',
      source_says: 'the source material distinguishes primary from secondary explicitly',
    });
    // The correctness signal this rides beside is unaffected.
    expect(reviewLog.calls[0]?.correctness).toEqual({ chosenIndex: 1, matchedKey: false });
  });

  it('a correct pick writes no misconceptionDistractor at all — never a fabricated one', async () => {
    const item = queueItem(
      mcqFixture({
        options: [
          {
            id: 'a',
            label: 'A letter written by a participant',
            correct: true,
            believes: 'unreachable — this option is correct',
            source_says: 'unreachable — this option is correct',
          },
        ],
      }),
    );
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(0); // the correct option, even though it carries fields
    await session.mcqNext();

    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'misconceptionDistractor')).toBe(false);
  });

  it('a wrong pick whose option carries no provenance writes no misconceptionDistractor — today’s default fixture shape', async () => {
    const item = queueItem(mcqFixture()); // default fixture: no believes/source_says on any option
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();

    await session.mcqAnswer(1); // wrong option, no provenance carried

    await session.mcqNext();

    expect(reviewLog.calls[0]?.correctness).toEqual({ chosenIndex: 1, matchedKey: false });
    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'misconceptionDistractor')).toBe(false);
  });

  it('a Q&A review writes no misconceptionDistractor field at all — the signal only exists for mcq', async () => {
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();

    await session.rate('good');

    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'misconceptionDistractor')).toBe(false);
  });
});

describe('F2.16 — the session maps through core, and holds no mapping of its own', () => {
  // Scenario: features/F2-review.md, "F2.16 — One rating mapping, not two".
  // The three cases below are also asserted individually above; what this adds
  // is that the recorded rating is *the same value* `olea-core`'s mapper
  // produces for the same facts, computed here rather than re-typed. A plugin
  // that quietly reintroduced its own mapping would have to agree with core on
  // every one of these to stay green — which is the only guarantee worth
  // having, since a copy that agrees today is a copy that drifts tomorrow.
  // `rating-source.spec.ts` is the other half: no copy exists to drift.
  it.each([
    { correct: true, wasUnsure: false },
    { correct: true, wasUnsure: true },
    { correct: false, wasUnsure: false },
    { correct: false, wasUnsure: true },
  ])('correct=$correct wasUnsure=$wasUnsure logs core’s rating', async (outcome) => {
    const instrument = mcqFixture();
    const correctIndex = instrument.options.findIndex((o) => o.correct);
    const wrongIndex = instrument.options.findIndex((o) => !o.correct);
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [queueItem(instrument)], reviewLog }));
    await session.start();

    await session.mcqAnswer(outcome.correct ? correctIndex : wrongIndex);
    if (outcome.wasUnsure) session.mcqToggleGuessed();
    await session.mcqNext();

    expect(reviewLog.calls[0]?.rating).toBe(mapMcqRating({ type: 'mcq', ...outcome }));
    expect(reviewLog.calls[0]?.wasUnsure).toBe(outcome.wasUnsure);
  });

  it('Easy is unreachable from an MCQ, whatever she taps', async () => {
    const instrument = mcqFixture();
    for (const [index] of instrument.options.entries()) {
      for (const unsure of [false, true]) {
        const reviewLog = fakeReviewLog();
        const session = new ReviewSession(baseDeps({ queue: [queueItem(instrument)], reviewLog }));
        await session.start();
        await session.mcqAnswer(index);
        if (unsure) session.mcqToggleGuessed();
        await session.mcqNext();
        expect(reviewLog.calls[0]?.rating).not.toBe('easy');
      }
    }
  });
});

describe('F2.12 — confusion routing wired into the review flow (ol-h2bx)', () => {
  it('with no evaluator wired, no offer is ever produced (same "simply cannot offer it" posture as explainWhyPort)', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item], scheduler: fakeScheduler(4) }));
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()).toBeNull();
  });

  it('offers, for the instrument just rated, using the SAME Scheduler.schedule call the interval preview already made', async () => {
    const instrument = qaFixture();
    const item = queueItem(instrument);
    const scheduler = fakeScheduler(4);
    const calls: unknown[] = [];
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler,
        evaluateConfusionRouting: (input) => {
          calls.push(input);
          return { shouldOffer: true, lapses: input.lapses, promptText: 'offer text' };
        },
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(calls).toEqual([{ rating: 'again', lapses: 4 }]);
    // One `schedule` call for THIS rating — not a second one made just to
    // read `lapses` back out.
    expect(
      (scheduler.schedule as unknown as { mock: { calls: unknown[] } }).mock.calls,
    ).toHaveLength(1);
    expect(session.getConfusionRoutingOffer()).toEqual({
      instrument,
      promptText: 'offer text',
    });
  });

  it('never offers when the evaluator says not to (below threshold, or not an Again)', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(1),
        evaluateConfusionRouting: () => ({ shouldOffer: false }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()).toBeNull();
  });

  it('a later graded review clears a stale offer that was never accepted (no nagging)', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'a' })),
      queueItem(qaFixture({ instrumentId: 'b' })),
    ];
    const session = new ReviewSession(
      baseDeps({
        queue: items,
        scheduler: fakeScheduler((rating) => (rating === 'again' ? 4 : 0)),
        evaluateConfusionRouting: (input) =>
          input.rating === 'again' && input.lapses >= 4
            ? { shouldOffer: true, lapses: input.lapses, promptText: 'offer text' }
            : { shouldOffer: false },
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('again');
    expect(session.getConfusionRoutingOffer()).not.toBeNull();

    session.reveal();
    await session.rate('good');

    expect(session.getConfusionRoutingOffer()).toBeNull();
  });

  it("resolving the offer returns the offered instrument and clears the offer — `[D-163]`/ol-12gs: this used to call F2.7's requestExplainWhy inline; the exchange itself is ExplainBackModal's job now, opened by the view with the instrument this method returns", async () => {
    const instrument = qaFixture();
    const item = queueItem(instrument);
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('again');
    expect(session.getConfusionRoutingOffer()).not.toBeNull();

    const resolved = session.resolveConfusionRoutingOffer();

    expect(resolved?.instrument.instrumentId).toBe(instrument.instrumentId);
    expect(session.getConfusionRoutingOffer()).toBeNull();
  });

  it('resolving with nothing pending returns null, never throws', async () => {
    const session = new ReviewSession(baseDeps({ queue: [queueItem(qaFixture())] }));
    await session.start();

    const resolved = session.resolveConfusionRoutingOffer();

    expect(resolved).toBeNull();
  });

  it('resolving twice in a row returns null the second time — "one available action," taken once', async () => {
    const session = new ReviewSession(
      baseDeps({
        queue: [queueItem(qaFixture())],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('again');

    expect(session.resolveConfusionRoutingOffer()).not.toBeNull();
    expect(session.resolveConfusionRoutingOffer()).toBeNull();
  });
});

describe('[D-323] — the repeated-failure instrument-standing check wired into the review flow (ol-egov.141.89.6.4)', () => {
  it('with no standing resolver wired, a clean-standing offer stands exactly as before this bead', async () => {
    const instrument = qaFixture();
    const item = queueItem(instrument);
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()).toEqual({ instrument, promptText: 'offer text' });
    expect(session.getPendingItemRepairReferral()).toBeNull();
  });

  it('never asks for standing when shouldOffer is false — repeated failure is the only trigger', async () => {
    const item = queueItem(qaFixture());
    let standingCalls = 0;
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(1),
        evaluateConfusionRouting: () => ({ shouldOffer: false }),
        resolveInstrumentStanding: () => {
          standingCalls += 1;
          return { concerns: ['rejected'] };
        },
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(standingCalls).toBe(0);
    expect(session.getConfusionRoutingOffer()).toBeNull();
    expect(session.getPendingItemRepairReferral()).toBeNull();
  });

  it('a suspect instrument gets no explain-back offer — routed to item repair instead, never a model call', async () => {
    const instrument = qaFixture();
    const item = queueItem(instrument);
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'offer text',
        }),
        resolveInstrumentStanding: (instrumentId) => {
          expect(instrumentId).toBe(instrument.instrumentId);
          return { concerns: ['changed-source-passage', 'contested'] };
        },
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()).toBeNull();
    expect(session.getPendingItemRepairReferral()).toEqual({
      instrumentId: instrument.instrumentId,
      concerns: ['changed-source-passage', 'contested'],
    });
  });

  it('the two named clarification concerns (pending revalidation, safety information unavailable) are treated as suspect, never a clean pass', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'offer text',
        }),
        resolveInstrumentStanding: () => ({
          concerns: ['pending-revalidation', 'safety-information-unavailable'],
        }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()).toBeNull();
    expect(session.getPendingItemRepairReferral()?.concerns).toEqual([
      'pending-revalidation',
      'safety-information-unavailable',
    ]);
  });

  it('evaluateInstrumentStanding, when wired, replaces the direct core call and is handed the confusion-routing decision and the resolved standing', async () => {
    const item = queueItem(qaFixture());
    const calls: unknown[] = [];
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'offer text',
        }),
        resolveInstrumentStanding: () => ({ concerns: [] }),
        evaluateInstrumentStanding: (input) => {
          calls.push(input);
          return { kind: 'route-to-item-repair', concerns: ['flagged'] };
        },
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(calls).toEqual([
      {
        confusionRouting: { shouldOffer: true, lapses: 4, promptText: 'offer text' },
        standing: { concerns: [] },
      },
    ]);
    expect(session.getConfusionRoutingOffer()).toBeNull();
    expect(session.getPendingItemRepairReferral()).toEqual({
      instrumentId: item.instrument.instrumentId,
      concerns: ['flagged'],
    });
  });
});

describe('F2.12 — the prerequisite-aware offer wired into the review flow ([D-265] ruling 2, ol-egov.141.51.1)', () => {
  it('resolvePrerequisiteEvidence is called with the failing instrument’s conceptIds, and its result is threaded onto directPrerequisite', async () => {
    const instrument = qaFixture({ conceptIds: ['concept-b'] });
    const item = queueItem(instrument);
    const resolveCalls: (readonly string[])[] = [];
    const evaluateCalls: unknown[] = [];
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        resolvePrerequisiteEvidence: (conceptIds) => {
          resolveCalls.push(conceptIds);
          return { conceptId: 'concept-a', reading: 'weak' };
        },
        evaluateConfusionRouting: (input) => {
          evaluateCalls.push(input);
          return { shouldOffer: true, lapses: input.lapses, promptText: 'offer text' };
        },
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(resolveCalls).toEqual([['concept-b']]);
    expect(evaluateCalls).toEqual([
      {
        rating: 'again',
        lapses: 4,
        directPrerequisite: { conceptId: 'concept-a', reading: 'weak' },
      },
    ]);
  });

  it('with no resolver wired, directPrerequisite is never set on the decision input — the ordinary offer stands, unchanged from before this ruling', async () => {
    const item = queueItem(qaFixture());
    const evaluateCalls: unknown[] = [];
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => {
          evaluateCalls.push(input);
          return { shouldOffer: true, lapses: input.lapses, promptText: 'offer text' };
        },
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(evaluateCalls).toEqual([{ rating: 'again', lapses: 4 }]);
    expect('directPrerequisite' in (evaluateCalls[0] as object)).toBe(false);
  });

  it('a resolver that finds no direct-prerequisite edge (returns undefined) leaves the ordinary offer standing, same as an absent resolver', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        resolvePrerequisiteEvidence: () => undefined,
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'ordinary offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()).toEqual({
      instrument: item.instrument,
      promptText: 'ordinary offer text',
    });
  });

  it('a prerequisite-alternative decision carries offerKind and prerequisiteConceptId onto the pending offer', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        resolvePrerequisiteEvidence: () => ({ conceptId: 'concept-a', reading: 'weak' }),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'try concept A instead',
          offerKind: 'prerequisite-alternative',
          prerequisiteConceptId: 'concept-a',
        }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()).toEqual({
      instrument: item.instrument,
      promptText: 'try concept A instead',
      offerKind: 'prerequisite-alternative',
      prerequisiteConceptId: 'concept-a',
    });
  });

  it('the D7.1 write pair names the prerequisite among the concepts the offer concerned, for both "shown" and "declined" (features/F2-review.md: "the offer shown is recorded the same way any other explain-back offer is")', async () => {
    const instrument = qaFixture({
      instrumentId: 'inst-qa-prereq',
      conceptIds: ['concept-b'],
    });
    const item = queueItem(instrument);
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        explainBackOfferLog,
        resolvePrerequisiteEvidence: () => ({ conceptId: 'concept-a', reading: 'unknown' }),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'try concept A instead',
          offerKind: 'prerequisite-alternative',
          prerequisiteConceptId: 'concept-a',
        }),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('again');

    const offerEventId = session.recordExplainBackOfferShown(instrument);
    session.recordExplainBackOfferDeclined(instrument, offerEventId);

    expect(explainBackOfferLog.offered).toEqual([
      {
        conceptIds: ['concept-b', 'concept-a'],
        trigger: 'repeated-failure',
        instrumentId: 'inst-qa-prereq',
        eventId: offerEventId,
      },
    ]);
    expect(explainBackOfferLog.declined).toEqual([
      {
        conceptIds: ['concept-b', 'concept-a'],
        trigger: 'repeated-failure',
        instrumentId: 'inst-qa-prereq',
        answers: offerEventId,
      },
    ]);
    // No separate record kind and no diagnosis attached — the write shape is
    // exactly `ExplainBackOfferWriteInput`, nothing more.
    expect(Object.keys(explainBackOfferLog.offered[0] ?? {}).sort()).toEqual(
      ['conceptIds', 'eventId', 'instrumentId', 'trigger'].sort(),
    );
  });

  it('an ordinary (non-prerequisite) offer records only the instrument’s own conceptIds, exactly as before this ruling', async () => {
    const instrument = qaFixture({ instrumentId: 'inst-qa-ordinary', conceptIds: ['concept-b'] });
    const item = queueItem(instrument);
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        explainBackOfferLog,
        resolvePrerequisiteEvidence: () => ({ conceptId: 'concept-a', reading: 'strong' }),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'ordinary offer text',
          offerKind: 'explain-back',
        }),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('again');

    session.recordExplainBackOfferShown(instrument);

    expect(explainBackOfferLog.offered).toEqual([
      {
        conceptIds: ['concept-b'],
        trigger: 'repeated-failure',
        instrumentId: 'inst-qa-ordinary',
        eventId: explainBackOfferLog.offered[0]?.eventId,
      },
    ]);
  });

  it('direct prerequisites only, one at a time: the resolver’s return shape is a single edge, never a list, so at most one prerequisite concept is ever named (features/F2-review.md: "never a tour")', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        resolvePrerequisiteEvidence: () => ({ conceptId: 'concept-a', reading: 'weak' }),
        evaluateConfusionRouting: (input) => {
          const prerequisiteConceptId = input.directPrerequisite?.conceptId;
          return {
            shouldOffer: true,
            lapses: input.lapses,
            promptText: 'try concept A instead',
            offerKind: 'prerequisite-alternative',
            ...(prerequisiteConceptId !== undefined ? { prerequisiteConceptId } : {}),
          };
        },
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('again');

    const offer = session.getConfusionRoutingOffer();
    // Exactly one prerequisite id, never an array — enforced by
    // `DirectPrerequisiteEvidence`'s own shape (one optional edge, not a
    // list), not by a runtime check here.
    expect(typeof offer?.prerequisiteConceptId).toBe('string');
  });
});

describe('D-178 / LOG-3 item 2 — the F2.12 explain-back-offer write, threaded through session deps (ol-0r92.28)', () => {
  it('recordExplainBackOfferShown writes trigger repeated-failure with the instrument’s own conceptIds and instrumentId, and returns the port’s event id', async () => {
    const instrument = qaFixture({
      instrumentId: 'inst-qa-9',
      conceptIds: ['concept-a', 'concept-b'],
    });
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const eventId = session.recordExplainBackOfferShown(instrument);

    expect(eventId).toBe(explainBackOfferLog.offered[0]?.eventId);
    expect(explainBackOfferLog.offered).toEqual([
      {
        conceptIds: ['concept-a', 'concept-b'],
        trigger: 'repeated-failure',
        instrumentId: 'inst-qa-9',
        eventId,
      },
    ]);
    expect(explainBackOfferLog.declined).toEqual([]);
  });

  it('recordExplainBackOfferDeclined pairs with the SAME event id via `answers`, manner is always not-taken (F2.12 has no dismiss control)', async () => {
    const instrument = qaFixture({ instrumentId: 'inst-qa-9', conceptIds: ['concept-a'] });
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const offerEventId = session.recordExplainBackOfferShown(instrument);
    session.recordExplainBackOfferDeclined(instrument, offerEventId);

    expect(explainBackOfferLog.declined).toEqual([
      {
        conceptIds: ['concept-a'],
        trigger: 'repeated-failure',
        instrumentId: 'inst-qa-9',
        answers: offerEventId,
      },
    ]);
    // Naming the offer's own id, never a fresh or empty one.
    expect(explainBackOfferLog.declined[0]?.answers).toBe(explainBackOfferLog.offered[0]?.eventId);
  });

  it('with no explainBackOfferLog port wired, recordExplainBackOfferShown returns null and writes nothing — the offer can still render (same posture stampOnFirstSight’s absence takes)', async () => {
    const session = new ReviewSession(baseDeps());
    await session.start();

    expect(session.recordExplainBackOfferShown(qaFixture())).toBeNull();
  });

  it('recordExplainBackOfferDeclined is a no-op when offerEventId is null — never a decline naming nothing', async () => {
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    session.recordExplainBackOfferDeclined(qaFixture(), null);

    expect(explainBackOfferLog.declined).toEqual([]);
  });

  it('recordExplainBackOfferDeclined is a no-op with no port wired, even given a non-null id', async () => {
    const session = new ReviewSession(baseDeps());
    await session.start();

    // Nothing to assert on but that this does not throw — there is no port
    // to have recorded a call in the first place.
    expect(() =>
      session.recordExplainBackOfferDeclined(qaFixture(), 'some-event-id'),
    ).not.toThrow();
  });
});

describe('F5.3a / R7 — the scheduling observation’s third trigger wired into the review flow (ol-0r92.11)', () => {
  it('with no evaluator wired, no offer is ever produced (same "simply cannot offer it" posture as the other optional ports)', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(baseDeps({ queue: [item] }));
    await session.start();
    session.reveal();

    await session.rate('good');

    expect(session.getSchedulingObservationOffer()).toBeNull();
  });

  it('offers, for the instrument just rated, when the evaluator finds a live observation on its concept', async () => {
    const instrument = qaFixture({ conceptIds: ['concept-y'] });
    const item = queueItem(instrument);
    const calls: unknown[] = [];
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        evaluateSchedulingObservationRouting: (input) => {
          calls.push(input);
          return {
            shouldOffer: true,
            neighbourConceptId: 'concept-y',
            promptText: 'reciprocal offer text',
          };
        },
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('good');

    expect(calls).toEqual([{ conceptIds: ['concept-y'] }]);
    expect(session.getSchedulingObservationOffer()).toEqual({
      instrument,
      neighbourConceptId: 'concept-y',
      promptText: 'reciprocal offer text',
    });
  });

  it('is never gated on the rating just given — F2.14/F2.21: this proposes, it does not schedule', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        evaluateSchedulingObservationRouting: () => ({
          shouldOffer: true,
          neighbourConceptId: 'concept-1',
          promptText: 'offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getSchedulingObservationOffer()).not.toBeNull();
  });

  it('never offers when the evaluator says not to', async () => {
    const item = queueItem(qaFixture());
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        evaluateSchedulingObservationRouting: () => ({ shouldOffer: false }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('good');

    expect(session.getSchedulingObservationOffer()).toBeNull();
  });

  it('a later graded review clears a stale offer that was never accepted (no nagging)', async () => {
    const items = [
      queueItem(qaFixture({ instrumentId: 'a', conceptIds: ['concept-y'] })),
      queueItem(qaFixture({ instrumentId: 'b', conceptIds: ['concept-z'] })),
    ];
    const session = new ReviewSession(
      baseDeps({
        queue: items,
        evaluateSchedulingObservationRouting: (input) =>
          input.conceptIds.includes('concept-y')
            ? { shouldOffer: true, neighbourConceptId: 'concept-y', promptText: 'offer text' }
            : { shouldOffer: false },
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');
    expect(session.getSchedulingObservationOffer()).not.toBeNull();

    session.reveal();
    await session.rate('good');

    expect(session.getSchedulingObservationOffer()).toBeNull();
  });

  it('resolving the offer returns the offered instrument and clears it — declining is the same no-op', async () => {
    const instrument = qaFixture({ conceptIds: ['concept-y'] });
    const item = queueItem(instrument);
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        evaluateSchedulingObservationRouting: () => ({
          shouldOffer: true,
          neighbourConceptId: 'concept-y',
          promptText: 'offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');
    expect(session.getSchedulingObservationOffer()).not.toBeNull();

    const resolved = session.resolveSchedulingObservationOffer();

    expect(resolved?.instrument.instrumentId).toBe(instrument.instrumentId);
    expect(resolved?.neighbourConceptId).toBe('concept-y');
    expect(session.getSchedulingObservationOffer()).toBeNull();
  });

  it('resolving with nothing pending returns null, never throws', async () => {
    const session = new ReviewSession(baseDeps({ queue: [queueItem(qaFixture())] }));
    await session.start();

    expect(session.resolveSchedulingObservationOffer()).toBeNull();
  });

  it('resolving twice in a row returns null the second time — "one available action," taken once', async () => {
    const session = new ReviewSession(
      baseDeps({
        queue: [queueItem(qaFixture())],
        evaluateSchedulingObservationRouting: () => ({
          shouldOffer: true,
          neighbourConceptId: 'concept-1',
          promptText: 'offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(session.resolveSchedulingObservationOffer()).not.toBeNull();
    expect(session.resolveSchedulingObservationOffer()).toBeNull();
  });

  it('this offer and F2.12’s confusion-routing offer are independent — both can be pending at once', async () => {
    const item = queueItem(qaFixture({ conceptIds: ['concept-y'] }));
    const session = new ReviewSession(
      baseDeps({
        queue: [item],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'confusion offer text',
        }),
        evaluateSchedulingObservationRouting: () => ({
          shouldOffer: true,
          neighbourConceptId: 'concept-y',
          promptText: 'reciprocal offer text',
        }),
      }),
    );
    await session.start();
    session.reveal();

    await session.rate('again');

    expect(session.getConfusionRoutingOffer()?.promptText).toBe('confusion offer text');
    expect(session.getSchedulingObservationOffer()?.promptText).toBe('reciprocal offer text');
  });
});

// Feature: F5.3a offer record / [D-178], [D-204] — features/F5-explain-it-back.md
// "arriving and clearing unaccepted reuse the F2.12 pairing" scenario.
describe('D-204 / LOG-4 — the F5.3a scheduling-observation offer write, threaded through session deps (ol-0r92.25)', () => {
  it('recordSchedulingObservationOfferShown writes trigger scheduling-observation naming the NEIGHBOUR concept, not the instrument’s own conceptIds', async () => {
    const instrument = qaFixture({ instrumentId: 'inst-qa-9', conceptIds: ['concept-subject'] });
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const offer = { instrument, neighbourConceptId: 'concept-neighbour', promptText: 'x' };
    const eventId = session.recordSchedulingObservationOfferShown(offer);

    expect(eventId).toBe(explainBackOfferLog.offered[0]?.eventId);
    expect(explainBackOfferLog.offered).toEqual([
      {
        conceptIds: ['concept-neighbour'],
        trigger: 'scheduling-observation',
        instrumentId: 'inst-qa-9',
        eventId,
      },
    ]);
    expect(explainBackOfferLog.declined).toEqual([]);
  });

  it('recordSchedulingObservationOfferDeclined pairs with the SAME event id via `answers`, manner is always not-taken', async () => {
    const instrument = qaFixture({ instrumentId: 'inst-qa-9', conceptIds: ['concept-subject'] });
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const offer = { instrument, neighbourConceptId: 'concept-neighbour', promptText: 'x' };
    const offerEventId = session.recordSchedulingObservationOfferShown(offer);
    session.recordSchedulingObservationOfferDeclined(offer, offerEventId);

    expect(explainBackOfferLog.declined).toEqual([
      {
        conceptIds: ['concept-neighbour'],
        trigger: 'scheduling-observation',
        instrumentId: 'inst-qa-9',
        answers: offerEventId,
      },
    ]);
    expect(explainBackOfferLog.declined[0]?.answers).toBe(explainBackOfferLog.offered[0]?.eventId);
  });

  it('with no explainBackOfferLog port wired, recordSchedulingObservationOfferShown returns null and writes nothing — the offer can still render', async () => {
    const session = new ReviewSession(baseDeps());
    await session.start();

    const offer = {
      instrument: qaFixture(),
      neighbourConceptId: 'concept-neighbour',
      promptText: 'x',
    };
    expect(session.recordSchedulingObservationOfferShown(offer)).toBeNull();
  });

  it('recordSchedulingObservationOfferDeclined is a no-op when offerEventId is null — never a decline naming nothing', async () => {
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const offer = {
      instrument: qaFixture(),
      neighbourConceptId: 'concept-neighbour',
      promptText: 'x',
    };
    session.recordSchedulingObservationOfferDeclined(offer, null);

    expect(explainBackOfferLog.declined).toEqual([]);
  });

  it('never collides with F2.12’s repeated-failure offer/decline pair — independent event streams', async () => {
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const confusionInstrument = qaFixture({ instrumentId: 'inst-a', conceptIds: ['concept-a'] });
    session.recordExplainBackOfferShown(confusionInstrument);
    const schedulingOffer = {
      instrument: qaFixture({ instrumentId: 'inst-b', conceptIds: ['concept-b'] }),
      neighbourConceptId: 'concept-neighbour',
      promptText: 'x',
    };
    session.recordSchedulingObservationOfferShown(schedulingOffer);

    expect(explainBackOfferLog.offered.map((o) => o.trigger)).toEqual([
      'repeated-failure',
      'scheduling-observation',
    ]);
  });
});

describe('[D-189] (ol-0r92.36) — editing a draft is authorship, never scored', () => {
  // F3.3's own rationale for a rejected attempt ("not evidence about her,
  // never scores into mastery") applies here for the same reason: an edit
  // is her own correction, not a graded response to the draft as written,
  // so `acceptEditDraft` must resolve the draft (F3.3/`[D-097]`'s passive
  // accept, materializing it with verdict `'edited'`) and open it for her to
  // change, but never call `reviewLog.recordReview` — the write that is
  // ALSO what feeds the scheduler (`logAndAdvance`, exercised by `rate`/
  // `mcqNext` elsewhere in this file). No rating means no scheduler credit.

  it('a Q&A draft: acceptEditDraft resolves the draft and opens it, but records no review-log rating', async () => {
    const item = queueItem(qaFixture({ draftId: 'draft-qa-1' }));
    const reviewLog = fakeReviewLog();
    const draftAcceptPort = fakeDraftAcceptPort();
    const editPort = fakeEditPort();
    const session = new ReviewSession(
      baseDeps({ queue: [item], reviewLog, draftAcceptPort, editPort }),
    );
    await session.start();
    expect(session.getViewModel().phase).toBe('front');

    await session.acceptEditDraft();

    expect(draftAcceptPort.calls).toEqual([
      { kind: 'accept', draftId: 'draft-qa-1', verdict: 'edited' },
    ]);
    expect(editPort.calls).toHaveLength(1);
    expect(reviewLog.calls).toEqual([]);
  });

  it('an MCQ draft: acceptEditDraft records no review-log rating either, even mid-answer', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-mcq-1' }));
    const reviewLog = fakeReviewLog();
    const draftAcceptPort = fakeDraftAcceptPort();
    const editPort = fakeEditPort();
    const session = new ReviewSession(
      baseDeps({ queue: [item], reviewLog, draftAcceptPort, editPort }),
    );
    await session.start();
    expect(session.getViewModel().phase).toBe('mcq-open');

    // Genuinely mid-answer (`ol-0r92.42`, `[D-189]`): she has already picked
    // an option and is looking at the reveal, not the un-tapped mcq-open
    // screen. Before that bug's fix, `mcqAnswer` resolved the draft eagerly,
    // so `draftId` was already null here and this assertion would have
    // passed for the wrong reason — `acceptEditDraft`'s own guard no-opping
    // rather than it doing the work the title claims.
    await session.mcqAnswer(0);
    expect(session.getViewModel().phase).toBe('mcq-answered');

    await session.acceptEditDraft();

    expect(draftAcceptPort.calls).toEqual([
      { kind: 'accept', draftId: 'draft-mcq-1', verdict: 'edited' },
    ]);
    expect(editPort.calls).toHaveLength(1);
    expect(reviewLog.calls).toEqual([]);
  });

  it('contrasts with rate/mcqAnswer+mcqNext, which DO write a review-log rating for an ordinary answer', async () => {
    // Not a regression guard on the edit path itself — it exists so a future
    // reader can see, in one file, that `reviewLog.calls` being empty above
    // is a meaningful assertion and not an artifact of the fake never being
    // called from this test file at all.
    const item = queueItem(qaFixture());
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], reviewLog }));
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(reviewLog.calls).toHaveLength(1);
  });
});

describe('[D-189] (ol-0r92.42) — MCQ passive-accept resolution defers to mcqNext, mirroring rate()', () => {
  // The bug: `mcqAnswer` used to resolve a still-pending draft the instant
  // she picked an option, nulling `draftId` before the `mcq-answered`
  // viewmodel was built. That made the reveal-gated draft pair (edit-
  // before-saving, reject) invisible — she saw the ordinary edit/suspend
  // pair instead, for the one instrument kind that actually had a draft to
  // act on. The fix mirrors how Q&A/cloze already defer `resolveDraftAt` to
  // `rate()`: `mcqAnswer` leaves the draft alone, and `mcqNext` — reached
  // only on passive accept, since reject and edit-before-saving resolve the
  // draft with their own verdicts first and never reach `mcqNext` for that
  // item — is where accept happens.

  it('draftId is still set at mcq-answered — picking an option does not resolve the draft', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-mcq-1' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    const session = new ReviewSession(baseDeps({ queue: [item], draftAcceptPort }));
    await session.start();

    await session.mcqAnswer(0);

    const vm = session.getViewModel();
    expect(vm.phase).toBe('mcq-answered');
    if (vm.phase === 'mcq-answered') expect(vm.instrument.draftId).toBe('draft-mcq-1');
    expect(draftAcceptPort.calls).toEqual([]);
  });

  it('mcqNext resolves the draft as accepted, and the review log carries the materialized instrument', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-mcq-1' }));
    const draftAcceptPort = fakeDraftAcceptPort((draftId) => `resolved:${draftId}`);
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], draftAcceptPort, reviewLog }));
    await session.start();
    await session.mcqAnswer(0); // the fixture's correct option

    await session.mcqNext();

    expect(draftAcceptPort.calls).toEqual([
      { kind: 'accept', draftId: 'draft-mcq-1', verdict: 'accepted' },
    ]);
    expect(reviewLog.calls).toHaveLength(1);
    expect(reviewLog.calls[0]?.instrument.instrumentId).toBe('resolved:draft-mcq-1');
    expect(reviewLog.calls[0]?.rating).toBe('good');
  });

  it('reject at the reveal rejects the draft and does not accept it — mcqNext is never reached for this item', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-mcq-1' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(baseDeps({ queue: [item], draftAcceptPort, reviewLog }));
    await session.start();
    await session.mcqAnswer(0);
    expect(session.getViewModel().phase).toBe('mcq-answered');

    await session.rejectDraft();

    expect(draftAcceptPort.calls).toEqual([{ kind: 'reject', draftId: 'draft-mcq-1' }]);
    expect(reviewLog.calls).toEqual([]);
    expect(session.getViewModel().phase).toBe('complete');
  });

  it('edit-before-saving at the reveal resolves the draft as edited and writes no rating', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-mcq-1' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    const editPort = fakeEditPort();
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(
      baseDeps({ queue: [item], draftAcceptPort, editPort, reviewLog }),
    );
    await session.start();
    await session.mcqAnswer(0);
    expect(session.getViewModel().phase).toBe('mcq-answered');

    await session.acceptEditDraft();

    expect(draftAcceptPort.calls).toEqual([
      { kind: 'accept', draftId: 'draft-mcq-1', verdict: 'edited' },
    ]);
    expect(editPort.calls).toHaveLength(1);
    expect(reviewLog.calls).toEqual([]);
  });
});

/**
 * A minimal `GradeContestPort` double, local to this file: `session.ts`
 * never reads the record `contestGrade` resolves with, so a `Partial`-style
 * stub is enough — the point of these tests is what KEY the session hands
 * the port, not what the port hands back.
 */
function fakeGradeContestPort(): GradeContestPort & {
  readonly contestCalls: Array<{
    readonly instrumentId: string;
    readonly conceptIds: readonly string[];
    readonly evidenceBasis: string;
  }>;
} {
  const contestCalls: Array<{
    readonly instrumentId: string;
    readonly conceptIds: readonly string[];
    readonly evidenceBasis: string;
  }> = [];
  return {
    contestCalls,
    async contestGrade(input) {
      contestCalls.push(input);
      return {} as DisputeLogRecord;
    },
    async resolveContestedGrade(input) {
      return input.dispute;
    },
  };
}

describe('ol-0r92.43 — contestGrade on a still-pending MCQ draft keys by the materialized id', () => {
  // The bug: contesting during `mcq-answered` used `instrument.instrumentId`
  // straight off the current item. For an ordinary, already-materialized
  // instrument that's the real id — fine. But `[D-189]`/`ol-0r92.42`
  // deliberately leaves a still-pending MCQ draft's `draftId` set all the
  // way through `mcq-answered` (so the edit/reject pair stays live), which
  // means `instrument.instrumentId` is STILL the transient draft-id stand-in
  // at that point (`generation/review-adapter.ts`'s `toDraftReviewQueueItem`
  // doc) — reachable because the contest gesture renders on the very same
  // `mcq-answered` screen, independently of the draft pair (`view.ts`'s
  // header). Contesting under that stand-in would key the dispute record
  // one way and `logAndAdvance`'s later review-log write (via `mcqNext`'s
  // own `resolveDraftAt`) another, so `quarantinedGradeInstrumentIds`'s fold
  // would never find the instrument the dispute was actually about.

  it('contesting a still-pending draft resolves it first, and keys the dispute on the materialized id', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-mcq-1' }));
    const draftAcceptPort = fakeDraftAcceptPort((draftId) => `resolved:${draftId}`);
    const gradeContestPort = fakeGradeContestPort();
    const session = new ReviewSession(
      baseDeps({ queue: [item], draftAcceptPort, gradeContestPort }),
    );
    await session.start();
    await session.mcqAnswer(0); // the fixture's correct option — still a pending draft here

    await session.contestGrade();

    // The draft was resolved (accepted) before the contest was recorded —
    // not left for `mcqNext` to discover later.
    expect(draftAcceptPort.calls).toEqual([
      { kind: 'accept', draftId: 'draft-mcq-1', verdict: 'accepted' },
    ]);
    // And the contest call itself carries that same materialized id, never
    // the transient `draft-mcq-1` stand-in.
    expect(gradeContestPort.contestCalls).toHaveLength(1);
    expect(gradeContestPort.contestCalls[0]?.instrumentId).toBe('resolved:draft-mcq-1');

    const vm = session.getViewModel();
    if (vm.phase !== 'mcq-answered') throw new Error('expected mcq-answered');
    // The draft pair is gone — the same "no-op past an already-resolved
    // draft" contract `acceptEditDraft`/`rejectDraft` already carry, not a
    // new one — but the badge and the instrument agree on the resolved id.
    expect(vm.instrument.draftId).toBeNull();
    expect(vm.instrument.instrumentId).toBe('resolved:draft-mcq-1');
  });

  it('agrees with the review-log entry mcqNext later writes for the same item', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-mcq-1' }));
    const draftAcceptPort = fakeDraftAcceptPort((draftId) => `resolved:${draftId}`);
    const gradeContestPort = fakeGradeContestPort();
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(
      baseDeps({ queue: [item], draftAcceptPort, gradeContestPort, reviewLog }),
    );
    await session.start();
    await session.mcqAnswer(0);
    await session.contestGrade();

    await session.mcqNext();

    // `mcqNext`'s own `resolveDraftAt` call is a true no-op here — `accept`
    // was already made, exactly once, by `contestGrade` above.
    expect(draftAcceptPort.calls).toHaveLength(1);
    expect(reviewLog.calls).toHaveLength(1);
    // The id the dispute was recorded under and the id the review-log entry
    // carries are the SAME id — the whole point of this bead.
    expect(reviewLog.calls[0]?.instrument.instrumentId).toBe(
      gradeContestPort.contestCalls[0]?.instrumentId,
    );
  });

  it('an already-materialized instrument (no draft) is untouched — contestGrade never calls the draft port', async () => {
    const item = queueItem(mcqFixture()); // draftId: null by fixture default
    const draftAcceptPort = fakeDraftAcceptPort();
    const gradeContestPort = fakeGradeContestPort();
    const session = new ReviewSession(
      baseDeps({ queue: [item], draftAcceptPort, gradeContestPort }),
    );
    await session.start();
    await session.mcqAnswer(0);

    await session.contestGrade();

    expect(draftAcceptPort.calls).toEqual([]);
    expect(gradeContestPort.contestCalls[0]?.instrumentId).toBe('inst-mcq-1');
  });
});

// Feature: F2.21 wiring — features/F2-review.md (olea-service),
// "the proposal is evaluated after a grade…", "it never competes with F2.12's
// offer for the same instrument", "the offer and its unaccepted clearing are
// logged through the existing pair…".
describe('F2.21 — the strong-recall proposal, wired into the reveal-screen moment (ol-v7r5.40)', () => {
  const proposalFor = (conceptId: string, promptText: string) => ({
    shouldPropose: true as const,
    conceptId,
    trigger: 'strong-recall-proposal' as const,
    reason: { kind: 'strong-recall' as const, successfulScoredDays: 4, strongRecallDays: 4 },
    promptText,
  });

  it('raises the offer immediately after a grade, carrying the proposed concept and F2.21’s reason line', async () => {
    const instrument = qaFixture({ instrumentId: 'inst-sr-1', conceptIds: ['concept-strong'] });
    const session = new ReviewSession(
      baseDeps({
        queue: [queueItem(instrument)],
        evaluateStrongRecallProposal: (input) =>
          proposalFor(input.conceptIds[0] ?? '', 'strong recall offer text'),
      }),
    );
    await session.start();
    session.reveal();

    expect(session.getStrongRecallOffer()).toBeNull();
    await session.rate('good');

    expect(session.getStrongRecallOffer()).toEqual({
      instrument,
      conceptId: 'concept-strong',
      promptText: 'strong recall offer text',
    });
  });

  it('is evaluated for the concepts the graded instrument teaches, never for the vault', async () => {
    const asked: (readonly string[])[] = [];
    const session = new ReviewSession(
      baseDeps({
        queue: [queueItem(qaFixture({ conceptIds: ['concept-a', 'concept-b'] }))],
        evaluateStrongRecallProposal: (input) => {
          asked.push(input.conceptIds);
          return { shouldPropose: false, because: 'recall-not-yet-strong' };
        },
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(asked).toEqual([['concept-a', 'concept-b']]);
    expect(session.getStrongRecallOffer()).toBeNull();
  });

  it('is suppressed when F2.12’s confusion offer has already fired for the same item — one offer, not two banners', async () => {
    const evaluate = vi.fn(() => proposalFor('concept-strong', 'strong recall offer text'));
    const session = new ReviewSession(
      baseDeps({
        queue: [queueItem(qaFixture({ conceptIds: ['concept-strong'] }))],
        scheduler: fakeScheduler(4),
        evaluateConfusionRouting: (input) => ({
          shouldOffer: true,
          lapses: input.lapses,
          promptText: 'confusion offer text',
        }),
        evaluateStrongRecallProposal: evaluate,
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('again');

    expect(session.getConfusionRoutingOffer()?.promptText).toBe('confusion offer text');
    expect(session.getStrongRecallOffer()).toBeNull();
    expect(evaluate).not.toHaveBeenCalled();
  });

  it('co-exists with F5.3a’s offer — a different concept and a different destination make two real offers', async () => {
    const session = new ReviewSession(
      baseDeps({
        queue: [queueItem(qaFixture({ conceptIds: ['concept-strong'] }))],
        evaluateSchedulingObservationRouting: () => ({
          shouldOffer: true,
          neighbourConceptId: 'concept-neighbour',
          promptText: 'reciprocal offer text',
        }),
        evaluateStrongRecallProposal: () => proposalFor('concept-strong', 'strong recall text'),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(session.getSchedulingObservationOffer()?.promptText).toBe('reciprocal offer text');
    expect(session.getStrongRecallOffer()?.promptText).toBe('strong recall text');
  });

  it('an absent evaluator never offers — the same "simply cannot offer it" posture every optional port has', async () => {
    const session = new ReviewSession(baseDeps({ queue: [queueItem(qaFixture())] }));
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(session.getStrongRecallOffer()).toBeNull();
  });

  it('resolving returns the offer once and clears it — "one available action," taken once', async () => {
    const instrument = qaFixture({ conceptIds: ['concept-strong'] });
    const session = new ReviewSession(
      baseDeps({
        queue: [queueItem(instrument)],
        evaluateStrongRecallProposal: () => proposalFor('concept-strong', 'x'),
      }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');

    expect(session.resolveStrongRecallOffer()?.instrument.instrumentId).toBe(
      instrument.instrumentId,
    );
    expect(session.resolveStrongRecallOffer()).toBeNull();
    expect(session.getStrongRecallOffer()).toBeNull();
  });

  it('the offer record carries trigger strong-recall-proposal and names the PROPOSED concept, not every concept the instrument teaches', async () => {
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const offer = {
      instrument: qaFixture({ instrumentId: 'inst-sr-9', conceptIds: ['concept-a', 'concept-b'] }),
      conceptId: 'concept-b',
      promptText: 'x',
    };
    const eventId = session.recordStrongRecallOfferShown(offer);

    expect(explainBackOfferLog.offered).toEqual([
      {
        conceptIds: ['concept-b'],
        trigger: 'strong-recall-proposal',
        instrumentId: 'inst-sr-9',
        eventId,
      },
    ]);
    expect(explainBackOfferLog.declined).toEqual([]);
  });

  it('the paired decline answers the SAME event id — no new persisted shape, and no "declined" state (F2.14a)', async () => {
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const session = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await session.start();

    const offer = {
      instrument: qaFixture({ instrumentId: 'inst-sr-9', conceptIds: ['concept-b'] }),
      conceptId: 'concept-b',
      promptText: 'x',
    };
    const offerEventId = session.recordStrongRecallOfferShown(offer);
    session.recordStrongRecallOfferDeclined(offer, offerEventId);

    expect(explainBackOfferLog.declined).toEqual([
      {
        conceptIds: ['concept-b'],
        trigger: 'strong-recall-proposal',
        instrumentId: 'inst-sr-9',
        answers: offerEventId,
      },
    ]);
    expect(explainBackOfferLog.declined[0]?.answers).toBe(explainBackOfferLog.offered[0]?.eventId);
  });

  it('with no offer-log port wired the banner still renders and nothing is written; a null event id is never a decline naming nothing', async () => {
    const explainBackOfferLog = fakeExplainBackOfferLog();
    const unwired = new ReviewSession(baseDeps());
    await unwired.start();
    const offer = { instrument: qaFixture(), conceptId: 'concept-b', promptText: 'x' };
    expect(unwired.recordStrongRecallOfferShown(offer)).toBeNull();

    const wired = new ReviewSession(baseDeps({ explainBackOfferLog }));
    await wired.start();
    wired.recordStrongRecallOfferDeclined(offer, null);
    expect(explainBackOfferLog.declined).toEqual([]);
  });
});

describe('a draft refused for a changed source is withheld, never a crash (ol-egov.141.6.27, D-343)', () => {
  it('mcqNext: the stale draft leaves the queue, no rating is logged, the next item is presented, and a truthful notice is offered once', async () => {
    const stale = queueItem(mcqFixture({ draftId: 'draft-stale', instrumentId: 'inst-stale' }));
    const next = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-next' }));
    const reviewLog = fakeReviewLog();
    const draftAcceptPort = fakeDraftAcceptPort();
    vi.mocked(draftAcceptPort.accept).mockRejectedValueOnce(
      new StaleSourceRevisionError('note changed'),
    );
    const session = new ReviewSession(
      baseDeps({ queue: [stale, next], reviewLog, draftAcceptPort }),
    );
    await session.start();
    await session.mcqAnswer(0);

    await expect(session.mcqNext()).resolves.toBeUndefined();

    const vm = session.getViewModel();
    expect(vm.phase).toBe('mcq-open');
    if (vm.phase === 'mcq-open') expect(vm.instrument.instrumentId).toBe('inst-next');
    expect(reviewLog.calls).toEqual([]);
    // Today's guard is note-grain: it does not establish that the passage changed, so no ruled
    // sentence applies (row 41 words only an established passage change) and none is shown.
    expect(session.takeWithheldNotice()).toBeNull();
  });

  // `[D-455]` (row 41): the ruled sentence, exactly, and the answer clause only when submitted.
  it('the ruled sentence, exactly, for an established passage change; the answer clause only when an answer was submitted', () => {
    expect(withheldNoticeText('passage-changed', true)).toBe(
      "The passage this question relies on has changed, so Olea set the question aside and didn't record your answer.",
    );
    expect(withheldNoticeText('passage-changed', false)).toBe(
      'The passage this question relies on has changed, so Olea set the question aside.',
    );
    expect(WITHHELD_PASSAGE_CHANGED_NOTICE).toContain("didn't record your answer");
    expect(WITHHELD_PASSAGE_CHANGED_NO_ANSWER_NOTICE).not.toMatch(/answer/);
  });

  it('a check that could not be completed has its own ruled sentence, never worded as a change; note-only has none', () => {
    for (const submitted of [true, false]) {
      const text = withheldNoticeText('check-failed', submitted);
      expect(text).toBe(
        "Olea couldn't check the changed source, so this question is set aside for now.",
      );
      expect(text).not.toMatch(/has changed|answer/);
      expect(withheldNoticeText('note-changed', submitted)).toBeNull();
    }
    expect(withheldLaterNoticeText('check-failed')).toBeNull();
    expect(withheldLaterNoticeText('note-changed')).toBeNull();
    expect(WITHHELD_PASSAGE_CHANGED_NOTICE).not.toMatch(/\bwe\b/);
  });

  it('mcqNext with an established passage change: the ruled sentence with the answer clause, taken once', async () => {
    const stale = queueItem(mcqFixture({ draftId: 'draft-stale', instrumentId: 'inst-stale' }));
    const next = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-next' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    vi.mocked(draftAcceptPort.accept).mockRejectedValueOnce(
      new StaleSourceRevisionError('passage changed', 'passage'),
    );
    const session = new ReviewSession(baseDeps({ queue: [stale, next], draftAcceptPort }));
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();
    expect(session.takeWithheldNotice()).toBe(WITHHELD_PASSAGE_CHANGED_NOTICE);
    expect(session.takeWithheldNotice()).toBeNull();
  });

  it('a one-tap edit submits no answer, so the line does not say one was not recorded', async () => {
    const stale = queueItem(qaFixture({ draftId: 'draft-qa-stale' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    vi.mocked(draftAcceptPort.accept).mockRejectedValueOnce(
      new StaleSourceRevisionError('passage changed', 'passage'),
    );
    const session = new ReviewSession(
      baseDeps({ queue: [stale], draftAcceptPort, editPort: fakeEditPort() }),
    );
    await session.start();
    await session.acceptEditDraft();
    expect(session.takeWithheldNotice()).toBe(WITHHELD_PASSAGE_CHANGED_NO_ANSWER_NOTICE);
  });

  it('once per session: a later set-aside repeats no full explanation and carries the ruled brief line', async () => {
    const a = queueItem(mcqFixture({ draftId: 'draft-a', instrumentId: 'inst-a' }));
    const b = queueItem(mcqFixture({ draftId: 'draft-b', instrumentId: 'inst-b' }));
    const c = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-c' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    vi.mocked(draftAcceptPort.accept)
      .mockRejectedValueOnce(new StaleSourceRevisionError('passage changed', 'passage'))
      .mockRejectedValueOnce(new StaleSourceRevisionError('passage changed', 'passage'));
    const session = new ReviewSession(baseDeps({ queue: [a, b, c], draftAcceptPort }));
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();
    expect(session.takeWithheldNotice()).toBe(WITHHELD_PASSAGE_CHANGED_NOTICE);
    await session.mcqAnswer(0);
    await session.mcqNext();
    expect(session.takeWithheldNotice()).toBe(
      'Another question has been set aside because its source changed.',
    );
    expect(session.takeWithheldNotice()).toBeNull();
  });

  it('a non-stale accept failure is still surfaced, not swallowed', async () => {
    const item = queueItem(mcqFixture({ draftId: 'draft-x' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    vi.mocked(draftAcceptPort.accept).mockRejectedValueOnce(new Error('disk full'));
    const session = new ReviewSession(baseDeps({ queue: [item], draftAcceptPort }));
    await session.start();
    await session.mcqAnswer(0);
    await expect(session.mcqNext()).rejects.toThrow('disk full');
  });
});

describe('[D-455]/[D-456] presentation-time check: could-not-check (ol-egov.141.89.5.45)', () => {
  it('an unanswered check sets the next question aside with the ruled could-not-check sentence, nothing recorded for it', async () => {
    const a = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-a' }));
    const b = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-b' }));
    const c = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-c' }));
    const check = vi.fn(
      async (id: string) =>
        (id === 'inst-b' ? 'check-failed' : 'clear') as 'clear' | 'check-failed',
    );
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(
      baseDeps({ queue: [a, b, c], reviewLog, checkSourceAtPresentation: check }),
    );
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();
    expect(session.takeWithheldNotice()).toBe(WITHHELD_CHECK_FAILED_NOTICE);
    expect(session.takeWithheldNotice()).toBeNull();
    const vm = session.getViewModel();
    expect(vm.phase).toBe('mcq-open');
    expect(JSON.stringify(vm)).toContain('inst-c');
    expect(check).toHaveBeenCalledWith('inst-b', expect.any(Function));
    expect(WITHHELD_CHECK_FAILED_NOTICE).not.toMatch(/has changed|answer/);
  });

  it('a check that throws reads as could-not-check, never a crash and never a change', async () => {
    const a = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-a' }));
    const b = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-b' }));
    const check = vi.fn(async (id: string) => {
      if (id === 'inst-b') throw new Error('store unreadable');
      return 'clear' as const;
    });
    const session = new ReviewSession(
      baseDeps({ queue: [a, b], checkSourceAtPresentation: check }),
    );
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();
    expect(session.takeWithheldNotice()).toBe(WITHHELD_CHECK_FAILED_NOTICE);
  });

  it('an established change keeps its own sentence beside a could-not-check one in the same session', async () => {
    const stale = queueItem(mcqFixture({ draftId: 'draft-stale', instrumentId: 'inst-stale' }));
    const unanswered = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-u' }));
    const next = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-next' }));
    const draftAcceptPort = fakeDraftAcceptPort();
    vi.mocked(draftAcceptPort.accept).mockRejectedValueOnce(
      new StaleSourceRevisionError('passage changed', 'passage'),
    );
    const check = vi.fn(
      async (id: string) =>
        (id === 'inst-u' ? 'check-failed' : 'clear') as 'clear' | 'check-failed',
    );
    const session = new ReviewSession(
      baseDeps({
        queue: [stale, unanswered, next],
        draftAcceptPort,
        checkSourceAtPresentation: check,
      }),
    );
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();
    // The established change is explained; the unanswered one does not replace it.
    expect(session.takeWithheldNotice()).toBe(WITHHELD_PASSAGE_CHANGED_NOTICE);
    expect(session.getViewModel().phase).toBe('mcq-open');
  });

  it('a suspended outcome drops the item silently and shows the next', async () => {
    const a = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-a' }));
    const b = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-b' }));
    const c = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-c' }));
    const check = vi.fn(
      async (id: string) => (id === 'inst-b' ? 'suspended' : 'clear') as 'clear' | 'suspended',
    );
    const session = new ReviewSession(
      baseDeps({ queue: [a, b, c], checkSourceAtPresentation: check }),
    );
    await session.start();
    await session.mcqAnswer(0);
    await session.mcqNext();
    expect(session.takeWithheldNotice()).toBeNull();
    expect(session.currentItem?.instrument.instrumentId).toBe('inst-c');
  });

  it('absent check: every item shows, as before', async () => {
    const a = queueItem(mcqFixture({ draftId: null, instrumentId: 'inst-a' }));
    const session = new ReviewSession(baseDeps({ queue: [a] }));
    await session.start();
    expect(session.getViewModel().phase).toBe('mcq-open');
    expect(session.takeWithheldNotice()).toBeNull();
  });
});

describe('[D-515] a pending draft on a changed non-markdown source is not shown (ol-egov.141.89.5.73)', () => {
  it('a draft the draft check fails is set aside with the could-not-check sentence; a clear one shows', async () => {
    const bad = queueItem(mcqFixture({ draftId: 'draft-bad', instrumentId: 'draft-bad' }));
    const good = queueItem(mcqFixture({ draftId: 'draft-good', instrumentId: 'draft-good' }));
    const checkDraft = vi.fn(
      async (id: string) =>
        (id === 'draft-bad' ? 'check-failed' : 'clear') as 'clear' | 'check-failed',
    );
    const settled = vi.fn(async () => 'clear' as const);
    const session = new ReviewSession(
      baseDeps({
        queue: [bad, good],
        checkSourceAtPresentation: settled,
        checkDraftSourceAtPresentation: checkDraft,
      }),
    );
    await session.start();
    expect(checkDraft).toHaveBeenCalledWith('draft-bad');
    expect(session.takeWithheldNotice()).toBe(WITHHELD_CHECK_FAILED_NOTICE);
    expect(JSON.stringify(session.getViewModel())).toContain('draft-good');
    expect(settled).not.toHaveBeenCalled();
  });

  it('a draft check that throws reads as could-not-check', async () => {
    const bad = queueItem(mcqFixture({ draftId: 'draft-bad', instrumentId: 'draft-bad' }));
    const session = new ReviewSession(
      baseDeps({
        queue: [bad],
        checkDraftSourceAtPresentation: async () => {
          throw new Error('boom');
        },
      }),
    );
    await session.start();
    expect(session.takeWithheldNotice()).toBe(WITHHELD_CHECK_FAILED_NOTICE);
  });
});

describe('[D-517] — a recall review records the support actually shown (F2.20, [D-362])', () => {
  it.each([
    ['qa', queueItem(qaFixture({ instrumentId: 'q1' }))],
    ['cloze', queueItem(clozeFixture({ instrumentId: 'c1' }))],
  ] as const)(
    'a %s item offered "prompted" at composition, with no prompt on screen, records independent',
    async (_kind, item) => {
      const offered = {
        ...item,
        instrument: {
          ...item.instrument,
          supportLevel: { level: 'prompted', provenance: 'evidence-thin' },
        },
      } as typeof item;
      const reviewLog = fakeReviewLog();
      const session = new ReviewSession(baseDeps({ queue: [offered], reviewLog }));
      await session.start();
      session.reveal();
      await session.rate('good');

      expect(reviewLog.calls).toHaveLength(1);
      expect(reviewLog.calls[0]?.supportLevel).toEqual({
        level: 'independent',
        provenance: 'not-offered',
      });
    },
  );

  it('an item with no chooser decision still records no support level', async () => {
    const reviewLog = fakeReviewLog();
    const session = new ReviewSession(
      baseDeps({ queue: [queueItem(qaFixture({ instrumentId: 'q2' }))], reviewLog }),
    );
    await session.start();
    session.reveal();
    await session.rate('good');
    expect(Object.hasOwn(reviewLog.calls[0] ?? {}, 'supportLevel')).toBe(false);
  });
});
