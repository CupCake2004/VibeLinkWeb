import { aggregateOwnDialogue, observeConfirmedDialogue } from './dialogue-observations.mjs';

// Memory only: no semantic observations are written to Firestore or exposed
// across accounts. An account change drops every previously observed room.
let currentOwner = null;
const byRoom = new Map();
const MAX_CACHED_ROOMS = 32;

export function clearDialogueOwner() {
  currentOwner = null;
  byRoom.clear();
}

export function clearDialogueRoom(uid, roomId) {
  if (uid === currentOwner && typeof roomId === 'string') byRoom.delete(roomId);
}

export function publishConfirmedDialogue(input) {
  let snapshot;
  try { snapshot = observeConfirmedDialogue(input); }
  catch (error) {
    if (error?.message !== 'conflicting-message-revision') throw error;
    // Never retain the preceding room total when the new confirmed read
    // contradicts itself. Mark both streams unavailable until a clean read.
    snapshot = observeConfirmedDialogue({ ...input, messages: null, events: null });
  }
  if (currentOwner !== snapshot.ownerUid) {
    byRoom.clear();
    currentOwner = snapshot.ownerUid;
  }
  byRoom.delete(snapshot.roomId);
  byRoom.set(snapshot.roomId, snapshot);
  if (byRoom.size > MAX_CACHED_ROOMS) byRoom.delete(byRoom.keys().next().value);
  return structuredClone(snapshot);
}

export function getOwnDialogueSnapshots(uid) {
  if (!uid || uid !== currentOwner) return [];
  return [...byRoom.values()].map(snapshot => structuredClone(snapshot));
}

export function getOwnDialogueAggregate(uid) {
  if (!uid || uid !== currentOwner) return null;
  return aggregateOwnDialogue(uid, [...byRoom.values()]);
}
