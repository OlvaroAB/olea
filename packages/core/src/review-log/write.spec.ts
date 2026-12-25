import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computeConceptMastery, conceptIdsInLog } from '../mastery/rollup.js';
import { FolderSource } from '../vault/folder-source.js';
import { mergeReviewLogRecords } from './merge.js';
import { parseReviewLog } from './parse.js';
import { reviewLogPath } from './path.js';
import { suspendedInstrumentIds } from './suspension.js';
import { latestVerdictByInstrument, reviewLogVerdicts } from './verdicts.js';
import {
  appendExplainBackOfferRecord,
  appendMisconceptionObservedRecord,
  appendNonAttemptRecord,
  appendRetrospectiveOfferRecord,
  appendReviewLogRecord,
  appendSourceRegisteredRecord,
  appendSuccessionRecord,
  appendSuspendRecord,
  appendVerdictRecord,
  type ExplainBackOfferLogRecordInput,
  type MisconceptionObservedLogRecordInput,
  type NonAttemptLogRecordInput,
  type RetrospectiveOfferLogRecordInput,
  type ReviewLogRecordInput,
  type SourceRegisteredLogRecordInput,
  type SuccessionLogRecordInput,
  type SuspendLogRecordInput,
  type VerdictLogRecordInput,
} from './write.js';

function baseInput(overrides: Partial<ReviewLogRecordInput> = {}): ReviewLogRecordInput {
  return {
    timestamp: '2026-08-10T09:05:00-04:00',
    instrumentId: 'qa:imbrication:1',
    instrumentType: 'qa',
    conceptIds: ['imbrication'],
    rating: 'good',
    wasUnsure: false,
    durationMs: 4200,
    selectionContext: {
      dueState: 'due',
      examProximity: null,
      yieldRank: null,
      instrumentTypesOffered: ['qa', 'cloze'],
      planVersion: null,
    },
    // No `masteryAtTime`. Every writer omits it until C5.4's rollup exists
    // (`ol-p4t06`), and absence means "not recorded", which is true. This
    // helper is deliberately the *default* writer shape rather than a maximal
    // one, so the tests below assert what really reaches her vault today.
    ...overrides,
  };
}

describe('appendReviewLogRecord', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-review-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  it('stamps schemaVersion and a generated eventId, and writes to the C5.2 path derived from the timestamp', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendReviewLogRecord(source, baseInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'fixed-event-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('review');
    expect(result.record.eventId).toBe('fixed-event-1');
    expect(result.path).toBe(reviewLogPath('2026-08-10', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendReviewLogRecord(source, baseInput(), { deviceId: 'desktop' });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("derives the file date from the timestamp's own local date, never UTC-normalised", async () => {
    // 2026-08-11T01:15:00+05:00 is 2026-08-10T20:15:00Z in UTC — a UTC-based
    // "which day" calculation would file this under 2026-08-10. The vault
    // path must use the literal local date in the timestamp instead.
    const source = new FolderSource(tempRoot);
    const result = await appendReviewLogRecord(
      source,
      baseInput({ timestamp: '2026-08-11T01:15:00+05:00' }),
      { deviceId: 'desktop', generateEventId: () => 'e1' },
    );
    expect(result.path).toBe(reviewLogPath('2026-08-11', 'desktop'));
  });

  it('a second append adds exactly one more line and does not rewrite the first', async () => {
    const source = new FolderSource(tempRoot);
    const first = await appendReviewLogRecord(source, baseInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'e1',
    });
    const rawAfterFirst = await readFile(join(tempRoot, first.path), 'utf8');

    const second = await appendReviewLogRecord(
      source,
      baseInput({ instrumentId: 'cloze:bioturbation:1', instrumentType: 'cloze' }),
      { deviceId: 'desktop', generateEventId: () => 'e2' },
    );
    const rawAfterSecond = await readFile(join(tempRoot, second.path), 'utf8');

    expect(rawAfterSecond.startsWith(rawAfterFirst)).toBe(true);
    expect(rawAfterSecond).toBe(`${rawAfterFirst}${JSON.stringify(second.record)}\n`);

    const parsed = parseReviewLog(rawAfterSecond);
    expect(parsed.records).toEqual([first.record, second.record]);
    expect(parsed.invalidLines).toEqual([]);
  });

  it('INV-2: appending never alters a single pre-existing byte — proven at the byte level across three appends', async () => {
    const source = new FolderSource(tempRoot);
    const r1 = await appendReviewLogRecord(source, baseInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'e1',
    });
    const buf1 = await readFile(join(tempRoot, r1.path));

    const r2 = await appendReviewLogRecord(source, baseInput({ rating: 'again' }), {
      deviceId: 'desktop',
      generateEventId: () => 'e2',
    });
    const buf2 = await readFile(join(tempRoot, r2.path));
    expect(buf2.subarray(0, buf1.length).equals(buf1)).toBe(true);
    expect(buf2.length).toBeGreaterThan(buf1.length);

    const r3 = await appendReviewLogRecord(source, baseInput({ rating: 'hard' }), {
      deviceId: 'desktop',
      generateEventId: () => 'e3',
    });
    const buf3 = await readFile(join(tempRoot, r3.path));
    expect(buf3.subarray(0, buf2.length).equals(buf2)).toBe(true);
    expect(buf3.subarray(0, buf1.length).equals(buf1)).toBe(true);
  });

  it('INV-2 under crash recovery: a pre-existing non-newline-terminated (crash-truncated) file gains only an added `\\n` plus the new line — nothing already on disk is rewritten', async () => {
    const crashContent = '{"schemaVersion":1,"eventId":"stale","timestamp":"2026-08-10T20:1';
    const path = reviewLogPath('2026-08-10', 'desktop');
    const absolute = join(tempRoot, ...path.split('/'));
    await mkdir(join(tempRoot, '.olea', 'reviews'), { recursive: true });
    await writeFile(absolute, crashContent, 'utf8');
    const before = await readFile(absolute);

    const source = new FolderSource(tempRoot);
    const result = await appendReviewLogRecord(source, baseInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'recovered',
    });
    const after = await readFile(join(tempRoot, result.path));

    expect(after.subarray(0, before.length).equals(before)).toBe(true);
    const expectedAdded = `\n${JSON.stringify(result.record)}\n`;
    expect(after.length).toBe(before.length + Buffer.byteLength(expectedAdded, 'utf8'));

    // And the reader recovers what it can: the crash fragment reported as
    // invalid, the new record intact.
    const parsed = parseReviewLog(after.toString('utf8'));
    expect(parsed.records).toEqual([result.record]);
    expect(parsed.invalidLines).toHaveLength(1);
    expect(parsed.invalidLines[0]?.raw).toBe(crashContent);
  });

  // PROTECTION. Input: a file that holds a line of a later version. Result
  // without it: writing one more answer loses what a newer install wrote.
  it('INV-2: keeps a line it cannot read, byte for byte, when it adds one', async () => {
    const later = '{"schemaVersion":99,"kind":"not-known-here","eventId":"later","ünï":"\\u00e9"}';
    const path = reviewLogPath('2026-08-10', 'desktop');
    await mkdir(join(tempRoot, '.olea', 'reviews'), { recursive: true });
    await writeFile(join(tempRoot, path), `${later}\r\n`, 'utf8');

    const source = new FolderSource(tempRoot);
    const { record } = await appendReviewLogRecord(source, baseInput(), { deviceId: 'desktop' });
    expect(await readFile(join(tempRoot, path), 'utf8')).toBe(
      `${later}\r\n${JSON.stringify(record)}\n`,
    );
  });

  describe('a review whose id the caller names (ol-egov.141.89.122.213.202.68)', () => {
    const named = { deviceId: 'desktop', generateEventId: () => 'named-1' };
    const path = join('.olea', 'reviews', '2026-08-10.desktop.jsonl');

    it('is written once however often it is asked for, as it was first written', async () => {
      const source = new FolderSource(tempRoot);
      const first = await appendReviewLogRecord(source, baseInput(), named);
      const bytes = await readFile(join(tempRoot, path), 'utf8');
      const again = await appendReviewLogRecord(source, baseInput({ durationMs: 9 }), named);
      expect(again).toEqual(first);
      expect(await readFile(join(tempRoot, path), 'utf8')).toBe(bytes);
    });

    it('is written once when it is asked for twice at once', async () => {
      const source = new FolderSource(tempRoot);
      await Promise.all([
        appendReviewLogRecord(source, baseInput(), named),
        appendReviewLogRecord(source, baseInput({ durationMs: 9 }), named),
      ]);
      const { records } = parseReviewLog(await readFile(join(tempRoot, path), 'utf8'));
      expect(records).toHaveLength(1);
    });

    // PROTECTION. Input: "good", saved though it was reported as not saved, then "again", then
    // "good" once more. Result without it: a choice of hers is thrown away without a word.
    it('takes another choice for the same answer as a second line, and returns the answer as it counts', async () => {
      const source = new FolderSource(tempRoot);
      const at = (timestamp: string, rating: 'good' | 'again') =>
        appendReviewLogRecord(source, baseInput({ timestamp, rating }), named);
      const first = await at('2026-08-10T09:00:00-04:00', 'good');
      for (const [time, rating, lines] of [
        ['2026-08-10T09:00:20-04:00', 'again', 2],
        ['2026-08-10T09:00:30-04:00', 'again', 2],
        ['2026-08-10T09:00:40-04:00', 'good', 3],
      ] as const) {
        const counted = { ...first.record, rating };
        expect((await at(time, rating)).record).toEqual(counted);
        const { records } = parseReviewLog(await readFile(join(tempRoot, path), 'utf8'));
        expect(records).toHaveLength(lines);
        expect(mergeReviewLogRecords(records).records).toEqual([counted]);
      }
    });

    it('takes "was not sure" added at the second try as her last word', async () => {
      const source = new FolderSource(tempRoot);
      const first = await appendReviewLogRecord(source, baseInput(), named);
      const again = await appendReviewLogRecord(
        source,
        baseInput({ timestamp: '2026-08-11T00:00:20-04:00', wasUnsure: true }),
        { ...named, loggedEntries: [first.record] },
      );
      expect(again.record).toEqual({ ...first.record, wasUnsure: true });
    });

    it('is found in the log the caller has read when the day has changed since', async () => {
      const source = new FolderSource(tempRoot);
      const first = await appendReviewLogRecord(source, baseInput(), named);
      const again = await appendReviewLogRecord(
        source,
        baseInput({ timestamp: '2026-08-11T09:00:00-04:00' }),
        { ...named, loggedEntries: [first.record] },
      );
      expect(again).toEqual(first);
      expect(await source.exists(reviewLogPath('2026-08-11', 'desktop'))).toBe(false);
    });

    // PROTECTION. Input: the id of one answer on an answer to another card.
    // Result without it: that answer is lost, or two entries share one id.
    it('is refused, and nothing is written, when the id stands on another card', async () => {
      const source = new FolderSource(tempRoot);
      await appendReviewLogRecord(source, baseInput(), named);
      const bytes = await readFile(join(tempRoot, path), 'utf8');
      await expect(
        appendReviewLogRecord(source, baseInput({ instrumentId: 'qa:other:1' }), named),
      ).rejects.toThrow(/already names another event/);
      expect(await readFile(join(tempRoot, path), 'utf8')).toBe(bytes);
    });
  });

  describe('a save that reports an error (ol-egov.141.89.122.213.202.52)', () => {
    const path = reviewLogPath('2026-08-10', 'desktop');

    /** A vault whose writes throw, each after leaving in the file what `leaves` makes of the text. */
    function throwing(leaves: (text: string) => string | null, readable = true) {
      const source = new FolderSource(tempRoot);
      let failed = false;
      return Object.assign(Object.create(source) as FolderSource, {
        async read(at: string) {
          if (failed && !readable) throw new Error('file is held');
          return source.read(at);
        },
        async write(at: string, text: string) {
          failed = true;
          const left = leaves(text);
          if (left !== null) await source.write(at, left);
          throw new Error('disk said no');
        },
        async append(at: string, data: string) {
          failed = true;
          const left = leaves(data);
          if (left !== null) await source.append(at, left);
          throw new Error('disk said no');
        },
      });
    }

    // PROTECTION. Input: a write that reached the file and was reported as failed. Result without
    // it: the screen stays, she answers again, and that choice is dropped or counted as a second.
    it('is a save when the line stands in the file', async () => {
      const { record } = await appendReviewLogRecord(
        throwing((text) => text),
        baseInput(),
        {
          deviceId: 'desktop',
        },
      );
      expect(parseReviewLog(await readFile(join(tempRoot, path), 'utf8')).records).toEqual([
        record,
      ]);
    });

    // PROTECTION. Input: a write that failed, or got half way, or a file nobody can look into.
    // Result without it: she is moved on from an answer that is not in her log.
    it('is a failure when the line is not there, is cut off, or cannot be looked for', async () => {
      const options = { deviceId: 'desktop' };
      for (const vault of [
        throwing(() => null),
        throwing((text) => text.slice(0, -20)),
        throwing((text) => text, false),
      ]) {
        await expect(appendReviewLogRecord(vault, baseInput(), options)).rejects.toThrow(
          'disk said no',
        );
      }
    });

    it('is a save for a question set aside too', async () => {
      const { record } = await appendSuspendRecord(
        throwing((text) => text),
        {
          kind: 'suspend',
          timestamp: '2026-08-10T09:00:00-04:00',
          instrumentId: 'qa:imbrication:1',
          conceptIds: ['imbrication'],
        },
        { deviceId: 'desktop' },
      );
      expect(parseReviewLog(await readFile(join(tempRoot, path), 'utf8')).records).toEqual([
        record,
      ]);
    });
  });

  it('validates before writing: a schema-invalid record throws and nothing is written', async () => {
    const source = new FolderSource(tempRoot);
    const invalid = {
      ...baseInput(),
      rating: 'not-a-real-rating',
    } as unknown as ReviewLogRecordInput;

    await expect(appendReviewLogRecord(source, invalid, { deviceId: 'desktop' })).rejects.toThrow();
    expect(await source.exists(reviewLogPath('2026-08-10', 'desktop'))).toBe(false);
  });

  it('regression guard: a nullable selectionContext key omitted entirely (not written as null) is rejected before writing', async () => {
    const source = new FolderSource(tempRoot);
    const input = baseInput();
    const mutableContext: Record<string, unknown> = { ...input.selectionContext };
    delete mutableContext.examProximity;
    const withOmittedKey = {
      ...input,
      selectionContext: mutableContext,
    } as unknown as ReviewLogRecordInput;

    await expect(
      appendReviewLogRecord(source, withOmittedKey, { deviceId: 'desktop' }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-08-10', 'desktop'))).toBe(false);
  });

  it('writes every Phase A nullable field as an explicit `null`, never an omitted key', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendReviewLogRecord(source, baseInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'e1',
    });
    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    const parsedLine = JSON.parse(raw.trimEnd()) as Record<string, unknown>;
    const context = parsedLine.selectionContext as Record<string, unknown>;

    for (const key of ['examProximity', 'yieldRank', 'planVersion']) {
      expect(Object.hasOwn(context, key)).toBe(true);
      expect(context[key]).toBeNull();
    }
    // The full key set — proves no key silently dropped either, not just
    // the three that happen to be null in Phase A.
    expect(Object.keys(context).sort()).toEqual(
      ['dueState', 'examProximity', 'instrumentTypesOffered', 'planVersion', 'yieldRank'].sort(),
    );
    // `masteryAtTime` left this object with `ol-g6zg` and is not silently
    // still here under the old meaning.
    expect(Object.hasOwn(context, 'masteryAtTime')).toBe(false);
    expect(Object.keys(parsedLine).sort()).toEqual(
      [
        'schemaVersion',
        'kind',
        'eventId',
        'timestamp',
        'instrumentId',
        'instrumentType',
        'conceptIds',
        'rating',
        'wasUnsure',
        'durationMs',
        'selectionContext',
      ].sort(),
    );
    // And `masteryAtTime` is absent from the record too — the one key on a v4
    // review that may be. This is the assertion that would fail the day
    // something starts inventing a mastery value before C5.4 exists.
    expect(Object.hasOwn(parsedLine, 'masteryAtTime')).toBe(false);
  });

  // `ol-g6zg`. Nothing writes these yet — C5.4's rollup (`ol-p4t06`) is the
  // first intended producer. The writer is tested against them anyway, because
  // the guard that matters is the one standing between a future caller's bug
  // and a permanently wrong line in her vault, and it has to exist before the
  // caller does (INV-4).
  describe('masteryAtTime, when a writer does supply it', () => {
    it('writes a per-concept map through to the bytes, keyed by the record’s own concepts', async () => {
      const source = new FolderSource(tempRoot);
      const result = await appendReviewLogRecord(
        source,
        baseInput({
          conceptIds: ['imbrication', 'bioturbation'],
          masteryAtTime: {
            attribution: 'per-concept',
            byConcept: { imbrication: 'sprout', bioturbation: 'sprout' },
          },
        }),
        { deviceId: 'desktop', generateEventId: () => 'e1' },
      );
      const raw = await readFile(join(tempRoot, result.path), 'utf8');
      expect(raw.trimEnd()).toContain(
        '"masteryAtTime":{"attribution":"per-concept","byConcept":{"imbrication":"sprout","bioturbation":"sprout"}}',
      );
    });

    it('refuses a map naming a concept the record does not, before any byte reaches the vault', async () => {
      const source = new FolderSource(tempRoot);
      await expect(
        appendReviewLogRecord(
          source,
          baseInput({
            masteryAtTime: {
              attribution: 'per-concept',
              byConcept: { imbrication: 'sprout', appoggiatura: 'sapling' },
            },
          }),
          { deviceId: 'desktop' },
        ),
      ).rejects.toThrow(/schema validation/);
      expect(await source.exists(reviewLogPath('2026-08-10', 'desktop'))).toBe(false);
    });

    it('refuses a map that omits a concept the record names', async () => {
      const source = new FolderSource(tempRoot);
      await expect(
        appendReviewLogRecord(
          source,
          baseInput({
            conceptIds: ['imbrication', 'bioturbation'],
            masteryAtTime: {
              attribution: 'per-concept',
              byConcept: { imbrication: 'sprout' },
            },
          }),
          { deviceId: 'desktop' },
        ),
      ).rejects.toThrow(/schema validation/);
      expect(await source.exists(reviewLogPath('2026-08-10', 'desktop'))).toBe(false);
    });
  });

  it('accepts explain-back with a null rating and null durationMs (F2.16: explain-back produces no rating)', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendReviewLogRecord(
      source,
      baseInput({
        instrumentId: 'explain-back:cementation:1',
        instrumentType: 'explain-back',
        rating: null,
        durationMs: null,
      }),
      { deviceId: 'desktop', generateEventId: () => 'e1' },
    );
    expect(result.record.rating).toBeNull();
    expect(result.record.durationMs).toBeNull();
  });

  it('accepts MCQ rated "easy" — the schema deliberately does not exclude it (contracts review-log.ts, F2.16)', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendReviewLogRecord(
      source,
      baseInput({ instrumentId: 'mcq:appoggiatura:1', instrumentType: 'mcq', rating: 'easy' }),
      { deviceId: 'desktop', generateEventId: () => 'e1' },
    );
    expect(result.record.rating).toBe('easy');
  });

  it('rejects an invalid device id before writing', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendReviewLogRecord(source, baseInput(), { deviceId: 'has/slash' }),
    ).rejects.toThrow();
  });
});

// F2.6's durable half (D-020). Suspending is an APPEND, not a mutation, and
// unsuspending is a second append rather than a retraction of the first — the
// whole reason the suspended set can be a projection instead of stored state.
describe('appendSuspendRecord', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-suspend-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function suspendInput(overrides: Partial<SuspendLogRecordInput> = {}): SuspendLogRecordInput {
    return {
      kind: 'suspend',
      timestamp: '2026-08-10T09:20:00-04:00',
      instrumentId: 'cloze:bioturbation:1',
      conceptIds: ['bioturbation'],
      ...overrides,
    };
  }

  it('appends a suspend event carrying its instrumentId and conceptIds, into the same C5.2 daily file as reviews', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendSuspendRecord(source, suspendInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'suspend-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('suspend');
    expect(result.record.eventId).toBe('suspend-1');
    expect(result.record.instrumentId).toBe('cloze:bioturbation:1');
    expect(result.record.conceptIds).toEqual(['bioturbation']);
    expect(result.path).toBe(reviewLogPath('2026-08-10', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('stamps kind from its input — unsuspend goes through the same call', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendSuspendRecord(source, suspendInput({ kind: 'unsuspend' }), {
      deviceId: 'desktop',
      generateEventId: () => 'unsuspend-1',
    });
    expect(result.record.kind).toBe('unsuspend');
  });

  it('unsuspending appends a SECOND event and leaves the original suspend on disk unchanged', async () => {
    const source = new FolderSource(tempRoot);
    const suspend = await appendSuspendRecord(source, suspendInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'suspend-1',
    });
    const afterSuspend = await readFile(join(tempRoot, suspend.path), 'utf8');

    await appendSuspendRecord(
      source,
      suspendInput({ kind: 'unsuspend', timestamp: '2026-08-10T13:00:00-04:00' }),
      { deviceId: 'desktop', generateEventId: () => 'unsuspend-1' },
    );
    const afterUnsuspend = await readFile(join(tempRoot, suspend.path), 'utf8');

    // Not "the suspend line was updated" — the suspend line is still literally
    // the prefix of the file. Nothing was rewritten.
    expect(afterUnsuspend.startsWith(afterSuspend)).toBe(true);
    const parsed = parseReviewLog(afterUnsuspend);
    expect(parsed.records.map((r) => r.kind)).toEqual(['suspend', 'unsuspend']);
    expect(suspendedInstrumentIds(parsed.records)).toEqual(new Set());
  });

  it('suspending mid-session interleaves with reviews in the one file, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(source, baseInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'r1',
    });
    const beforeSuspend = await readFile(
      join(tempRoot, reviewLogPath('2026-08-10', 'desktop')),
      'utf8',
    );
    const suspend = await appendSuspendRecord(source, suspendInput(), {
      deviceId: 'desktop',
      generateEventId: () => 's1',
    });
    const after = await readFile(join(tempRoot, suspend.path), 'utf8');

    expect(after.startsWith(beforeSuspend)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual(['review', 'suspend']);
    expect(suspendedInstrumentIds(parsed.records)).toEqual(new Set(['cloze:bioturbation:1']));
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendSuspendRecord(source, suspendInput(), { deviceId: 'desktop' });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('validates before writing: a blank instrumentId never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendSuspendRecord(source, suspendInput({ instrumentId: '' }), { deviceId: 'desktop' }),
    ).rejects.toThrow(/schema validation/);
  });

  it('rejects an invalid device id before writing', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendSuspendRecord(source, suspendInput(), { deviceId: 'has/slash' }),
    ).rejects.toThrow();
  });
});

describe('appendVerdictRecord (ol-548w, INV-6)', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-verdict-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function verdictInput(overrides: Partial<VerdictLogRecordInput> = {}): VerdictLogRecordInput {
    return {
      timestamp: '2026-08-25T09:20:00-04:00',
      instrumentId: 'qa:imbrication:1',
      instrumentType: 'qa',
      conceptIds: ['concept-prov1:Imbrication'],
      verdict: 'accepted',
      artifactProvenance: {
        taskId: 'card.generate.v1',
        promptVersion: '2026-08-20',
        modelId: 'workers-ai:test-model',
      },
      ...overrides,
    };
  }

  it('appends a verdict event carrying no content, into the same C5.2 daily file as reviews', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendVerdictRecord(source, verdictInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'verdict-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('verdict');
    expect(result.record.eventId).toBe('verdict-1');
    expect(result.record.verdict).toBe('accepted');
    expect(result.record.conceptIds).toEqual(['concept-prov1:Imbrication']);
    expect(result.path).toBe(reviewLogPath('2026-08-25', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('interleaves with reviews in the one file, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(source, baseInput({ timestamp: '2026-08-25T09:00:00-04:00' }), {
      deviceId: 'desktop',
      generateEventId: () => 'r1',
    });
    const beforeVerdict = await readFile(
      join(tempRoot, reviewLogPath('2026-08-25', 'desktop')),
      'utf8',
    );
    const verdict = await appendVerdictRecord(source, verdictInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'v1',
    });
    const after = await readFile(join(tempRoot, verdict.path), 'utf8');

    expect(after.startsWith(beforeVerdict)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual(['review', 'verdict']);
  });

  it('is projected by ./verdicts.js — reviewLogVerdicts and latestVerdictByInstrument read it back', async () => {
    const source = new FolderSource(tempRoot);
    await appendVerdictRecord(source, verdictInput({ verdict: 'rejected' }), {
      deviceId: 'desktop',
      generateEventId: () => 'v1',
      // Force an explicit earlier timestamp so the second verdict below is
      // unambiguously later, exercising the "most recent wins" resolution.
    });
    await appendVerdictRecord(
      source,
      verdictInput({ verdict: 'accepted', timestamp: '2026-08-25T10:00:00-04:00' }),
      { deviceId: 'desktop', generateEventId: () => 'v2' },
    );

    const raw = await readFile(join(tempRoot, reviewLogPath('2026-08-25', 'desktop')), 'utf8');
    const { records } = parseReviewLog(raw);

    expect(reviewLogVerdicts(records)).toHaveLength(2);
    const latest = latestVerdictByInstrument(records);
    expect(latest.get('qa:imbrication:1')?.verdict).toBe('accepted');
  });

  it('validates before writing: a missing artifactProvenance field never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    const { artifactProvenance, ...withoutProvenance } = verdictInput();
    await expect(
      appendVerdictRecord(source, withoutProvenance as VerdictLogRecordInput, {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
  });

  it('rejects an empty conceptIds before writing', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendVerdictRecord(source, verdictInput({ conceptIds: [] }), { deviceId: 'desktop' }),
    ).rejects.toThrow(/schema validation/);
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendVerdictRecord(source, verdictInput(), { deviceId: 'desktop' });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
});

// `[D-133]` (`ol-w00s` / `ol-2zfj.37`). The fact of succession only — which
// instrument this superseded, which superseded it, and when. The chain
// itself lives in the successor's own `predecessor:` field
// (`../instrument/mcq-format.ts`), never duplicated here.
describe('appendSuccessionRecord ([D-133])', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-succession-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function successionInput(
    overrides: Partial<SuccessionLogRecordInput> = {},
  ): SuccessionLogRecordInput {
    return {
      timestamp: '2026-08-28T09:20:00-04:00',
      predecessorInstrumentId: 'mcq:appoggiatura:1',
      successorInstrumentId: 'mcq:appoggiatura:2',
      ...overrides,
    };
  }

  it('appends a succession event carrying only the two ids and a timestamp, into the same C5.2 daily file as reviews', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendSuccessionRecord(source, successionInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'succession-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('succession');
    expect(result.record.eventId).toBe('succession-1');
    expect(result.record.predecessorInstrumentId).toBe('mcq:appoggiatura:1');
    expect(result.record.successorInstrumentId).toBe('mcq:appoggiatura:2');
    expect(result.path).toBe(reviewLogPath('2026-08-28', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('interleaves with reviews and verdicts in the one file, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(source, baseInput({ timestamp: '2026-08-28T09:00:00-04:00' }), {
      deviceId: 'desktop',
      generateEventId: () => 'r1',
    });
    const beforeSuccession = await readFile(
      join(tempRoot, reviewLogPath('2026-08-28', 'desktop')),
      'utf8',
    );
    const succession = await appendSuccessionRecord(source, successionInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'sc1',
    });
    const after = await readFile(join(tempRoot, succession.path), 'utf8');

    expect(after.startsWith(beforeSuccession)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual(['review', 'succession']);
  });

  it('validates before writing: a missing predecessorInstrumentId never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    const { predecessorInstrumentId, ...withoutPredecessor } = successionInput();
    await expect(
      appendSuccessionRecord(source, withoutPredecessor as SuccessionLogRecordInput, {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-08-28', 'desktop'))).toBe(false);
  });

  it('validates before writing: an empty successorInstrumentId never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendSuccessionRecord(source, successionInput({ successorInstrumentId: '' }), {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendSuccessionRecord(source, successionInput(), {
      deviceId: 'desktop',
    });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('rejects an invalid device id before writing', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendSuccessionRecord(source, successionInput(), { deviceId: 'has/slash' }),
    ).rejects.toThrow();
  });
});

describe('appendSourceRegisteredRecord ([D-226] ruling 1)', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-source-registered-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function sourceRegisteredInput(
    overrides: Partial<SourceRegisteredLogRecordInput> = {},
  ): SourceRegisteredLogRecordInput {
    return {
      timestamp: '2026-09-06T09:20:00-04:00',
      path: '01 Courses/COURSEA/Past Paper 2024.pdf',
      role: 'past-paper',
      course: 'COURSEA',
      ...overrides,
    };
  }

  it('appends a source-registered event carrying path, role and course, into the same C5.2 daily file as reviews', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendSourceRegisteredRecord(source, sourceRegisteredInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'source-registered-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('source-registered');
    expect(result.record.eventId).toBe('source-registered-1');
    expect(result.record.path).toBe('01 Courses/COURSEA/Past Paper 2024.pdf');
    expect(result.record.role).toBe('past-paper');
    expect(result.record.course).toBe('COURSEA');
    expect(result.path).toBe(reviewLogPath('2026-09-06', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('a correction is a second call for the same path, never a mutation of the first line', async () => {
    const source = new FolderSource(tempRoot);
    await appendSourceRegisteredRecord(source, sourceRegisteredInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'declared',
    });
    const declaredLine = await readFile(
      join(tempRoot, reviewLogPath('2026-09-06', 'desktop')),
      'utf8',
    );
    const corrected = await appendSourceRegisteredRecord(
      source,
      sourceRegisteredInput({ role: 'objectives', timestamp: '2026-09-06T09:25:00-04:00' }),
      { deviceId: 'desktop', generateEventId: () => 'corrected' },
    );
    const after = await readFile(join(tempRoot, corrected.path), 'utf8');

    // Append-only: the declared line is untouched, still present as a
    // literal prefix, and the correction is a second, distinct line.
    expect(after.startsWith(declaredLine)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records.map((r) => r.kind)).toEqual(['source-registered', 'source-registered']);
  });

  it('interleaves with reviews in the one file, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(source, baseInput({ timestamp: '2026-09-06T09:00:00-04:00' }), {
      deviceId: 'desktop',
      generateEventId: () => 'r1',
    });
    const beforeSourceRegistered = await readFile(
      join(tempRoot, reviewLogPath('2026-09-06', 'desktop')),
      'utf8',
    );
    const registered = await appendSourceRegisteredRecord(source, sourceRegisteredInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'sr1',
    });
    const after = await readFile(join(tempRoot, registered.path), 'utf8');

    expect(after.startsWith(beforeSourceRegistered)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual(['review', 'source-registered']);
  });

  it('validates before writing: an empty path never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendSourceRegisteredRecord(source, sourceRegisteredInput({ path: '' }), {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-06', 'desktop'))).toBe(false);
  });

  it('validates before writing: a role outside past-paper/objectives never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    const withBadRole = {
      ...sourceRegisteredInput(),
      role: 'course-material',
    } as unknown as SourceRegisteredLogRecordInput;
    await expect(
      appendSourceRegisteredRecord(source, withBadRole, { deviceId: 'desktop' }),
    ).rejects.toThrow(/schema validation/);
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendSourceRegisteredRecord(source, sourceRegisteredInput(), {
      deviceId: 'desktop',
    });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('rejects an invalid device id before writing', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendSourceRegisteredRecord(source, sourceRegisteredInput(), { deviceId: 'has/slash' }),
    ).rejects.toThrow();
  });
});

// [D-134] Q5, `ol-0r92.16`: "offer/open/dismiss are ordinary events in the
// local event log... no new storage, second device converges" — this suite
// is the F8.8 scenario "offer, open and dismiss are ordinary events in the
// local event log" asserted headless, at the append/parse layer a two-device
// convergence actually depends on.
describe('appendRetrospectiveOfferRecord ([D-134] Q5)', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-retrospective-offer-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function offerInput(
    overrides: Partial<RetrospectiveOfferLogRecordInput> = {},
  ): RetrospectiveOfferLogRecordInput {
    return {
      kind: 'retrospective-offered',
      timestamp: '2026-08-28T09:20:00-04:00',
      assessmentPath: 'Courses/TESTC101/Final.md',
      ...overrides,
    };
  }

  it('appends an offer event into the same C5.2 daily file every other kind lives in', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendRetrospectiveOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('retrospective-offered');
    expect(result.record.eventId).toBe('offer-1');
    expect(result.record.assessmentPath).toBe('Courses/TESTC101/Final.md');
    expect(result.path).toBe(reviewLogPath('2026-08-28', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('writes all three kinds — offered, opened, dismissed — and each parses as a valid, current-shape entry, never an invalidLine', async () => {
    const source = new FolderSource(tempRoot);
    await appendRetrospectiveOfferRecord(source, offerInput({ kind: 'retrospective-offered' }), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-1',
    });
    await appendRetrospectiveOfferRecord(source, offerInput({ kind: 'retrospective-opened' }), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-2',
    });
    const last = await appendRetrospectiveOfferRecord(
      source,
      offerInput({ kind: 'retrospective-dismissed' }),
      { deviceId: 'desktop', generateEventId: () => 'offer-3' },
    );

    const raw = await readFile(join(tempRoot, last.path), 'utf8');
    const parsed = parseReviewLog(raw);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual([
      'retrospective-offered',
      'retrospective-opened',
      'retrospective-dismissed',
    ]);
  });

  it('interleaves with reviews in the one file, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(source, baseInput({ timestamp: '2026-08-28T09:00:00-04:00' }), {
      deviceId: 'desktop',
      generateEventId: () => 'r1',
    });
    const beforeOffer = await readFile(
      join(tempRoot, reviewLogPath('2026-08-28', 'desktop')),
      'utf8',
    );
    const offer = await appendRetrospectiveOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-1',
    });
    const after = await readFile(join(tempRoot, offer.path), 'utf8');

    expect(after.startsWith(beforeOffer)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual(['review', 'retrospective-offered']);
  });

  it('validates before writing: an empty assessmentPath never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendRetrospectiveOfferRecord(source, offerInput({ assessmentPath: '' }), {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-08-28', 'desktop'))).toBe(false);
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendRetrospectiveOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
    });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('a second device converges on the same offer history — merge-by-eventId, no bespoke sync (D-134 Q5)', async () => {
    const source = new FolderSource(tempRoot);
    // Device A offers, then dismisses.
    await appendRetrospectiveOfferRecord(source, offerInput({ kind: 'retrospective-offered' }), {
      deviceId: 'device-a',
      generateEventId: () => 'offer-a',
    });
    await appendRetrospectiveOfferRecord(source, offerInput({ kind: 'retrospective-dismissed' }), {
      deviceId: 'device-a',
      generateEventId: () => 'dismiss-a',
    });
    // Device B independently opens the SAME assessment before syncing —
    // convergence is exactly the ordinary `eventId`-keyed merge every other
    // kind in this union already gets (`./merge.ts`), never a device-local or
    // server-side store.
    await appendRetrospectiveOfferRecord(source, offerInput({ kind: 'retrospective-opened' }), {
      deviceId: 'device-b',
      generateEventId: () => 'open-b',
    });

    const rawA = await readFile(join(tempRoot, reviewLogPath('2026-08-28', 'device-a')), 'utf8');
    const rawB = await readFile(join(tempRoot, reviewLogPath('2026-08-28', 'device-b')), 'utf8');
    const merged = mergeReviewLogRecords(
      parseReviewLog(rawA).records,
      parseReviewLog(rawB).records,
    );

    expect(merged.duplicateEventIds).toEqual([]);
    expect(merged.records.map((r) => r.kind).sort()).toEqual(
      ['retrospective-dismissed', 'retrospective-offered', 'retrospective-opened'].sort(),
    );
  });
});

describe('appendExplainBackOfferRecord ([D-178 / LOG-3] item 2)', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-explain-back-offer-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function offerInput(
    overrides: Partial<ExplainBackOfferLogRecordInput> = {},
  ): ExplainBackOfferLogRecordInput {
    return {
      kind: 'explain-back-offered',
      timestamp: '2026-09-02T09:20:00-04:00',
      conceptIds: ['imbrication'],
      trigger: 'repeated-failure',
      instrumentId: 'explain-back:imbrication:1',
      ...overrides,
    };
  }

  function declineInput(
    overrides: Partial<ExplainBackOfferLogRecordInput> = {},
  ): ExplainBackOfferLogRecordInput {
    return {
      kind: 'explain-back-declined',
      timestamp: '2026-09-02T09:21:00-04:00',
      conceptIds: ['imbrication'],
      trigger: 'repeated-failure',
      instrumentId: 'explain-back:imbrication:1',
      answers: 'offer-1',
      manner: 'not-taken',
      ...overrides,
    };
  }

  it('appends an offer event into the same C5.2 daily file every other kind lives in', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendExplainBackOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('explain-back-offered');
    expect(result.record.eventId).toBe('offer-1');
    expect(result.record.conceptIds).toEqual(['imbrication']);
    expect(result.path).toBe(reviewLogPath('2026-09-02', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('writes an offered/declined pair and both parse as valid, current-shape entries, never an invalidLine', async () => {
    const source = new FolderSource(tempRoot);
    await appendExplainBackOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-1',
    });
    const declined = await appendExplainBackOfferRecord(
      source,
      declineInput({ answers: 'offer-1' }),
      { deviceId: 'desktop', generateEventId: () => 'decline-1' },
    );

    const raw = await readFile(join(tempRoot, declined.path), 'utf8');
    const parsed = parseReviewLog(raw);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual([
      'explain-back-offered',
      'explain-back-declined',
    ]);
  });

  it('a decline names the offer it answers, and the manner is honestly "not-taken"', async () => {
    const source = new FolderSource(tempRoot);
    const offer = await appendExplainBackOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-1',
    });
    const decline = await appendExplainBackOfferRecord(
      source,
      declineInput({ answers: offer.record.eventId }),
      { deviceId: 'desktop', generateEventId: () => 'decline-1' },
    );

    expect(decline.record.kind).toBe('explain-back-declined');
    if (decline.record.kind !== 'explain-back-declined') throw new Error('unreachable');
    expect(decline.record.answers).toBe(offer.record.eventId);
    expect(decline.record.manner).toBe('not-taken');
  });

  it('interleaves with reviews in the one file, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(source, baseInput({ timestamp: '2026-09-02T09:00:00-04:00' }), {
      deviceId: 'desktop',
      generateEventId: () => 'r1',
    });
    const beforeOffer = await readFile(
      join(tempRoot, reviewLogPath('2026-09-02', 'desktop')),
      'utf8',
    );
    const offer = await appendExplainBackOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'offer-1',
    });
    const after = await readFile(join(tempRoot, offer.path), 'utf8');

    expect(after.startsWith(beforeOffer)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual(['review', 'explain-back-offered']);
  });

  it('validates before writing: an offered record carrying `manner` never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendExplainBackOfferRecord(source, offerInput({ manner: 'not-taken' }), {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-02', 'desktop'))).toBe(false);
  });

  it('validates before writing: a declined record missing `answers` never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    const { answers: _drop, ...withoutAnswers } = declineInput();
    await expect(
      appendExplainBackOfferRecord(source, withoutAnswers, { deviceId: 'desktop' }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-02', 'desktop'))).toBe(false);
  });

  it('validates before writing: an empty conceptIds never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendExplainBackOfferRecord(source, offerInput({ conceptIds: [] }), {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-02', 'desktop'))).toBe(false);
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendExplainBackOfferRecord(source, offerInput(), {
      deviceId: 'desktop',
    });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('a second device converges on the same offer/decline history — merge-by-eventId, no bespoke sync', async () => {
    const source = new FolderSource(tempRoot);
    // Device A offers, then declines.
    await appendExplainBackOfferRecord(source, offerInput(), {
      deviceId: 'device-a',
      generateEventId: () => 'offer-a',
    });
    await appendExplainBackOfferRecord(source, declineInput({ answers: 'offer-a' }), {
      deviceId: 'device-a',
      generateEventId: () => 'decline-a',
    });
    // Device B independently offers the same concept before syncing —
    // convergence is the ordinary `eventId`-keyed merge every other kind in
    // this union already gets (`./merge.ts`), never a device-local store.
    await appendExplainBackOfferRecord(source, offerInput(), {
      deviceId: 'device-b',
      generateEventId: () => 'offer-b',
    });

    const rawA = await readFile(join(tempRoot, reviewLogPath('2026-09-02', 'device-a')), 'utf8');
    const rawB = await readFile(join(tempRoot, reviewLogPath('2026-09-02', 'device-b')), 'utf8');
    const merged = mergeReviewLogRecords(
      parseReviewLog(rawA).records,
      parseReviewLog(rawB).records,
    );

    expect(merged.duplicateEventIds).toEqual([]);
    expect(merged.records.map((r) => r.kind).sort()).toEqual(
      ['explain-back-declined', 'explain-back-offered', 'explain-back-offered'].sort(),
    );
  });
});

describe('appendMisconceptionObservedRecord ([D-202], ol-egov.92)', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-misconception-observed-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function observedInput(
    overrides: Partial<MisconceptionObservedLogRecordInput> = {},
  ): MisconceptionObservedLogRecordInput {
    return {
      timestamp: '2026-09-03T09:20:00-04:00',
      instrumentId: 'mcq:imbrication:1',
      conceptIds: ['imbrication'],
      reviewEventId: 'review-1',
      distractor: {
        text: 'a plausible wrong option',
        believes: 'she believes the wrong thing this option encodes',
        source_says: 'what the source material actually says instead',
      },
      ...overrides,
    };
  }

  it('appends a misconception-observed event into the same C5.2 daily file every other kind lives in', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendMisconceptionObservedRecord(source, observedInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'observed-1',
      generateMisconceptionId: () => 'misconception-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('misconception-observed');
    expect(result.record.eventId).toBe('observed-1');
    expect(result.record.misconceptionId).toBe('misconception-1');
    expect(result.record.reviewEventId).toBe('review-1');
    expect(result.record.conceptIds).toEqual(['imbrication']);
    expect(result.path).toBe(reviewLogPath('2026-09-03', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('always mints a FRESH misconceptionId at write time — no matching against prior occurrences', async () => {
    const source = new FolderSource(tempRoot);
    // Two picks of the exact same distractor, on two separate answers, with
    // no generator override — `[D-202]`'s "a never-matched record stays as
    // written... reconciles at read time, never by rewriting the event."
    const first = await appendMisconceptionObservedRecord(source, observedInput(), {
      deviceId: 'desktop',
    });
    const second = await appendMisconceptionObservedRecord(
      source,
      observedInput({ reviewEventId: 'review-2' }),
      { deviceId: 'desktop' },
    );

    expect(first.record.misconceptionId).not.toBe(second.record.misconceptionId);
  });

  // PROTECTION. Input: the entry of one answer's pick, asked for twice, also at
  // once. Result without it: one wrong pick counts as having happened twice.
  it('writes one entry per review, and returns the one that stands (ol-egov.141.89.122.213.202.68)', async () => {
    const source = new FolderSource(tempRoot);
    const written = await Promise.all(
      [0, 1].map(() =>
        appendMisconceptionObservedRecord(source, observedInput(), { deviceId: 'desktop' }),
      ),
    );
    const again = await appendMisconceptionObservedRecord(source, observedInput(), {
      deviceId: 'desktop',
    });
    const [standing] = parseReviewLog(await readFile(join(tempRoot, again.path), 'utf8')).records;
    expect([...written, again].map(({ record }) => record)).toEqual([standing, standing, standing]);
  });

  it('the Worker mints nothing into this event — the writer accepts no misconceptionId input at all', () => {
    // Structural proof, not a runtime one: `MisconceptionObservedLogRecordInput`
    // omits `misconceptionId` (see `write.ts`'s own doc), so there is no
    // parameter through which a Worker response's id, real or invented,
    // could reach this writer even if a caller tried to pass one.
    const input = observedInput();
    expect(Object.hasOwn(input, 'misconceptionId')).toBe(false);
  });

  it('uses crypto.randomUUID() by default for both eventId and misconceptionId when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendMisconceptionObservedRecord(source, observedInput(), {
      deviceId: 'desktop',
    });
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    expect(result.record.eventId).toMatch(uuidPattern);
    expect(result.record.misconceptionId).toMatch(uuidPattern);
  });

  it('interleaves with the paired review record in the one file, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    const review = await appendReviewLogRecord(
      source,
      baseInput({
        timestamp: '2026-09-03T09:00:00-04:00',
        instrumentType: 'mcq',
        correctness: { chosenIndex: 1, matchedKey: false },
      }),
      { deviceId: 'desktop', generateEventId: () => 'r1' },
    );
    const beforeObserved = await readFile(
      join(tempRoot, reviewLogPath('2026-09-03', 'desktop')),
      'utf8',
    );
    const observed = await appendMisconceptionObservedRecord(
      source,
      observedInput({ reviewEventId: review.record.eventId }),
      { deviceId: 'desktop', generateEventId: () => 'observed-1' },
    );
    const after = await readFile(join(tempRoot, observed.path), 'utf8');

    expect(after.startsWith(beforeObserved)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual(['review', 'misconception-observed']);
    expect(observed.record.reviewEventId).toBe(review.record.eventId);
  });

  it('validates before writing: an empty conceptIds never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendMisconceptionObservedRecord(source, observedInput({ conceptIds: [] }), {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-03', 'desktop'))).toBe(false);
  });

  it('validates before writing: an incomplete distractor never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    const { source_says: _drop, ...incomplete } = observedInput().distractor;
    await expect(
      appendMisconceptionObservedRecord(
        source,
        // @ts-expect-error deliberately incomplete for this test
        observedInput({ distractor: incomplete }),
        { deviceId: 'desktop' },
      ),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-03', 'desktop'))).toBe(false);
  });

  it('a second device converges on independent observations — merge-by-eventId, no bespoke sync', async () => {
    const source = new FolderSource(tempRoot);
    await appendMisconceptionObservedRecord(source, observedInput(), {
      deviceId: 'device-a',
      generateEventId: () => 'observed-a',
      generateMisconceptionId: () => 'misconception-a',
    });
    await appendMisconceptionObservedRecord(source, observedInput(), {
      deviceId: 'device-b',
      generateEventId: () => 'observed-b',
      generateMisconceptionId: () => 'misconception-b',
    });

    const rawA = await readFile(join(tempRoot, reviewLogPath('2026-09-03', 'device-a')), 'utf8');
    const rawB = await readFile(join(tempRoot, reviewLogPath('2026-09-03', 'device-b')), 'utf8');
    const merged = mergeReviewLogRecords(
      parseReviewLog(rawA).records,
      parseReviewLog(rawB).records,
    );

    expect(merged.duplicateEventIds).toEqual([]);
    expect(merged.records.map((r) => r.kind)).toEqual([
      'misconception-observed',
      'misconception-observed',
    ]);
  });
});

// `[D-273]` (F5.7), `[D-306]`: an explain-back prompt she opened that produced
// no explanation — a named skip, or the prompt closed without an answer, one
// event kind either way. D7.1's fields only: trigger, concepts, no grade.
describe('appendNonAttemptRecord ([D-273], [D-306])', () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-non-attempt-log-'));
  });

  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function nonAttemptInput(
    overrides: Partial<NonAttemptLogRecordInput> = {},
  ): NonAttemptLogRecordInput {
    return {
      timestamp: '2026-09-25T10:15:00-04:00',
      conceptIds: ['concept-a'],
      trigger: 'repeated-failure',
      ...overrides,
    };
  }

  it('appends a non-attempt event into the same C5.2 daily file every other kind lives in', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendNonAttemptRecord(source, nonAttemptInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'non-attempt-1',
    });

    expect(result.record.schemaVersion).toBe(6);
    expect(result.record.kind).toBe('non-attempt');
    expect(result.record.eventId).toBe('non-attempt-1');
    expect(result.record.conceptIds).toEqual(['concept-a']);
    expect(result.record.trigger).toBe('repeated-failure');
    expect(result.path).toBe(reviewLogPath('2026-09-25', 'desktop'));

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    expect(raw).toBe(`${JSON.stringify(result.record)}\n`);
  });

  it('the written line carries exactly D7.1’s fields — no grade, no answer, and nothing saying which exit she took', async () => {
    const source = new FolderSource(tempRoot);
    // A caller that forced extra keys in through a cast: none of them may
    // reach her vault. The input type admits none of them.
    const forced = {
      ...nonAttemptInput(),
      rating: null,
      explainBackGrade: { soloLevel: 'prestructural' },
      contentRef: 'content-1',
      exit: 'closed',
      manner: 'dismissed',
      answers: 'offer-1',
    } as unknown as NonAttemptLogRecordInput;
    const result = await appendNonAttemptRecord(source, forced, {
      deviceId: 'desktop',
      generateEventId: () => 'non-attempt-1',
    });

    const raw = await readFile(join(tempRoot, result.path), 'utf8');
    const line = JSON.parse(raw.trimEnd()) as Record<string, unknown>;
    expect(Object.keys(line).sort()).toEqual(
      ['schemaVersion', 'kind', 'eventId', 'timestamp', 'conceptIds', 'trigger'].sort(),
    );
  });

  it('accepts every one of the four triggers the offer record carries', async () => {
    const source = new FolderSource(tempRoot);
    const triggers = [
      'repeated-failure',
      'strong-recall-proposal',
      'on-demand',
      'scheduling-observation',
    ] as const;
    for (const trigger of triggers) {
      const result = await appendNonAttemptRecord(source, nonAttemptInput({ trigger }), {
        deviceId: 'desktop',
      });
      expect(result.record.trigger).toBe(trigger);
    }
    const raw = await readFile(join(tempRoot, reviewLogPath('2026-09-25', 'desktop')), 'utf8');
    const parsed = parseReviewLog(raw);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual([
      'non-attempt',
      'non-attempt',
      'non-attempt',
      'non-attempt',
    ]);
  });

  it('interleaves with an offer and a review in the one file, parses back as a current-shape entry, and no earlier line is rewritten', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(source, baseInput({ timestamp: '2026-09-25T10:00:00-04:00' }), {
      deviceId: 'desktop',
      generateEventId: () => 'r1',
    });
    await appendExplainBackOfferRecord(
      source,
      {
        kind: 'explain-back-offered',
        timestamp: '2026-09-25T10:01:00-04:00',
        conceptIds: ['concept-a'],
        trigger: 'repeated-failure',
      },
      { deviceId: 'desktop', generateEventId: () => 'offer-1' },
    );
    const before = await readFile(join(tempRoot, reviewLogPath('2026-09-25', 'desktop')), 'utf8');
    const nonAttempt = await appendNonAttemptRecord(source, nonAttemptInput(), {
      deviceId: 'desktop',
      generateEventId: () => 'non-attempt-1',
    });
    const after = await readFile(join(tempRoot, nonAttempt.path), 'utf8');

    expect(after.startsWith(before)).toBe(true);
    const parsed = parseReviewLog(after);
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.disputes).toEqual([]);
    expect(parsed.records.map((r) => r.kind)).toEqual([
      'review',
      'explain-back-offered',
      'non-attempt',
    ]);
  });

  it('is read by nothing that reports what she knows: the stage fold and the concept set are unchanged by it (F5.7, R7)', async () => {
    const source = new FolderSource(tempRoot);
    await appendReviewLogRecord(
      source,
      baseInput({ timestamp: '2026-09-25T10:00:00-04:00', conceptIds: ['concept-a'] }),
      { deviceId: 'desktop', generateEventId: () => 'r1' },
    );
    const without = parseReviewLog(
      await readFile(join(tempRoot, reviewLogPath('2026-09-25', 'desktop')), 'utf8'),
    ).records;
    // One non-attempt on the reviewed concept, and one on a concept she has
    // never answered anything about.
    await appendNonAttemptRecord(source, nonAttemptInput({ conceptIds: ['concept-a'] }), {
      deviceId: 'desktop',
      generateEventId: () => 'non-attempt-1',
    });
    await appendNonAttemptRecord(source, nonAttemptInput({ conceptIds: ['concept-z'] }), {
      deviceId: 'desktop',
      generateEventId: () => 'non-attempt-2',
    });
    const withNonAttempts = parseReviewLog(
      await readFile(join(tempRoot, reviewLogPath('2026-09-25', 'desktop')), 'utf8'),
    ).records;
    expect(withNonAttempts).toHaveLength(without.length + 2);

    expect(computeConceptMastery(withNonAttempts, 'concept-a')).toEqual(
      computeConceptMastery(without, 'concept-a'),
    );
    expect(computeConceptMastery(withNonAttempts, 'concept-z')).toEqual(
      computeConceptMastery(without, 'concept-z'),
    );
    expect(conceptIdsInLog(withNonAttempts)).toEqual(conceptIdsInLog(without));
  });

  it('validates before writing: an empty conceptIds never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendNonAttemptRecord(source, nonAttemptInput({ conceptIds: [] }), { deviceId: 'desktop' }),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-25', 'desktop'))).toBe(false);
  });

  it('validates before writing: a missing or unknown trigger never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    const { trigger: _drop, ...withoutTrigger } = nonAttemptInput();
    await expect(
      appendNonAttemptRecord(source, withoutTrigger as NonAttemptLogRecordInput, {
        deviceId: 'desktop',
      }),
    ).rejects.toThrow(/schema validation/);
    await expect(
      appendNonAttemptRecord(
        source,
        // @ts-expect-error deliberately outside the four triggers for this test
        nonAttemptInput({ trigger: 'skip' }),
        { deviceId: 'desktop' },
      ),
    ).rejects.toThrow(/schema validation/);
    expect(await source.exists(reviewLogPath('2026-09-25', 'desktop'))).toBe(false);
  });

  it('validates before writing: a `kind` forced in through a cast never reaches the vault', async () => {
    const source = new FolderSource(tempRoot);
    // `explain-back-offered` is the case the post-parse `kind` guard exists
    // for: these same fields make a valid offer record, so the union alone
    // would accept it and write an offer where a non-attempt was meant.
    for (const kind of ['skip', 'explain-back-declined', 'explain-back-offered']) {
      const forced = { ...nonAttemptInput(), kind } as unknown as NonAttemptLogRecordInput;
      await expect(appendNonAttemptRecord(source, forced, { deviceId: 'desktop' })).rejects.toThrow(
        /schema validation/,
      );
    }
    expect(await source.exists(reviewLogPath('2026-09-25', 'desktop'))).toBe(false);
  });

  it('uses crypto.randomUUID() by default when no generator is supplied', async () => {
    const source = new FolderSource(tempRoot);
    const result = await appendNonAttemptRecord(source, nonAttemptInput(), {
      deviceId: 'desktop',
    });
    expect(result.record.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it('rejects an invalid device id before writing', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendNonAttemptRecord(source, nonAttemptInput(), { deviceId: 'has/slash' }),
    ).rejects.toThrow();
  });

  it('a second device converges on the same non-attempt history — merge-by-eventId, no bespoke sync', async () => {
    const source = new FolderSource(tempRoot);
    await appendNonAttemptRecord(source, nonAttemptInput(), {
      deviceId: 'device-a',
      generateEventId: () => 'non-attempt-a',
    });
    await appendNonAttemptRecord(source, nonAttemptInput({ trigger: 'on-demand' }), {
      deviceId: 'device-b',
      generateEventId: () => 'non-attempt-b',
    });

    const rawA = await readFile(join(tempRoot, reviewLogPath('2026-09-25', 'device-a')), 'utf8');
    const rawB = await readFile(join(tempRoot, reviewLogPath('2026-09-25', 'device-b')), 'utf8');
    const merged = mergeReviewLogRecords(
      parseReviewLog(rawA).records,
      parseReviewLog(rawB).records,
    );

    expect(merged.duplicateEventIds).toEqual([]);
    expect(merged.records.map((r) => r.kind)).toEqual(['non-attempt', 'non-attempt']);
  });
});

// `[D-386]` (`ol-95vv.8`): since v6, a verdict is written only to the
// top-level `explainBackCorrectness`, with its own stamp. The nested field is
// a legacy carry the v6 schema keeps for v5 history, and no writer produces it.
describe('appendReviewLogRecord — explain-back correctness at v6 ([D-386])', () => {
  let tempRoot: string;
  const depthStamp = { taskId: 'grade.explain-back.v1', promptVersion: 'v', modelId: 'm' };
  const judgeStamp = { taskId: 'explain-back.judge.v1', promptVersion: 'v', modelId: 'm' };

  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'olea-review-log-d386-'));
  });
  afterEach(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });

  function explainBack(overrides: Partial<ReviewLogRecordInput> = {}): ReviewLogRecordInput {
    return baseInput({
      instrumentId: 'explain-back:imbrication:1',
      instrumentType: 'explain-back',
      rating: null,
      ...overrides,
    });
  }

  it('writes a top-level verdict with its own stamp, and reads it back unchanged', async () => {
    const source = new FolderSource(tempRoot);
    const { record, path } = await appendReviewLogRecord(
      source,
      explainBack({
        explainBackCorrectness: { verdict: 'correct', artifactProvenance: judgeStamp },
      }),
      { deviceId: 'desktop' },
    );
    expect(record.schemaVersion).toBe(6);
    const parsed = parseReviewLog(await readFile(join(tempRoot, path), 'utf8'));
    expect(parsed.invalidLines).toEqual([]);
    expect(parsed.records).toEqual([record]);
  });

  it('refuses the nested verdict on a new record, and writes nothing', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendReviewLogRecord(
        source,
        explainBack({
          explainBackGrade: {
            soloLevel: 'relational',
            correctness: 'correct',
            contentRef: 'content-1',
            revisionOf: null,
            artifactProvenance: depthStamp,
          },
        }),
        { deviceId: 'desktop' },
      ),
    ).rejects.toThrow(/D-386/);
    const day = reviewLogPath('2026-08-10', 'desktop');
    expect(await source.exists(day)).toBe(false);
  });

  it('refuses a record carrying both places at once — the schema, before anything is written', async () => {
    const source = new FolderSource(tempRoot);
    await expect(
      appendReviewLogRecord(
        source,
        explainBack({
          explainBackCorrectness: { verdict: 'correct', artifactProvenance: judgeStamp },
          explainBackGrade: {
            soloLevel: 'relational',
            correctness: 'correct',
            contentRef: 'content-1',
            revisionOf: null,
            artifactProvenance: depthStamp,
          },
        }),
        { deviceId: 'desktop' },
      ),
    ).rejects.toThrow(/schema validation/);
  });
});
