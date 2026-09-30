"use strict";

const crypto = require("node:crypto");

const MAX_RECOVERY_CONTACTS = 3;
const REQUIRED_RECOVERY_APPROVALS = 2;
const RECOVERY_CONTACT_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const RECOVERY_CONTACT_REQUEST_TTL_MS = 24 * 60 * 60 * 1000;

const RECOVERY_CONTACT_STATUSES = Object.freeze({
  INVITED: "invited",
  ACTIVE: "active",
  DECLINED: "declined",
  REMOVED: "removed",
});

const RECOVERY_CONTACT_DECISIONS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
});

function normalizeUid(value) {
  const uid = String(value || "").trim();
  return /^[A-Za-z0-9_-]{8,128}$/.test(uid) ? uid : "";
}

function normalizeUsername(value) {
  const username = String(value || "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();

  return /^[a-z0-9._]{3,30}$/.test(username) ? username : "";
}

function createUsernameBase(value) {
  const username = String(value || "")
    .trim()
    .replace(/^@+/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9._]+/g, ".")
    .replace(/[._]{2,}/g, ".")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 30)
    .replace(/[._]+$/g, "");

  return /^[a-z0-9._]{3,30}$/.test(username) ? username : "";
}

function isLegacyHashedProfileUsername(value) {
  const username = normalizeUsername(value);

  return Boolean(username) && (
    /^user\.[a-f0-9]{16}$/.test(username) ||
    /^[a-z0-9._]{1,21}\.[a-f0-9]{8}$/.test(username)
  );
}

function appendNumericUsernameSuffix(base, digits) {
  const suffix = String(digits || "").replace(/\D/g, "");
  const availableBaseLength = Math.max(3, 30 - suffix.length);
  const normalizedBase = base
    .slice(0, availableBaseLength)
    .replace(/[._]+$/g, "") || "user";

  return `${normalizedBase}${suffix}`;
}

function createProfileUsernameCandidates({
  displayName,
  email,
  preferredUsername,
  uid,
} = {}) {
  const normalizedUid = normalizeUid(uid);

  if (!normalizedUid) {
    return [];
  }

  const normalizedPreferred = normalizeUsername(preferredUsername);
  const preferred = isLegacyHashedProfileUsername(normalizedPreferred)
    ? ""
    : normalizedPreferred;
  const emailName = String(email || "").split("@")[0];
  const base = createUsernameBase(displayName) ||
    createUsernameBase(emailName) ||
    "vibelink.user";
  const digest = crypto
    .createHash("sha256")
    .update(`profile-username:${normalizedUid}`)
    .digest("hex");
  const numericDigest = BigInt(`0x${digest}`).toString(10);
  const numericSuffixes = [2, 4, 8, 14].map((length) =>
    numericDigest.slice(0, length).padEnd(length, "0"));
  const candidates = [
    preferred,
    base,
    ...numericSuffixes.map((suffix) =>
      appendNumericUsernameSuffix(base, suffix)),
    `user${numericDigest.slice(0, 20)}`,
  ];

  return Array.from(new Set(
    candidates
      .map(normalizeUsername)
      .filter(Boolean),
  ));
}

function normalizeEmail(value) {
  const email = String(value || "").trim().toLowerCase();

  if (email.length > 254) {
    return "";
  }

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

function normalizeRecoveryContactIdentifier(value) {
  const email = normalizeEmail(value);

  if (email) {
    return {
      type: "email",
      value: email,
    };
  }

  const username = normalizeUsername(value);

  return username
    ? {
      type: "username",
      value: username,
    }
    : null;
}

function createRecoveryContactId(ownerUid, contactUid) {
  const owner = normalizeUid(ownerUid);
  const contact = normalizeUid(contactUid);

  if (!owner || !contact || owner === contact) {
    return "";
  }

  return crypto
    .createHash("sha256")
    .update(`recovery-contact:${owner}:${contact}`)
    .digest("hex");
}

function isUsableRecoveryContact(data = {}, now = Date.now()) {
  const eligibleAt = typeof data.eligibleAt?.toMillis === "function"
    ? data.eligibleAt.toMillis()
    : Number(data.eligibleAt || 0);

  return data.status === RECOVERY_CONTACT_STATUSES.ACTIVE &&
    Boolean(normalizeUid(data.ownerUid)) &&
    Boolean(normalizeUid(data.contactUid)) &&
    eligibleAt > 0 &&
    eligibleAt <= now;
}

function summarizeRecoveryContactDecisions(decisions = {}, total = 0) {
  const normalizedTotal = Math.max(0, Math.min(
    MAX_RECOVERY_CONTACTS,
    Number.parseInt(total, 10) || 0,
  ));
  const values = Object.values(decisions || {}).map((value) => (
    String(value || "").toLowerCase()
  ));
  const approved = values.filter(
    (value) => value === RECOVERY_CONTACT_DECISIONS.APPROVED,
  ).length;
  const rejected = values.filter(
    (value) => value === RECOVERY_CONTACT_DECISIONS.REJECTED,
  ).length;
  const pending = Math.max(0, normalizedTotal - approved - rejected);
  const completed = approved >= REQUIRED_RECOVERY_APPROVALS;
  const impossible = !completed &&
    approved + pending < REQUIRED_RECOVERY_APPROVALS;

  return {
    approved,
    rejected,
    pending,
    total: normalizedTotal,
    required: REQUIRED_RECOVERY_APPROVALS,
    completed,
    impossible,
  };
}

function sanitizeContactProfile(uid, profile = {}) {
  const normalizedUid = normalizeUid(uid);
  const username = normalizeUsername(profile.username);
  const name = String(profile.name || profile.displayName || username || "VibeLink user")
    .trim()
    .slice(0, 100);
  const photoUrl = String(profile.photoUrl || profile.photoURL || "")
    .trim()
    .slice(0, 1000);

  return {
    uid: normalizedUid,
    name,
    username,
    photoUrl,
  };
}

module.exports = {
  MAX_RECOVERY_CONTACTS,
  REQUIRED_RECOVERY_APPROVALS,
  RECOVERY_CONTACT_COOLDOWN_MS,
  RECOVERY_CONTACT_DECISIONS,
  RECOVERY_CONTACT_REQUEST_TTL_MS,
  RECOVERY_CONTACT_STATUSES,
  createProfileUsernameCandidates,
  createRecoveryContactId,
  createUsernameBase,
  isLegacyHashedProfileUsername,
  isUsableRecoveryContact,
  normalizeEmail,
  normalizeRecoveryContactIdentifier,
  normalizeUid,
  normalizeUsername,
  sanitizeContactProfile,
  summarizeRecoveryContactDecisions,
};
