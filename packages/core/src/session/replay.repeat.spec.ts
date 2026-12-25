import type { ReviewLogEntry } from 'olea-contracts';
import { describe, expect, it } from 'vitest';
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
