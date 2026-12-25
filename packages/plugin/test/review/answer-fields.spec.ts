/**
 * The review record's answer fields that had no writer (`ol-egov.141.89.122.213.202.10`):
 * `presentedPassageDigest` ([D-358]) and a suspension's `reason` ([D-345]), written through the
 * real ports into a real log; and `hintOpened` ([D-350]), which no surface can observe yet and
 * so stays absent. Synthetic text only.
 */
import type { ReviewLogEntry } from 'olea-contracts';
import {
  citationStorePath,
  digestPassage,
  type EnqueueInput,
  enumerateVaultInstruments,
  type ListOptions,
  parseReviewLog,
  projectInstrumentValidity,
  type Unsubscribe,
  type VaultEvent,
  type VaultInstrumentRecord,
  type VaultPath,
  type VaultSource,
} from 'olea-core';
import { describe, expect, it, vi } from 'vitest';
import { ObsidianCitationHashStore } from '../../src/ingestion/materiality/citation-hash-store.js';
import { CitationRevisionTrigger } from '../../src/ingestion/materiality/citation-revision-wiring.js';
import { createVaultPruneInstrumentPort } from '../../src/registry/ports.js';
import { sourceCheckAtPresentation } from '../../src/review/open-session.js';
import { createVaultReviewLogPort, createVaultSuspendPort } from '../../src/review/ports.js';
import { ReviewSession, type ReviewSessionDeps } from '../../src/review/session.js';
import {
  fakeDraftAcceptPort,
  fakeEditPort,
  fakeNoteExists,
  fakeScheduler,
  fakeSuspendPort,
  fixedClock,
  mcqFixture,
  queueItem,
} from './fixtures.js';

class MemoryVaultSource implements VaultSource {
  readonly files = new Map<string, string>();
  constructor(initial: Readonly<Record<string, string>> = {}) {
    for (const [path, content] of Object.entries(initial)) this.files.set(path, content);
  }
  async list(options: ListOptions = {}): Promise<readonly VaultPath[]> {
    const extensions = options.extensions?.map((e) => e.toLowerCase());
    return [...this.files.keys()]
      .filter(
        (p) =>
          extensions === undefined ||
          extensions.includes(p.slice(p.lastIndexOf('.') + 1).toLowerCase()),
      )
      .sort();
  }
  async read(path: VaultPath): Promise<string> {
    const content = this.files.get(path);
    if (content === undefined) throw new Error(`MemoryVaultSource.read: not found: ${path}`);
    return content;
  }
  async readBinary(): Promise<Uint8Array> {
    throw new Error('not needed');
  }
  async write(path: VaultPath, content: string): Promise<void> {
    this.files.set(path, content);
  }
  async exists(path: VaultPath): Promise<boolean> {
    return this.files.has(path);
  }
  watch(_handler: (event: VaultEvent) => void): Unsubscribe {
    return () => {};
  }
}

class FakeDataHost {
  blob: Record<string, unknown> = {};
  async loadData(): Promise<unknown> {
    return this.blob;
  }
  async saveData(data: unknown): Promise<void> {
    this.blob = data as Record<string, unknown>;
  }
}

const DEVICE = 'device-a';
const HOME_PATH = 'Zettel/Weathering rates (Olea).md';
const SOURCE_PATH = 'Zettel/Weathering rates.md';
const CITED = 'Granite resists weathering far better than basalt does.';
const EDITED = 'Granite weathers faster than basalt does.';

function sourceNote(cited: string): string {
  return ['# Weathering rates', '', cited, '', 'Limestone dissolves in weak acid.', ''].join('\n');
}

function homeNote(...ids: string[]): string {
  return [
    '---',
    'topic: [Weathering rates]',
    'course: GEO101',
    '---',
    '',
    ...ids.flatMap((id) => [
      '```olea-mcq',
      `id: ${id}`,
      `stem: Which mineral is most weathering-resistant (${id})?`,
      'answer: Quartz',
      'distractor: Olivine',
      'distractor: Feldspar',
      'distractor: Biotite',
      'distractor: Calcite',
      '```',
      '',
    ]),
  ].join('\n');
}

function sidecar(instrumentId: string, passageDigest: string | undefined): string {
  return JSON.stringify({
    instrumentId,
    sourcePath: SOURCE_PATH,
    page: 1,
    ...(passageDigest !== undefined ? { passageDigest } : {}),
    schemaVersion: 2,
  });
}

/** `q1` cites a passage by digest; `q2` cites the note with no passage digest. */
async function anchored() {
  const vault = new MemoryVaultSource({
    [HOME_PATH]: homeNote('q1', 'q2'),
    [SOURCE_PATH]: sourceNote(CITED),
    [citationStorePath('q1')]: sidecar('q1', await digestPassage(CITED)),
    [citationStorePath('q2')]: sidecar('q2', undefined),
  });
  const store = new ObsidianCitationHashStore(new FakeDataHost());
  await new CitationRevisionTrigger({ store, judge: null, clock: { now: () => 1 } }).tick(vault, {
    enqueue: vi.fn(async (_input: EnqueueInput) => undefined),
    suspend: vi.fn(async () => undefined),
    onRelocationProposed: vi.fn(),
  });
  const records = (await enumerateVaultInstruments(vault, { concepts: { stampConceptKeys: true } }))
    .records;
  const check = sourceCheckAtPresentation(store, undefined, {
    vault,
    recordOf: (id: string): VaultInstrumentRecord | undefined =>
      records.find((record) => record.instrumentId === id),
  });
  return { vault, check };
}

function mcq(instrumentId: string) {
  return queueItem(mcqFixture({ instrumentId, sourcePath: HOME_PATH }));
}

function deps(vault: VaultSource, overrides: Partial<ReviewSessionDeps> = {}): ReviewSessionDeps {
  return {
    queue: [],
    scheduler: fakeScheduler(),
    reviewLog: createVaultReviewLogPort(vault, DEVICE),
    suspendPort: fakeSuspendPort(),
    editPort: fakeEditPort(),
    noteExists: fakeNoteExists(),
    clock: fixedClock('2026-08-10T09:00:00Z'),
    draftAcceptPort: fakeDraftAcceptPort(),
    ...overrides,
  };
}

async function answer(session: ReviewSession): Promise<void> {
  await session.mcqAnswer(0);
  await session.mcqNext();
}

async function logged(vault: MemoryVaultSource): Promise<readonly ReviewLogEntry[]> {
  const lines: ReviewLogEntry[] = [];
  for (const [path, content] of vault.files) {
    if (path.endsWith('.jsonl')) lines.push(...parseReviewLog(content).records);
  }
  return lines;
}

async function reviews(vault: MemoryVaultSource) {
  return (await logged(vault)).flatMap((e) => (e.kind === 'review' ? [e] : []));
}

async function suspensions(vault: MemoryVaultSource) {
  return (await logged(vault)).flatMap((e) =>
    e.kind === 'suspend' || e.kind === 'unsuspend' ? [e] : [],
  );
}

describe('presentedPassageDigest ([D-358])', () => {
  it('records the digest of the cited passage verified when the question was shown', async () => {
    const { vault, check } = await anchored();
    const session = new ReviewSession(
      deps(vault, { queue: [mcq('q1')], checkSourceAtPresentation: check }),
    );
    await session.start();
    await answer(session);
    expect((await reviews(vault))[0]?.presentedPassageDigest).toBe(await digestPassage(CITED));
  });

  it('keeps the shown revision when the passage changes before she answers', async () => {
    const { vault, check } = await anchored();
    const session = new ReviewSession(
      deps(vault, { queue: [mcq('q1')], checkSourceAtPresentation: check }),
    );
    await session.start();
    await vault.write(SOURCE_PATH, sourceNote(EDITED));
    await answer(session);
    expect((await reviews(vault))[0]?.presentedPassageDigest).toBe(await digestPassage(CITED));
  });

  it('never carries one question’s digest to the next', async () => {
    const { vault, check } = await anchored();
    const session = new ReviewSession(
      deps(vault, { queue: [mcq('q1'), mcq('q2')], checkSourceAtPresentation: check }),
    );
    await session.start();
    await answer(session);
    await answer(session);
    const second = (await reviews(vault)).find((r) => r.instrumentId === 'q2');
    expect(second).toBeDefined();
    expect(Object.hasOwn(second ?? {}, 'presentedPassageDigest')).toBe(false);
  });

  it('never carries one showing’s digest to a later showing whose check read no passage', async () => {
    // The same question twice, so matching on the instrument id cannot tell the showings apart:
    // only clearing what the last showing held does.
    const { vault, check } = await anchored();
    let showings = 0;
    const firstShowingOnly: typeof check = (id, onPassageVerified) => {
      showings += 1;
      return check(id, showings === 1 ? onPassageVerified : undefined);
    };
    const session = new ReviewSession(
      deps(vault, { queue: [mcq('q1'), mcq('q1')], checkSourceAtPresentation: firstShowingOnly }),
    );
    await session.start();
    await answer(session);
    await answer(session);
    const written = await reviews(vault);
    expect(written.map((r) => Object.hasOwn(r, 'presentedPassageDigest'))).toEqual([true, false]);
  });

  it('a session opened afresh reads the passage again, and withholds a changed one', async () => {
    const { vault, check } = await anchored();
    const first = new ReviewSession(
      deps(vault, { queue: [mcq('q1')], checkSourceAtPresentation: check }),
    );
    await first.start();
    await vault.write(SOURCE_PATH, sourceNote(EDITED));
    const resumed = new ReviewSession(
      deps(vault, { queue: [mcq('q1')], checkSourceAtPresentation: check }),
    );
    await resumed.start();
    expect(resumed.getViewModel().phase).not.toBe('mcq-open');
    expect(await reviews(vault)).toHaveLength(0);
  });

  it('is absent when no check read the passage', async () => {
    const { vault } = await anchored();
    const session = new ReviewSession(deps(vault, { queue: [mcq('q1')] }));
    await session.start();
    await answer(session);
    const [review] = await reviews(vault);
    expect(Object.hasOwn(review ?? {}, 'presentedPassageDigest')).toBe(false);
  });
});

describe('hintOpened ([D-350])', () => {
  it('is absent: no review screen offers a hint, so nothing observes it', async () => {
    const { vault, check } = await anchored();
    const session = new ReviewSession(
      deps(vault, { queue: [mcq('q1')], checkSourceAtPresentation: check }),
    );
    await session.start();
    await answer(session);
    const [review] = await reviews(vault);
    expect(review).toBeDefined();
    expect(Object.hasOwn(review ?? {}, 'hintOpened')).toBe(false);
  });
});

describe('the reason of a suspension ([D-345])', () => {
  it('suspending mid-session records her own choice', async () => {
    const vault = new MemoryVaultSource();
    const session = new ReviewSession(
      deps(vault, { queue: [mcq('q1')], suspendPort: createVaultSuspendPort(vault, DEVICE) }),
    );
    await session.start();
    await session.suspend();
    expect((await suspensions(vault)).map((s) => [s.kind, 'reason' in s && s.reason])).toEqual([
      ['suspend', 'own-choice'],
    ]);
  });

  it('withdrawing records her own choice; restoring records no reason', async () => {
    const vault = new MemoryVaultSource();
    const port = createVaultPruneInstrumentPort(vault, DEVICE);
    const instrument = { instrumentId: 'q1', conceptIds: ['concept-3'] } as unknown as Parameters<
      typeof port.prune
    >[0];
    await port.prune(instrument);
    await port.restore(instrument);
    const written = await suspensions(vault);
    expect(written.find((s) => s.kind === 'suspend')).toMatchObject({ reason: 'own-choice' });
    expect(Object.hasOwn(written.find((s) => s.kind === 'unsuspend') ?? {}, 'reason')).toBe(false);
  });

  it('two suspensions keep their own reasons, and one with none stays unknown', async () => {
    const vault = new MemoryVaultSource();
    const port = createVaultSuspendPort(vault, DEVICE);
    await port.suspend('q1', ['concept-3'], 'own-choice');
    await port.suspend('q2', ['concept-3'], 'source-revision');
    await port.suspend('q3', ['concept-3']);
    const { withheld, provenInvalid } = projectInstrumentValidity(await logged(vault), []);
    expect(withheld.get('q1')?.reasons).toEqual(['own-choice']);
    expect(withheld.get('q2')?.reasons).toEqual(['source-revision']);
    expect(withheld.get('q3')?.reasons).toEqual(['reason-unknown']);
    expect(provenInvalid.size).toBe(0);
  });
});
