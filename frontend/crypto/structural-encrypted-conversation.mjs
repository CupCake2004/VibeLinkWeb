import { openEncryptedConversation } from './encrypted-conversation-session.mjs';

// Both peers must use this timed wire format. A production entry must not
// match this runtime with an older peer using the string-only format.
export function openStructuralEncryptedConversation(options) {
  return openEncryptedConversation({ ...options, directPilotText: true });
}
