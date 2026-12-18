'use strict';

// Connections (people you know on VibeLink). Server-owned: clients read
// `connections/{uid}` but every change goes through these transactions.
const { accountAllowed, fail, requireUid } = require('./conversation.logic');
const { blockedPeers } = require('./conversation.blocks');

const ACTIONS = ['state', 'request', 'accept', 'decline', 'cancel', 'remove', 'inbox'];
const MAX_PENDING_OUTGOING = 50, MAX_CONNECTIONS = 500, INBOX_LIMIT = 50;
const requestRef = (db, from, to) => db.doc(`connection_requests/${from}_${to}`);
const listRef = (db, uid) => db.doc(`connections/${uid}`);
const text = (value, max) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : '';

function card(uid, profile = {}) {
  const username = text(profile.username ?? profile.userName, 40).replace(/^@/u, '');
  const photo = text(profile.photoUrl ?? profile.photoURL, 600);
  return { uid, name: text(profile.name ?? profile.displayName ?? profile.fullName, 80) || username || 'VibeLink',
    username, photoUrl: /^https:\/\//u.test(photo) ? photo : '' };
}
function parse(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !ACTIONS.includes(input.action) ||
      Object.keys(input).some(key => !['action', 'targetUid'].includes(key))) fail('invalid-argument', 'invalid-connection-command');
  if (input.action === 'inbox') return { action: 'inbox' };
  const target = input.targetUid;
  if (typeof target !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(target)) fail('invalid-argument', 'invalid-connection-target');
  return { action: input.action, target };
}

// Reads everything a pair decision needs; must run before any write in the transaction.
async function readPair(tx, db, me, other) {
  const [out, inc, mine, theirs, myProfile, theirProfile, myLife, theirLife, blockedSet] = await Promise.all([
    tx.get(requestRef(db, me, other)), tx.get(requestRef(db, other, me)),
    tx.get(listRef(db, me)), tx.get(listRef(db, other)),
    tx.get(db.doc(`users_profile/${me}`)), tx.get(db.doc(`users_profile/${other}`)),
    tx.get(db.doc(`user_account_lifecycle/${me}`)), tx.get(db.doc(`user_account_lifecycle/${other}`)),
    blockedPeers(tx, db, me),
  ]);
  const blocked = blockedSet.has(other);
  const mineData = mine.data(), theirsData = theirs.data();
  return { out: out.data(), inc: inc.data(), mine: mineData, theirs: theirsData,
    myCard: card(me, myProfile.data()), theirCard: card(other, theirProfile.data()), theirExists: theirProfile.exists !== false && theirProfile.data() !== undefined,
    available: !blocked && accountAllowed(myLife.data()) && accountAllowed(theirLife.data()),
    connected: Boolean(mineData?.connections?.[other]) };
}
function statusOf(pair) {
  if (!pair.available) return 'unavailable';
  if (pair.connected) return 'connected';
  if (pair.inc?.status === 'pending') return 'incoming';
  if (pair.out?.status === 'pending') return 'outgoing';
  return 'none';
}
const withEntry = (list, entry) => ({ ...(list?.connections ?? {}), [entry.uid]: entry });
function putList(tx, db, owner, connections, time) {
  tx.set(listRef(db, owner), { schemaVersion: 1, uid: owner, connections,
    connectionsCount: Object.keys(connections).length, updatedAtMs: time });
}
function connect(tx, db, me, other, pair, time) {
  const mine = withEntry(pair.mine, { ...pair.theirCard, since: time });
  const theirs = withEntry(pair.theirs, { ...pair.myCard, since: time });
  if (Object.keys(mine).length > MAX_CONNECTIONS || Object.keys(theirs).length > MAX_CONNECTIONS)
    fail('resource-exhausted', 'connection-limit');
  putList(tx, db, me, mine, time); putList(tx, db, other, theirs, time);
  tx.delete(requestRef(db, me, other)); tx.delete(requestRef(db, other, me));
}

// Sends a request, or connects at once if the other person already asked.
// Used by the profile callable and by the in-chat Reveal (server-side peer).
async function requestConnection(tx, db, me, other, time, { outgoingCount = 0, pair = null } = {}) {
  if (me === other) fail('invalid-argument', 'connection-self');
  const current = pair ?? await readPair(tx, db, me, other);
  if (!current.available || !current.theirExists) fail('failed-precondition', 'connection-unavailable');
  if (current.connected) return 'connected';
  if (current.inc?.status === 'pending') { connect(tx, db, me, other, current, time); return 'connected'; }
  if (current.out?.status === 'pending') return 'outgoing';
  if (outgoingCount >= MAX_PENDING_OUTGOING) fail('resource-exhausted', 'connection-pending-limit');
  tx.set(requestRef(db, me, other), { schemaVersion: 1, from: me, to: other, status: 'pending',
    fromCard: current.myCard, createdAtMs: time, updatedAtMs: time });
  return 'outgoing';
}

function createConnectionsService({ db, now = Date.now }) {
  return async (uid, input) => {
    requireUid(uid);
    const op = parse(input);
    if (op.action === 'inbox') {
      const page = await db.runTransaction(tx => tx.get(db.collection('connection_requests')
        .where('to', '==', uid).where('status', '==', 'pending').limit(INBOX_LIMIT)));
      const incoming = page.docs.map(snapshot => snapshot.data())
        .filter(row => row?.to === uid && typeof row.from === 'string')
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .map(row => ({ ...card(row.from, row.fromCard), createdAtMs: row.createdAtMs }));
      return { incoming };
    }
    return db.runTransaction(async tx => {
      const time = now();
      if (op.target === uid) return { status: 'self' };
      const outgoing = op.action === 'request'
        ? await tx.get(db.collection('connection_requests').where('from', '==', uid).where('status', '==', 'pending').limit(MAX_PENDING_OUTGOING))
        : null;
      const pair = await readPair(tx, db, uid, op.target);
      const status = statusOf(pair);
      if (op.action === 'state') return { status };
      if (op.action === 'request')
        return { status: await requestConnection(tx, db, uid, op.target, time, { outgoingCount: outgoing.docs.length, pair }) };
      if (op.action === 'accept') {
        if (status === 'connected') return { status };
        if (status !== 'incoming') fail('failed-precondition', 'connection-request-missing');
        connect(tx, db, uid, op.target, pair, time);
        return { status: 'connected' };
      }
      if (op.action === 'decline' || op.action === 'cancel') {
        const ref = op.action === 'decline' ? requestRef(db, op.target, uid) : requestRef(db, uid, op.target);
        const row = op.action === 'decline' ? pair.inc : pair.out;
        if (row?.status === 'pending') tx.delete(ref);
        return { status: status === 'connected' ? 'connected' : 'none' };
      }
      // remove
      if (pair.connected || pair.theirs?.connections?.[uid]) {
        const mine = { ...(pair.mine?.connections ?? {}) }, theirs = { ...(pair.theirs?.connections ?? {}) };
        delete mine[op.target]; delete theirs[uid];
        putList(tx, db, uid, mine, time); putList(tx, db, op.target, theirs, time);
      }
      return { status: 'none' };
    });
  };
}

// A block (from a profile or inside an anonymous chat) ends any connection and pending
// request between the two people on both sides. Safe to repeat.
async function severConnection(db, a, b, time) {
  requireUid(a); requireUid(b);
  if (a === b) return { changed: false };
  return db.runTransaction(async tx => {
    const [first, second, ab, ba] = await Promise.all([tx.get(listRef(db, a)), tx.get(listRef(db, b)),
      tx.get(requestRef(db, a, b)), tx.get(requestRef(db, b, a))]);
    let changed = false;
    for (const [owner, snapshot, other] of [[a, first, b], [b, second, a]]) {
      const data = snapshot.data();
      if (!data?.connections?.[other]) continue;
      const connections = { ...data.connections };
      delete connections[other];
      putList(tx, db, owner, connections, time);
      changed = true;
    }
    for (const request of [ab, ba]) if (request.exists) { tx.delete(request.ref); changed = true; }
    return { changed };
  });
}

module.exports = { createConnectionsService, requestConnection, readPair, severConnection, ACTIONS };
