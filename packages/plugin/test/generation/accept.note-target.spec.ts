/**
 * Accepting a draft writes only into a markdown note (INV-2, INV-6; F3.4).
 *
 * The vault here holds bytes, as a real one does: `read` decodes them as UTF-8 and `write` encodes
 * the string back, so a binary file that is read and written as text visibly loses its bytes.
 * Every file is invented.
 */
import type { ListOptions, Unsubscribe, VaultEvent, VaultPath, VaultSource } from 'olea-core';
import { describe, expect, it } from 'vitest';
import { createDraftAcceptPort } from '../../src/generation/accept.js';
import { createVaultDraftCacheStore } from '../../src/generation/cache-store.js';
import { materializeAcceptedCardDraft } from '../../src/generation/materialize-card.js';
import { materializeAcceptedDraft } from '../../src/generation/materialize-mcq.js';
import { NotANoteError } from '../../src/generation/note-target.js';
import type { DraftRecord } from '../../src/generation/types.js';

class ByteVaultSource implements VaultSource {
  private readonly files = new Map<string, Uint8Array>();
  readonly reads: string[] = [];
  readonly writes: string[] = [];

  put(path: string, bytes: Uint8Array): void {
    this.files.set(path, bytes);
  }

  raw(path: string): Uint8Array | undefined {
    return this.files.get(path);
  }

  async list(_options: ListOptions = {}): Promise<readonly VaultPath[]> {
    return [...this.files.keys()].sort();
  }

  async read(path: VaultPath): Promise<string> {
    this.reads.push(path);
    return new TextDecoder().decode(await this.bytesOf(path));
  }

  async readBinary(path: VaultPath): Promise<Uint8Array> {
    return this.bytesOf(path);
  }

  private async bytesOf(path: string): Promise<Uint8Array> {
    const bytes = this.files.get(path);
    if (bytes === undefined) throw new Error(`ByteVaultSource: not found: ${path}`);
    return bytes;
  }

  async write(path: VaultPath, content: string): Promise<void> {
    this.writes.push(path);
    this.files.set(path, new TextEncoder().encode(content));
  }

  async exists(path: VaultPath): Promise<boolean> {
    return this.files.has(path);
  }

  watch(_handler: (event: VaultEvent) => void): Unsubscribe {
    return () => {};
  }
}

/** Bytes that are not valid UTF-8, so a text round trip cannot preserve them. */
const BINARY = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x0a, 0xff, 0xfe, 0x00, 0x9c, 0x0a]);
const TEXT = new TextEncoder().encode('WEBVTT\n\n00:00.000 --> 00:01.000\nan invented line\n');

const NOT_NOTES: readonly (readonly [string, Uint8Array])[] = [
  ['Courses/Invented/Reading.pdf', BINARY],
  ['Courses/Invented/Slides.pptx', BINARY],
  ['Courses/Invented/Lecture.txt', TEXT],
  ['Courses/Invented/Lecture.vtt', TEXT],
  ['Courses/Invented/No extension', TEXT],
  ['Courses/Invented/Reading.md.pdf', BINARY],
];

const NOTES: readonly string[] = [
  'Courses/Invented/Week 1.md',
  'Courses/Invented/SHOUTED.MD',
  'Courses/Invented/About Reading.pdf.md',
];

const CARD = { front: 'What does an invented front ask?', back: 'An invented back' };
const QUESTION = {
  stem: 'What does an invented stem ask?',
  correctAnswer: 'This',
  distractors: ['A', 'B', 'C', 'D'],
  feedback: 'An invented line of feedback.',
};

const MATERIALIZERS = {
  qa: (vault: VaultSource, sourcePath: string) =>
    materializeAcceptedCardDraft(vault, { sourcePath, card: CARD }),
  mcq: (vault: VaultSource, sourcePath: string) =>
    materializeAcceptedDraft(vault, { sourcePath, question: QUESTION }),
};

describe.each(['qa', 'mcq'] as const)('accepting a %s draft', (kind) => {
  it.each(NOT_NOTES)('refuses %s, reading and writing nothing', async (path, bytes) => {
    const vault = new ByteVaultSource();
    vault.put(path, bytes.slice());

    const refusal = await MATERIALIZERS[kind](vault, path).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(vault.raw(path)).toEqual(bytes);
    expect(refusal).toBeInstanceOf(NotANoteError);
    expect(vault.reads).toEqual([]);
    expect(vault.writes).toEqual([]);
  });

  it.each(NOTES)('still writes into the note %s', async (path) => {
    const vault = new ByteVaultSource();
    vault.put(path, new TextEncoder().encode('# A note\n\nan invented line\n'));

    await MATERIALIZERS[kind](vault, path);

    expect(vault.writes).toContain(path);
  });

  it('leaves the draft pending, with no verdict and nothing written, when the port is refused', async () => {
    const path = 'Courses/Invented/Reading.pdf';
    const vault = new ByteVaultSource();
    vault.put(path, BINARY.slice());
    const cache = createVaultDraftCacheStore(vault);
    const record: DraftRecord = {
      draftId: 'draft-1',
      status: 'pending',
      instrumentType: kind,
      courseCode: 'INVENTED1',
      conceptName: 'Invented concept',
      conceptIds: ['concept-key-1'],
      sourcePath: path,
      createdAt: '2026-08-25T09:00:00-07:00',
      ...(kind === 'qa' ? { card: CARD } : { question: QUESTION }),
      provenance: { taskId: 'invented.v1', promptVersion: '1.0.0', modelId: 'test-model' },
      firstServedAt: null,
      // Would not match: the stale-input guard must not be reached and reject the draft.
      sourceContentHash: 'a'.repeat(64),
    };
    await cache.put(record);
    const writesBefore = [...vault.writes];
    const port = createDraftAcceptPort({ vault, cache, deviceId: 'device-a' });

    await expect(port.accept('draft-1', 'accepted')).rejects.toBeInstanceOf(NotANoteError);

    expect(await cache.get('draft-1')).toEqual(record);
    expect(vault.writes).toEqual(writesBefore);
    expect(vault.reads).not.toContain(path);
    expect(vault.raw(path)).toEqual(BINARY);
  });
});
