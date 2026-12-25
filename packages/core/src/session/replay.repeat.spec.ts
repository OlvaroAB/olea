import type { ReviewLogEntry } from 'olea-contracts';
import { describe, expect, it } from 'vitest';
import { readReviewLogContents } from '../review-log/reading.js';
import { suspendedInstrumentIds } from '../review-log/suspension.js';
import { createFsrsScheduler } from '../scheduler/fsrs-scheduler.js';
import { replaySchedulerStates } from './replay.js';

const answer = {
  schemaVersion: 6,
  kind: 'review',
  eventId: 'a',
  timestamp: '2026-08-10T09:00:00.000Z',
  instrumentId: 'qa:imbrication:1',
  instrumentType: 'qa',
  conceptIds: ['imbrication'],
  rating: 'good',
  wasUnsure: false,
  durationMs: 1200,
} as unknown as ReviewLogEntry;

// PROTECTION. Input: one answer handed in twice. Result without it: the
// scheduler counts two reviews and pushes the card further out.
describe('replaySchedulerStates — a repeated event', () => {
  it('counts one answer once', () => {
    const scheduler = createFsrsScheduler();
    const once = replaySchedulerStates([answer], scheduler);
    const twice = replaySchedulerStates([answer, { ...answer }], scheduler);
    expect(twice.states).toEqual(once.states);
    expect(twice.replayedCount).toBe(1);
  });
});

describe('what a repeat, a pair and a tie do to her card dates', () => {
  const selectionContext = {
    dueState: 'due',
    examProximity: null,
    yieldRank: null,
    instrumentTypesOffered: ['qa'],
    planVersion: null,
  };
  const review = (overrides: Record<string, unknown>) =>
    JSON.stringify({ ...answer, selectionContext, ...overrides });
  const file = (device: string, ...lines: string[]) => ({
    path: `.olea/reviews/2026-08-10.${device}.jsonl`,
    content: lines.map((line) => `${line}\n`).join(''),
  });
  const datesOf = (...files: ReturnType<typeof file>[]) =>
    replaySchedulerStates(readReviewLogContents(files).records, createFsrsScheduler()).states;

  const before = review({ eventId: 'before', timestamp: '2026-08-01T09:00:00.000Z' });

  it('an answer written again under its id leaves the dates of the answer as first written', () => {
    const again = review({ timestamp: '2026-08-10T21:00:00.000Z', durationMs: 90000 });
    expect(datesOf(file('laptop', before, review({}), again))).toEqual(
      datesOf(file('laptop', before, review({}))),
    );
  });

  // PROTECTION. Input: "good", saved without her knowing, then "again". Result without it: the
  // question moves away on a choice she took back.
  it('a second choice for one answer gives the dates of that choice, made at the first time', () => {
    const second = review({ timestamp: '2026-08-10T09:00:30.000Z', rating: 'again' });
    expect(datesOf(file('laptop', before, review({}), second))).toEqual(
      datesOf(file('laptop', before, review({ rating: 'again' }))),
    );
  });

  it('two entries of one time that contradict each other leave the dates as they were before both', () => {
    const other = review({ rating: 'again' });
    expect(datesOf(file('laptop', before, review({})), file('phone', other))).toEqual(
      datesOf(file('laptop', before)),
    );
  });

  // PROTECTION. Input: two devices answer one card, and set it aside and back,
  // in the same instant. Result without it: which file is read first decides.
  it('two devices at one instant give one answer, whichever file is read first', () => {
    const toggle = (kind: string, eventId: string) =>
      JSON.stringify({
        schemaVersion: 6,
        kind,
        eventId,
        timestamp: answer.timestamp,
        instrumentId: 'qa:imbrication:1',
        conceptIds: ['imbrication'],
      });
    const laptop = file(
      'laptop',
      review({ eventId: 'z', rating: 'again' }),
      toggle('suspend', 'y'),
    );
    const phone = file('phone', review({ eventId: 'b' }), toggle('unsuspend', 'x'));
    expect(datesOf(laptop, phone)).toEqual(datesOf(phone, laptop));
    const suspended = (...files: ReturnType<typeof file>[]) =>
      suspendedInstrumentIds(readReviewLogContents(files).records);
    expect(suspended(laptop, phone)).toEqual(suspended(phone, laptop));
    expect(readReviewLogContents([laptop, phone])).toEqual(readReviewLogContents([phone, laptop]));
  });
});
