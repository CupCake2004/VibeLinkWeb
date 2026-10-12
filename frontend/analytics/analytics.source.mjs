import { localConversationPilotRequested } from '../app/conversation-pilot.mjs?v=20261010-analytics-module-recovery';

// The local pilot can inspect server-confirmed facts after its first completed
// conversation. Production remains gated, and no semantic score is unlocked.
export const ANALYSIS_SOURCE_ENABLED = localConversationPilotRequested();
