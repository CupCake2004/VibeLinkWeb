import test from 'node:test';
import assert from 'node:assert/strict';
import { localE2eePilotRequested } from '../../frontend/crypto/e2ee-gate.mjs';

test('E2EE preflight requires two explicit local pilot switches', () => {
  assert.equal(localE2eePilotRequested({ hostname: '127.0.0.1', search: '?conversationV2Pilot=1&e2eePilot=1' }), true);
  assert.equal(localE2eePilotRequested({ hostname: 'localhost', search: '?conversationV2Pilot=1&e2eePilot=1' }), true);
  for (const location of [
    { hostname: 'vibelink.example', search: '?conversationV2Pilot=1&e2eePilot=1' },
    { hostname: '127.0.0.1', search: '?conversationV2Pilot=1' },
    { hostname: '127.0.0.1', search: '?e2eePilot=1' },
  ]) assert.equal(localE2eePilotRequested(location), false);
});
