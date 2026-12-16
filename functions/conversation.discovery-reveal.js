'use strict';

const { fail } = require('./conversation.logic');

// Matches the choices in Discovery's owner-only profile. The profile is user
// writable, so the server validates the values again at the disclosure boundary.
const choices = Object.freeze({
  birthDate: null,
  hobby: ['reading', 'music', 'gaming', 'cooking', 'sport', 'art', 'nature', 'photography'],
  music: ['pop', 'rock', 'jazz', 'electronic', 'hiphop', 'classical', 'folk', 'mixed'],
  weekend: ['outdoors', 'friends', 'quiet', 'exploring', 'creative', 'spontaneous'],
  place: ['mountains', 'sea', 'forest', 'city', 'countryside'],
  drink: ['coffee', 'tea', 'water', 'juice', 'cocoa'],
});
// 'identity' is the public profile (display name and username), revealed only
// with the same mutual consent as the Discovery clues.
const ids = [...Object.keys(choices), 'identity'];
const NO_DISCOVERY_STAMP = '0:-1:0';
const REVEAL_ACTIONS = new Set(['revealState', 'revealConsent', 'revealWithdraw']);
const isRevision = n => Number.isSafeInteger(n) && n >= 0 && n < Number.MAX_SAFE_INTEGER;

function parseRevealCommand({ action, revision, profileStamp, factIds }) {
  if (action === 'revealState') return {};
  if (!isRevision(revision)) fail('invalid-argument', 'invalid-reveal-revision');
  if (action === 'revealWithdraw') return { revision };
  if (!Array.isArray(factIds) || factIds.length < 1 || factIds.length > ids.length ||
      new Set(factIds).size !== factIds.length || !factIds.every(id => ids.includes(id)) ||
      typeof profileStamp !== 'string' || !/^\d{1,16}:-?\d{1,13}:\d{1,9}$/u.test(profileStamp))
    fail('invalid-argument', 'invalid-reveal-selection');
  return { revision, profileStamp, factIds: ids.filter(id => factIds.includes(id)) };
}

function ageAt(value, now) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const birth = new Date(Date.UTC(y, m - 1, d)), date = new Date(now);
  if (birth.getUTCFullYear() !== y || birth.getUTCMonth() !== m - 1 || birth.getUTCDate() !== d) return null;
  const years = date.getUTCFullYear() - y - Number(date.getUTCMonth() + 1 < m ||
    date.getUTCMonth() + 1 === m && date.getUTCDate() < d);
  return years >= 0 && years <= 120 ? years : null;
}

const text = (value, max) => typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null;
function identityOf(snapshot) {
  const data = snapshot?.data?.();
  if (!data) return null;
  const displayName = text(data.displayName, 80) ?? text(data.name, 80) ?? text(data.fullName, 80);
  const raw = text(data.username, 40) ?? text(data.userName, 40);
  const username = raw && /^@?[\p{L}\p{N}._-]{2,39}$/u.test(raw) ? raw.replace(/^@/u, '') : null;
  return displayName || username ? { id: 'identity', displayName, username } : null;
}

function ownProfile(snapshot, time, identitySnapshot = null) {
  const identity = identityOf(identitySnapshot);
  if (!snapshot.exists && snapshot.data() === undefined)
    return { stamp: NO_DISCOVERY_STAMP, options: identity ? [identity] : [] };
  const data = snapshot.data(), updated = snapshot.updateTime;
  if (data?.schemaVersion !== 1 || !isRevision(data.revision) ||
      !Number.isSafeInteger(updated?.seconds) || !Number.isInteger(updated?.nanoseconds) ||
      updated.nanoseconds < 0 || updated.nanoseconds >= 1e9 || !Array.isArray(data.enabledFacts))
    return { stamp: null, options: [] };
  const options = [];
  if (identity) options.push(identity);
  for (const id of ids) {
    if (id === 'identity' || !data.enabledFacts.includes(id)) continue;
    const raw = data.answers?.[id];
    if (id === 'birthDate') {
      const years = ageAt(raw, time);
      if (years !== null) options.push({ id, ageYears: years }); // Never return the date.
    } else if (choices[id].includes(raw)) options.push({ id, choiceId: raw });
  }
  // The actual Firestore update time also catches edits with an unchanged,
  // owner-written revision. Stamp is returned only to this profile's owner.
  return { stamp: `${data.revision}:${updated.seconds}:${updated.nanoseconds}`, options };
}

function deviceStamp(device) {
  const generation = device?.generation ?? 1, cutoff = device?.minimumAuthTimeSec ?? 0;
  if (!device?.registered || !device.enabled || !isRevision(generation) || generation < 1 || !isRevision(cutoff)) return null;
  return `${generation}:${cutoff}`;
}

const validGrant = (grant, profile, stamp) => Boolean(grant && profile.stamp && stamp &&
  grant.profileStamp === profile.stamp && grant.deviceStamp === stamp &&
  Array.isArray(grant.factIds) && grant.factIds.length > 0 && grant.factIds.every(id => profile.options.some(f => f.id === id)));
const selected = (profile, grant) => profile.options.filter(fact => grant.factIds.includes(fact.id));

async function handleDiscoveryReveal({ db, tx, room, slot, ownDevice, stored, command, time, eligiblePeer }) {
  const state = stored ?? { revisions: [0, 0], grants: [null, null] };
  const participants = room.participants, peer = 1 - slot;
  const profileRef = index => db.doc(`users/${participants[index]}/private/discovery`);
  const identityRef = index => db.doc(`users_profile/${participants[index]}`);
  const readProfile = async index => {
    const [discovery, identity] = await Promise.all([tx.get(profileRef(index)), tx.get(identityRef(index))]);
    return ownProfile(discovery, time, identity);
  };
  const revision = state.revisions[slot], grant = state.grants[slot];
  const stamp = deviceStamp(ownDevice);
  if (!stamp) fail('permission-denied', 'reveal-device-not-ready');
  const mutate = nextGrant => {
    if (revision !== command.revision) fail('failed-precondition', 'reveal-consent-changed');
    if (revision >= Number.MAX_SAFE_INTEGER - 1) fail('resource-exhausted', 'reveal-revision-limit');
    const revisions = [...state.revisions], grants = [...state.grants];
    revisions[slot]++; grants[slot] = nextGrant;
    return { next: { revisions, grants }, changed: true };
  };
  if (command.action === 'revealWithdraw') return grant ? mutate(null) : { next: state };

  const profile = await readProfile(slot), ownConfirmed = validGrant(grant, profile, stamp);
  if (command.action === 'revealConsent') {
    if (!profile.stamp || profile.stamp !== command.profileStamp ||
        !command.factIds.every(id => profile.options.some(fact => fact.id === id)))
      fail('failed-precondition', 'reveal-selection-changed');
    if (ownConfirmed) {
      if (command.factIds.length === grant.factIds.length && command.factIds.every(id => grant.factIds.includes(id)))
        return { next: state };
      fail('failed-precondition', 'reveal-withdraw-before-changing');
    }
    return mutate({ profileStamp: profile.stamp, deviceStamp: stamp, factIds: command.factIds });
  }

  // Nothing about the partner's profile is read or projected before both opt in.
  // Then recheck the original, still-current permissions and device generation.
  let shared = null;
  if (ownConfirmed && state.grants[peer] && await eligiblePeer(participants[peer])) {
    const [other, device] = await Promise.all([
      readProfile(peer), tx.get(db.doc(`conversation_e2ee_accounts/${participants[peer]}/devices/1`)),
    ]);
    if (validGrant(state.grants[peer], other, deviceStamp(device.data()))) shared = selected(other, state.grants[peer]);
  }
  return { next: state, view: {
    revision, profileStamp: profile.stamp, options: profile.options,
    confirmed: ownConfirmed, selectedIds: ownConfirmed ? grant.factIds : [], shared,
  } };
}

module.exports = { REVEAL_ACTIONS, parseRevealCommand, handleDiscoveryReveal, choices, ageAt, ownProfile };
