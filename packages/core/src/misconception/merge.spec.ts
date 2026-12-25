import { describe, expect, it } from 'vitest';
import { mergeMisconceptionEvents } from './merge.js';
import type { MisconceptionEvent } from './types.js';

function event(overrides: Partial<MisconceptionEvent> = {}): MisconceptionEvent {
  return {
    schemaVersion: 1,
    kind: 'observed',
    eventId: 'e1',
    timestamp: '2026-08-16T09:00:00-04:00',
    originInstrumentId: 'explain-back:concept-alpha:1',
    originReviewEventId: null,
    misconceptionId: 'm-1',
    conceptId: 'concept-alpha',
    confusedWithConceptId: null,
    statement: 'Believes X always implies Y.',
    correction: 'X implies Y only under condition Z.',
    citation: { path: 'Courses/Sample/notes.md', blockIndex: 1 },
    ...overrides,
  } as MisconceptionEvent;
}

describe('mergeMisconceptionEvents', () => {
  it('dedupes identical events sharing an eventId across two device sources', () => {
    const a = event({ eventId: 'e1' });
    const b = { ...a };
    const result = mergeMisconceptionEvents([a], [b]);
    expect(result.events).toHaveLength(1);
    expect(result.duplicateEventIds).toEqual(['e1']);
  });

  it('is commutative: merge(a, b) === merge(b, a)', () => {
    const a = event({ eventId: 'e1', timestamp: '2026-08-16T09:00:00-04:00' });
    const b = event({
      eventId: 'e2',
      timestamp: '2026-08-16T10:00:00-04:00',
      misconceptionId: 'm-2',
    });
    const forward = mergeMisconceptionEvents([a], [b]);
    const backward = mergeMisconceptionEvents([b], [a]);
    expect(forward.events).toEqual(backward.events);
  });

  it('is idempotent: merge(a, b, a, b) === merge(a, b)', () => {
    const a = event({ eventId: 'e1' });
    const b = event({ eventId: 'e2', misconceptionId: 'm-2' });
    const once = mergeMisconceptionEvents([a], [b]);
    const repeated = mergeMisconceptionEvents([a], [b], [a], [b]);
    expect(repeated.events).toEqual(once.events);
  });

  // PROTECTION. Input: two different entries under one eventId (ol-egov.141.89.122.213.202.52).
  // Result without it: one of them is claimed about her, or none of her misconceptions can be read.
  it('counts neither of two different entries under one eventId, names the id, and keeps the rest', () => {
    const a = event({ eventId: 'e1', statement: 'First wording.' });
    const b = event({ eventId: 'e1', statement: 'Different wording, same id.' });
    const rest = event({ eventId: 'e2', misconceptionId: 'm-2' });
    for (const files of [
      [[a, rest], [b]],
      [[b], [rest, a], [a]],
    ]) {
      const result = mergeMisconceptionEvents(...files);
      expect(result.events).toEqual([rest]);
      expect(result.conflictingEventIds).toEqual(['e1']);
    }
    expect(mergeMisconceptionEvents([a, rest], [a]).conflictingEventIds).toEqual([]);
  });

  it('sorts merged output by timestamp instant, then eventId as a stable tiebreak', () => {
    const later = event({ eventId: 'e2', timestamp: '2026-08-17T09:00:00-04:00' });
    const earlier = event({ eventId: 'e1', timestamp: '2026-08-16T09:00:00-04:00' });
    const result = mergeMisconceptionEvents([later], [earlier]);
    expect(result.events.map((e) => e.eventId)).toEqual(['e1', 'e2']);
  });

  it('handles zero sources without throwing', () => {
    expect(mergeMisconceptionEvents().events).toEqual([]);
  });
});
