// olea-core public entry point.
//
// INV-1: this package (and every file under it) MUST NEVER import `obsidian`.
// See scripts/check-inv1.mjs and packages/core/test/inv1.probe.spec.ts.

// Component 3.5's client-side input resolution (`ol-v7r5.25`) — see
// `./allocation/resolve-inputs.js`'s module doc for what each input is and
// why the rest are declared absent rather than fabricated.
export type {
  CourseAvoidanceSteeringAnswer,
  PlanPolicyCourseInput,
} from './allocation/resolve-inputs.js';
export {
  COURSE_AVOIDANCE_LEAVE_FOR_NOW_STEERING_WEIGHT,
  resolvePlanPolicyCourseInputs,
} from './allocation/resolve-inputs.js';
export {
  extractDeclaredProperties,
  extractExtFilters,
  extractInFolderFilters,
} from './assessment/base-file.js';
// `[D-246]` / `[VOC-7]`: her `type` stays a free string; this is the
// declared word→format-class table F4.8 reads instead of keying on `type`
// itself. See `./assessment/format-class.js`'s module doc.
export type { AssessmentFormatClass } from './assessment/format-class.js';
export { formatClassOf, isDeclaredAssessmentType } from './assessment/format-class.js';
export type {
  AddManualAssessmentOptions,
  ManualAssessmentEntryInput,
  ManualAssessmentIdNonceSource,
  ManualAssessmentRecord,
} from './assessment/manual.js';
export {
  addManualAssessmentEntry,
  isManualAssessmentRecord,
  listManualAssessmentRecords,
  MANUAL_ASSESSMENT_ID_PREFIX,
  MANUAL_ASSESSMENT_RECORD_SCHEMA_VERSION,
  MANUAL_ASSESSMENT_STORE_FOLDER,
  manualAssessmentRecordPath,
  manualAssessmentRecordToAssessmentRecord,
  mintManualAssessmentId,
  readManualAssessments,
  removeManualAssessmentEntry,
} from './assessment/manual.js';
export { readAssessments } from './assessment/read.js';
export { hasReadableAssessmentsBase, resolveAssessments } from './assessment/resolve.js';
// F2.19's assessment-scope resolver (`ol-v7r5.11`): F1.7's free-text scope
// and F4.7's due day, resolved to the `conceptKey`-keyed context
// `study-session/compose.ts`'s within-block grouping seam reads. See
// `./assessment/scope-concept-keys.js`'s module doc for the exact/
// normalized-exact-only matching convention (`ol-2zfj.27`).
export type {
  AssessmentConceptContext,
  AssessmentGroupingContextResolution,
} from './assessment/scope-concept-keys.js';
export { resolveAssessmentGroupingContext } from './assessment/scope-concept-keys.js';
export type {
  AssessmentField,
  AssessmentReadReport,
  AssessmentRecord,
  ColumnMapping,
} from './assessment/types.js';
export { REQUIRED_ASSESSMENT_FIELDS } from './assessment/types.js';
// The byte path, body side (INV-2). Every write into a note goes through this;
// see block/edit.ts for why it rejects rather than performs a straddling edit.
export type { AppliedSpan, DocumentEdit, DocumentEditResult } from './block/edit.js';
export { applyDocumentEdits, removeSpans } from './block/edit.js';
export { buildOutline } from './block/outline.js';
export { parseDocument } from './block/parse.js';
export type {
  BlankBlock,
  Block,
  BlockKind,
  CalloutBlock,
  CodeBlock,
  FrontmatterBlock,
  HeadingBlock,
  ListBlock,
  ListItem,
  OutlineNode,
  ParagraphBlock,
  ParsedDocument,
  ThematicBreakBlock,
} from './block/types.js';
export { isLossless } from './block/types.js';
// `[MOM-8.1 / BD-1]` (`ol-3ux7.5.57.9.1`): component register row 2.2's second
// health check — "does the classification reach SELECTION?", as distinct from
// CHK-2's question about the table's own shape. Exported from the root (most
// of `./checks/` is reached through that directory's own barrel instead)
// because its observation type is a field of `GenerationSweepReport` in the
// plugin package — the selection path that produces the readings.
export {
  checkRoutingReachesSelection,
  type RoutingSelectionMeasured,
  type RoutingSelectionObservation,
} from './checks/routing-consumption.js';
export type {
  ConceptKeyInput,
  ConceptKeySource,
  OpaqueKeyNonceSource,
} from './concept/concept-key.js';
// The provisional concept-key seam (`ol-il6m`, C7.11, `[D-088]`, `[D-109]`) and the opaque mint
// that closes `ol-bo48` (ONT-R1 `ol-2zfj.86`, ONT-R6 `ol-2zfj.88`, `[D-174]`).
// See `./concept/concept-key.js`'s module doc for what each can and cannot promise.
export {
  conceptIdentityNormalizationIndex,
  mintOpaqueConceptKey,
  OPAQUE_CONCEPT_KEY_PREFIX,
  PROVISIONAL_CONCEPT_KEY_PREFIX,
  provisionalConceptKey,
} from './concept/concept-key.js';
export { corroborateConfusionPairs } from './concept/confusion-pairing/corroborate.js';
export type { ConfusionPairingResolutionHealth } from './concept/confusion-pairing/health.js';
export { checkConfusionPairingResolution } from './concept/confusion-pairing/health.js';
// The confusion-pairing corroboration reader (`ol-2zfj.20`) — corroborates
// `contrasts-with` edges against misconception evidence
// (`confusedWithConceptId`). Pure, no persistence, no student surface: see
// `./concept/confusion-pairing/types.ts`'s module doc for the full scope
// argument and `[D-072]` clause 5's named exception — no production caller
// yet, gated on the open decision at `ol-2zfj.21`.
export type {
  ConfusionCorroborationStanding,
  ConfusionPairCorroboration,
  ConfusionPairingConcept,
  ConfusionPairingResult,
} from './concept/confusion-pairing/types.js';
export type { BacklogEntry, MergeWithBacklogResult } from './concept/corpus-relations/backlog.js';
export { mergeWithBacklog } from './concept/corpus-relations/backlog.js';
export type {
  PassageTextLookup,
  RunCorpusRelationBatchInput,
} from './concept/corpus-relations/batch.js';
export { runCorpusRelationBatch, totalCorpusDropped } from './concept/corpus-relations/batch.js';
export type {
  EligibilityVerdict,
  EndpointFreshness,
  EndpointRevisionLookup,
  JudgedEndpointRevision,
  PropositionFreshness,
} from './concept/corpus-relations/eligibility.js';
export {
  evaluateEligibility,
  evaluateEndpointFreshness,
  evaluatePropositionFreshness,
  evaluatePropositionFreshnessWithLookup,
} from './concept/corpus-relations/eligibility.js';
// The concept-keyed `EndpointRevisionLookup` builder (`ol-egov.141.89.4.13`) — bridges
// `ConceptKeyRecord.anchor` to a caller-supplied per-path revision reader. `computeConceptRevision`
// is exported alongside it so a caller building or testing a judgment-time STAMP (the write side,
// `ol-egov.141.89.4.14`) computes the identical digest this builder's lookup reads back —
// `PathRevisionLookup` is intentionally not re-exported as a type alias: every current consumer
// writes its own plain `(path) => string | undefined` inline, matching the function signature's
// own inferred type.
export {
  buildEndpointRevisionLookup,
  computeConceptRevision,
  introducingPathsOfAnchor,
} from './concept/corpus-relations/endpoint-revision-lookup.js';
export type {
  PrerequisiteCycleReport,
  PrerequisiteEdge,
} from './concept/corpus-relations/graph-checks.js';
export {
  findPrerequisiteCycles,
  isEdgeBlockedByCycle,
  violatesPredicateContract,
} from './concept/corpus-relations/graph-checks.js';
export { nominateCorpusRelationCandidates } from './concept/corpus-relations/nominate.js';
export type {
  PropositionCandidate,
  PropositionFailureReason,
  PropositionOutcome,
  PropositionVerdictWire,
} from './concept/corpus-relations/proposition.js';
export {
  classifyPropositionVerdict,
  propositionsForCandidates,
} from './concept/corpus-relations/proposition.js';
export type { RememberedPropositionRecord } from './concept/corpus-relations/remember.js';
export {
  indexRememberedRecords,
  recordNegativeResult,
  rememberedPropositionIdentity,
  shouldReaskProposition,
} from './concept/corpus-relations/remember.js';
export type {
  CorpusRelationBatchTriggerInput,
  CorpusRelationBatchTriggerReason,
  CorpusRelationBatchTriggerResult,
} from './concept/corpus-relations/trigger.js';
export { shouldRunCorpusRelationBatch } from './concept/corpus-relations/trigger.js';
// The corpus-level relation stage (`[D-082]`, component register row 1.2a,
// `[EXT-5]` `ol-2zfj.7`): candidate nomination over cheap signals, a
// combined-passage verdict, and the batch trigger/scope rule. Structurally
// separate from `./concept/read.js` (per-document) and `./concept/
// reconcile.js` (that stage's own reconciliation) — see `./concept/
// corpus-relations/types.js`'s module doc. `CorpusRelationVerdictPort` is the
// service seam; `[EXT-11]` (`ol-kw4a`, `[D-118]`) is its first production
// adapter, in `packages/plugin/src/concept/`, which is why these need to be
// nameable outside this package for the first time.
export type {
  CorpusConcept,
  CorpusRelationBatchResult,
  CorpusRelationCandidate,
  CorpusRelationDropReason,
  EvidenceDigestPair,
  JudgePolicyKey,
  NominationSignal,
  NominationSignalKind,
} from './concept/corpus-relations/types.js';
export {
  CORPUS_RELATION_DROP_REASONS,
  CORPUS_RELATIONS_CANDIDATE_CAP_PER_CALL_DECLARED_PENDING,
  CORPUS_STAGE_EMITTABLE_TYPES,
  corpusEligiblePredicates,
  emptyCorpusDropCounts,
  judgePolicyKeysEqual,
} from './concept/corpus-relations/types.js';
export type {
  CorpusRelationVerdictPort,
  CorpusVerdict,
  CorpusVerdictBatchFailure,
  CorpusVerdictRequest,
  CorpusVerdictRequestCandidate,
  CorpusVerdictResponse,
  ReconcileCorpusVerdictsResult,
} from './concept/corpus-relations/verdict.js';
export { reconcileCorpusVerdicts } from './concept/corpus-relations/verdict.js';
// ol-p3t07a: the F3.3 automatic-generation pipeline (`packages/plugin/src/
// generation/`) needs F1.3's course-from-path derivation to turn a
// newly-landed source's note path into the `courseCode` `draftQuizCardsFor
// Concept` requires — nothing outside `olea-core` could reach it before this
// additive barrel export (same precedent as `masteryAtTimeForConceptIds`'s
// own addition: a deep import would risk double-bundling, and this package
// is the one place the derivation is defined). Does not touch course.ts
// itself.
export { courseFromPath, DEFAULT_COURSES_FOLDER, notePathCourses } from './concept/course.js';
export type {
  EdgeDispositionEvent,
  EdgeDispositionKind,
  EdgeDispositionLog,
} from './concept/disposition.js';
export {
  appendEdgeDisposition,
  currentDisposition,
  EDGE_DISPOSITION_FOLDER,
  edgeDispositionLogPath,
  excludeDisposedRelationCacheRecords,
  excludedPropositionKeys,
  isExcludedAtReadTime,
  listEdgeDispositionLogs,
} from './concept/disposition.js';
export { extractConcepts, foldReadAnchors } from './concept/extract.js';
// The `ConceptKeyRecord` sidecar (`[D-174]`, `ol-2zfj.42`) and its two seams:
// `resolveConceptKey` (anchor-match, mint-or-lookup) and `bindConceptKeyToNote`
// (`ol-2zfj.55`, key-driven rebind onto a newly-accepted note, `[D-176]`/`[D-183]`).
// See `./concept/key-store.js`'s module doc. `resolveConceptKeys` (the batch
// seam, one turn of the store's queue) and the canonical index over same-anchor
// duplicates (`[D-378]`) arrived with `ol-egov.141.89.9.52`/`ol-egov.141.89.9.30`.
export type {
  ConceptKeyAnchor,
  ConceptKeyCanonicalIndex,
  ConceptKeyRecord,
  ConceptKeyRequest,
  NoteAnchor,
  ResolveConceptKeyOptions,
  TopicAnchor,
} from './concept/key-store.js';
export {
  bindConceptKeyToNote,
  buildConceptKeyCanonicalIndex,
  CONCEPT_KEY_RECORD_SCHEMA_VERSION,
  CONCEPT_KEY_STORE_FOLDER,
  conceptKeyRecordPath,
  findNormalizationCollisions,
  isConceptKeyRecord,
  listConceptKeyRecords,
  readConceptKeyCanonicalIndex,
  resolveConceptKey,
  resolveConceptKeys,
} from './concept/key-store.js';
// Knowledge-kind classification (component register row 1.5, `[KCT-1]`,
// `ol-kxr6`) — a label, or explicitly unclassified, read by component 2.2
// (instrument-type routing). `KnowledgeKindClassifierPort` is the service
// seam — the model call that does the classifying — and has no production
// adapter yet; see `./concept/knowledge-kind.js`'s module doc.
export type {
  ClassifyKnowledgeKindFailure,
  ClassifyKnowledgeKindOptions,
  ClassifyKnowledgeKindRequest,
  ClassifyKnowledgeKindResponse,
  ClassifyKnowledgeKindResult,
  ConceptKindClassified,
  ConceptKindUnclassified,
  KnowledgeKind,
  KnowledgeKindClassification,
  KnowledgeKindClassified,
  KnowledgeKindClassifierPort,
  KnowledgeKindClassifierUnavailableReason,
  KnowledgeKindDistribution,
  KnowledgeKindHealthCheck,
  KnowledgeKindNotRun,
  KnowledgeKindSourcePassage,
} from './concept/knowledge-kind.js';
export {
  assessKnowledgeKindDistribution,
  classifyKnowledgeKind,
  DOMINANT_KIND_SHARE_CEILING,
  gateKnowledgeKindConfidence,
  isKnowledgeKind,
  KNOWLEDGE_KINDS,
  KnowledgeKindClassifierUnavailableError,
  MIN_SAMPLE_FOR_DISTRIBUTION_CHECK,
  summariseKnowledgeKindDistribution,
} from './concept/knowledge-kind.js';
// The [D-176]/IDN-2 offer-to-create-a-note gate (knowledge model §3, F4.2's
// matching cross-reference) — see `./concept/note-offer.js`'s module doc for
// the three-way check and which module each condition reuses without
// recomputing it.
export type {
  NoteOfferConcept,
  NoteOfferEvidence,
  NoteOfferVerdict,
} from './concept/note-offer.js';
export { noteOfferEligible, recheckNoteOfferAtAccept } from './concept/note-offer.js';
// C7.10's `prerequisite` reader (`MOM-8.2`, `ol-3ux7.5.57.9.2`): resolves the
// corpus stage's `prerequisite` edges into a dependent→prerequisites map and
// orders a set by it, inside an exact overdue tie band only. See
// `./concept/prerequisite-order.js`'s module doc for why that placement is
// what keeps `[D-113]`'s overdue-first total order unoverridable.
export type { PrerequisiteConceptKeysResolution } from './concept/prerequisite-order.js';
export {
  orderByPrerequisite,
  resolvePrerequisiteConceptKeys,
} from './concept/prerequisite-order.js';
export type {
  ConceptPassage,
  ConceptReadBudget,
  ConceptReadCoverage,
  ConceptReaderPort,
  ConceptReaderUnavailableReason,
  ConceptReadFailure,
  ConceptReadRequest,
  ConceptReadResponse,
  ConceptReadResult,
  ConceptsRead,
  ConceptsUnrecognised,
  ProposedConcept,
  ReadConcept,
  ReadConceptsOptions,
} from './concept/read.js';
// Concepts from the material, not from the filing (F1.4, `[D-068]`,
// `[D-082]`). `readConcepts` is the stage; `extractConcepts` above is now one
// corroborating source feeding it. `ConceptReaderPort` is the service seam —
// the model call that does the reading — and has no production adapter yet.
export { ConceptReaderUnavailableError, gatherPassages, readConcepts } from './concept/read.js';
// The reconciliation contract (`[EXT-6]`, `ol-2zfj.8`): a relation naming a
// concept the same read did not return is dropped and counted, never used to
// mint one. `readConcepts` is the production caller.
export type {
  ReconcilableConcept,
  ReconcileRelationsResult,
  RelationDropReason,
} from './concept/reconcile.js';
export { reconcileRelations, totalDropped } from './concept/reconcile.js';
// F2.19's relatedness resolver (`ol-v7r5.11`): joins `ConceptRelation.from`/
// `.to` NAMES to the `conceptKey`-keyed adjacency map the within-block
// grouping seam reads. See `./concept/related-concept-keys.js`'s module doc
// for the reused name→key derivation (`ol-63e1`) and the reversible
// "every relation type counts, adjacency is symmetric" default.
export type { RelatedConceptKeysResolution } from './concept/related-concept-keys.js';
export {
  resolveRelatedConceptKeys,
  SESSION_GROUPING_RELATION_TYPES,
} from './concept/related-concept-keys.js';
// The six ruled concept-to-concept relation types (`[REL-1]`, C7.10,
// `[D-070]`) — vocabulary, directedness, and which types v0.9 actually
// emits. See `./concept/relation.js`'s module doc for the per-type argument.
// The fold both relation producers land in (`ol-2zfj.12`) — an in-memory
// projection, deliberately NOT a persisted store: see `./concept/relation.js`'s
// "THE FOLD" section and `olea-service/docs/dev/relation-landing-design.md`
// for the argument and the Class C line it stops at.
export type {
  ConceptRelation,
  ProposedRelation,
  RelationEmissionStatus,
  RelationEvidenceState,
  RelationProvenanceKind,
  RelationSet,
  RelationSetEntry,
  RelationStage,
  RelationTriageStanding,
  RelationType,
} from './concept/relation.js';
export {
  assertionsForTriage,
  deriveRelationSet,
  PER_DOCUMENT_EMITTABLE_TYPES,
  RELATION_DIRECTEDNESS,
  RELATION_EMISSION_STATUS,
  RELATION_TYPES,
  relationKey,
  servedRelations,
  stageForRelationType,
  TRIAGE_STANDING_BY_PROVENANCE,
} from './concept/relation.js';
// The persisted half of [D-119] (ol-2zfj.14, ONT-R1 ol-2zfj.86, ONT-R8
// ol-2zfj.87): a rebuildable vault-side relation cache keyed on opaque
// concept keys (never names), a severable same-as link for a mint-time
// normalisation collision, and her edge dispositions as append-only events
// keyed to the proposition identity. See each module's own doc.
export type {
  KeyedConceptRelation,
  RelationCacheAttestation,
  RelationCacheRecord,
  RelationCacheWriteMode,
  RelationCacheWriteResult,
  WriteRelationCacheOptions,
} from './concept/relation-cache.js';
export {
  evaluateRelationCacheRecordFreshness,
  isRelationCacheRecord,
  listRelationCacheRecords,
  propositionKey,
  RELATION_CACHE_FOLDER,
  RELATION_CACHE_RECORD_SCHEMA_VERSION,
  relationCacheRecordPath,
  relationCacheRecordsAsConceptRelations,
  relationCacheRecordsWithFreshness,
  writeRelationCache,
} from './concept/relation-cache.js';
// `[CORP-3]` (`ol-2zfj.2`) — citation-grain material-change detection and the
// in-memory revision event; applied at the orchestrator's merge per the lane's
// shared-file diff. See `./concept/revision/index.js`'s module doc.
export * from './concept/revision/index.js';
export type {
  SameAsLinkRecord,
  SameAsLinkStatus,
  SameAsProposalReason,
} from './concept/same-as.js';
export {
  confirmSameAsLink,
  // `declineSameAsLink` was omitted from this barrel when `'declined'` landed
  // (`ol-egov.141.33` [TRIAGE-5]) — added here so F8.4a's identity section
  // (`ol-egov.141.41` [TRIAGE-6], `packages/plugin/src/registry/
  // same-as-identity.ts`) can call it through `olea-core` rather than a deep
  // import. `index.ts` is a shared barrel (this repo's own concurrent-lanes
  // note); this is a one-line, additive re-export of an already-ratified
  // function, not a new capability.
  declineSameAsLink,
  isSameAsLinkRecord,
  listSameAsLinkRecords,
  // `proposeSameAsFromMintCollisions` is the mint-time half of the collision-to-proposal step
  // (`[D-295 / CPT-D2]`, `ol-egov.141.89.3.4` [ILB-CPT-4]) — added here so `packages/plugin/src/
  // concept/wiring.ts`'s `readConceptsAndRelations` can wire it into the real ingestion tick
  // through `olea-core` rather than a deep import, the same reasoning `declineSameAsLink`'s own
  // comment above gives.
  proposeSameAsFromMintCollisions,
  proposeSameAsLink,
  SAME_AS_LINK_FOLDER,
  sameAsLinkRecordPath,
  severSameAsLink,
} from './concept/same-as.js';
// The confirmed same-as link's first READ consumer (`ol-2zfj.86` ONT-R1, F8.6) — a pure,
// read-time view over concept-like records and relation-cache records, never a write. See
// `./concept/same-as-consumer.js`'s module doc for the canonical-key rule and why.
export type {
  ResolveConceptsWithSameAsResult,
  SameAsResolvableConcept,
} from './concept/same-as-consumer.js';
export {
  buildSameAsKeyRedirect,
  canonicalKeyForLink,
  resolveConceptsWithSameAsLinks,
  resolveRelationCacheRecordsWithSameAsLinks,
} from './concept/same-as-consumer.js';
// Concept size (`[D-066]`, component register row 1.3) — a deterministic,
// material-grounded floor read by two named consumers outside this package:
// honest scope counting (F8.1, F8.3) and session composition (F2.17). See
// `./concept/size.js`'s module doc for what it is and is not.
export type {
  ConceptMaterialExtent,
  ConceptSize,
  ConceptSizeBand,
  ReadConceptExtentInput,
} from './concept/size.js';
export {
  COARSE_EXTENT_FLOOR,
  conceptRecordExtent,
  conceptRecordSize,
  countPassagesByTeachingEvent,
  deriveConceptSize,
  readConceptExtent,
  readConceptSize,
  type TeachingEventResolver,
} from './concept/size.js';
export type { ConceptRecord, ConceptTier, ExtractConceptsOptions } from './concept/types.js';
// C7.8's course lifecycle (`[D-098]`, `ol-0r92.7`): the BEGINNING slice —
// detection proposes, never creates (point 1) — plus the mapping shape and
// its uid-silent re-map / genuine-scatter check. `packages/plugin/src/
// main.ts` is the one production caller, additive same as `courseFromPath`
// above: neither `lifecycle.ts` nor `mapping.ts` is touched by this export.
export type { CourseDetectionProposal } from './course/lifecycle.js';
export { detectCourseProposals } from './course/lifecycle.js';
export type {
  CourseMapping,
  CourseRemapResult,
  CourseRootSnapshot,
} from './course/mapping.js';
export { buildCourseMapping, pathInCourseMapping, recomputeCourseRoot } from './course/mapping.js';
export type {
  CountCauseEvent,
  CountCauseKind,
  CountReceiptLine,
  PopulationCountStep,
} from './coverage/count-cause.js';
export { checkCountCauseAttribution, countReceiptsBetween } from './coverage/count-cause.js';
export type { CoverageGateOptions } from './coverage/gate.js';
export { coverageGateOptionsOf } from './coverage/gate.js';
export { buildCoursePopulation, buildCoursePopulations } from './coverage/population.js';
export {
  conceptEvidenceFromAttainment,
  conceptEvidenceOfAttainment,
  conceptExtractionOfScopeSource,
  declarationsFromOutcomeRecords,
  populationReadingOfManifest,
  populationReadingOfScopeSource,
} from './coverage/readers.js';
// The standing views' population record and per-unit coverage
// (`ol-egov.141.89.11.4`; the chain spec's sections 2.1 and 2.2) — see
// `./coverage/population.ts` for the rules, `./coverage/readers.ts` for the
// production inputs and `./coverage/gate.ts` for how a set of course
// populations feeds `gap/coverage.js`'s `declaredUnits`/`declaredScopeUnknown`
// gate options (above). No production caller supplies this yet
// (`ol-egov.141.89.11.19`'s module doc; `ol-egov.141.89.11.5` wires it).
export type {
  ConceptEvidenceState,
  CountedUnit,
  CoursePopulation,
  CoursePopulationInput,
  DeclarationAlignment,
  DeclaredUnitCoverage,
  DenominatorSource,
  DenominatorState,
  ExhaustiveWithholdReason,
  PopulationConceptInput,
  PopulationCounts,
  PopulationDeclarationInput,
  PopulationDenominator,
  PopulationDocumentInput,
  PopulationExtractionState,
  PopulationExtractionSummary,
  PopulationInstrumentInput,
  PopulationInstrumentStanding,
  PopulationProcessingPass,
  PopulationReading,
  PopulationReadingState,
  PopulationReadingSummary,
  PopulationSourceInput,
  UnitMaterialCounts,
  UnitMaterialState,
  UnitSupportCounts,
  UnitSupportState,
} from './coverage/types.js';
export { addDays, daysBetween } from './dates.js';
// `[D-432]` (`ol-egov.141.89.7.25`): the per-basis switch for the reading-based ranking bases,
// default off, and the lexical-fallback label. See evidence-edge/basis-switch.ts's module doc.
export type {
  BasisGateInput,
  BasisGateRecord,
  BasisGateVerdict,
  BasisOffReason,
  BasisSourceAttribution,
  BasisSourceAttributions,
  BasisSwitches,
  BasisSwitchState,
  ConceptBasisReading,
  EvidenceSource,
  FallbackCause,
  GateRecordRefusal,
  HeldOutCellCounts,
  HeldOutCellShortfall,
  HeldOutExposureEvent,
  HeldOutExposureRecord,
  HeldOutLook,
  HeldOutLookStanding,
  PerBasisGateCondition,
  PostHocReason,
} from './evidence-edge/basis-switch.js';
export {
  attributeBasisSources,
  classifyHeldOutLook,
  describeBasisSwitch,
  edgeEvidenceSource,
  HELD_OUT_CELL_MINIMUMS,
  heldOutCellShortfall,
  NO_BASIS_GATE,
  NO_HELD_OUT_EXPOSURE,
  PER_BASIS_GATE_PREREGISTRATION,
  RANKING_BASES,
  readConceptBasis,
  resolveBasisSwitches,
} from './evidence-edge/basis-switch.js';
// The concept↔assessment evidence edge (knowledge model §5, F4.2, P5-T03) — a
// pure projection over past-paper citations and the assessments Base, never
// stored. See evidence-edge/types.ts's module doc for the edge shape and the
// two places the knowledge model is silent.
export {
  buildConceptAssessmentEdges,
  resolveCitations,
  UnresolvableCitationError,
} from './evidence-edge/build.js';
export type {
  BuildConceptAssessmentEdgesOptions,
  BuildConceptAssessmentEdgesResult,
  ConceptAssessmentEdge,
  EvidenceQuestionCitation,
} from './evidence-edge/types.js';
export type { DocxFigureCueResult } from './extract/docx.js';
export { docxExtractor, docxFigureCue } from './extract/docx.js';
// The office-image combine-cue's shared candidate shape (`ol-egov.141.89.8.26`,
// `[D-324]`) — see `embedded-image.ts`'s own module doc.
export type { EmbeddedRasterImage, PageEmbeddedImages } from './extract/embedded-image.js';
export type {
  DiscoverEmbeddedSourcesResult,
  ResolvedEmbed,
  UnresolvedEmbed,
} from './extract/embeds.js';
export { discoverEmbeddedSources } from './extract/embeds.js';
// The running-head/page-number furniture detector (SCAN-1, ol-738i): is a
// page's own decoded, threshold-clearing text actually content, or a
// repeated header/footer/folio? See furniture.ts's module doc.
export {
  applyFurnitureDetection,
  findRunningHeadLines,
  furnitureStrippedCharCount,
  isPageNumberLine,
  RUNNING_HEAD_MIN_PAGES,
} from './extract/furniture.js';
// The standing check on the extractor interface: no success with zero yield (N-013).
export {
  assertHonestExtraction,
  extractionYieldViolations,
  guardExtractor,
  SilentExtractionError,
} from './extract/guard.js';
export { imageExtractor } from './extract/image.js';
export { pdfExtractor } from './extract/pdf.js';
// Is what came out of a page actually text? (ol-s3xa, ol-x1ch.)
export {
  classifyPageText,
  controlCharShare,
  isPlausiblePageText,
  isReachedButUnreadable,
  MAX_CONTROL_CHAR_SHARE,
} from './extract/plausibility.js';
export type { PptxFigureCueSlide } from './extract/pptx.js';
export { pptxExtractor, pptxFigureCue } from './extract/pptx.js';
export { EXTRACTORS, extractFromVault, formatFromExtension } from './extract/registry.js';
export {
  DEFAULT_TEXT_LAYER_CHAR_THRESHOLD,
  routePage,
} from './extract/threshold.js';
// D-465 (`ol-egov.141.89.8.49`, wired by `ol-egov.141.89.8.55`): the lecture-transcript reader and
// the `'transcript'` ingestion job kind.
export type {
  TranscriptFormat,
  TranscriptFormatResolution,
  TranscriptPart,
  TranscriptReadFailure,
  TranscriptReadResult,
} from './extract/transcript.js';
export {
  declaresTranscript,
  describeTranscriptFailure,
  isTranscriptFormat,
  isTranscriptRole,
  READABLE_TRANSCRIPT_FORMATS,
  readTranscriptFromVault,
  readTranscriptText,
  resolveTranscriptFormat,
  TRANSCRIPT_FORMATS,
  TRANSCRIPT_PART_MAX_CHARS,
  TRANSCRIPT_PART_RULE_VERSION,
  TRANSCRIPT_READER_VERSION,
  transcriptPartsToUnits,
} from './extract/transcript.js';
// `ol-egov.141.89.1.64` (D-465): uncertain-evidence flags and the per-claim eligibility rule.
export type {
  ClaimEligibility,
  SlideSpeechOutcome,
  TranscriptFlagKind,
  TranscriptFlagOptions,
  TranscriptFlagSpan,
  TranscriptPartFlags,
} from './extract/transcript-flags.js';
export {
  claimEligibility,
  flagTranscriptPart,
  reconcileSlideAndSpeech,
  slideCorrectionCues,
  TRANSCRIPT_FLAG_KINDS,
} from './extract/transcript-flags.js';
export type {
  CharRange,
  EmbeddedInNote,
  ExtractedUnit,
  ExtractionOutcome,
  ExtractionResult,
  ExtractOptions,
  Extractor,
  ExtractorInput,
  PageExtraction,
  PageTextLayer,
  Provenance,
  RouteDecision,
  SourceFormat,
  SourceLocation,
} from './extract/types.js';
export { parseFrontmatter } from './frontmatter/parse.js';
export { readList, readScalar, readWikilinks } from './frontmatter/read.js';
export { serializeFrontmatter, setEntryValue } from './frontmatter/serialize.js';
export type {
  EntryNode,
  Frontmatter,
  FrontmatterNode,
  InterpretedValue,
  PassthroughNode,
} from './frontmatter/types.js';
export { isFrontmatterLossless } from './frontmatter/types.js';
// The gap and coverage views (F4.3, F4.5, F4.9, F4.10; P5-T06a), with
// ol-cvsc's scope statement folded in. Pure projection over the oracle
// ranking, mastery, and what tier-3 extraction actually read — see
// gap/build.ts's module doc for the three gap classes and why they are three,
// and gap/coverage.ts for why an unread source may never look like a zero.
export type {
  BuildGapViewInput,
  ConceptMaterialPresence,
  GapAffordance,
  GapClass,
  GapCourseView,
  GapRow,
  GapViewModel,
} from './gap/build.js';
export {
  affordancesFor,
  allGapRows,
  buildGapView,
  buildMaterialPresence,
  classifyGap,
} from './gap/build.js';
export type {
  CoverageScope,
  CoverageScopeSource,
  SourceConceptExtraction,
  SourceReadingCompleteness,
  SourceReadState,
  SourceRecordReading,
  SummariseCoverageScopeOptions,
} from './gap/coverage.js';
export {
  readRecordOf,
  readStateOf,
  sourcesInState,
  summariseCoverageScope,
} from './gap/coverage.js';
// [ILB-ATT] Whether a concept's demand rule is currently met
// (`ol-egov.141.89.9.4`) — see `./gap/demand.js`'s own module doc.
// `unmetDemandsByConcept` is the gap view's unmet-demand reader (`ol-egov.141.89.2.27`, `[D-437]`);
// `packages/plugin/src/gap/provider.ts` reaches it through here (`ol-egov.141.89.2.31`).
export type {
  DemandRule,
  DemandsMetInput,
  DemandsMetReading,
  UnmetDemandsInput,
} from './gap/demand.js';
export { demandsMetNow, unmetDemandsByConcept } from './gap/demand.js';
export type { AssessmentFormat, ReadinessFactors, ReadinessOptions } from './gap/readiness.js';
export {
  assessmentFormatOf,
  DEFAULT_MCQ_RECOGNITION_WEIGHT,
  readinessFactorsFor,
} from './gap/readiness.js';
// F6.2's cross-course scope reading (`[D-076]` round 2, "Can she see where she
// stands against everything, not one course at a time?"; `ol-a83u` [SCP-1]).
// Places every running course's own `../scope/grove.js#GroveCourseModel` side
// by side — never sums or ranks (F8.3, C5.7) — and was previously reachable
// only from inside `packages/core` because `ol-a83u`'s `owns` stopped at
// `gap/`; `ol-4qvc` widens the barrel so `packages/plugin` can wire it in.
export type { CourseScopeReading, CrossCourseScopeOverview } from './gap/scope-overview.js';
export { buildCrossCourseScopeOverview } from './gap/scope-overview.js';
export type { CardAuthorship, ClassifiedCard, StyleProfile } from './generate/style-profile.js';
export {
  computeStyleProfile,
  DEFAULT_STYLE_PROFILE,
  MIN_SAMPLE_FOR_PROFILE,
} from './generate/style-profile.js';
// The generation-side [D-101] consumers (F3.8 voice fidelity, F3.9 card-style
// profile; `[D-008]` transient personalization context, `ol-p3t07c`). Pure,
// bounded projections in the same shape as `misconception/digest.js` — see
// each file's own module doc for the F1/F3 boundary and the shed line.
export type {
  AssembleVoiceExemplarsOptions,
  ClassifiedPassage,
  PassageAuthorship,
  PassageCurationAuthority,
  VoiceExemplars,
} from './generate/voice-sources.js';
export { assembleVoiceExemplars } from './generate/voice-sources.js';
// `[D-437]` `ol-egov.141.89.2.26` (B4): the code check of a drafted question's demand against what
// the request asked (design section 4.4), and the invalid-draft defect it adds. Caller:
// `packages/plugin/src/generation/demand-target.ts`, from both materialisers at accept time. (The
// rest of `./generation/authoring-outcome.js`, `classifyAuthoringOutcome`, is still not wired.)
export type {
  AuthoringDraftDefect,
  DemandMismatchDefect,
  DraftedDemandDisposition,
  DraftedDemandFacts,
} from './generation/authoring-outcome.js';
export { judgeDraftedDemand } from './generation/authoring-outcome.js';
// `[D-323]`'s repeated-failure instrument-standing check (`ol-egov.141.89.6.4`): rides
// `misconception/confusion-routing.js`'s own `evaluateConfusionRouting` decision rather than
// adding a second trigger — see `instrument-standing.ts`'s own module doc. Re-exported so the
// review-side caller (`packages/plugin/src/review/session.ts`) can build the check's input and
// read its outcome by name, the same reason `ConfusionRoutingInput`/`ConfusionRoutingOfferKind`
// are re-exported alongside `confusion-routing.js` below.
export type {
  InstrumentStanding,
  InstrumentStandingConcern,
  NotRepeatedFailureOutcome,
  RepeatedFailureStandingCheckInput,
  RepeatedFailureStandingOutcome,
  RouteToItemRepairOutcome,
  StandingClearOutcome,
} from './generation/decision-records/instrument-standing.js';
export {
  CLEAN_INSTRUMENT_STANDING,
  evaluateRepeatedFailureStandingCheck,
  INSTRUMENT_STANDING_CONCERNS,
} from './generation/decision-records/instrument-standing.js';
// `[D-238]`/GEN-3's generation-call policy (`ol-egov.127`, `ol-2zfj.63`
// [GEN-3.1]): which kind is primary (F4.8's format match else F2.14's
// recorded preference), the ingestion-queue job payload shape and its
// (course, concept, kind) idempotency key, and the `'generation'` job-kind
// dispatcher. Was deliberately NOT exported when GEN-3.1 landed (concurrent
// lanes were touching this one barrel file), which forced
// `packages/plugin/src/ingestion/generation-queue.ts` to re-declare a
// mirror of this logic to run the policy at all; `ol-2zfj.137` [GEN-3.6]
// opened the barrel and deleted that mirror.
export type { BuildGenerationJobPayloadInput, GenerationJobKeyInput } from './generation/job.js';
export {
  buildGenerationJobPayload,
  generationJobContentHash,
  generationJobIdentityString,
} from './generation/job.js';
export type { GenerationAwareJobRunnerDeps } from './generation/job-runner.js';
export { createGenerationAwareJobRunner } from './generation/job-runner.js';
export type { PrimaryKindInput } from './generation/primary-kind.js';
export { DEFAULT_PRIMARY_KIND_FLOOR, primaryKindFor } from './generation/primary-kind.js';
// `./generation/triggers.js`'s further-call rules (top-band, format-ask,
// deck-served-out-or-lapsed, repeated-rejection) plus the policy engine that
// runs all four and dedups by instrument kind — GEN-3.5 (`ol-2zfj.136`)
// opens this half of the barrel, so
// `packages/plugin/src/ingestion/further-generation-triggers.ts` can import
// the real thing instead of the mirror it carried while this stayed closed.
export type {
  DeckServedOutOrLapsedTriggerInput,
  FormatAskTriggerInput,
  GenerationTriggerSignals,
  OtherKindInput,
  RepeatedRejectionTriggerInput,
  TopBandTriggerInput,
} from './generation/triggers.js';
export {
  deckServedOutOrLapsedTrigger,
  evaluateGenerationTriggers,
  formatAskTrigger,
  otherKindToDraft,
  repeatedRejectionTrigger,
  topBandTrigger,
} from './generation/triggers.js';
export type {
  GenerationJobPayload,
  GenerationTrigger,
  GenerationTriggerKind,
} from './generation/types.js';
export { isGenerationJobPayload } from './generation/types.js';
// `[D-482]`: the declared bound and typed failure reasons for every grading call.
export type {
  BoundedCallOptions,
  BoundedCallReason,
  BoundedRetryOptions,
} from './grading/boundedCall.js';
export {
  BoundedCallError,
  boundedCall,
  boundedCallWithRetries,
  CORRECTNESS_OVERALL_BOUND_MS,
  classifyGradingCallFailure,
  GRADING_CALL_BOUNDS,
} from './grading/boundedCall.js';
// `[D-077]`'s content-store minting seam for the SOLO grading pipeline
// (`ol-0r92.1` / `ol-0r92.10`) — see explainBackSolo.ts's module doc for why
// this is the one impure export in that file. `ol-cqz8` widens this block to
// the rest of the module's API (`gradeSolo`, `acceptSoloGrading`,
// `buildExplainBackGradeReviewFields`, ...) so a plugin-side caller can wire
// the SOLO pipeline without a deep import — the gap `explainBackSolo.ts`'s
// own module doc names as blocking `ol-cqz8` specifically.
export type {
  AcceptedSoloGrading,
  BuildExplainBackGradeReviewFieldsInput,
  ExplainBackGradeReviewFields,
  ExplainBackSoloWireRequest,
  ExplainBackSoloWireResponse,
  GradeSoloInput,
  GroundedSoloGrading,
  MintSoloGradingContentInput,
  PendingSoloGrading,
  SoloArtifactProvenance,
  SoloGradingTelemetrySummary,
  SoloJudgeCaller,
} from './grading/explainBackSolo.js';
export {
  acceptSoloGrading,
  buildExplainBackGradeReviewFields,
  discardSoloGrading,
  gradeSolo,
  groundSoloResponse,
  summarizeSoloGradingForTelemetry,
  writeSoloGradingContent,
} from './grading/explainBackSolo.js';
// The explain-back grading pipeline: pre-check -> (maybe) model call ->
// citation grounding -> accept step (ol-p4t02).
export type {
  AcceptedExplainBackGrading,
  CitedIssue,
  CitedIssueKind,
  ExplainBackGradingWireResponse,
  ExplainBackJudgeWireRequest,
  GradeExplainBackInput,
  GradingTelemetrySummary,
  GroundedGrading,
  JudgeCaller,
  MisconceptionCandidate,
  PendingExplainBackGrading,
  RestatementFinding,
  SourceBlockRef,
} from './grading/gradingPipeline.js';
export {
  acceptExplainBackGrading,
  discardExplainBackGrading,
  gradeExplainBack,
  groundCitations,
  summarizeGradingForTelemetry,
  toWireMisconceptionDigest,
  UnusableGradingInputError,
} from './grading/gradingPipeline.js';
// Mechanical answer-vs-source overlap pre-check, upstream of Slot J (ol-nvdk).
// Record-only since [D-138] deleted the gating threshold — see the module.
export type {
  OverlapMeasurement,
  RestatementOverlapEvidence,
  RestatementPrecheckInput,
  RestatementPrecheckOptions,
} from './grading/restatementOverlap.js';
export {
  measureAnswerSourceOverlap,
  precheckRestatement,
  toRestatementOverlapEvidence,
} from './grading/restatementOverlap.js';
// The production `JudgeCaller` (`ol-drfy`): builds the frozen
// `explain-back.judge.v1` envelope, but leaves the HTTP call itself to an
// injected `WorkerTaskTransport` — the same seam `WorkerEmbeddingProvider`
// uses. Grounding stays in `gradeExplainBack`/`groundCitations` above; this
// class only marshals the request/response faithfully.
export type { WorkerJudgeCallerDeps } from './grading/workerJudgeCaller.js';
export {
  createWorkerJudgeCaller,
  EXPLAIN_BACK_JUDGE_CONTRACT_VERSION,
  EXPLAIN_BACK_JUDGE_TASK_ID,
  WorkerJudgeError,
} from './grading/workerJudgeCaller.js';
// The production `SoloJudgeCaller` for `explain-back.solo.v1` (`ol-95vv.2`),
// mirroring `createWorkerJudgeCaller` immediately above — `ol-cqz8` is the
// first plugin-side composition of this port (`grading/wiring.ts`'s own
// `GradingWiring`, mirroring how it already composes `createWorkerJudgeCaller`).
export type { WorkerSoloJudgeCallerDeps } from './grading/workerSoloJudgeCaller.js';
export {
  createWorkerSoloJudgeCaller,
  EXPLAIN_BACK_SOLO_CONTRACT_VERSION,
  EXPLAIN_BACK_SOLO_TASK_ID,
  WorkerSoloJudgeError,
} from './grading/workerSoloJudgeCaller.js';
// Question-shaped heading detection (F2.10, `ol-f210bead`) — the detection
// half only. See heading-offer/detect.ts's module doc for the rules, the
// "has no card" coverage window, and the wiring seam this stops short of.
export { detectHeadingOffers, isQuestionShapedHeading } from './heading-offer/detect.js';
export { demandCues, demandForHeading } from './heading-offer/operation.js';
export type { HeadingOfferCandidate, HeadingQuestionRule } from './heading-offer/types.js';
export type {
  DocumentLedger,
  DocumentLedgerRow,
  InstrumentLocations,
  SessionLedger,
  SessionLedgerItem,
} from './history/index.js';
// The History ledger projections ([D-102], `ol-0r92.53`) — read-only folds
// over the review log into the per-document and per-session shapes. F6.11
// ([D-227]) now writes the clause these serve, but no view, command or
// registered surface reads them yet. They landed first so the clause was
// ratified against a shape known to be derivable, and so the two facts the log CANNOT supply (a document path on any event; any
// session identity at all) are visible in code rather than discovered during
// the build. See history/types.ts's module doc.
export {
  documentPathOf,
  foldDocumentLedger,
  foldSessionLedgers,
  ledgerInstrumentId,
} from './history/index.js';
export {
  backoffDelayMs,
  classifyHeadroom,
  EXHAUSTED_HEADROOM_THRESHOLD,
  type HeadroomBand,
  MAX_ATTEMPTS,
  MAX_BACKOFF_MS,
  MAX_PACING_DELAY_MS,
  MIN_BACKOFF_MS,
  MIN_PACING_DELAY_MS,
  nextUtcMidnightMs,
  PACING_HEADROOM_THRESHOLD,
  pacingDelayMs,
  spendFromWorkflowAllowance,
  workflowAllowanceExhausted,
} from './ingestion/budget.js';
export { type EngineDeps, IngestionQueueEngine, type TickResult } from './ingestion/engine.js';
export {
  DEFAULT_ENQUEUE_DEBOUNCE_POLICY,
  ENQUEUE_DEBOUNCE_MS,
  type EnqueueDebounceDecision,
  type EnqueueDebouncePolicy,
  evaluateEnqueueDebounce,
} from './ingestion/enqueue-debounce.js';
export type {
  EmptyExtractionReport,
  ExtractedUnitSink,
  ExtractionJobPayload,
  ExtractionRunnerDeps,
  JobEnqueuer,
} from './ingestion/extraction-runner.js';
export {
  createExtractionJobRunner,
  deferredEnqueuer,
  isExtractionJobPayload,
} from './ingestion/extraction-runner.js';
export { hashContent, hashText } from './ingestion/hash.js';
export type {
  TranscriptJobPayload,
  TranscriptRunnerDeps,
} from './ingestion/transcript-job.js';
export {
  buildTranscriptEnqueueInput,
  createTranscriptAwareJobRunner,
  isTranscriptJobPayload,
  isTranscriptKind,
  TRANSCRIPT_WORKFLOW_VERSION,
} from './ingestion/transcript-job.js';
export type {
  Clock,
  DeferReason,
  DeviceCapability,
  DrainBlockedReason,
  EnqueueInput,
  EnqueueResult,
  JobRunner,
  JobRunnerView,
  JobRunOutcome,
  JobStatus,
  PersistedJob,
  PersistedQueue,
  QueueSnapshot,
  QueueStore,
  RandomSource,
} from './ingestion/types.js';
// `[D-326]`'s per-source-revision completeness record (`ol-egov.141.89.8.4`
// [ILB-PER-4]) — reading status and concept-extraction status tracked apart,
// per per.md section 3. `vision-page-runner.ts` (`packages/plugin`) reads
// these exported names now rather than mirroring them locally (see that
// file's own module doc). No durable store exists yet for `UnitManifest`
// itself — that stays a later wiring decision, unchanged by this export.
export {
  type AbsenceGrounding,
  absenceGroundingFor,
  hasPendingUnits,
  isFullyRead,
  markConceptExtractionComplete,
  newPendingEntry,
  stableUnitId,
  withEntry,
  withReadingState,
} from './ingestion/unit-manifest/manifest.js';
export type {
  ConceptExtractionState,
  UnitFailedReason,
  UnitManifest,
  UnitManifestEntry,
  UnitPendingReason,
  UnitProducerProvenance,
  UnitReadingState,
  UnitReadMethod,
  UnitUnreadableReason,
} from './ingestion/unit-manifest/types.js';
// F6.5's observed-pattern insights (`ol-p6t04` / P6-T04). Detectors only — every
// sentence lives in packages/plugin's today/copy.ts, in one enumerable list,
// because the phrasing is David's to review before ship.
export type {
  ConceptCourses,
  CourseEffort,
  CourseFloorShare,
  EffortInput,
  EffortInsight,
  EffortMeasured,
  InsightId,
  InsightResult,
  InsightStatus,
  InsightsInput,
  InsightsSummary,
  SpacingInsight,
  SpacingMeasured,
} from './insights/index.js';
export {
  ATTENDANCE_RATIO,
  buildInsights,
  CONCENTRATION_RATIO,
  detectEffortImbalance,
  detectSpacing,
  impliedAssessmentDays,
  MIN_COURSES_WITH_FLOOR_SHARE,
  MIN_GAP,
  MIN_REVIEWS,
  MIN_SPAN_DAYS,
  MIN_TIMED_REVIEWS,
  PRE_ASSESSMENT_WINDOW_DAYS,
  SHORTFALL_RATIO_K,
} from './insights/index.js';
// Per-course spacing (standing-views spec §2.3): `insights/index.js` above
// re-exports only the pooled `detectSpacing`; this reads `spacing.js` directly
// for the per-course reading, the same additive-barrel precedent `retrospective/
// types.js` below uses rather than widening `insights/index.ts` mid-lane.
export type { CourseSpacingReading } from './insights/spacing.js';
export { detectSpacingByCourse } from './insights/spacing.js';
// Instrument formats in the vault (F2.1, F2.15, C5.3). Q&A/cloze target an
// Obsidian SR plugin's default syntax; MCQ is Olea's own block. Both parse and
// write through the round-trip engine above and nowhere else.
export type {
  CardAnchor,
  CreateClozeCardInput,
  CreateClozeCardResult,
  CreateQaCardInput,
  CreateQaCardResult,
  StampQaCardBlockIdOptions,
  StampQaCardBlockIdResult,
} from './instrument/card-format.js';
export {
  createClozeCard,
  createQaCard,
  MULTI_LINE_REVERSED_SEPARATOR,
  MULTI_LINE_SEPARATOR,
  parseCards,
  // The MCQ-block-invalid-report sibling (`ol-egov.141.89.9.4`): the same
  // walk `parseCards` above does, with the rejected blocks kept rather than
  // dropped. See `./instrument/card-format.js`'s own module doc.
  parseCardsWithInvalid,
  SINGLE_LINE_REVERSED_SEPARATOR,
  SINGLE_LINE_SEPARATOR,
  SR_DEFAULT_DECK_TAG,
  stampQaCardBlockId,
} from './instrument/card-format.js';
// `[D-181 / CITE-2]`'s passage-citation sidecar (`ol-2zfj.52`) — a generated instrument's
// PDF/PPTX page/section citation, kept under `.olea/citations/` and keyed by the `[D-177]`-frozen
// instrument id, never written into her notes. `./session/enumerate.js` reads it into
// `VaultInstrumentRecord.sourceProvenance`; the write side (draft-time, `generation/materialize-mcq.ts`
// in the plugin repo) is not yet wired — see that module's own doc for the exact insertion point.
export type {
  CitationFreshnessState,
  CitationInputNote,
  CitationRecord,
  InstrumentCitation,
} from './instrument/citation-store.js';
export {
  CITATION_RECORD_SCHEMA_VERSION,
  CITATION_STORE_FOLDER,
  citationStorePath,
  classifyCitationFreshness,
  isCitationInputNoteList,
  isCitationRecord,
  readInstrumentCitation,
  readInstrumentCitationRecord,
  renameCitationSourcePath,
  writeInstrumentCitation,
} from './instrument/citation-store.js';
// `[IL-D8]`/`[D-292]`/`[D-351]` (`ol-2zfj.147`) — a passage citation's current-validity read: a
// pure derived four-state classification (`'current'`/`'superseded'`/`'pending'`/`'unknown'`) over
// `./instrument/citation-store.js`'s own fields plus an optional `[D-351]` pending-revalidation
// signal, never a new persisted field. `./study-session/compose.js`'s citation-validity withholding
// (`[D-330]`) is this barrel's one production-shaped consumer so far.
export type {
  CitationValidityEvidence,
  CitationValidityResult,
  CitationValidityStatus,
  PendingRevalidationEvidence,
} from './instrument/citation-validity.js';
export { citationValidityStatus } from './instrument/citation-validity.js';
// Cloze identity (D-030, D-107, `ol-k7eg`) — the frontmatter-map stamping
// path for the one instrument type that cannot carry a visible marker.
export type { ClozeIdAnchor } from './instrument/cloze-identity.js';
export {
  CLOZE_ID_FRONTMATTER_KEY,
  clozeMapKey,
  readClozeId,
  stampClozeId,
} from './instrument/cloze-identity.js';
// C5.3 / `[D-090]`'s deleted-id repair, the MATCHING half (`ol-v7r5.91`): given a previous and a
// current vault enumeration, finds every id that disappeared and pairs it with the candidates
// `./repair.js`'s `resolveInstrumentRepair` is allowed to test it against. Caller: `review/
// open-session.ts` (plugin repo), which keeps the previous enumeration in memory between opens
// (see that module's `createReviewSessionOpener`) — no persisted snapshot store.
export type {
  CurrentInstrumentSnapshot,
  DeletedInstrumentMatch,
  MatchDeletedInstrumentIdsInput,
} from './instrument/deleted-id-match.js';
export { matchDeletedInstrumentIds } from './instrument/deleted-id-match.js';
export type {
  InstrumentDemandReading,
  InstrumentResponseForm,
} from './instrument/demand-reading.js';
export {
  classifyInstrumentDemand,
  projectInstrumentDemands,
  readInstrumentDemand,
  responseFormOf,
} from './instrument/demand-reading.js';
// `[D-220 / DIST-3]`'s distractor-provenance sidecar (`ol-egov.109`, `ol-0r92.52`) — beside the
// citation sidecar above, keyed the same way. Write side: `generation/materialize-mcq.ts` (plugin
// repo) at accept time, from `DraftQuestion.distractorGrounding`. Read side: `review/queue-adapter.ts`
// (plugin repo), matched by presented option text (F2.15 reshuffles positions every showing).
export type {
  DistractorProvenance,
  DistractorProvenanceEntry,
  DistractorProvenanceRecord,
} from './instrument/distractor-provenance-store.js';
export {
  DISTRACTOR_PROVENANCE_RECORD_SCHEMA_VERSION,
  DISTRACTOR_PROVENANCE_STORE_FOLDER,
  distractorProvenanceStorePath,
  isDistractorProvenanceRecord,
  readDistractorProvenance,
  writeDistractorProvenance,
} from './instrument/distractor-provenance-store.js';
// C5.3 / `[D-090]`'s duplication rule, pure half (`ol-v7r5.84`): the losing copy of a duplicated
// item id is withheld and gets a confirmation entry. Caller: `review/open-session.ts` (plugin repo),
// which persists the entries in `review/duplication-confirmation-store.ts` (`[D-380]`, `ol-v7r5.88`).
export type {
  DuplicationCollision,
  DuplicationConfirmationQueueEntry,
  DuplicationConfirmationReason,
  DuplicationConfirmationStatus,
  ResolveInstrumentDuplicationsInput,
  ResolveInstrumentDuplicationsResult,
} from './instrument/duplication.js';
export { resolveInstrumentDuplications } from './instrument/duplication.js';
export type {
  InsertMcqInput,
  InsertMcqResult,
  McqFields,
  McqParseResult,
  McqSerializeOptions,
  StampMcqIdOptions,
  StampMcqIdResult,
  StampMcqPredecessorResult,
} from './instrument/mcq-format.js';
export {
  formatMcqPaperOrigin,
  insertMcqBlock,
  MCQ_FENCE_INFO,
  MCQ_FIELD_PAPER_ORIGIN,
  MCQ_FIELD_PREDECESSOR,
  parseMcqBlocks,
  parseMcqPaperOrigin,
  serializeMcq,
  serializeMcqInstrument,
  stampMcqId,
  stampMcqPaperOrigin,
  stampMcqPredecessor,
} from './instrument/mcq-format.js';
export type { GeneratedMcqCandidate } from './instrument/mcq-generated.js';
export { acceptGeneratedMcq } from './instrument/mcq-generated.js';
export type {
  McqPresentation,
  McqPresentationOption,
  PresentableMcq,
} from './instrument/mcq-present.js';
export { mathRandomSource, presentMcq } from './instrument/mcq-present.js';
// `[D-407]` for a flashcard (`ol-egov.141.89.7.114`, sheet v87 row 5): a handed-off card's paper and
// slot, kept under `.olea/paper-origins/` keyed by the card's instrument id, since a card's format has
// no field line. Written by `./oracle/paper-store.js`'s `handOffPaperItem`; see the module's own doc.
export type {
  InstrumentPaperOrigin,
  PaperOriginRecord,
} from './instrument/paper-origin-store.js';
export {
  isPaperOriginRecord,
  PAPER_ORIGIN_RECORD_SCHEMA_VERSION,
  PAPER_ORIGIN_STORE_FOLDER,
  paperOriginStorePath,
  readInstrumentPaperOrigin,
  removeInstrumentPaperOrigin,
  writeInstrumentPaperOrigin,
} from './instrument/paper-origin-store.js';
// `[D-394]` choice 2's "answered" half: success derived at read time from an abstract qualifying
// review-log event, never stored. Wiring the real review-log schema to this shape is a Class C
// change this bead does not make — see `probe-outcome.ts`'s own module doc.
export type { ProbeOutcome, QualifyingProbeReviewEvent } from './instrument/probe-outcome.js';
export { deriveProbeOutcome, probeSucceeded } from './instrument/probe-outcome.js';
// `[D-394]` choice 2's "shown" half (`ol-v7r5.74`) — a write-once sidecar, sibling to the
// distractor-provenance and citation sidecars above, keyed the same way. No production caller yet
// (F2.24's own offer flow is not wired into a live session path by this bead — see that bead's
// close evidence).
export type { PresentedProbeRecord } from './instrument/probe-presentation-store.js';
export {
  isPresentedProbeRecord,
  isProbeShown,
  PROBE_PRESENTATION_RECORD_SCHEMA_VERSION,
  PROBE_PRESENTATION_STORE_FOLDER,
  probePresentationStorePath,
  readProbePresentation,
  writeProbePresentation,
} from './instrument/probe-presentation-store.js';
// F2.16's rating mapping — one pure function per instrument type. Easy is
// absent from `McqRating` by type, and explain-back has no mapper at all;
// `loggedRating` is the single site where "no rating" becomes the log's null.
export type {
  CardReviewOutcome,
  ExplainBackOutcome,
  McqRating,
  McqReviewOutcome,
  RatingMapping,
  ReviewOutcome,
  SchedulableInstrumentType,
} from './instrument/rating.js';
export {
  loggedRating,
  mapCardRating,
  mapMcqRating,
  mapReviewOutcome,
  RATING_MAPPERS,
} from './instrument/rating.js';
// C5.3 / `[D-090]`'s deleted-id repair, the DECISION half (`ol-v7r5.91`, `ol-v7r5.86`): a
// single-candidate near-certainty test (byte-identical text, same file, id unclaimed). Shares its
// non-silent shape with `./duplication.js`'s `DuplicationConfirmationStatus`. Caller: `review/
// open-session.ts` (plugin repo) — see `./deleted-id-match.js`'s own doc for the matching half that
// finds candidates to test, and `[D-392]`'s several-candidates rule (`repair-choice.ts`, plugin
// repo) for what happens when this test alone is not enough to decide silently.
export type {
  DeletedInstrumentRecord,
  RepairCandidate,
  RepairConfirmationQueueEntry,
  RepairConfirmationReason,
  RepairDuplicationOutcome,
  RepairedOutcome,
  RepairOutcome,
  RepairSurfacedOutcome,
  ResolveInstrumentRepairInput,
} from './instrument/repair.js';
export { resolveInstrumentRepair } from './instrument/repair.js';
// `[D-437]` demand carriage (`ol-egov.141.89.2.25`, B1b; design
// `olea-service/docs/dev/intelligence-build/demand-carriage.md` sections 1.2, 3.2, 4.1): the
// instrument target record store (R1, `.olea/instrument-targets/`), the one reader of an
// instrument's demand, and the ask, routing and word readings the practice-authoring path builds on.
// Write side of R1: `packages/plugin/src/generation/materialize-{mcq,card}.ts` at accept time (and
// paper hand-off, B7), the only callers `target-store-callers.spec.ts` allows. Read side: the
// revision request (`revision-job-runner.ts`), and the attainment fold's supplier (B5).
// `export *`, not a named list, for this one module, and deliberately: `target-store-callers.spec.ts`
// (T7) pins the writer's callers by scanning every source file's TEXT for the writer's name, so a
// named re-export here would put the name in this file and fail that scan. A re-export is not a
// caller, and a real caller must still spell the name in its own file, which the scan catches, so
// nothing is weakened. Exports: the record, read, origin, generator and specification types, the
// schema-version, basis, origin and folder constants, the path builder, the runtime guard, the
// question-binding digest, and the store's read and write (`[D-437]`, `ol-egov.141.89.2.25`, B1b).
export * from './instrument/target-store.js';
export type {
  CardInstrument,
  CardInvalidReason,
  ClozeCardInstrument,
  ClozeDelimiter,
  ClozeInvalidReason,
  InvalidCardBlock,
  InvalidClozeBlock,
  InvalidMcqBlock,
  McqInstrument,
  McqInvalidReason,
  McqPaperOrigin,
  QaCardInstrument,
  QaCardStyle,
  SourceSpan,
} from './instrument/types.js';
export {
  MIN_DISTRACTOR_POOL,
  PRESENTED_DISTRACTORS,
  PRESENTED_OPTIONS,
} from './instrument/types.js';
export type {
  BuildFullIndexOptions,
  BuildProgress,
  BuildResult,
} from './keyword-index/build.js';
export {
  buildFullIndex,
  DEFAULT_INDEX_CHUNK_SIZE,
  indexedBinaryFormatOf,
} from './keyword-index/build.js';
export { indexDocument } from './keyword-index/document.js';
export type {
  BinarySourcesDeps,
  BinarySourcesSync,
  KeywordIndexEngineDeps,
  RebuildOptions,
  RebuildResult,
} from './keyword-index/engine.js';
export { KeywordIndexEngine } from './keyword-index/engine.js';
export type { SearchHit, SearchOptions } from './keyword-index/query.js';
export { documentsByCourse, searchKeywordIndex } from './keyword-index/query.js';
export type {
  CancellationController,
  CancellationSignal,
  // Named `YieldScheduler`, not `Scheduler`: in this codebase `Scheduler` is the
  // FSRS port (./scheduler/types.js) and means "when does this instrument come
  // back". This one means "yield to the event loop between chunks". Two unrelated
  // concepts sharing a name in one public surface is a bug waiting to be written.
  YieldScheduler,
} from './keyword-index/scheduling.js';
export { createCancellationController, macrotaskScheduler } from './keyword-index/scheduling.js';
export type {
  IndexedBlock,
  IndexedDocument,
  KeywordIndexStore,
  PersistedKeywordIndex,
} from './keyword-index/types.js';
export { EMPTY_KEYWORD_INDEX } from './keyword-index/types.js';
// [ILB-ATT] The attainment slice's read-time fold (`ol-egov.141.89.9.4`): a
// per-concept attainment reading — stage, correction, eligible vitality,
// readiness and need — over `readAllConceptAttainment`'s proven/withheld
// evidence exclusion (`./mastery/validity.js`, below). See
// `./mastery/attainment.js`'s own module doc. `SaplingRule`/`SoloLevel`/
// `SupportLevel` are re-exported there for the module's own convenience but
// NOT re-barrelled here: `SupportLevel` already has a barrel export from
// `./support-level/types.js`, and a second export of the same name is a
// TS2308 duplicate-export error.
export type {
  ArithmeticVersionInput,
  AttainmentOptions,
  ConceptAttainment,
  ConceptReadinessReading,
  CorrectionFact,
  CurrentReading,
  EligibleVitalityReading,
  KnownFalseJudgement,
  NeedBasis,
  NeedReading,
  PassageChangeFact,
  PassageRevalidationState,
  ReplacedPredecessorPolicy,
  StageCorrection,
  TopStageAward,
  WithheldEvidencePolicy,
} from './mastery/attainment.js';
export {
  ATTAINMENT_FOLD_VERSION,
  attainmentArithmeticVersion,
  DEFAULT_REPLACED_PREDECESSOR_POLICY,
  DEFAULT_WITHHELD_EVIDENCE_POLICY,
  excludedFromCurrent,
  predecessorsCarriedBySuccessor,
  readAllConceptAttainment,
  readAllConceptReadiness,
  readAllCurrentRecognition,
  readAllEligibleConceptVitality,
  readConceptAttainment,
  readNeed,
  UNKNOWN_NEED_VALUE,
  unresolvedPassageInstrumentIds,
  withKnownFalseJudgements,
} from './mastery/attainment.js';
// The review's v6 belief stamp (`ol-95vv.13`; MAT-7's `masteryAtTimeV6`): the
// displayed stage and eligible vitality per concept, with the arithmetic
// version both carry. Its production caller is the plugin's review-log port.
export type {
  MasteryAtTimeStampInput,
  PerConceptMasteryAtTimeV6,
} from './mastery/belief-stamp.js';
export { masteryAtTimeStamp } from './mastery/belief-stamp.js';
// F2.11's single vocabulary site (D-017). Anything rendering mastery imports
// from here; there is deliberately no second copy of these five words.
export type { MasteryDisplay } from './mastery/display.js';
export { MASTERY_DISPLAY, MASTERY_ORDER, masteryTitle } from './mastery/display.js';
// F5.3a's scheduling observation, widened `[D-185]` (`ol-0r92.34`) from
// explain-back-only to any instrument kind — `buildSchedulingObservationField`
// is the one kind-general producer every instrument's grade-write path
// shares (`../grading/explainBackSolo.js`'s own `buildExplainBackGradeReviewFields`
// is now just its first caller). Barrel-exported so a future MCQ/QA/cloze
// grade-write path can call it without a deep import into `mastery/`.
// The same module's relation-provenance/source-material resolution — needed
// outside `mastery/` by `ol-egov.141.89.6.30` (`explain-back/request.ts`).
export type {
  BuildSchedulingObservationFieldInput,
  ConceptDefiningPassages,
  GradingRelationContext,
  GradingSourceMaterial,
  RelationProvenance,
  ResolvedRelationEdge,
  SchedulingObservation,
} from './mastery/gradingInputContract.js';
export {
  buildGradingSourceMaterial,
  buildSchedulingObservationField,
  resolveGradingRelationContext,
  resolveRelationProvenance,
} from './mastery/gradingInputContract.js';
// `ConceptMasteryResult`/`computeAllConceptMastery` (`ol-4qvc`): the same
// per-concept mastery fold `today/mastery-overview.js#buildMasteryOverview`
// already builds on via `../mastery/sprig.js`, exported here so a caller
// outside core can build the `mastery` map `../scope/grove.js#buildGroveModel`
// needs without re-deriving mastery a second way — `packages/plugin`'s
// F6.2 cross-course scope source (`today/data-source.ts`) is the first
// consumer.
export type { ConceptMasteryResult, HintReveal } from './mastery/rollup.js';
// The value a review-log writer stamps onto a new v4 record (`ol-7328`'s
// per-concept ruling, `ol-g6zg`'s v4 shape, wired by `ol-rpr4`). Exported here
// rather than left to a deep source import: the plugin's review port is
// production code that gets bundled, and it was the only one of its 43 core
// imports reaching past this barrel. The workbench does reach into
// `core/src/mastery/rollup.js` directly, but that is dev tooling and not a
// precedent for the shipped plugin.
// `conceptVitalityInstruments` (`ol-v7r5.40`): the join between an already-run
// `replaySchedulerStates` and `readVitality`'s fold, exported for the same
// reason the vitality block below says nothing outside core should re-derive
// vitality locally. `readConceptVitality` is deliberately NOT exported beside
// it: it replays the whole log on every call, and F2.21's review-session
// reader replays once per opened session and folds one concept per grade.
// `HOLDING_CUT` (`ol-owyn`): the one place `[D-115]`'s ratified 0.90 holding/
// tending cut is declared. Exported here so every plugin-side reader of
// vitality (`today/data-source.ts`, `registry/provider.ts`,
// `retrospective/provider.ts`, `grove/provider.ts`,
// `review/strong-recall-wiring.ts`) defaults to the SAME ratified value
// instead of each declaring its own independent fallback.
export {
  computeAllConceptMastery,
  conceptVitalityInstruments,
  HOLDING_CUT,
  masteryAtTimeForConceptIds,
} from './mastery/rollup.js';
// The sprig data (F2.3, F2.11, P4-T06) and the distribution F6.2's overview is
// rendered from. Reachable only inside core until now; the Today panel is its
// first consumer outside it (`ol-lohq`).
export type { MasteryDistribution } from './mastery/sprig.js';
export { masteryDistribution } from './mastery/sprig.js';
// [ILB-ATT] The proven-invalid / withheld evidence exclusion
// (`ol-egov.141.89.9.4`) `./mastery/attainment.js`'s reading folds over — see
// `./mastery/validity.js`'s own module doc.
export type {
  InstrumentValidityProjection,
  ProvenInvalidFact,
  ProvenInvalidReason,
  WithheldFact,
  WithheldReason,
} from './mastery/validity.js';
export { projectInstrumentValidity } from './mastery/validity.js';
// F2.11's second axis (knowledge model R3, `[D-087]`; `VIT-1` / `ol-1bjz`).
// The fold from per-instrument retrievability to a concept's `holding` /
// `tending` / `early` reading. **It has no consumer outside core yet** — the
// mastery surface that will show a stage beside its vitality is `MAT-2`
// (`ol-95vv`), and until that lands nothing here renders. Exported now so the
// fold and the scheduler accessor it depends on are nameable from one place
// when it does, and so no surface is tempted to re-derive vitality locally.
// C5.6/`[D-264]` ruling 1's readiness-specific sibling fold (`ol-v7r5.52`):
// `readVitality`'s own arithmetic is untouched, but readiness needs the
// supported-only exclusion vitality does not carry — see `vitality.ts`'s
// own doc on why this is a new function rather than a parameter on
// `readVitality`. `allocation/resolve-inputs.ts` (`ol-v7r5.53`) is not yet
// this fold's consumer — it reads `OracleConceptFactors.retrievabilityWeight`
// instead, `oracle/compose.ts`'s existing (non-`[D-264]`-aware) producer.
// Exported now, alongside the fold it sits beside, for the same "nameable
// from one place when its consumer lands" reason as `readVitality` above.
// `VITALITY_DISPLAY` (`ol-egov.141.89.9.45`): the registry's own words for
// vitality's three values, the sibling export `MASTERY_DISPLAY` above is for
// growth stage — see `vitality.ts`'s own doc for why it lives beside the
// fold rather than in `display.ts`, and for the plugin call sites (each a
// stopgap copy of the same three words) it is meant to replace.
export type {
  ReadinessRecallInstrument,
  ReadinessRecallReading,
  ReadVitalityInput,
  RecallTierInstrumentType,
  Vitality,
  VitalityDisplay,
  VitalityInstrument,
  VitalityReading,
  VitalityWeakest,
} from './mastery/vitality.js';
export {
  isRecallTier,
  readReadinessRecall,
  readVitality,
  VITALITY_DISPLAY,
} from './mastery/vitality.js';
// The misconception store (F5.6, knowledge model §4.1, D-008, M1-M4,
// P4-T04): a local projection folded from its own append-only event log,
// never a second source of truth — see misconception/types.ts's module doc.
//
// `ol-4053`: the accepted-grading -> observation-event composition — see
// `accepted-grading-observation.ts`'s own module doc.
export type {
  AcceptedGradingMisconceptionCandidate,
  AcceptedGradingObservationContext,
  AcceptedGradingObservationDeps,
  AcceptedGradingObservationOutcome,
  SkippedAcceptedGradingCandidateReason,
} from './misconception/accepted-grading-observation.js';
export { buildObservationEventsFromAcceptedGrading } from './misconception/accepted-grading-observation.js';
// F2.12 confusion routing (`ol-p4t05`) lives alongside the store rather than
// its own top-level module: it reads the same "route a repeated failure into
// an explanation" territory this store already occupies, and its prompt-line
// framing follows `./framing.js`'s M3 discipline directly — see
// `confusion-routing.ts`'s own module doc for the full argument, and the
// component register's open note that this bead currently has no dedicated
// register row.
//
// `DirectPrerequisiteEvidence`, `PrerequisiteEvidenceReading` and
// `ConfusionRoutingOfferKind` ([D-265] ruling 2, `ol-egov.141.51` /
// `ol-egov.141.51.1`) re-exported alongside the pair above: the review-side
// caller (`packages/plugin/src/review/session.ts`) needs all three by name
// to build a `ConfusionRoutingInput.directPrerequisite` and to read
// `ConfusionRoutingOffer.offerKind` off the resulting decision.
export type {
  ConfusionRoutingDecision,
  ConfusionRoutingInput,
  ConfusionRoutingOfferKind,
  DirectPrerequisiteEvidence,
  PrerequisiteEvidenceReading,
} from './misconception/confusion-routing.js';
export {
  CONFUSION_ROUTING_LAPSE_THRESHOLD,
  confusionRoutingPromptLine,
  evaluateConfusionRouting,
} from './misconception/confusion-routing.js';
// The confusion-pairing corroboration reader (`ol-2zfj.32`, `[D-130]`) — a
// thin, honest-empty-input wrapper over `ol-2zfj.20`'s already-built join
// (`./concept/confusion-pairing/corroborate.js`), wired as a named
// production reader at `packages/plugin/src/main.ts`'s ingestion-tick call
// site. See `./misconception/corroboration.js`'s module doc for the reuse
// argument and the honest-empty-input fix.
export type {
  ConfusionPairingConcept as ConfusionPairingCorroborationConcept,
  ConfusionPairingVerdict,
  ConfusionPairingVerdictKind,
} from './misconception/corroboration.js';
export { corroborateConfusionPairings } from './misconception/corroboration.js';
// `MisconceptionDigestEntry` is aliased below to avoid a name collision with
// `./grading/gradingPipeline.js`'s identically-named type. The two are
// deliberately different shapes for different layers, not duplicates: this
// module's is the store's own digest-entry shape (id/status/occurrenceCount
// included); `gradingPipeline.js`'s is the leaner `{concept, statement}`
// wire mirror of the Worker's `explain-back.judge.v1` request. Reconciling
// them into one adapter belongs to whichever task wires P4-T02's output into
// this store — flagged as a coordination item rather than guessed at here.
export type {
  BuildMisconceptionDigestOptions,
  MisconceptionDigestEntry as MisconceptionStoreDigestEntry,
} from './misconception/digest.js';
export { buildMisconceptionDigest } from './misconception/digest.js';
export type {
  TextEmbeddingBackend,
  TextEmbeddingRequest,
  TextEmbeddingResult,
} from './misconception/embedder.js';
export { WorkerMisconceptionEmbedder } from './misconception/embedder.js';
export type {
  CachedMisconceptionEmbeddingEntry,
  MisconceptionEmbeddingCacheStore,
  PersistedMisconceptionEmbeddingCache,
} from './misconception/embedding-cache.js';
export {
  emptyMisconceptionEmbeddingCache,
  MISCONCEPTION_EMBEDDING_CACHE_VERSION,
  MisconceptionEmbeddingCacheEngine,
} from './misconception/embedding-cache.js';
export type {
  BuildObservationEventOptions,
  BuildObservationEventResult,
  BuildResolutionEvidenceEventOptions,
  ObservationInput,
  ResolutionEvidenceInput,
} from './misconception/events.js';
export {
  buildObservationEvent,
  buildResolutionEvidenceEvent,
} from './misconception/events.js';
export {
  FORBIDDEN_VERDICT_PHRASES,
  misconceptionFramingLine,
} from './misconception/framing.js';
export type { MisconceptionMatchCandidate } from './misconception/matcher.js';
export {
  DEFAULT_M1_THRESHOLD,
  matchExistingMisconception,
} from './misconception/matcher.js';
export type { MergeMisconceptionLogResult } from './misconception/merge.js';
export { mergeMisconceptionEvents } from './misconception/merge.js';
export type { BuildObservationEventWithEmbeddingDeps } from './misconception/observe.js';
export { buildObservationEventWithEmbedding } from './misconception/observe.js';
export type {
  InvalidMisconceptionLogLine,
  ParseMisconceptionLogResult,
} from './misconception/parse.js';
export {
  parseBeliefResolution,
  parseMisconceptionEvent,
  parseMisconceptionLog,
} from './misconception/parse.js';
export {
  isValidDeviceId as isValidMisconceptionDeviceId,
  MISCONCEPTION_LOG_FOLDER,
  misconceptionLogPath,
} from './misconception/path.js';
export { projectMisconceptions } from './misconception/project.js';
// M2's resolution-evidence decision (`ol-egov.141.89.6.19`): whether a
// just-graded explain-back or recall outcome counts as resolution evidence
// for a concept's open misconception, and which `ResolutionEvidenceKind` it
// demonstrates — see the module doc for why `hasOpenMisconceptionOnConcept`
// stays the caller's job.
// `[D-485]` parts 1 and 2 (`ol-egov.141.89.6.88`): the belief-specific step —
// candidate selection, the injected per-belief decision port, and the pure
// decision that names the records an explanation moves.
export type {
  BeliefResolutionDecisionPort,
  BeliefResolutionDecisionResult,
  ExplainBackResolutionCandidate,
  RecallResolutionCandidate,
  ResolutionEvidenceCandidate,
  SelectBeliefResolutionCandidatesInput,
} from './misconception/resolution-evidence-decision.js';
export {
  decideBeliefResolution,
  decideResolutionEvidence,
  runBeliefResolutionDecision,
  selectBeliefResolutionCandidates,
} from './misconception/resolution-evidence-decision.js';
// F5.3a / R7's third trigger for the SAME F2.21 on-demand offer (`[D-083]`/
// `[D-087]`, `ol-0r92.11`): an unconsumed scheduling observation naming the
// just-graded instrument's concept as a neighbour. Lives beside
// `confusion-routing.ts` deliberately — same pure-decision pattern, same
// V3 framing discipline — see that file's own module doc for the full
// argument, and `./session/replay.js`'s `replayUnconsumedSchedulingObservations`
// for where the `liveObservations` map this reads comes from.
export type {
  SchedulingObservationDecision,
  SchedulingObservationNoOffer,
  SchedulingObservationOffer,
  SchedulingObservationRoutingInput,
} from './misconception/scheduling-observation-routing.js';
export {
  evaluateSchedulingObservationRouting,
  schedulingObservationPromptLine,
} from './misconception/scheduling-observation-routing.js';
// The read-time Stream A/Stream B reconciliation (`[D-202]`, `ol-2zfj.70`) —
// see `./misconception/store.js`'s own module doc. Exported so the plugin's
// vault-backed store (`ol-2zfj.74`) can call it instead of the Stream-A-only
// `projectMisconceptions` above.
export type {
  McqMisconceptionPick,
  ReconcileMisconceptionStreamsOptions,
} from './misconception/store.js';
export {
  isDerivedMcqMisconceptionKey,
  mcqObservationKey,
  projectMisconceptionsFromAllSources,
} from './misconception/store.js';
export type {
  BeliefResolutionDecision,
  BeliefResolutionEvidence,
  BeliefResolutionOption,
  BeliefResolutionProvenance,
  EmbeddingVector as MisconceptionEmbeddingVector,
  MisconceptionEmbedder,
  MisconceptionEvent,
  MisconceptionObservedEvent,
  MisconceptionRecord,
  MisconceptionResolutionEvidenceEvent,
  MisconceptionStatus,
  ResolutionEvidenceKind,
  SourceCitation as MisconceptionSourceCitation,
} from './misconception/types.js';
export {
  BELIEF_RESOLUTION_OPTIONS,
  MISCONCEPTION_EVENT_SCHEMA_VERSION,
  MISCONCEPTION_STATUSES,
} from './misconception/types.js';
export type { AppendMisconceptionEventResult } from './misconception/write.js';
export { appendMisconceptionEvent } from './misconception/write.js';
// F5.1's first-suggestion picker (`ol-0r92.22`): the generic, declared
// tier-ordering rule that consumes `olea-service/eval/explainback/SEEDING.md`'s
// schema (real, per-student seeding data stays private) — see
// onboarding/first-invitation-picker.ts's module doc for the full argument.
export type {
  FirstInvitationCandidate,
  InvitationTier,
} from './onboarding/first-invitation-picker.js';
export { pickNextExplainBackInvitation, TIER_ORDER } from './onboarding/first-invitation-picker.js';
// P5-T07's switch-on: the composition that actually produces a
// `RankOracleResult` from a vault and a review log — `rankOracle` had no
// non-test caller anywhere until this joined `buildConceptAssessmentEdges`
// and the mastery rollup to it. See oracle/compose.ts's module doc.
export type {
  ComposeOracleRankingInput,
  ComposeOracleRankingResult,
  ComposeRetrievabilityInput,
} from './oracle/compose.js';
export { composeOracleRanking } from './oracle/compose.js';
export type { BuildPaperBlueprintInput, PaperConceptWeight } from './oracle/paper-blueprint.js';
export {
  ALLOWED_HELD_SOURCE_KINDS as PAPER_ALLOWED_HELD_SOURCE_KINDS,
  buildPaperBlueprint,
  conceptWeight as paperConceptWeight,
  DEFAULT_PAPER_PURPOSE,
  dominantFormatClass as paperDominantFormatClass,
  EMPHASIS_WEIGHT_BOOST_DECLARED,
  EXTENT_FALLBACK_SLOT_COUNT_DECLARED,
  extentSlotCountTarget,
  isEligibleConcept as isEligiblePaperConcept,
  MAX_BLUEPRINT_SLOTS_DECLARED,
  matchesEmphasis,
  normalisePaperRecoveredStructure,
  PAPER_TAUGHT_ELIGIBLE_SIGNALS,
  paperBlueprintCandidateSlotIds,
  slotWeightForPurpose,
  taskIdForFormatClass as paperTaskIdForFormatClass,
  validatePaperScope,
} from './oracle/paper-blueprint.js';
export type {
  FillPaperBlueprintResult,
  PaperEarlierPart,
  PaperGeneratedItem,
  PaperItemCard,
  PaperItemGenerationPort,
  PaperItemGenerationRequest,
  PaperItemGenerationResult,
  PaperSharedPassage,
} from './oracle/paper-items.js';
export {
  fillPaperBlueprintSlots,
  paperItemCardCandidate,
  paperItemEarlierPart,
  paperItemMcqCandidate,
} from './oracle/paper-items.js';
// The practice paper's resumable journal (`[D-430]`, `ol-egov.141.89.7.23`): the driver over the
// slot calls, the Worker-envelope classifier, and the finalize step. See `./oracle/paper-journal.js`'s
// own module doc. `packages/plugin/src/oracle/paper-item-port.ts` reads the envelope through
// `classifyPaperSlotWorkerResult` from here (`ol-egov.141.89.7.32`).
export type {
  FinalizePaperFromJournalInput,
  OpenPaperJournalInput,
  PaperJournalDiscard,
  PaperJournalDiscardReason,
  PaperJournalEvent,
  PaperJournalOpenDecision,
  PaperJournalOpenResult,
  PaperJournalPlanSlot,
  PaperJournalRecord,
  PaperJournalRunResult,
  PaperJournalSlotOutcome,
  PaperJournalStatus,
  PaperSlotGenerationOutcome,
  PaperSlotGenerationRequest,
  PaperSlotGenerator,
  PaperSlotWorkerResult,
  RunPaperJournalInput,
} from './oracle/paper-journal.js';
export {
  applyPaperJournalEvent,
  classifyPaperSlotWorkerResult,
  discardPaperJournal,
  finalizePaperFromJournal,
  isPaperJournalRecord,
  listPaperJournals,
  OPAQUE_PAPER_JOURNAL_ID_PREFIX,
  openPaperJournal,
  PAPER_JOURNAL_FOLDER,
  PAPER_JOURNAL_SCHEMA_VERSION,
  PAPER_JOURNAL_STRUCTURED_SCHEMA_VERSION,
  PAPER_SLOT_RETRIES_DECLARED,
  PaperJournalUnfinishedError,
  paperJournalOwedSlotIds,
  paperJournalPath,
  runPaperJournal,
} from './oracle/paper-journal.js';
export type { PastPaperStoredReading } from './oracle/paper-recovered-structure.js';
export {
  paperRecoveredStructureFromReadings,
  paperStructureTemplateOf,
  pastPaperReadingCounts,
} from './oracle/paper-recovered-structure.js';
// `[D-562]` (`ol-egov.141.89.7.98`, wired by `ol-egov.141.89.7.93`): the shared-passage lookup over
// her held, non-sealed material for one paper group. See `./oracle/paper-stimulus.js`'s module doc.
export type {
  PaperStimulusLookup as PaperGroupStimulusLookupResult,
  PaperStimulusLookupInput,
  PaperStimulusNotLookedReason,
  PaperStimulusSource,
} from './oracle/paper-stimulus.js';
export {
  heldStimulusText,
  lookUpPaperGroupStimulus,
  PAPER_STIMULUS_MAX_CHARS,
  PAPER_STIMULUS_NOT_LOOKED_REASONS,
} from './oracle/paper-stimulus.js';
export type {
  CreatePaperInput,
  PaperCompositionAccount,
  PaperDepthReading,
  PaperEvent,
  PaperExplanationRecord,
  PaperHandoffRecord,
  PaperHandoffResult,
  PaperHandoffTarget,
  PaperRecord,
  PaperResponseRecord,
  PaperStatus,
  PaperStoreOptions,
} from './oracle/paper-store.js';
export {
  applyPaperEvent,
  checkPaperItemHandoff,
  createPaper,
  handOffPaperItem,
  isAnswerRevealed,
  isPaperRecord,
  listPaperRecords,
  mintOpaquePaperId,
  OPAQUE_PAPER_ID_PREFIX,
  PAPER_DEPTH_READINGS,
  PAPER_STATUSES,
  PAPER_STORE_FOLDER,
  paperCompositionAccountFromBlueprint,
  paperItemCardBlockId,
  paperItemInstrumentId,
  paperRecordPath,
  recordPaperExplanationResult,
  recordPaperResponse,
  retirePaper,
} from './oracle/paper-store.js';
// Pure logic over the structured paper shape (`[D-430]`, `ol-egov.141.89.7.23`): validation,
// dependency order, empty propagation, counted marks, completion, yield against the original
// structure, and the reuse fingerprint. See `./oracle/paper-structure.js`'s own module doc.
export type {
  PaperClassifiableReasonCode,
  PaperCountedMarks,
  PaperEmptyOutcome,
  PaperGroupNeedingStimulus,
  PaperMarksDisagreements,
  PaperReuseComparison,
  PaperReuseInputs,
  PaperReuseSlotPlanEntry,
  PaperStructuredPlan,
  PaperStructuredPlanSlot,
  PaperStructureProblem,
  PaperStructureProblemCode,
  StructuredPaperShapeResult,
} from './oracle/paper-structure.js';
// `[D-559]` (`ol-egov.141.89.7.93`): the paper written in its structured form from her stored
// reading — which questions it takes, the shape, and the plan — and a recorded shape read back.
export {
  buildStructuredPaperShape,
  classifyPaperCompletion,
  comparePaperReuseFingerprints,
  countedPaperMarks,
  emptySlotGapKind,
  isRecordedPaperStructuredShape,
  paperBlueprintDigest,
  paperGroupsNeedingStimulus,
  paperIntendedDemandBasis,
  paperNoneHeldGroupIdsFromPlan,
  paperPartConceptSlotIds,
  paperPartsInDependencyOrder,
  paperReuseFingerprint,
  paperYieldAgainstStructure,
  planStructuredPaper,
  propagatePaperEmptiness,
  reconcilePaperStructureMarks,
  selectPaperTemplateParts,
  validatePaperStructure,
  withPaperHeldStimuli,
} from './oracle/paper-structure.js';
// `[D-262]`'s five demand words: the one vocabulary every demand-carrying type above uses.
// F4.11's practice-paper generation pipeline (`[D-250]`/`[D-252]`, component register row 2.11,
// `[H-blueprint]` / `ol-0r92.75`, bead `[PAPER-3]`). No production caller yet — surfaces are a
// separate lane's job (DP-7, `[D-255]`); see each module's own doc for the reachability note.
// Question groups and shared stimuli (David's 2026-09-28 ruling, `ol-egov.141.89.7.12`): the
// generic-over-anchor vocabulary both splitters' question groupings share. See
// `./oracle/paper-types.js`'s own module doc and `./outcome/paper-question-groups.js` below for
// the pass that produces them from a splitter's output.
export type {
  PaperAssessment,
  PaperBlueprint,
  PaperBlueprintSlot,
  PaperChoicePattern,
  PaperCompletion,
  PaperDemand,
  PaperDemandReading,
  PaperEmptySlot,
  PaperEmptySlotReasonCode,
  PaperExtent,
  PaperFaceDemandGap,
  PaperFormatClass,
  PaperGapKind,
  PaperGeneratorTaskId,
  PaperGroundingLabel,
  PaperGroundingTier,
  PaperGroupStimulusNeed,
  PaperHeldSource,
  PaperHeldStimulus,
  PaperIntendedDemandBasis,
  PaperMarks,
  PaperPartDemandReading,
  PaperPartDependency,
  PaperPurpose,
  PaperQuestionGroup,
  PaperQuestionGroupKind,
  PaperRecoveredSection,
  PaperRecoveredSitting,
  PaperRecoveredStructure,
  PaperReuseFingerprint,
  PaperScopeConcept,
  PaperScopeOutcome,
  PaperSteering,
  PaperStimulus,
  PaperStimulusForm,
  PaperStimulusNotIdentifiedReason,
  PaperStructureBasis,
  PaperStructuredGroup,
  PaperStructuredPart,
  PaperStructuredSection,
  PaperStructuredShape,
  PaperStructureTemplate,
  PaperTaughtSignal,
  PaperTemplatePart,
  PaperTimeAllowance,
  PaperWeightingAlpha,
} from './oracle/paper-types.js';
// F4.11's declared practice-paper purposes (`ol-egov.141.89.9.4`'s slot-weight
// consumer) — see `./oracle/paper-types.js`'s own module doc.
export {
  PAPER_DEMANDS,
  PAPER_PURPOSES,
  PAPER_QUESTION_GROUP_KINDS,
  PAPER_STIMULUS_FORMS,
  PAPER_STIMULUS_NOT_IDENTIFIED_REASONS,
  PAPER_STRUCTURE_FORMAT_VERSION,
} from './oracle/paper-types.js';
export type { PaperUnlockInput, PaperUnlockResult } from './oracle/paper-unlock.js';
export {
  daysUntilDue as paperDaysUntilDue,
  evaluatePaperUnlock,
  nearestUpcomingAssessment as nearestUpcomingPaperAssessment,
} from './oracle/paper-unlock.js';
export {
  PAPER_UNLOCK_COVERAGE_GATE_SHARE,
  PAPER_UNLOCK_PROXIMITY_WINDOW_DAYS,
} from './oracle/paper-unlock-constants.js';
// F4.2's high-yield ranking (P5-T04). Not previously reachable from this entry
// point — added here because `buildStudyPlan` takes a `RankOracleResult` and an
// input type a consumer cannot name is an export in name only.
export { rankOracle } from './oracle/rank.js';
export type {
  ConceptPriority,
  CourseOracleRanking,
  OracleAbstainReason,
  OracleConceptFactors,
  OracleEdgeContribution,
  OracleMasteryState,
  RankOracleInput,
  RankOracleOptions,
  RankOracleResult,
} from './oracle/types.js';
// The canonical JSON text of a value (object keys sorted at every depth): the one serialiser the
// scope-reading event ids and the paper reuse fingerprint hash over (`ol-egov.141.89.7.32`).
export { canonicalJson } from './outcome/canonical-json.js';
// `[D-533]` (`ol-egov.141.89.7.26`): her correction history for a model-decided link; `[D-433]`'s
// read of those links is with the reconciliation below, disabled until her correction control
// exists and works. See `./outcome/containment-correction.js`'s and `./outcome/reconcile.js`'s docs.
export type {
  ContainmentCorrectionEvent,
  ContainmentCorrectionKind,
  ContainmentCorrectionLog,
  ContainmentCorrectionState,
  ContainmentDeclaration,
} from './outcome/containment-correction.js';
export {
  containmentCorrectionPath,
  currentContainmentCorrection,
  isContainmentCorrectionLog,
  isCorrectedAway,
  OUTCOME_CONTAINMENT_CORRECTION_FOLDER,
  OUTCOME_CONTAINMENT_CORRECTION_SCHEMA_VERSION,
  objectivesDeclarationOf,
  readContainmentCorrection,
  readContainmentCorrectionState,
  recordContainmentCorrection,
  statedScopeDeclarationOf,
} from './outcome/containment-correction.js';
// The Outcome node (`[ONT-R5]`, knowledge model §4, functional scope F4.1, component register
// row 1.1b): an examiner-declared unit of scope, the parent of the concepts inferred from how it
// is taught and examined. `[D-253 / OUT-1]` proposes the field set for ratification; the module
// ships it as the reversible default (`./outcome/types.js`'s module doc). `docs/Olea_component_
// register.md` row 1.1b is still "to build" for a live extraction trigger — `packages/plugin/src/
// ingestion/wiring.ts`'s `runOutcomesExtract`/`runOutcomesExtractAndReconcile` compose against
// these exports but have no `main.ts` caller yet, gated on `[EXT-14]` (`ol-2zfj.126`); see each
// bead's own close evidence for the reachability argument (`[D-072]` clause 5).
export type {
  OutcomeConceptAttachedEvent,
  OutcomeCreatedEvent,
  OutcomeEvent,
  OutcomeRetiredEvent,
} from './outcome/events.js';
// The outcome-to-concept near-match folder (`[D-256]`, `ol-2zfj.129`) — additive so
// `packages/plugin/src/privacy/log-discovery.ts` can name the real constant instead of
// retyping the vault path literal (`ol-egov.141.8.7`, `ol-v7r5.94`).
export { OUTCOME_CONCEPT_NEAR_MATCH_FOLDER } from './outcome/near-match.js';
// The pure grouping pass over either splitter's output (David's 2026-09-28 ruling,
// `ol-egov.141.89.7.12`): parent questions, sections, answer-one-of choices, and shared stimuli,
// never changing what a splitter already produced. See `./outcome/paper-question-groups.js`'s own
// module doc. No production caller yet — the consumer is the alignment stage's past-paper half
// (`ol-egov.141.89.7.4`).
export type {
  QuestionPlacement,
  TextPaperGroupingInput,
  TextPaperQuestionGroup,
  TextPaperQuestionGrouping,
  UnresolvedStructure,
  UnresolvedStructureKind,
} from './outcome/paper-question-groups.js';
export {
  groupMarkdownPastPaper,
  groupPaperQuestions,
  groupPlainTextPastPaper,
  plainTextPaperText,
} from './outcome/paper-question-groups.js';
export { applyOutcomeEvent, projectOutcomeRecords } from './outcome/project.js';
// `[OUT-3]` (F4.1, ONT-R1 `ol-2zfj.86`): the outcome→concept containment reconciliation and its
// two coverage reads. See `./outcome/reconcile.js`'s own module doc for the three-bucket match
// rule and the same-as reuse judgement call, and `./outcome/reconcile-coverage.js`'s for the two
// named-but-unbuilt consumers (component register rows 1.1b and 2.11).
export type {
  CorrectionControlAvailability,
  ModelDecidedContainmentEdge,
  ModelDecidedContainmentRead,
  ModelDecidedDeclinedPlacement,
  ModelDecidedDisabledReason,
  ModelDecidedDocument,
  ModelDecidedProvenance,
  ModelDecidedScopeStanding,
  OutcomeConceptAttachment,
  OutcomeConceptMatchKind,
  OutcomeConceptProposal,
  OutcomeConceptReconciliationReport,
  OutcomeConceptRegistryEntry,
  ReadModelDecidedContainmentInput,
  ReconcileOutcomeConceptsOptions,
} from './outcome/reconcile.js';
export {
  classifyOutcomeConceptMatch,
  conceptRegistryEntryFromRecord,
  readModelDecidedContainment,
  reconcileOutcomeConcepts,
} from './outcome/reconcile.js';
export type { OutcomeConceptCoverage } from './outcome/reconcile-coverage.js';
export { outcomeConceptCoverage } from './outcome/reconcile-coverage.js';
// The pure half of the alignment driver (`ol-egov.141.89.7.52`, `[D-431]`): handles, descriptions, the
// batch plan and omission ledger, coverage, aggregation and the four digests. See its module doc.
export type {
  AggregatedConcept,
  AlignCallUnitView,
  AlignCoverageState,
  AlignCoverageUnitInput,
  AlignDescriptionSource,
  AlignDigestInputs,
  AlignHandleInput,
  AlignPair,
  AlignPairVerdictKind,
  BatchPlan,
  ChosenDescription,
  ClosedListEntry,
  CutDescription,
  FrozenConfigurationInput,
  PlanConceptInput,
  PlannedCall,
  PlanOmission,
  PlanRecordInput,
  RevisionCoverage,
} from './outcome/scope-alignment-plan.js';
export {
  ALIGN_CONCEPT_BUDGET,
  ALIGN_DESCRIPTION_CAP,
  ALIGN_PASSAGE_BUDGET,
  ALIGN_RUN_CALL_CAP,
  ALIGN_TASK_ID,
  AlignPlanError,
  aggregateAlignConcept,
  alignBatchPlanDigest,
  alignBatchPlanPreimage,
  alignClosedListDigest,
  alignCoverageForCall,
  alignDigestOf,
  alignDigests,
  alignFrozenConfigurationDigest,
  alignFrozenConfigurationPreimage,
  alignHandleFor,
  alignRevisionCoverage,
  assertAlignLedgerComplete,
  assignAlignHandles,
  chooseAlignDescription,
  containsNormalised,
  cutAlignDescription,
  planAlignBatches,
} from './outcome/scope-alignment-plan.js';
// The examiner-scope reading store (`[D-429]`, `ol-egov.141.89.7.22`): the typed API over the
// scope-reading log, its projection and views, and the payload types. See each module's own doc.
// `packages/plugin/src/scope-reading/persistence.ts` reaches all of it through here
// (`ol-egov.141.89.7.32`).
export type {
  AppendScopeReadingOptions,
  AppendScopeReadingResult,
  ReadScopeReadingLogOptions,
  ScopeReadingDraft,
  ScopeReadingEvent,
  ScopeReadingLogEntry,
  ScopeReadingStoreName,
} from './outcome/scope-reading-log.js';
export {
  appendScopeReadingEvents,
  latestEntryPerKey,
  orderScopeReadingEntries,
  readScopeReadingLog,
  SCOPE_READING_FOLDER,
  SCOPE_READING_LOG_SCHEMA_VERSION,
  SCOPE_READING_STORES,
  scopeReadingEventId,
  scopeReadingLogPath,
} from './outcome/scope-reading-log.js';
export type {
  AlignmentCurrentDigests,
  AlignmentQuery,
  AlignmentResultView,
  DocumentStateView,
  PartDemandView,
  ReadingPolicy,
  ScopeReadingLogs,
  ScopeReadingProjection,
  ScopeRevisionRef,
  StructureView,
} from './outcome/scope-reading-project.js';
export {
  alignmentFreshness,
  alignmentResultKey,
  alignmentResultsForDocument,
  alignmentResultView,
  documentStateKey,
  documentStateView,
  isAlignmentResultPayload,
  isDocumentStatePayload,
  isPaperStructurePayload,
  isPartDemandPayload,
  paperStructureKey,
  partDemandKey,
  partDemandView,
  projectScopeReadings,
  structureView,
} from './outcome/scope-reading-project.js';
export type {
  RecordOutcome,
  ScopeReadingStore,
  ScopeReadingStoreOptions,
} from './outcome/scope-reading-store.js';
export { createScopeReadingStore } from './outcome/scope-reading-store.js';
export type {
  AlignmentCoverageNote,
  AlignmentDigests,
  AlignmentFreshness,
  AlignmentOmissionReason,
  AlignmentResult,
  AlignmentResultPayload,
  DocumentProcessingState,
  DocumentStatePayload,
  PaperStructurePayload,
  PartDemandPayload,
  ScopeDocumentKind,
  ScopePaperStructure,
  ScopePartDemand,
  ScopePartDependency,
  ScopePendingReason,
  ScopeReaderProvenance,
  ScopeReadingAnchor,
  ScopeReadingFreshness,
  ScopeSourceRef,
  ScopeStructurePart,
  ScopeStructureSection,
} from './outcome/scope-reading-types.js';
export { SCOPE_READING_SCHEMA_VERSION } from './outcome/scope-reading-types.js';
export type {
  OpaqueIdNonceSource,
  ResolveOutcomeInput,
  ResolveOutcomeOptions,
} from './outcome/store.js';
export {
  attachConceptToOutcome,
  isOutcomeRecord,
  listOutcomeRecords,
  mintOpaqueOutcomeId,
  OPAQUE_OUTCOME_ID_PREFIX,
  OUTCOME_STORE_FOLDER,
  outcomeRecordPath,
  resolveOutcome,
  resolveOutcomes,
  retireOutcome,
} from './outcome/store.js';
export type {
  OutcomeProvenance,
  OutcomeRecord,
  OutcomeSourceReference,
  OutcomeStatus,
} from './outcome/types.js';
export { OUTCOME_RECORD_SCHEMA_VERSION, OUTCOME_STATUSES } from './outcome/types.js';
// The versioned study plan (A2.5, C5.5, C7.6, P5-T05) — the client half of
// "the Worker computes the policy, the client caches it and runs review
// against it". `executeStudyPlan` is the offline path and takes no port at
// all; `refreshStudyPlan` is the only thing here that can touch a provider,
// and it never throws when one is missing or failing. See plan/types.ts.
export type { BuildStudyPlanInput } from './plan/build.js';
export { buildStudyPlan, studyPlanVersion } from './plan/build.js';
export type { LoadCachedStudyPlanResult, StudyPlanCacheRejection } from './plan/cache.js';
export { loadCachedStudyPlan, saveCachedStudyPlan } from './plan/cache.js';
// `[SESS-8.3]` (`ol-egov.132.3`, `docs/dev/one-assembly-path.md` row 3): the
// composed-rows entry — same plan join as `executeStudyPlan`, zero reordering.
// `packages/plugin/src/review/open-session.ts` (`ol-egov.132.4` [SESS-8.4]) is
// its first real caller — see that module's own doc for how it translates
// `StudySessionItem[]` plus the kept vault enumeration into `QueueItem`-shaped
// rows before this join runs.
export type {
  ExecuteComposedSessionInput,
  ExecutedQueue,
  ExecuteStudyPlanInput,
  PlannedQueueItem,
} from './plan/execute.js';
export { executeStudyPlan, executeStudyPlanOverComposedRows } from './plan/execute.js';
// D-238/F3.7's top-band further-call trigger signal — GEN-3.5 (`ol-2zfj.136`).
// Reads the CACHED study plan (this directory), sharing its cutoff rule with
// `concept/note-offer.ts#isRankInTopBand` rather than a second copy.
export { conceptEnteredTopBand, GENERATION_TOP_BAND_DIVISOR } from './plan/generation-signals.js';
export type { RefreshStudyPlanDeps } from './plan/refresh.js';
export { refreshStudyPlan } from './plan/refresh.js';
export type {
  StudyPlanProvider,
  StudyPlanRefreshResult,
  StudyPlanSource,
  StudyPlanStore,
} from './plan/types.js';
// Queue composition v1 (P2-T07): plain FSRS due order, per-session concept
// dedupe that defers rather than drops (F2.17), course/topic filter (F2.5),
// and the suspended set excluded (F2.6). The one module that joins instruments
// to concepts — see queue/types.ts for why that join lives only here.
export { composeQueue } from './queue/compose.js';
export type {
  AssessmentProximityBand,
  DecideRebuildInput,
  RebuildDecision,
  RebuildOutcomeCase,
  RebuildTriggerInput,
  RebuildTriggerReason,
  RebuildTriggerResult,
  RebuildWasteMeasured,
  RebuildWasteVerdict,
  SittingScopeSnapshot,
  SittingStalenessInput,
  SittingStalenessReason,
  SittingStalenessResult,
  SittingState,
} from './queue/rebuild-controller.js';
// RBLD-1 (`ol-o7hr`), component register row 3.6, `[D-076]` round 4 "When
// does the queue rebuild?" — the rebuild trigger set and freeze contract that
// had no owner anywhere in the codebase. The sitting-staleness cap is
// `[D-162]` (`ol-cidn`) — see queue/rebuild-controller.ts's module doc.
export {
  ASSESSMENT_PROXIMITY_BAND_EDGES_DAYS,
  assessmentDatePassedSince,
  assessmentProximityBand,
  checkRebuildWasteRate,
  DEFAULT_SITTING_IDLE_THRESHOLD_MINUTES,
  DEFAULT_SITTING_IDLE_THRESHOLD_MS,
  decideRebuild,
  diffSittingScopeSnapshots,
  EMPTY_SITTING_SCOPE_SNAPSHOT,
  enterSitting,
  evaluateRebuildTrigger,
  evaluateSittingStaleness,
  exitSitting,
  IDLE_SITTING,
  MIN_REBUILD_SAMPLE_FOR_WASTE_CHECK,
  WASTED_REBUILD_RATE_CEILING,
} from './queue/rebuild-controller.js';
export type {
  ComposedQueue,
  ComposeQueueInput,
  DeferredInstrument,
  QueueCandidate,
  QueueFilter,
  QueueItem,
  QueueItemReason,
  QueueSelectionContext,
} from './queue/types.js';
export { buildRegistryModel } from './registry/build.js';
export {
  chunkSourceLocation,
  formatSourceCitation,
  formatTranscriptTime,
  passageGrainLabel,
} from './registry/citation.js';
// The concept and instrument registry (F8.4/F8.4a/F8.5, `[REG-1]`,
// `ol-4v2l`, amended acceptance `[D-135]`) — the browsable inventory over
// concepts, their course associations, their instrument mix, and their
// two-axis mastery. `buildRegistryModel` computes nothing new (see its own
// module doc); `./registry/overrides.ts`'s pure transforms are the local
// rename/prune state F8.4 calls "cache state no Obsidian affordance can
// reach". Split/merge are `[D-135]`'s explicit non-scope — no export here
// names an offshoot or a merge candidate.
export {
  aliasEquivalenceGroups,
  aliasesFor,
  EMPTY_REGISTRY_OVERRIDES,
  isConceptPruned,
  pruneConcept,
  renameConcept,
  resolvedDisplayName,
  unpruneConcept,
} from './registry/overrides.js';
// `[D-397]` (F2.23 amended, `ol-egov.141.89.6.55`) — the registry's suspect-instrument section:
// pure derivation only (no UI wiring yet; see `./registry/suspect-section.ts`'s own module doc
// for the exact blocker — the registry screen's view/provider/copy files are held by a
// concurrently live lane).
export type {
  FlaggedConcernEvidence,
  RegistrySuspectSection,
  RegistrySuspectSectionInstrumentEvidence,
  RegistrySuspectSectionRow,
} from './registry/suspect-section.js';
export { deriveRegistrySuspectSection } from './registry/suspect-section.js';
export type {
  BuildRegistryModelInput,
  RegistryConceptEntry,
  RegistryExplainBackSummary,
  RegistryInstrumentSummary,
  RegistryModel,
  RegistryOverrides,
  RegistryRenameOverride,
  RegistrySourceLocation,
} from './registry/types.js';
// Retrieval — embeddings, hybrid keyword+cosine retrieval, grounding refusal
// (C2.3, C2.5, C4.7, D-004, INV-5, P3-T05). Builds on the keyword index
// above rather than duplicating it — see retrieval/chunks.ts.
// `expandQueryWithAliases` (`ol-l5og.11`) is the F8.4/`[D-088]` follow-up:
// alias-aware keyword search, wired into `retrieve()` via the optional
// `RetrieveDeps.registryOverrides` below — see `retrieval/aliasExpansion.ts`.
export { expandQueryWithAliases } from './retrieval/aliasExpansion.js';
export { chunksFromIndex } from './retrieval/chunks.js';
export type {
  CompositeGroundingSignals,
  CompositeGroundingThresholds,
  ComputeCompositeGroundingSignalsParams,
} from './retrieval/compositeSignals.js';
export {
  computeCompositeGroundingSignals,
  meetsCompositeThreshold,
  RECOMMENDED_COMPOSITE_THRESHOLDS,
} from './retrieval/compositeSignals.js';
export type { CosineHit } from './retrieval/cosine.js';
export { cosinePercentile, cosineSimilarity, topKByCosine } from './retrieval/cosine.js';
export type { CourseReadingSetOptions } from './retrieval/course-reading-set.js';
// `[D-544]` (`ol-egov.141.89.3.52`): drafting retrieval is scoped to the course's own reading set.
export {
  courseReadingSetResolver,
  frontmatterWikilinkTargets,
  ownCourseScope,
} from './retrieval/course-reading-set.js';
export { demandToJudgeOperation, judgeOperationToDemand } from './retrieval/demand.js';
export type { EmbeddingCacheEngineDeps } from './retrieval/embeddingCache.js';
export {
  EmbeddingCacheEngine,
  emptyEmbeddingCache,
} from './retrieval/embeddingCache.js';
export type { CourseScopedRetrieval, RetrieveDeps, RetrieveOptions } from './retrieval/engine.js';
export { retrieve } from './retrieval/engine.js';
export type { GateStageSummary } from './retrieval/gateStageRecorder.js';
export { GateStageRecorder } from './retrieval/gateStageRecorder.js';
export type {
  AssembleBandedGroundedContextOptions,
  AssembleGroundedContextOptions,
  BandDecision,
  GateStage,
  GroundedChunk,
  GroundedChunkRef,
  GroundingBandThresholds,
  GroundingBandTier,
  GroundingDiagnostic,
  GroundingDiagnosticHit,
  GroundingJudgePort,
  GroundingJudgeRequest,
  GroundingJudgeVerdict,
  GroundingRefusalReason,
  GroundingResult,
  JudgeRequestRecord,
  ResolveGroundedContextOptions,
} from './retrieval/groundedContext.js';
export {
  assembleBandedGroundedContext,
  assembleGroundedContext,
  classifyGroundingBand,
  PROVISIONAL_GROUNDING_BAND,
  resolveGroundedContext,
} from './retrieval/groundedContext.js';
export type {
  HybridHit,
  HybridRetrievalOptions,
  HybridRetrieveParams,
  MatchSource,
} from './retrieval/hybrid.js';
export { hybridRetrieve } from './retrieval/hybrid.js';
export type { Lexicon } from './retrieval/lexicon.js';
export { buildLexicon, idfFor, lexicalCoverage, tokenize } from './retrieval/lexicon.js';
export { D112_GROUNDING_BAND } from './retrieval/operating-point.js';
export type { RetrievalScope } from './retrieval/request.js';
export type { CourseOf } from './retrieval/scopeFilter.js';
export { applyScope } from './retrieval/scopeFilter.js';
export type {
  CachedEmbeddingEntry,
  EmbeddingCacheStore,
  EmbeddingProvider,
  EmbeddingVector,
  EmbedRequest,
  EmbedResult,
  PersistedEmbeddingCache,
  RerankCandidate,
  RerankedCandidate,
  RerankProvider,
  RerankRequest,
  RerankResult,
  RetrievalChunk,
} from './retrieval/types.js';
// The production `EmbeddingProvider` (C4.1): builds the frozen
// `retrieval.embed.v1` envelope, but leaves the HTTP call itself to an
// injected `WorkerTaskTransport` — the plugin supplies one over `requestUrl`
// (C1.6/INV-1), a Node harness supplies one over `fetch`.
export type {
  WorkerEmbeddingProviderDeps,
  WorkerTaskRequest,
  WorkerTaskTransport,
} from './retrieval/workerProvider.js';
export {
  RETRIEVAL_EMBED_CONTRACT_VERSION,
  RETRIEVAL_EMBED_TASK_ID,
  WorkerEmbeddingError,
  WorkerEmbeddingProvider,
} from './retrieval/workerProvider.js';
// F8.8's post-assessment retrospective (`[POST-1]`, `ol-r68l`, `[D-134]`) —
// what held, what faded, and what carries, over a caller-resolved scope (see
// `retrospective/types.ts`'s module doc for why the scope itself is never
// derived here). `hasAssessmentPassed`/`resolveRetrospectiveOfferStatus` are
// the pure half of the offer mechanism; see `retrospective/offer.ts`'s
// module doc for what is deliberately NOT persisted by this package.
export { buildRetrospective } from './retrospective/build.js';
export {
  hasAssessmentPassed,
  type RetrospectiveOfferEvent,
  type RetrospectiveOfferStatus,
  resolveRetrospectiveOfferStatus,
} from './retrospective/offer.js';
export type {
  RetrospectiveCarriesEntry,
  RetrospectiveCarriesLine,
  RetrospectiveCarryBasis,
  RetrospectiveCarryDestination,
  RetrospectiveConceptCoverage,
  RetrospectiveConceptLine,
  RetrospectiveDeclaredScope,
  RetrospectiveInput,
  RetrospectiveReading,
  RetrospectiveScopeOrigin,
} from './retrospective/types.js';
// [D-077] / C6.2a's immutable content store — her explanation text, the
// grader's feedback and misconception detail, referenced from a review
// event's explainBackGrade.contentRef by id. See review-log/content-store.ts
// for the write-once and referential-integrity discipline.
export type {
  ContentReadResult,
  ContentStoreRecord,
  WriteContentOptions,
  WriteContentResult,
} from './review-log/content-store.js';
export {
  CONTENT_STORE_FOLDER,
  contentStorePath,
  isValidContentId,
  readContentForGrade,
  readContentRecord,
  writeContentRecord,
} from './review-log/content-store.js';
// `[D-046]` clause 4's contest mechanism, mechanised by `[D-095]` (`ol-fgba`
// [DISP-1]). The routing table, the three kind-specific effects, the dispute
// record and its evidence-relative aging, and `[D-095]` §4's named contest-rate
// health check. The dispute record's schema lives in core rather than contracts
// pending the Class C move — see review-log/contest-record.ts's header.
export type {
  ClaimContestState,
  ClaimRendering,
  ClaimRouting,
  ContestedClaim,
  ContestInput,
  ContestOutcome,
  ContestRateReading,
} from './review-log/contest.js';
export {
  CLAIM_ROUTING,
  CONTEST_GESTURE_LABEL,
  CONTEST_RATE_MIN_CLAIMS,
  CONTEST_RATE_THRESHOLD,
  contestClaim,
  contestEffectFor,
  contestOutcomeShapes,
  contestRateHealthCheck,
  contestStateForClaim,
  FORBIDDEN_CONTEST_STRINGS,
  isDisputeCurrent,
  isRoutedRendering,
  quarantinedGradeInstrumentIds,
  resolveDispute,
  reviewLogDisputes,
  routeClaimRendering,
  standingDissent,
  UnroutedClaimError,
  withdrawnStructuralClaims,
} from './review-log/contest.js';
export type {
  ContestEffect,
  ContestedClaimKind,
  ContestedClaimRendering,
  DisputeLogRecord,
  DisputeLogRecordInput,
} from './review-log/contest-record.js';
export { safeParseDisputeLogRecord } from './review-log/contest-record.js';
// [EVID-1] (`ol-0r92.1`) — the per-instrument explain-back history is a
// projection over the review log, never a second write; entries carry
// contentRef only and compose with content-store.ts to resolve evidence.
export type {
  ExplainBackHistoryEntry,
  GradedExplainBackReview,
  PracticeExplanationHistoryEntry,
} from './review-log/explain-back-history.js';
export {
  explainBackGradeEvents,
  explainBackGradeHistoryByInstrument,
  latestExplainBackGradeByInstrument,
  practiceExplanationHistoryByInstrument,
} from './review-log/explain-back-history.js';
// `[D-460]`: the explain-back feedback exposure marker, read back — a
// projection folded from the review log, never stored; see
// review-log/feedback-shown.ts.
export type { ExplainBackFeedbackShownAttempt } from './review-log/feedback-shown.js';
export { explainBackFeedbackShownAttempts } from './review-log/feedback-shown.js';
// D-238/F3.7's format-ask further-call trigger signal — GEN-3.5
// (`ol-2zfj.136`). Her OBSERVED instrument-type order (D7.1), vault-wide;
// see review-log/generation-signals.ts's module doc for the named
// per-course limitation.
export {
  observedInstrumentTypeOrder,
  requestedKindFor,
} from './review-log/generation-signals.js';
export type { MergeReviewLogResult } from './review-log/merge.js';
export { mergeReviewLogRecords } from './review-log/merge.js';
export type { InvalidReviewLogLine, ParseReviewLogResult } from './review-log/parse.js';
export { parseReviewLog } from './review-log/parse.js';
export { isValidDeviceId, REVIEW_LOG_FOLDER, reviewLogPath } from './review-log/path.js';
// D7.1 / `[D-614]`: the practice explanation read back, and the one rule for what counts as
// study activity (a review, or a genuine practice explanation; never evidence) — see
// review-log/practice-explanation.ts.
export type {
  PassagesShownInView,
  PracticeExplanationLogRecord,
  PracticeSupportHistory,
  PracticeSupportShown,
  StudyActivityEntry,
} from './review-log/practice-explanation.js';
export {
  isGenuinePracticeExplanation,
  isPracticeExplanation,
  isStudyActivity,
  practiceExplanationForAttempt,
  practiceExplanationSupportShown,
  studiedConceptOf,
} from './review-log/practice-explanation.js';
export { readReviewLogFile } from './review-log/read.js';
export type {
  ReviewLogFileConflict,
  ReviewLogFileContent,
  ReviewLogReading,
} from './review-log/reading.js';
export { readReviewLogContents } from './review-log/reading.js';
// F2.6's durable half (D-020): the suspended set is a projection folded from
// the review log, never stored — see review-log/suspension.ts.
export { isInstrumentSuspended, suspendedInstrumentIds } from './review-log/suspension.js';
// The one review-log migration site (D-020, `ol-t3sd`, `ol-g6zg`). One function
// per version hop, chained; there is deliberately no other migration anywhere,
// and each hop takes exactly one argument so it cannot consult current state.
export { upgradeV1, upgradeV2, upgradeV3 } from './review-log/upgrade.js';
// INV-6's accept step, evidenced (`ol-548w`): the verdict projection folded
// from the review log, never stored — see review-log/verdicts.ts.
export { latestVerdictByInstrument, reviewLogVerdicts } from './review-log/verdicts.js';
export type {
  AppendDisputeLogResult,
  AppendExplainBackFeedbackShownLogResult,
  AppendExplainBackOfferLogResult,
  AppendExplainBackSetAsideLogResult,
  AppendMisconceptionObservedLogResult,
  AppendMisconceptionObservedOptions,
  AppendNonAttemptLogResult,
  AppendPracticeExplanationOptions,
  AppendPracticeExplanationResult,
  AppendRetrospectiveOfferLogResult,
  AppendReviewLogOptions,
  AppendReviewLogResult,
  AppendSourceRegisteredLogResult,
  AppendSuccessionLogResult,
  AppendSuspendLogResult,
  AppendVerdictLogResult,
  ExplainBackFeedbackShownLogRecordInput,
  ExplainBackOfferLogRecordInput,
  ExplainBackSetAsideLogRecordInput,
  MisconceptionObservedLogRecordInput,
  NonAttemptLogRecordInput,
  PracticeExplanationLogRecordInput,
  RecordPracticeExplanationInput,
  RecordPracticeExplanationOptions,
  RecordPracticeExplanationResult,
  RetrospectiveOfferLogRecordInput,
  ReviewLogRecordInput,
  SourceRegisteredLogRecordInput,
  SuccessionLogRecordInput,
  SuspendLogRecordInput,
  VerdictLogRecordInput,
} from './review-log/write.js';
export {
  appendDisputeRecord,
  appendExplainBackFeedbackShownRecord,
  appendExplainBackOfferRecord,
  appendExplainBackSetAsideRecord,
  appendMisconceptionObservedRecord,
  appendNonAttemptRecord,
  appendPracticeExplanationRecord,
  appendRetrospectiveOfferRecord,
  appendReviewLogRecord,
  appendSourceRegisteredRecord,
  appendSuccessionRecord,
  appendSuspendRecord,
  appendVerdictRecord,
  recordPracticeExplanation,
} from './review-log/write.js';
// The sweep's recall constant in the same module is deliberately NOT exported here (row 38: it is
// authoring intent for the ordinary generation sweep and no other path, and
// `routing/demand-ask-callers.spec.ts` pins its callers by scanning source text for its name), so
// its one caller reaches it by a deliberate deep import.
export type {
  AskSource,
  DemandAsk,
  DemandMapping,
  DemandOrigin,
} from './routing/demand-ask.js';
export {
  askFromDemand,
  askFromHeading,
  askFromInstrumentReading,
  NO_DEMAND_ASKED,
  questionWordOf,
} from './routing/demand-ask.js';
export type {
  AuthoringDemandFields,
  DemandRouting,
  DemandRoutingCount,
  DemandRoutingReason,
  UnmetAsk,
} from './routing/demand-routing.js';
export {
  authoringDemandFields,
  DEMAND_ROUTING_REASONS,
  DemandRoutingCounter,
  demandRoutingReasonOf,
  routeDemandAsk,
  unmetAskOf,
} from './routing/demand-routing.js';
// Component register row 2.2's KC-type-to-instrument routing policy
// (`ol-tqd5`, `ol-dlr1`) — a pre-registered default, not a measured
// baseline (n=1 has no power to test one). **No caller exists yet**,
// deliberately: the same two-hops-behind-ready-inputs gap
// `./concept/knowledge-kind.js` documents for its own entry point — see
// `./routing/instrument-mix.js`'s module doc.
export type {
  ConceptInstrumentInventory,
  InstrumentEmphasis,
  InstrumentMix,
  InstrumentMixGap,
  RoutingGroup,
} from './routing/instrument-mix.js';
export {
  CARDS_FOR_EVERYTHING_NULL,
  EMPHASIS_ORDER,
  EMPTY_INVENTORY,
  instrumentMixGaps,
  ROUTING_GROUP_INSTRUMENT_TYPES,
  ROUTING_GROUPS,
  routeKnowledgeKind,
  routeKnowledgeKindClassification,
  routingReason,
  UNCLASSIFIED_MIX,
} from './routing/instrument-mix.js';
// RHY-3's schedule-extraction build chain, step 2 (`ol-4chx` -> `ol-r6s0` ->
// `ol-hna1` -> `ol-at1a`): case-insensitive course association plus explicit
// ambiguity handling for step 1's parsed events. No production caller yet —
// see `./schedule/associate.ts`'s module doc for the exact scope boundary.
export {
  type AssociatedScheduleEvent,
  associateScheduleEvents,
  type CourseLabelMatch,
  matchCourseLabel,
  type ScheduleAssociationMiss,
  type ScheduleAssociationReport,
  type UnmatchedScheduleEvent,
} from './schedule/associate.js';
// RHY-3's schedule-extraction build chain, step 1 (`ol-4chx` -> `ol-r6s0` ->
// `ol-hna1` -> `ol-at1a`): evidence-based calendar-note discovery and the
// narrow event-line grammar scan. No production caller yet — `ol-at1a` wires
// the eventual freshness signal into a displayed surface; see
// `./schedule/discover.ts`'s module doc for the exact scope boundary and the
// four Class C stops this build must not cross.
export {
  discoverScheduleEvents,
  type ScheduleDiscoveryReport,
  type ScheduleEventRecord,
  type ScheduleNoteScan,
  type ScheduleTimeRange,
  scanNoteForScheduleEvents,
} from './schedule/discover.js';
// RHY-3's schedule-extraction build chain, step 3 (`ol-4chx` -> `ol-r6s0` ->
// `ol-hna1` -> `ol-at1a`): weekday recurrence detection over step 2's matched
// events, forward extrapolation past a stale synced window, and the
// freshness measure combining both with a caller-supplied "last arrival"
// fact. No production caller yet — `ol-at1a` wires the freshness signal
// into the displayed rhythm surface; see `./schedule/freshness.ts`'s module
// doc for the exact scope boundary and RHY-3 §8's four Class C stops this
// build must not cross.
export {
  ARRIVAL_GRACE_DAYS,
  type CourseFreshnessBasis,
  type CourseFreshnessReading,
  type CourseFreshnessStatus,
  computeCourseFreshness,
  computeScheduleFreshness,
  EXTRAPOLATION_BOUND_WEEKS,
  MIN_HISTORICAL_SESSIONS_TO_TRUST,
} from './schedule/freshness.js';
export {
  type CourseRecurrencePattern,
  detectRecurrencePattern,
  mostRecentExpectedOccurrence,
  type RecurringWeekday,
} from './schedule/recurrence.js';
// [ILB-ATT] The declared FSRS-6 configuration and the cold-start resolver
// (`ol-egov.141.89.9.4`) — see `./scheduler/fsrs-scheduler.js`'s own module
// doc for the declared-vs-delivered rule.
export type { ResolvedSchedulerConfiguration } from './scheduler/fsrs-scheduler.js';
export {
  createFsrsScheduler,
  DECLARED_SCHEDULER_CONFIGURATION,
  resolveSchedulerConfiguration,
} from './scheduler/fsrs-scheduler.js';
// D-238/F3.7's deck-served-out-or-lapsed further-call trigger signal —
// GEN-3.5 (`ol-2zfj.136`). Reuses F2.12's already-ratified
// `CONFUSION_ROUTING_LAPSE_THRESHOLD` (exported elsewhere in this barrel);
// see scheduler/generation-signals.ts's module doc.
export type {
  DeckServingSignal,
  DeckServingSignalInput,
} from './scheduler/generation-signals.js';
export { deckServingSignal } from './scheduler/generation-signals.js';
// `[D-240]` item 2's serving rule (`ol-2zfj.71` [SESS-7]) — ONE
// implementation, called by both session composers. Exported because the
// harness's three-arm sweep selects the policy by name and because
// `DEDUPE_DEFERRAL_INTERVAL_MULTIPLIER` is cited by the pre-commitment; the
// predicates themselves are exported so a caller can ask the question without
// composing a session (nothing does yet — the composers are the callers).
export {
  DEDUPE_DEFERRAL_INTERVAL_MULTIPLIER,
  firstIntervalDaysAfterGood,
  hasWaitedItsOwnInterval,
  type RecallServingCandidate,
  recallOutranksFormatPreference,
  type ServingPolicy,
} from './scheduler/serving.js';
export type {
  // The recall-probability half of the port (`VIT-1`, `ol-1bjz`). Exported
  // here rather than left as a deep import because every out-of-package caller
  // — the mastery surface that will read a concept's vitality, and the test
  // fakes that have to satisfy `Scheduler` at all — needs to name both shapes.
  RetrievabilityInput,
  RetrievabilityOutput,
  ScheduleInput,
  ScheduleOutput,
  Scheduler,
  SchedulerConfiguration,
  SchedulerConfigurationSource,
  SchedulerState,
} from './scheduler/types.js';
// F8.1's six-state grove coverage computation (`[D-054]`, `ol-o8eo`) — the
// examiner-declared denominator (F1.5/F4.1), never Olea's own inference.
// `./scope/coverage.ts` classifies one concept; `./scope/grove.ts` assembles
// a whole course's reading (declared / inferred / no-registered-source) and
// F8.3's count-and-source summary. See `./scope/grove.ts`'s module doc.
export type {
  ClassifyDeclaredConceptInput,
  DeclaredConceptClassification,
  GroveDeclaredState,
  TaughtSignalEvidence,
} from './scope/coverage.js';
export {
  classifyDeclaredConcept,
  GROUND_STALL_STREAK_THRESHOLD,
  isVolunteer,
} from './scope/coverage.js';
export type {
  BuildGroveModelInput,
  BuildGroveModelResult,
  GroveCell,
  GroveCourseModel,
  GroveCourseSummary,
  GroveMaterialGapCell,
  GroveModelDecidedCell,
  GroveModelDecidedDeclinedPlacement,
  GroveModelDecidedListing,
  GroveModelDecidedPlacement,
  GroveVolunteerCell,
} from './scope/grove.js';
export { buildGroveModel } from './scope/grove.js';
// F8.2's step-two producer (`ol-egov.141.89.7.51`, `[D-465]`): the course's decks and supplied
// transcripts, read for each concept's name by the examiner side's whole-word rule, become
// `TaughtSignalEvidence` for `buildGroveModel`'s `taughtSignals`. Pure; the grove provider
// gathers the text (`packages/plugin/src/grove/taught-signal-material.ts`).
export type {
  ProduceTaughtSignalsInput,
  StepTwoMaterial,
  StepTwoMaterialKind,
  StepTwoTextUnit,
} from './scope/taught-signal-producer.js';
export { produceTaughtSignals } from './scope/taught-signal-producer.js';
// The session pipeline (P2-T07's missing half): walk her vault for instruments,
// bind each to its concept and courses, replay the review log into per-instrument
// scheduling state, and hand the result to `composeQueue`. `buildReviewSession`
// is the one entry point; `instrument-id.ts` is the one seam where D-030's
// ruled identity derivation lives (stamped identity, `ol-k7eg`), and the
// derivation module itself still writes nothing into her notes — the write
// half is `mcq-format.ts`'s `stampMcqId` and `card-format.ts`'s
// `stampQaCardBlockId`.
// `[SESS-8.4]` (`ol-egov.132.4`): translates the study-session composer's own
// `StudySessionItem[]` into `QueueItem`s, off the SAME kept enumeration
// `buildReviewSession` above produces — see `session/build.ts`'s own doc.
export type {
  BuildReviewSessionInput,
  ComposedSessionQueueItemsInput,
  ReviewSession,
} from './session/build.js';
export {
  buildReviewSession,
  queueItemsFromComposedSession,
  toQueueCandidate,
} from './session/build.js';
// `[SESS-13]` (`ol-egov.132.14`): C5.5's session clustering (`[D-091]`) and the
// `PastSessionRecord` history `study-session/window.ts`'s `computeWindowDeficit`
// reads — the projection that module's own doc declined to invent.
export type {
  ClusteredSession,
  ClusterReviewSessionsOptions,
  PastSessionsFromReviewLogInput,
} from './session/cluster.js';
export {
  clusterReviewSessions,
  pastSessionsFromReviewLog,
  RECEIVED_SECONDS_PER_ITEM_CAP,
  SESSION_CLUSTERING_GAP_SECONDS,
} from './session/cluster.js';
export { toDueInstruments } from './session/due-instruments.js';
export type { EnumerateVaultInstrumentsOptions } from './session/enumerate.js';
export { enumerateVaultInstruments, readMintedConcepts } from './session/enumerate.js';
export type { FloorLoadConcept, FloorLoadTally } from './session/floor-load.js';
export { floorLoadOf } from './session/floor-load.js';
export type { ReadReviewLogHistoryOptions, ReviewLogHistory } from './session/history.js';
export { REVIEW_LOG_EXTENSION, readReviewLogHistory } from './session/history.js';
export type { InstrumentIdInput, InstrumentIdSource } from './session/instrument-id.js';
export { PROVISIONAL_ID_PREFIX, provisionalInstrumentId } from './session/instrument-id.js';
// F5.3a / R7's scheduling-observation reader (`[D-083]`/`[D-087]`, `ol-0r92.11`)
// — which neighbour-concept observations are still live, replayed from the
// same log `replaySchedulerStates` reads. See `replay.ts`'s own doc for why
// "unconsumed" is decided by a LATER graded explain-back on the neighbour
// concept, never by the ordinary review this reader's consumer (below) fires
// FROM.
export type {
  ReplayedInstrument,
  ReplayResult,
  UnconsumedSchedulingObservation,
} from './session/replay.js';
export {
  replayedStateOf,
  replaySchedulerStates,
  replayUnconsumedSchedulingObservations,
} from './session/replay.js';
// The one rule for which concept an ordinary instrument or review record scores
// (`[D-419]`/`[D-423]`, `ol-egov.141.89.9.65`, `ol-egov.141.89.9.73`): index 0 of its own
// concept list is the scored concept, every later id is context and earns no credit.
export type { ConceptListCarrier } from './session/scored-concept.js';
export {
  contextConceptIds,
  creditsConcept,
  orderNoteConcepts,
  scoredConceptId,
  scoredConceptOf,
} from './session/scored-concept.js';
export type {
  ClozeInstrumentRecord,
  InvalidCardReport,
  InvalidClozeReport,
  InvalidMcqReport,
  McqInstrumentRecord,
  QaInstrumentRecord,
  UnboundInstrumentReport,
  VaultInstrumentEnumeration,
  VaultInstrumentRecord,
} from './session/types.js';
// The `[D-101]` source-materiality classifier (knowledge model §3.2) — F1's
// block that F3.8 (`../generate/voice-sources.js`) and F3.9
// (`../generate/style-profile.js`) consume. See `./source/materiality.js`'s
// own module doc for the cascade, its tier ordering, and what is
// deliberately not wired yet (the arrival declaration, the repair badge).
export type {
  ClassifiedMateriality,
  DeclaredMadeBy,
  MaterialityAuthorship,
  MaterialityCorrection,
  MaterialityCues,
  MaterialityCurationAuthority,
  MaterialityFact,
  MaterialityProvenance,
  MaterialityProvenanceSource,
} from './source/materiality.js';
// D-465 (`ol-egov.141.89.3.42`): lecture-transcript authority, speaker and endorsement facts,
// explicit lecture association, and the mention-is-not-scope guard.
export {
  carriesNotHersMarkers,
  classifyMateriality,
  expireCorrectionIfMaterial,
  factForMadeBy,
  folderPriorFor,
  parseMadeBy,
  resolveMateriality,
  structuralNotHersFragment,
  transcriptMateriality,
  UNKNOWN_MATERIALITY,
} from './source/materiality.js';
// `[D-446]` option (a) (`ol-egov.141.89.5.32`): the ONE versioned passage segmentation and
// normalisation rule authoring and reading share. See `./source/passage-identity.js`'s module doc.
export type {
  CitationPassageOutcome,
  DigestLocation,
  PassageCitation,
  PassageKind,
  PassageLevel,
  PassageLocation,
  PassageRule,
  PassageSegment,
} from './source/passage-identity.js';
export {
  CURRENT_PASSAGE_RULE,
  citePassage,
  currentPassageRule,
  digestPassage,
  locatePassageByDigest,
  locatePassageByText,
  normalisePassageText,
  PASSAGE_RESEMBLANCE_FLOOR,
  PASSAGE_RULE_V1,
  PASSAGE_RULE_VERSION,
  PASSAGE_RULES,
  parsePassageDigest,
  passageRecall,
  sealCitationPassage,
  segmentPassages,
  soleBlockPassage,
  TRANSCRIPT_RESEMBLANCE_FLOOR,
  TRANSCRIPT_RUN_MERGE_GAP_PASSAGES,
} from './source/passage-identity.js';
export {
  DEFAULT_SOURCES_FOLDER,
  declaredMadeByFromFrontmatter,
  isRegisterableDocument,
  projectRegisteredFiles,
  registerSources,
} from './source/register.js';
export type {
  NonQuestionHeading,
  PastPaperSegmentationResult,
  QuestionBlock,
} from './source/segment-past-paper.js';
export { segmentPastPaper } from './source/segment-past-paper.js';
export type {
  LectureBundle,
  LectureFileKind,
  LinkedFile,
} from './source/transcript-association.js';
export { associateLectures } from './source/transcript-association.js';
export type {
  AttributedPassage,
  ClaimUse,
  EndorsedClaim,
  EndorsementType,
  SpeakerLabelRule,
  SpeakerProvenance,
  TranscriptAttribution,
  TranscriptPassageInput,
  TranscriptSourceAuthority,
  TranscriptSpeaker,
} from './source/transcript-attribution.js';
export {
  attributeTranscript,
  claimsUsableFor,
  endorsementAllowsUse,
  isAdmissibleExplanation,
  PROVISIONAL_SPEAKER_LABEL_RULE,
  speakerForLabel,
  TRANSCRIPT_SOURCE_AUTHORITY,
} from './source/transcript-attribution.js';
export type { ConceptAttestation, ConceptAttestationOrigin } from './source/transcript-scope.js';
export { declaredScopeNamesFrom } from './source/transcript-scope.js';
export type {
  RegisteredFileSpec,
  RegisterSourcesOptions,
  Source,
  SourceRegistrationReport,
  SourceRole,
} from './source/types.js';
export type {
  FindUnreadableFilesOptions,
  UnreadableFile,
  UnreadableReason,
} from './source/unreadable.js';
export { findUnreadableFiles, reasonForExtractionOutcome } from './source/unreadable.js';
// `[D-540]` (`ol-egov.141.89.7.76`): the spend ledger's stored format, its 120-day period sum, the
// admission rule (scope reads pause at 80 percent of USD 12, extraction runs to 100 percent) and
// each task's declared per-call price ceiling. Pure; the plugin's `spend/` folder holds the vault
// store and the adapters' allowance helper.
export {
  admitSpend,
  alignmentRefusalMaterial,
  demandRefusalMaterial,
  deviceOfSpendLedgerPath,
  type ParsedSpendLine,
  parseSpendLedgerLine,
  SPEND_LEDGER_FOLDER,
  SPEND_LEDGER_VERSION,
  type SpendAdmission,
  type SpendHoldEntry,
  type SpendLedgerDiagnostics,
  type SpendLedgerEntry,
  type SpendLineProblem,
  type SpendRefusalEntry,
  type SpendReleaseEntry,
  type SpendSettleEntry,
  type SpendSummary,
  serializeSpendLedgerEntry,
  spendLedgerPath,
  spendRefusalKey,
  summarizeSpendLedger,
} from './spend/ledger.js';
export {
  BILLABLE_CALLS_PER_REQUEST,
  DECLARED_INPUT_OVERBOUND_TOKENS,
  holdUsdFor,
  inputBoundTokens,
  isSpendTaskId,
  perCallCeilingUsd,
  RESERVATION_TOKENS_PER_CHARACTER,
  SCOPE_READING_PAUSE_FRACTION,
  SPEND_LIMIT_USD,
  SPEND_PERIOD_DAYS,
  SPEND_TASK_IDS,
  SPEND_TASK_PRICES,
  type SpendTaskId,
  type SpendTaskPrice,
  STALE_HOLD_HOURS,
  toMicroUsd,
  WORST_CASE_HOLD_USD,
} from './spend/prices.js';
// The two shared stage contracts, Decision and Writing, their shared
// provenance/failure arm, and one small pure adapter per existing core seam
// (`ol-egov.141.89.20`, design in `[D-300]`'s review) — landed the same way
// `./concept/revision/index.js` did above. No production caller yet, by
// design: each chain adopts its contract in its own build bead. See
// `./stage-contract/index.js`'s own module doc.
export * from './stage-contract/index.js';
// The absence signal register row 3.8 names (F6.6; `ol-v7r5.18`): "days since
// her last review", derived from the review log's own timestamps.
export { daysSinceLastReview } from './study-session/absence.js';
// F2.24's application-probe readiness trigger (`[D-335]`, `[D-394]`; `ol-v7r5.74`) — reuses
// strong-recall-proposal.ts's own margin, no new constant. Structurally dark: no live caller
// wires this in yet, and APPLICATION_PROBE_OFFER_LIVE is pinned false pending separately
// authorised spend (see that module's own doc for the D-072 gate and what is left for another
// lane — the review-log schema splice and the session/main.ts wiring).
export type {
  ApplicationProbeOffer,
  ApplicationProbeOfferReason,
  ApplicationProbeSincePresentation,
  ApplicationProbeTriggerDecision,
  ApplicationProbeTriggerInput,
  NoApplicationProbeOffer,
  NoApplicationProbeOfferReason,
} from './study-session/application-probe-trigger.js';
export {
  APPLICATION_PROBE_OFFER_LIVE,
  APPLICATION_PROBE_TRIGGER,
  applicationProbeOfferLine,
  evaluateApplicationProbeTrigger,
  PROBE_OFFER_FORBIDDEN_PHRASES,
} from './study-session/application-probe-trigger.js';
// The session builder (F4.6, F4.7, F4.8; P5-T06b). Pure selection over the gap
// view's own order — it ranks nothing, recomputes no exam proximity, and widens
// no format map; study-session/build.ts's module doc states each of those three
// refusals and why. `duration.ts` is the first reader of the review log's
// `durationMs` and is explicit, in a field rather than a comment, about which
// of its numbers are measured from her history and which are stated
// assumptions.
export type {
  BuildStudySessionInput,
  SessionAssessmentCountdown,
  SessionFormatMatch,
  StudySessionItem,
  StudySessionModel,
  StudySessionOmission,
  StudySessionOmissionReason,
} from './study-session/build.js';
export { buildStudySession, CONCEPT_SIZE_SECONDS_MULTIPLIER } from './study-session/build.js';
// Session composition (SESS-1/`ol-xd1v`, SESS-2/`ol-4a78`; `[D-113]`). The
// layer above `build.ts`'s fill — decides which concepts are eligible and in
// what order (obligation class, cross-course allocation, F2.18 course
// blocks) — see compose.ts's module doc for the full algorithm.
export type {
  BuildComposedStudySessionInput,
  ClassifiedRow,
  ComposedStudySession,
  ComposeSessionRowsInput,
  ComposeSessionRowsResult,
  ObligationClass,
  ObligationClassification,
  ObligationOverflowEntry,
  ObligationSignals,
} from './study-session/compose.js';
// `fillWholeGroups`, `groupConceptRows`, `selectDominantCourse`, `withinBlockGroupingScore` and
// `withinBlockOrder` (plus the `ClassifiedRow` type above) are `ol-egov.141.89.10.4` [ILB-PLN-4]
// part 5's addition: the compose family's smallest pure deciding functions, exported so
// `scripts/harness/ilb-pln/` (olea-service) can drive the `focus`, `order` and `fill` case
// families against light fixtures built from each case's own declared facts, without needing the
// full GapRow/QaInstrumentRecord roster their only production caller
// (composeFocusedSelection/composeSessionRows) builds them from. Kept in ONE export statement per
// specifier (biome's organizeImports assist merges a second one from the same module) rather than
// a visually separate block.
export {
  buildComposedStudySession,
  classifyObligation,
  composeSessionRows,
  extendComposedStudySession,
  fillWholeGroups,
  groupConceptRows,
  RETRIEVAL_BASELINE_STAGE_LADDER_DAYS,
  selectDominantCourse,
  withinBlockGroupingScore,
  withinBlockOrder,
} from './study-session/compose.js';
// The composition log (`[D-395]`) — the append-only stream composition records are written to
// and read back from, one file per day per device beside `.olea/reviews/` (never inside it,
// condition 4: never study activity). See composition-log.ts's module doc.
export type {
  AppendCompositionRecordResult,
  ReadCompositionLogResult,
} from './study-session/composition-log.js';
export {
  appendCompositionRecord,
  COMPOSITION_LOG_FOLDER,
  compositionLogPath,
  compositionRecordsOfSession,
  readCompositionLog,
  resolveCompositionRecord,
} from './study-session/composition-log.js';
// The composition record (`[D-331]`, `[D-395]`, `ol-egov.141.89.10.65`): what a composition
// selected, set aside and used, frozen at composition time and never a review event. See
// composition-record.ts's module doc for what the record is and is not.
export type {
  CompositionAllocationEntry,
  CompositionChosenItem,
  CompositionDeclaredConstants,
  CompositionIdNonceSource,
  CompositionKind,
  CompositionProvenance,
  CompositionRecord,
  CompositionRecordContext,
  CompositionSteering,
  ExtendedCompositionRecordContext,
  InvalidCompositionLogLine,
  ParseCompositionLogResult,
} from './study-session/composition-record.js';
export {
  buildCompositionRecord,
  buildExtendedCompositionRecord,
  COMPOSITION_KINDS,
  COMPOSITION_RECORD_SCHEMA_VERSION,
  mintOpaqueCompositionId,
  OPAQUE_COMPOSITION_ID_PREFIX,
  parseCompositionLog,
  parseCompositionRecord,
  serializeCompositionRecord,
} from './study-session/composition-record.js';
export type {
  DurationEstimateSource,
  DurationModel,
  DurationModelBasis,
  EstimateDurationsOptions,
  InstrumentDurationEstimate,
} from './study-session/duration.js';
export {
  ASSUMED_INSTRUMENT_SECONDS,
  DEFAULT_MIN_MEASURED_REVIEWS,
  EXPLAIN_BACK_ASSUMED_SECONDS,
  estimateInstrumentDurations,
  MINIMUM_ESTIMATE_SECONDS,
  SESSION_INSTRUMENT_TYPES,
} from './study-session/duration.js';
// Accepted explain-back's presence inside a composed session (F2.14a,
// `[D-126]`) — priced, never selected. See explain-back.ts's module doc for
// why this is a separate shape from `StudySessionItem`.
export type { AcceptedExplainBack, ComposedExplainBackItem } from './study-session/explain-back.js';
export {
  priceAcceptedExplainBacks,
  totalExplainBackSeconds,
} from './study-session/explain-back.js';
// `ol-95vv.3`'s verdict-seam write: the study-session half of `[D-117]`'s
// "rides the same review event" ruling — spreads `explainBackGrade`/
// `schedulingObservation` onto the subject's own `ReviewLogRecordInput` and
// appends it. No barrel export until `ol-cqz8`, which is the first caller
// outside `packages/core` (`packages/plugin/src/explain-back/solo-review.js`).
export type {
  ComposeGradedExplainBackReviewRecordInput,
  GradedExplainBackReviewSubject,
  RecordGradedExplainBackReviewInput,
} from './study-session/explain-back-grade-write.js';
export {
  composeGradedExplainBackReviewRecord,
  findRecordedAttempt,
  recordGradedExplainBackReview,
} from './study-session/explain-back-grade-write.js';
export type { ConceptInstrumentIndex } from './study-session/instrument-index.js';
export { buildConceptInstrumentIndex } from './study-session/instrument-index.js';
// Re-entry after absence (register row 3.8, `ol-nhxa`) — the SAME selection rule at a
// smaller budget, never a second mechanism.
export type {
  ComposedReentrySession,
  ComposeReentrySessionInput,
  ReentryStudySessionView,
} from './study-session/reentry.js';
export {
  clampReentryBudgetMinutes,
  composeReentrySession,
  isReentryDue,
  REENTRY_ABSENCE_THRESHOLD_DAYS,
  REENTRY_SIZE_FLOOR_MINUTES,
} from './study-session/reentry.js';
// F2.21's strong-recall trigger (`ol-v7r5.1 / MSTG-2`; foundation item 18,
// `[D-076]`, round 3) — the third condition that PROPOSES the on-demand
// explain-back, never a scheduled item. See strong-recall-proposal.ts's module
// doc for why the proposal shape carries nothing a composer could rank.
export type {
  NoProposalReason,
  StrongRecallNoProposal,
  StrongRecallProposal,
  StrongRecallProposalDecision,
  StrongRecallProposalInput,
  StrongRecallReason,
} from './study-session/strong-recall-proposal.js';
export {
  evaluateStrongRecallProposal,
  STRONG_RECALL_MARGIN_DAYS,
  STRONG_RECALL_PROPOSAL_TRIGGER,
  strongRecallPromptLine,
} from './study-session/strong-recall-proposal.js';
export type { SupportLevelPresentation } from './study-session/support-level-chooser.js';
export {
  chooseSupportLevel,
  supportLevelStateFromHistory,
} from './study-session/support-level-chooser.js';
// Component register 3.9's CHOOSER (SUPP-1, `ol-7883`) — picks the support
// level an instrument is presented with from a concept's real review
// evidence, at a granularity finer than card-level correctness, and lets it
// recede as she demonstrates she no longer needs it. `./support-level/`
// (round 19/20) built the ladder rules this folds over; nothing built the
// fold itself before this.
export type { GradedReviewEvidence } from './study-session/support-level-signal.js';
export { deriveFailureShape } from './study-session/support-level-signal.js';
// `[FOCUS-3b]` (`ol-ulj7`): D-092's real, session-denominated window
// deficit — see window.ts's module doc for what it is (pure arithmetic over
// an already-clustered per-session history) and is not (it does not cluster
// the review log itself; C5.5's own clustering rule has no implementation
// anywhere in this codebase yet).
export type { PastSessionRecord, WindowDeficitEntry } from './study-session/window.js';
export {
  computeWindowDeficit,
  WINDOW_SLACK_SESSIONS,
  windowWidthSessions,
} from './study-session/window.js';
// [ILB-ATT] The support-level history the ladder and chooser fold over
// (`ol-egov.141.89.9.4`) — see `./support-level/history.js`'s own module doc.
export type {
  SupportLevelHistory,
  SupportLevelHistoryOptions,
} from './support-level/history.js';
export { buildSupportLevelHistory, NO_LADDER_SUPPORT_LEVEL } from './support-level/history.js';
// Support-level ladder (register row 3.9, `ol-ry2k`, `[D-094]`) — session-boundary
// transitions only; self-assessment adjusts the offer, never the persisted level.
export {
  advanceSupportLevel,
  ESCALATION_FAILURE_COUNT,
  initialSupportLevelState,
  RECESSION_CLEAN_STREAK_THRESHOLD,
  SNAPBACK_RECESSION_MULTIPLIER,
  type SupportLevelState,
  supportLevelActuallyShown,
} from './support-level/ladder.js';
export { type SupportLevelReviewFields, supportLevelReviewFields } from './support-level/record.js';
export {
  applySelfAssessment,
  type SelfAssessmentFeeling,
} from './support-level/self-assessment.js';
export {
  ESCALATION_FAILURE_SHAPES,
  type FailureShape,
  isEscalationTrigger,
  lowerSupportLevel,
  raiseSupportLevel,
  type SessionSupportOutcome,
  SUPPORT_LEVEL_ORDER,
  type SupportLadderTier,
  type SupportLevel,
} from './support-level/types.js';
// `findMentionedTermsAfter`: tier 3's own "names it" rule, exported for the sweep's routing input
// (`ol-egov.141.89.3.56`, `[D-547]`) so routing and the producer never disagree on what naming means.
export { extractTier3Evidence, findMentionedTermsAfter } from './tier3-evidence/build.js';
export type {
  ConceptCitation,
  ConceptCitationKind,
  // `ol-egov.141.89.7.51`: the derived text tier 3 already extracted, handed back on request
  // (`ExtractTier3EvidenceOptions.includeDerivedUnits`) for the grove's step-two producer.
  DerivedTextUnit,
  ExtractTier3EvidenceOptions,
  ExtractTier3EvidenceResult,
  PastPaperCluster,
  PastPaperClusterQuestion,
  // What tier-3 extraction actually read, one row per source, zero-yield rows
  // included — `ol-cvsc`'s read-path half. `gap/coverage.ts` is its first
  // user-facing consumer, and needs the row shape nameable outside this
  // package to be usable from `packages/plugin`.
  SourceCoverage,
  SourceLimitation,
  // [EXT-8] / `ol-ac7g`: relocated from `./concept/evidence.js` — that path
  // is a compatibility shim now (see its own doc comment), kept alive only
  // because `./concept/extract.ts` still imports from it.
} from './tier3-evidence/types.js';
// The Today panel (F6.1, P2-T09). The whole of what the panel decides lives
// here so `packages/plugin`'s view stays a renderer — see today/panel.ts.
// F6.9's arrivals stage (`ol-egov.141.89.11.4`) — the `detectRhythm` input
// this package doesn't itself compute; see today/arrivals.ts's module doc.
export type {
  CourseArrivalStatus,
  CourseArrivalsInput,
  CourseArrivalsReading,
  ProcessedRevision,
  ProcessedRevisionReadState,
} from './today/arrivals.js';
export { detectArrivals, detectCourseArrivals, toRhythmCourseInput } from './today/arrivals.js';
export type { CalendarDay } from './today/calendar-day.js';
export {
  calendarDayFromLocalDate,
  calendarDayOfTimestamp,
  calendarDaysEndingOn,
  isCalendarDay,
  shiftCalendarDay,
} from './today/calendar-day.js';
// Every claim the Today panel asserts, enumerated so the contest gesture goes
// on all of them rather than on the ones a renderer remembered (`ol-fgba`).
export type {
  EnumerateTodayClaimsInput,
  EventsEvidenceRef,
  HeldReadingBasis,
  TodayClaim,
} from './today/contest.js';
export {
  claimHasConcepts,
  contestedClaimFor,
  enumerateTodayClaims,
  evidenceBasisOf,
  heldReadingBasis,
} from './today/contest.js';
export type {
  CourseDueCount,
  DueInstrument,
  DueSummary,
  SummariseDueOptions,
} from './today/due.js';
export { isDueThrough, summariseDue } from './today/due.js';
// Cross-term recognition (F8.7, `[D-058]`, `ol-y6h1`) — a screen over existing data;
// fires only on exact concept-id match across courses, never a merge.
export type {
  EarlierCourseEvidence,
  EarlierCourseRecognition,
  EarlierCourseRecognitionInput,
} from './today/earlier-course-recognition.js';
export { buildEarlierCourseRecognitions } from './today/earlier-course-recognition.js';
// F6.2's per-course mastery overview (`ol-lohq`) — grouping over
// `masteryDistribution`, never a second mastery calculation.
export type {
  CourseMastery,
  MasteryOverview,
  MasteryOverviewInput,
} from './today/mastery-overview.js';
export { buildMasteryOverview } from './today/mastery-overview.js';
export type { TodayPanelInput, TodayViewModel } from './today/panel.js';
export { buildTodayPanel } from './today/panel.js';
// F6.9's rhythm reading (`ol-v7r5.6`, `RHY-2`) — nameable outside this
// package so `packages/plugin`'s ingestion and Today-panel wiring can build
// `RhythmCourseInput`s and read a `TermWindow`, the same reachability need
// `SourceCoverage` above states for `gap/coverage.ts`.
export type {
  RhythmCourseInput,
  RhythmCourseReading,
  RhythmInput,
  RhythmInsight,
  RhythmMeasured,
  RhythmStatus,
  TermWindow,
} from './today/rhythm.js';
export {
  DECLARED_FLAT_TEMPO_WEIGHT,
  detectRhythm,
  MIN_TEMPO_WEIGHT_FOR_THRESHOLD_DIVISOR,
  QUIET_DAYS_THRESHOLD,
  resolveTermBoundary,
} from './today/rhythm.js';
export type { ComputeStreakOptions, StreakDay, StreakSummary } from './today/streak.js';
export { computeStreak, DEFAULT_WEEK_LENGTH, studyDays } from './today/streak.js';
// F5.1 voice input: audio -> transcript -> the SAME `GradeExplainBackInput`
// typed input already uses (`ol-p4t01`, `[D-007]`). Voice is an input method,
// not a new grading path — see transcription/transcribe.ts's module doc for
// the reachability seam this stops at (no plugin wiring, no recording UI).
export type {
  ExplainBackPromptContext,
  TranscribeAudioWireRequest,
  TranscribeAudioWireResponse,
  TranscriptionCaller,
} from './transcription/transcribe.js';
export { buildGradeExplainBackInputFromTranscript } from './transcription/transcribe.js';
// The production `TranscriptionCaller`, mirroring `createWorkerJudgeCaller`
// exactly: builds the frozen `audio.transcribe.v1` envelope, leaves the HTTP
// call to an injected `WorkerTaskTransport`.
export type { WorkerTranscriptionCallerDeps } from './transcription/workerTranscriptionCaller.js';
export {
  AUDIO_TRANSCRIBE_CONTRACT_VERSION,
  AUDIO_TRANSCRIBE_TASK_ID,
  createWorkerTranscriptionCaller,
  WorkerTranscriptionError,
} from './transcription/workerTranscriptionCaller.js';
export type { StampResult, StampUidOptions } from './uid/stamp.js';
export { appendEmptyEntry, OLEA_UID_KEY, stampUid } from './uid/stamp.js';
export type { BuildUidTableResult, UidTableEntry, UidTableOptions } from './uid/table.js';
export { buildUidTable } from './uid/table.js';
// `ol-egov.141.89.104.2`: one queue per vault path for whole-file read-modify-writes and deletes,
// and the in-queue re-read of one record file. Exported for the plugin's own `.olea/` stores.
export { addLines } from './vault/add-lines.js';
export { FolderSource } from './vault/folder-source.js';
// The shared dot-folder listing helper (`ol-egov.141.89.10.52`, `ol-egov.141.89.10.56`): every
// `.olea/`-prefixed store reader routes its folder listing through `listFolder` rather than
// calling `VaultSource.list` directly, because `ObsidianSource.list()` (built on Obsidian's
// `vault.getFiles()`) never returns a dot-prefixed path. Exported so plugin-side readers
// (`privacy/log-discovery.ts`, `today/data-source.ts`) can drop their own local copies of this
// routing in favour of this one.
export {
  hasListUnder,
  isDotFolder,
  type ListFolderOptions,
  type ListUnderCapableVault,
  listFolder,
} from './vault/list-folder.js';
export { pathQueueKey, withPathQueue } from './vault/path-queue.js';
export {
  readStoreRecord,
  readStoreRecordForWrite,
  type StoreRecordRead,
  skipUnreadableStoreRecord,
  UnreadableStoreRecordError,
} from './vault/store-record.js';
export {
  isVaultPath,
  type ListOptions,
  type Unsubscribe,
  type VaultEvent,
  type VaultEventKind,
  type VaultPath,
  type VaultSource,
} from './vault/types.js';
