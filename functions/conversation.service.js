"use strict";

const crypto = require('node:crypto');
const { QUEUE_LEASE_MS, MAX_MESSAGES_PER_MINUTE, fail, requireUid, requireId,
  matchCommand, textCommand, accountAllowed, requireParticipant, projectRoom } = require('./conversation.logic');

const MEMBERS = 'conversation_memberships';
const ROOMS = 'conversation_sessions';
const POOLS = 'conversation_match_pools';
const REPORTS = 'conversation_reports';
const CANDIDATE_LIMIT = 30;
const { buildConversationOverview } = require('./conversation.analysis');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');

// The service is shared by Firebase callables and local transaction tests.
// Queue candidates, reservations, account restrictions and blocks are read in one transaction.
function createConversationService({ db, now = Date.now, newId = () => crypto.randomUUID() }) {
  const memberRef = uid => db.doc(`${MEMBERS}/${uid}`);
  const roomRef = roomId => db.doc(`${ROOMS}/${roomId}`);
  const queueRef = (duration, uid) => db.doc(`${POOLS}/${duration}/members/${uid}`);
  const requestRef = (uid, requestId) => db.doc(`${MEMBERS}/${uid}/requests/${requestId}`);
  const terminal = record => record && ['ended', 'cancelled', 'expired'].includes(record.status);
  function putMember(ctx, member) {
    ctx.put(memberRef(member.uid), member);
    ctx.put(requestRef(member.uid, member.requestId), {
      schemaVersion: 2, uid: member.uid, requestId: member.requestId, status: member.status,
      durationMinutes: member.durationMinutes || null, roomId: member.roomId || null, updatedAtMs: ctx.time,
    });
  }

  async function command(uid, action) {
    requireUid(uid);
    return db.runTransaction(async tx => {
      const lifecycle = await tx.get(db.doc(`user_account_lifecycle/${uid}`));
      if (!accountAllowed(lifecycle.data())) fail('failed-precondition', 'account-inactive');
      const writes = [];
      const put = (ref, value) => writes.push(() => tx.set(ref, value));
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
      leaseExpiresAtMs: member?.leaseExpiresAtMs || null, serverNowMs: time,
      room: projectRoom(room, member?.roomId) };
  }
  async function blockSet(tx, uid) {
    const [outgoing, incoming] = await Promise.all([
      tx.get(db.collection('user_blocks').where('blockerId', '==', uid)),
      tx.get(db.collection('user_blocks').where('blockedId', '==', uid)),
    ]);
    return new Set([...outgoing.docs.map(s => s.data().blockedId), ...incoming.docs.map(s => s.data().blockerId)]);
  }
  async function closeRoom(ctx, roomId, room, reason, actorUid = null) {
    if (room.status === 'ended') return room;
    const memberSnapshots = await Promise.all(room.participants.map(uid => ctx.tx.get(memberRef(uid))));
    const endedAtMs = Math.max(room.startedAtMs, Math.min(ctx.time, room.endsAtMs));
    const ended = { ...room, status: 'ended', endedAtMs, endReason: reason, endedBy: actorUid };
    ctx.put(roomRef(roomId), ended);
    ctx.put(db.doc(`${ROOMS}/${roomId}/events/session_ended`), {
      schemaVersion: 2, type: 'session_ended', roomId, participants: [...room.participants],
      startedAtMs: room.startedAtMs, endedAtMs, endReason: reason, actorUid,
    });
    for (const snapshot of memberSnapshots) {
      const member = snapshot.data();
      if (member?.roomId === roomId) putMember(ctx, { ...member, uid: snapshot.id, status: 'ended', endedAtMs, endReason: reason });
    }
    return ended;
  }

  return {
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
    async match(uid, input) {
      const parsed = matchCommand(input), roomId = requireId(newId());
      return command(uid, async ctx => {
        const { tx, time } = ctx;
        const own = (await tx.get(memberRef(uid))).data();
        const receipt = (await tx.get(requestRef(uid, parsed.requestId))).data();
        if (own?.status === 'active') {
          const room = (await tx.get(roomRef(own.roomId))).data();
          requireParticipant(room, uid);
          if (room.status === 'active' && room.endsAtMs > time) return response(own, room, time);
          const ended = await closeRoom(ctx, own.roomId, room, 'expired');
          if (room.status === 'ended') putMember(ctx, { ...own, status: 'ended', endedAtMs: room.endedAtMs, endReason: room.endReason });
          if (own.requestId === parsed.requestId) return response({ ...own, status: 'ended' }, ended, time);
        } else if (own?.requestId === parsed.requestId && own.status !== 'queued') {
          // A delayed retry after cancel/expiry must not re-enqueue the user.
          return response(own, null, time);
        }
        // The current membership is not an operation history. Keep terminal requests
        // separately so request A cannot resurrect after newer search B has finished.
        if (terminal(receipt)) return response(receipt, null, time);
        if (receipt && receipt.durationMinutes !== parsed.durationMinutes) fail('already-exists', 'request-id-reused');
        if (own?.status === 'queued' && own.requestId !== parsed.requestId && own.leaseExpiresAtMs > time) fail('failed-precondition', 'already-queued');
        if (own?.status === 'queued' && own.durationMinutes !== parsed.durationMinutes && own.leaseExpiresAtMs > time) fail('failed-precondition', 'already-queued');
        if (own?.status === 'queued' && own.leaseExpiresAtMs <= time && own.requestId === parsed.requestId) {
          ctx.remove(queueRef(own.durationMinutes, uid));
          const expired = { ...own, status: 'expired' };
          putMember(ctx, expired); return response(expired, null, time);
        }
        if (own?.status === 'queued' && own.leaseExpiresAtMs <= time) putMember(ctx, { ...own, status: 'expired' });
        const poolRef = db.doc(`${POOLS}/${parsed.durationMinutes}`);
        const pool = (await tx.get(poolRef)).data();
        const candidates = await tx.get(db.collection(`${POOLS}/${parsed.durationMinutes}/members`).orderBy('queuedAtMs').limit(CANDIDATE_LIMIT));
        const blocked = await blockSet(tx, uid);
        let candidate = null;
        for (const snapshot of candidates.docs) {
          const queue = snapshot.data();
          if (queue.uid === uid) continue;
          const member = (await tx.get(memberRef(queue.uid))).data();
          if (!member || member.status !== 'queued' || member.requestId !== queue.requestId || member.durationMinutes !== parsed.durationMinutes || queue.leaseExpiresAtMs <= time) {
            ctx.remove(snapshot.ref);
            if (member?.status === 'queued' && member.requestId === queue.requestId && queue.leaseExpiresAtMs <= time) putMember(ctx, { ...member, status: 'expired' });
            continue;
          }
          if (blocked.has(queue.uid)) continue;
          const lifecycle = (await tx.get(db.doc(`user_account_lifecycle/${queue.uid}`))).data();
          if (!accountAllowed(lifecycle)) { ctx.remove(snapshot.ref); putMember(ctx, { ...member, status: 'cancelled' }); continue; }
          candidate = member; break;
        }
        // Updating the shared pool serializes two arrivals that initially see an empty queue.
        ctx.put(poolRef, { schemaVersion: 2, revision: (pool?.revision || 0) + 1, updatedAtMs: time });
        if (own?.status === 'queued') ctx.remove(queueRef(own.durationMinutes, uid));
        if (candidate) {
          const room = { schemaVersion: 2, participants: [candidate.uid, uid], mode: 'anonymous',
            status: 'active', durationMinutes: parsed.durationMinutes, startedAtMs: time,
            endsAtMs: time + parsed.durationMinutes * 60000, createdAtMs: time, messageCount: 0 };
          const self = { uid, schemaVersion: 2, status: 'active', requestId: parsed.requestId,
            durationMinutes: parsed.durationMinutes, roomId, joinedAtMs: time };
          ctx.remove(queueRef(parsed.durationMinutes, candidate.uid));
          putMember(ctx, self);
          putMember(ctx, { ...candidate, status: 'active', roomId, joinedAtMs: time, leaseExpiresAtMs: null });
          ctx.put(roomRef(roomId), room);
          ctx.put(db.doc(`${ROOMS}/${roomId}/events/session_started`), {
            schemaVersion: 2, type: 'session_started', roomId, participants: room.participants, createdAtMs: time,
          });
          return response(self, room, time);
        }
        const self = { uid, schemaVersion: 2, status: 'queued', requestId: parsed.requestId,
          durationMinutes: parsed.durationMinutes, roomId: null,
          queuedAtMs: own?.status === 'queued' && own.leaseExpiresAtMs > time ? own.queuedAtMs : time,
          leaseExpiresAtMs: time + QUEUE_LEASE_MS };
        putMember(ctx, self); ctx.put(queueRef(parsed.durationMinutes, uid), self);
        return response(self, null, time);
      });
    },

    async resume(uid) {
      return command(uid, async ctx => {
        const member = (await ctx.tx.get(memberRef(uid))).data();
        if (member?.status === 'queued' && member.leaseExpiresAtMs <= ctx.time) {
          const expired = { ...member, status: 'expired' };
          ctx.remove(queueRef(member.durationMinutes, uid)); putMember(ctx, expired);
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
        const ended = room.status === 'ended' ? room : room.endsAtMs <= ctx.time ? await closeRoom(ctx, member.roomId, room, 'expired') : null;
        if (room.status === 'ended' && member.status === 'active') putMember(ctx, { ...member, status: 'ended', endedAtMs: room.endedAtMs, endReason: room.endReason });
        return response(ended ? { ...member, status: 'ended' } : member, ended || room, ctx.time);
      });
    },

    async cancel(uid, input) {
      const requestId = requireId(input?.requestId);
      return command(uid, async ctx => {
        const member = (await ctx.tx.get(memberRef(uid))).data();
        const receipt = (await ctx.tx.get(requestRef(uid, requestId))).data();
        if (member && member.requestId !== requestId) {
          const room = member.roomId ? (await ctx.tx.get(roomRef(member.roomId))).data() : null;
          if (room) requireParticipant(room, uid);
          if (!terminal(receipt)) ctx.put(requestRef(uid, requestId), {
            schemaVersion: 2, uid, requestId, status: 'cancelled', roomId: null,
            durationMinutes: receipt?.durationMinutes || null, updatedAtMs: ctx.time,
          });
          return response(member, room, ctx.time);
        }
        if (terminal(receipt)) return response(member || receipt, null, ctx.time);
        if (member?.status === 'active') {
          const room = (await ctx.tx.get(roomRef(member.roomId))).data(); requireParticipant(room, uid);
          const ended = await closeRoom(ctx, member.roomId, room, 'cancelled', uid);
          return response({ ...member, status: 'ended' }, ended, ctx.time);
        }
        if (member?.status === 'queued') ctx.remove(queueRef(member.durationMinutes, uid));
        const cancelled = { ...member, uid, schemaVersion: 2, status: 'cancelled', requestId, roomId: null };
        putMember(ctx, cancelled); return response(cancelled, null, ctx.time);
      });
    },

    async send(uid, input) {
      const parsed = textCommand(input);
      return command(uid, async ctx => {
        let room = (await ctx.tx.get(roomRef(parsed.roomId))).data(); requireParticipant(room, uid);
        const messageRef = db.doc(`${ROOMS}/${parsed.roomId}/messages/${digest(uid)}_${parsed.messageId}`);
        const existing = (await ctx.tx.get(messageRef)).data();
        if (existing) {
          if (existing.senderId !== uid || existing.text !== parsed.text || existing.kind !== 'text') fail('already-exists', 'message-id-reused');
          return { accepted: true, duplicate: true, message: existing, serverNowMs: ctx.time };
        }
        if (room.status !== 'active') return { accepted: false, reason: 'session-ended', room: projectRoom(room, parsed.roomId), serverNowMs: ctx.time };
        if (room.endsAtMs <= ctx.time) {
          room = await closeRoom(ctx, parsed.roomId, room, 'expired');
          return { accepted: false, reason: 'session-ended', room: projectRoom(room, parsed.roomId), serverNowMs: ctx.time };
        }
        const partner = room.participants.find(value => value !== uid);
        const partnerLifecycle = (await ctx.tx.get(db.doc(`user_account_lifecycle/${partner}`))).data();
        const blocked = await blockSet(ctx.tx, uid);
        if (!accountAllowed(partnerLifecycle) || blocked.has(partner)) {
          room = await closeRoom(ctx, parsed.roomId, room, blocked.has(partner) ? 'blocked' : 'account-inactive');
          return { accepted: false, reason: 'session-ended', room: projectRoom(room, parsed.roomId), serverNowMs: ctx.time };
        }
        const member = (await ctx.tx.get(memberRef(uid))).data();
        if (member?.roomId !== parsed.roomId || member.status !== 'active') fail('failed-precondition', 'session-not-current');
        const windowStart = member.messageWindowStartedAtMs;
        const inWindow = Number.isFinite(windowStart) && ctx.time >= windowStart && ctx.time - windowStart < 60000;
        const count = inWindow ? member.messageWindowCount || 0 : 0;
        if (count >= MAX_MESSAGES_PER_MINUTE) fail('resource-exhausted', 'message-rate-limit');
        const message = { schemaVersion: 2, messageId: messageRef.id, clientMessageId: parsed.messageId,
          roomId: parsed.roomId, senderId: uid, kind: 'text', text: parsed.text, createdAtMs: ctx.time };
        ctx.put(messageRef, message);
        ctx.put(db.doc(`${ROOMS}/${parsed.roomId}/events/message_${messageRef.id}`), {
          schemaVersion: 2, type: 'message_confirmed', roomId: parsed.roomId,
          actorUid: uid, messageId: messageRef.id, createdAtMs: ctx.time,
        });
        ctx.put(memberRef(uid), { ...member, messageWindowStartedAtMs: inWindow ? member.messageWindowStartedAtMs : ctx.time, messageWindowCount: count + 1 });
        ctx.put(roomRef(parsed.roomId), { ...room, messageCount: (room.messageCount || 0) + 1, lastMessageAtMs: ctx.time });
        return { accepted: true, duplicate: false, message, serverNowMs: ctx.time };
      });
    },

    async end(uid, input) {
      const roomId = requireId(input?.roomId);
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data(); requireParticipant(room, uid);
        const ended = await closeRoom(ctx, roomId, room, room.endsAtMs <= ctx.time ? 'expired' : 'left', uid);
        return { status: 'ended', room: projectRoom(ended, roomId), serverNowMs: ctx.time };
      });
    },

    async moderate(uid, input) {
      const roomId = requireId(input?.roomId), operationId = requireId(input?.operationId);
      if (!['block', 'report'].includes(input.action)) fail('invalid-argument', 'invalid-moderation-action');
      if (input.action === 'report' && !['limbaj', 'spam', 'inadecvat'].includes(input.reason)) fail('invalid-argument', 'invalid-report-reason');
      const reason = input.action === 'report' ? input.reason : null;
      return command(uid, async ctx => {
        const room = (await ctx.tx.get(roomRef(roomId))).data(); requireParticipant(room, uid);
        const target = room.participants.find(value => value !== uid);
        const receipt = db.doc(`${ROOMS}/${roomId}/moderation/${digest(uid)}_${operationId}`);
        const previous = (await ctx.tx.get(receipt)).data();
        if (previous) {
          if (previous.action !== input.action || previous.reason !== reason) fail('already-exists', 'operation-id-reused');
          return { recorded: true, duplicate: true, status: 'ended' };
        }
        const ended = await closeRoom(ctx, roomId, room, input.action === 'block' ? 'blocked' : 'reported', uid);
        if (input.action === 'block') ctx.put(db.doc(`user_blocks/${digest(`${uid}:${target}`)}`), {
          blockerId: uid, blockedId: target, roomId, blockedAt: ctx.time, blockedAtMs: ctx.time, source: 'conversation-v2',
        });
        else ctx.put(db.doc(`${REPORTS}/${digest(`${uid}:${roomId}:${operationId}`)}`), {
          schemaVersion: 2, uid, reportedUid: target, roomId, reason: input.reason,
          createdAtMs: ctx.time, status: 'pending',
        });
        ctx.put(receipt, { actorUid: uid, action: input.action, reason, createdAtMs: ctx.time });
        return { recorded: true, duplicate: false, status: 'ended', room: projectRoom(ended, roomId) };
      });
    },

    async restrictAccount(uid) {
      // Administrative lifecycle path, callable authentication is intentionally not used here.
      requireUid(uid);
      return db.runTransaction(async tx => {
        const member = (await tx.get(memberRef(uid))).data();
        const writes = [], ctx = { tx, time: now(), put: (ref, value) => writes.push(() => tx.set(ref, value)) };
        let closedCount = 0;
        if (member?.roomId) {
          const room = (await tx.get(roomRef(member.roomId))).data();
          if (room?.status === 'active' && room.participants.includes(uid)) {
            await closeRoom(ctx, member.roomId, room, 'account-inactive', uid);
            closedCount = 1;
          }
        } else if (member?.status === 'queued') {
          writes.push(() => tx.delete(queueRef(member.durationMinutes, uid)));
          putMember(ctx, { ...member, status: 'cancelled' });
        }
        for (const write of writes) write();
        return closedCount;
      });
    },
  };
}

module.exports = { createConversationService, MEMBERS, ROOMS, POOLS, REPORTS };
