'use strict';

const { fail } = require('./conversation.logic');

// Call inside the transaction that reads/mutates protected state. A callable
// preflight alone races with a concurrent lost-device replacement. Fresh
// Firebase reauthentication is the authority; this is not private-key possession.
function requireCurrentE2eeAuth(device, authTimeSec) {
  if (!device || !Object.hasOwn(device, 'minimumAuthTimeSec')) return;
  if (!Number.isSafeInteger(device.minimumAuthTimeSec) || device.minimumAuthTimeSec < 1 ||
      !Number.isSafeInteger(authTimeSec) || authTimeSec < device.minimumAuthTimeSec)
    fail('failed-precondition', 'e2ee-device-generation-revoked');
}

module.exports = { requireCurrentE2eeAuth };
