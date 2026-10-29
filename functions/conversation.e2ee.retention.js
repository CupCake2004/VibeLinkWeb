'use strict';

const GROUPS = ['e2ee_envelopes', 'e2ee_send_operations'];

// Server-owned expiration fields are queried across rooms. The bounded sweep
// is safe to repeat: a failed batch leaves its documents for the next run.
async function sweepExpiredE2ee({ db, nowMs = Date.now(), batchSize = 200,
  maxPages = 10 } = {}) {
  if (!db?.collectionGroup || !db?.batch || !Number.isSafeInteger(nowMs) || nowMs < 1 ||
      !Number.isInteger(batchSize) || batchSize < 1 || batchSize > 400 ||
      !Number.isInteger(maxPages) || maxPages < 1 || maxPages > 100)
    throw new TypeError('invalid-e2ee-retention-options');
  const removed = { e2ee_envelopes: 0, e2ee_send_operations: 0 };
  for (const group of GROUPS) {
    for (let page = 0; page < maxPages; page += 1) {
      const snapshot = await db.collectionGroup(group)
        .where('expiresAtMs', '<=', nowMs).limit(batchSize).get();
      if (snapshot.empty) break;
      const batch = db.batch();
      for (const document of snapshot.docs) batch.delete(document.ref);
      await batch.commit();
      removed[group] += snapshot.size;
      if (snapshot.size < batchSize) break;
    }
  }
  return removed;
}

module.exports = { sweepExpiredE2ee };
