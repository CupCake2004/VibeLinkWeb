'use strict';

const INITIAL_MINUTES = 30;
const MINUTE_MS = 60000;
const STREAK_DWELL_MS = 5 * MINUTE_MS;

function initialWallet(uid, time) {
  return { schemaVersion: 2, uid, availableMinutes: INITIAL_MINUTES,
    reservedMinutes: 0, spentMinutes: 0, currentStreak: 0,
    lastStreakDay: null, legacyBaseRefundedMinutes: 0, updatedAtMs: time };
}

function validWallet(wallet, uid) {
  return [1, 2].includes(wallet?.schemaVersion) && wallet.uid === uid &&
    ['availableMinutes', 'reservedMinutes', 'spentMinutes', 'currentStreak'].every(key =>
      Number.isSafeInteger(wallet[key]) && wallet[key] >= 0) &&
    (wallet.lastStreakDay === null || /^\d{4}-\d{2}-\d{2}$/.test(wallet.lastStreakDay));
}

function migrateWallet(wallet, time) {
  if (wallet.schemaVersion === 2) return wallet;
  // V1 charged the free base duration. Refund that historic charge once;
  // outstanding V1 reservations are returned when their queue/room closes.
  return { ...wallet, schemaVersion: 2,
    availableMinutes: wallet.availableMinutes + wallet.spentMinutes,
    legacyBaseRefundedMinutes: wallet.spentMinutes, spentMinutes: 0, updatedAtMs: time };
}

function billedMinutes(startedAtMs, endedAtMs, durationMinutes) {
  return Math.min(durationMinutes, Math.max(1, Math.ceil((endedAtMs - startedAtMs) / MINUTE_MS)));
}

function qualifiesForStreak(room, time) {
  if (room.status !== 'active' && room.status !== 'ended') return false;
  if (time - room.startedAtMs >= STREAK_DWELL_MS) return true;
  return room.participants.every(uid => room.textMessageSenders?.includes(uid));
}

function awardStreak(wallet, time) {
  const day = new Date(time).toISOString().slice(0, 10);
  if (wallet.lastStreakDay === day) return wallet;
  const previousDay = new Date(time - 24 * 60 * MINUTE_MS).toISOString().slice(0, 10);
  return { ...wallet, currentStreak: wallet.lastStreakDay === previousDay ? wallet.currentStreak + 1 : 1,
    lastStreakDay: day, updatedAtMs: time };
}

module.exports = { INITIAL_MINUTES, initialWallet, validWallet, migrateWallet, billedMinutes, qualifiesForStreak, awardStreak };
