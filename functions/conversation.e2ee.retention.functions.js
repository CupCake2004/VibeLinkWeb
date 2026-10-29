'use strict';

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { getFirestore } = require('firebase-admin/firestore');
const { logger } = require('firebase-functions');
const { sweepExpiredE2ee } = require('./conversation.e2ee.retention');

module.exports = {
  cleanupConversationE2eeExpiredPilot: onSchedule({
    schedule: 'every 24 hours', timeZone: 'Etc/UTC', region: 'us-central1',
    timeoutSeconds: 120, memory: '256MiB', maxInstances: 1,
  }, async () => {
    const removed = await sweepExpiredE2ee({ db: getFirestore() });
    logger.info('Expired E2EE pilot records removed.', removed);
  }),
};
