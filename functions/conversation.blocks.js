'use strict';

// Blocks live in two places: `user_blocks` (made from a profile, readable by the
// blocker) and `conversation_blocks` (made in an anonymous chat, server-only, so
// the blocker never learns the partner's account). Every check reads both.
async function blockedPeers(tx, db, uid) {
  const query = (collection, field) => tx.get(db.collection(collection).where(field, '==', uid));
  const [outgoing, incoming, chatOutgoing, chatIncoming] = await Promise.all([
    query('user_blocks', 'blockerId'), query('user_blocks', 'blockedId'),
    query('conversation_blocks', 'blockerId'), query('conversation_blocks', 'blockedId'),
  ]);
  const peers = new Set();
  for (const snapshot of [...outgoing.docs, ...chatOutgoing.docs]) peers.add(snapshot.data().blockedId);
  for (const snapshot of [...incoming.docs, ...chatIncoming.docs]) peers.add(snapshot.data().blockerId);
  return peers;
}

module.exports = { blockedPeers };
