/**
 * Every tap that writes belongs to the question it was made on, and a question leaves the session
 * only when its line stands in her log (`ol-egov.141.89.122.213.202.52`). The real writers over one
 * in-memory vault. Synthetic fixtures only.
 */
import {
  type MisconceptionEvent,
  misconceptionLogPath,
  parseMisconceptionLog,
  readReviewLogHistory,
} from 'olea-core';
import { describe, expect, it } from 'vitest';
import {
  createVaultResolutionEvidenceAppendPort,
  createVaultReviewLogPort,
  createVaultSuspendPort,
  type NoteExistsPort,
} from '../../src/review/ports.js';
import { ReviewSession } from '../../src/review/session.js';
import { type FailingVault, failingVault } from './failing-vault.js';
import {
  fakeDraftAcceptPort,
  fakeEditPort,
  fakeNoteExists,
  fakeScheduler,
  fixedClock,
  qaFixture,
  queueItem,
} from './fixtures.js';

const DEVICE = 'device-1';
const DAY = '2026-08-21';

function threeQuestions(vault: FailingVault, noteExists: NoteExistsPort = fakeNoteExists()) {
  const clock = fixedClock(`${DAY}T09:00:00+02:00`);
  const session = new ReviewSession({
    queue: ['one', 'two', 'three'].map((instrumentId) =>
      queueItem(qaFixture({ instrumentId, conceptIds: ['concept-1'] })),
    ),
    scheduler: fakeScheduler(),
    reviewLog: createVaultReviewLogPort(vault, DEVICE, clock.now),
    suspendPort: createVaultSuspendPort(vault, DEVICE, clock.now),
    editPort: fakeEditPort(),
    noteExists,
    clock,
    draftAcceptPort: fakeDraftAcceptPort(),
    misconceptionLookup: { hasOpenMisconceptionOnConcept: () => true },
    resolutionEvidenceAppend: createVaultResolutionEvidenceAppendPort(vault, DEVICE),
  });
  return { session, clock };
}

/** What stands in her log, as `question what`, in its order. */
async function logged(vault: FailingVault): Promise<readonly string[]> {
  const { entries } = await readReviewLogHistory(vault);
  return entries.map((entry) =>
    entry.kind === 'review'
      ? `${entry.instrumentId} ${entry.rating}`
      : `${'instrumentId' in entry ? entry.instrumentId : ''} ${entry.kind}`,
  );
}

function notes(vault: FailingVault): readonly MisconceptionEvent[] {
  return parseMisconceptionLog(vault.contentOf(misconceptionLogPath(DAY, DEVICE)) ?? '').events;
}

function shown(session: ReviewSession): string {
  const vm = session.getViewModel();
  return `${vm.phase} ${'instrument' in vm ? vm.instrument.instrumentId : ''}`;
}

describe('a tap belongs to the question it was made on', () => {
  // PROTECTION. Input: "hard" and "good" tapped together. Result without it: the second tap ends
  // on the next question, which she then never sees that evening.
  it('a second rating made while the first is saved changes nothing on the next question', async () => {
    const vault = failingVault();
    const { session } = threeQuestions(vault);
    await session.start();
    session.reveal();
    await Promise.all([session.rate('hard'), session.rate('good')]);

    expect(await logged(vault)).toEqual(['one hard']);
    expect(shown(session)).toBe('front two');
  });

  // PROTECTION. Input: the same two taps, and the save of the first does not go through. Result
  // without it: the second tap is thrown away though nothing was saved.
  it('the second rating is the answer when the first was not saved', async () => {
    const vault = failingVault();
    const { session } = threeQuestions(vault);
    await session.start();
    session.reveal();
    vault.failNextWriteNaming('"kind":"review"');
    const [first] = await Promise.allSettled([session.rate('hard'), session.rate('good')]);

    expect(first.status).toBe('rejected');
    expect(await logged(vault)).toEqual(['one good']);
    expect(shown(session)).toBe('front two');
  });

  // PROTECTION. Input: a question set aside and rated, or set aside twice, in quick taps. Result
  // without it: the later tap is written for the next question, which she has not seen.
  it('a second tap made while a question is set aside does not reach the next one', async () => {
    const vault = failingVault();
    const { session } = threeQuestions(vault);
    await session.start();
    session.reveal();
    await Promise.all([session.suspend(), session.rate('good'), session.suspend()]);

    expect(await logged(vault)).toEqual(['one suspend']);
    expect(shown(session)).toBe('front two');
  });

  it('a second tap on a question whose note is gone passes over one question, not two', async () => {
    const vault = failingVault();
    const { session } = threeQuestions(vault, { exists: async () => false });
    await session.start();
    await Promise.all([session.skipMissingNote(), session.skipMissingNote()]);
    await Promise.all([session.removeMissingNote(), session.removeMissingNote()]);

    expect(shown(session)).toBe('note-missing three');
  });
});

describe('a question leaves the session only when its line stands', () => {
  // PROTECTION. Input: setting a question aside, not saved, and tapped again or answered instead.
  // Result without it: the question after it is set aside, or answered, unseen.
  it('stays when setting it aside was not saved, and the next tap is about it', async () => {
    for (const [tap, line] of [
      [(session: ReviewSession) => session.suspend(), 'one suspend'],
      [(session: ReviewSession) => session.rate('good'), 'one good'],
    ] as const) {
      const vault = failingVault();
      const { session } = threeQuestions(vault);
      await session.start();
      session.reveal();
      vault.failNextWriteNaming('"kind":"suspend"');
      await expect(session.suspend()).rejects.toThrow('vault write failed');
      expect(shown(session)).toBe('reveal one');
      await tap(session);

      expect(await logged(vault)).toEqual([line]);
      expect(shown(session)).toBe('front two');
    }
  });
});

describe('a right answer that moves a misconception', () => {
  // PROTECTION. Input: "good" on a concept with an open misconception, not saved, then "again".
  // Result without it: the misconception fades on an answer that is not in her log.
  it('leaves no trace when the answer itself was not saved', async () => {
    const vault = failingVault();
    const { session } = threeQuestions(vault);
    await session.start();
    session.reveal();
    vault.failNextWriteNaming('"kind":"review"');
    await expect(session.rate('good')).rejects.toThrow('vault write failed');
    await session.rate('again');

    expect(await logged(vault)).toEqual(['one again']);
    expect(notes(vault)).toEqual([]);
  });

  it('names the answer it rests on', async () => {
    const vault = failingVault();
    const { session } = threeQuestions(vault);
    await session.start();
    session.reveal();
    await session.rate('good');

    const [answer] = (await readReviewLogHistory(vault)).entries;
    expect(notes(vault)).toMatchObject([
      { kind: 'resolution-evidence', originReviewEventId: answer?.eventId },
    ]);
  });
});
