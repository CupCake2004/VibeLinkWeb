'use strict';
const { accountAllowed, fail } = require('./conversation.logic');

const CONTROL = 'conversation_product_rollout/v1';
// Home reads (daily riddle, Time Bank history) are owner-scoped and never
// expose partner data, so product users get them without a pilot grant.
const PRODUCT_ACTIONS = new Set(['resume','cancel','end','extend','moderate','analysisPage',
  'getDailyQuest','completeDailyQuest','overview','recentHistory']);
const isOpen = record => record?.schemaVersion === 1 && record.enabled === true;
const verified = auth => auth?.token?.email_verified === true &&
  typeof auth.token.firebase?.sign_in_provider === 'string' && auth.token.firebase.sign_in_provider !== 'anonymous';

// Missing/disabled control does not broaden the existing access paths.
async function productAdmission(db, auth, action = null) {
  if (!auth?.uid || !verified(auth) || (action && !PRODUCT_ACTIONS.has(action))) return false;
  const control = await db.doc(CONTROL).get();
  if (!isOpen(control.data())) return false;
  if (!accountAllowed((await db.doc(`user_account_lifecycle/${auth.uid}`).get()).data()))
    fail('failed-precondition','account-inactive');
  return true;
}

async function requireProductOpen(db, reader, openingRoom = false) {
  const control = (await reader.get(db.doc(CONTROL))).data();
  if (!isOpen(control)) fail('permission-denied','conversation-product-unavailable');
  if (openingRoom && control.acceptNewRooms !== true) fail('failed-precondition','conversation-product-paused');
}
async function productPeerEligible(authAdmin, uid) {
  try {
    const user = await authAdmin.getUser(uid);
    return user.uid === uid && user.disabled === false && user.emailVerified === true &&
      Array.isArray(user.providerData) && user.providerData.some(provider=>
        typeof provider?.providerId==='string' && provider.providerId!=='anonymous');
  } catch (error) {
    if (error?.code === 'auth/user-not-found') return false;
    throw error;
  }
}
function sameProductLane(value, product) {
  if (value && ((value.productEncrypted === true) !== product ||
      product && (value.encryptionMode !== 'e2ee-v1' || value.structuralScope != null)))
    fail('failed-precondition','conversation-product-lane-conflict');
}

module.exports = { CONTROL, productAdmission, requireProductOpen, productPeerEligible, sameProductLane };
