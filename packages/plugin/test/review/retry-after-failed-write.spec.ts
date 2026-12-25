/**
 * One answer, tapped again after a write that did not go through, is one entry
 * in her review log (`ol-egov.141.89.122.213.202.68`). The two real writers and
 * the one real reading over one in-memory vault. Synthetic fixtures only.
 */
import { readReviewLogHistory, reviewLogPath } from 'olea-core';
import { describe, expect, it } from 'vitest';
import { createVaultGradeContestPort } from '../../src/review/contest.js';
import { createVaultReviewLogPort } from '../../src/review/ports.js';
import { ReviewSession, type ReviewSessionDeps } from '../../src/review/session.js';
import { failingVault } from './failing-vault.js';
import {
  fakeDraftAcceptPort,
  fakeEditPort,
  fakeNoteExists,
  fakeScheduler,
  fakeSuspendPort,
  fixedClock,
  mcqFixture,
  qaFixture,
  queueItem,
} from './fixtures.js';
import type { MemoryVault } from './memory-vault.js';

const DEVICE = 'device-1';
const CONTESTED_AT = '2026-08-21T09:00:00+02:00';
const FIRST_TAP = '2026-08-21T09:05:00+02:00';

/** A quiz item whose wrong options say what believing them means, so a wrong pick writes a second entry. */
const QUIZ = mcqFixture({
  options: [
    { id: 'a', label: 'A letter', correct: true },
    {
      id: 'b',
      label: 'A textbook',
      correct: false,
      believes: 'a belief',
      source_says: 'the source',
    },
  ],
});

function sessionOver(
  vault: MemoryVault,
  clock: ReturnType<typeof fixedClock>,
  overrides: Partial<ReviewSessionDeps> = {},
): ReviewSession {
  return new ReviewSession({
    queue: [queueItem(QUIZ)],
    scheduler: fakeScheduler(),
    reviewLog: createVaultReviewLogPort(vault, DEVICE, clock.now),
    gradeContestPort: createVaultGradeContestPort(vault, DEVICE, () => CONTESTED_AT),
    suspendPort: fakeSuspendPort(),
    editPort: fakeEditPort(),
    noteExists: fakeNoteExists(),
    clock,
    draftAcceptPort: fakeDraftAcceptPort(),
    ...overrides,
  });
}

/** What her log says, by the one reading; and that no line of it was lost to a reader. */
async function readLog(vault: MemoryVault) {
  const history = await readReviewLogHistory(vault);
  expect(history.invalidLines).toEqual([]);
  expect(history.conflicts).toEqual([]);
  return {
    reviews: history.entries.filter((entry) => entry.kind === 'review'),
    observed: history.entries.filter((entry) => entry.kind === 'misconception-observed'),
    disputes: history.disputes,
  };
}

describe('Next tapped again after a write that failed', () => {
  // PROTECTION. Input: a contested answer whose own entry was written and whose
  // second entry was not, then Next again. Result without it: two different
  // entries under one id.
  it('writes a contested answer once, and the entry that was missing', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    const session = sessionOver(vault, clock);
    await session.start();
    await session.mcqAnswer(1);
    await session.contestGrade();
    vault.failNextWriteNaming('misconception-observed');
    await expect(session.mcqNext()).rejects.toThrow('vault write failed');
    clock.advance(20_000);
    await session.mcqNext();

    const log = await readLog(vault);
    expect(log.reviews).toHaveLength(1);
    expect(log.reviews[0]?.eventId).toBe(log.disputes[0]?.reviewId);
    // The answer keeps the time she gave it, not the time of the retry.
    expect(Date.parse(log.reviews[0]?.timestamp ?? '')).toBe(Date.parse(FIRST_TAP));
    expect(log.observed).toHaveLength(1);
    expect(log.observed[0]).toMatchObject({ reviewEventId: log.reviews[0]?.eventId });
    expect(session.getViewModel().phase).toBe('complete');
  });

  // PROTECTION. Input: the same, for an answer nobody contested. Result without
  // it: two entries with two ids, so one answer is counted and scheduled twice.
  it('writes an answer nobody contested once too', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    const session = sessionOver(vault, clock);
    await session.start();
    await session.mcqAnswer(1);
    vault.failNextWriteNaming('misconception-observed');
    await expect(session.mcqNext()).rejects.toThrow('vault write failed');
    clock.advance(20_000);
    await session.mcqNext();

    const log = await readLog(vault);
    expect(log.reviews).toHaveLength(1);
    expect(log.observed).toHaveLength(1);
  });

  // PROTECTION. Input: a write that reached the file and was reported as failed.
  // Result without it: she stays on an answered question and answers it again.
  it('goes on when the write landed and still threw', async () => {
    const vault = failingVault();
    const session = sessionOver(vault, fixedClock(FIRST_TAP), { queue: [queueItem(qaFixture())] });
    await session.start();
    session.reveal();
    vault.failNextWriteNaming('"kind":"review"', 'landed');
    await session.rate('good');

    expect((await readLog(vault)).reviews).toHaveLength(1);
    expect(session.getViewModel().phase).toBe('complete');
  });

  // PROTECTION. Input: a save nobody could look into, then another choice for the same answer.
  // Result without it: that choice is dropped without a word, or counts as a second answer.
  it('takes her last choice for one answer, at the time she first gave it', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    const session = sessionOver(vault, clock, { queue: [queueItem(qaFixture())] });
    await session.start();
    session.reveal();
    vault.failNextWriteNaming('"kind":"review"', 'unread');
    await expect(session.rate('hard')).rejects.toThrow('vault write failed');
    clock.advance(20_000);
    await session.rate('good');

    const { entries } = await readReviewLogHistory(vault);
    expect(entries).toMatchObject([{ kind: 'review', rating: 'good', wasUnsure: false }]);
    expect(Date.parse(entries[0]?.timestamp ?? '')).toBe(Date.parse(FIRST_TAP));
  });

  // PROTECTION. Input: the same for a quiz question, where she adds "wasn't sure" before the second
  // Next. Result without it: her doubt is lost, or the wrong pick is noted for another answer.
  it('takes "wasn\'t sure" added before the second Next', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    const session = sessionOver(vault, clock);
    await session.start();
    await session.mcqAnswer(1);
    vault.failNextWriteNaming('"kind":"review"', 'unread');
    await expect(session.mcqNext()).rejects.toThrow('vault write failed');
    clock.advance(24 * 60 * 60 * 1000);
    session.mcqToggleGuessed();
    await session.mcqNext();

    const { entries } = await readReviewLogHistory(vault);
    const [answer] = entries.filter((entry) => entry.kind === 'review');
    expect(entries.filter((entry) => entry.kind === 'review')).toHaveLength(1);
    expect(answer?.wasUnsure).toBe(true);
    expect(entries.filter((entry) => entry.kind === 'misconception-observed')).toMatchObject([
      { reviewEventId: answer?.eventId, timestamp: answer?.timestamp },
    ]);
  });

  // PROTECTION. Input: the retry comes after midnight, so it would go into the
  // next day's file. Result without it: the answer stands in two files.
  it('writes the answer once when the retry falls on the next day', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    const session = sessionOver(vault, clock);
    await session.start();
    await session.mcqAnswer(1);
    await session.contestGrade();
    vault.failNextWriteNaming('misconception-observed');
    await expect(session.mcqNext()).rejects.toThrow('vault write failed');
    clock.advance(24 * 60 * 60 * 1000);
    await session.mcqNext();

    const log = await readLog(vault);
    expect(log.reviews).toHaveLength(1);
    expect(log.observed).toHaveLength(1);
    // Both entries of the one answer stand in the file of the day she gave it.
    expect([...new Set(vault.writes)]).toEqual([reviewLogPath('2026-08-21', DEVICE)]);
  });

  // PROTECTION. Input: Next tapped twice before the first write is done. Result
  // without it: both taps write the answer.
  it('writes a contested answer once when Next is tapped twice at once', async () => {
    const vault = failingVault();
    const session = sessionOver(vault, fixedClock(FIRST_TAP));
    await session.start();
    await session.mcqAnswer(1);
    await session.contestGrade();
    await Promise.all([session.mcqNext(), session.mcqNext()]);

    const log = await readLog(vault);
    expect(log.reviews).toHaveLength(1);
    expect(log.observed).toHaveLength(1);
  });

  // PROTECTION. Input: the item gets its lasting id at the write that then
  // fails. Result without it: the retry no longer finds the id the contest
  // named, and writes the answer again under another.
  it('keeps the id the contest named when the item was given its lasting id in between', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    const session = sessionOver(vault, clock, {
      stampOnFirstSight: async () => ({ instrumentId: 'mcq-stamped-1' }),
    });
    await session.start();
    await session.mcqAnswer(1);
    await session.contestGrade();
    vault.failNextWriteNaming('misconception-observed');
    await expect(session.mcqNext()).rejects.toThrow('vault write failed');
    clock.advance(20_000);
    await session.mcqNext();

    const log = await readLog(vault);
    expect(log.reviews.map((review) => review.eventId)).toEqual([log.disputes[0]?.reviewId]);
  });

  // PROTECTION. Input: the item can be given its lasting id at the second try
  // and could not at the first. Result without it: the answer stands under the
  // first id, the retry asks for another, and she cannot get past the item.
  it('goes on when the item could be given its lasting id only at the retry', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    let asked = 0;
    const session = sessionOver(vault, clock, {
      stampOnFirstSight: async (instrumentId) => {
        asked += 1;
        return { instrumentId: asked === 1 ? instrumentId : 'mcq-stamped-1' };
      },
    });
    await session.start();
    await session.mcqAnswer(1);
    vault.failNextWriteNaming('misconception-observed');
    await expect(session.mcqNext()).rejects.toThrow('vault write failed');
    clock.advance(20_000);
    await session.mcqNext();

    const log = await readLog(vault);
    expect(log.reviews).toHaveLength(1);
    expect(log.observed.map((entry) => entry.instrumentId)).toEqual(
      log.reviews.map((entry) => entry.instrumentId),
    );
    expect(session.getViewModel().phase).toBe('complete');
  });

  // PROTECTION. Input: Next tapped twice while the item gets its lasting id;
  // the second ask finds the note already marked and hands back the old id.
  // Result without it: the two taps name two instruments for one answer.
  it('asks for the lasting id once when Next is tapped twice at once', async () => {
    const vault = failingVault();
    let asked = 0;
    const session = sessionOver(vault, fixedClock(FIRST_TAP), {
      stampOnFirstSight: async (instrumentId) => {
        asked += 1;
        return { instrumentId: asked === 1 ? 'mcq-stamped-1' : instrumentId };
      },
    });
    await session.start();
    await session.mcqAnswer(1);
    await Promise.all([session.mcqNext(), session.mcqNext()]);

    const log = await readLog(vault);
    expect(log.reviews.map((entry) => entry.instrumentId)).toEqual(['mcq-stamped-1']);
    expect(log.observed).toHaveLength(1);
  });

  it('asks for the lasting id again when asking for it was what failed', async () => {
    const vault = failingVault();
    let asked = 0;
    const session = sessionOver(vault, fixedClock(FIRST_TAP), {
      stampOnFirstSight: async () => {
        asked += 1;
        if (asked === 1) throw new Error('note could not be read');
        return { instrumentId: 'mcq-stamped-1' };
      },
    });
    await session.start();
    await session.mcqAnswer(1);
    await expect(session.mcqNext()).rejects.toThrow('note could not be read');
    await session.mcqNext();

    const log = await readLog(vault);
    expect(log.reviews.map((entry) => entry.instrumentId)).toEqual(['mcq-stamped-1']);
  });

  it('still writes the same card answered twice as two answers', async () => {
    const vault = failingVault();
    const clock = fixedClock(FIRST_TAP);
    const session = sessionOver(vault, clock, { queue: [queueItem(QUIZ), queueItem(QUIZ)] });
    await session.start();
    await session.mcqAnswer(1);
    await session.mcqNext();
    clock.advance(60_000);
    await session.mcqAnswer(1);
    await session.mcqNext();

    const log = await readLog(vault);
    expect(log.reviews).toHaveLength(2);
    expect(log.observed).toHaveLength(2);
  });
});
