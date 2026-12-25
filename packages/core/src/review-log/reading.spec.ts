import { describe, expect, it } from 'vitest';
import { readReviewLogContents } from './reading.js';

const AT = '2026-08-10T09:00:00.000Z';

function line(eventId: string, overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    schemaVersion: 6,
    kind: 'review',
    eventId,
    timestamp: AT,
    instrumentId: 'qa:imbrication:1',
    instrumentType: 'qa',
    conceptIds: ['imbrication'],
    rating: 'good',
    wasUnsure: false,
    durationMs: 1200,
    selectionContext: {
      dueState: 'due',
      examProximity: null,
      yieldRank: null,
      instrumentTypesOffered: ['qa'],
      planVersion: null,
    },
    ...overrides,
  });
}

function dispute(eventId: string): string {
  return JSON.stringify({
    schemaVersion: 6,
    kind: 'dispute',
    eventId,
    timestamp: AT,
    claimKind: 'grade',
    claimRendering: 'explain-back-grade',
    conceptIds: ['imbrication'],
    instrumentId: 'qa:imbrication:1',
    evidenceBasis: 'basis',
    effect: 'quarantined',
  });
}

const laptop = (...lines: string[]) => ({
  path: '.olea/reviews/2026-08-10.laptop.jsonl',
  content: `${lines.join('\n')}\n`,
});
const phone = (...lines: string[]) => ({
  path: '.olea/reviews/2026-08-10.phone.jsonl',
  content: `${lines.join('\n')}\n`,
});
const ids = (reading: ReturnType<typeof readReviewLogContents>) =>
  reading.records.map((record) => record.eventId);

describe('readReviewLogContents', () => {
  it('counts an event once, whether it repeats within a file or across files', () => {
    const reading = readReviewLogContents([laptop(line('a'), line('a')), phone(line('a'))]);
    expect(ids(reading)).toEqual(['a']);
    expect(reading.duplicateEventIds).toEqual(['a']);
  });

  // PROTECTION. Input: two devices' events at one instant, ids in the other
  // order from the device names. Result without it: ordered by id alone.
  it('breaks a same-instant tie by the device named in the file, whatever order it was read in', () => {
    const files = [laptop(line('zzz')), phone(line('aaa'))];
    expect(ids(readReviewLogContents(files))).toEqual(['zzz', 'aaa']);
    expect(ids(readReviewLogContents([...files].reverse()))).toEqual(['zzz', 'aaa']);
  });

  it('refuses two different events under one id, as the merge does', () => {
    expect(() =>
      readReviewLogContents([laptop(line('a')), phone(line('a', { rating: 'again' }))]),
    ).toThrow(/appears twice with different content/);
  });

  it('returns a dispute once, apart from the review events', () => {
    const reading = readReviewLogContents([laptop(line('a'), dispute('d')), phone(dispute('d'))]);
    expect(ids(reading)).toEqual(['a']);
    expect(reading.disputes.map((record) => record.eventId)).toEqual(['d']);
  });

  it('reports a cut-off line and a later-version line with their file, and keeps the rest', () => {
    const cut = { ...laptop(line('a')), content: `${line('a')}\n${line('b').slice(0, 40)}` };
    const reading = readReviewLogContents([
      cut,
      phone(line('c', { schemaVersion: 99 }), line('d')),
    ]);
    expect(ids(reading)).toEqual(['a', 'd']);
    expect(reading.invalidLines.map(({ path, line: bad }) => [path, bad.lineNumber])).toEqual([
      [cut.path, 2],
      ['.olea/reviews/2026-08-10.phone.jsonl', 1],
    ]);
    expect(reading.invalidLines[1]?.line.reason).toMatch(/schemaVersion 99/);
  });

  it('reads no files as an empty log', () => {
    expect(readReviewLogContents([])).toEqual({
      records: [],
      disputes: [],
      invalidLines: [],
      duplicateEventIds: [],
    });
  });
});
