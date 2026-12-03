// Preserve the historical QA entry points; the timed wire codec is shared.
export { E2EE_TIMED_TEXT_VERSION as DIRECT_PILOT_TEXT_VERSION,
  timedTextDataMessage as directPilotDataMessage, readTimedTextDataMessage as readDirectPilotDataMessage } from './e2ee-timed-text.mjs';
