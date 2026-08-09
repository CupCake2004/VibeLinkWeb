const crypto = require("node:crypto");

const SUPPORTED_FACTOR_IDS = new Set([
  "phone",
  "totp",
]);

function normalizeFactorId(value) {
  const factorId = String(value || "").trim().toLowerCase();
  return SUPPORTED_FACTOR_IDS.has(factorId) ? factorId : "unknown";
}

function maskPhoneNumber(value) {
  const phone = String(value || "").replace(/\s/g, "");

  if (!phone) {
    return "";
  }

  const visibleDigits = phone.slice(-3);
  const prefix = phone.startsWith("+") ? "+" : "";
  return `${prefix}${"\u2022".repeat(Math.max(4, phone.length - visibleDigits.length - prefix.length))}${visibleDigits}`;
}

function factorFingerprint(factor) {
  return crypto
    .createHash("sha256")
    .update(`${factor.factorId}:${factor.uid}`)
    .digest("hex");
}

function normalizeEnrollmentTime(value) {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeAdminFactors(userRecord) {
  const enrolledFactors = Array.isArray(
    userRecord?.multiFactor?.enrolledFactors,
  )
    ? userRecord.multiFactor.enrolledFactors
    : [];

  return enrolledFactors
    .map((factor) => {
      const factorId = normalizeFactorId(factor.factorId);

      return {
        uid: String(factor.uid || ""),
        factorId,
        type: factorId,
        displayName: String(factor.displayName || "").slice(0, 80),
        phoneNumber: factorId === "phone"
          ? maskPhoneNumber(factor.phoneNumber)
          : "",
        enrollmentTime: normalizeEnrollmentTime(factor.enrollmentTime),
      };
    })
    .filter((factor) => factor.uid && factor.factorId !== "unknown")
    .sort((left, right) => left.uid.localeCompare(right.uid));
}

function createStoredFactorSnapshot(factors) {
  return factors.map((factor) => ({
    fingerprint: factorFingerprint(factor),
    type: factor.type,
  }));
}

function normalizeStoredFactorSnapshot(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((factor) => ({
      fingerprint: String(factor?.fingerprint || ""),
      type: normalizeFactorId(factor?.type),
    }))
    .filter((factor) => factor.fingerprint && factor.type !== "unknown")
    .sort((left, right) => left.fingerprint.localeCompare(right.fingerprint));
}

function diffFactorSnapshots(previous, current) {
  const previousByFingerprint = new Map(
    normalizeStoredFactorSnapshot(previous).map((factor) => [
      factor.fingerprint,
      factor,
    ]),
  );
  const currentByFingerprint = new Map(
    normalizeStoredFactorSnapshot(current).map((factor) => [
      factor.fingerprint,
      factor,
    ]),
  );

  return {
    added: [...currentByFingerprint.values()].filter(
      (factor) => !previousByFingerprint.has(factor.fingerprint),
    ),
    removed: [...previousByFingerprint.values()].filter(
      (factor) => !currentByFingerprint.has(factor.fingerprint),
    ),
  };
}

function snapshotsEqual(previous, current) {
  const before = normalizeStoredFactorSnapshot(previous);
  const after = normalizeStoredFactorSnapshot(current);

  return before.length === after.length && before.every(
    (factor, index) => factor.fingerprint === after[index].fingerprint,
  );
}

module.exports = {
  createStoredFactorSnapshot,
  diffFactorSnapshots,
  maskPhoneNumber,
  normalizeAdminFactors,
  normalizeStoredFactorSnapshot,
  snapshotsEqual,
};
