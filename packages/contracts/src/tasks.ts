/**
 * The task-id catalogue — a closed vocabulary, by design (C4.1–C4.3).
 *
 * "FROZEN (P3-T02, ... D-011)" used to stand here. That was a
 * lane-coordination device from when P3-T01/P3-T02 forked in parallel; those
 * lanes finished long ago, and D-011 governs the envelope's version discipline
 * in `worker.ts`, not this file's vocabulary (ol-jnt0). What actually keeps
 * this catalogue closed is the argument below, and it is a real, ongoing
 * design rule rather than a lane-era leftover.
 *
 * `worker.ts` fixes the *envelope*: how every call is versioned, stamped and
 * refused. This file fixes the *vocabulary*: which task ids exist at all.
 * They are separate rules because they fail differently — an envelope change
 * breaks every call at once, while a task-id change breaks exactly the feature
 * that owns it.
 *
 * **Why a closed catalogue rather than an open string.** A task id is the join
 * key between four things that live in four different places: the client call
 * site, the Worker's routing table, the versioned prompt directory (C4.3), and
 * the telemetry record that D-005 permits (task id is one of the few fields it
 * *does* permit, precisely because it carries no content). If the id is a free
 * string, those four drift silently — a typo becomes a 404 in production, and
 * a renamed prompt directory becomes an un-joinable gap in a semester of cost
 * data. Freezing the vocabulary makes all four provably the same set.
 *
 * **What is deliberately NOT here: slot routing.** Which model slot serves a
 * task is config, swappable without touching a call site (C4.6), and it lives
 * server-side in `olea-service/src/slots.ts`. Putting it in a client-visible
 * contract would create a second source of truth for a value designed to be
 * changed. The slot named in each comment below is documentation of intent,
 * not a binding.
 *
 * **Naming.** `<domain>.<verb>.v<N>` — three parts, always. The trailing
 * version is per *task*, not the contract version: a task whose payload shape
 * changes incompatibly gets `.v2` and both are served during the overlap,
 * which is a smaller and cheaper migration than bumping `CONTRACT_VERSION` for
 * every feature that evolves. `CONTRACT_VERSION` moves only when the envelope
 * moves.
 *
 * **Registration is still per-bead.** Appearing here means the id is reserved
 * and spelled correctly; it does NOT mean the Worker serves it yet. Each task's
 * request/response payload shape lands in the bead that owns the feature, so
 * the shape is designed against a real caller rather than guessed in advance.
 * `registeredTaskIds()` on the Worker is the truth about what is live; this is
 * the truth about what is spellable.
 */

import { z } from 'zod';

/**
 * Every task id v0.9 will ever route, keyed by the workload shape it belongs to
 * (cost model §1) and the contract clause that demands it.
 *
 * Derived from the functional scope's feature set rather than invented: each
 * entry below is a feature the contract already names, not a capability added
 * because it seemed useful. F2.14's extensibility rule applies — adding a
 * schedulable instrument type later must not require a new task id here.
 */
export const TASK_IDS = {
  /** W1 · Slot E — embed note/section text for retrieval (C2, C3). */
  RETRIEVAL_EMBED: 'retrieval.embed.v1',
  /** W3 · Slot G — section summaries (F3.2). */
  SECTIONS_SUMMARIZE: 'sections.summarize.v1',
  /**
   * W4 · Slot G — concepts read out of her material, corroborated (never
   * overridden) by her filing conventions (F1.4, C7.3, `[D-068]`, `[D-082]`).
   * The client-side stage is `packages/core/src/concept/read.ts`'s
   * `readConcepts`, reached through the `ConceptReaderPort` seam; this id is
   * that port's join key, added by EXT-7 (`ol-5nle`) per the reservation this
   * catalogue's own test carried since P3-T02.
   */
  CONCEPTS_EXTRACT: 'concepts.extract.v1',
  /**
   * W6 · Slot J — what kind of knowledge a concept is: `fact` / `category` /
   * `principle`, or explicitly `unclassified` (component register row 1.5,
   * `[KCT-1]` `ol-kxr6`, `[KCT-2]` `ol-fx1k`). A verdict over given material —
   * a concept plus its source passages — echoing `explain-back.judge.v1` and
   * `grounding.judge.v1`'s shape rather than `concepts.extract.v1`'s, the same
   * distinction `grounding.judge.v1`'s own comment draws: judging, not
   * generating. The client-side stage is
   * `packages/core/src/concept/knowledge-kind.ts`'s `classifyKnowledgeKind`,
   * reached through the `KnowledgeKindClassifierPort` seam; this id is that
   * port's join key, added by `[D-114]` / KCT-2 (`ol-fx1k`).
   */
  CONCEPTS_CLASSIFY: 'concepts.classify.v1',
  /** W3 · Slot G — Q&A and cloze card drafts, INV-6 accept step downstream (F3.3). */
  CARDS_GENERATE: 'cards.generate.v1',
  /** W3 · Slot G — MCQ generation incl. distractors (F3.10, amendment F2.14–F2.17). */
  QUIZ_GENERATE: 'quiz.generate.v1',
  /** W5 · Slot J — "explain why I got this wrong", mid-review, strict latency (F2.7, F2.10). */
  EXPLAIN_WHY_GENERATE: 'explain-why.generate.v1',
  /** W6 · Slot J — grade an explain-back attempt (F5, F4.6, R7). */
  EXPLAIN_BACK_JUDGE: 'explain-back.judge.v1',
  /**
   * W6 · Slot J — the SOLO depth verdict on a graded explain-back response
   * (`ol-95vv.2` [MAT-5], `[D-117]`, knowledge model R7/R9): five-level SOLO
   * taxonomy structure, never a numeric mastery estimate and never a second
   * scored concept (R9's structural rule). A separate task from
   * `explain-back.judge.v1` — that task verdicts correctness against a
   * reference answer; this one verdicts the STRUCTURE of an answer that
   * already exists, orthogonal to whether it is right. Payload/response
   * fixed by `olea-service/src/tasks/explainBackSolo.ts`; the client-side
   * caller is `packages/core/src/grading/explainBackSolo.ts`'s `gradeSolo`,
   * fed by `../mastery/gradingInputContract.ts`'s `buildGradingSourceMaterial`
   * (`[D-083]`).
   */
  EXPLAIN_BACK_SOLO: 'explain-back.solo.v1',
  /** W7 · Slot O — the exam oracle's yield ranking (F4.2–F4.4). */
  ORACLE_RANK: 'oracle.rank.v1',
  /**
   * W1 · Slot R — cross-encoder rerank of the hybrid retrieval candidate set;
   * scores (query, chunk) pairs together rather than comparing independent
   * embeddings (C2.5's "reranked", Run 13 Ruling 1).
   */
  RETRIEVAL_RERANK: 'retrieval.rerank.v1',
  /**
   * W6 · Slot J — the explicit support check: given the query and the
   * assembled context, does that context actually support answering it
   * (C4.7's grounding-refusal path; Run 13 Ruling 1). Echoes
   * `explain-back.judge.v1`'s shape because it is the same kind of act — a
   * verdict over material that already exists, not a generation.
   */
  GROUNDING_JUDGE: 'grounding.judge.v1',
  /**
   * W6 · Slot J — the structured grounding judge (`[D-476]`, `ol-egov.141.89.1.85`):
   * reserved id only. The model lists the dependencies a request needs and how
   * each is supported; the Worker's code combines them into the accept or refuse
   * decision. Development evidence only; no client caller exists or is implied.
   */
  GROUNDING_JUDGE_V2: 'grounding.judge.v2',
  /**
   * W4 · Slot G — the corpus-level relation verdict: given a candidate pair
   * of concepts and BOTH endpoints' introducing-passage text, does the
   * material support `prerequisite` or `contrasts-with` between them
   * (`[D-082]`, component register row 1.2a, `[EXT-5]` `ol-2zfj.7`)? Sits
   * beside `concepts.extract.v1` and `concepts.classify.v1` in the same
   * family — extract proposes within-document relations, classify types a
   * concept, this task verdicts corpus-level candidates — rather than a
   * bare-noun `relations.verdict.v1`, which no existing id shape uses
   * (`[D-118]`). Payload/response fixed by
   * `packages/core/src/concept/corpus-relations/verdict.ts`'s
   * `CorpusVerdictRequest`/`CorpusVerdictResponse`: a batch of candidates,
   * each carrying both endpoints' names and introducing-passage TEXT; a
   * verdict per candidate, or silence for abstention. The client-side stage
   * is that same module's `CorpusRelationVerdictPort` seam, wired to this id
   * by `[EXT-11]` (`ol-kw4a`), added by `[D-118]`.
   */
  CONCEPTS_RELATIONS: 'concepts.relations.v1',
  /**
   * W6 · Slot J — register row 1.4's paid second stage of the two-stage
   * materiality trigger (`TRG-1`, `ol-tqy3`): given a changed file's
   * previous and current text, does the change say anything new about the
   * concepts it touches? A verdict over material already given, not a
   * generation — grouped with W6 alongside `concepts.classify.v1` and
   * `grounding.judge.v1` for the same reason those two are, and echoing
   * their shape rather than `concepts.extract.v1`'s. The free first stage
   * (hash/debounce/minimum-edit-size gates) runs entirely client-side at
   * `packages/plugin/src/ingestion/materiality/trigger.ts`'s
   * `evaluateMaterialityGate` and never reaches this task; the seam this id
   * joins to is that same directory's `MaterialityJudge` port
   * (`ingestion/materiality/types.ts`). Payload/response fixed by
   * `olea-service/src/tasks/materialityJudge.ts`'s
   * `MaterialityJudgeRequest`/`MaterialityJudgeResponse`. Reserved by
   * `ol-2zfj.18`, closing the D-072 gap `ol-2zfj.15` left named (the task
   * was built and tested service-side with no catalogue entry to route
   * through).
   */
  MATERIALITY_JUDGE: 'materiality.judge.v1',
  /**
   * W6 · Slot J — `[D-625]` / `ol-zjke` (Class B, additive within the current contract version):
   * the judgement behind the slide-correction route. Given the transcript part holding a sentence
   * that core's slide-correction cue flagged, and the instruments of the lecture's linked deck,
   * does the lecturer correct what a slide says, and which instruments rest on the corrected claim?
   * Same slot as `materiality.judge.v1` for the same reason: a judgement over passages already
   * supplied, no generation. The Worker's `src/tasks/slideCorrectionJudge.ts` owns the request and
   * response schemas (as `materialityJudge.ts` does for its id); there is no client-side zod
   * schema here.
   *
   * - request: `{ correction: { passage: string (min 1), sentence: { start: int >= 0,
   *   end: int > start } }, candidates: [{ slidePassage: string (min 1), item: string (min 1) }]
   *   (max 24) }`. The transcript part holding a sentence the cue flagged, with that sentence's
   *   offsets; and the instruments of the lecture's linked deck, each as the slide passage it
   *   cites and its own prompt-and-answer text. Transient, never persisted (D-005); no path, id or
   *   name travels.
   * - response: `{ attributableToLecturer: boolean, clear: boolean, candidates: [{ index: int
   *   (0-based into the request's candidates), restsOnCorrectedClaim: 'yes' | 'no' | 'unclear' }] }`.
   * - an empty passage or no candidate is answered without a model call as not a correction
   *   (INV-5).
   */
  SLIDE_CORRECTION_JUDGE: 'slide-correction.judge.v1',
  /**
   * W6 · Slot J — F2.23's item check (additive within the current contract version): does one
   * practice question, its options and its keyed answer stand up against the passage it cites?
   * Transient, never persisted (D-005). No client caller yet.
   */
  ITEM_VALIDATION_JUDGE: 'item-validation.judge.v1',
  /**
   * W4 · Slot G — examiner-declared scope (Outcome) extraction and a past
   * paper's own structure (sections, item counts, marks, question forms),
   * one task id for both of component register row 1.1b's named outputs
   * (F4.1), discriminated by a `documentKind` request field rather than
   * split into two ids — the two outputs share one prompt, one grounding
   * discipline, and one anti-confabulation pass, and the register names them
   * as one component's two outputs, not two. Sits beside
   * `concepts.extract.v1` above in the same family: both propose entities
   * read out of her material with a required grounding contract, rather
   * than judging something that already exists. Payload/response fixed by
   * `olea-service/src/tasks/outcomesExtract.ts`'s `outcomesExtractRequest` /
   * `outcomesExtractResponse`; the paper-structure half feeds the practice-
   * paper generator (F4.11, `[D-252]`). Added by `[D-254]` (`ol-2jod.21`),
   * closing the reservation `ol-4s30` [EXT-13] left named — the client-side
   * reading stage and its production caller are still owed, and the
   * plugin's own automatic trigger is gated separately, on a five-course
   * measured run, by `[EXT-14]` (`ol-2zfj.126`).
   */
  OUTCOMES_EXTRACT: 'outcomes.extract.v1',
  /**
   * W6 · Slot J — the examiner-scope alignment decision: given one batch of
   * records read out of a registered document (objectives declarations,
   * past-paper question parts inside their question groups, or an assessment's
   * stated-scope entries) and one batch of a course's concepts, which listed
   * concepts does each record attest (`[D-431]`, ruled 2026-09-29 on decision-sheet
   * row 18; `olea-service`'s `docs/dev/intelligence-build/scp.md` sections S.3,
   * S.4 and S.14, cited by path, private repo). A verdict over material already
   * given — a record plus a closed concept list — not a generation, so it is
   * grouped with W6 alongside `concepts.classify.v1` and `grounding.judge.v1`.
   *
   * **Stateless.** The Worker takes the batch as transient context, decides,
   * and forgets: aggregation into an aligned / pending / cannot-tell /
   * not-aligned result, the omission ledger and any stored result are client
   * code (`[D-429]`, `[D-069]`), never this task. An answer names a batch id
   * and the coverage digest it was given and the Worker refuses one that
   * echoes either differently. Payload/response fixed by
   * `olea-service/src/tasks/outcomesAlign.ts`'s `outcomesAlignRequest` /
   * `outcomesAlignResponse`. A named production caller is the wire stage
   * (`ol-egov.141.89.7.5`); this id is that stage's join key.
   */
  OUTCOMES_ALIGN: 'outcomes.align.v1',
  /**
   * W6 · Slot J — the demand of one past-paper question part, read in its full
   * context (`[D-431]`, `[D-262]`'s five-word vocabulary, `olea-service`'s
   * `docs/dev/intelligence-build/scp.md` section 2.3): the part's own
   * instruction, its section's instruction, its group's stem and stimulus
   * status and the parts it depends on — never an instruction verb alone. The
   * verdict is one of the five demands, a compound of two in the order the part
   * asks them, `unsupported` (an operation outside the vocabulary, its command
   * word kept verbatim and never coerced into a demand), or cannot-tell with a
   * reason; an unavailable call is operational and is never a verdict. A
   * verdict over material already given, so grouped with W6 for the same reason
   * as `outcomes.align.v1` above. The vocabulary is unchanged: a sixth demand is
   * a separate decision. Payload/response fixed by
   * `olea-service/src/tasks/demandClassify.ts`'s `demandClassifyRequest` /
   * `demandClassifyResponse`; the verdict is stored per part beside the
   * structure reading by the client (`[D-429]`). A named production caller is
   * the wire stage (`ol-egov.141.89.7.5`).
   */
  DEMAND_CLASSIFY: 'demand.classify.v1',
  /**
   * Slot A — audio transcription for F5.1's spoken explain-back input
   * (`ol-p4t01`, `[D-007]`). Carries no W-number the way W1–W7 do: the cost
   * model doc's own Slot A entry
   * (`docs/Olea_ai_workload_and_cost_model.md` §2, `olea-service` repo) gives
   * it none either, because voice is an input *method* for F5's existing
   * flow, not a new generative workload.
   *
   * **Voice is an input method, not a new grading path.** This task turns
   * spoken audio into text; the transcript is handed to
   * `explain-back.judge.v1` / `explain-back.solo.v1` exactly as typed input
   * would be — it produces no verdict of its own. Payload/response fixed by
   * `olea-service/src/tasks/audioTranscribe.ts`
   * (`@cf/openai/whisper-large-v3-turbo`, per that repo's `src/slots.ts` Slot
   * A pin). The client-side port is `packages/core/src/transcription/`'s
   * `TranscriptionCaller`, feeding `GradeExplainBackInput.studentAnswer`
   * (`gradingPipeline.ts`) — no new grading input shape.
   *
   * **Routed and priced** (`ol-3ux7.29`): `whisper-large-v3-turbo` carries a
   * `NEURON_PRICING` row (46.63 neurons/audio-minute,
   * `olea-service/src/harness/neurons.ts`), and the service-side dispatch
   * (`olea-service/src/audioDispatch.ts`) is wired into `POST /v1/task`
   * (`olea-service/src/index.ts:381-392`). What `ol-91sr`'s standing
   * "measure before pinning" rule still has open here is narrower than
   * pricing: the output ceiling in `olea-service/src/modelCeilings.ts` stays
   * `unmeasured`, because the live probe
   * (`olea-service/scripts/harness/measure-audio-ceiling.mjs`) needs a
   * deployed target carrying this route before it can make its first real
   * call.
   */
  AUDIO_TRANSCRIBE: 'audio.transcribe.v1',
  /**
   * W2 · Slot V — perception: OCR/vision over a digitally-generated page
   * image (slide pages, screenshots, diagrams), component register row 1.6,
   * cost model §2 Slot V. Absent from this catalogue since the freeze as a
   * DELIBERATE omission (`ol-visiontaskid`), then twice measured
   * (`ol-6e11`, `ol-3ux7.12`) and deferred with a named revisit (`[D-141]` /
   * `ol-5ggh`). **Minted by `[D-141]`'s own revisit condition firing:**
   * `[D-153]` (`ol-egov.53`) ruled MINT once both measurement halves closed,
   * on the corrected ~10.7% boilerplate-adjusted visual-need figure.
   *
   * **Reserved and routed, not yet functional — echoes the reserve-then-route
   * shape `audio.transcribe.v1` once had (`ol-p4t01`), since completed by
   * `ol-3ux7.29`. Built by `ol-3ux7.33`.** Unlike that task, this one IS a
   * standard chat-completion
   * `TaskDefinition` (`olea-service/src/tasks/registry.ts`) — Slot V's
   * pinned model (`@cf/meta/llama-4-scout-17b-16e-instruct`) is reached
   * through the same call shape every Slot G/J/O task uses, so no new port
   * or dispatch table was needed the way Whisper's bespoke call shape
   * required one. Payload/response fixed by
   * `olea-service/src/tasks/visionExtract.ts`, which also records — loudly,
   * in its own module doc — that image bytes are NOT forwarded to the model
   * by this build (`WorkersAiClient.run` sends only text messages) and that
   * `grounding`/`groundResponse` are deliberately `null` as a FLAGGED
   * DEFERRAL, not a judgement that this task is exempt from INV-5. Real
   * OCR/vision behaviour — actually reading a page image, grounding the
   * extracted text against it, and a real `GroundingContract` for the
   * confabulation risk this task genuinely carries — is the consuming
   * feature's job (DF-21's `vision-page` job /
   * `packages/core/src/ingestion/extraction-runner.ts`'s `visionRunner`
   * seam in this repo), which designs the real request/response shape
   * against that caller rather than having it guessed here. This
   * reservation exists so `ol-91sr`'s standing "measure the output ceiling
   * before treating a pin as complete" rule has something to probe
   * (`ol-3ux7.31`) — the same reason `retrieval.rerank.v1` and
   * `retrieval.embed.v1` were once reserved ahead of their own completion.
   */
  VISION_EXTRACT: 'vision.extract.v1',
  /**
   * `[D-325]`'s reading shape (`ol-egov.141.89.8.7`, `olea-service`'s
   * `docs/dev/intelligence-build/per.md` §7 decision 2; acceptance carried
   * onto `ol-2zfj.156`), served beside `v1` above under this file's own
   * naming rule (module doc, `:33-38`): `v1` has a live production consumer
   * (`packages/plugin/src/ingestion/vision-page-runner.ts`, composed from
   * `main.ts`), and an incompatible response shape gets a new id rather than
   * breaking that consumer silently at the next deploy.
   *
   * **What changes from `v1`.** A page's own transcribed text is kept
   * separate from the model's own description of a figure
   * (`figureDescription`) — the two are never mixed, and a figure
   * description is never citable as her source's own words. `v1`'s two-way
   * `readable`/`unreadableReason` shape becomes three named outcomes:
   * `complete`, `partial` (names what portion it covered), or `unreadable`
   * (one of the same three closed reasons `v1` uses). A service outage is
   * never a value this schema can express — `unavailable` is operational,
   * surfaced the way every other task's transport/parse failure already is,
   * and retried rather than treated as a judgement about the page (see
   * `olea-service/src/tasks/visionExtract.ts`'s
   * `VISION_UNAVAILABLE_IS_NOT_AN_OUTCOME`). That file's own module doc also
   * records `[D-325]`'s figure-only-page reclassification: a page with no
   * text but a describable figure is `complete`, not `unreadable`.
   *
   * Payload/response fixed by `olea-service/src/tasks/visionExtract.ts`'s
   * `visionExtractV2Task`; re-vendored here and given a registry row by
   * `ol-egov.141.89.8.18`, which also migrates the client runner named above
   * off `v1`'s shape onto this one.
   */
  VISION_EXTRACT_V2: 'vision.extract.v2',
  /**
   * Slot O — the whole-term governor OBSERVER for the `[D-157]` shadow
   * experiment (`ol-3ux7.5.13`, task built by `ol-itkl`). Carries no
   * W-number: it serves a pre-registered measurement
   * (`olea-service/findings/governor-shadow-preregistration.md`), not a
   * production workload — nothing it returns reaches any surface, plan, or
   * student-visible artifact, by the experiment's own construction.
   *
   * **Reserved and routed for the harness only.** Its sole caller is
   * `olea-service/scripts/harness/playback-governor-observer.mjs`; whether a
   * governor STAGE ever joins the periodic plan computation is decided on the
   * shadow evidence via a later decision bead (`[D-157]`'s adopt/decline),
   * and adoption would design its production task shape against the real
   * consumer at that point rather than inheriting this observer's. Payload/
   * response fixed by `olea-service/src/tasks/planGovernor.ts`: named-input
   * re-weight proposals with one-plain-sentence reasons; `grounding`/
   * `groundResponse` deliberately `null` — the observer's expressibility
   * constraint (measurement 3) is enforced harness-side by the frozen
   * pre-registration's own `applyProposals`, and a Worker-side filter would
   * change what that frozen measurement records.
   */
  PLAN_GOVERNOR: 'plan.governor.v1',
  /**
   * Slot O — authors a synthetic explain-back ANSWER at a declared quality
   * tier from fixture material, for the tier-3 grading-in-the-loop harness's
   * `[D-165]`-amended supplementary source (`ol-c0rz`; protocol at
   * `olea-service/eval/tier3-grading-in-the-loop-protocol.md`). Carries no
   * W-number: harness-only, like `plan.governor.v1` — its sole caller is
   * `olea-service/scripts/harness/playback-grading.mjs`'s `--model-authored`
   * path, and nothing it returns reaches any surface or student.
   *
   * **The different-family fence is the point of its routing:** it runs on
   * Slot O's pin so the authoring model is a different family from the Slot
   * J judge that will grade its output — same separation the E2b
   * cross-grader uses, ruled by `[D-165]`. Every number derived from its
   * output is labeled non-calibration/provisional; it never feeds grading
   * calibration or any threshold (N-015; the calibration eval takes no
   * synthetic stand-ins). Payload/response fixed by
   * `olea-service/src/tasks/explainBackAuthor.ts`; INV-5 grounding contract
   * required (it generates), `groundResponse` `null`.
   */
  EXPLAIN_BACK_AUTHOR: 'explain-back.author.v1',
  /**
   * Slot G — authors an application probe: a question applying a taught
   * principle to material her notes did not describe, its application
   * boundary (`whatChanges`/`whatStaysConstant`/`reasoningRequired`/
   * `exceedsScope`), and its grading basis, fixed before any answer exists
   * (`[D-263]` rulings 1 and 4, C4.8, `[PROBE-3]` `ol-0r92.79`). The
   * "writer" half of the pair ruling 4 requires — see
   * `probe-application.solve.v1` for the independent blind solve it is
   * never allowed to see. Grouped with `cards.generate.v1`/
   * `quiz.generate.v1` (same Slot G bulk-generation shape) rather than with
   * `concepts.extract.v1`'s W4 family, since it authors a new instrument
   * rather than reading one out of her material.
   *
   * Compound domain word hyphenated per this file's own naming law —
   * originally minted as two dot-separated words and renamed before first
   * registration (`[PROBE-7]` `ol-0r92.84`, discovered-from `[PROBE-6]`
   * `ol-0r92.81`). Payload/response fixed by
   * `olea-service/src/tasks/probeApplicationGenerate.ts`; INV-5 grounding
   * contract required (it generates), `groundResponse` drops any probe
   * with zero valid citations. Reserved and routed by `[PROBE-6]`
   * (`ol-0r92.81`); a named production caller is still owed by `[PROBE-5]`
   * (`ol-v7r5.46`)'s still-open design ruling on the client-side probe-offer
   * flow.
   */
  PROBE_APPLICATION_GENERATE: 'probe-application.generate.v1',
  /**
   * Slot J — the independent blind solve `[D-263]` ruling 4 requires:
   * solves `probe-application.generate.v1`'s question from its question and
   * source material alone, never seeing that task's `boundary` or
   * `gradingBasis` fields — there is no field in this task's own schema for
   * either. Pinned to a different model family from Slot G's writer (the
   * same "different family" fence `explain-back.author.v1` holds against
   * `explain-back.judge.v1`); grouped with `explain-why.generate.v1`/
   * `grounding.judge.v1`'s W6-adjacent reasoning-from-source shape rather
   * than with the writer's bulk-generation shape. Comparing this task's
   * output against the writer's grading basis is a separate, deterministic,
   * non-model comparison (`olea-service/src/tasks/
   * probeApplicationAgreement.ts`'s `checkProbeAgreementFromResponses`) —
   * never a third model call, per `[D-231]`'s "decides no individual
   * verdict."
   *
   * Compound domain word hyphenated for the same reason and by the same
   * bead as `probe-application.generate.v1` above — see that id's comment.
   * Payload/response fixed by `olea-service/src/tasks/
   * probeApplicationSolve.ts`; INV-5 grounding contract required (solving
   * is generation from source material, not judgment over an answer that
   * already exists), `groundResponse` drops any solution with zero valid
   * citations. Reserved and routed by `[PROBE-6]` (`ol-0r92.81`); a named
   * production caller is still owed by `[PROBE-5]` (`ol-v7r5.46`)'s
   * still-open design ruling.
   */
  PROBE_APPLICATION_SOLVE: 'probe-application.solve.v1',
  /**
   * W6 · the decision model (Jev), not a Workers AI slot — the per-belief
   * misconception decision (`[D-485]` part 2, `ol-egov.141.89.6.94`): given one
   * misconception record's belief and correction, the question's requirement
   * and her answer, does the answer demonstrate the correct understanding, stay
   * silent on it, reassert the belief, or is it unclear? One call per candidate
   * record, never batched. The client-side seam is `packages/core/src/
   * misconception/resolution-evidence-decision.ts`'s
   * `BeliefResolutionDecisionPort`; this id is its join key. Built switched off:
   * the plugin makes no call until switching it on is ruled (a ship call).
   */
  MISCONCEPTION_RESOLVE: 'misconception.resolve.v1',
} as const;

/** The closed catalogue as a value, sorted for stable diffs and golden output. */
export const ALL_TASK_IDS = Object.values(TASK_IDS).slice().sort() as readonly KnownTaskId[];

export type KnownTaskId = (typeof TASK_IDS)[keyof typeof TASK_IDS];

/**
 * Validator for a task id drawn from the closed catalogue.
 *
 * Deliberately **not** substituted into `requestEnvelope.taskId`, which stays a
 * permissive string. The distinction is worth keeping: a malformed envelope is
 * `invalid-request`, while a well-formed request naming an id this build does
 * not serve is a routing miss the Worker can answer precisely. Collapsing the
 * two would tell a client with a newer plugin that its JSON was broken, when in
 * fact its Worker is simply older — which is exactly the confusion D-011's
 * version floor exists to prevent.
 */
export const knownTaskId = z.enum(ALL_TASK_IDS as unknown as [KnownTaskId, ...KnownTaskId[]]);

/** Is this id in the closed catalogue? Cheap guard for routing tables. */
export function isKnownTaskId(id: string): id is KnownTaskId {
  return (ALL_TASK_IDS as readonly string[]).includes(id);
}

/**
 * The one endpoint. Every task goes through it, discriminated by task id in the
 * envelope rather than by URL path.
 *
 * A path per task would put the task vocabulary in two places — the router and
 * this file — and would make adding a task a deploy-shaped change rather than a
 * registration. It would also leak the feature set to anyone watching request
 * URLs, which is a small thing, but free to avoid.
 */
export const TASK_ENDPOINT_PATH = '/v1/task' as const;

/**
 * `[D-333]` (whole-workflow spend allowance) / `[D-341]` (enforceable, not
 * observed, reservations): an OPTIONAL field a task request may carry, naming
 * what remains — in US dollars, the same unit the spend ledger already prices
 * in (`olea-service/src/harness/neurons.ts`'s `neuronsToUsd`) — of the calling
 * background workflow's shared spend allowance at the moment this call is
 * made.
 *
 * **Absent means today's behaviour exactly** — no allowance is in force, the
 * Worker's retry loop runs unbounded within its own existing limits
 * (`olea-service/src/structuredOutput.ts`'s `maxAttempts`/`[D-128]`), same as
 * every call before this field existed. Present: the Worker bounds its own
 * retry loop so a call's worst case cannot exceed it, and refuses outright
 * (sending nothing upstream) when even one attempt cannot be covered — see
 * that file's `runStructuredGeneration` `remainingAllowanceUsd`/
 * `worstCaseAttemptCostUsd` parameters, which this field's value is meant to
 * reach.
 *
 * **Not yet part of `requestEnvelope`** (`packages/contracts/src/worker.ts`)
 * or `WorkerTaskRequest` (`packages/core/src/retrieval/workerProvider.ts`) —
 * both outside this bead's owned paths (`ol-3ux7.103`). Declared here,
 * against the closed task-id catalogue this file already owns, so both sides
 * of the wire have one shared name and unit to build against; see this
 * bead's report for the exact lines the envelope and `WorkerTaskRequest`
 * still need to carry it structurally rather than just by convention.
 *
 * A structural intersection, not a zod schema: the envelope's own
 * `payload: z.unknown()` already lets a request carry arbitrary extra keys
 * the Worker chooses to read informally (see `structuredOutput.ts`'s module
 * doc on reading it "structurally" before the contract is formally
 * vendored), and this type exists so every caller and test spells the same
 * field name and comment rather than inventing their own.
 */
export interface RemainingAllowanceField {
  /**
   * USD remaining in the calling workflow's shared allowance. `undefined`
   * (the field omitted entirely, never `0` standing in for "unknown") means
   * no allowance is in force for this call.
   */
  readonly remainingAllowanceUsd?: number;
}

/**
 * The one validation rule every reader of `remainingAllowanceUsd` applies,
 * shared here so a vendored zod schema and a pre-vendoring structural read
 * (`olea-service/src/index.ts`, reading the raw request body before this
 * field exists in `requestEnvelope`) agree on what counts as present:
 * finite, non-negative. Anything else — a string, `NaN`, `Infinity`, a
 * negative number — is treated as the field being absent, never as a
 * malformed request: this is a courtesy field a sender may omit, not one a
 * malformed value should ever 400 over.
 */
export function isValidRemainingAllowanceUsd(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * `ol-egov.141.89.1.67` / `[D-465]` (Class B default, for David's retroactive review): the
 * OPTIONAL per-passage origin fragment on the source-reading task requests. It marks which entries
 * of a request's `sourceChunks` are transcript-derived, who was speaking, and what the reader
 * could not hear or see, so a prompt can scope its transcript guidance to those passages only.
 *
 * Why a request field and not an in-text marker: her own note text could spoof a marker and
 * nothing could validate it. A field is validated at the boundary.
 *
 * - `sourceChunkOrigins`, aligned by index with `sourceChunks`: entry `i` describes chunk `i`.
 *   Absent for a request with no transcript passage (today's request, unchanged). When present it
 *   has exactly as many entries as `sourceChunks`; a different length is rejected, never padded.
 * - An entry is `null` (not a transcript passage) or `{ kind: 'transcript', speakerRole,
 *   flags? }`.
 * - Only ROLES travel, never a speaker name (the `[D-465]` privacy line): a speaker label in the
 *   file is mapped to a role by the reader before the request is built.
 * - Endorsement (whether a passage's speaker endorses a claim) is NOT a field; the model judges
 *   it per claim under the prompt guidance.
 * - Not persisted: transient request context, like `sourceChunks` itself (D-005).
 *
 * The tasks that carry it, each of which reads a `sourceChunks` array: see
 * `SOURCE_CHUNK_ORIGIN_TASK_IDS`. `grounding.judge.v1` (a single assembled `context` string) reads
 * no `sourceChunks` and does not carry it; it carries an optional per-passage `contextPassages`
 * instead (`contextPassagesField`, `ol-egov.141.89.1.64`). `explain-back.judge.v1` carries a
 * per-block `origin` instead (`sourceBlockOriginField`, `ol-egov.141.89.1.69`).
 *
 * Skew: a Worker from before this field strips it as an unknown key, which reads as no
 * transcript passages, exactly as before.
 */
export const SOURCE_CHUNK_ORIGIN_TASK_IDS = Object.freeze([
  'concepts.extract.v1',
  'concepts.relations.v1',
  'concepts.classify.v1',
  'sections.summarize.v1',
  'quiz.generate.v1',
  'cards.generate.v1',
  'probe-application.generate.v1',
] as const);
export type SourceChunkOriginTaskId = (typeof SOURCE_CHUNK_ORIGIN_TASK_IDS)[number];

/** Who is speaking in a transcript passage. A role, never a name. */
export const TRANSCRIPT_SPEAKER_ROLES = Object.freeze([
  'lecturer',
  'other-speaker',
  'unknown',
] as const);
export type TranscriptSpeakerRole = (typeof TRANSCRIPT_SPEAKER_ROLES)[number];

/** What the reader could not take from the audio alone. */
export const TRANSCRIPT_SEGMENT_FLAGS = Object.freeze([
  'inaudible',
  'visual-reference',
  'term-discrepancy',
] as const);
export type TranscriptSegmentFlag = (typeof TRANSCRIPT_SEGMENT_FLAGS)[number];

/**
 * `[D-624]` / `ol-b769` (Class B, additive within the current contract version): the OPTIONAL
 * `flaggedClaims` of a transcript origin entry. They are the claims (sentences) of this passage
 * that the per-claim rule (core's `claimEligibility`) withholds by default, each by half-open
 * UTF-16 offsets `[start, end)` into the passage text and with its flag kinds. It lets the Worker
 * show each flagged claim as its own passage and withhold a drafted practice item whose own
 * citation names one (the guard blocks declared barred support). Not persisted. Roles and kinds
 * only, never text.
 *
 * Entry rules: each claim has start < end; claims are ascending and do not overlap; `flaggedClaims`
 * requires `flags`; every kind a claim names is in the entry's `flags`. Request rule (see
 * `refineSourceChunkOriginAlignment`): every claim ends within its passage.
 *
 * Skew: the entry is `.strict()`, so a Worker older than this field REJECTS a request carrying it
 * (it is not stripped like the outer `sourceChunkOrigins` field). The Worker is deployed first.
 */
export const flaggedClaim = z
  .object({
    start: z.number().int().nonnegative(),
    end: z.number().int().positive(),
    flags: z.array(z.enum(TRANSCRIPT_SEGMENT_FLAGS)).min(1),
  })
  .strict();
export type FlaggedClaim = z.infer<typeof flaggedClaim>;

export const transcriptSourceChunkOrigin = z
  .object({
    kind: z.literal('transcript'),
    speakerRole: z.enum(TRANSCRIPT_SPEAKER_ROLES),
    flags: z.array(z.enum(TRANSCRIPT_SEGMENT_FLAGS)).optional(),
    flaggedClaims: z.array(flaggedClaim).min(1).optional(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    const claims = entry.flaggedClaims;
    if (claims === undefined) return;
    const fail = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, message, path });
    if (entry.flags === undefined) {
      fail('flaggedClaims requires flags', ['flaggedClaims']);
    }
    claims.forEach((claim, i) => {
      if (claim.start >= claim.end) {
        fail('a flagged claim must have start < end', ['flaggedClaims', i]);
      }
      const prev = claims[i - 1];
      if (prev !== undefined && claim.start < prev.end) {
        fail('flaggedClaims must be ascending and must not overlap', ['flaggedClaims', i]);
      }
      if (entry.flags !== undefined) {
        const declared = entry.flags;
        if (claim.flags.some((f) => !declared.includes(f))) {
          fail("a flagged claim's kinds must be among the entry's flags", [
            'flaggedClaims',
            i,
            'flags',
          ]);
        }
      }
    });
  });
export type TranscriptSourceChunkOrigin = z.infer<typeof transcriptSourceChunkOrigin>;

/** The request field: one entry per `sourceChunks` entry, `null` where it is not a transcript passage. */
export const sourceChunkOriginsField = z.array(transcriptSourceChunkOrigin.nullable()).optional();

/**
 * The alignment rule, for a request's refinement: when `sourceChunkOrigins` is present its length
 * must equal `sourceChunks`'. Adds one issue at `sourceChunkOrigins` otherwise. When lengths align,
 * every flagged claim of entry `i` must end within `sourceChunks[i]` (UTF-16 code units); an
 * issue lands at `['sourceChunkOrigins', i, 'flaggedClaims']` (`[D-624]`).
 */
export function refineSourceChunkOriginAlignment(
  value: { sourceChunks: readonly unknown[]; sourceChunkOrigins?: readonly unknown[] | undefined },
  ctx: z.RefinementCtx,
): void {
  if (
    value.sourceChunkOrigins !== undefined &&
    value.sourceChunkOrigins.length !== value.sourceChunks.length
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'sourceChunkOrigins must have exactly one entry per sourceChunks entry',
      path: ['sourceChunkOrigins'],
    });
    return;
  }
  value.sourceChunkOrigins?.forEach((origin, i) => {
    const claims = (origin as { flaggedClaims?: readonly { end: number }[] } | null)?.flaggedClaims;
    const chunk = value.sourceChunks[i];
    if (claims === undefined || typeof chunk !== 'string') return;
    if (claims.some((c) => c.end > chunk.length)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'a flagged claim must end within its passage',
        path: ['sourceChunkOrigins', i, 'flaggedClaims'],
      });
    }
  });
}

/**
 * `ol-egov.141.89.1.69` / `[D-465]` (Class B default): `explain-back.judge.v1`'s per-block
 * origin. Each entry of the request's `sourceBlocks` (`{ blockId, text }`) may carry an optional
 * `origin`: the same entry type as `sourceChunkOrigins` (never redefined), or `null` for a block
 * that is not a transcript passage. Absent is today's request. The origin rides on the block
 * itself, so there is no alignment to get wrong. Roles only, never a speaker name; endorsement is
 * not a field. Not persisted. The prompt does not read it yet; `ol-egov.141.89.1.64` sends and
 * renders it.
 */
export const sourceBlockOriginField = transcriptSourceChunkOrigin.nullable().optional();

/**
 * `ol-egov.141.89.1.64` / `[D-465]` (Class B default, for David's retroactive review):
 * `grounding.judge.v1`'s optional per-passage context. The request keeps its single assembled
 * `context` string, unchanged and still required; `contextPassages` sits beside it and carries
 * the retrieved passages one entry each, `{ text, origin }`, so the judge can be told which
 * passages are transcript-derived, who was speaking, and what the reader could not hear or see.
 *
 * - **Absent is today's request, byte for byte.** A producer that has no passage to send omits
 *   the key; an empty array carries no passage and reads as absent. The Worker renders passages
 *   only when at least one is present, so every existing request, and every measured judge
 *   configuration, sees exactly the prompt it saw before.
 * - **Intended use, not checked here:** the same passages `context` was assembled from, in the
 *   same order. The contract does not compare the two; how the Worker renders them is the
 *   service's half.
 * - `origin` is the same entry type as `sourceChunkOrigins` (never redefined), or `null` for a
 *   passage that is not a transcript passage. It is required on every entry, so "not a
 *   transcript" is a stated value rather than an omission. Roles only, never a speaker name (the
 *   origin entry is strict); endorsement is not a field.
 * - `text` is non-empty, as `explain-back.judge.v1`'s block text is. The array is unbounded, as
 *   `sourceChunkOrigins`, `sourceBlocks` and `context` itself are.
 * - A passage entry strips an unknown key rather than rejecting it, so a newer client meeting an
 *   older Worker degrades to the fields that Worker knows.
 * - Not persisted: transient request context, like `context` itself (D-005).
 *
 * Skew: a Worker from before this field strips it as an unknown key, which reads as absent.
 * Additive and optional, so `CONTRACT_VERSION` is unchanged (the same rule `intendedOperation`
 * and `sourceChunkOrigins` followed).
 */
export const contextPassage = z.object({
  text: z.string().min(1),
  origin: transcriptSourceChunkOrigin.nullable(),
});
export type ContextPassage = z.infer<typeof contextPassage>;

/** The request field: `grounding.judge.v1`'s optional `contextPassages`. See `contextPassage`. */
export const contextPassagesField = z.array(contextPassage).optional();
