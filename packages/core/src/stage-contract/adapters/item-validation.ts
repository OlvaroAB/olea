/**
 * Decision adapter for the item-validation seam (F2.23):
 * `checkItemValidation`'s `ItemValidationOutcome`
 * (`../../concept/revision/types.ts`). Pure; the seam's files are not
 * touched.
 *
 * The judge's question is whether the item itself is suspect, never anything
 * about her. The mapping:
 *
 * - `proposed` is the verdict `suspected`; the proposal is the payload. It
 *   stays a proposal for her to confirm: reading it through this contract
 *   moves no weight, eligibility or growth stage.
 * - `not-suspected` is the verdict `not-suspected`, payload `null`.
 * - `suspected-without-kind` is the verdict `suspected` with payload `null`:
 *   the suspicion stands and there is nothing to propose.
 * - `cannot-tell` is undecided, basis `abstained`.
 * - `judge-unavailable` (no judge configured) is unavailable
 *   `not-configured`.
 * - `no-usable-reply` is unavailable `call-failed`.
 * - `no-trigger` returns `null`: the precondition did not hold, so no
 *   decision was asked for.
 *
 * The two verdict words restate the seam's own boolean and arm names; they
 * are not a new wire vocabulary.
 */

import type {
  ItemValidationOutcome,
  ItemValidationProposal,
} from '../../concept/revision/types.js';
import type { DecisionOutcome, DecisionVocabulary } from '../decision.js';
import { failedCallProvenance, modelProvenance, type StageSeamContext } from '../provenance.js';

export type ItemValidationVerdict = 'suspected' | 'not-suspected';

export const ITEM_VALIDATION_VOCABULARY: DecisionVocabulary<ItemValidationVerdict> = {
  verdicts: ['suspected', 'not-suspected'],
  undecided: 'cannot-tell',
};

export type ItemValidationDecision = DecisionOutcome<
  ItemValidationVerdict,
  ItemValidationProposal | null
>;

export function decisionFromItemValidation(
  outcome: ItemValidationOutcome,
  context: StageSeamContext,
): ItemValidationDecision | null {
  switch (outcome.kind) {
    case 'proposed':
      return {
        kind: 'verdict',
        verdict: 'suspected',
        payload: outcome.proposal,
        provenance: modelProvenance(context),
      };
    case 'not-suspected':
      return {
        kind: 'verdict',
        verdict: 'not-suspected',
        payload: null,
        provenance: modelProvenance(context),
      };
    case 'suspected-without-kind':
      return {
        kind: 'verdict',
        verdict: 'suspected',
        payload: null,
        provenance: modelProvenance(context),
      };
    case 'cannot-tell':
      return { kind: 'undecided', basis: 'abstained', provenance: modelProvenance(context) };
    case 'no-usable-reply':
      return {
        kind: 'unavailable',
        cause: 'call-failed',
        provenance: failedCallProvenance(context),
      };
    case 'judge-unavailable':
      return {
        kind: 'unavailable',
        cause: 'not-configured',
        provenance: failedCallProvenance(context),
      };
    case 'no-trigger':
      return null;
  }
}
