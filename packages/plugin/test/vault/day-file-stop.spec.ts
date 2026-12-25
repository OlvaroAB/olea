/**
 * A save that stops halfway, under the real writers and the source main.ts builds
 * (`ol-egov.141.89.122.213.202.52`, C5.2, INV-2). The host is the fake of
 * hidden-path-fallback.fake.ts: a call that replaces a file empties it first, a call that appends
 * leaves what was there. Every id and concept here is invented.
 */

import { readFileSync } from 'node:fs';
import type { App } from 'obsidian';
import {
  appendReviewLogRecord,
  parseReviewLog,
  type ReviewLogRecordInput,
  reviewLogPath,
} from 'olea-core';
import { describe, expect, it, vi } from 'vitest';

vi.mock('obsidian', () => ({ TFile: class TFile {} }));

import { OleaLayerWriteSeal } from '../../src/privacy/olea-layer-write-seal.js';
import { ObsidianSource } from '../../src/vault/obsidian-source.js';
import {
  type FakeHost,
  type Fault,
  hidingHost,
  indexingHost,
  NOTE,
} from './hidden-path-fallback.fake.js';

/** What main.ts builds: one ObsidianSource inside the seal. A new one is the next start. */
function start(host: FakeHost): OleaLayerWriteSeal {
  return new OleaLayerWriteSeal(new ObsidianSource({ vault: host.vault } as unknown as App));
}

function answer(n: number): ReviewLogRecordInput {
  return {
    timestamp: `2026-09-25T20:${String(n).padStart(2, '0')}:00-04:00`,
    instrumentId: `qa:synthetic-concept:${n}`,
    instrumentType: 'qa',
    conceptIds: ['synthetic-concept'],
    rating: 'good',
    wasUnsure: false,
    durationMs: 3000,
    selectionContext: {
      dueState: 'due',
      examProximity: null,
      yieldRank: null,
      instrumentTypesOffered: ['qa'],
      planVersion: null,
    },
  };
}

const PATH = reviewLogPath('2026-09-25', 'desktop');

function save(source: OleaLayerWriteSeal, n: number) {
  return appendReviewLogRecord(source, answer(n), {
    deviceId: 'desktop',
    generateEventId: () => `event-${n}`,
  });
}

function ids(host: FakeHost): string[] {
  return parseReviewLog(host.text(PATH) ?? '').records.map((record) => record.eventId);
}

const upTo = (n: number) => Array.from({ length: n }, (_, i) => `event-${i + 1}`);

async function nineAnswers(host: FakeHost): Promise<OleaLayerWriteSeal> {
  const source = start(host);
  for (let n = 1; n <= 9; n += 1) await save(source, n);
  return source;
}

for (const [name, makeHost] of [
  ['hides', hidingHost],
  ['knows', indexingHost],
] as const) {
  describe(`the day file on a host whose index ${name} dot paths`, () => {
    it('keeps the nine answers when the save of the tenth stops halfway', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);
      const before = host.text(PATH);

      host.fault = 'stops';
      await expect(save(source, 10)).rejects.toThrow('ENOSPC');

      expect(ids(host)).toEqual(upTo(9));
      expect(host.text(PATH)?.startsWith(before as string)).toBe(true);
    });

    it('takes the tenth at the next start, once, and leaves no other file', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);
      host.fault = 'stops';
      await expect(save(source, 10)).rejects.toThrow();
      host.fault = undefined;

      const next = start(host);
      await save(next, 10);
      await save(next, 10);

      expect(ids(host)).toEqual(upTo(10));
      expect(parseReviewLog(host.text(PATH) ?? '').invalidLines).toHaveLength(1);
      expect([...host.files.keys()]).toEqual([PATH]);
    });

    it('leaves the file as it was when another program holds it, and says so', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);
      const before = host.text(PATH);

      host.fault = 'held' satisfies Fault;
      await expect(save(source, 10)).rejects.toThrow('EBUSY');

      expect(host.text(PATH)).toBe(before);
    });

    it('sends a saved day file only the new line, and writes it anew never', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);
      host.calls.length = 0;

      await save(source, 10);

      expect(host.callsTo('adapter.write', 'vault.modify', 'vault.create ')).toEqual([]);
      expect(host.callsTo('adapter.append', 'vault.append')).toHaveLength(1);
    });

    it('does not write over a day file that reads as empty while it holds lines', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);
      const hidden = vi.spyOn(source, 'read').mockResolvedValueOnce('');

      await save(source, 10);
      hidden.mockRestore();

      expect(ids(host)).toEqual(upTo(10));
    });

    it('adds nothing to the day file while a full delete holds the seal', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);
      const before = host.text(PATH);
      const seal = await source.seal();

      await save(source, 10);

      expect(host.text(PATH)).toBe(before);
      seal.release();
    });

    it('refuses to add to a note of hers', async () => {
      const host = makeHost();
      host.seed(NOTE, 'her words');
      const source = start(host);

      await expect(source.append?.(NOTE, 'a line')).rejects.toThrow('hidden path');

      expect(host.text(NOTE)).toBe('her words');
    });

    it('counts a save that reports an error after its line is out', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);
      host.fault = 'lands-then-throws';

      await save(source, 10);

      expect(ids(host)).toEqual(upTo(10));
    });

    it('keeps both of two saves that start together', async () => {
      const host = makeHost();
      const source = await nineAnswers(host);

      await Promise.all([save(source, 10), save(source, 11)]);

      expect(ids(host)).toEqual(upTo(11));
    });

    it('says a first save of a day was not made, and takes it on the second try', async () => {
      const host = makeHost();
      const source = start(host);

      host.fault = 'stops';
      await expect(save(source, 1)).rejects.toThrow();
      expect(ids(host)).toEqual([]);
      host.fault = undefined;
      await save(source, 1);

      expect(ids(host)).toEqual(['event-1']);
    });
  });
}

/** Every module that keeps a many-line log under `.olea/`. */
const LOG_WRITERS = [
  '../../../core/src/review-log/write.ts',
  '../../../core/src/misconception/write.ts',
  '../../../core/src/study-session/composition-log.ts',
  '../../../core/src/today/course-cutoff-log.ts',
  '../../../core/src/outcome/scope-reading-log.ts',
  '../../../core/src/ingestion/unit-manifest/log.ts',
  '../../src/session/composition-write-reconciliation.ts',
  '../../src/spend/vault-spend-ledger.ts',
];

describe('every line-log writer adds its lines, and replaces no log', () => {
  for (const file of LOG_WRITERS) {
    it(file.replace(/^(\.\.\/)+/, ''), () => {
      const text = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(text).toMatch(/\baddLines(AndLook)?\(/);
      expect(text).not.toMatch(/\bvault\.write\(/);
    });
  }
});
