"use strict";

const crypto = require('node:crypto');
const { newAliases, PRIVACY, isPrivate, viewerMapper, mapOffer, putRoomViews } = require('./conversation.privacy');
const { blockedPeers } = require('./conversation.blocks');
const { QUEUE_LEASE_MS, MAX_MESSAGES_PER_MINUTE, fail, requireUid, requireId,
  matchCommand, textCommand, messageMutationCommand, accountAllowed, requireParticipant, projectRoom,
  conversationDiscoveryRoomBlock } = require('./conversation.logic');

const MEMBERS = 'conversation_memberships';
// Settings > Preferred emotions: a soft preference. It only reorders the first
// few waiting people; nobody is excluded and the queue order breaks ties.
const EMOTION_CANDIDATES = 3;
function preferredEmotions(record) {
  if (record?.emotional_matching_enabled !== true || !Array.isArray(record.emotions)) return null;
  const values = record.emotions.filter(value => typeof value === 'string' && value.length > 0 && value.length <= 64).slice(0, 5);
  return values.length ? new Set(values) : null;
}
const ROOMS = 'conversation_sessions';
const POOLS = 'conversation_match_pools';
const REPORTS = 'conversation_reports';
const CANDIDATE_LIMIT = 30;
const { buildConversationOverview, buildInteractionSummary, buildConversationFactsPage } = require('./conversation.analysis');
const { QUESTIONS, SPARKS, questionById, publicCatalog } = require('./conversation.pulse');
const { QUESTIONS: GUESS_QUESTIONS, questionById: guessQuestionById,
  publicCatalog: publicGuessCatalog, optionIds: guessOptionIds } = require('./conversation.guess');
const { initialWallet, validWallet, migrateWallet, qualifiesForStreak, awardStreak } = require('./conversation.rewards');
const { riddleForDay, publicRiddle, normalizeAnswer, answerIsCorrect } = require('./daily-riddle.logic');
const { pilotAllowed } = require('./conversation.pilot');
const { requireCurrentE2eeAuth } = require('./conversation.e2ee.authorization');
const { readStructuralWebScope, sameStructuralScope } = require('./conversation.structural-web.policy');
const { requireProductOpen, sameProductLane } = require('./conversation.product');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const PULSE_TIME_MS = 120000;
const GUESS_TIME_MS = 180000;
const LIVE_GUESS_STATES = new Set(['offered', 'guessing', 'hintPending', 'secondGuess']);

// The service is shared by Firebase callables and local transaction tests.
// Queue candidates, reservations, account restrictions and blocks are read in one transaction.
function createConversationService({ db, now = Date.now, newId = () => crypto.randomUUID(),
  authTimeSec = null, product = false, eligiblePeer = null }) {
  const E2EE_MATCH_AUTH = Symbol('server-only-e2ee-match');
  const STRUCTURAL_WEB = Symbol('server-only-structural-web');
  const memberRef = uid => db.doc(`${MEMBERS}/${uid}`);
  const roomRef = roomId => db.doc(`${ROOMS}/${roomId}`);
  const isRoomRef = ref => typeof ref?.path === 'string' && /^conversation_sessions\/[^/]+$/u.test(ref.path);
  const poolPath = (duration, scope, publicLane) => publicLane ? `${POOLS}/product_${duration}` :
    scope ? `${POOLS}/structural_${scope}_${duration}` : `${POOLS}/${duration}`;
  const queueCollection = (duration, mode, scope, publicLane) => `${poolPath(duration, scope,publicLane)}/${mode === 'e2ee-v1' ? 'e2ee_members' : 'members'}`;
  const queueRef = (duration, uid, mode, scope, publicLane) => db.doc(`${queueCollection(duration, mode, scope,publicLane)}/${uid}`);
  const queuedRef = member => queueRef(member.durationMinutes, member.uid, member.encryptionMode, member.structuralScope, member.productEncrypted===true);
  const structuralScope = (ctx, uid, token) => token === STRUCTURAL_WEB ? readStructuralWebScope(db, ctx.tx, uid, ctx.time) : null;
  const requestRef = (uid, requestId) => db.doc(`${MEMBERS}/${uid}/requests/${requestId}`);
  const analysisSourceRef = (uid, roomId) => db.doc(`${MEMBERS}/${uid}/analysis_sources/${roomId}`);
  const analysisMetaRef = uid => db.doc(`${MEMBERS}/${uid}/analysis_meta/index`);
  const walletRef = uid => db.doc(`conversation_wallets/${uid}`);
  const reservationRef = (uid, requestId) => db.doc(`conversation_wallets/${uid}/reservations/${requestId}`);
  const extensionRef = (roomId, offerId) => db.doc(`${ROOMS}/${roomId}/extensions/${offerId}`);
  const dailyQuestRef = (uid, day) => db.doc(`conversation_wallets/${uid}/daily_quests/${day}`);
  const messageRef = (roomId, uid, messageId) => db.doc(`${ROOMS}/${roomId}/messages/${digest(uid)}_${messageId}`);
  const mutationRef = (roomId, uid, operationId) => db.doc(`${ROOMS}/${roomId}/message_operations/${digest(uid)}_${operationId}`);
  const sendReceiptRef = (roomId, uid, messageId) => db.doc(`${ROOMS}/${roomId}/message_operations/send_${digest(uid)}_${messageId}`);
  const pulseRef = (roomId, roundId) => db.doc(`${ROOMS}/${roomId}/pulses/${roundId}`);
  const pulseAnswerRef = (roomId, roundId, uid) => db.doc(`${ROOMS}/${roomId}/pulse_answers/${roundId}_${digest(uid)}`);
  const guessRef = (roomId, gameId) => db.doc(`${ROOMS}/${roomId}/guess_games/${gameId}`);
  const guessAnswerRef = (roomId, gameId, uid) => db.doc(`${ROOMS}/${roomId}/guess_answers/${gameId}_${digest(uid)}`);
  const terminal = record => record && ['ended', 'cancelled', 'expired'].includes(record.status);
  const legacyQuestDone = (home, day) => {
    const value = home?.lastDailyQuest;
    const date = value?.toDate?.() || (value instanceof Date ? value : null);
    return date instanceof Date && !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === day;
  };
  async function requireE2eeReady(tx, uid, time, self = false) {
    const account = db.doc(`conversation_e2ee_accounts/${uid}`);
    const device = db.doc(`conversation_e2ee_accounts/${uid}/devices/1`);
    const [v2Grant, e2eeGrant, accountSnapshot, deviceSnapshot] = await Promise.all([
      product ? null : tx.get(db.doc(`conversation_v2_pilots/${uid}`)),
      product ? null : tx.get(db.doc(`conversation_e2ee_pilots/${uid}`)),
      tx.get(account), tx.get(device),
    ]);
    if(product){
      if(!self&&(typeof eligiblePeer!=='function'||!await eligiblePeer(uid)))return false;
    }else if (!pilotAllowed(v2Grant.data(), uid, time) ||
        !pilotAllowed(e2eeGrant.data(), uid, time)) return false;
    const value = deviceSnapshot.data();
    const generation = value?.generation || 1;
    if (!Number.isSafeInteger(generation) || generation < 1 || generation > 1_000_001 ||
        !accountSnapshot.data()?.identity ||
        (accountSnapshot.data().generation || 1) !== generation ||
        !value?.registered || !value.enabled ||
        !Number.isInteger(value.registrationId) || !Number.isInteger(value.ecSignedPreKeyId) ||
        !Number.isInteger(value.kemLastResortPreKeyId)) return false;
    const prekeys = generation === 1 ? `${device.path}/prekeys`
      : `${device.path}/generations/${generation}/prekeys`;
    const [ecSigned, kemLast] = await Promise.all([
      tx.get(db.doc(`${prekeys}/ecSignedPreKey_${value.ecSignedPreKeyId}`)),
      tx.get(db.doc(`${prekeys}/kemLastResortPreKey_${value.kemLastResortPreKeyId}`)),
    ]);
    return ecSigned.data()?.status === 'active' && kemLast.data()?.status === 'active';
  }
  async function readWallet(ctx, uid) {
    const stored = (await ctx.tx.get(walletRef(uid))).data();
    if (stored && !validWallet(stored, uid)) fail('failed-precondition', 'invalid-time-bank');
    if (!stored) return initialWallet(uid, ctx.time);
    if (stored.schemaVersion === 2) return stored;
    if (!Number.isSafeInteger(stored.availableMinutes + stored.spentMinutes))
      fail('failed-precondition', 'invalid-time-bank');
    const migrated = migrateWallet(stored, ctx.time);
    ctx.put(walletRef(uid), migrated);
    return migrated;
  }
  async function refundTime(ctx, uid, requestId) {
    const [wallet, snapshot] = await Promise.all([
      readWallet(ctx, uid), ctx.tx.get(reservationRef(uid, requestId)),
    ]);
    const reservation = snapshot.data();
    if (!reservation || reservation.status !== 'reserved') return;
    if (reservation.uid !== uid || reservation.requestId !== requestId ||
        !Number.isSafeInteger(reservation.reservedMinutes) || reservation.reservedMinutes < 1 ||
        wallet.reservedMinutes < reservation.reservedMinutes) fail('failed-precondition', 'invalid-time-reservation');
    ctx.put(walletRef(uid), { ...wallet,
      availableMinutes: wallet.availableMinutes + reservation.reservedMinutes,
      reservedMinutes: wallet.reservedMinutes - reservation.reservedMinutes, updatedAtMs: ctx.time });
    ctx.put(reservationRef(uid, requestId), { ...reservation, status: 'refunded', refundedAtMs: ctx.time });
  }
  async function awardActiveStreak(ctx, room) {
    // An ongoing exchange earns the day only after five elapsed minutes;
    // a shorter two-sided exchange qualifies when the room actually closes.
    if (ctx.time - room.startedAtMs < 5 * 60000) return;
    for (const uid of room.participants) {
      const wallet = await readWallet(ctx, uid);
      const updated = awardStreak(wallet, ctx.time);
      if (updated !== wallet) ctx.put(walletRef(uid), updated);
    }
  }
  function putMember(ctx, member) {
    ctx.put(memberRef(member.uid), member);
    ctx.put(requestRef(member.uid, member.requestId), {
      schemaVersion: 2, uid: member.uid, requestId: member.requestId, status: member.status,
      durationMinutes: member.durationMinutes || null, encryptionMode: member.encryptionMode || 'plaintext',
      roomId: member.roomId || null, updatedAtMs: ctx.time,
      ...(member.structuralScope ? { structuralScope: member.structuralScope } : {}),
      ...(member.productEncrypted===true ? {productEncrypted:true} : {}),
    });
  }

  async function command(uid, action, openingRoom = false) {
    requireUid(uid);
    return db.runTransaction(async tx => {
      const [lifecycle, e2eeDevice] = await Promise.all([
        tx.get(db.doc(`user_account_lifecycle/${uid}`)),
        tx.get(db.doc(`conversation_e2ee_accounts/${uid}/devices/1`)),
      ]);
      requireCurrentE2eeAuth(e2eeDevice.data(), authTimeSec);
      if (!accountAllowed(lifecycle.data())) fail('failed-precondition', 'account-inactive');
      if(product)await requireProductOpen(db,tx,openingRoom);
      const writes = [];
      const set = (ref, value) => writes.push(() => tx.set(ref, value));
      // A private room's per-participant views are written in the same transaction.
      const put = (ref, value) => { set(ref, value); if (isRoomRef(ref)) putRoomViews(set, db, ref.id, value); };
      const remove = ref => writes.push(() => tx.delete(ref));
      const result = await action({ tx, put, remove, time: now() });
      // All reads precede all writes, including when a candidate is skipped or a room expires.
      for (const write of writes) write();
      return result;
    });
  }
  function response(member, room, time) {
    return { schemaVersion: 2, status: member?.status || 'idle', requestId: member?.requestId || null,
      roomId: member?.roomId || null, durationMinutes: member?.durationMinutes || null,
      encryptionMode: member?.encryptionMode || room?.encryptionMode || 'plaintext',
      ...(member?.structuralScope ? { structuralScope: member.structuralScope } : {}),
      ...(member?.productEncrypted===true ? {productEncrypted:true} : {}),
      leaseExpiresAtMs: member?.leaseExpiresAtMs || null, serverNowMs: time,
      room: projectRoom(room, member?.roomId, member?.uid) };
  }
  const blockSet = (tx, uid) => blockedPeers(tx, db, uid);
  async function stopIfPartnerUnavailable(ctx, roomId, room, uid) {
    const partner = room.participants.find(value => value !== uid);
    const partnerLifecycle = (await ctx.tx.get(db.doc(`user_account_lifecycle/${partner}`))).data();
    const blocked = (await blockSet(ctx.tx, uid)).has(partner);
    if (accountAllowed(partnerLifecycle) && !blocked) return null;
    const ended = await closeRoom(ctx, roomId, room, blocked ? 'blocked' : 'account-inactive');
    return { accepted: false, reason: 'session-ended', room: projectRoom(ended, roomId, uid), serverNowMs: ctx.time };
  }
  async function closeRoom(ctx, roomId, room, reason, actorUid = null) {
    if (room.status === 'ended') return room;
    const memberSnapshots = await Promise.all(room.participants.map(uid => ctx.tx.get(memberRef(uid))));
    const analysisMetaSnapshots = await Promise.all(room.participants.map(uid => ctx.tx.get(analysisMetaRef(uid))));
    const activePulse = room.activePulseId ? (await ctx.tx.get(pulseRef(roomId, room.activePulseId))).data() : null;
    const activeGuess = room.activeGuessId ? (await ctx.tx.get(guessRef(roomId, room.activeGuessId))).data() : null;
    const charges = room.extensionCharges || [];
    if (!Array.isArray(charges) || charges.length > 100 ||
        new Set(charges.map(item => item.offerId)).size !== charges.length)
      fail('failed-precondition', 'invalid-extension-history');
    const extensionReceipts = await Promise.all(charges.map(item => ctx.tx.get(extensionRef(roomId, item.offerId))));
    const endedAtMs = Math.max(room.startedAtMs, Math.min(ctx.time, room.endsAtMs));
    let extraMinutesUsed = Math.max(0, Math.ceil((endedAtMs - room.startedAtMs) / 60000) - room.durationMinutes);
    const extensionSettlement = charges.map((charge, index) => {
      const receipt = extensionReceipts[index].data();
      if (!charge || !room.participants.includes(charge.initiatorUid) ||
          !Number.isSafeInteger(charge.minutes) || charge.minutes < 1 ||
          receipt?.status !== 'accepted' || receipt.initiatorUid !== charge.initiatorUid ||
          receipt.minutes !== charge.minutes || receipt.offerId !== charge.offerId)
        fail('failed-precondition', 'invalid-extension-history');
      const usedMinutes = Math.min(charge.minutes, extraMinutesUsed);
      extraMinutesUsed -= usedMinutes;
      const refundedMinutes = charge.minutes - usedMinutes;
      ctx.put(extensionRef(roomId, charge.offerId), { ...receipt, status: 'settled',
        usedMinutes, refundedMinutes, settledAtMs: ctx.time });
      return { ...charge, usedMinutes, refundedMinutes };
    });
    const ended = { ...room, status: 'ended', endedAtMs, endReason: reason, endedBy: actorUid,
      extensionSettlement };
    // Base conversation time is free. Return any V1 reservation; V1 spent time
    // is refunded idempotently by the wallet schema migration in readWallet.
    for (const [index, uid] of room.participants.entries()) {
      const member = memberSnapshots[index].data();
      if (!member?.requestId) fail('failed-precondition', 'missing-match-request');
      const [wallet, snapshot] = await Promise.all([
        readWallet(ctx, uid), ctx.tx.get(reservationRef(uid, member.requestId)),
      ]);
      const reservation = snapshot.data();
      if (room.billingMode !== 'free_base_v2' && (!reservation || reservation.status !== 'reserved'))
        fail('failed-precondition', 'invalid-time-reservation');
      if (reservation?.status === 'reserved' && (reservation.uid !== uid ||
          reservation.requestId !== member.requestId || reservation.reservedMinutes !== room.durationMinutes ||
          wallet.reservedMinutes < reservation.reservedMinutes))
        fail('failed-precondition', 'invalid-time-reservation');
      const settled = reservation?.status === 'reserved' ? { ...wallet,
        availableMinutes: wallet.availableMinutes + reservation.reservedMinutes,
        reservedMinutes: wallet.reservedMinutes - reservation.reservedMinutes, updatedAtMs: ctx.time } : wallet;
      const extensionRefund = extensionSettlement.filter(item => item.initiatorUid === uid)
        .reduce((sum, item) => sum + item.refundedMinutes, 0);
      if (settled.spentMinutes < extensionRefund ||
          !Number.isSafeInteger(settled.availableMinutes + extensionRefund))
        fail('failed-precondition', 'invalid-extension-wallet');
      const finalWallet = extensionRefund ? { ...settled,
        availableMinutes: settled.availableMinutes + extensionRefund,
        spentMinutes: settled.spentMinutes - extensionRefund, updatedAtMs: ctx.time } : settled;
      const rewarded = qualifiesForStreak(ended, endedAtMs) ? awardStreak(finalWallet, endedAtMs) : finalWallet;
      ctx.put(walletRef(uid), rewarded);
      if (reservation?.status === 'reserved') ctx.put(reservationRef(uid, member.requestId),
        { ...reservation, status: 'refunded', roomId, spentMinutes: 0,
          refundedMinutes: reservation.reservedMinutes, refundedAtMs: ctx.time });
    }
    ctx.put(roomRef(roomId), ended);
    if (['offered', 'open'].includes(activePulse?.status))
      ctx.put(pulseRef(roomId, activePulse.roundId), { ...activePulse, status: 'cancelled' });
    if (activeGuess && LIVE_GUESS_STATES.has(activeGuess.status))
      ctx.put(guessRef(roomId, activeGuess.gameId), { ...activeGuess, status: 'cancelled', cancelledAtMs: ctx.time });
    ctx.put(db.doc(`${ROOMS}/${roomId}/events/session_ended`), {
      schemaVersion: 2, type: 'session_ended', roomId, participants: [...room.participants],
      startedAtMs: room.startedAtMs, endedAtMs, endReason: reason, actorUid,
    });
    // Immutable, owner-scoped receipt: Analytics can page ended rooms without
    // scanning mutable matchmaking requests or reading a partner's private data.
    for (const [index, uid] of room.participants.entries()) {
      const previousMeta = analysisMetaSnapshots[index].data();
      const previousGeneration = previousMeta?.generation ?? 0;
      if (previousMeta && (previousMeta.schemaVersion !== 1 || previousMeta.uid !== uid) ||
          !Number.isSafeInteger(previousGeneration) || previousGeneration < 0 ||
          previousGeneration >= Number.MAX_SAFE_INTEGER) fail('failed-precondition', 'invalid-analysis-generation');
      ctx.put(analysisSourceRef(uid, roomId), {
        schemaVersion: 1, source: 'conversation-service-v2', uid, roomId,
        status: 'ended', endedAtMs, messageCount: room.messageCount || 0,
        ...(room.productEncrypted===true&&room.encryptionMode==='e2ee-v1'?{productEncrypted:true}:{}),
        contentRevision: room.contentRevision || 0,
        completedPulseCount: room.completedPulseCount || 0,
        sharedPulseChoiceCount: room.sharedPulseChoiceCount || 0,
        guessCompletedCount: room.guessCompletedCount || 0,
        guessFirstTryCount: room.guessFirstTryCount || 0,
        guessAfterHintCount: room.guessAfterHintCount || 0,
      });
      ctx.put(analysisMetaRef(uid), { schemaVersion: 1, uid,
        generation: previousGeneration + 1, updatedAtMs: ctx.time });
    }
    for (const snapshot of memberSnapshots) {
      const member = snapshot.data();
      if (member?.roomId === roomId) putMember(ctx, { ...member, uid: snapshot.id, status: 'ended', endedAtMs, endReason: reason });
    }
    return ended;
  }

  async function mutateMessage(uid, input, action) {
    const parsed = messageMutationCommand(input, action);
    const payloadDigest = digest(JSON.stringify({ action, expectedRevision: parsed.expectedRevision,
      text: action === 'edit' ? parsed.text : null }));
    return command(uid, async ctx => {
      let room = (await ctx.tx.get(roomRef(parsed.roomId))).data();
      requireParticipant(room, uid);
      if (room.encryptionMode === 'e2ee-v1') fail('failed-precondition', 'plaintext-disabled-in-e2ee-room');
      const target = messageRef(parsed.roomId, uid, parsed.clientMessageId);
      const receiptRef = mutationRef(parsed.roomId, uid, parsed.operationId);
      const [messageSnapshot, receiptSnapshot] = await Promise.all([ctx.tx.get(target), ctx.tx.get(receiptRef)]);
      const message = messageSnapshot.data(), receipt = receiptSnapshot.data();
      if (receipt) {
        if (receipt.actorUid !== uid || receipt.messageId !== target.id || receipt.action !== action ||
            receipt.expectedRevision !== parsed.expectedRevision || receipt.payloadDigest !== payloadDigest)
          fail('already-exists', 'operation-id-reused');
        return { accepted: true, duplicate: true, messageId: target.id,
          revision: receipt.resultRevision, deleted: action === 'delete', serverNowMs: ctx.time };
      }
      if (!message || message.senderId !== uid || message.clientMessageId !== parsed.clientMessageId || message.kind !== 'text')
        fail('not-found', 'message-not-found');
      if (room.status !== 'active') return { accepted: false, reason: 'session-ended', serverNowMs: ctx.time };
      if (room.endsAtMs <= ctx.time) {
        room = await closeRoom(ctx, parsed.roomId, room, 'expired');
        return { accepted: false, reason: 'session-ended', room: projectRoom(room, parsed.roomId, uid), serverNowMs: ctx.time };
      }
      const member = (await ctx.tx.get(memberRef(uid))).data();
      if (member?.roomId !== parsed.roomId || member.status !== 'active') fail('failed-precondition', 'session-not-current');
      const unavailable = await stopIfPartnerUnavailable(ctx, parsed.roomId, room, uid);
      if (unavailable) return unavailable;
      const windowStart = member.mutationWindowStartedAtMs;
      const inWindow = Number.isFinite(windowStart) && ctx.time >= windowStart && ctx.time - windowStart < 60000;
      const count = inWindow ? member.mutationWindowCount || 0 : 0;
      if (count >= MAX_MESSAGES_PER_MINUTE) fail('resource-exhausted', 'message-rate-limit');
      if (message.deletedAtMs != null) fail('failed-precondition', 'message-deleted');
      if (!Number.isSafeInteger(message.revision) || message.revision < 1 ||
          message.revision === Number.MAX_SAFE_INTEGER) fail('failed-precondition', 'invalid-message-revision');
      if (message.revision !== parsed.expectedRevision) fail('aborted', 'stale-message-revision');
      if (action === 'edit' && message.text === parsed.text) fail('failed-precondition', 'unchanged-message');
      const revision = message.revision + 1;
      const updated = action === 'edit'
        ? { ...message, text: parsed.text, revision, editedAtMs: ctx.time }
        : { ...message, text: '', revision, deletedAtMs: ctx.time };
      ctx.put(target, updated);
      ctx.put(memberRef(uid), { ...member,
        mutationWindowStartedAtMs: inWindow ? windowStart : ctx.time, mutationWindowCount: count + 1 });
      ctx.put(receiptRef, { schemaVersion: 1, actorUid: uid, roomId: parsed.roomId, messageId: target.id,
        operationId: parsed.operationId, action, expectedRevision: parsed.expectedRevision,
        resultRevision: revision, payloadDigest, createdAtMs: ctx.time });
      ctx.put(db.doc(`${ROOMS}/${parsed.roomId}/events/message_${action}_${digest(uid)}_${parsed.operationId}`), {
        schemaVersion: 3, type: action === 'edit' ? 'message_edited' : 'message_deleted',
        roomId: parsed.roomId, actorUid: uid, messageId: target.id, revision, createdAtMs: ctx.time,
      });
      ctx.put(roomRef(parsed.roomId), { ...room,
        messageCount: action === 'delete' ? Math.max(0, (room.messageCount || 0) - 1) : room.messageCount || 0,
        contentRevision: (room.contentRevision || 0) + 1 });
      return { accepted: true, duplicate: false, messageId: target.id,
        revision, deleted: action === 'delete', serverNowMs: ctx.time };
    });
  }

  return {
    async getDailyQuest(uid, input = {}) {
      return command(uid, async ctx => {
        const day = new Date(ctx.time).toISOString().slice(0, 10);
        const [wallet, receiptSnap, entitlementSnap, homeSnap] = await Promise.all([
          readWallet(ctx, uid), ctx.tx.get(dailyQuestRef(uid, day)),
          ctx.tx.get(db.doc(`subscription_entitlements/${uid}`)),
          ctx.tx.get(db.doc(`home/${uid}`)),
        ]);
        const entitlement = entitlementSnap.data() || {};
        const premium = entitlement.premium === true && entitlement.status === 'active' &&
          entitlement.billingRestricted !== true && entitlement.periodEnd > ctx.time;
        const maxAttempts = premium ? 2 : 1;
        const receipt = receiptSnap.data() || {};
        const legacyCompleted = legacyQuestDone(homeSnap.data(), day);
        return { day, question: publicRiddle(riddleForDay(day), input.locale),
          attemptsUsed: legacyCompleted ? maxAttempts : receipt.attemptsUsed || 0, maxAttempts,
          solved: receipt.solved === true, availableMinutes: wallet.availableMinutes,
          legacyCompleted, serverNowMs: ctx.time };
      });
    },
    async completeDailyQuest(uid, input) {
      const answer = normalizeAnswer(input?.answer);
      if (answer === null || typeof input?.questionId !== 'string')
        fail('invalid-argument', 'invalid-daily-answer');
      return command(uid, async ctx => {
        const day = new Date(ctx.time).toISOString().slice(0, 10);
        const question = riddleForDay(day);
        if (input.questionId !== question.id) fail('failed-precondition', 'daily-question-changed');
        const [wallet, receiptSnap, entitlementSnap, homeSnap] = await Promise.all([
          readWallet(ctx, uid), ctx.tx.get(dailyQuestRef(uid, day)),
          ctx.tx.get(db.doc(`subscription_entitlements/${uid}`)),
          ctx.tx.get(db.doc(`home/${uid}`)),
        ]);
        const entitlement = entitlementSnap.data() || {};
        const premium = entitlement.premium === true && entitlement.status === 'active' &&
          entitlement.billingRestricted !== true && entitlement.periodEnd > ctx.time;
        const maxAttempts = premium ? 2 : 1;
        const prior = receiptSnap.data() || {};
        const attemptsUsed = prior.attemptsUsed || 0;
        if (prior.solved === true || attemptsUsed >= maxAttempts)
          return { awarded: false, correct: prior.solved === true, attemptsUsed,
            maxAttempts, availableMinutes: wallet.availableMinutes, serverNowMs: ctx.time };
        if (legacyQuestDone(homeSnap.data(), day))
          return { awarded: false, correct: false, attemptsUsed: maxAttempts,
            maxAttempts, reason: 'legacy-completed', availableMinutes: wallet.availableMinutes,
            serverNowMs: ctx.time };
        const correct = answerIsCorrect(question, answer);
        const nextAttempts = attemptsUsed + 1;
        const updatedWallet = correct ? { ...wallet, availableMinutes: wallet.availableMinutes + 5,
          updatedAtMs: ctx.time } : wallet;
        if (correct) ctx.put(walletRef(uid), updatedWallet);
        ctx.put(dailyQuestRef(uid, day), { schemaVersion: 2, uid, day,
          questionId: question.id, attemptsUsed: nextAttempts, solved: correct,
          awardedMinutes: correct ? 5 : 0, updatedAtMs: ctx.time });
        return { awarded: correct, correct, attemptsUsed: nextAttempts, maxAttempts,
          availableMinutes: updatedWallet.availableMinutes, serverNowMs: ctx.time };
      });
    },
    async pulseState(uid, input) {
      const roomId = requireId(input?.roomId);
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data();
        requireParticipant(room, uid);
        if (room.encryptionMode === 'e2ee-v1') fail('failed-precondition', 'plaintext-games-disabled-in-e2ee-room');
        const pulse = room.activePulseId ? (await ctx.tx.get(pulseRef(roomId, room.activePulseId))).data() : null;
        const previousIds = (room.pulseRoundIds || []).filter(id => id !== room.activePulseId);
        const previous = await Promise.all(previousIds.map(id => ctx.tx.get(pulseRef(roomId, id))));
        const revealed = [pulse, ...previous.map(snapshot => snapshot.data())].filter(round => round?.status === 'revealed');
        const ownAnswer = pulse ? (await ctx.tx.get(pulseAnswerRef(roomId, pulse.roundId, uid))).data() : null;
        return { room: projectRoom(room, roomId, uid), interaction: buildInteractionSummary([room]), pulse: pulse || null,
          answered: Boolean(ownAnswer), usedQuestionIds: room.pulseQuestionIds || [],
          sparks: SPARKS.map(item => ({ id: item.id, text: { ...item.text } })),
          usedSparkIds: room.promptIds || [],
          sharedChoices: { completedRounds: revealed.length,
            sameChoices: revealed.filter(round => round.sameChoice).length,
            status: revealed.length >= 3 ? 'descriptive' : 'insufficient' },
          catalog: publicCatalog(), serverNowMs: ctx.time };
      });
    },
    async pulse(uid, input) {
      const roomId = requireId(input?.roomId), roundId = requireId(input?.roundId);
      if (!['start', 'accept', 'decline', 'answer', 'skip'].includes(input.action)) fail('invalid-argument', 'invalid-pulse-action');
      const question = input.action === 'start' ? questionById(input.questionId) : null;
      if (input.action === 'start' && !question) fail('invalid-argument', 'invalid-question');
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data();
        requireParticipant(room, uid);
        if (room.encryptionMode === 'e2ee-v1') fail('failed-precondition', 'plaintext-games-disabled-in-e2ee-room');
        const member = (await ctx.tx.get(memberRef(uid))).data();
        const current = room.activePulseId ? (await ctx.tx.get(pulseRef(roomId, room.activePulseId))).data() : null;
        const round = room.activePulseId === roundId ? current : (await ctx.tx.get(pulseRef(roomId, roundId))).data();
        if (input.action === 'start') {
          if (round) {
            if (round.questionId !== question.id) fail('already-exists', 'round-id-reused');
            return { pulse: round, duplicate: true, serverNowMs: ctx.time };
          }
          if (room.status !== 'active' || room.endsAtMs <= ctx.time || member?.roomId !== roomId || member.status !== 'active')
            fail('failed-precondition', 'session-not-active');
          const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
          if (unavailable) return unavailable;
          if (['offered', 'open'].includes(current?.status) && current.expiresAtMs > ctx.time)
            fail('failed-precondition', 'pulse-in-progress');
          const activeGuess = room.activeGuessId ? (await ctx.tx.get(guessRef(roomId, room.activeGuessId))).data() : null;
          if (activeGuess && LIVE_GUESS_STATES.has(activeGuess.status) && activeGuess.expiresAtMs > ctx.time)
            fail('failed-precondition', 'game-in-progress');
          const used = room.pulseQuestionIds || [];
          if (used.includes(question.id)) fail('failed-precondition', 'question-already-used');
          if (used.length >= QUESTIONS.length) fail('resource-exhausted', 'pulse-deck-complete');
          const pulse = { schemaVersion: 2, roundId, roomId, questionId: question.id,
            inviterUid: uid, status: 'offered', startedAtMs: ctx.time,
            expiresAtMs: Math.min(room.endsAtMs, ctx.time + PULSE_TIME_MS), submittedCount: 0 };
          if (['offered', 'open'].includes(current?.status))
            ctx.put(pulseRef(roomId, current.roundId), { ...current, status: 'expired' });
          if (activeGuess && LIVE_GUESS_STATES.has(activeGuess.status))
            ctx.put(guessRef(roomId, activeGuess.gameId), { ...activeGuess, status: 'expired' });
          ctx.put(pulseRef(roomId, roundId), pulse);
          ctx.put(roomRef(roomId), { ...room, activePulseId: roundId,
            pulseQuestionIds: [...used, question.id], pulseRoundIds: [...(room.pulseRoundIds || []), roundId] });
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/pulse_started_${roundId}`), {
            schemaVersion: 2, type: 'pulse_started', roomId, roundId, questionId: question.id,
            actorUid: uid, createdAtMs: ctx.time,
          });
          return { pulse, duplicate: false, serverNowMs: ctx.time };
        }
        if (!round || round.roomId !== roomId) fail('not-found', 'pulse-not-found');
        if (input.action === 'accept' && round.inviterUid !== uid &&
            ['open', 'revealed'].includes(round.status))
          return { pulse: round, duplicate: true, serverNowMs: ctx.time };
        if (input.action === 'decline' && round.inviterUid !== uid && round.status === 'declined')
          return { pulse: round, duplicate: true, serverNowMs: ctx.time };
        if (input.action === 'accept' || input.action === 'decline') {
          if (round.inviterUid === uid || round.status !== 'offered' || room.activePulseId !== roundId)
            fail('failed-precondition', 'pulse-invite-not-active');
          if (room.status !== 'active' || room.endsAtMs <= ctx.time || member?.roomId !== roomId || member.status !== 'active')
            fail('failed-precondition', 'session-not-active');
          if (round.expiresAtMs <= ctx.time) {
            const expired = { ...round, status: 'expired', expiredAtMs: ctx.time };
            ctx.put(pulseRef(roomId, roundId), expired);
            return { pulse: expired, accepted: false, reason: 'pulse-expired', serverNowMs: ctx.time };
          }
          const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
          if (unavailable) return unavailable;
          const updated = input.action === 'accept'
            ? { ...round, status: 'open', acceptedAtMs: ctx.time }
            : { ...round, status: 'declined', declinedAtMs: ctx.time };
          ctx.put(pulseRef(roomId, roundId), updated);
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/pulse_${input.action}_${roundId}`), {
            schemaVersion: 2, type: `pulse_${input.action}`, roomId, roundId,
            actorUid: uid, createdAtMs: ctx.time,
          });
          return { pulse: updated, duplicate: false, serverNowMs: ctx.time };
        }
        if (input.action === 'skip') {
          if (round.status === 'skipped') return { pulse: round, duplicate: true, serverNowMs: ctx.time };
          if (room.status !== 'active' || room.endsAtMs <= ctx.time || member?.roomId !== roomId ||
              member.status !== 'active' || room.activePulseId !== roundId ||
              !['offered', 'open'].includes(round.status))
            fail('failed-precondition', 'pulse-not-active');
          const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
          if (unavailable) return unavailable;
          const skipped = { ...round, status: 'skipped', skippedAtMs: ctx.time, skippedBy: uid };
          ctx.put(pulseRef(roomId, roundId), skipped);
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/pulse_skipped_${roundId}`), {
            schemaVersion: 2, type: 'pulse_skipped', roomId, roundId, actorUid: uid, createdAtMs: ctx.time,
          });
          return { pulse: skipped, duplicate: false, serverNowMs: ctx.time };
        }
        const selectedQuestion = questionById(round.questionId);
        if (!selectedQuestion?.choices.some(choice => choice.id === input.choiceId))
          fail('invalid-argument', 'invalid-choice');
        const partner = room.participants.find(value => value !== uid);
        const ownAnswerRef = pulseAnswerRef(roomId, roundId, uid);
        const [ownSnapshot, partnerSnapshot] = await Promise.all([
          ctx.tx.get(ownAnswerRef), ctx.tx.get(pulseAnswerRef(roomId, roundId, partner)),
        ]);
        const own = ownSnapshot.data(), partnerAnswer = partnerSnapshot.data();
        if (own) {
          if (own.choiceId !== input.choiceId) fail('already-exists', 'answer-already-submitted');
          return { pulse: round, answered: true, duplicate: true, serverNowMs: ctx.time };
        }
        if (room.status !== 'active' || room.endsAtMs <= ctx.time || member?.roomId !== roomId ||
            member.status !== 'active' || room.activePulseId !== roundId || round.status !== 'open' ||
            round.expiresAtMs <= ctx.time) fail('failed-precondition', 'pulse-not-active');
        const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
        if (unavailable) return unavailable;
        ctx.put(ownAnswerRef, { schemaVersion: 2, roomId, roundId, uid,
          choiceId: input.choiceId, submittedAtMs: ctx.time });
        const revealed = Boolean(partnerAnswer);
        const updated = revealed ? { ...round, status: 'revealed', submittedCount: 2,
          revealedAtMs: ctx.time, choices: room.participants.map(participant => ({
            uid: participant, choiceId: participant === uid ? input.choiceId : partnerAnswer.choiceId,
          })), sameChoice: input.choiceId === partnerAnswer.choiceId } :
          { ...round, submittedCount: 1 };
        ctx.put(pulseRef(roomId, roundId), updated);
        if (revealed) ctx.put(roomRef(roomId), { ...room,
          completedPulseCount: (room.completedPulseCount || 0) + 1,
          sharedPulseChoiceCount: (room.sharedPulseChoiceCount || 0) + (updated.sameChoice ? 1 : 0) });
        ctx.put(db.doc(`${ROOMS}/${roomId}/events/pulse_answered_${roundId}_${digest(uid)}`), {
          schemaVersion: 2, type: 'pulse_answered', roomId, roundId, actorUid: uid, createdAtMs: ctx.time,
        });
        if (revealed) ctx.put(db.doc(`${ROOMS}/${roomId}/events/pulse_revealed_${roundId}`), {
          schemaVersion: 2, type: 'pulse_revealed', roomId, roundId, questionId: round.questionId,
          sameChoice: updated.sameChoice, createdAtMs: ctx.time,
        });
        return { pulse: updated, answered: true, duplicate: false, serverNowMs: ctx.time };
      });
    },
    async guessState(uid, input) {
      const roomId = requireId(input?.roomId);
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data();
        requireParticipant(room, uid);
        const blocked = conversationDiscoveryRoomBlock(room);
        if (blocked) fail('failed-precondition', blocked);
        const game = room.activeGuessId ? (await ctx.tx.get(guessRef(roomId, room.activeGuessId))).data() : null;
        const ownAnswer = game?.ownerUid === uid
          ? (await ctx.tx.get(guessAnswerRef(roomId, game.gameId, uid))).data() : null;
        return { room: projectRoom(room, roomId, uid), interaction: buildInteractionSummary([room]), game: game || null,
          myAnswerId: ownAnswer?.answerId || null, catalog: publicGuessCatalog(),
          usedQuestionIds: (room.guessUsedQuestions || [])
            .filter(value => value.startsWith(`${digest(uid)}:`)).map(value => value.split(':')[1]),
          summary: { completedRounds: room.guessCompletedCount || 0,
            firstTry: room.guessFirstTryCount || 0, afterHint: room.guessAfterHintCount || 0,
            directions: room.participants.map(participant => ({
              ownerUid: participant,
              completed: (room.guessByOwner || []).find(item => item.ownerUid === participant)?.completed || 0,
              firstTry: (room.guessByOwner || []).find(item => item.ownerUid === participant)?.firstTry || 0,
              afterHint: (room.guessByOwner || []).find(item => item.ownerUid === participant)?.afterHint || 0,
            })) },
          serverNowMs: ctx.time };
      });
    },
    async guess(uid, input) {
      const roomId = requireId(input?.roomId), gameId = requireId(input?.gameId);
      const action = input?.action;
      if (!['start', 'accept', 'decline', 'guess', 'skip'].includes(action))
        fail('invalid-argument', 'invalid-guess-action');
      const question = action === 'start' ? guessQuestionById(input.questionId) : null;
      if (action === 'start' && (!question || !question.choices.some(choice => choice.id === input.answerId)))
        fail('invalid-argument', 'invalid-answer');
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data();
        requireParticipant(room, uid);
        const blocked = conversationDiscoveryRoomBlock(room);
        if (blocked) fail('failed-precondition', blocked);
        const current = room.activeGuessId ? (await ctx.tx.get(guessRef(roomId, room.activeGuessId))).data() : null;
        const game = room.activeGuessId === gameId ? current : (await ctx.tx.get(guessRef(roomId, gameId))).data();
        if (action === 'start') {
          if (game) {
            const answer = game.ownerUid === uid
              ? (await ctx.tx.get(guessAnswerRef(roomId, gameId, uid))).data() : null;
            if (game.ownerUid !== uid || game.questionId !== question.id || answer?.answerId !== input.answerId)
              fail('already-exists', 'game-id-reused');
            return { game, duplicate: true, serverNowMs: ctx.time };
          }
          const member = (await ctx.tx.get(memberRef(uid))).data();
          if (room.status !== 'active' || room.endsAtMs <= ctx.time || member?.roomId !== roomId || member.status !== 'active')
            fail('failed-precondition', 'session-not-active');
          const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
          if (unavailable) return unavailable;
          if (current && LIVE_GUESS_STATES.has(current.status) && current.expiresAtMs > ctx.time)
            fail('failed-precondition', 'game-in-progress');
          const activePulse = room.activePulseId ? (await ctx.tx.get(pulseRef(roomId, room.activePulseId))).data() : null;
          if (['offered', 'open'].includes(activePulse?.status) && activePulse.expiresAtMs > ctx.time)
            fail('failed-precondition', 'pulse-in-progress');
          const usedKey = `${digest(uid)}:${question.id}`;
          if ((room.guessUsedQuestions || []).includes(usedKey)) fail('failed-precondition', 'question-already-used');
          if ((room.guessUsedQuestions || []).filter(value => value.startsWith(`${digest(uid)}:`)).length >= GUESS_QUESTIONS.length)
            fail('resource-exhausted', 'guess-deck-complete');
          const guesserUid = room.participants.find(participant => participant !== uid);
          const created = { schemaVersion: 2, gameId, roomId, mode: 'guess_about_me',
            ownerUid: uid, guesserUid, questionId: question.id,
            optionIds: guessOptionIds(question, input.answerId), status: 'offered', attempts: [],
            startedAtMs: ctx.time, expiresAtMs: Math.min(room.endsAtMs, ctx.time + GUESS_TIME_MS) };
          if (current && LIVE_GUESS_STATES.has(current.status))
            ctx.put(guessRef(roomId, current.gameId), { ...current, status: 'expired', expiredAtMs: ctx.time });
          if (['offered', 'open'].includes(activePulse?.status))
            ctx.put(pulseRef(roomId, activePulse.roundId), { ...activePulse, status: 'expired' });
          ctx.put(guessRef(roomId, gameId), created);
          ctx.put(guessAnswerRef(roomId, gameId, uid), {
            schemaVersion: 2, roomId, gameId, uid, answerId: input.answerId, submittedAtMs: ctx.time,
          });
          ctx.put(roomRef(roomId), { ...room, activeGuessId: gameId,
            guessRoundIds: [...(room.guessRoundIds || []), gameId],
            guessUsedQuestions: [...(room.guessUsedQuestions || []), usedKey] });
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/guess_started_${gameId}`), {
            schemaVersion: 2, type: 'guess_started', roomId, gameId, actorUid: uid,
            questionId: question.id, createdAtMs: ctx.time,
          });
          return { game: created, duplicate: false, serverNowMs: ctx.time };
        }
        if (!game || game.roomId !== roomId) fail('not-found', 'game-not-found');
        if (action === 'skip' && game.status === 'skipped')
          return { game, duplicate: true, serverNowMs: ctx.time };
        if (action === 'decline' && game.status === 'declined' && game.guesserUid === uid)
          return { game, duplicate: true, serverNowMs: ctx.time };
        if (action === 'accept' && game.guesserUid === uid &&
            ['guessing', 'hintPending', 'secondGuess', 'revealed'].includes(game.status))
          return { game, duplicate: true, serverNowMs: ctx.time };
        if (action === 'guess' && game.guesserUid === uid) {
          const previous = game.attempts?.find(attempt => attempt.choiceId === input.choiceId);
          if (previous) return { game, duplicate: true, serverNowMs: ctx.time };
        }
        const member = (await ctx.tx.get(memberRef(uid))).data();
        if (room.status !== 'active' || room.endsAtMs <= ctx.time || member?.roomId !== roomId ||
            member.status !== 'active' || room.activeGuessId !== gameId)
          fail('failed-precondition', 'game-not-active');
        if (!LIVE_GUESS_STATES.has(game.status)) fail('failed-precondition', 'game-not-active');
        if (game.expiresAtMs <= ctx.time) {
          const expired = { ...game, status: 'expired', expiredAtMs: ctx.time };
          ctx.put(guessRef(roomId, gameId), expired);
          return { game: expired, accepted: false, reason: 'game-expired', serverNowMs: ctx.time };
        }
        const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
        if (unavailable) return unavailable;
        let updated;
        if (action === 'accept') {
          if (uid !== game.guesserUid || game.status !== 'offered') fail('failed-precondition', 'cannot-accept');
          updated = { ...game, status: 'guessing', acceptedAtMs: ctx.time };
        } else if (action === 'decline') {
          if (uid !== game.guesserUid || game.status !== 'offered') fail('failed-precondition', 'cannot-decline');
          updated = { ...game, status: 'declined', declinedAtMs: ctx.time };
        } else if (action === 'skip') {
          updated = { ...game, status: 'skipped', skippedAtMs: ctx.time, skippedBy: uid };
        } else if (action === 'guess') {
          if (uid !== game.guesserUid || !['guessing', 'secondGuess', 'hintPending'].includes(game.status) ||
              !game.optionIds.includes(input.choiceId) ||
              game.attempts.some(attempt => attempt.choiceId === input.choiceId))
            fail('invalid-argument', 'invalid-guess');
          const answer = (await ctx.tx.get(guessAnswerRef(roomId, gameId, game.ownerUid))).data();
          if (!answer || !game.optionIds.includes(answer.answerId)) fail('internal', 'missing-game-answer');
          const correct = input.choiceId === answer.answerId;
          const attempts = [...game.attempts, { choiceId: input.choiceId, correct, atMs: ctx.time }];
          const revealed = correct || attempts.length === 2;
          updated = revealed ? { ...game, status: 'revealed', attempts, answerId: answer.answerId,
            outcome: correct ? (attempts.length === 1 ? 'first_try' : game.hintUsed ? 'after_hint' : 'second_try') : 'not_guessed',
            revealedAtMs: ctx.time } : { ...game, status: 'secondGuess', attempts };
          if (revealed) {
            const existingDirections = room.guessByOwner || [];
            const previous = existingDirections.find(item => item.ownerUid === game.ownerUid) ||
              { ownerUid: game.ownerUid, completed: 0, firstTry: 0, afterHint: 0 };
            const ownerSummary = { ...previous, completed: previous.completed + 1,
              firstTry: previous.firstTry + (attempts.length === 1 && correct ? 1 : 0),
              afterHint: previous.afterHint + (game.hintUsed && correct ? 1 : 0) };
            ctx.put(roomRef(roomId), { ...room, guessCompletedCount: (room.guessCompletedCount || 0) + 1,
              guessFirstTryCount: (room.guessFirstTryCount || 0) + (attempts.length === 1 && correct ? 1 : 0),
              guessAfterHintCount: (room.guessAfterHintCount || 0) + (game.hintUsed && correct ? 1 : 0),
              guessByOwner: [...existingDirections.filter(item => item.ownerUid !== game.ownerUid), ownerSummary] });
            ctx.put(db.doc(`${ROOMS}/${roomId}/events/guess_revealed_${gameId}`), {
              schemaVersion: 2, type: 'guess_revealed', roomId, gameId, actorUid: uid,
              ownerUid: game.ownerUid, questionId: game.questionId,
              outcome: updated.outcome, attemptCount: attempts.length, hintUsed: Boolean(game.hintUsed),
              createdAtMs: ctx.time,
            });
          }
        }
        ctx.put(guessRef(roomId, gameId), updated);
        if (action === 'guess') {
          const attempt = updated.attempts.at(-1);
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/guess_attempt_${gameId}_${updated.attempts.length}`), {
            schemaVersion: 2, type: 'guess_attempt', roomId, gameId, actorUid: uid,
            attemptIndex: updated.attempts.length, choiceId: attempt.choiceId,
            correct: attempt.correct, afterHint: updated.attempts.length === 2 && Boolean(game.hintUsed),
            createdAtMs: ctx.time,
          });
        } else {
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/guess_${action}_${gameId}_${digest(uid)}`), {
            schemaVersion: 2, type: `guess_${action}`, roomId, gameId, actorUid: uid,
            createdAtMs: ctx.time,
          });
        }
        return { game: updated, duplicate: false, serverNowMs: ctx.time };
      });
    },
    async sendPrompt(uid, input) {
      const roomId = requireId(input?.roomId);
      const prompt = SPARKS.find(item => item.id === input?.promptId);
      if (!prompt) fail('invalid-argument', 'invalid-prompt');
      if (!['ro', 'en'].includes(input.language)) fail('invalid-argument', 'invalid-language');
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data(); requireParticipant(room, uid);
        if (room.encryptionMode === 'e2ee-v1') fail('failed-precondition', 'plaintext-games-disabled-in-e2ee-room');
        const messageRef = db.doc(`${ROOMS}/${roomId}/messages/prompt_${prompt.id}`);
        const existing = (await ctx.tx.get(messageRef)).data();
        if (existing) {
          if (existing.senderId !== uid) fail('already-exists', 'prompt-already-used');
          return { accepted: true, duplicate: true, message: existing, serverNowMs: ctx.time };
        }
        if (room.status !== 'active' || room.endsAtMs <= ctx.time)
          return { accepted: false, reason: 'session-ended', serverNowMs: ctx.time };
        const member = (await ctx.tx.get(memberRef(uid))).data();
        if (member?.roomId !== roomId || member.status !== 'active') fail('failed-precondition', 'session-not-current');
        const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
        if (unavailable) return unavailable;
        const message = { schemaVersion: 2, roomId, senderId: uid, kind: 'conversation_prompt',
          promptId: prompt.id, catalogVersion: 1, language: input.language,
          text: prompt.text[input.language], createdAtMs: ctx.time };
        ctx.put(messageRef, message);
        ctx.put(roomRef(roomId), { ...room, promptIds: [...(room.promptIds || []), prompt.id],
          promptCount: (room.promptCount || 0) + 1 });
        ctx.put(db.doc(`${ROOMS}/${roomId}/events/prompt_sent_${prompt.id}`), {
          schemaVersion: 2, type: 'prompt_sent', roomId, promptId: prompt.id,
          actorUid: uid, createdAtMs: ctx.time,
        });
        return { accepted: true, duplicate: false, message, serverNowMs: ctx.time };
      });
    },
    async setAnalysisConsent(uid, input) {
      const roomId = requireId(input?.roomId);
      if (typeof input?.enabled !== 'boolean') fail('invalid-argument', 'invalid-analysis-consent');
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data();
        requireParticipant(room, uid);
        if(room.productEncrypted===true)fail('permission-denied','product-analysis-is-device-only');
        // Consent is per room and per participant. Only the server writes this
        // state; a client-supplied partner UID or local checkbox is not proof.
        if (input.enabled && (room.status !== 'active' || room.endsAtMs <= ctx.time))
          fail('failed-precondition', 'session-ended');
        const previous = room.analysisConsent;
        const revision = previous?.revision ?? 0;
        if (previous && (previous.schemaVersion !== 1 || !Number.isSafeInteger(revision) ||
            revision < 0 || revision >= Number.MAX_SAFE_INTEGER ||
            !previous.grants || typeof previous.grants !== 'object'))
          fail('failed-precondition', 'invalid-analysis-consent-state');
        const grants = Object.fromEntries(room.participants.map(participant =>
          [participant, previous?.grants?.[participant] === true]));
        if (grants[uid] === input.enabled)
          return { accepted: true, duplicate: true, enabled: input.enabled,
            bothConsented: room.participants.every(participant => grants[participant]),
            revision, serverNowMs: ctx.time };
        grants[uid] = input.enabled;
        const nextRevision = revision + 1;
        ctx.put(roomRef(roomId), { ...room, analysisConsent: {
          schemaVersion: 1, revision: nextRevision, grants, updatedAtMs: ctx.time,
        } });
        // No text, model output or partner-private answer is stored here.
        ctx.put(db.doc(`${ROOMS}/${roomId}/events/analysis_consent_${nextRevision}`), {
          schemaVersion: 2, type: 'analysis_consent_changed', roomId,
          actorUid: uid, enabled: input.enabled, revision: nextRevision,
          createdAtMs: ctx.time,
        });
        return { accepted: true, duplicate: false, enabled: input.enabled,
          bothConsented: room.participants.every(participant => grants[participant]),
          revision: nextRevision, serverNowMs: ctx.time };
      });
    },
    async overview(uid) {
      return command(uid, async ctx => {
        // Owned server receipts avoid broad scans and composite indexes. Cancelled
        // searches occupy the bounded window too; this is never a lifetime total.
        const recent = await ctx.tx.get(db.collection(`${MEMBERS}/${uid}/requests`).orderBy('updatedAtMs').limitToLast(25));
        const roomIds = [...new Set(recent.docs.map(s => s.data().roomId).filter(id => typeof id === 'string'))];
        const snapshots = await Promise.all(roomIds.map(id => ctx.tx.get(roomRef(id))));
        return buildConversationOverview(uid, snapshots.map(s => s.data()), recent.docs.length);
      });
    },
    async recentHistory(uid) {
      return command(uid, async ctx => {
        // These owner-scoped receipts are written atomically when a room ends.
        // Do not read messages or expose the partner's identity in Home history.
        const page = await ctx.tx.get(db.collection(`${MEMBERS}/${uid}/analysis_sources`)
          .orderBy('endedAtMs').limitToLast(10));
        const receipts = [...page.docs].reverse();
        const rooms = await Promise.all(receipts.map(snapshot => ctx.tx.get(roomRef(snapshot.id))));
        const entries = [];
        for (const [index, snapshot] of receipts.entries()) {
          const source = snapshot.data(), room = rooms[index].data();
          if (source?.schemaVersion !== 1 || source.source !== 'conversation-service-v2' ||
              source.uid !== uid || source.roomId !== snapshot.id || source.status !== 'ended' ||
              !Number.isSafeInteger(source.endedAtMs) || source.endedAtMs < 0 ||
              room?.schemaVersion !== 2 || room.status !== 'ended' ||
              !Array.isArray(room.participants) || !room.participants.includes(uid) ||
              !Number.isSafeInteger(room.startedAtMs) || room.startedAtMs < 0 ||
              !Number.isSafeInteger(room.endedAtMs) || room.endedAtMs < room.startedAtMs) continue;
          entries.push({ endedAtMs: source.endedAtMs, startedAtMs: room.startedAtMs,
            durationSeconds: Math.floor((room.endedAtMs - room.startedAtMs) / 1000) });
        }
        return { schemaVersion: 1, entries };
      });
    },
    async analysisPage(uid, input = {}, authorize = null) {
      const cursor = input?.cursor == null ? null : requireId(input.cursor);
      const expectedGeneration = input?.generation == null ? null : input.generation;
      if ((cursor && expectedGeneration === null) ||
          (expectedGeneration !== null && (!Number.isSafeInteger(expectedGeneration) || expectedGeneration < 0)))
        fail('invalid-argument', 'invalid-analysis-generation');
      const pageSize = 20;
      return command(uid, async ctx => {
        if (authorize) await authorize(ctx);
        const meta = (await ctx.tx.get(analysisMetaRef(uid))).data();
        const generation = meta?.generation ?? 0;
        if (meta && (meta.schemaVersion !== 1 || meta.uid !== uid) ||
            !Number.isSafeInteger(generation) || generation < 0)
          fail('failed-precondition', 'invalid-analysis-generation');
        if (expectedGeneration !== null && expectedGeneration !== generation)
          fail('failed-precondition', 'analysis-history-changed');
        // Ordering by a receipt field would silently omit malformed documents
        // where that field is missing. Document ID ordering includes every receipt.
        let sources = db.collection(`${MEMBERS}/${uid}/analysis_sources`);
        if(product)sources=sources.where('productEncrypted','==',true);
        sources=sources.orderBy('__name__');
        if (cursor) {
          const cursorSnapshot = await ctx.tx.get(analysisSourceRef(uid, cursor));
          if (!cursorSnapshot.exists || cursorSnapshot.data()?.uid !== uid ||
              !Number.isSafeInteger(cursorSnapshot.data()?.endedAtMs)||(product&&cursorSnapshot.data()?.productEncrypted!==true))
            fail('invalid-argument', 'invalid-analysis-cursor');
          sources = sources.startAfter(cursorSnapshot);
        }
        const page = await ctx.tx.get(sources.limit(pageSize + 1));
        const hasMore = page.docs.length > pageSize;
        const selected = hasMore ? page.docs.slice(0, pageSize) : page.docs;
        return buildConversationFactsPage(uid,
          selected.map(snapshot => ({ roomId: snapshot.id, source: snapshot.data() })),
          { examinedSources: selected.length, hasMore, generation,
            nextCursor: hasMore ? selected.at(-1).id : null });
      });
    },
    async match(uid, input, internalToken) {
      if (input?.encryptionMode !== undefined)
        fail('invalid-argument', 'encryption-mode-server-owned');
      const encryptionMode = [E2EE_MATCH_AUTH, STRUCTURAL_WEB].includes(internalToken) ? 'e2ee-v1' : 'plaintext';
      if(product&&internalToken!==E2EE_MATCH_AUTH)fail('permission-denied','encrypted-product-match-required');
      const parsed = matchCommand(input), roomId = requireId(newId());
      return command(uid, async ctx => {
        const { tx, time } = ctx;
        const [ownSnapshot, receiptSnapshot, scope] = await Promise.all([
          tx.get(memberRef(uid)), tx.get(requestRef(uid, parsed.requestId)), structuralScope(ctx, uid, internalToken),
        ]);
        const own = ownSnapshot.data(), receipt = receiptSnapshot.data();
        if (['active','queued'].includes(own?.status)){sameStructuralScope(own,scope);sameProductLane(own,product);}
        if (receipt){sameStructuralScope(receipt,scope);sameProductLane(receipt,product);}
        const scopeFields = product ? {productEncrypted:true} : scope ? { structuralScope: scope.scopeId } : {};
        if (own?.status === 'active') {
          const room = (await tx.get(roomRef(own.roomId))).data();
          requireParticipant(room, uid);
          sameStructuralScope(room, scope);
          sameProductLane(room,product);
          if (room.status === 'active' && room.endsAtMs > time) {
            if ((room.encryptionMode || 'plaintext') !== encryptionMode)
              fail('failed-precondition', 'session-mode-conflict');
            return response(own, room, time);
          }
          const ended = await closeRoom(ctx, own.roomId, room, 'expired');
          if (room.status === 'ended') putMember(ctx, { ...own, status: 'ended', endedAtMs: room.endedAtMs, endReason: room.endReason });
          // A new search runs in a new transaction after settlement, so its
          // reservation sees the credited balance rather than stale pre-close data.
          return response({ ...own, status: 'ended' }, ended, time);
        } else if (own?.requestId === parsed.requestId && own.status !== 'queued') {
          // A delayed retry after cancel/expiry must not re-enqueue the user.
          return response(own, null, time);
        }
        // The current membership is not an operation history. Keep terminal requests
        // separately so request A cannot resurrect after newer search B has finished.
        if (terminal(receipt)) return response(receipt, null, time);
        if (scope?.record.roomId) fail('failed-precondition', 'structural-web-room-already-used');
        if (receipt && (receipt.durationMinutes !== parsed.durationMinutes ||
            (receipt.encryptionMode || 'plaintext') !== encryptionMode))
          fail('already-exists', 'request-id-reused');
        if (own?.status === 'queued' && own.requestId !== parsed.requestId && own.leaseExpiresAtMs > time) fail('failed-precondition', 'already-queued');
        if (own?.status === 'queued' && own.durationMinutes !== parsed.durationMinutes && own.leaseExpiresAtMs > time) fail('failed-precondition', 'already-queued');
        if (own?.status === 'queued' && (own.encryptionMode || 'plaintext') !== encryptionMode &&
            own.leaseExpiresAtMs > time) fail('failed-precondition', 'already-queued');
        if (own?.status === 'queued' && own.leaseExpiresAtMs <= time && own.requestId === parsed.requestId) {
          ctx.remove(queuedRef(own));
          await refundTime(ctx, uid, own.requestId);
          const expired = { ...own, status: 'expired' };
          putMember(ctx, expired); return response(expired, null, time);
        }
        if (own?.status === 'queued' && own.leaseExpiresAtMs <= time) {
          ctx.remove(queuedRef(own));
          await refundTime(ctx, uid, own.requestId);
          const expired = { ...own, status: 'expired' };
          putMember(ctx, expired); return response(expired, null, time);
        }
        if (encryptionMode === 'e2ee-v1' && !await requireE2eeReady(tx, uid, time, true))
          fail('failed-precondition', 'e2ee-device-not-ready');
        const poolRef = db.doc(poolPath(parsed.durationMinutes, scope?.scopeId,product));
        const pool = (await tx.get(poolRef)).data();
        const candidates = scope
          ? await tx.get(queueRef(parsed.durationMinutes, scope.peerUid, encryptionMode, scope.scopeId)).then(peer => ({ docs: peer.exists ? [peer] : [] }))
          : await tx.get(db.collection(queueCollection(parsed.durationMinutes, encryptionMode,null,product))
            .orderBy('queuedAtMs').limit(encryptionMode === 'e2ee-v1' ? 10 : CANDIDATE_LIMIT));
        const blocked = await blockSet(tx, uid);
        let candidate = null;
        const ownEmotions = candidates.docs.length > 1
          ? preferredEmotions((await tx.get(db.doc(`user_emotions/${uid}`))).data()) : null;
        const eligible = [];
        for (const snapshot of candidates.docs) {
          const queue = snapshot.data();
          if (queue.uid === uid) continue;
          const member = (await tx.get(memberRef(queue.uid))).data();
          if((queue.productEncrypted===true)!==product||(member?.productEncrypted===true)!==product)continue;
          if ((queue.structuralScope ?? null) !== (scope?.scopeId ?? null) ||
              (member?.structuralScope ?? null) !== (scope?.scopeId ?? null) ||
              (scope && queue.uid !== scope.peerUid)) continue;
          if (!member || member.status !== 'queued' || member.requestId !== queue.requestId ||
              member.durationMinutes !== parsed.durationMinutes ||
              (member.encryptionMode || 'plaintext') !== encryptionMode ||
              (queue.encryptionMode || 'plaintext') !== encryptionMode || queue.leaseExpiresAtMs <= time) {
            ctx.remove(snapshot.ref);
            if (member?.status === 'queued' && member.requestId === queue.requestId && queue.leaseExpiresAtMs <= time) {
              await refundTime(ctx, queue.uid, queue.requestId);
              putMember(ctx, { ...member, status: 'expired' });
            }
            continue;
          }
          if (blocked.has(queue.uid)) continue;
          const lifecycle = (await tx.get(db.doc(`user_account_lifecycle/${queue.uid}`))).data();
          if (!accountAllowed(lifecycle)) {
            ctx.remove(snapshot.ref); await refundTime(ctx, queue.uid, queue.requestId);
            putMember(ctx, { ...member, status: 'cancelled' }); continue;
          }
          if (encryptionMode === 'e2ee-v1' && !await requireE2eeReady(tx, queue.uid, time)) {
            ctx.remove(snapshot.ref); await refundTime(ctx, queue.uid, queue.requestId);
            putMember(ctx, { ...member, status: 'cancelled' }); continue;
          }
          if (member.baseIsFree !== true) {
            const reservation = (await tx.get(reservationRef(queue.uid, queue.requestId))).data();
            if (reservation?.status !== 'reserved' || reservation.reservedMinutes !== parsed.durationMinutes)
              fail('failed-precondition', 'invalid-time-reservation');
          }
          eligible.push(member);
          if (!ownEmotions || eligible.length >= EMOTION_CANDIDATES) break;
        }
        candidate = eligible[0] ?? null;
        if (ownEmotions && eligible.length > 1) {
          const records = await Promise.all(eligible.map(member => tx.get(db.doc(`user_emotions/${member.uid}`))));
          let best = -1;
          for (const [index, member] of eligible.entries()) {
            const theirs = preferredEmotions(records[index].data());
            const shared = theirs ? [...theirs].filter(value => ownEmotions.has(value)).length : 0;
            if (shared > best) { best = shared; candidate = member; }
          }
        }
        if (own?.status === 'queued') await refundTime(ctx, uid, own.requestId);
        // Updating the shared pool serializes two arrivals that initially see an empty queue.
        ctx.put(poolRef, { schemaVersion: 2, revision: (pool?.revision || 0) + 1, updatedAtMs: time });
        if (own?.status === 'queued') ctx.remove(queuedRef(own));
        if (candidate) {
          // Product rooms get room-scoped pseudonyms: browsers never see the partner's account.
          const privacy = product ? { privacy: PRIVACY, aliases: newAliases([candidate.uid, uid]) } : {};
          const room = { schemaVersion: 2, participants: [candidate.uid, uid], mode: 'anonymous', encryptionMode,
            status: 'active', billingMode: 'free_base_v2', durationMinutes: parsed.durationMinutes, startedAtMs: time,
            endsAtMs: time + parsed.durationMinutes * 60000, createdAtMs: time,
            messageCount: 0, textMessageSenders: [], ...scopeFields, ...privacy };
          const self = { uid, schemaVersion: 2, status: 'active', requestId: parsed.requestId, encryptionMode,
            baseIsFree: true, durationMinutes: parsed.durationMinutes, roomId, joinedAtMs: time, ...scopeFields };
          await refundTime(ctx, candidate.uid, candidate.requestId);
          ctx.remove(queuedRef(candidate));
          putMember(ctx, self);
          putMember(ctx, { ...candidate, baseIsFree: true, status: 'active', roomId, joinedAtMs: time, leaseExpiresAtMs: null });
          ctx.put(roomRef(roomId), room);
          if (scope) ctx.put(scope.ref, { ...scope.record, roomId });
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/session_started`), {
            schemaVersion: 2, type: 'session_started', roomId, createdAtMs: time,
            ...(isPrivate(room) ? {} : { participants: room.participants }),
          });
          return response(self, room, time);
        }
        const self = { uid, schemaVersion: 2, status: 'queued', baseIsFree: true, requestId: parsed.requestId, encryptionMode,
          durationMinutes: parsed.durationMinutes, roomId: null, ...scopeFields,
          queuedAtMs: own?.status === 'queued' && own.leaseExpiresAtMs > time ? own.queuedAtMs : time,
          leaseExpiresAtMs: time + QUEUE_LEASE_MS };
        putMember(ctx, self); ctx.put(queuedRef(self), self);
        return response(self, null, time);
      }, true);
    },

    matchE2ee(uid, input) { return this.match(uid, input, E2EE_MATCH_AUTH); },
    matchStructuralWeb(uid, input) { return this.match(uid, input, STRUCTURAL_WEB); },
    resumeStructuralWeb(uid) { return this.resume(uid, STRUCTURAL_WEB); },
    cancelStructuralWeb(uid, input) { return this.cancel(uid, input, STRUCTURAL_WEB); },
    endStructuralWeb(uid, input) { return this.end(uid, input, STRUCTURAL_WEB); },

    async resume(uid, internalToken) {
      return command(uid, async ctx => {
        const scope = await structuralScope(ctx, uid, internalToken);
        const member = (await ctx.tx.get(memberRef(uid))).data();
        if (scope && (!member || (member.structuralScope !== scope.scopeId && terminal(member)))) return response(null, null, ctx.time);
        if(product&&terminal(member)&&member.productEncrypted!==true)return response(null,null,ctx.time);
        sameProductLane(member,product);
        if (member) sameStructuralScope(member, scope);
        if (member?.status === 'queued' && member.leaseExpiresAtMs <= ctx.time) {
          const expired = { ...member, status: 'expired' };
          await refundTime(ctx, uid, member.requestId);
          ctx.remove(queuedRef(member)); putMember(ctx, expired);
          return response(expired, null, ctx.time);
        }
        if (!member?.roomId) return response(member, null, ctx.time);
        const room = (await ctx.tx.get(roomRef(member.roomId))).data();
        if (!room && member.status === 'ended') {
          const archived = { ...member, roomId: null };
          putMember(ctx, archived);
          return response(archived, null, ctx.time);
        }
        requireParticipant(room, uid);
        sameStructuralScope(room, scope);
        sameProductLane(room,product);
        const ended = room.status === 'ended' ? room : room.endsAtMs <= ctx.time ? await closeRoom(ctx, member.roomId, room, 'expired') : null;
        if (!ended && room.status === 'active') await awardActiveStreak(ctx, room);
        if (room.status === 'ended' && member.status === 'active') putMember(ctx, { ...member, status: 'ended', endedAtMs: room.endedAtMs, endReason: room.endReason });
        return response(ended ? { ...member, status: 'ended' } : member, ended || room, ctx.time);
      });
    },

    async cancel(uid, input, internalToken) {
      const requestId = requireId(input?.requestId);
      return command(uid, async ctx => {
        const scope = await structuralScope(ctx, uid, internalToken);
        const member = (await ctx.tx.get(memberRef(uid))).data();
        const receipt = (await ctx.tx.get(requestRef(uid, requestId))).data();
        if (product && (!member || (terminal(member) && member.productEncrypted!==true)))
          return response(null,null,ctx.time);
        sameProductLane(member,product);
        sameProductLane(receipt,product);
        if (scope && (!member || member.requestId !== requestId)) fail('failed-precondition', 'session-not-current');
        if (member) sameStructuralScope(member, scope);
        if (receipt) sameStructuralScope(receipt, scope);
        if (member && member.requestId !== requestId) {
          const room = member.roomId ? (await ctx.tx.get(roomRef(member.roomId))).data() : null;
          if (room) {requireParticipant(room,uid);sameProductLane(room,product);}
          if (!terminal(receipt)) ctx.put(requestRef(uid, requestId), {
            schemaVersion: 2, uid, requestId, status: 'cancelled', roomId: null,
            durationMinutes: receipt?.durationMinutes || null, updatedAtMs: ctx.time,
            ...(product?{productEncrypted:true,encryptionMode:'e2ee-v1'}:{}),
          });
          return response(member, room, ctx.time);
        }
        if (terminal(receipt)) return response(member || receipt, null, ctx.time);
        if (member?.status === 'active') {
          const room = (await ctx.tx.get(roomRef(member.roomId))).data(); requireParticipant(room, uid);
          sameProductLane(room,product);
          const ended = await closeRoom(ctx, member.roomId, room, 'cancelled', uid);
          return response({ ...member, status: 'ended' }, ended, ctx.time);
        }
        if (member?.status === 'queued') {
          await refundTime(ctx, uid, member.requestId);
          ctx.remove(queuedRef(member));
        }
        const cancelled = { ...member, uid, schemaVersion: 2, status: 'cancelled', requestId, roomId: null };
        putMember(ctx, cancelled); return response(cancelled, null, ctx.time);
      });
    },

    async send(uid, input) {
      const parsed = textCommand(input);
      return command(uid, async ctx => {
        let room = (await ctx.tx.get(roomRef(parsed.roomId))).data(); requireParticipant(room, uid);
        if (room.encryptionMode === 'e2ee-v1') fail('failed-precondition', 'plaintext-disabled-in-e2ee-room');
        const target = messageRef(parsed.roomId, uid, parsed.messageId);
        const sendReceipt = sendReceiptRef(parsed.roomId, uid, parsed.messageId);
        const [existingSnapshot, sendSnapshot] = await Promise.all([ctx.tx.get(target), ctx.tx.get(sendReceipt)]);
        const existing = existingSnapshot.data(), originalSend = sendSnapshot.data();
        if (existing) {
          if (existing.senderId !== uid || existing.kind !== 'text' ||
              (originalSend ? originalSend.actorUid !== uid || originalSend.originalTextDigest !== digest(parsed.text)
                : existing.text !== parsed.text))
            fail('already-exists', 'message-id-reused');
          return { accepted: true, duplicate: true, message: existing, serverNowMs: ctx.time };
        }
        if (room.status !== 'active') return { accepted: false, reason: 'session-ended', room: projectRoom(room, parsed.roomId, uid), serverNowMs: ctx.time };
        if (room.endsAtMs <= ctx.time) {
          room = await closeRoom(ctx, parsed.roomId, room, 'expired');
          return { accepted: false, reason: 'session-ended', room: projectRoom(room, parsed.roomId, uid), serverNowMs: ctx.time };
        }
        const partner = room.participants.find(value => value !== uid);
        const partnerLifecycle = (await ctx.tx.get(db.doc(`user_account_lifecycle/${partner}`))).data();
        const blocked = await blockSet(ctx.tx, uid);
        if (!accountAllowed(partnerLifecycle) || blocked.has(partner)) {
          room = await closeRoom(ctx, parsed.roomId, room, blocked.has(partner) ? 'blocked' : 'account-inactive');
          return { accepted: false, reason: 'session-ended', room: projectRoom(room, parsed.roomId, uid), serverNowMs: ctx.time };
        }
        const member = (await ctx.tx.get(memberRef(uid))).data();
        if (member?.roomId !== parsed.roomId || member.status !== 'active') fail('failed-precondition', 'session-not-current');
        const windowStart = member.messageWindowStartedAtMs;
        const inWindow = Number.isFinite(windowStart) && ctx.time >= windowStart && ctx.time - windowStart < 60000;
        const count = inWindow ? member.messageWindowCount || 0 : 0;
        if (count >= MAX_MESSAGES_PER_MINUTE) fail('resource-exhausted', 'message-rate-limit');
        const message = { schemaVersion: 2, messageId: target.id, clientMessageId: parsed.messageId,
          roomId: parsed.roomId, senderId: uid, kind: 'text', text: parsed.text,
          revision: 1, createdAtMs: ctx.time };
        ctx.put(target, message);
        ctx.put(sendReceipt, { schemaVersion: 1, actorUid: uid, roomId: parsed.roomId,
          messageId: target.id, action: 'send', originalTextDigest: digest(parsed.text), createdAtMs: ctx.time });
        ctx.put(db.doc(`${ROOMS}/${parsed.roomId}/events/message_${target.id}`), {
          schemaVersion: 2, type: 'message_confirmed', roomId: parsed.roomId,
          actorUid: uid, messageId: target.id, revision: 1, createdAtMs: ctx.time,
        });
        ctx.put(memberRef(uid), { ...member, messageWindowStartedAtMs: inWindow ? member.messageWindowStartedAtMs : ctx.time, messageWindowCount: count + 1 });
        ctx.put(roomRef(parsed.roomId), { ...room, messageCount: (room.messageCount || 0) + 1,
          textMessageSenders: [...new Set([...(room.textMessageSenders || []), uid])],
          contentRevision: (room.contentRevision || 0) + 1, lastMessageAtMs: ctx.time });
        return { accepted: true, duplicate: false, message, serverNowMs: ctx.time };
      });
    },

    editMessage(uid, input) { return mutateMessage(uid, input, 'edit'); },
    deleteMessage(uid, input) { return mutateMessage(uid, input, 'delete'); },

    async end(uid, input, internalToken) {
      const roomId = requireId(input?.roomId);
      return command(uid, async ctx => {
        const scope = await structuralScope(ctx, uid, internalToken);
        const room = (await ctx.tx.get(roomRef(roomId))).data(); requireParticipant(room, uid);
        sameStructuralScope(room, scope);
        sameProductLane(room,product);
        const ended = await closeRoom(ctx, roomId, room, room.endsAtMs <= ctx.time ? 'expired' : 'left', uid);
        return { status: 'ended', room: projectRoom(ended, roomId, uid), serverNowMs: ctx.time };
      });
    },

    async extend(uid, input) {
      const roomId = requireId(input?.roomId), offerId = requireId(input?.offerId);
      const action = input?.action;
      if (!['offer', 'accept', 'decline', 'cancel'].includes(action))
        fail('invalid-argument', 'invalid-extension-action');
      if (action === 'offer' && (!Number.isSafeInteger(input.minutes) || input.minutes < 1))
        fail('invalid-argument', 'invalid-extension-minutes');
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data(); requireParticipant(room, uid);
        sameProductLane(room,product);
        const member = (await ctx.tx.get(memberRef(uid))).data();
        const ref = extensionRef(roomId, offerId);
        const previous = (await ctx.tx.get(ref)).data();
        if (previous && action !== 'offer' &&
            (action === 'cancel' ? uid !== previous.initiatorUid : uid === previous.initiatorUid))
          fail('permission-denied', 'wrong-extension-participant');
        if (previous) {
          if (action === 'offer' && previous.initiatorUid === uid && previous.minutes === input.minutes)
            return { offer: mapOffer(previous, viewerMapper(room, uid)), duplicate: true, room: projectRoom(room, roomId, uid), serverNowMs: ctx.time };
          if (action !== 'offer' && (previous.status === ({ accept: 'accepted', decline: 'declined', cancel: 'cancelled' })[action] ||
              action === 'accept' && previous.status === 'settled'))
            return { offer: mapOffer(previous, viewerMapper(room, uid)), duplicate: true, room: projectRoom(room, roomId, uid), serverNowMs: ctx.time };
        }
        if (room.status !== 'active' || room.endsAtMs <= ctx.time || member?.roomId !== roomId || member.status !== 'active')
          fail('failed-precondition', 'session-not-active');
        const unavailable = await stopIfPartnerUnavailable(ctx, roomId, room, uid);
        if (unavailable) return unavailable;
        const active = room.extensionOffer;
        if (action === 'offer') {
          if (previous) fail('already-exists', 'offer-id-reused');
          if (active?.status === 'offered' && active.expiresAtMs > ctx.time)
            fail('failed-precondition', 'extension-already-offered');
          const wallet = await readWallet(ctx, uid);
          if (wallet.availableMinutes < input.minutes) fail('failed-precondition', 'insufficient-time-bank');
          if (!Number.isSafeInteger(room.endsAtMs + input.minutes * 60000))
            fail('invalid-argument', 'invalid-extension-minutes');
          const offer = { schemaVersion: 1, roomId, offerId, initiatorUid: uid,
            minutes: input.minutes, status: 'offered', createdAtMs: ctx.time,
            expiresAtMs: Math.min(room.endsAtMs, ctx.time + 120000) };
          if (active?.status === 'offered') {
            const staleRef = extensionRef(roomId, active.offerId);
            const stale = (await ctx.tx.get(staleRef)).data();
            if (stale?.status === 'offered') ctx.put(staleRef, { ...stale, status: 'expired', resolvedAtMs: ctx.time });
          }
          ctx.put(ref, offer);
          ctx.put(roomRef(roomId), { ...room, extensionOffer: offer });
          return { offer: mapOffer(offer, viewerMapper(room, uid)), duplicate: false, room: projectRoom(room, roomId, uid), serverNowMs: ctx.time };
        }
        if (!previous || previous.status !== 'offered' || active?.offerId !== offerId)
          fail('failed-precondition', 'extension-not-pending');
        if (previous.expiresAtMs <= ctx.time) fail('failed-precondition', 'extension-expired');
        if (action === 'accept') {
          const wallet = await readWallet(ctx, previous.initiatorUid);
          if (wallet.availableMinutes < previous.minutes) fail('failed-precondition', 'insufficient-time-bank');
          if (!Number.isSafeInteger(wallet.spentMinutes + previous.minutes))
            fail('failed-precondition', 'invalid-time-bank');
          if ((room.extensionCharges || []).length >= 100) fail('resource-exhausted', 'extension-limit');
          const endsAtMs = room.endsAtMs + previous.minutes * 60000;
          if (!Number.isSafeInteger(endsAtMs)) fail('failed-precondition', 'extension-overflow');
          ctx.put(walletRef(previous.initiatorUid), { ...wallet,
            availableMinutes: wallet.availableMinutes - previous.minutes,
            spentMinutes: wallet.spentMinutes + previous.minutes, updatedAtMs: ctx.time });
          const accepted = { ...previous, status: 'accepted', acceptedBy: uid,
            resolvedAtMs: ctx.time, endsAtMs };
          ctx.put(ref, accepted);
          ctx.put(roomRef(roomId), { ...room, endsAtMs,
            extensionOffer: accepted,
            extensionCharges: [...(room.extensionCharges || []),
              { offerId, initiatorUid: previous.initiatorUid, minutes: previous.minutes }],
            extensionsUsedMinutes: (room.extensionsUsedMinutes || 0) + previous.minutes });
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/time_extension_${offerId}`), {
            schemaVersion: 1, type: 'time_extension_accepted', roomId, offerId,
            actorUid: uid, initiatorUid: previous.initiatorUid,
            minutes: previous.minutes, createdAtMs: ctx.time,
          });
          return { offer: mapOffer(accepted, viewerMapper(room, uid)), duplicate: false, endsAtMs, serverNowMs: ctx.time };
        }
        const resolved = { ...previous, status: action === 'decline' ? 'declined' : 'cancelled',
          resolvedAtMs: ctx.time, resolvedBy: uid };
        ctx.put(ref, resolved);
        ctx.put(roomRef(roomId), { ...room, extensionOffer: resolved });
        return { offer: mapOffer(resolved, viewerMapper(room, uid)), duplicate: false, room: projectRoom(room, roomId, uid), serverNowMs: ctx.time };
      });
    },

    async moderate(uid, input) {
      const roomId = requireId(input?.roomId), operationId = requireId(input?.operationId);
      if (!['block', 'report'].includes(input.action)) fail('invalid-argument', 'invalid-moderation-action');
      if (input.action === 'report' && !['limbaj', 'spam', 'inadecvat'].includes(input.reason)) fail('invalid-argument', 'invalid-report-reason');
      const reason = input.action === 'report' ? input.reason : null;
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data(); requireParticipant(room, uid);
        sameProductLane(room,product);
        const target = room.participants.find(value => value !== uid);
        const receipt = db.doc(`${ROOMS}/${roomId}/moderation/${digest(uid)}_${operationId}`);
        const previous = (await ctx.tx.get(receipt)).data();
        if (previous) {
          if (previous.action !== input.action || previous.reason !== reason) fail('already-exists', 'operation-id-reused');
          return { recorded: true, duplicate: true, status: 'ended' };
        }
        const ended = await closeRoom(ctx, roomId, room, input.action === 'block' ? 'blocked' : 'reported', uid);
        // A block made in an anonymous chat is stored where the blocker cannot read the partner's account.
        if (input.action === 'block') ctx.put(db.doc(`${room.productEncrypted === true ? 'conversation_blocks' : 'user_blocks'}/${digest(`${uid}:${target}`)}`), {
          blockerId: uid, blockedId: target, roomId, blockedAt: ctx.time, blockedAtMs: ctx.time, source: 'conversation-v2',
        });
        else ctx.put(db.doc(`${REPORTS}/${digest(`${uid}:${roomId}:${operationId}`)}`), {
          schemaVersion: 2, uid, reportedUid: target, roomId, reason: input.reason,
          createdAtMs: ctx.time, status: 'pending',
        });
        ctx.put(receipt, { actorUid: uid, action: input.action, reason, createdAtMs: ctx.time });
        return { recorded: true, duplicate: false, status: 'ended', room: projectRoom(ended, roomId, uid) };
      });
    },

    async restrictAccount(uid) {
      // Administrative lifecycle path, callable authentication is intentionally not used here.
      requireUid(uid);
      return db.runTransaction(async tx => {
        const member = (await tx.get(memberRef(uid))).data();
        const writes = [], set = (ref, value) => writes.push(() => tx.set(ref, value));
        const ctx = { tx, time: now(), put: (ref, value) => { set(ref, value); if (isRoomRef(ref)) putRoomViews(set, db, ref.id, value); } };
        let closedCount = 0;
        if (member?.roomId) {
          const room = (await tx.get(roomRef(member.roomId))).data();
          if (room?.status === 'active' && room.participants.includes(uid)) {
            await closeRoom(ctx, member.roomId, room, 'account-inactive', uid);
            closedCount = 1;
          }
        } else if (member?.status === 'queued') {
          await refundTime(ctx, uid, member.requestId);
          writes.push(() => tx.delete(queuedRef(member)));
          putMember(ctx, { ...member, status: 'cancelled' });
        }
        for (const write of writes) write();
        return closedCount;
      });
    },
  };
}

module.exports = { createConversationService, MEMBERS, ROOMS, POOLS, REPORTS };
