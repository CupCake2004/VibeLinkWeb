"use strict";

const crypto = require("node:crypto");

const REMEMBERED_DEVICE_CREDENTIAL_TTL_MS =
  30 * 24 * 60 * 60 * 1000;
const REMEMBERED_DEVICE_CHALLENGE_TTL_MS =
  5 * 60 * 1000;
const REMEMBERED_DEVICE_RATE_LIMIT_WINDOW_MS =
  60 * 1000;
const REMEMBERED_DEVICE_RATE_LIMIT_MAX_ATTEMPTS = 20;
const REMEMBERED_DEVICE_MAX_CHALLENGE_ATTEMPTS = 5;

const ORIGIN_CONFIGURATIONS = Object.freeze({
  "https://vibelink3-888ba.web.app": Object.freeze({
    origin: "https://vibelink3-888ba.web.app",
    rpId: "vibelink3-888ba.web.app",
  }),
  "https://vibelink3-888ba.firebaseapp.com": Object.freeze({
    origin: "https://vibelink3-888ba.firebaseapp.com",
    rpId: "vibelink3-888ba.firebaseapp.com",
  }),
});

function normalizeOrigin(value) {
  const raw = String(value || "").trim();

  if (!raw) {
    return "";
  }

  try {
    const parsed = new URL(raw);
    return parsed.origin;
  } catch {
    return "";
  }
}

function resolveWebAuthnConfiguration(origin) {
  const normalized = normalizeOrigin(origin);
  return ORIGIN_CONFIGURATIONS[normalized] || null;
}

function createOpaqueId(byteLength = 24) {
  return crypto.randomBytes(byteLength).toString("base64url");
}

function hashCredentialId(value) {
  const credentialId = normalizeCredentialId(value);

  return credentialId
    ? crypto
      .createHash("sha256")
      .update(credentialId)
      .digest("hex")
    : "";
}

function normalizeCredentialId(value) {
  const credentialId = String(value || "").trim();

  return /^[A-Za-z0-9_-]{16,2048}$/.test(credentialId)
    ? credentialId
    : "";
}

function normalizeChallengeId(value) {
  const challengeId = String(value || "").trim();

  return /^[A-Za-z0-9_-]{20,100}$/.test(challengeId)
    ? challengeId
    : "";
}

function normalizeSessionId(value) {
  const sessionId = String(value || "").trim();

  return /^[A-Za-z0-9_-]{20,100}$/.test(sessionId)
    ? sessionId
    : "";
}

function normalizeTransports(value) {
  const allowed = new Set([
    "ble",
    "cable",
    "hybrid",
    "internal",
    "nfc",
    "smart-card",
    "usb",
  ]);

  return Array.from(new Set(
    (Array.isArray(value) ? value : [])
      .map((entry) => String(entry || "").trim())
      .filter((entry) => allowed.has(entry)),
  )).slice(0, 8);
}

function timestampToMillis(value) {
  if (!value) {
    return 0;
  }

  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
}

function isCredentialUsable(credential = {}, now = Date.now()) {
  return credential.status === "active" &&
    !credential.revokedAt &&
    timestampToMillis(credential.expiresAt) > now;
}

function isChallengeUsable(challenge = {}, options = {}) {
  const {
    now = Date.now(),
    expectedType = "",
    installationId = "",
    uid = "",
  } = options;

  if (
    challenge.usedAt ||
    challenge.verifyingAt ||
    timestampToMillis(challenge.expiresAt) <= now ||
    Number(challenge.attempts || 0) >=
      REMEMBERED_DEVICE_MAX_CHALLENGE_ATTEMPTS
  ) {
    return false;
  }

  if (expectedType && challenge.type !== expectedType) {
    return false;
  }

  if (installationId && challenge.installationId !== installationId) {
    return false;
  }

  if (uid && challenge.uid !== uid) {
    return false;
  }

  return true;
}

function hasRealSecondFactor(authToken = {}) {
  const firebaseClaims = authToken.firebase || {};

  return Boolean(
    firebaseClaims.sign_in_second_factor ||
    firebaseClaims.second_factor_identifier ||
    authToken.sign_in_second_factor,
  );
}

function createRateLimitBucket(now = Date.now()) {
  return Math.floor(now / REMEMBERED_DEVICE_RATE_LIMIT_WINDOW_MS);
}

function buildRateLimitDocumentId(networkHash, now = Date.now()) {
  const normalizedHash = String(networkHash || "").trim();

  if (!normalizedHash) {
    return "";
  }

  return crypto
    .createHash("sha256")
    .update(`${normalizedHash}:${createRateLimitBucket(now)}`)
    .digest("hex");
}

module.exports = {
  REMEMBERED_DEVICE_CHALLENGE_TTL_MS,
  REMEMBERED_DEVICE_CREDENTIAL_TTL_MS,
  REMEMBERED_DEVICE_MAX_CHALLENGE_ATTEMPTS,
  REMEMBERED_DEVICE_RATE_LIMIT_MAX_ATTEMPTS,
  REMEMBERED_DEVICE_RATE_LIMIT_WINDOW_MS,
  buildRateLimitDocumentId,
  createOpaqueId,
  createRateLimitBucket,
  hashCredentialId,
  hasRealSecondFactor,
  isChallengeUsable,
  isCredentialUsable,
  normalizeChallengeId,
  normalizeCredentialId,
  normalizeOrigin,
  normalizeSessionId,
  normalizeTransports,
  resolveWebAuthnConfiguration,
  timestampToMillis,
};
