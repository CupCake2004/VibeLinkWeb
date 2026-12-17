// SDK-backed trust ceremony. A changed composite identity is accepted only
// after comparison of both public identity components over a separate channel.
export function createPeerIdentityVerifier({ uid, publicIdentity, storage, client,
  relay, sameIdentity, classifyIdentity, makeSafetyNumber }) {
  if (!uid || !publicIdentity || !storage || !client || !relay ||
      [sameIdentity, classifyIdentity, makeSafetyNumber].some(fn => typeof fn !== 'function'))
    throw new TypeError('e2ee-peer-verifier-unavailable');
  // selfId: in a room with pseudonyms both sides compute the safety number from
  // the two room aliases (own alias, partner alias), never from account ids.
  return async (peerUid, isActive = () => true, selfId = uid) => {
    if (!peerUid || peerUid === uid || peerUid === selfId || typeof selfId !== 'string' || !selfId)
      throw new TypeError('invalid-e2ee-peer');
    const active = () => { if (!isActive()) throw new Error('encrypted-conversation-closed'); };
    active();
    const address = { userId: peerUid, deviceId: 1 };
    const candidate = await relay.getIdentityKey(peerUid);
    active();
    // The SDK validates the canonical composite identity when computing this.
    const numeric = makeSafetyNumber(publicIdentity, candidate, selfId, peerUid).numeric;
    const previous = await storage.getContactIdentity(address, 'aci');
    active();
    if (classifyIdentity(previous, candidate) === 'ROLLBACK')
      throw new Error('e2ee-peer-identity-rollback');
    let needsConfirmation = Boolean(previous && !sameIdentity(previous.identity, candidate));
    if (!previous) {
      await storage.saveContactIdentity(address, candidate, 'aci');
      active();
    }
    let confirming = false;
    const requireCurrent = async () => {
      active();
      const current = await relay.getIdentityKey(peerUid);
      active();
      if (!sameIdentity(current, candidate)) throw new Error('e2ee-peer-identity-changed');
    };
    return {
      get state() { return { numeric, needsConfirmation }; },
      async assertReady() {
        if (needsConfirmation) throw new Error('e2ee-peer-verification-required');
        await requireCurrent();
      },
      async confirm(comparedCode) {
        active();
        if (confirming) throw new Error('e2ee-peer-verification-busy');
        if (typeof comparedCode !== 'string' ||
            comparedCode.replace(/\s/gu, '') !== numeric.replace(/\s/gu, ''))
          throw new Error('e2ee-safety-number-mismatch');
        confirming = true;
        try {
          await requireCurrent();
          const pinned = await storage.getContactIdentity(address, 'aci');
          active();
          if (classifyIdentity(pinned, candidate) === 'ROLLBACK')
            throw new Error('e2ee-peer-identity-rollback');
          // Rotation atomically removes the SDK's old ratchet sessions and
          // retains rollback history. Merely displaying the candidate never
          // replaces a pin. Reject a concurrent pin change, even if remote is stable.
          if (!pinned || (previous && !sameIdentity(pinned.identity, previous.identity) &&
              !sameIdentity(pinned.identity, candidate)))
            throw new Error('e2ee-peer-identity-changed');
          if (!sameIdentity(pinned.identity, candidate)) {
            // SDK 10.1.0's rotation removes protocol sessions, but retains the
            // separate SESAME DeviceRecord and its pendingVerification flag.
            // Remove that one-device bookkeeping first, after explicit
            // comparison. If rotation then fails the old pin still blocks use.
            await storage.deleteDeviceRecord(peerUid, 1);
            active();
            await client.acceptIdentityRotation(peerUid, candidate);
            active();
          }
          const displayed = await client.verify(peerUid);
          active();
          if (displayed.numeric !== numeric) throw new Error('e2ee-safety-number-mismatch');
          await client.confirmSafetyNumber(displayed.confirmation);
          active();
          needsConfirmation = false;
        } finally { confirming = false; }
      },
    };
  };
}
