'use strict';

const { accountAllowed, fail, requireUid } = require('./conversation.logic');
const { pilotAllowed } = require('./conversation.pilot');
const { createConversationService } = require('./conversation.service');
const { productAdmission, requireProductOpen } = require('./conversation.product');

const CONTROL = 'conversation_analytics_rollout/v1_reciprocity';
const GRANTS = 'conversation_reciprocity_pilots';
const MAX_LEASE_MS = 60_000;
const deny = () => fail('permission-denied', 'reciprocity-pilot-unavailable');

async function access(db, tx, uid, nowMs) {
  const control = (await tx.get(db.doc(CONTROL))).data();
  if (control?.schemaVersion !== 1 || control.enabled !== true ||
      typeof control.rolloutId !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(control.rolloutId)) deny();
  const [grant, v2] = (await Promise.all([
    tx.get(db.doc(`${GRANTS}/${uid}`)),
    tx.get(db.doc(`conversation_v2_pilots/${uid}`)),
  ])).map(snapshot => snapshot.data());
  if (!pilotAllowed(grant, uid, nowMs) || !pilotAllowed(v2, uid, nowMs) ||
      grant.rolloutId !== control.rolloutId) deny();
  return { leaseMs: Math.min(MAX_LEASE_MS, grant.expiresAtMs - nowMs, v2.expiresAtMs - nowMs) };
}

async function readReciprocityPilot({ db, auth, data = {}, now = Date.now }) {
  const uid = requireUid(auth?.uid);
  if (auth.token?.email_verified !== true || auth.token?.firebase?.sign_in_provider === 'anonymous') deny();
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      (data.mode != null && !['access','page'].includes(data.mode))) fail('invalid-argument','invalid-reciprocity-pilot-request');
  const onlyAccess = data.mode === 'access';
  const allowed = onlyAccess ? ['mode'] : ['mode','cursor','generation'];
  if (Object.keys(data).some(key=>!allowed.includes(key))) fail('invalid-argument','invalid-reciprocity-pilot-request');
  const product=await productAdmission(db,auth,'analysisPage');
  if(product){
    if(onlyAccess)return db.runTransaction(async tx=>{
      await requireProductOpen(db,tx);
      return {leaseMs:MAX_LEASE_MS,product:true};
    });
    const service=createConversationService({db,now,authTimeSec:Number(auth.token?.auth_time),product:true});
    return service.analysisPage(uid,{cursor:data.cursor,generation:data.generation});
  }
  if (onlyAccess) return db.runTransaction(async tx => {
    if (!accountAllowed((await tx.get(db.doc(`user_account_lifecycle/${uid}`))).data())) deny();
    return access(db, tx, uid, now());
  });

  const service = createConversationService({ db, now, authTimeSec: Number(auth.token?.auth_time) });
  // The permission and the receipt page are read in the same transaction.
  // The authorizer is server-owned, never supplied in the request body.
  return service.analysisPage(uid, { cursor:data.cursor, generation:data.generation },
    ({tx,time}) => access(db, tx, uid, time));
}

module.exports = { readReciprocityPilot, CONTROL, GRANTS, MAX_LEASE_MS };
