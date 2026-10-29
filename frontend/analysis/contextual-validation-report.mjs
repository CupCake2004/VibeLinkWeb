// Deliberately empty until a real, independently adjudicated RO/EN holdout
// passes tools/qa/evaluate-contextual-output.mjs for the exact packaged model.
// Synthetic fixtures must never be copied here to unlock product scores.
import {STABLE_QA_RELEASE} from './models/stable-qa-release.mjs';
export const PACKAGED_CONTEXTUAL_VALIDATION_REPORT = null;
// These are explicitly unaccepted diagnostic receipts, not an unlock report.
export const PACKAGED_TYPED_CONTEXTUAL_REPORTS={kind:'typed-center-report-registry-1',reports:STABLE_QA_RELEASE.reportRegistry??{}};
