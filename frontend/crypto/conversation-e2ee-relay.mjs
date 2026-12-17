// Narrow, one-device Firebase transport for the local encrypted-conversation
// pilot. No plaintext fallback and no group, provisioning or sealed-sender API.
const uidPattern = /^[A-Za-z0-9_-]{1,128}$/u;
const requireUid = value => {
  if (typeof value !== 'string' || !uidPattern.test(value)) throw new TypeError('invalid-e2ee-uid');
  return value;
};
const unsupported = () => { throw new Error('e2ee-relay-operation-unavailable'); };
const own = (value, uid, deviceId = 1) => {
  if (value !== uid || deviceId !== 1) throw new Error('e2ee-device-not-owned');
};

// uid = the SDK address this relay serves. In a room with pseudonyms it is the
// person's own room alias, and `account` is their real uid: it is used only for
// the inbox query (the rules check targetUserId == auth.uid), never sent elsewhere.
export function createConversationE2eeRelay({ uid, account = null, call, watchInbox }) {
  requireUid(uid);
  if (account !== null) requireUid(account);
  // Requests about the own alias carry the room, so the server can resolve it.
  const scope = userId => userId === uid && !account ? {} : { roomId: activeRoom() };
  if (typeof call !== 'function' || typeof watchInbox !== 'function')
    throw new TypeError('e2ee-relay-adapters-required');
  let roomId = null, connectionState = 'stopped', unsubscribeInbox = null;
  const stateListeners = new Set();
  const semanticReceipts = new Map();
  const setState = state => {
    connectionState = state;
    for (const listener of stateListeners) listener(state);
  };
  const activeRoom = () => {
    if (!roomId) throw new Error('e2ee-room-not-bound');
    return roomId;
  };
  const inventory = (userId, deviceId, identityType = 'aci') => {
    own(userId, uid, deviceId);
    if (identityType !== 'aci') unsupported();
    return call('getConversationE2eePreKeyInventoryPilot');
  };
  const relay = {
    get relayConnectionState() { return connectionState; },
    bindRoom(id) {
      if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/u.test(id))
        throw new TypeError('invalid-e2ee-room');
      if (unsubscribeInbox) throw new Error('e2ee-subscription-active');
      roomId = id;
    },
    clearRoom() {
      unsubscribeInbox?.(); unsubscribeInbox = null;
      semanticReceipts.clear();
      roomId = null; setState('stopped');
    },
    takeSemanticReceipt(id) {
      const time=semanticReceipts.get(id);
      semanticReceipts.delete(id);
      return time;
    },
    subscribeRelayConnectionState(listener) {
      if (typeof listener !== 'function') throw new TypeError('invalid-e2ee-listener');
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    subscribe(userId, deviceId, onEnvelope) {
      own(userId, uid, deviceId);
      if (typeof onEnvelope !== 'function' || unsubscribeInbox) throw new Error('invalid-e2ee-subscription');
      setState('connecting');
      const stop = watchInbox(activeRoom(), account ?? uid, envelope => onEnvelope(envelope),
        () => setState('connected'), error => setState(
          ['permission-denied', 'unauthenticated', 'failed-precondition', 'invalid-argument']
            .includes(error?.code) ? 'unavailable' : 'reconnecting'));
      if (typeof stop !== 'function') throw new TypeError('invalid-e2ee-unsubscribe');
      unsubscribeInbox = stop;
      return () => { if (unsubscribeInbox !== stop) return; stop(); unsubscribeInbox = null; setState('stopped'); };
    },
    async send(envelope) {
      if (!envelope || envelope.senderUserId !== uid || envelope.senderDeviceId !== 1 ||
          envelope.targetDeviceId !== 1 || !uidPattern.test(envelope.targetUserId || '') ||
          envelope.targetUserId === uid || !['ciphertext', 'prekey_bundle'].includes(envelope.messageType) ||
          envelope.deliveryClass !== 'user-visible' ||
          (envelope.contentKind !== undefined && envelope.contentKind !== 'message')) unsupported();
      let ciphertext = envelope.ciphertext;
      if (ciphertext instanceof Uint8Array) {
        let binary = '';
        for (const byte of ciphertext) binary += String.fromCharCode(byte);
        ciphertext = btoa(binary);
      }
      // Firebase callable serializes `undefined` optional values as null. The
      // server distinguishes omitted fields from null and rejects the latter.
      const wireEnvelope = Object.fromEntries(Object.entries({
        ...envelope, ciphertext, contentKind: 'message',
      }).filter(([, value]) => value !== undefined));
      const sendingRoom=activeRoom();
      const result = await call('sendConversationE2eeEnvelopePilot', {
        roomId: sendingRoom, envelope: wireEnvelope,
      });
      if (!result?.accepted) throw new Error('e2ee-envelope-not-accepted');
      if(sendingRoom===roomId&&/^[a-f0-9]{64}$/u.test(result.messageId??'')&&
        Number.isSafeInteger(result.serverTimestamp)&&result.serverTimestamp>0){
        semanticReceipts.set(result.messageId,result.serverTimestamp);
        if(semanticReceipts.size>300)semanticReceipts.delete(semanticReceipts.keys().next().value);
      }
      return result;
    },
    async markDelivered(messageId) {
      await call('acknowledgeConversationE2eeEnvelopePilot', {
        roomId: activeRoom(), messageId, deviceId: 1,
      });
    },
    async getDevices(userId) {
      requireUid(userId);
      return call('getConversationE2eeDevicesPilot', {
        targetUid: userId, ...scope(userId),
      });
    },
    // Primary-device creation is performed by provisionIdentityKey. A separate
    // registration request must not claim success without a server write.
    registerDevice: unsupported,
    removeDevice: unsupported,
    async provisionIdentityKey(request) {
      own(request?.userId, uid, request?.deviceId);
      if ((request.identityType ?? 'aci') !== 'aci') unsupported();
      await call('registerConversationE2eeDevicePilot', {
        identity: request.identity, registrationId: request.registrationId,
      });
    },
    rotateIdentityKey: unsupported,
    async getIdentityKey(userId, identityType = 'aci') {
      requireUid(userId);
      if (identityType !== 'aci') unsupported();
      return call('getConversationE2eeIdentityPilot', {
        targetUid: userId, ...scope(userId),
      });
    },
    async uploadPreKeys(userId, deviceId, keys, identityType = 'aci') {
      own(userId, uid, deviceId);
      if (identityType !== 'aci') unsupported();
      await call('uploadConversationE2eePreKeysPilot', { deviceId, keys });
    },
    async fetchPreKeyBundle(userId, deviceId, _fetcherUserId, identityType = 'aci') {
      requireUid(userId);
      if (userId === uid || deviceId !== 1 || identityType !== 'aci') unsupported();
      return call('fetchConversationE2eePreKeyBundlePilot', {
        targetUid: userId, deviceId, roomId: activeRoom(),
      });
    },
    getPreKeyInventory: inventory,
    async getPreKeyCount(userId, deviceId, type, identityType = 'aci') {
      if (!['ec', 'kem'].includes(type)) throw new TypeError('invalid-e2ee-key-type');
      const value = await inventory(userId, deviceId, identityType);
      return type === 'ec' ? value.ecOneTimePreKeyCount : value.kemOneTimePreKeyCount;
    },
    async getEcSignedPreKeyMetadata(userId, deviceId, identityType = 'aci') {
      return (await inventory(userId, deviceId, identityType)).ecSignedPreKey;
    },
    async getKemLastResortPreKeyMetadata(userId, deviceId, identityType = 'aci') {
      return (await inventory(userId, deviceId, identityType)).kemLastResortPreKey;
    },
    async publishPlannedPreKeys(userId, deviceId, plan, identityType = 'aci') {
      own(userId, uid, deviceId);
      if (typeof plan !== 'function') throw new TypeError('invalid-e2ee-publication-plan');
      const keys = await plan(await inventory(userId, deviceId, identityType));
      if (keys.length) await relay.uploadPreKeys(userId, deviceId, keys, identityType);
    },
    clearStaleKemPreKeys: unsupported,
    async getActiveDevices(userId) {
      requireUid(userId);
      const devices = await relay.getDevices(userId);
      return devices.filter(device => device.deviceId === 1 && device.registered && device.enabled)
        .map(device => ({ userId, deviceId: device.deviceId }));
    },
  };
  return relay;
}
