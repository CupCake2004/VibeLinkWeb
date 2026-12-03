import { deriveE2eeFactualSummary } from './e2ee-factual-summary.mjs';
import { STRUCTURAL_RELEASE_BINDINGS } from './models/stable-qa-release.mjs';

export { E2EE_FACTS_VERSION } from './e2ee-factual-summary.mjs';

// The existing QA composition retains its original provenance metadata.
export function deriveE2eeLocalFacts(input) {
  return deriveE2eeFactualSummary(input, STRUCTURAL_RELEASE_BINDINGS);
}
