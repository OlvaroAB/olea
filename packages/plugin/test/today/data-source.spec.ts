/**
 * The Today panel's read path (F6.1, P2-T09).
 *
 * Driven against a plain in-memory `VaultSource`, with no Obsidian anywhere —
 * the same property `review/ports.spec.ts` asserts for its port: if this ever
 * reaches for an `App`, this file stops compiling.
 *
 * The host behaviours worth stating up front, because they are real host
 * behaviour rather than hypotheticals (C5.2a, `ol-yk1c`):
 *
 *  - **A host whose `list()` cannot see `.olea/reviews/` at all** — the real
 *    `ObsidianSource` case, since Obsidian's `vault.getFiles()` never returns
 *    dot-prefixed trees. The per-day probe is what makes this device's
 *    history readable regardless.
 *  - **A host whose `list()` throws on the dot-prefixed path** — also a
 *    legitimate host, not an error condition; the probe survives it the same
 *    way.
 *  - **A host whose `list()` can see the folder** — `FolderSource` included,
 *    once it is asked with `under` pointed directly at the dot-prefixed root.
 *    Then another device's file is discoverable, and her phone's reviews
 *    count.
 *
 * A host that cannot list, and a host that lists honestly but finds nothing,
 * return the identical empty array — so `discoveryDegraded` is the fourth
 * thing tested below: it distinguishes "there is real history here that the
 * listing failed to surface" from "there is nothing to surface".
 */

import type { StudyPlanEnvelope } from 'olea-contracts';
import { GOVERNING_FRESH_FOR_SECONDS, GOVERNING_GOVERNS_FOR_SECONDS } from 'olea-contracts';
import type {
  ComposedStudySession,
  CompositionRecord,
  ConceptReadCoverage,
  ConceptRelation,
  StudyPlanStore,
  StudySessionItem,
  VaultSource,
} from 'olea-core';
import {
  appendCompositionRecord,
  appendDisputeRecord,
  appendReviewLogRecord,
  appendSuspendRecord,
  appendVerdictRecord,
  calendarDayFromLocalDate,
  computeAllConceptMastery,
  contestClaim,
  createFsrsScheduler,
  EMPTY_REGISTRY_OVERRIDES,
  enumerateVaultInstruments,
  parseCompositionRecord,
  provisionalConceptKey,
  pruneConcept,
  readReviewLogHistory,
  resolveDispute,
} from 'olea-core';
import { describe, expect, it } from 'vitest';
import { extractConceptsFromVault } from '../../src/concept/wiring.js';
import { createLocalGroveProvider } from '../../src/grove/provider.js';
import { ObsidianGroveReadCompletenessStore } from '../../src/grove/read-completeness-store.js';
import {
  ObsidianProcessedRevisionStore,
  PROCESSED_REVISION_STORAGE_KEY,
} from '../../src/ingestion/processed-revisions/store.js';
import { ObsidianRegistryOverridesStore } from '../../src/registry/overrides-store.js';
import { createStudySessionHolder } from '../../src/session/holder.js';
import { rhythmQuietLine } from '../../src/today/copy.js';
import {
  createRhythmSource,
  createVaultInstrumentSource,
  createVaultScopeSource,
  createVaultTrendsSource,
  DEFAULT_STREAK_WINDOW_DAYS,
  endOfLocalDay,
  loadTodayPanel,
  localToday,
  readReviewHistory,
  type TodayInstrumentSource,
  type TodayRhythmSource,
  type TodayTrendsSource,
  unavailableInstrumentSource,
} from '../../src/today/data-source.js';
import { ObsidianTermWindowStore } from '../../src/today/term-window-store.js';
import { memoryVault, unreadableVault } from '../review/memory-vault.js';

const DEVICE = 'olea-testdevice1';
const OTHER_DEVICE = 'olea-herphone01';

// Deliberately still v3 lines, and deliberately not migrated (`ol-g6zg`): this
// is what a semester of her existing history looks like on disk, and the Today
// panel has to count it. A fixture regenerated at the current version would
// stop testing the read path that matters most for an alpha user upgrading.
function reviewLine(day: string, eventId: string): string {
  return JSON.stringify({
    schemaVersion: 3,
    kind: 'review',
    eventId,
    timestamp: `${day}T20:00:00-04:00`,
    instrumentId: 'qa:clast-imbrication:1',
    instrumentType: 'qa',
    rating: 'good',
    wasUnsure: false,
    durationMs: 1200,
    selectionContext: {
      dueState: 'due',
      examProximity: null,
      yieldRank: null,
      masteryAtTime: 'sprout',
      instrumentTypesOffered: ['qa'],
      planVersion: null,
    },
    conceptIds: ['clast-imbrication'],
  });
}

function suspendLine(day: string, eventId: string): string {
  return JSON.stringify({
    schemaVersion: 3,
    kind: 'suspend',
    eventId,
    timestamp: `${day}T20:00:00-04:00`,
    instrumentId: 'qa:clast-imbrication:1',
    conceptIds: ['clast-imbrication'],
  });
}

interface FakeVaultOptions {
  /** Whether `list()` can see the dot-prefixed log folder, as a real host may or may not. */
  readonly listSeesDotFolder?: boolean;
}

function fakeVault(
  files: Record<string, string>,
  options: FakeVaultOptions = {},
): { vault: VaultSource; reads: string[] } {
  const reads: string[] = [];
  const unreachable = (name: string) => () => {
    throw new Error(`the Today data source must not call VaultSource.${name}`);
  };
  const vault = {
    async list() {
      if (options.listSeesDotFolder !== true) return [];
      return Object.keys(files).sort();
    },
    async exists(path: string) {
      return Object.hasOwn(files, path);
    },
    async read(path: string) {
      reads.push(path);
      const content = files[path];
      if (content === undefined) throw new Error(`no such file: ${path}`);
      return content;
    },
    readBinary: unreachable('readBinary'),
    write: unreachable('write'),
    watch: unreachable('watch'),
  } as unknown as VaultSource;
  return { vault, reads };
}

function logPath(day: string, deviceId: string): string {
  return `.olea/reviews/${day}.${deviceId}.jsonl`;
}

describe('readReviewHistory — this device, by exact path', () => {
  /**
   * att.md item 4 (`ol-egov.141.89.9.15`): this used to stop at `windowDays`
   * back, which fed the mastery overview (F6.2) and insights (F6.5) as well
   * as the streak — `entries` is whole-log now, and `windowDays` bounds only
   * `computeStreak`'s own walk (`DEFAULT_STREAK_WINDOW_DAYS`'s doc). The
   * exact-path probe below is bounded by `probeDays` instead (default
   * `SCHEDULING_HISTORY_PROBE_DAYS`), which the next test covers.
   */
  it('reads every day the whole-log probe reaches, not just the streak window', async () => {
    const { vault, reads } = fakeVault({
      [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n`,
      [logPath('2026-08-09', DEVICE)]: `${reviewLine('2026-08-09', 'b')}\n`,
      // Outside the streak's window, inside the whole-log probe.
      [logPath('2026-08-01', DEVICE)]: `${reviewLine('2026-08-01', 'c')}\n`,
    });
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 3,
    });
    expect(history.entries.map((e) => e.eventId).sort()).toEqual(['a', 'b', 'c']);
    expect(reads).toContain(logPath('2026-08-01', DEVICE));
  });

  it('probeDays bounds the exact-path probe on a listing-blind host, overridable for tests', async () => {
    const { vault, reads } = fakeVault({
      [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n`,
      // Outside the probe below.
      [logPath('2026-08-01', DEVICE)]: `${reviewLine('2026-08-01', 'c')}\n`,
    });
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      probeDays: 3,
    });
    expect(history.entries.map((e) => e.eventId)).toEqual(['a']);
    expect(reads).not.toContain(logPath('2026-08-01', DEVICE));
  });

  it('works on a host whose list() cannot see the dot-prefixed folder', async () => {
    const { vault } = fakeVault(
      { [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n` },
      { listSeesDotFolder: false },
    );
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.entries).toHaveLength(1);
    // The probe found real history the listing could not — this is exactly
    // the case `discoveryDegraded` exists to surface (C5.2a, `ol-yk1c`).
    expect(history.discoveryDegraded).toBe(true);
  });

  it('a vault with no log at all is no history, not an error', async () => {
    const { vault } = fakeVault({});
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history).toEqual({
      entries: [],
      disputes: [],
      windowDays: 7,
      invalidLineCount: 0,
      discoveryDegraded: false,
    });
  });

  it('reports the window it actually read, so the streak knows its own limit', async () => {
    const { vault } = fakeVault({});
    const history = await readReviewHistory(vault, DEVICE, { today: '2026-08-10' });
    expect(history.windowDays).toBe(DEFAULT_STREAK_WINDOW_DAYS);
  });
});

describe('readReviewHistory — other devices, where the host surfaces them', () => {
  it("picks up another device's file when list() can see the folder", async () => {
    const { vault } = fakeVault(
      {
        [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n`,
        [logPath('2026-08-09', OTHER_DEVICE)]: `${reviewLine('2026-08-09', 'phone')}\n`,
      },
      { listSeesDotFolder: true },
    );
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.entries.map((e) => e.eventId).sort()).toEqual(['a', 'phone']);
    // The listing demonstrably works here — it found the other device's file
    // — so there is no gap to flag, whatever this device's own history is.
    expect(history.discoveryDegraded).toBe(false);
  });

  it('ignores files in the folder that are not review logs', async () => {
    const { vault } = fakeVault(
      {
        [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n`,
        '.olea/reviews/README.md': 'not a log',
        '.olea/reviews/2026-08-10.jsonl': 'no device segment',
      },
      { listSeesDotFolder: true },
    );
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.entries.map((e) => e.eventId)).toEqual(['a']);
  });

  it('reads each file once even when both discovery paths find it', async () => {
    const { vault, reads } = fakeVault(
      { [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n` },
      { listSeesDotFolder: true },
    );
    await readReviewHistory(vault, DEVICE, { today: '2026-08-10', windowDays: 7 });
    expect(reads).toEqual([logPath('2026-08-10', DEVICE)]);
  });

  it('survives a host whose list() throws on a dot-prefixed path', async () => {
    const { vault } = fakeVault({
      [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n`,
    });
    // biome-ignore lint/suspicious/noExplicitAny: replacing one method on a test double
    (vault as any).list = async () => {
      throw new Error('refusing to list a hidden folder');
    };
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.entries).toHaveLength(1);
    // A host that refuses to list at all is the same "cannot prove it works"
    // signal as one that lists and finds nothing — both leave real history
    // (found here by the probe) unconfirmed by the listing.
    expect(history.discoveryDegraded).toBe(true);
  });
});

describe('readReviewHistory — discoveryDegraded (C5.2a, ol-yk1c)', () => {
  it('a host that lists honestly and finds nothing is not degraded', async () => {
    // listSeesDotFolder: true means list() returns real results (empty here,
    // since `files` is empty) — this is the "genuinely nothing here" case,
    // never distinguishable from a hiding host by the listing alone, but here
    // there is also no history on this device, so there is nothing to miss.
    const { vault } = fakeVault({}, { listSeesDotFolder: true });
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.discoveryDegraded).toBe(false);
  });

  it('a hiding host with no history anywhere yet is not degraded either', async () => {
    // A brand-new device, nothing to qualify: the flag never asserts
    // completeness, only the presence of a detectable gap, and there isn't
    // one to detect when this device itself has never written a log.
    const { vault } = fakeVault({}, { listSeesDotFolder: false });
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.discoveryDegraded).toBe(false);
  });

  it('a file outside the window still proves the listing works', async () => {
    // The raw listing is checked unfiltered by window: seeing anything in the
    // folder — even a day the streak window does not cover — is proof the
    // host can enumerate it, so a within-window gap on THIS device could not
    // be another device's file the listing failed to surface.
    const { vault } = fakeVault(
      {
        [logPath('2026-01-01', OTHER_DEVICE)]: `${reviewLine('2026-01-01', 'old')}\n`,
        [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n`,
      },
      { listSeesDotFolder: true },
    );
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 3,
    });
    expect(history.discoveryDegraded).toBe(false);
  });
});

describe('readReviewHistory — tolerance', () => {
  it('a crash-truncated final line costs that line and nothing before it', async () => {
    const { vault } = fakeVault({
      [logPath('2026-08-10', DEVICE)]:
        `${reviewLine('2026-08-10', 'a')}\n{"schemaVersion":3,"kind":"rev`,
    });
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.entries.map((e) => e.eventId)).toEqual(['a']);
    expect(history.invalidLineCount).toBe(1);
  });

  it('a suspend event comes through as an entry, and is not a review', async () => {
    const { vault } = fakeVault({
      [logPath('2026-08-10', DEVICE)]: `${suspendLine('2026-08-10', 's1')}\n`,
    });
    const history = await readReviewHistory(vault, DEVICE, {
      today: '2026-08-10',
      windowDays: 7,
    });
    expect(history.entries.map((e) => e.kind)).toEqual(['suspend']);
  });

  // `ol-egov.141.89.10.72`: a file `exists()` already confirmed, but whose `read()`
  // itself then fails (a transient I/O error, not "the file is absent") used to have
  // no handler — the raw `await vault.read(path)` threw straight out of
  // `readReviewHistory`, and `loadTodayPanel` called this before either due-count
  // path, so the whole panel (due section included) crashed rather than degrading.
  it("a file that exists but fails to read is skipped, not thrown — it isn't a claim the file has nothing to say", async () => {
    const { vault: base } = fakeVault({
      [logPath('2026-08-10', DEVICE)]: reviewLine('2026-08-10', 'a'),
    });
    const failingPath = logPath('2026-08-10', DEVICE);
    const flaky: typeof base = {
      ...base,
      read: async (path) => {
        if (path === failingPath) throw new Error('memoryVault: simulated transient read failure');
        return base.read(path);
      },
    };

    const history = await readReviewHistory(flaky, DEVICE, { today: '2026-08-10', windowDays: 7 });

    expect(history.entries).toEqual([]);
  });
});

describe('endOfLocalDay and localToday', () => {
  it('the end of her day is the last millisecond of it, in her zone', () => {
    const end = endOfLocalDay(new Date(2026, 7, 10, 9, 15));
    expect(end.getFullYear()).toBe(2026);
    expect(end.getMonth()).toBe(7);
    expect(end.getDate()).toBe(10);
    expect(end.getHours()).toBe(23);
    expect(end.getMilliseconds()).toBe(999);
  });

  it('today is the local calendar day', () => {
    expect(localToday(new Date(2026, 7, 10, 23, 30))).toBe('2026-08-10');
  });
});

describe('unavailableInstrumentSource', () => {
  it('returns null, never an empty list — an empty list would be a claim', async () => {
    await expect(unavailableInstrumentSource.listDueCandidates()).resolves.toBeNull();
  });
});

// Scenarios: features/F2-review.md, "F6.1 — The Today panel counts what the
// queue would offer" — @auto:plugin/today/data-source.spec
describe('createVaultInstrumentSource — the seam, closed', () => {
  const now = () => new Date(2026, 7, 10, 9, 15);

  function noteVault(extra: Record<string, string> = {}): VaultSource {
    const files: Record<string, string> = {
      'Courses/GEO/one.md': [
        '---',
        'topic: [Alpha]',
        'course: GEO101',
        '---',
        '',
        '## First?',
        '',
        'Alpha front::Alpha back ^a1',
        '',
        'Alpha is ==layered== here.',
        '',
      ].join('\n'),
      'Courses/MUS/two.md': [
        '---',
        'topic: [Beta]',
        'course: MUS101',
        '---',
        '',
        '## Second?',
        '',
        'Beta front::Beta back ^b1',
        '',
      ].join('\n'),
      ...extra,
    };
    return {
      async list(options = {}) {
        const extensions = options.extensions?.map((e) => e.toLowerCase());
        return Object.keys(files)
          .filter((p) => options.under === undefined || p.startsWith(`${options.under}/`))
          .filter((p) => extensions === undefined || extensions.some((e) => p.endsWith(`.${e}`)))
          .sort();
      },
      async read(path: string) {
        const value = files[path];
        if (value === undefined) throw new Error(`no such file ${path}`);
        return value;
      },
      async readBinary(path: string) {
        return new TextEncoder().encode(await this.read(path));
      },
      async write(path: string, content: string) {
        files[path] = content;
      },
      async exists(path: string) {
        return Object.hasOwn(files, path);
      },
      watch() {
        return () => undefined;
      },
    } as VaultSource;
  }

  it('counts every instrument the vault carries, grouped by course', async () => {
    const source = createVaultInstrumentSource({
      vault: noteVault(),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    });
    const due = await source.listDueCandidates();
    expect(due).not.toBeNull();
    expect(due).toHaveLength(3);
    expect(new Set(due?.map((d) => d.courseCode))).toEqual(new Set(['GEO101', 'MUS101']));
    // Never reviewed, so every one is due now — `due: null` means now.
    expect(due?.every((d) => d.due === null)).toBe(true);
  });

  it('the panel counts them, so the due summary is present rather than absent', async () => {
    const vm = await loadTodayPanel({
      vault: noteVault(),
      deviceId: DEVICE,
      instruments: createVaultInstrumentSource({
        vault: noteVault(),
        scheduler: createFsrsScheduler(),
        deviceId: DEVICE,
        now,
      }),
      now,
      windowDays: 30,
    });
    expect(vm.due).not.toBeNull();
    expect(vm.due?.total).toBe(3);
    expect(vm.due?.courses.reduce((sum, row) => sum + row.count, 0)).toBe(vm.due?.total);
  });

  it('an instrument reviewed into the future is not counted today', async () => {
    const vault = noteVault();
    const bare = createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    });
    const all = await bare.listDueCandidates();
    const target = all?.[0];
    if (target === undefined) throw new Error('expected an instrument');

    await vault.write(
      logPath('2026-08-10', DEVICE),
      `${JSON.stringify({
        schemaVersion: 3,
        kind: 'review',
        eventId: 'r1',
        timestamp: '2026-08-10T08:00:00-04:00',
        instrumentId: target.instrumentId,
        instrumentType: 'qa',
        rating: 'good',
        wasUnsure: false,
        durationMs: null,
        selectionContext: {
          dueState: 'new',
          examProximity: null,
          yieldRank: null,
          masteryAtTime: null,
          instrumentTypesOffered: ['qa'],
          planVersion: null,
        },
        conceptIds: ['Alpha'],
      })}\n`,
    );

    const vm = await loadTodayPanel({
      vault,
      deviceId: DEVICE,
      instruments: createVaultInstrumentSource({
        vault,
        scheduler: createFsrsScheduler(),
        deviceId: DEVICE,
        now,
      }),
      now,
      windowDays: 30,
    });
    // A Good today pushes it past the end of her day; the other two remain.
    expect(vm.due?.total).toBe(2);
  });

  it('a suspended instrument is not counted, because the source reads the whole log', async () => {
    const vault = noteVault();
    const bare = createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    });
    const all = await bare.listDueCandidates();
    const target = all?.[0];
    if (target === undefined) throw new Error('expected an instrument');

    // Deliberately far outside the streak's trailing window: a source that
    // read only the window would forget it and count her suspended card.
    await vault.write(
      logPath('2025-09-01', DEVICE),
      `${JSON.stringify({
        schemaVersion: 3,
        kind: 'suspend',
        eventId: 's1',
        timestamp: '2025-09-01T08:00:00-04:00',
        instrumentId: target.instrumentId,
        conceptIds: ['Alpha'],
      })}\n`,
    );

    const due = await createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    }).listDueCandidates();
    expect(due).toHaveLength(2);
    expect(due?.map((d) => d.instrumentId)).not.toContain(target.instrumentId);
  });

  // `ol-egov.141.89.2.14`: the legacy (no-holder/no-composer) path used to filter
  // `session.suspended` alone here, so a rejected instrument — a stronger fact than a plain
  // suspension (C5.3 as amended by `[D-396]`) — still reached this count. Same shape as the
  // suspend test above, through the same production writer's record shape
  // (`registry/provider.ts`'s `rejectWithheldItem` writes exactly this `kind: 'verdict'` line).
  it('a rejected instrument is not counted, and her deliberate restore brings it back', async () => {
    const vault = noteVault();
    const bare = createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    });
    const all = await bare.listDueCandidates();
    const target = all?.[0];
    if (target === undefined) throw new Error('expected an instrument');

    await appendVerdictRecord(
      vault,
      {
        instrumentId: target.instrumentId,
        instrumentType: 'qa',
        conceptIds: ['Alpha'],
        timestamp: '2026-08-09T09:00:00-04:00',
        verdict: 'rejected',
        artifactProvenance: { taskId: 'task-1', promptVersion: 'v1', modelId: 'model-1' },
      },
      { deviceId: DEVICE, generateEventId: () => 'verdict-1' },
    );

    const rejected = await createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    }).listDueCandidates();
    expect(rejected).toHaveLength(2);
    expect(rejected?.map((d) => d.instrumentId)).not.toContain(target.instrumentId);

    // Restore control (`[D-396]`): only her deliberate restore — an `accepted` verdict
    // naming the rejection in `restores` — brings it back.
    await appendVerdictRecord(
      vault,
      {
        instrumentId: target.instrumentId,
        instrumentType: 'qa',
        conceptIds: ['Alpha'],
        timestamp: '2026-08-10T09:00:00-04:00',
        verdict: 'accepted',
        restores: 'verdict-1',
      },
      { deviceId: DEVICE, generateEventId: () => 'verdict-2' },
    );

    const restored = await createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    }).listDueCandidates();
    expect(restored).toHaveLength(3);
    expect(restored?.map((d) => d.instrumentId)).toContain(target.instrumentId);
  });

  it('a vault it cannot walk says "cannot count yet", never zero', async () => {
    const broken = {
      async list() {
        throw new Error('the vault is unreadable');
      },
    } as unknown as VaultSource;

    const vm = await loadTodayPanel({
      vault: noteVault(),
      deviceId: DEVICE,
      instruments: createVaultInstrumentSource({
        vault: broken,
        scheduler: createFsrsScheduler(),
        deviceId: DEVICE,
        now,
      }),
      now,
      windowDays: 30,
    });
    expect(vm.due).toBeNull();
  });

  it('a vault with no instruments at all is a real zero, not an absence', async () => {
    const empty = {
      async list() {
        return [];
      },
      async read() {
        throw new Error('nothing to read');
      },
      async readBinary() {
        throw new Error('nothing to read');
      },
      async write() {
        return undefined;
      },
      async exists() {
        return false;
      },
      watch() {
        return () => undefined;
      },
    } as unknown as VaultSource;

    const vm = await loadTodayPanel({
      vault: empty,
      deviceId: DEVICE,
      instruments: createVaultInstrumentSource({
        vault: empty,
        scheduler: createFsrsScheduler(),
        deviceId: DEVICE,
        now,
      }),
      now,
      windowDays: 30,
    });
    expect(vm.due).toEqual({ total: 0, newCount: 0, courses: [] });
  });

  describe('C7.9 containment co-presence reaches this call site too (ol-v7r5.7)', () => {
    /** Beta is part of Alpha — `from` is the finer side, `to` the container (`session/containment.ts`'s convention). */
    const partOfAlphaBeta: ConceptRelation = {
      type: 'part-of',
      from: 'Beta',
      to: 'Alpha',
      provenance: 'model-proposed',
      confidence: 0.9,
      introducingPassages: {
        from: {
          sourcePath: 'Courses/MUS/two.md',
          location: { page: 1, charRange: { start: 0, end: 1 } },
        },
        to: {
          sourcePath: 'Courses/GEO/one.md',
          location: { page: 1, charRange: { start: 0, end: 1 } },
        },
      },
    };

    it("with no relations threaded, both concepts count (today's no-op baseline)", async () => {
      const due = await createVaultInstrumentSource({
        vault: noteVault(),
        scheduler: createFsrsScheduler(),
        deviceId: DEVICE,
        now,
      }).listDueCandidates();
      expect(new Set(due?.map((d) => d.courseCode))).toEqual(new Set(['GEO101', 'MUS101']));
    });

    it('threading a live part-of edge drops the container (GEO101/Alpha), keeping the part (MUS101/Beta)', async () => {
      const due = await createVaultInstrumentSource({
        vault: noteVault(),
        scheduler: createFsrsScheduler(),
        deviceId: DEVICE,
        now,
        relations: [partOfAlphaBeta],
      }).listDueCandidates();
      expect(due).not.toBeNull();
      expect(due?.every((d) => d.courseCode === 'MUS101')).toBe(true);
      expect(due).toHaveLength(1);
    });
  });
});

// ---------------------------------------------------------------------------
// `[SESS-8.5]` (`ol-egov.132.5`, `docs/dev/one-assembly-path.md` §3a/§3c):
// Today reads the one composed-session holder Home and the review tab read,
// rather than running its own `buildReviewSession` selection. Everything
// above this point drives the LEGACY, no-holder-supplied path unchanged
// (`createVaultInstrumentSource`'s own doc: it survives for callers that
// have not migrated — the workbench and the simulator).
// ---------------------------------------------------------------------------

/**
 * A minimal, hand-built `ComposedStudySession` naming exactly which
 * instruments and courses this suite wants Today to count — the same
 * "state it, do not re-derive the composer's own selection" posture
 * `open-session.spec.ts`'s `composedSessionFixture` documents. Every field
 * this suite never reads (`courseShares`/`forcedCourses`/`overflow`, the
 * model's `leftOut`/`nextAssessment`/…) is a harmless, unused default.
 */
function fixtureComposedSession(
  items: ReadonlyArray<{
    readonly instrumentId: string;
    readonly course: string;
    readonly obligationClass?: StudySessionItem['obligationClass'];
  }>,
  now: Date,
): ComposedStudySession {
  const modelItems: StudySessionItem[] = items.map((item, index) => ({
    position: index + 1,
    instrumentId: item.instrumentId,
    instrumentType: 'qa',
    notePath: `Courses/${item.course}/note-${index}.md`,
    noteTitle: `Note ${index}`,
    conceptName: `Concept ${index}`,
    course: item.course,
    gapClass: 'coverage-gap',
    gapRank: index + 1,
    gapScore: 1,
    estimatedSeconds: 60,
    durationSource: 'assumed',
    formatMatch: 'no-preference',
    ...(item.obligationClass !== undefined ? { obligationClass: item.obligationClass } : {}),
  }));
  return {
    model: {
      asOf: calendarDayFromLocalDate(now),
      budgetMinutes: 20,
      budgetSeconds: 1200,
      plannedSeconds: modelItems.length * 60,
      items: modelItems,
      leftOut: [],
      leftOutInstrumentCount: 0,
      consideredRowCount: modelItems.length,
      formatPreference: 'unknown',
      nextAssessment: null,
      durationBasis: 'assumed',
      focusConcept: null,
    },
    overflow: [],
    courseShares: new Map(),
    forcedCourses: [],
    obligationClasses: new Map(),
    citationRecheckQueued: new Set(),
    citationRevalidationPending: new Set(),
    // `[SESS-11]` (`ol-egov.132.12`): this suite never composes anything for
    // containment to drop — an empty, honest default, not a claim about the
    // filter's real behaviour.
    containmentDropped: [],
  };
}

describe('createVaultInstrumentSource — [SESS-8.5] reading the shared composition', () => {
  const now = () => new Date(2026, 7, 10, 9, 15);

  /** Fails loudly if reached — the same guard `open-session.spec.ts` uses for its "should not be reachable" fixtures. */
  const composeDefaultStudySessionUnreachable = (): Promise<ComposedStudySession | null> => {
    throw new Error(
      'data-source.spec: composeDefaultStudySession should not be reachable — this fixture pre-seeds an active holder',
    );
  };

  it('counts the held composition when the holder is already active, and never re-enters it', async () => {
    const holder = createStudySessionHolder();
    const composed = fixtureComposedSession(
      [
        { instrumentId: 'qa:alpha:1', course: 'GEO101', obligationClass: 'unmet' },
        { instrumentId: 'qa:beta:1', course: 'MUS101', obligationClass: 'recall-due' },
        { instrumentId: 'qa:gamma:1', course: 'GEO101', obligationClass: 'baseline-due' },
      ],
      now(),
    );
    holder.enter(now(), composed);
    const sittingBefore = holder.getSitting();

    const source = createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession: composeDefaultStudySessionUnreachable,
    });
    const due = await source.listDueCandidates();

    expect(due).not.toBeNull();
    expect(due).toHaveLength(3);
    expect(new Set(due?.map((d) => d.courseCode))).toEqual(new Set(['GEO101', 'MUS101']));
    // Never a second composition, never a re-entry: same sitting, by reference.
    expect(holder.getSitting()).toBe(sittingBefore);
  });

  // `ol-egov.141.89.2.14`: a HELD sitting names an instrument she has since rejected through
  // the production writer — the exact "composed before she rejected the item" gap
  // `review/open-session.ts`'s own present-time check exists for, mirrored here for Today's
  // count. `dueInstrumentsFromComposition` used to read `sitting.items` unchecked.
  it('a rejected instrument in the held composition is not counted, and her deliberate restore brings it back', async () => {
    const holder = createStudySessionHolder();
    const composed = fixtureComposedSession(
      [
        { instrumentId: 'qa:alpha:1', course: 'GEO101', obligationClass: 'unmet' },
        { instrumentId: 'qa:beta:1', course: 'MUS101', obligationClass: 'recall-due' },
      ],
      now(),
    );
    holder.enter(now(), composed);

    const vault = memoryVault({});
    // The production writer's own record shape (`registry/provider.ts`'s `rejectWithheldItem`).
    await appendVerdictRecord(
      vault,
      {
        instrumentId: 'qa:alpha:1',
        instrumentType: 'qa',
        conceptIds: ['Alpha'],
        timestamp: '2026-08-09T09:00:00-04:00',
        verdict: 'rejected',
        artifactProvenance: { taskId: 'task-1', promptVersion: 'v1', modelId: 'model-1' },
      },
      { deviceId: DEVICE, generateEventId: () => 'verdict-1' },
    );

    const rejected = await createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession: composeDefaultStudySessionUnreachable,
    }).listDueCandidates();

    expect(rejected).not.toBeNull();
    expect(rejected?.map((d) => d.instrumentId)).not.toContain('qa:alpha:1');
    expect(rejected?.map((d) => d.instrumentId)).toContain('qa:beta:1');
    expect(rejected).toHaveLength(1);

    // Restore control (`[D-396]`): only her deliberate restore lifts it.
    await appendVerdictRecord(
      vault,
      {
        instrumentId: 'qa:alpha:1',
        instrumentType: 'qa',
        conceptIds: ['Alpha'],
        timestamp: '2026-08-10T09:00:00-04:00',
        verdict: 'accepted',
        restores: 'verdict-1',
      },
      { deviceId: DEVICE, generateEventId: () => 'verdict-2' },
    );

    const restored = await createVaultInstrumentSource({
      vault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession: composeDefaultStudySessionUnreachable,
    }).listDueCandidates();

    expect(restored?.map((d) => d.instrumentId)).toContain('qa:alpha:1');
    expect(restored).toHaveLength(2);
  });

  it('marks an unmet-obligation item as never-reviewed (F6.1 newCount), every other class as due now', async () => {
    const holder = createStudySessionHolder();
    holder.enter(
      now(),
      fixtureComposedSession(
        [
          { instrumentId: 'qa:alpha:1', course: 'GEO101', obligationClass: 'unmet' },
          { instrumentId: 'qa:beta:1', course: 'GEO101', obligationClass: 'recall-due' },
          { instrumentId: 'qa:gamma:1', course: 'GEO101', obligationClass: 'baseline-due' },
          { instrumentId: 'qa:delta:1', course: 'GEO101', obligationClass: 'elective' },
        ],
        now(),
      ),
    );

    const due = await createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession: composeDefaultStudySessionUnreachable,
    }).listDueCandidates();

    const byId = new Map(due?.map((d) => [d.instrumentId, d]));
    expect(byId.get('qa:alpha:1')?.due).toBeNull();
    expect(byId.get('qa:beta:1')?.due).not.toBeNull();
    expect(byId.get('qa:gamma:1')?.due).not.toBeNull();
    expect(byId.get('qa:delta:1')?.due).not.toBeNull();

    const vm = await loadTodayPanel({
      vault: memoryVault({}),
      deviceId: DEVICE,
      instruments: {
        listDueCandidates: async () => due,
      },
      now,
      windowDays: 30,
    });
    expect(vm.due?.total).toBe(4);
    expect(vm.due?.newCount).toBe(1);
  });

  it('composes once through the port when the holder is idle, and does not enter the result into it', async () => {
    const holder = createStudySessionHolder();
    expect(holder.getSitting().status).toBe('idle');
    let calls = 0;
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> => {
      calls += 1;
      return fixtureComposedSession(
        [{ instrumentId: 'qa:alpha:1', course: 'GEO101', obligationClass: 'unmet' }],
        now(),
      );
    };

    const due = await createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    }).listDueCandidates();

    expect(due).toHaveLength(1);
    expect(calls).toBe(1);
    // Today is a reader only — only Start (`main.ts`'s
    // `enterStudySessionHolderForStart`) may enter the holder.
    expect(holder.getSitting().status).toBe('idle');
  });

  it('calls the composer port at most once per load — never a second, private composition', async () => {
    const holder = createStudySessionHolder();
    let calls = 0;
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> => {
      calls += 1;
      return fixtureComposedSession([{ instrumentId: 'qa:alpha:1', course: 'GEO101' }], now());
    };
    const source = createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    });

    await source.listDueCandidates();
    expect(calls).toBe(1);

    calls = 0;
    await source.listDueCandidates();
    expect(calls).toBe(1);
  });

  it('a study plan not yet configured (the port returns null) reads as "cannot count yet", never a zero', async () => {
    const holder = createStudySessionHolder();
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> => null;

    const due = await createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    }).listDueCandidates();

    expect(due).toBeNull();
  });

  // `ol-egov.141.89.10.72`: a vault-read failure while composing (e.g. `session-builder/
  // provider.ts`'s `composeStudySessionForRequest`, through `main.ts`'s
  // `composeDefaultStudySession`) used to have no handler on this branch and threw an
  // uncaught error out of `listDueCandidates()` itself. Mirrors the legacy route's own
  // `legacyDueCandidates` try/catch (this file, above): a thrown composer reads as "cannot
  // count yet", the identical statement an unreadable vault already produces on that path,
  // never a crash and never a suppressed zero.
  it('a vault-read failure while composing on the idle branch reads as "cannot count yet", never an uncaught error', async () => {
    const holder = createStudySessionHolder();
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> => {
      throw new Error('data-source.spec: simulated vault-read failure during composition');
    };

    const source = createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    });

    await expect(source.listDueCandidates()).resolves.toBeNull();
    // No reason to report either — there is nothing honest to say beyond "cannot count yet",
    // the same posture a `null` composition already takes.
    expect(source.sessionCompositionOutcome?.()).toBeUndefined();
  });
});

// Scenarios: features/F6-today.md, "F6.1 — Composed, not composed, and
// cannot count yet are three different states" (`[D-373]`) —
// @auto:plugin/today/data-source.spec
describe('createVaultInstrumentSource — [D-373] an empty ranked session is not a true zero', () => {
  const now = () => new Date(2026, 7, 10, 9, 15);

  const scheduledVault = memoryVault({
    'Courses/GEO/one.md': [
      '---',
      'topic: [Alpha]',
      'course: GEO101',
      '---',
      '',
      '## First?',
      '',
      'Alpha front::Alpha back ^a1',
      '',
    ].join('\n'),
  });

  it('falls back to the known due count when the composition ranked no concepts, and records why', async () => {
    const holder = createStudySessionHolder();
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> =>
      fixtureComposedSession([], now());

    const source = createVaultInstrumentSource({
      vault: scheduledVault,
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    });

    const due = await source.listDueCandidates();

    // FAILING-FIRST (before this bead): an empty composition returned `[]`
    // here unconditionally — a true zero the vault's own scheduled
    // instrument directly contradicts.
    expect(due).not.toBeNull();
    expect(due).toHaveLength(1);
    expect(due?.[0]?.courseCode).toBe('GEO101');
    expect(source.sessionCompositionOutcome?.()).toEqual({
      composed: false,
      reason: 'nothing-assessed-soon',
    });
  });

  it('a vault with nothing scheduled either still reports the real, known zero — plus the reason, never "cannot count yet"', async () => {
    const holder = createStudySessionHolder();
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> =>
      fixtureComposedSession([], now());

    const source = createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    });

    const due = await source.listDueCandidates();

    expect(due).toEqual([]);
    expect(source.sessionCompositionOutcome?.()).toEqual({
      composed: false,
      reason: 'nothing-assessed-soon',
    });
  });

  it('a real, non-empty composition still reports composed: true — unchanged from before this bead', async () => {
    const holder = createStudySessionHolder();
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> =>
      fixtureComposedSession([{ instrumentId: 'qa:alpha:1', course: 'GEO101' }], now());

    const source = createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    });

    const due = await source.listDueCandidates();

    expect(due).toHaveLength(1);
    expect(source.sessionCompositionOutcome?.()).toEqual({ composed: true });
  });

  it('a composition that cannot be produced at all stays "cannot count yet", with nothing to add', async () => {
    const holder = createStudySessionHolder();
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> => null;

    const source = createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
      studySessionHolder: holder,
      composeDefaultStudySession,
    });

    const due = await source.listDueCandidates();

    expect(due).toBeNull();
    expect(source.sessionCompositionOutcome?.()).toBeUndefined();
  });

  it('the legacy (no-composer) path never sets a composition outcome — absent, not a wrong answer', async () => {
    const source = createVaultInstrumentSource({
      vault: memoryVault({}),
      scheduler: createFsrsScheduler(),
      deviceId: DEVICE,
      now,
    });

    await source.listDueCandidates();

    expect(source.sessionCompositionOutcome?.()).toBeUndefined();
  });

  it('loadTodayPanel carries the known due count and the composition outcome through to the view model', async () => {
    const holder = createStudySessionHolder();
    const composeDefaultStudySession = async (): Promise<ComposedStudySession | null> =>
      fixtureComposedSession([], now());

    const vm = await loadTodayPanel({
      vault: scheduledVault,
      deviceId: DEVICE,
      instruments: createVaultInstrumentSource({
        vault: scheduledVault,
        scheduler: createFsrsScheduler(),
        deviceId: DEVICE,
        now,
        studySessionHolder: holder,
        composeDefaultStudySession,
      }),
      now,
      windowDays: 30,
    });

    expect(vm.due).not.toBeNull();
    expect(vm.due?.total).toBe(1);
    expect(vm.sessionComposition).toEqual({ composed: false, reason: 'nothing-assessed-soon' });
  });

  it('loadTodayPanel omits sessionComposition entirely for a source that never wires the signal (exactOptionalPropertyTypes)', async () => {
    const vm = await loadTodayPanel({
      vault: memoryVault({}),
      deviceId: DEVICE,
      instruments: { listDueCandidates: async () => [] },
      now,
      windowDays: 30,
    });

    expect('sessionComposition' in vm).toBe(false);
  });
});

describe('loadTodayPanel', () => {
  const now = () => new Date(2026, 7, 10, 9, 15);

  it('folds the log into a streak and reports the due set as unknown', async () => {
    const { vault } = fakeVault({
      [logPath('2026-08-10', DEVICE)]: `${reviewLine('2026-08-10', 'a')}\n`,
      [logPath('2026-08-09', DEVICE)]: `${reviewLine('2026-08-09', 'b')}\n`,
    });
    const vm = await loadTodayPanel({
      vault,
      deviceId: DEVICE,
      instruments: unavailableInstrumentSource,
      now,
      windowDays: 30,
    });
    expect(vm.streak.currentDays).toBe(2);
    expect(vm.streak.studiedToday).toBe(true);
    expect(vm.due).toBeNull();
  });

  it('a day whose only entry is a suspend does not count as studying', async () => {
    const { vault } = fakeVault({
      [logPath('2026-08-10', DEVICE)]: `${suspendLine('2026-08-10', 's1')}\n`,
      [logPath('2026-08-09', DEVICE)]: `${reviewLine('2026-08-09', 'b')}\n`,
    });
    const vm = await loadTodayPanel({
      vault,
      deviceId: DEVICE,
      instruments: unavailableInstrumentSource,
      now,
      windowDays: 30,
    });
    expect(vm.streak.studiedToday).toBe(false);
    // Yesterday is still intact, so the run is not lost — it is one day.
    expect(vm.streak.currentDays).toBe(1);
  });

  it('counts what a real instrument source hands it', async () => {
    const instruments: TodayInstrumentSource = {
      async listDueCandidates() {
        return [
          { instrumentId: 'a', courseCode: 'BIOL204', courseName: 'Sandstone', due: null },
          {
            instrumentId: 'b',
            courseCode: 'BIOL204',
            courseName: 'Sandstone',
            due: '2026-08-10T08:00:00Z',
          },
          {
            instrumentId: 'c',
            courseCode: 'STAT110',
            courseName: 'Counterpoint',
            due: '2026-09-01T08:00:00Z',
          },
        ];
      },
    };
    const { vault } = fakeVault({});
    const vm = await loadTodayPanel({
      vault,
      deviceId: DEVICE,
      instruments,
      now,
      windowDays: 30,
    });
    expect(vm.due).toEqual({
      total: 2,
      // One of the two carries no due instant, which is the never-reviewed
      // case and therefore the new one (F6.1).
      newCount: 1,
      courses: [{ courseCode: 'BIOL204', courseName: 'Sandstone', count: 2 }],
    });
  });

  it('an enumerable but empty instrument set is a real zero', async () => {
    const { vault } = fakeVault({});
    const vm = await loadTodayPanel({
      vault,
      deviceId: DEVICE,
      instruments: { listDueCandidates: async () => [] },
      now,
      windowDays: 30,
    });
    expect(vm.due).toEqual({ total: 0, newCount: 0, courses: [] });
  });

  /**
   * `ol-95vv.5`: `panel.ts`/`data-source.ts` now supply `MasteryVitalityInputs`
   * (a real `createFsrsScheduler()`, `now`, and the declared holding-cut
   * fallback) the same way `registry/provider.ts`'s
   * `createLocalRegistryProvider` already does, so `CourseMastery.vitality`
   * is no longer `null` in production (D-116's fallback — see
   * `mastery-overview.ts`'s own doc for the gap this closes).
   *
   * Deliberately **no stubbed scheduler** here, unlike `mastery-overview.
   * spec.ts`'s own vitality suite: the point of this test is that
   * `loadTodayPanel` — the real production path (`main.ts:751`) — wires a
   * real one, not that the vitality fold's arithmetic is correct (that is
   * `sprig.spec.ts`'s job, re-asserted at the `buildMasteryOverview` layer by
   * `mastery-overview.spec.ts`). An MCQ-only concept is the fixture because
   * its answer is independent of whatever the real scheduler says (R3's
   * filter excludes recognition-tier instruments from the fold entirely
   * before retrievability is ever asked), so the assertion holds however
   * `createFsrsScheduler()` happens to score it. INV-3: every course code and
   * concept name below is invented.
   */
  describe('F6.2 mastery vitality reaches production (ol-95vv.5)', () => {
    it('an MCQ-only concept reads "too early to say" through the real panel path', async () => {
      const conceptId = provisionalConceptKey({ name: 'Coined Concept', boundNotePath: null });
      const mcqReviewLine = (day: string, eventId: string) =>
        JSON.stringify({
          schemaVersion: 3,
          kind: 'review',
          eventId,
          timestamp: `${day}T20:00:00-04:00`,
          instrumentId: `mcq:${conceptId}:1`,
          instrumentType: 'mcq',
          rating: 'good',
          wasUnsure: false,
          durationMs: 1200,
          selectionContext: {
            dueState: 'due',
            examProximity: null,
            yieldRank: null,
            masteryAtTime: null,
            instrumentTypesOffered: ['mcq'],
            planVersion: null,
          },
          conceptIds: [conceptId],
        });

      const vault = memoryVault({
        'Notes/coined-one.md': [
          '---',
          'topic: [Coined Concept]',
          'course: TESTC303',
          '---',
          '',
          '```olea-mcq',
          'stem: Which one is it?',
          'answer: The right one',
          'distractor: d1',
          'distractor: d2',
          'distractor: d3',
          'distractor: d4',
          'feedback: Because of the thing.',
          '```',
          '',
        ].join('\n'),
        [logPath('2026-08-20', DEVICE)]: `${mcqReviewLine('2026-08-20', 'e1')}\n`,
        [logPath('2026-08-24', DEVICE)]: `${mcqReviewLine('2026-08-24', 'e2')}\n`,
        [logPath('2026-08-28', DEVICE)]: `${mcqReviewLine('2026-08-28', 'e3')}\n`,
      });

      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now: () => new Date(2026, 8, 1, 9, 0),
        windowDays: 30,
        trends: createVaultTrendsSource({ vault }),
      });

      expect(vm.mastery).not.toBeNull();
      const course = vm.mastery?.courses.find((c) => c.course === 'TESTC303');
      if (course === undefined) throw new Error('expected TESTC303 in the mastery overview');

      // D-116's fallback (`null`) would mean the wiring is still missing;
      // a real reading is the thing `ol-95vv.5` is proving reaches production.
      expect(course.vitality).not.toBeNull();

      const totals = { holding: 0, tending: 0, early: 0 };
      for (const stage of Object.values(course.vitality?.byStage ?? {})) {
        totals.holding += stage.holding;
        totals.tending += stage.tending;
        totals.early += stage.early;
      }
      expect(totals).toEqual({ holding: 0, tending: 0, early: 1 });
      expect(course.vitality?.tending).toEqual([]);
    });
  });

  /**
   * att.md item 4 (`ol-egov.141.89.9.15`): `readReviewHistory` used to
   * window its own read to `windowDays` back (`DEFAULT_STREAK_WINDOW_DAYS`,
   * 120), and that read fed `entries` for the mastery overview (F6.2) as
   * well as the streak — so a stage earned before the window dropped off
   * this panel while every other reader (registry, grove, ...), which folds
   * `computeAllConceptMastery` over the whole log, kept showing it.
   *
   * The "registry" side of the comparison below calls
   * `computeAllConceptMastery` directly, the same entry point att.md §2.3
   * says every reader shares — not `createVaultScopeSource`, whose own
   * concept-key derivation (`enumerateVaultInstruments`, unstamped —
   * `provisionalConceptKey`) is independent of `createVaultTrendsSource`'s
   * (`extractConceptsFromVault`, stamped — `resolveConceptKey`'s persisted
   * opaque key): a real, separate seam this bead's `owns` does not reach,
   * and mixing the two derivations here would test that seam by accident
   * rather than att.md item 4.
   *
   * The attempt below is `[D-281]`'s qualifying explain-back shape (correct,
   * relational, independent support) — the same shape
   * `data-source.invalid-instruments.spec.ts`'s `seedQualifyingAttempt`
   * uses — placed exactly 130 days before `now`, outside the 120-day
   * default window. INV-3: every course code and concept name below is
   * invented.
   */
  describe('F6.2 mastery overview reads the whole log, not a 120-day window (att.md item 4, ol-egov.141.89.9.15)', () => {
    it('a qualifying attempt 130 days old still reaches the top stage, agreeing with a whole-log fold', async () => {
      const vault = memoryVault({
        'Notes/old-growth.md': [
          '---',
          'topic: [Old Growth Concept]',
          'course: TESTC707',
          '---',
          '',
          'Front::Back',
          '',
        ].join('\n'),
      });

      // Stamped, so `createVaultTrendsSource` below (which extracts the
      // SAME way, over the SAME vault instance) resolves this exact key
      // back rather than minting an independent one — `ol-95vv.6`'s own
      // suite above uses the identical technique.
      const extracted = await extractConceptsFromVault(vault, {});
      const record = extracted[0];
      if (record === undefined) throw new Error('expected one extracted concept');
      const conceptId = record.key;

      const attemptTimestamp = '2026-01-01T09:00:00-04:00';
      // Exactly 130 days after the attempt's own timestamp — safely past the
      // 120-day default window, by plain millisecond arithmetic so the test
      // never has to reason about calendar-day rounding.
      const now = new Date(Date.parse(attemptTimestamp) + 130 * 24 * 60 * 60 * 1000);

      await appendReviewLogRecord(
        vault,
        {
          timestamp: attemptTimestamp,
          instrumentId: `card:${conceptId}:1`,
          instrumentType: 'explain-back',
          conceptIds: [conceptId],
          rating: null,
          wasUnsure: false,
          durationMs: 4000,
          selectionContext: {
            dueState: 'due',
            examProximity: null,
            yieldRank: null,
            instrumentTypesOffered: ['explain-back'],
            planVersion: null,
          },
          supportLevelShown: 'independent',
          explainBackGrade: {
            soloLevel: 'relational',
            contentRef: 'content-ref-1',
            revisionOf: null,
            artifactProvenance: { taskId: 'task-1', promptVersion: 'v1', modelId: 'model-1' },
          },
          // `[D-386]`: a verdict written today lives in its own top-level place with its own stamp.
          explainBackCorrectness: {
            verdict: 'correct',
            artifactProvenance: {
              taskId: 'explain-back.judge.v1',
              promptVersion: 'v1',
              modelId: 'model-1',
            },
          },
        },
        { deviceId: DEVICE, generateEventId: () => 'old-qualifying-1' },
      );

      // The registry's own entry point (att.md §2.3), read over the whole
      // log directly — the oracle every other reader is supposed to agree
      // with.
      const { entries } = await readReviewLogHistory(vault, {});
      const registryMastery = computeAllConceptMastery(entries, [conceptId]);
      expect(registryMastery.get(conceptId)?.state).toBe('tree');

      // The panel's own reading, over the default 120-day streak window.
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now: () => now,
        trends: createVaultTrendsSource({ vault }),
      });

      const course = vm.mastery?.courses.find((c) => c.course === 'TESTC707');
      if (course === undefined) throw new Error('expected TESTC707 in the mastery overview');
      // On the unfixed code this reads `{ ..., sprout: 0, sapling: 0, tree: 0 }`
      // (the concept falls back to `seed`, never reviewed as far as the
      // windowed read can tell) — the registry above says `tree`.
      expect(course.distribution.counts.tree).toBe(1);
    });
  });

  /**
   * `ol-egov.141.89.9.43`: `readReviewHistory`'s `disputes` return already
   * reached `history.disputes` here, but `loadTodayPanel`'s `TodayPanelInput`
   * construction dropped it before calling `buildTodayPanel` — so the
   * corrected-contest half of `[D-281]` item 4 (`../../core/today/
   * panel.ts#TodayPanelInput.disputes`, wired by `ol-4mse`) never reached the
   * real Today panel, even though `buildTodayPanel` itself already knew how
   * to use it. Mirrors `data-source.invalid-instruments.spec.ts`'s fixture
   * shape, but drives the production `loadTodayPanel` entry point directly
   * (the function this bead's `owns` covers), not `createVaultScopeSource`.
   */
  describe('loadTodayPanel forwards disputes into the mastery overview (ol-egov.141.89.9.43)', () => {
    function fixtureVault() {
      return memoryVault({
        'Notes/disputed.md': [
          '---',
          'topic: [Disputed Concept]',
          'course: TESTC404',
          '---',
          '',
          'Front::Back',
          '',
        ].join('\n'),
      });
    }

    /**
     * Resolves the SAME key `createVaultTrendsSource` below (called over the
     * same vault instance) will resolve back — matching the "130 days old"
     * test above's technique, rather than reconstructing the key by hand,
     * which drifted from the real extracted key (`boundNotePath` is never
     * really `null` once the topic is bound to a note) and silently left the
     * concept unreviewed in the distribution.
     */
    async function resolveConceptId(vault: ReturnType<typeof fixtureVault>): Promise<string> {
      const extracted = await extractConceptsFromVault(vault, {});
      const record = extracted[0];
      if (record === undefined) throw new Error('expected one extracted concept');
      return record.key;
    }

    async function seedQualifyingAttempt(
      vault: ReturnType<typeof fixtureVault>,
      conceptId: string,
      instrumentId: string,
    ) {
      await appendReviewLogRecord(
        vault,
        {
          timestamp: '2026-08-01T09:00:00-04:00',
          instrumentId,
          instrumentType: 'explain-back',
          conceptIds: [conceptId],
          rating: null,
          wasUnsure: false,
          durationMs: 4000,
          selectionContext: {
            dueState: 'due',
            examProximity: null,
            yieldRank: null,
            instrumentTypesOffered: ['explain-back'],
            planVersion: null,
          },
          supportLevelShown: 'independent',
          explainBackGrade: {
            soloLevel: 'relational',
            contentRef: 'content-ref-1',
            revisionOf: null,
            artifactProvenance: { taskId: 'task-1', promptVersion: 'v1', modelId: 'model-1' },
          },
          // `[D-386]`: a verdict written today lives in its own top-level place with its own stamp.
          explainBackCorrectness: {
            verdict: 'correct',
            artifactProvenance: {
              taskId: 'explain-back.judge.v1',
              promptVersion: 'v1',
              modelId: 'model-1',
            },
          },
        },
        { deviceId: DEVICE, generateEventId: () => 'disputed-qualifying-1' },
      );
    }

    it('a corrected grade contest withholds the top stage its proven-wrong grade earned (ol-egov.141.89.9.66)', async () => {
      const vault = fixtureVault();
      const conceptId = await resolveConceptId(vault);
      const instrumentId = `card:${conceptId}:1`;
      await seedQualifyingAttempt(vault, conceptId, instrumentId);

      const opening = contestClaim({
        claim: {
          rendering: 'explain-back-grade',
          conceptIds: [conceptId],
          instrumentId,
          evidenceBasis: 'evidence-fingerprint-1',
        },
        timestamp: '2026-08-16T09:00:00-04:00',
      });
      const { record: openingRecord } = await appendDisputeRecord(vault, opening.record, {
        deviceId: DEVICE,
        generateEventId: () => 'disputed-dispute-1',
      });
      const resolution = resolveDispute({
        dispute: openingRecord,
        outcome: 'corrected',
        timestamp: '2026-08-17T09:00:00-04:00',
      });
      await appendDisputeRecord(vault, resolution, {
        deviceId: DEVICE,
        generateEventId: () => 'disputed-dispute-2',
      });

      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now: () => new Date('2026-09-01T09:00:00Z'),
        trends: createVaultTrendsSource({ vault }),
      });

      const course = vm.mastery?.courses.find((c) => c.course === 'TESTC404');
      if (course === undefined) throw new Error('expected TESTC404 in the mastery overview');
      // Pre-fix (disputes dropped before `TodayPanelInput`), this reads 1: the
      // corrected-contest signal never reached `buildTodayPanel`. The contest
      // proves this one review's grade wrong (it stays practice); the
      // instrument's other reviews, had it any, would still count.
      expect(course.distribution.counts.tree).toBe(0);
    });

    it('a merely suspended instrument (no contest) is NOT excluded ([D-338]: suspension alone never retracts)', async () => {
      const vault = fixtureVault();
      const conceptId = await resolveConceptId(vault);
      const instrumentId = `card:${conceptId}:1`;
      await seedQualifyingAttempt(vault, conceptId, instrumentId);

      await appendSuspendRecord(
        vault,
        {
          kind: 'suspend',
          timestamp: '2026-08-15T09:00:00-04:00',
          instrumentId,
          conceptIds: [conceptId],
        },
        { deviceId: DEVICE, generateEventId: () => 'disputed-suspend-1' },
      );

      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now: () => new Date('2026-09-01T09:00:00Z'),
        trends: createVaultTrendsSource({ vault }),
      });

      const course = vm.mastery?.courses.find((c) => c.course === 'TESTC404');
      if (course === undefined) throw new Error('expected TESTC404 in the mastery overview');
      expect(course.distribution.counts.tree).toBe(1);
    });
  });

  /**
   * `ol-owyn`: `loadTodayPanel` used to fall back to a locally declared
   * `0.8`, never the `[D-115]`-ratified `0.90`, whenever no override was
   * supplied — which production never does (`main.ts` passes none). This
   * reading sits precisely in the gap between the two: a single `good`-rated
   * `qa` review, read five days after it was recorded, lands the real FSRS
   * scheduler's retrievability at roughly 0.84 (`>= 0.8`, `< 0.9`). The old
   * fallback would read `holding`; the ratified cut must read `tending`.
   * INV-3: every course code and concept id below is invented.
   */
  describe('F2.11 the no-override holding cut is the ratified 0.90, not 0.8 (ol-owyn)', () => {
    it('a concept whose weakest instrument sits between 0.8 and 0.9 reads "tending", not "holding"', async () => {
      // Extraction, not `provisionalConceptKey` called directly, mints the
      // real key — a topic-derived (non-bound) concept's key is a random
      // opaque nonce since `ol-bo48`, so the review log's `conceptIds` must
      // correlate against the key a real vault walk actually mints, the same
      // technique `ol-95vv.6`'s suite below uses and explains.
      const NOTE_PATH = 'Notes/owyn-probe.md';
      const NOTE_CONTENT = [
        '---',
        'topic: [Owyn Probe Concept]',
        'course: TESTC909',
        '---',
        '',
      ].join('\n');
      const vault = memoryVault({ [NOTE_PATH]: NOTE_CONTENT });
      const extracted = await extractConceptsFromVault(vault, {});
      const record = extracted[0];
      if (record === undefined) throw new Error('expected one extracted concept');
      const conceptId = record.key;

      const reviewedAt = '2026-01-01T09:00:00Z';
      await vault.write(
        logPath('2026-01-01', DEVICE),
        `${JSON.stringify({
          schemaVersion: 3,
          kind: 'review',
          eventId: 'owyn1',
          timestamp: reviewedAt,
          instrumentId: `qa:${conceptId}:1`,
          instrumentType: 'qa',
          rating: 'good',
          wasUnsure: false,
          durationMs: 1200,
          selectionContext: {
            dueState: 'due',
            examProximity: null,
            yieldRank: null,
            masteryAtTime: null,
            instrumentTypesOffered: ['qa'],
            planVersion: null,
          },
          conceptIds: [conceptId],
        })}\n`,
      );

      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        // Exactly five days after the review's own timestamp — no `holdingCut`
        // override, so this exercises whatever `loadTodayPanel` defaults to.
        now: () => new Date(Date.parse(reviewedAt) + 5 * 24 * 60 * 60 * 1000),
        windowDays: 30,
        trends: createVaultTrendsSource({ vault }),
      });

      const course = vm.mastery?.courses.find((c) => c.course === 'TESTC909');
      if (course === undefined) throw new Error('expected TESTC909 in the mastery overview');
      expect(course.vitality?.tending).toHaveLength(1);
      expect(course.vitality?.tending[0]?.conceptId).toBe(conceptId);
    });
  });

  /**
   * `ol-95vv.6`: the tending line used to name a concept by its opaque,
   * never-displayed key. `loadTodayPanel` now resolves each tending
   * concept's `displayName` from the same `listConceptCourses()` read
   * `vm.mastery` was already built from — see `data-source.ts`'s
   * `withTendingDisplayNames` for why the rewrite happens after
   * `buildTodayPanel` rather than inside the vitality fold itself.
   *
   * Real FSRS scheduler, real elapsed time, deliberately no stub — the same
   * posture the `ol-95vv.5` suite above takes, and for the same reason: a
   * single `again`-rated review, five years stale by `now`, drives
   * retrievability low enough to read `needs tending` however the real
   * curve scores it. INV-3: every course code and concept name below is
   * invented.
   */
  describe('F6.2 tending line names the concept by display name (ol-95vv.6)', () => {
    const NOTE_PATH = 'Notes/coined-ridge-note.md';
    const NOTE_CONTENT = [
      '---',
      'topic: [Coined Ridge Concept]',
      'course: TESTC505',
      '---',
      '',
      '## What formed it?',
      '',
      'Coined Ridge Concept front::Coined Ridge Concept back ^g1',
      '',
    ].join('\n');

    it("names the tending concept by her vault's own wording, not its opaque key", async () => {
      // Extraction, not `provisionalConceptKey` called directly, mints the
      // real key here: a topic-derived (non-bound) concept's key is scoped by
      // course (`concept/extract.ts`), which `ConceptKeyInput` alone does not
      // show — reading it back off a real walk is the honest way to get the
      // review log's `conceptIds` to actually correlate with this concept.
      //
      // **One vault instance, not two (`ol-bo48` fix-up).** `extractConceptsFromVault`
      // defaults to `stampConceptKeys: true`, and since `ol-bo48` that mint is
      // `mintOpaqueConceptKey` — a random nonce, content-independent by design (C7.11) — so two
      // INDEPENDENT extractions of the identical note, each starting from an empty key-store,
      // now mint two DIFFERENT keys. Before `ol-bo48` the mint was content-derived, so a second
      // empty vault happened to land on the same string by coincidence of derivation, not by any
      // property this test is actually supposed to be exercising. Real production only ever
      // extracts against ONE vault (an `ObsidianSource`, always the same one), where the second
      // extraction — `loadTodayPanel`'s own internal `extractConceptsFromVault` call — hits
      // `resolveConceptKey`'s matched-anchor branch and reads the persisted key back verbatim
      // (conservation, `[D-088]`, unaffected by `ol-bo48`). Reusing one vault here is what makes
      // the test model that, rather than a coincidence the opaque mint was free to break.
      const vault = memoryVault({ [NOTE_PATH]: NOTE_CONTENT });
      const extracted = await extractConceptsFromVault(vault, {});
      const record = extracted[0];
      if (record === undefined) throw new Error('expected one extracted concept');
      const conceptId = record.key;

      // Filed inside the read window (`windowDays` below), with a stale
      // `timestamp` inside the record — the file's own day only gates
      // which files `readReviewHistory` looks at; FSRS reads elapsed time
      // from the event's own timestamp, so this is a five-year-stale
      // review the panel still discovers.
      await vault.write(
        logPath('2024-06-01', DEVICE),
        `${JSON.stringify({
          schemaVersion: 3,
          kind: 'review',
          eventId: 'stale1',
          timestamp: '2020-01-01T20:00:00-04:00',
          instrumentId: `qa:${conceptId}:1`,
          instrumentType: 'qa',
          rating: 'again',
          wasUnsure: false,
          durationMs: 1200,
          selectionContext: {
            dueState: 'due',
            examProximity: null,
            yieldRank: null,
            masteryAtTime: null,
            instrumentTypesOffered: ['qa'],
            planVersion: null,
          },
          conceptIds: [conceptId],
        })}\n`,
      );

      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        // Half a year after the log FILE's own day, so it is read; five years
        // after the review's own stale `timestamp`, so a real FSRS curve
        // reads a low retrievability regardless of its exact parameters.
        now: () => new Date(2025, 0, 1, 9, 0),
        windowDays: 400,
        trends: createVaultTrendsSource({ vault }),
      });

      const course = vm.mastery?.courses.find((c) => c.course === 'TESTC505');
      if (course === undefined) throw new Error('expected TESTC505 in the mastery overview');
      expect(course.vitality?.tending).toHaveLength(1);
      expect(course.vitality?.tending[0]).toMatchObject({
        conceptId,
        displayName: 'Coined Ridge Concept',
      });
    });

    it('falls back to the opaque key when no trends source resolved a display name', async () => {
      const conceptId = provisionalConceptKey({
        name: 'Coined Fallback Concept',
        boundNotePath: null,
      });
      const vault = memoryVault({
        [logPath('2020-01-01', DEVICE)]: `${JSON.stringify({
          schemaVersion: 3,
          kind: 'review',
          eventId: 'stale1',
          timestamp: '2020-01-01T20:00:00-04:00',
          instrumentId: `qa:${conceptId}:1`,
          instrumentType: 'qa',
          rating: 'again',
          wasUnsure: false,
          durationMs: 1200,
          selectionContext: {
            dueState: 'due',
            examProximity: null,
            yieldRank: null,
            masteryAtTime: null,
            instrumentTypesOffered: ['qa'],
            planVersion: null,
          },
          conceptIds: [conceptId],
        })}\n`,
      });

      // No `trends` supplied at all — `vm.mastery` stays `null` (F6.2's own
      // "never asked" posture), so this only exercises
      // `withTendingDisplayNames`'s no-op short circuit rather than the
      // naming itself; the sibling test above is the one proving resolution.
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now: () => new Date(2025, 0, 1, 9, 0),
        windowDays: 30,
      });
      expect(vm.mastery).toBeNull();
    });
  });

  describe('F6.9 rhythm reading (ol-v7r5.6)', () => {
    it('leaves the rhythm half null when no rhythm source was wired — a third state, not a computed answer', async () => {
      const { vault } = fakeVault({});
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
      });
      expect(vm.rhythm).toBeNull();
    });

    it('threads a wired rhythm source through to a real reading', async () => {
      const { vault } = fakeVault({});
      const rhythm: TodayRhythmSource = {
        async listCourseMaterialArrivals() {
          return [{ course: 'GEO101', lastMaterialArrivalDay: '2026-07-01' }];
        },
        async resolveTermWindow() {
          return null;
        },
      };
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        rhythm,
      });
      expect(vm.rhythm?.status).toBe('observed');
      expect(vm.rhythm?.measured?.quietestCourse).toBe('GEO101');
    });

    it('a rhythm source that cannot enumerate degrades to the same "never wired" null, not a thrown error', async () => {
      const { vault } = fakeVault({});
      const rhythm: TodayRhythmSource = {
        async listCourseMaterialArrivals() {
          return null;
        },
        async resolveTermWindow() {
          return null;
        },
      };
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        rhythm,
      });
      expect(vm.rhythm).toBeNull();
    });
  });

  describe('F6.2 cross-course scope reading (ol-4qvc)', () => {
    it('leaves the scope half null when no scope source was wired — a third state, not a computed answer', async () => {
      const { vault } = fakeVault({});
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
      });
      expect(vm.scope).toBeNull();
    });

    it('threads a wired scope source through to a real cross-course reading', async () => {
      const { vault } = fakeVault({});
      const scope = {
        async listCourseGroveModels() {
          return [
            {
              status: 'declared' as const,
              course: 'GEO101',
              cells: [],
              materialGaps: [],
              volunteers: [],
              summary: {
                builtCount: 3,
                denominatorCount: 5,
                denominatorSourcePaths: ['Sources/geo-objectives.pdf'],
                pastPaperSourcePaths: [],
                readCompleteness: 'unknown' as const,
                pendingSections: [],
              },
            },
          ];
        },
      };
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        scope,
      });
      expect(vm.scope?.courses).toEqual([
        {
          course: 'GEO101',
          status: 'declared',
          builtCount: 3,
          denominatorCount: 5,
          denominatorSourcePaths: ['Sources/geo-objectives.pdf'],
        },
      ]);
    });

    it('a scope source that cannot enumerate degrades to "could not compute", not a thrown error', async () => {
      const { vault } = fakeVault({});
      const scope = {
        async listCourseGroveModels() {
          return null;
        },
      };
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        scope,
      });
      expect(vm.scope).toBeNull();
    });
  });

  describe('RHY-3 calendar-schedule freshness (`ol-4chx` -> `ol-r6s0` -> `ol-hna1` -> `ol-at1a`)', () => {
    // INV-3: every course code, path and line of text below is coined for
    // this test. None of it comes from any real vault.

    it('is null when no rhythm source was wired — the same third state the flat reading uses', async () => {
      const { vault } = fakeVault({});
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
      });
      expect(vm.courseFreshness).toBeNull();
    });

    it('is null when the wired rhythm source cannot enumerate arrivals, not a thrown error', async () => {
      const { vault } = fakeVault({});
      const rhythm: TodayRhythmSource = {
        async listCourseMaterialArrivals() {
          return null;
        },
        async resolveTermWindow() {
          return null;
        },
      };
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        rhythm,
      });
      expect(vm.courseFreshness).toBeNull();
    });

    it('is an empty list, not null, when a rhythm source is wired but no calendar note is discoverable', async () => {
      const { vault } = fakeVault({}, { listSeesDotFolder: true });
      const rhythm: TodayRhythmSource = {
        async listCourseMaterialArrivals() {
          return [];
        },
        async resolveTermWindow() {
          return null;
        },
      };
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        rhythm,
      });
      expect(vm.courseFreshness).toEqual([]);
    });

    it('reports a with-yardstick reading for a course whose calendar sessions are unmatched by any arrival', async () => {
      // `now` (2026-08-10) is `today` — two FIXTURE101 sessions land before it,
      // both after the last observed arrival, past the one-day grace margin.
      const { vault } = fakeVault(
        {
          '01 Courses/FIXTURE101/Lecture notes.md': 'Just a note — never scanned for events.',
          'UNIVERSITY/Calendar/calendar-events.md': [
            '- [ ] FIXTURE101 Mon 09:00-10:00 📅 2026-08-03',
            '- [ ] FIXTURE101 Wed 09:00-10:00 📅 2026-08-05',
          ].join('\n'),
        },
        { listSeesDotFolder: true },
      );
      const rhythm: TodayRhythmSource = {
        async listCourseMaterialArrivals() {
          return [{ course: 'FIXTURE101', lastMaterialArrivalDay: '2026-08-01' }];
        },
        async resolveTermWindow() {
          return null;
        },
      };
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        rhythm,
      });
      expect(vm.courseFreshness).toEqual([
        expect.objectContaining({
          courseCode: 'FIXTURE101',
          status: 'not-arrived-with-yardstick',
          expectedSessionDate: '2026-08-05',
          basis: 'observed',
        }),
      ]);
    });

    // `ol-egov.141.89.11.24`, `[D-426]` (row 25): a course whose material was processed but whose
    // first-processed day is unknown (the record was lost) must draw no "hasn't shown up" claim:
    // that material may have landed after those sessions.
    describe('a course whose first-processed day is unknown (D-426, ol-egov.141.89.11.24)', () => {
      const calendar = {
        '01 Courses/FIXTURE101/Lecture notes.md': 'Just a note — never scanned for events.',
        'UNIVERSITY/Calendar/calendar-events.md': [
          '- [ ] FIXTURE101 Mon 09:00-10:00 📅 2026-08-03',
          '- [ ] FIXTURE101 Wed 09:00-10:00 📅 2026-08-05',
        ].join('\n'),
      };
      const rhythmOf = (
        arrivals: Awaited<ReturnType<TodayRhythmSource['listCourseMaterialArrivals']>>,
      ): TodayRhythmSource => ({
        async listCourseMaterialArrivals() {
          return arrivals;
        },
        async resolveTermWindow() {
          return null;
        },
      });

      it('draws no yardstick claim, where the same course with no arrival on record does', async () => {
        const { vault } = fakeVault(calendar, { listSeesDotFolder: true });
        const load = (arrivals: Parameters<typeof rhythmOf>[0]) =>
          loadTodayPanel({
            vault,
            deviceId: DEVICE,
            instruments: unavailableInstrumentSource,
            now,
            windowDays: 30,
            rhythm: rhythmOf(arrivals),
          });

        const unknown = await load([
          { course: 'FIXTURE101', lastMaterialArrivalDay: null, arrivalDayUnknown: true },
        ]);
        expect(unknown.courseFreshness).toEqual([]);

        const nothingOnRecord = await load([]);
        expect(nothingOnRecord.courseFreshness).toEqual([
          expect.objectContaining({
            courseCode: 'FIXTURE101',
            status: 'not-arrived-with-yardstick',
          }),
        ]);
      });

      it('leaves another course’s reading alone', async () => {
        const { vault } = fakeVault(
          {
            ...calendar,
            '01 Courses/FIXTURE202/Lecture notes.md': 'Another note.',
            'UNIVERSITY/Calendar/other-events.md': [
              '- [ ] FIXTURE202 Mon 09:00-10:00 📅 2026-08-03',
              '- [ ] FIXTURE202 Wed 09:00-10:00 📅 2026-08-05',
            ].join('\n'),
          },
          { listSeesDotFolder: true },
        );
        const vm = await loadTodayPanel({
          vault,
          deviceId: DEVICE,
          instruments: unavailableInstrumentSource,
          now,
          windowDays: 30,
          rhythm: rhythmOf([
            { course: 'FIXTURE101', lastMaterialArrivalDay: null, arrivalDayUnknown: true },
            { course: 'FIXTURE202', lastMaterialArrivalDay: '2026-08-01' },
          ]),
        });
        expect(vm.courseFreshness?.map((reading) => reading.courseCode)).toEqual(['FIXTURE202']);
      });
    });
  });
});

class FakeDataHost {
  blob: Record<string, unknown> = {};
  async loadData(): Promise<unknown> {
    return this.blob;
  }
  async saveData(data: unknown): Promise<void> {
    this.blob = data as Record<string, unknown>;
  }
}

describe('createRhythmSource — over the processed-revision record (D-426, ol-egov.141.89.11.24)', () => {
  const PDF = '01 Courses/CRS-A/deck.pdf';
  const NOTE = '01 Courses/CRS-B/week 1.md';

  function recordOn(
    host: FakeDataHost,
    iso: string,
  ): { store: ObsidianProcessedRevisionStore; at: (day: string) => void } {
    let current = new Date(`${iso}T12:00:00`);
    const store = new ObsidianProcessedRevisionStore(host, () => current);
    return {
      store,
      at: (day) => {
        current = new Date(`${day}T12:00:00`);
      },
    };
  }

  const termWindow = () => new ObsidianTermWindowStore(new FakeDataHost());

  it('a fresh install cannot say: null (could not read), never an empty list of courses', async () => {
    const { store } = recordOn(new FakeDataHost(), '2026-08-01');
    const source = createRhythmSource({ processedRevisions: store, termWindow: termWindow() });
    expect(await source.listCourseMaterialArrivals()).toBeNull();
  });

  it('a store that has rows but was never rebuilt still cannot say', async () => {
    const { store } = recordOn(new FakeDataHost(), '2026-08-01');
    await store.recordProcessed({
      path: PDF,
      courses: ['CRS-A'],
      fingerprint: 'fp',
      state: 'read',
    });
    const source = createRhythmSource({ processedRevisions: store, termWindow: termWindow() });
    expect(await source.listCourseMaterialArrivals()).toBeNull();
  });

  it('a rebuilt store with nothing in it says so: an empty list, not null', async () => {
    const { store } = recordOn(new FakeDataHost(), '2026-08-01');
    await store.rebuild([]);
    const source = createRhythmSource({ processedRevisions: store, termWindow: termWindow() });
    expect(await source.listCourseMaterialArrivals()).toEqual([]);
  });

  it('a new file counts: a first-processed day is an arrival, whatever the materiality verdict', async () => {
    const { store, at } = recordOn(new FakeDataHost(), '2026-08-01');
    await store.rebuild([]);
    at('2026-08-05');
    await store.recordProcessed({
      path: NOTE,
      courses: ['CRS-B'],
      fingerprint: 'fp-n',
      state: 'read',
    });
    at('2026-08-09');
    await store.recordProcessed({
      path: PDF,
      courses: ['CRS-A'],
      fingerprint: 'fp-p',
      state: 'read',
    });
    const source = createRhythmSource({ processedRevisions: store, termWindow: termWindow() });
    expect(await source.listCourseMaterialArrivals()).toEqual([
      { course: 'CRS-A', lastMaterialArrivalDay: '2026-08-09', unreadable: false },
      { course: 'CRS-B', lastMaterialArrivalDay: '2026-08-05', unreadable: false },
    ]);
  });

  it('a pending version is arrived-but-unread, distinct from a course with nothing on record', async () => {
    const { store } = recordOn(new FakeDataHost(), '2026-08-05');
    await store.rebuild([]);
    await store.recordProcessed({
      path: PDF,
      courses: ['CRS-A'],
      fingerprint: 'fp-p',
      state: 'pending',
    });
    const source = createRhythmSource({ processedRevisions: store, termWindow: termWindow() });
    const arrivals = await source.listCourseMaterialArrivals();
    expect(arrivals).toEqual([
      { course: 'CRS-A', lastMaterialArrivalDay: '2026-08-05', unreadable: true },
    ]);
    expect(arrivals?.some((course) => course.course === 'CRS-EMPTY')).toBe(false);
  });

  it('after loss every course reads day-unknown: no day, flagged, and never today', async () => {
    const host = new FakeDataHost();
    const { store, at } = recordOn(host, '2026-08-01');
    await store.recordProcessed({
      path: PDF,
      courses: ['CRS-A'],
      fingerprint: 'fp-p',
      state: 'read',
    });
    delete host.blob[PROCESSED_REVISION_STORAGE_KEY]; // the loss
    at('2026-09-20');
    await store.rebuild([
      { path: PDF, courses: ['CRS-A'], fingerprint: 'fp-p', state: 'read' },
      { path: NOTE, courses: ['CRS-B'], fingerprint: 'fp-n', state: 'read' },
    ]);
    const source = createRhythmSource({ processedRevisions: store, termWindow: termWindow() });
    const arrivals = await source.listCourseMaterialArrivals();
    expect(arrivals).toEqual([
      { course: 'CRS-A', lastMaterialArrivalDay: null, arrivalDayUnknown: true, unreadable: false },
      { course: 'CRS-B', lastMaterialArrivalDay: null, arrivalDayUnknown: true, unreadable: false },
    ]);
    for (const course of arrivals ?? []) {
      expect(course.lastMaterialArrivalDay).not.toBe('2026-09-20');
    }
  });

  it('a store that cannot be read is null, never an empty answer', async () => {
    const source = createRhythmSource({
      processedRevisions: {
        async load() {
          throw new Error('unreadable');
        },
      },
      termWindow: termWindow(),
    });
    expect(await source.listCourseMaterialArrivals()).toBeNull();
  });
});

describe('the rhythm reading through Today over the processed-revision record (D-426, ol-egov.141.89.11.24)', () => {
  const PDF = '01 Courses/FIXTURE101/deck.pdf';
  const calendar = {
    '01 Courses/FIXTURE101/Lecture notes.md': 'Just a note — never scanned for events.',
    'UNIVERSITY/Calendar/calendar-events.md': [
      '- [ ] FIXTURE101 Mon 09:00-10:00 📅 2026-08-03',
      '- [ ] FIXTURE101 Wed 09:00-10:00 📅 2026-08-05',
    ].join('\n'),
  };

  async function panelOver(host: FakeDataHost, todayIso: string) {
    const { vault } = fakeVault(calendar, { listSeesDotFolder: true });
    const store = new ObsidianProcessedRevisionStore(host, () => new Date(`${todayIso}T12:00:00`));
    return loadTodayPanel({
      vault,
      deviceId: DEVICE,
      instruments: unavailableInstrumentSource,
      now: () => new Date(`${todayIso}T12:00:00`),
      windowDays: 30,
      rhythm: createRhythmSource({
        processedRevisions: store,
        termWindow: new ObsidianTermWindowStore(new FakeDataHost()),
      }),
    });
  }

  it('a quiet course reads as quiet by its first-processed day, as a day count only', async () => {
    const host = new FakeDataHost();
    const early = new ObsidianProcessedRevisionStore(host, () => new Date('2026-07-01T12:00:00'));
    await early.rebuild([]);
    await early.recordProcessed({
      path: PDF,
      courses: ['FIXTURE101'],
      fingerprint: 'fp',
      state: 'read',
    });
    const vm = await panelOver(host, '2026-08-10');
    expect(vm.rhythm?.status).toBe('observed');
    const reading = vm.rhythm?.measured?.courses[0];
    expect(reading?.quietDays).toBe(40);
    // What Today can say from it is the day count and nothing dated: the first-processed day is a
    // processing day and never appears as an arrival date.
    const line = rhythmQuietLine('FIXTURE101', reading?.quietDays ?? 0);
    expect(line.text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(line.text).not.toContain('2026-07-01');
  });

  it('after the record is lost the same course reads no claim at all: not quiet, and no schedule claim', async () => {
    const host = new FakeDataHost();
    const early = new ObsidianProcessedRevisionStore(host, () => new Date('2026-07-01T12:00:00'));
    await early.recordProcessed({
      path: PDF,
      courses: ['FIXTURE101'],
      fingerprint: 'fp',
      state: 'read',
    });
    delete host.blob[PROCESSED_REVISION_STORAGE_KEY]; // the loss
    const rebuild = new ObsidianProcessedRevisionStore(host, () => new Date('2026-08-09T12:00:00'));
    await rebuild.rebuild([
      { path: PDF, courses: ['FIXTURE101'], fingerprint: 'fp', state: 'read' },
    ]);

    const vm = await panelOver(host, '2026-08-10');
    expect(vm.rhythm?.status).toBe('not-enough-history');
    expect(vm.rhythm?.measured?.courses[0]?.quietDays).toBeNull();
    expect(vm.rhythm?.measured?.quietestCourse).toBeNull();
    expect(vm.courseFreshness).toEqual([]);
  });

  it('a store never rebuilt draws no rhythm at all and no schedule claim: it cannot say', async () => {
    const vm = await panelOver(new FakeDataHost(), '2026-08-10');
    expect(vm.rhythm).toBeNull();
    expect(vm.courseFreshness).toBeNull();
  });
});

describe('createRhythmSource — the term window, beside the processed-revision record', () => {
  async function rebuiltRecord(): Promise<ObsidianProcessedRevisionStore> {
    const store = new ObsidianProcessedRevisionStore(
      new FakeDataHost(),
      () => new Date('2026-08-01T12:00:00'),
    );
    await store.rebuild([]);
    return store;
  }

  it('resolves a recorded term window through resolveTermBoundary', async () => {
    const termStore = new ObsidianTermWindowStore(new FakeDataHost());
    await termStore.save({ start: '2026-08-01', end: '2026-12-15' });
    const source = createRhythmSource({
      processedRevisions: await rebuiltRecord(),
      termWindow: termStore,
    });
    expect(await source.resolveTermWindow()).toEqual({ start: '2026-08-01', end: '2026-12-15' });
  });

  it('no recorded term window resolves to null — F6.9 never blocks on it', async () => {
    const source = createRhythmSource({
      processedRevisions: await rebuiltRecord(),
      termWindow: new ObsidianTermWindowStore(new FakeDataHost()),
    });
    expect(await source.resolveTermWindow()).toBeNull();
  });
});

/**
 * `createVaultScopeSource` — F6.2's cross-course scope reading's real input
 * (`ol-a83u` [SCP-1], `ol-4qvc`): one `buildGroveModel` call per running
 * course. This suite tests the WIRING this bead adds (assembling
 * `buildGroveModel`'s inputs from a vault walk) — not `buildGroveModel`'s own
 * acceptance criteria, which is `packages/core/src/scope/grove.spec.ts`'s
 * job, nor `buildCrossCourseScopeOverview`'s, which is `packages/core/src/
 * gap/scope-overview.spec.ts`'s (re-asserted at the `buildTodayPanel` layer
 * in `packages/core/src/today/panel.spec.ts`).
 *
 * Fixture shape matches `../grove/provider.spec.ts`'s own
 * `fixtureVaultWithRegisteredSource` — same registered-objectives-plus-two-
 * courses fixture, proven there to produce a real `'declared'`/`'inferred'`
 * split; INV-3: every course code and concept name below is invented.
 */
describe('createVaultScopeSource — the real F6.2 scope source (ol-4qvc)', () => {
  const NOW = new Date('2026-09-01T09:00:00Z');

  function fixtureVault() {
    return memoryVault({
      '03 Research/Objectives.md': [
        '---',
        'role: objectives',
        'course: TESTC101',
        '---',
        '',
        'The course covers Concept A in depth.',
        '',
      ].join('\n'),
      'Notes/one.md': [
        '---',
        'topic: [Concept A]',
        'course: TESTC101',
        '---',
        '',
        'Front::Back',
        '',
      ].join('\n'),
      'Notes/two.md': [
        '---',
        'topic: [Concept B]',
        'course: TESTC202',
        '---',
        '',
        'Front::Back',
        '',
      ].join('\n'),
    });
  }

  it('one buildGroveModel call per running course: a declared course reads a real built/denominator count and its source, an inferred course reads no denominator (F8.1)', async () => {
    const source = createVaultScopeSource({
      vault: fixtureVault(),
      deviceId: DEVICE,
      now: () => NOW,
    });
    const models = await source.listCourseGroveModels();
    expect(models).not.toBeNull();
    const byCourse = new Map((models ?? []).map((model) => [model.course, model]));
    expect([...byCourse.keys()].sort()).toEqual(['TESTC101', 'TESTC202']);

    const c101 = byCourse.get('TESTC101');
    if (c101 === undefined || c101.status !== 'declared') {
      throw new Error(`expected TESTC101 declared, got ${c101?.status}`);
    }
    expect(c101.summary.denominatorSourcePaths).toEqual(['03 Research/Objectives.md']);
    expect(c101.summary.denominatorCount).toBe(1);
    // "Front::Back" gives Concept A a real instrument, so it reads `seed`
    // (never having been reviewed) rather than `ground` — built, in F8.3's
    // count-and-source sense.
    expect(c101.summary.builtCount).toBe(1);

    // TESTC202 has a concept of her own ("Concept B") but no registered
    // objectives/past-paper source at all — F8.1 scenario 3's inference case,
    // which `buildCrossCourseScopeOverview` reads as "no denominator yet".
    expect(byCourse.get('TESTC202')?.status).toBe('inferred');
  });

  it('an empty vault reads no running courses at all — a real, honest empty list, not a failure', async () => {
    const source = createVaultScopeSource({
      vault: memoryVault({}),
      deviceId: DEVICE,
      now: () => NOW,
    });
    expect(await source.listCourseGroveModels()).toEqual([]);
  });

  it('returns null, never throws, when the vault cannot be read', async () => {
    const source = createVaultScopeSource({
      vault: unreadableVault() as ReturnType<typeof fixtureVault>,
      deviceId: DEVICE,
      now: () => NOW,
    });
    expect(await source.listCourseGroveModels()).toBeNull();
  });
});

/**
 * `ol-egov.141.89.11.12`: Today's scope reading disagreed with the grove on
 * the very same course — no F8.5 withdrawn-concept filter, no C7.9
 * `relations` fold and no `ol-2zfj.157` [DOS-I15] read-completeness row, all
 * three `../grove/provider.ts` already threads (`docs/dev/intelligence-
 * build/vew.md` item 3, `olea-service`). `VaultScopeSourceDeps.settingsHost`
 * and `.relations` are the fix: reusing the same core readers and the same
 * durable stores the grove's own provider reads them through, never a
 * second, independent computation.
 *
 * Fixture: TESTC101 has two registered-objectives documents each declaring
 * one of two concepts, both with a real instrument — the identical shape
 * `../grove/provider.spec.ts` uses for its own multi-source declared-scope
 * suite. INV-3: every course code and concept name is invented.
 */
describe('createVaultScopeSource reads the same population the grove does (ol-egov.141.89.11.12)', () => {
  const NOW = new Date('2026-09-01T09:00:00Z');

  function fixtureVaultTwoDeclaredConcepts() {
    return memoryVault({
      '03 Research/Objectives.md': [
        '---',
        'role: objectives',
        'course: TESTC101',
        '---',
        '',
        'The course covers Concept A in depth.',
        '',
      ].join('\n'),
      '03 Research/Objectives Extra.md': [
        '---',
        'role: objectives',
        'course: TESTC101',
        '---',
        '',
        'The course also covers Concept C in depth.',
        '',
      ].join('\n'),
      'Notes/one.md': [
        '---',
        'topic: [Concept A]',
        'course: TESTC101',
        '---',
        '',
        'Front::Back',
        '',
      ].join('\n'),
      'Notes/three.md': [
        '---',
        'topic: [Concept C]',
        'course: TESTC101',
        '---',
        '',
        'Front::Back',
        '',
      ].join('\n'),
    });
  }

  it('a withdrawn (F8.5-pruned) concept: Today and the grove now agree — one built cell, one material gap', async () => {
    const vault = fixtureVaultTwoDeclaredConcepts();
    const settingsHost = new FakeDataHost();

    // Resolve Concept C's permanent key the same way both readers do — a
    // second `enumerateVaultInstruments` call over the same vault content
    // finds the key the first call (inside `load`/`listCourseGroveModels`)
    // already stamped, never mints a second one (`[D-357]`'s "one store
    // turn").
    const { concepts } = await enumerateVaultInstruments(vault, {
      concepts: { stampConceptKeys: true },
    });
    const conceptC = concepts.find((c) => c.name === 'Concept C');
    if (conceptC === undefined) throw new Error('fixture did not extract Concept C');
    await new ObsidianRegistryOverridesStore(settingsHost).save(
      pruneConcept(EMPTY_REGISTRY_OVERRIDES, conceptC.key),
    );

    const grove = createLocalGroveProvider({
      vault,
      deviceId: DEVICE,
      settingsHost,
      now: () => NOW,
    });
    const groveState = await grove.load();
    if (groveState.kind !== 'model') throw new Error('expected the grove to read a model');
    const groveCourse = groveState.courses.find((section) => section.course === 'TESTC101')?.model;
    if (groveCourse === undefined || groveCourse.status !== 'declared') {
      throw new Error(`expected the grove to read TESTC101 declared, got ${groveCourse?.status}`);
    }
    // The grove excludes the pruned concept from `cells`; its declared name
    // survives as a material gap instead of vanishing (`[D-355]`: "keep
    // every declared unit").
    expect(groveCourse.summary.builtCount).toBe(1);
    expect(groveCourse.materialGaps.map((gap) => gap.conceptName)).toEqual(['Concept C']);

    const today = createVaultScopeSource({
      vault,
      deviceId: DEVICE,
      now: () => NOW,
      settingsHost,
    });
    const todayModels = await today.listCourseGroveModels();
    const todayCourse = (todayModels ?? []).find((model) => model.course === 'TESTC101');
    if (todayCourse === undefined || todayCourse.status !== 'declared') {
      throw new Error(`expected Today to read TESTC101 declared, got ${todayCourse?.status}`);
    }

    // Before this bead's fix this failed: `createVaultScopeSource` had no
    // F8.5 filter, so Concept C still counted as built there —
    // `todayCourse.summary.builtCount` read `2`, not the grove's `1`, and
    // `todayCourse.materialGaps` was empty (`expect(2).toBe(1)` failed).
    // Fixed, both readers agree.
    expect(todayCourse.summary.builtCount).toBe(groveCourse.summary.builtCount);
    expect(todayCourse.materialGaps.map((gap) => gap.conceptName)).toEqual(
      groveCourse.materialGaps.map((gap) => gap.conceptName),
    );
  });

  it('no settingsHost: keeps the prior, unfiltered reading — every existing caller stays valid', async () => {
    const source = createVaultScopeSource({
      vault: fixtureVaultTwoDeclaredConcepts(),
      deviceId: DEVICE,
      now: () => NOW,
    });
    const models = await source.listCourseGroveModels();
    const course = (models ?? []).find((model) => model.course === 'TESTC101');
    if (course === undefined || course.status !== 'declared') {
      throw new Error(`expected TESTC101 declared, got ${course?.status}`);
    }
    expect(course.summary.builtCount).toBe(2);
    expect(course.summary.readCompleteness).toBe('unknown');
  });

  it('a real read-completeness row threads through, the same store the grove reads (ol-2zfj.157 [DOS-I15])', async () => {
    const vault = fixtureVaultTwoDeclaredConcepts();
    const settingsHost = new FakeDataHost();
    const truncatedRow: ConceptReadCoverage = {
      sourcePath: '03 Research/Objectives.md',
      passagesOffered: 4,
      passagesRead: 2,
      conceptsFound: 1,
      calls: 1,
      truncatedByBudget: true,
      sections: ['Introduction'],
    };
    await new ObsidianGroveReadCompletenessStore(settingsHost).save(
      new Map([['TESTC101', [truncatedRow]]]),
    );

    const source = createVaultScopeSource({
      vault,
      deviceId: DEVICE,
      now: () => NOW,
      settingsHost,
    });
    const models = await source.listCourseGroveModels();
    const course = (models ?? []).find((model) => model.course === 'TESTC101');
    if (course === undefined || course.status !== 'declared') {
      throw new Error(`expected TESTC101 declared, got ${course?.status}`);
    }
    // Before this bead's fix this failed: with no `readCoverage` wired at
    // all, `readCompleteness` always read `'unknown'`, never `'truncated'`.
    expect(course.summary.readCompleteness).toBe('truncated');
    expect(course.summary.pendingSections).toEqual(['Introduction']);
  });

  it('a live part-of edge folds the container the same way the grove does (C7.9)', async () => {
    const source = createVaultScopeSource({
      vault: fixtureVaultTwoDeclaredConcepts(),
      deviceId: DEVICE,
      now: () => NOW,
      relations: () => [
        {
          type: 'part-of',
          from: 'Concept C',
          to: 'Concept A',
          provenance: 'model-proposed',
          confidence: 0.9,
          introducingPassages: {
            from: {
              sourcePath: 'Notes/three.md',
              location: { page: 1, charRange: { start: 0, end: 1 } },
            },
            to: {
              sourcePath: 'Notes/one.md',
              location: { page: 1, charRange: { start: 0, end: 1 } },
            },
          },
        },
      ],
    });
    const models = await source.listCourseGroveModels();
    const course = (models ?? []).find((model) => model.course === 'TESTC101');
    if (course === undefined || course.status !== 'declared') {
      throw new Error(`expected TESTC101 declared, got ${course?.status}`);
    }
    // Before this bead's fix this failed: `denominatorCount` read `2` (no
    // fold ran at all). Concept A is the container (`to`); folded out, so
    // the denominator names only Concept C.
    expect(course.summary.denominatorCount).toBe(1);
  });
});

/**
 * `createVaultTrendsSource().listCourseFloorShares` (`ol-v7r5.38`, F6.5(b)).
 *
 * Read-only over `deps.studyPlanStore`: the fixtures below build a
 * `StudyPlanEnvelope` and hand it to a fake `StudyPlanStore` (same shape as
 * `packages/core/src/plan/cache.spec.ts`'s own `memoryStore`, restated here
 * rather than imported — that file lives outside this package's tsconfig).
 * Course codes are coined, never anything from a real vault (INV-3).
 */
describe('createVaultTrendsSource#listCourseFloorShares', () => {
  const COMPUTED_AT = '2026-08-16T09:00:00.000Z';
  const NOW = new Date(COMPUTED_AT);

  function memoryStudyPlanStore(initial: unknown = null): StudyPlanStore {
    let value: unknown = initial;
    return {
      async load() {
        return value;
      },
      async save(plan) {
        value = plan;
      },
    };
  }

  function planFixture(overrides: Partial<StudyPlanEnvelope['body']> = {}): StudyPlanEnvelope {
    return {
      envelopeVersion: 1,
      kind: 'study-plan',
      bodyVersion: 2,
      policyVersion: 'sp1-aaaaaaaaaaaaaaaa',
      computedAt: COMPUTED_AT,
      freshForSeconds: GOVERNING_FRESH_FOR_SECONDS,
      governsForSeconds: GOVERNING_GOVERNS_FOR_SECONDS,
      body: {
        asOf: '2026-08-16',
        courses: [],
        ...overrides,
      },
    };
  }

  it("reads real per-course floor shares from the cached plan's allocation contributions", async () => {
    const store = memoryStudyPlanStore(
      planFixture({
        allocation: [
          {
            courseId: 'COGS214',
            share: 0.6,
            minBlockSeconds: 600,
            contributions: [
              { name: 'floor', value: 0.35 },
              { name: 'rawDesire', value: 0.5 },
            ],
            reason: 'COGS214 has the nearer assessment.',
          },
          {
            courseId: 'STAT221',
            share: 0.4,
            minBlockSeconds: 600,
            contributions: [{ name: 'floor', value: 0.2 }],
            reason: 'STAT221 keeps its minimum share.',
          },
        ],
      }),
    );
    const source = createVaultTrendsSource({
      vault: memoryVault({}),
      studyPlanStore: store,
      now: () => NOW,
    });
    expect(await source.listCourseFloorShares()).toEqual([
      { course: 'COGS214', floorShare: 0.35 },
      { course: 'STAT221', floorShare: 0.2 },
    ]);
  });

  it('returns [] when no cached plan exists — the honest not-enough-history path', async () => {
    const source = createVaultTrendsSource({
      vault: memoryVault({}),
      studyPlanStore: memoryStudyPlanStore(null),
      now: () => NOW,
    });
    expect(await source.listCourseFloorShares()).toEqual([]);
  });

  it('returns [] when no studyPlanStore dependency is supplied at all', async () => {
    const source = createVaultTrendsSource({ vault: memoryVault({}) });
    expect(await source.listCourseFloorShares()).toEqual([]);
  });

  it('returns [] on a malformed cached blob, without throwing', async () => {
    const source = createVaultTrendsSource({
      vault: memoryVault({}),
      studyPlanStore: memoryStudyPlanStore({ envelopeVersion: 99, garbage: true }),
      now: () => NOW,
    });
    await expect(source.listCourseFloorShares()).resolves.toEqual([]);
  });

  it('returns [] when the store itself throws, without throwing', async () => {
    const throwingStore: StudyPlanStore = {
      async load() {
        throw new Error('disk read failed');
      },
      async save() {},
    };
    const source = createVaultTrendsSource({
      vault: memoryVault({}),
      studyPlanStore: throwingStore,
      now: () => NOW,
    });
    await expect(source.listCourseFloorShares()).resolves.toEqual([]);
  });

  it('returns [] for a plan cached before the allocation field existed (ol-v7r5.17 [ALLOC-2])', async () => {
    const source = createVaultTrendsSource({
      vault: memoryVault({}),
      studyPlanStore: memoryStudyPlanStore(planFixture()),
      now: () => NOW,
    });
    expect(await source.listCourseFloorShares()).toEqual([]);
  });

  it('returns [] for an expired plan — a governing artifact past its horizon is not evidence', async () => {
    const pastHorizon = new Date(
      new Date(COMPUTED_AT).getTime() + (GOVERNING_GOVERNS_FOR_SECONDS + 1) * 1000,
    );
    const store = memoryStudyPlanStore(
      planFixture({
        allocation: [
          {
            courseId: 'COGS214',
            share: 1,
            minBlockSeconds: 600,
            contributions: [{ name: 'floor', value: 0.5 }],
            reason: 'only course.',
          },
        ],
      }),
    );
    const source = createVaultTrendsSource({
      vault: memoryVault({}),
      studyPlanStore: store,
      now: () => pastHorizon,
    });
    expect(await source.listCourseFloorShares()).toEqual([]);
  });
});

/**
 * F6.5(b) (`ol-egov.141.89.11.20`): the Today trends source reads her composition log, and
 * `loadTodayPanel` hands every record to the effort reading unchanged, so a window whose sessions
 * were recorded is compared and one whose were not is withheld (`comparison-unavailable`), never
 * compared against the current plan. Course ids and concept ids are coined letters.
 */
describe('F6.5(b) — the Today trends source reads the composition log (ol-egov.141.89.11.20)', () => {
  /** A valid record, built through the strict parser so the fixture is itself checked. */
  function compositionRecord(compositionId: string, course: string, composedAt: string) {
    const parsed = parseCompositionRecord({
      schemaVersion: 1,
      kind: 'compose',
      compositionId,
      sessionId: compositionId,
      parentCompositionId: null,
      composedAt,
      asOf: composedAt.slice(0, 10),
      reentry: false,
      focusPolicy: 'single',
      course,
      branch: 'deficit',
      groupingSignal: 'none',
      steering: { courses: null, conceptIds: null },
      budgetMinutes: 20,
      planVersion: 'sp1-aaaaaaaaaaaaaaaa',
      policyVersions: {},
      planAllocation: ['course-a', 'course-b'].map((courseId) => ({
        courseId,
        share: 0.5,
        minBlockSeconds: 600,
        contributions: [{ name: 'floor', value: 0.3 }],
      })),
      declaredConstants: {
        urgencyOverrideThreshold: 0.07,
        withinBlockProximityHalfLifeDays: 7,
        materialArrivalCohortHalfLifeDays: 7,
      },
      chosen: [
        {
          instrumentId: 'i-1',
          conceptKey: 'k-1',
          obligationClass: null,
          formatMatch: 'no-preference',
          dedupeReason: null,
          rankedReason: null,
        },
      ],
      setAside: { courses: [], concepts: [], instruments: [] },
    });
    if (parsed === null) throw new Error('fixture is not a valid composition record');
    return parsed;
  }

  describe('createVaultTrendsSource#listCompositionRecords', () => {
    it('returns every record the composition log holds, as written', async () => {
      const vault = memoryVault({});
      const first = compositionRecord('composition-1', 'course-a', '2026-08-08T20:00:00-04:00');
      const second = compositionRecord('composition-2', 'course-b', '2026-08-09T20:00:00-04:00');
      await appendCompositionRecord(vault, first, DEVICE);
      await appendCompositionRecord(vault, second, OTHER_DEVICE);
      expect(await createVaultTrendsSource({ vault }).listCompositionRecords()).toEqual([
        first,
        second,
      ]);
    });

    it('returns [] when no composition log has been written', async () => {
      const source = createVaultTrendsSource({ vault: memoryVault({}) });
      expect(await source.listCompositionRecords()).toEqual([]);
    });

    it('returns [] when the vault cannot be listed or read, without throwing', async () => {
      await expect(
        createVaultTrendsSource({ vault: unreadableVault() }).listCompositionRecords(),
      ).resolves.toEqual([]);
      const vault = memoryVault({});
      await appendCompositionRecord(
        vault,
        compositionRecord('composition-1', 'course-a', '2026-08-08T20:00:00-04:00'),
        DEVICE,
      );
      const readThrows = {
        ...vault,
        list: vault.list.bind(vault),
        exists: vault.exists.bind(vault),
        async read(): Promise<string> {
          throw new Error('disk read failed');
        },
      } as VaultSource;
      await expect(
        createVaultTrendsSource({ vault: readThrows }).listCompositionRecords(),
      ).resolves.toEqual([]);
    });
  });

  describe('loadTodayPanel hands the records to the effort reading', () => {
    const now = () => new Date(2026, 7, 10, 9, 15);
    const DAYS = ['2026-08-06', '2026-08-07', '2026-08-08', '2026-08-09'];

    /** Four twelve-review sessions, one a day, alternating course A and B, each linked to its record. */
    function sessionLines(day: string, s: number): string {
      const course = s % 2 === 0 ? 'a' : 'b';
      const lines: string[] = [];
      for (let r = 0; r < 12; r += 1) {
        lines.push(
          JSON.stringify({
            schemaVersion: 6,
            kind: 'review',
            eventId: `e${s}-${r}`,
            timestamp: `${day}T20:${String(r).padStart(2, '0')}:00-04:00`,
            instrumentId: `qa:concept-${course}:${r}`,
            instrumentType: 'qa',
            rating: 'good',
            wasUnsure: false,
            durationMs: 60_000,
            selectionContext: {
              dueState: 'due',
              examProximity: null,
              yieldRank: null,
              instrumentTypesOffered: ['qa'],
              planVersion: null,
            },
            conceptIds: [`concept-${course}`],
            compositionId: `composition-${s}`,
          }),
        );
      }
      return `${lines.join('\n')}\n`;
    }

    function trendsWith(records: readonly CompositionRecord[]): TodayTrendsSource {
      return {
        listConceptCourses: async () => [
          { conceptId: 'concept-a', courses: ['course-a'], displayName: 'Concept A' },
          { conceptId: 'concept-b', courses: ['course-b'], displayName: 'Concept B' },
        ],
        listCourseFloorShares: async () => [],
        listCompositionRecords: async () => records,
      };
    }

    const files = Object.fromEntries(
      DAYS.map((day, s) => [logPath(day, DEVICE), sessionLines(day, s)] as const),
    );
    const records = DAYS.map((day, s) =>
      compositionRecord(
        `composition-${s}`,
        s % 2 === 0 ? 'course-a' : 'course-b',
        `${day}T19:59:00-04:00`,
      ),
    );

    it('a recorded window is compared, against the floor shares frozen in its records', async () => {
      const { vault } = fakeVault(files);
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        trends: trendsWith(records),
      });
      const effort = vm.insights?.effort;
      expect(effort?.status).toBe('not-observed');
      expect(effort?.measured?.windowCompositions.map((c) => c.compositionId)).toEqual([
        'composition-0',
        'composition-1',
        'composition-2',
        'composition-3',
      ]);
      expect(effort?.measured?.courses.map((c) => c.floorShare)).toEqual([0.3, 0.3]);
    });

    it('the same log with no records withholds the comparison, never reads not-observed', async () => {
      const { vault } = fakeVault(files);
      const vm = await loadTodayPanel({
        vault,
        deviceId: DEVICE,
        instruments: unavailableInstrumentSource,
        now,
        windowDays: 30,
        trends: trendsWith([]),
      });
      expect(vm.insights?.effort.status).toBe('comparison-unavailable');
      expect(vm.insights?.effort.measured).toBeNull();
    });
  });
});

describe('readReviewHistory — the same reading the session takes', () => {
  // PROTECTION. Input: one event in two files. Result without it: Today and the
  // stamp written on each new answer count it as two answers.
  it('reads an event that stands in two files once', async () => {
    const line = reviewLine('2026-08-10', 'a');
    const { vault } = fakeVault(
      {
        [logPath('2026-08-10', DEVICE)]: `${line}\n`,
        [logPath('2026-08-10', 'olea-herphone01')]: `${line}\n${line}\n`,
      },
      { listSeesDotFolder: true },
    );
    const history = await readReviewHistory(vault, DEVICE, { today: '2026-08-10' });
    expect(history.entries.map((entry) => entry.eventId)).toEqual(['a']);
  });

  it('puts two events of one instant on two devices in the order the session reads them', async () => {
    const { vault } = fakeVault(
      {
        [logPath('2026-08-10', 'olea-aaa')]: `${reviewLine('2026-08-10', 'zzz')}\n`,
        [logPath('2026-08-10', 'olea-bbb')]: `${reviewLine('2026-08-10', 'aaa')}\n`,
      },
      { listSeesDotFolder: true },
    );
    const today = await readReviewHistory(vault, 'olea-bbb', { today: '2026-08-10' });
    const session = await readReviewLogHistory(vault);
    expect(today.entries.map((entry) => entry.eventId)).toEqual(['zzz', 'aaa']);
    expect(session.entries).toEqual(today.entries);
  });

  // PROTECTION. Input: an answer written again under its id a day later. Result
  // without it: Today fails to load, or shows one answer as two.
  it('reads a log that holds one answer written twice, and the rest of it', async () => {
    const files = {
      [logPath('2026-08-09', DEVICE)]: `${reviewLine('2026-08-09', 'a')}\n`,
      [logPath('2026-08-10', DEVICE)]:
        `${reviewLine('2026-08-10', 'a')}\n${reviewLine('2026-08-10', 'b')}\n`,
    };
    const { vault } = fakeVault(files, { listSeesDotFolder: true });
    const today = await readReviewHistory(vault, DEVICE, { today: '2026-08-10' });
    expect(today.entries.map((entry) => [entry.eventId, entry.timestamp.slice(0, 10)])).toEqual([
      ['a', '2026-08-09'],
      ['b', '2026-08-10'],
    ]);
    const session = await readReviewLogHistory(vault);
    expect(session.entries).toEqual(today.entries);
    expect(session.conflicts.map(({ eventId, lines }) => [eventId, lines.length])).toEqual([
      ['a', 2],
    ]);
    for (const [path, content] of Object.entries(files)) {
      expect(await vault.read(path)).toBe(content);
    }
  });
});
