/**
 * `materializeAcceptedCardDraft` — the write path for a generated, unanchored
 * Q&A card (F2.1, F3.4, INV-6, `ol-0r92.116`, ruling `[D-353]`).
 *
 * ## Why this file exists, and what it is not
 *
 * `[D-353]` (David, 2026-09-25, ruled on `ol-0r92.115`): a generated card
 * with no hand-authored note to anchor it must be written through **a new,
 * dedicated write path built for this case**, mirroring the existing write
 * path for generated MCQ items (`materialize-mcq.ts`'s
 * `materializeAcceptedDraft`) — **never** by stamping a synthetic anchor and
 * reusing `createQaCard` (`olea-core`'s hand-authoring writer, which requires
 * `anchorBlockIndex` — C1.4 anchoring, a fact a generated item cannot
 * supply), and **never** as a second, separate persisted card shape. This
 * file is that dedicated path. It writes the SAME `qa`-instrument block
 * shape (`olea-core`'s `QaCardInstrument`, the multi-line `?`/`??` form) a
 * hand-authored card already produces — `enumerate.ts` and `card-format.ts`
 * read it back exactly as they would her own typing — but never calls
 * `createQaCard`, because that function's whole contract is "the block she
 * ran the command on," which a generated, source-grounded card is not.
 *
 * **The clarification, binding:** this path reuses the existing instrument
 * identity and provenance conventions exactly — the same identity scheme and
 * provenance fields already used elsewhere — rather than inventing new ones.
 * See "THE IDENTITY DERIVATION" below for exactly how. Absence of a note
 * anchor does not waive source-grounding: `input.sourceCitation` is
 * forwarded to the same citation sidecar `materialize-mcq.ts` writes to, on
 * the same terms (present only when the pipeline had one to record; never
 * fabricated).
 *
 * ## Where it writes
 *
 * Same rule `materialize-mcq.ts` states for MCQ, restated because the block
 * shape differs: a card's `sourcePath` is the note that embedded the
 * material it was drafted from, and the card is inserted at the TOP of that
 * note's content — after its frontmatter block when it has one (never
 * before it, for the identical reason `materialize-mcq.ts`'s own doc gives:
 * inserting at literal offset zero would push a leading `topic:`/`course:`
 * frontmatter block down, and `enumerateVaultInstruments` requires
 * frontmatter to be first to bind the note's concept at all — an instrument
 * materialized past that point silently enumerates unbound). This function
 * reproduces that same frontmatter-skip check rather than importing
 * `insertMcqBlock` (MCQ-shaped, wraps a fenced code block — wrong shape for
 * a card) or `createQaCard` (anchored — wrong contract, per `[D-353]`
 * above). The insertion itself goes through `applyDocumentEdits`
 * (`olea-core`), the same round-trip primitive every write path in this
 * codebase uses and nowhere else, so INV-2 byte-identical round-tripping is
 * a property of the primitive, not a promise this file makes on its own.
 *
 * ## THE IDENTITY DERIVATION (`[D-353]`'s clarification, in full)
 *
 * An MCQ block carries its identity as an explicit `id:` field
 * (`stampMcqId`) — `instrument-id.ts`'s rule 1 reads that back forever,
 * position never contributing again. A Q&A card has no equivalent
 * explicit-id field; `instrument-id.ts`'s rule 4 derives a card's identity
 * from `<note root>#^<blockId>:<ordinal>` — the note's `olea-uid` (or its
 * path, where there is none), the card's OWN stamped `^blockId`
 * (`stampQaCardBlockId`, `olea-core`), and its 1-based ordinal among every
 * instrument anchored at that same block id. That is what "reuses the
 * existing identity scheme exactly" means here: this function does not
 * invent a card-specific id format. It:
 *
 *   1. Reads the note's `olea-uid` the same way `enumerate.ts`'s (private,
 *      unexported) `uidOf` does — `parseDocument` + `parseFrontmatter` +
 *      `readScalar(fm, OLEA_UID_KEY)`, all public `olea-core` exports, so
 *      this needs no core change to reproduce faithfully;
 *   2. Mints a deterministic block id for the card's own last line (see
 *      "THE RETRY-ORPHAN ARGUMENT" below) and stamps it with
 *      `stampQaCardBlockId`;
 *   3. Sets `ordinal: 1` — sound because the minted block id is freshly
 *      derived from THIS draft's own identity (see below) and therefore
 *      unique to it; nothing else in the vault is anchored there, so this is
 *      the first (and only) instrument `enumerate.ts`'s own
 *      `blockOrdinals.get(blockId) ?? 0) + 1` will ever count at that anchor
 *      — the same "an anchor unique to one instrument always ordinal-1s"
 *      fact `instrument-id.ts`'s own doc rests rule 4 on;
 *   4. Calls `provisionalInstrumentId` (`olea-core`, the SAME exported
 *      function `enumerate.ts` calls on every vault walk) with that
 *      `noteUid`/`notePath`/`blockId`/`ordinal` — never a hand-rolled
 *      `${prefix}-${hash}` string the way `materialize-mcq.ts`'s
 *      `deriveInstrumentId` builds one for MCQ, because MCQ's `id:` is
 *      itself the final identity (rule 1), while a card's is always
 *      POSITION-derived (rule 4) — reusing the private derivation would
 *      silently drift from whatever `enumerate.ts` computes on the next
 *      vault walk the moment either changes independently. Calling the same
 *      exported function `enumerate.ts` calls is what makes "exactly the
 *      existing identity scheme" a property of the code, not a promise in
 *      this comment: the id this function returns and the id a later vault
 *      walk derives for this same card are, by construction, the same call
 *      to the same function with the same inputs.
 *
 * The returned id therefore carries `[PROVISIONAL_ID_PREFIX]`
 * (`instrument-id.ts`'s own doc: "not because the rule is provisional — it
 * is ruled — but because the id is: what a caller sees for an instrument
 * that has not been stamped yet"). That is correct and expected: a Q&A card
 * has no unstamped/stamped distinction the way MCQ's `id:` field does —
 * every Q&A card's id, hand-authored or generated, is always this
 * derivation. `accept.ts`'s `DraftAcceptPort` treats whatever a materializer
 * returns as the real instrument id regardless of its prefix, so nothing
 * downstream needs to know this.
 *
 * ## THE RETRY-ORPHAN ARGUMENT (mirrors `materialize-mcq.ts`'s own section)
 *
 * `stampQaCardBlockId`'s default block-id mint is random
 * (`crypto.getRandomValues`). If attempt 1 writes the citation sidecar below
 * and is then interrupted before `vault.write` runs, a retry re-inserts the
 * card from scratch and — with the default mint — would derive a SECOND,
 * different block id, orphaning attempt 1's citation record exactly the way
 * `materialize-mcq.ts`'s own "retry-orphan fix" section describes for MCQ.
 * The fix is identical in shape: `deriveCardBlockId` below hashes exactly
 * what a retry of the SAME draft always resupplies identically — `draftId`
 * (folded in first, so two distinct drafts with identical front/back text
 * still diverge — the same argument `materialize-mcq.ts`'s own
 * `deriveInstrumentId` makes for `mcq-` ids), `sourcePath`, `front`, `back`
 * — through `hashText` (`olea-core`, the same SHA-256-hex primitive the
 * stale-input guard below and `materialize-mcq.ts`'s own derivation both
 * already use), mapped into `stampQaCardBlockId`'s own block-id alphabet
 * (`[a-z0-9]`) via `generateBlockId`. A retry against the same unchanged
 * note re-derives the SAME block id, hence the same `provisionalInstrumentId`
 * result, hence the same citation-sidecar path — attempt 1's write is found
 * and left alone (see the guarded `vault.exists` check below), not
 * re-thrown-into.
 *
 * ## The `[ol-0r92.87]` stale-input guard and the `[D-181]` citation sidecar
 *
 * The stale-input guard is reproduced verbatim from `materialize-mcq.ts` —
 * same `StaleSourceRevisionError` class (imported from that module, not
 * redefined, so `accept.ts`'s single `catch` clause keeps working for
 * either kind without change), same "refuse before anything is written"
 * ordering. There is no distractor-provenance sidecar here — cards have no
 * distractors (`[D-220]` is MCQ-only).
 *
 * **The citation sidecar is now ALWAYS written for a generated card
 * (`ol-v7r5.68`, Class B) — never skipped, even when `input.sourceCitation`
 * is `undefined`.** Before this bead, an absent `sourceCitation` meant no
 * sidecar at all, which made a generated card materialized with no citation
 * byte-for-byte indistinguishable from a hand-authored one to any reader of
 * `.olea/citations/` — including `citation-revision-wiring.ts`'s
 * `isTrackedForRevision`, whose `[D-366]` exemption is decided by exactly
 * that signal (`sourceProvenance` absent ⇒ "self-contained, treat as
 * learner-authored"). `pipeline.ts`'s own doc on `sourceCitation` settles
 * whether a GENERATED card can legitimately have none: the field is
 * `undefined` "only if no unit actually matches, which SHOULD NOT HAPPEN
 * given how `notePaths`/`sourcePaths` were built from `units`" — i.e. a
 * defensive guard against a corpus state the pipeline does not expect,
 * never a designed, legitimate outcome. Every card this pipeline caches was
 * grounded against retrieved material before the generative call ever ran
 * (`draft-cards.ts`'s own "refused retrieval never reaches the generative
 * transport" load-bearing line) — so a real, generated card always has a
 * real passage to cite; `undefined` reaching this far is the pipeline's
 * defensive fallback firing, not a legitimate "no source" fact.
 *
 * So: when `input.sourceCitation` is supplied, it is written verbatim, same
 * as before. When it is `undefined`, this now writes a SELF-REFERENTIAL
 * citation — `{ sourcePath: input.sourcePath }`, the card's own note — never
 * fabricating a `page`/`section` it does not have. This is still true and
 * never invented: the card's material, whatever it is, is at minimum
 * located in its own note, which is exactly what a self-referential citation
 * asserts and nothing more. The practical effect is narrow and precise:
 * `citedPassagePath` (`citation-revision-wiring.ts`) reads `sourcePath ===
 * notePath` as "no separate dependency" either way, so `[D-366]`'s tracking
 * decision for THIS card is unchanged by this write — what changes is that
 * `readInstrumentCitation` no longer returns `undefined` for a generated
 * card, so a future reader that needs "is this instrument known-generated"
 * (as distinct from "does its citation name a separate note") now has a real
 * signal to read instead of an indistinguishable absence. Both remain exempt
 * from `[D-366]` tracking under the current rule; only the sidecar's own
 * presence changes for a new generated card. **Existing sidecars are never
 * rewritten** — this only changes what a NEW `materializeAcceptedCardDraft`
 * call persists; write-once (`citation-store.ts`'s own discipline) already
 * forbids touching one that exists.
 *
 * ## `[D-133]`-style succession, restated for a card's own limits
 *
 * `[D-366]`'s ruling widened passage-change suspension to Q&A/cloze, and
 * `revision-job-runner.ts` now drafts a same-kind `'qa'` successor for a
 * `'qa'` predecessor (see that file's module doc). This module accepts
 * `input.predecessorInstrumentId` the same way `materialize-mcq.ts` does,
 * and — after the card is written — appends the SAME `succession`
 * review-log record (`buildSuccessionEvent`/`appendSuccessionRecord`,
 * `olea-core`, reused unmodified) naming both ids: the link between a Q&A
 * predecessor and its successor is real in the review log the moment this
 * runs, exactly as it is for MCQ.
 *
 * **What this module does NOT do, and cannot, within its own `owns`: stamp
 * an in-block `predecessor:` field onto the successor card.** MCQ's block is
 * Olea's own fenced-code format (`olea-mcq`), free to carry an arbitrary
 * machine field once `mcq-format.ts` recognises it. A Q&A card's format is
 * NOT Olea's own — `card-format.ts`'s own module doc: it targets the
 * `st3v3nmw/obsidian-spaced-repetition` plugin's plain-text dialect (C5.3,
 * "SR-plugin-readable") so her cards stay readable and editable by that
 * plugin too. There is no metadata-field mechanism in that format at all —
 * adding a `predecessor: <id>` line to a card would either corrupt the
 * card's own front/back text or require inventing a NEW field convention
 * for a format designed to match an external plugin's defaults, which is a
 * card-format decision (touching `packages/core/src/instrument/
 * card-format.ts`, outside this bead's `owns`, and arguably Class C — a
 * persisted-format change with SR-plugin-compatibility consequences,
 * C5.3). This module reports the gap rather than closes it: the successor
 * link lives in the review log and the cache's `predecessorInstrumentId`
 * today, not in the card's own bytes — see this bead's hand-back notes for
 * the proposed decision.
 *
 * ## The demand record (`[D-437]`, `ol-egov.141.89.2.26`, demand-carriage design section 4.4)
 *
 * The same section `materialize-mcq.ts`'s module doc states, for a card: when `input.demand` is
 * supplied, the draft's demand is judged by `olea-core`'s `judgeDraftedDemand` (via
 * `demand-target.ts`) and, only for a demand the request asked, the server acknowledged and the
 * card's own declaration agrees with, ONE target record is written under
 * `.olea/instrument-targets/`, keyed by the provisional instrument id computed below and bound to
 * the card as inserted (`questionBindingOf`: front and back as parsed). Written beside the citation
 * sidecar, before the note write, write-once and guarded by `vault.exists` so a retry leaves it
 * untouched; never in her note. Intent, not delivery: the basis is the literal `authoring-intent`,
 * and a card reads `free-recall` (no answer options), reported on the result and never stored. An
 * unacknowledged demand or a mismatching declaration writes no record and materialises the card
 * unspecified; a draft with no demand writes nothing and adds no `demand` member to the result.
 * **One of the two production callers of the target-record writer T7
 * (`target-store-callers.spec.ts`) allows**; the other is `materialize-mcq.ts`.
 *
 * ## The drafted-for record (`[D-558]`, `ol-egov.141.89.9.99`)
 *
 * The same section `materialize-mcq.ts`'s module doc states, for a card: when
 * `input.draftedForConceptKey` is supplied and the note is one of Olea's home notes, the note's
 * `olea-drafted-for` map gains one line naming the card's block id and that concept
 * (`home-note.ts`'s `recordDraftedForConcept`), in the same write that inserts the card. A note
 * she wrote is never given it (INV-6), and the block id is derived exactly as before.
 */

import {
  appendSuccessionRecord,
  applyDocumentEdits,
  buildSuccessionEvent,
  citationStorePath,
  type DocumentEdit,
  hashText,
  type InstrumentCitation,
  instrumentTargetStorePath,
  MULTI_LINE_SEPARATOR,
  OLEA_UID_KEY,
  parseCards,
  parseDocument,
  parseFrontmatter,
  provisionalInstrumentId,
  readScalar,
  stampQaCardBlockId,
  type VaultPath,
  type VaultSource,
  writeInstrumentCitation,
  writeInstrumentTarget,
} from 'olea-core';
import { isoWithLocalOffset } from '../review/ports.js';
import {
  type MaterializeDemandInput,
  type MaterializedDemand,
  planInstrumentDemand,
} from './demand-target.js';
import { recordDraftedForConcept, sourceRevisionMatches } from './home-note.js';
import type { InputNote } from './input-notes.js';
import {
  acceptedCitation,
  assertCitedSourceUnchanged,
  assertInputNotesUnchanged,
  StaleSourceRevisionError,
} from './materialize-mcq.js';
import { assertNoteTarget } from './note-target.js';
import type { DraftCardContent } from './types.js';

export { StaleSourceRevisionError };

export interface MaterializeAcceptedCardDraftInput {
  readonly sourcePath: VaultPath;
  readonly card: DraftCardContent;
  /**
   * `DraftRecord.draftId` — see the module doc's "THE RETRY-ORPHAN ARGUMENT"
   * section. `undefined` only for a caller with no draft identity, which
   * falls back to a hash with no draft component (matching
   * `materialize-mcq.ts`'s identical `undefined` fallback for the same
   * reason).
   */
  readonly draftId?: string;
  /**
   * `[D-181]`/`ol-2zfj.52`: the passage this draft was generated from — see
   * `materialize-mcq.ts`'s `MaterializeAcceptedDraftInput.sourceCitation`
   * for the identical field. **`undefined` no longer skips the sidecar
   * write** (`ol-v7r5.68`, Class B) — see the module doc's own section: a
   * self-referential citation (`sourcePath` = this card's own note) is
   * written instead, since a generated card reaching this function with no
   * citation is the pipeline's defensive fallback, never a legitimate
   * "no source" case.
   */
  readonly sourceCitation?: InstrumentCitation;
  /**
   * `ol-0r92.87`'s stale-input guard — see `materialize-mcq.ts`'s identical
   * field. `undefined` skips the check entirely.
   */
  readonly expectedSourceContentHash?: string;
  /** `[D-628]`: see `MaterializeAcceptedDraftInput.inputNotes` (`materialize-mcq.ts`) — the same guard and the same write. */
  readonly inputNotes?: readonly InputNote[];
  /**
   * `[D-366]`: the id of the instrument this successor supersedes, when this
   * draft was materializing a Q&A revision's successor rather than an
   * ordinary new card (`revision-job-runner.ts`'s `'qa'` branch — see that
   * file's module doc). `undefined` for every ordinary F3.3 sweep draft.
   * See the module doc's "`[D-133]`-style succession" section for exactly
   * what this does and does not do: the succession review-log record is
   * appended, but no in-block `predecessor:` field is stamped (no format
   * mechanism exists for one — a card is not Olea's own block format).
   */
  readonly predecessorInstrumentId?: string;
  /**
   * `[D-437]` (`ol-egov.141.89.2.26`): the demand this draft's request carried and the response
   * returned, with the generator stamp — see `materialize-mcq.ts`'s identical field and this
   * module's own section. `undefined` writes no record and adds no `demand` member to the result.
   */
  readonly demand?: MaterializeDemandInput;
  /**
   * `[D-558]` (`ol-egov.141.89.9.99`): the key of the concept this draft was drafted for — see
   * `materialize-mcq.ts`'s identical field. `undefined` records nothing.
   */
  readonly draftedForConceptKey?: string;
}

export interface MaterializeAcceptedCardDraftResult {
  readonly instrumentId: string;
  /** Present only when `input.demand` was supplied: what became of the demand — see `MaterializedDemand`. */
  readonly demand?: MaterializedDemand;
}

/**
 * Only consulted when `predecessorInstrumentId` is supplied — mirrors
 * `materialize-mcq.ts`'s `MaterializeAcceptedDraftDeps` exactly, restated
 * here rather than imported since that module has no shared deps type to
 * import (each materializer owns its own deps shape).
 */
export interface MaterializeAcceptedCardDraftDeps {
  readonly deviceId?: string;
  /** Injectable clock for the succession event's timestamp; defaults to the real one. */
  readonly now?: () => Date;
  /** Injectable for deterministic tests; defaults to `crypto.randomUUID()`, same as `appendSuccessionRecord` itself. */
  readonly generateEventId?: () => string;
  /**
   * `ol-zjke.2` (decision sheet v87 row 4): called with the derived instrument id before anything of
   * the card is written (the citation sidecar, the target record, the note), so a held draft's hold
   * lands on the instrument first (`accept.ts`). A throw propagates and nothing is written.
   */
  readonly beforeWrite?: (instrumentId: string) => Promise<void>;
}

/** `enumerate.ts`'s private `uidOf`, reproduced from only public `olea-core` exports — see the module doc's "THE IDENTITY DERIVATION" section, step 1. */
function noteUidOf(source: string): string | null {
  const first = parseDocument(source).blocks[0];
  if (first?.kind !== 'frontmatter') return null;
  const uid = readScalar(parseFrontmatter(first.inner), OLEA_UID_KEY).scalar;
  return uid === '' ? null : uid;
}

const CARD_BLOCK_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/**
 * Deterministic, not `stampQaCardBlockId`'s default random mint — see the
 * module doc's "THE RETRY-ORPHAN ARGUMENT" section. Maps `hashText`'s hex
 * digest into `stampQaCardBlockId`'s own alphabet two hex characters (one
 * byte) at a time, six characters total — the same length
 * `defaultGenerateBlockId` (`card-format.ts`) produces, so a derived id is
 * indistinguishable in shape from a hand-authored one.
 */
async function deriveCardBlockId(input: {
  readonly draftId: string | undefined;
  readonly sourcePath: string;
  readonly card: DraftCardContent;
}): Promise<string> {
  const canonical = JSON.stringify({
    draftId: input.draftId ?? null,
    sourcePath: input.sourcePath,
    front: input.card.front,
    back: input.card.back,
  });
  const digest = await hashText(canonical);
  let id = '';
  for (let i = 0; i < 6; i++) {
    const byte = Number.parseInt(digest.slice(i * 2, i * 2 + 2), 16);
    id += CARD_BLOCK_ID_ALPHABET[byte % CARD_BLOCK_ID_ALPHABET.length];
  }
  return id;
}

export async function materializeAcceptedCardDraft(
  vault: VaultSource,
  input: MaterializeAcceptedCardDraftInput,
  deps: MaterializeAcceptedCardDraftDeps = {},
): Promise<MaterializeAcceptedCardDraftResult> {
  // Before the first read: this function writes the file back as text (INV-2, INV-6).
  assertNoteTarget(input.sourcePath, 'materializeAcceptedCardDraft');
  const source = await vault.read(input.sourcePath);

  // `ol-0r92.87`'s stale-input guard — see the module doc. Checked before
  // anything else so a mismatch never reaches the insert or `vault.write`.
  if (input.expectedSourceContentHash !== undefined) {
    if (!(await sourceRevisionMatches(source, input.expectedSourceContentHash))) {
      throw new StaleSourceRevisionError(
        `materializeAcceptedCardDraft: ${input.sourcePath} changed since this draft was cached — refusing to accept against content that was never reviewed (F3.3)`,
      );
    }
  }

  await assertCitedSourceUnchanged(
    vault,
    input.sourceCitation,
    input.sourcePath,
    'materializeAcceptedCardDraft',
  );
  await assertInputNotesUnchanged(
    vault,
    input.sourceCitation,
    input.inputNotes,
    'materializeAcceptedCardDraft',
  );

  if (input.card.front.trim() === '' || input.card.back.trim() === '') {
    throw new Error('materializeAcceptedCardDraft: a card needs both a front and a back');
  }

  // `[D-366]`: the succession record cannot be filed without a deviceId
  // (the review-log's C5.2 daily-file path is keyed on it, same as every
  // other append) — checked before anything is written, mirroring
  // `materialize-mcq.ts`'s identical guard for the identical reason.
  if (input.predecessorInstrumentId !== undefined && deps.deviceId === undefined) {
    throw new Error(
      'materializeAcceptedCardDraft: deps.deviceId is required when predecessorInstrumentId is supplied (the succession record needs it for its C5.2 daily-file path)',
    );
  }

  const doc = parseDocument(source);
  // "Top of the note" skips a leading frontmatter block — see the module
  // doc's "Where it writes" section (the same `ol-p3t07b` fact
  // `materialize-mcq.ts` states for MCQ).
  const firstBlock = doc.blocks[0];
  const afterBlockIndex = firstBlock?.kind === 'frontmatter' ? 0 : -1;
  const anchor = afterBlockIndex === -1 ? null : (doc.blocks[afterBlockIndex] ?? null);
  // Same terminator rule `insertMcqBlock` (`mcq-format.ts`) uses for the
  // identical unanchored, top-of-note insertion — the note's own dominant
  // line ending, not any one block's.
  const terminator = source.includes('\r\n') ? '\r\n' : '\n';

  const cardText = `${input.card.front.trim()}${terminator}${MULTI_LINE_SEPARATOR}${terminator}${input.card.back.trim()}${terminator}`;

  const next = afterBlockIndex === -1 ? doc.blocks[0] : doc.blocks[afterBlockIndex + 1];
  const followsBlank = next?.kind === 'blank';
  const insertAt = anchor === null ? 0 : followsBlank && next ? next.end : anchor.end;
  const endsWithNewline = insertAt === 0 || source.slice(0, insertAt).endsWith('\n');
  const lead =
    insertAt === 0
      ? ''
      : endsWithNewline
        ? followsBlank
          ? ''
          : terminator
        : `${terminator}${terminator}`;
  const trail = insertAt < source.length ? terminator : '';
  const text = `${lead}${cardText}${trail}`;

  const edits: DocumentEdit[] = [{ kind: 'insert', at: insertAt, text }];
  const inserted = applyDocumentEdits(doc, edits);
  const insertedSpan = inserted.spans[0];
  if (!insertedSpan) {
    throw new Error('materializeAcceptedCardDraft: internal error, missing inserted span');
  }

  const found = parseCards(inserted.content).find(
    (c) => c.span.start >= insertedSpan.start && c.span.end <= insertedSpan.end && c.type === 'qa',
  );
  if (found === undefined) {
    throw new Error(
      'materializeAcceptedCardDraft: could not locate the freshly-inserted Q&A card after insertion',
    );
  }

  // Deterministic — see the module doc's "THE RETRY-ORPHAN ARGUMENT" section.
  const derivedBlockId = await deriveCardBlockId({
    draftId: input.draftId,
    sourcePath: input.sourcePath,
    card: input.card,
  });
  const stamped = stampQaCardBlockId(inserted.content, found.span, {
    generateBlockId: () => derivedBlockId,
  });

  // `[D-181]`: the sidecar, never text written into her notes — see
  // `materialize-mcq.ts`'s identical section, and this module's own doc's
  // "citation sidecar is now ALWAYS written" section for why a generated
  // card's `undefined` `sourceCitation` (`ol-v7r5.68`, Class B) now falls
  // back to a self-referential one rather than skipping the write. Guarded
  // by `vault.exists` either way, so a retry that reached this write on a
  // prior attempt does not re-throw into it.
  const noteUid = noteUidOf(source);
  // `[D-353]`'s identity derivation — see the module doc's "THE IDENTITY
  // DERIVATION" section: the SAME exported `provisionalInstrumentId` a later
  // vault walk (`enumerate.ts`) calls, with the SAME inputs it would compute
  // — never a hand-rolled format.
  const instrumentId = provisionalInstrumentId({
    noteUid,
    notePath: input.sourcePath,
    blockId: stamped.blockId,
    heading: null,
    ordinal: 1,
    explicitId: null,
    instrumentType: 'qa',
  });
  // `ol-zjke.2`: before the first write below.
  await deps.beforeWrite?.(instrumentId);

  // `ol-v7r5.68`, Class B (see the module doc): never `undefined` any more.
  // A real generated card always has SOME source it can honestly name — at
  // minimum its own note — and `page`/`section` are never guessed, only
  // omitted, exactly as `writeInstrumentCitation`'s own field-by-field
  // "absent means unavailable" convention already requires.
  const proposedCitation: InstrumentCitation = input.sourceCitation ?? {
    sourcePath: input.sourcePath,
  };
  if (!(await vault.exists(citationStorePath(instrumentId)))) {
    // `[D-446]` option (a): see `materialize-mcq.ts`'s identical call.
    // `[D-626]`/`[D-628]`: see `materialize-mcq.ts`'s identical write.
    const citation = await acceptedCitation(
      vault,
      proposedCitation,
      input.sourcePath,
      input.inputNotes,
    );
    await writeInstrumentCitation(vault, instrumentId, citation, input.inputNotes);
  }

  // `[D-437]`: judge the draft's demand and, for one the request asked, the server acknowledged and
  // the card's own declaration agrees with, write the ONE target record, keyed by the id above and
  // bound to the card as inserted (front and back as parsed) — see the module doc's own section.
  // Guarded by `vault.exists`, so a retry that an interrupted attempt already reached leaves the
  // record untouched, like the citation sidecar just above.
  if (found.type !== 'qa') {
    throw new Error('materializeAcceptedCardDraft: the inserted card did not parse as a Q&A card');
  }
  const demandPlan =
    input.demand === undefined
      ? undefined
      : await planInstrumentDemand({
          instrumentId,
          block: found,
          demand: input.demand,
          now: deps.now ?? (() => new Date()),
        });
  if (demandPlan?.target !== undefined) {
    if (!(await vault.exists(instrumentTargetStorePath(instrumentId)))) {
      await writeInstrumentTarget(vault, demandPlan.target);
    }
  }

  // `[D-558]`: the drafted-for record, in the same write — see the module doc's own section.
  await vault.write(
    input.sourcePath,
    recordDraftedForConcept(stamped.content, stamped.blockId, input.draftedForConceptKey),
  );

  if (input.predecessorInstrumentId !== undefined) {
    // `[D-366]`: the succession event, reused unmodified from `olea-core` —
    // see the module doc's "`[D-133]`-style succession" section for exactly
    // what this does and does not link. `deps.deviceId` is already checked
    // non-`undefined` above.
    const now = deps.now ?? (() => new Date());
    const event = buildSuccessionEvent(input.predecessorInstrumentId, instrumentId, {
      now: () => now().getTime(),
    });
    await appendSuccessionRecord(
      vault,
      {
        timestamp: isoWithLocalOffset(new Date(event.at)),
        predecessorInstrumentId: event.predecessorInstrumentId,
        successorInstrumentId: event.successorInstrumentId,
      },
      {
        deviceId: deps.deviceId as string,
        ...(deps.generateEventId ? { generateEventId: deps.generateEventId } : {}),
      },
    );
  }

  return demandPlan === undefined ? { instrumentId } : { instrumentId, demand: demandPlan.demand };
}
