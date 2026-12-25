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

  // PROTECTION. Input: an answer written again under its id with a new time.
  // Result without it: the whole log cannot be read, or it is counted twice.
  it('reads an answer that was written again once, and names both lines', () => {
    const again = line('a', { timestamp: '2026-08-10T09:00:20.000Z', durationMs: 21200 });
    const file = laptop(line('a'), line('b'), again);
    const reading = readReviewLogContents([file]);
    expect(ids(reading)).toEqual(['a', 'b']);
    expect(reading.records[0]?.timestamp).toBe(AT);
    expect(reading.invalidLines).toEqual([]);
    expect(reading.conflicts).toHaveLength(1);
    expect(reading.conflicts[0]?.eventId).toBe('a');
    expect(reading.conflicts[0]?.counted?.timestamp).toBe(AT);
    expect(
      reading.conflicts[0]?.lines.map(({ path, line: bad }) => [path, bad.lineNumber, bad.raw]),
    ).toEqual([
      [file.path, 1, line('a')],
      [file.path, 3, again],
    ]);
  });

  // PROTECTION. Input: "good" saved without her knowing, then "again", also after midnight in the
  // next day's file. Result without it: her last choice is dropped, or the answer counts twice.
  it('reads two choices for one answer as the last of them, at the first time, and names both lines', () => {
    const next = {
      path: '.olea/reviews/2026-08-11.laptop.jsonl',
      content: `${line('a', { timestamp: '2026-08-11T00:00:05.000Z', rating: 'again' })}\n`,
    };
    for (const files of [
      [laptop(line('a'), line('b')), next],
      [next, laptop(line('a'), line('b'))],
    ]) {
      const reading = readReviewLogContents(files);
      expect(ids(reading)).toEqual(['a', 'b']);
      expect(reading.records[0]).toMatchObject({ rating: 'again', timestamp: AT });
      expect(reading.invalidLines).toEqual([]);
      expect(reading.conflicts.map(({ lines }) => lines.length)).toEqual([2]);
    }
  });

  // PROTECTION. Input: two entries under one id and one time that contradict each other.
  // Result without it: she is told one of them, whichever file was read first.
  it('counts neither of two entries that contradict each other, reports both, and keeps the rest', () => {
    const files = [laptop(line('a'), line('b')), phone(line('c'), line('a', { rating: 'again' }))];
    const reading = readReviewLogContents(files);
    expect(ids(reading)).toEqual(['b', 'c']);
    expect(reading.conflicts.map(({ eventId, counted }) => [eventId, counted])).toEqual([
      ['a', null],
    ]);
    expect(reading.invalidLines.map(({ path, line: bad }) => [path, bad.lineNumber])).toEqual([
      ['.olea/reviews/2026-08-10.laptop.jsonl', 1],
      ['.olea/reviews/2026-08-10.phone.jsonl', 2],
    ]);
    expect(ids(readReviewLogContents([...files].reverse()))).toEqual(['b', 'c']);
  });

  it('counts neither when an answer and a contest carry one id', () => {
    const reading = readReviewLogContents([laptop(line('a'), dispute('a'), dispute('d'))]);
    expect(ids(reading)).toEqual([]);
    expect(reading.disputes.map((record) => record.eventId)).toEqual(['d']);
    expect(reading.invalidLines).toHaveLength(2);
  });

  it('does not take an entry that only mentions an id for one that carries it', () => {
    const named = dispute('d').replace('"evidenceBasis"', '"reviewId":"a","evidenceBasis"');
    const reading = readReviewLogContents([
      laptop(line('a'), named, line('a', { rating: 'again' })),
    ]);
    expect(reading.disputes.map((record) => record.reviewId)).toEqual(['a']);
    expect(reading.conflicts[0]?.lines.map(({ line: bad }) => bad.lineNumber)).toEqual([1, 3]);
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
      conflicts: [],
    });
  });
});
