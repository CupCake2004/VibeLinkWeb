import test from 'node:test';
import assert from 'node:assert/strict';
import { localConversationPilotRequested } from '../../frontend/app/conversation-pilot.mjs';

test('pilot UI needs an explicit local URL switch and never turns on at Hosting', () => {
  assert.equal(localConversationPilotRequested({ hostname: '127.0.0.1',
    search: '?conversationV2Pilot=1' }), true);
  assert.equal(localConversationPilotRequested({ hostname: 'localhost',
    search: '?conversationV2Pilot=1' }), true);
  assert.equal(localConversationPilotRequested({ hostname: '127.0.0.1', search: '' }), false);
  assert.equal(localConversationPilotRequested({ hostname: 'vibelink3-888ba.web.app',
    search: '?conversationV2Pilot=1' }), false);
  assert.equal(localConversationPilotRequested(null), false);
});
