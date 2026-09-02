"use strict";

const crypto = require("node:crypto");

const ACCOUNT_RECOVERY_STATES = Object.freeze({
  RECOVERY_ENTRY: "recovery_entry",
  ACCOUNT_LOOKUP: "account_lookup",
  ACCOUNT_CONFIRMATION: "account_confirmation",
  RECOVERY_REASON: "recovery_reason",
  METHOD_SELECTION: "method_selection",
  CODE_VERIFICATION: "code_verification",
  TRY_ANOTHER_WAY: "try_another_way",
  IDENTITY_METHOD_SELECTION: "identity_method_selection",
  SECURE_CONTACT_EMAIL: "secure_contact_email",
  SELFIE_INFORMATION: "selfie_information",
  CAMERA_PERMISSION: "camera_permission",
  FACE_POSITIONING: "face_positioning",
  GUIDED_LIVENESS_CAPTURE: "guided_liveness_capture",
  VIDEO_SUBMISSION: "video_submission",
  REVIEW_PENDING: "review_pending",
  RECOVERY_APPROVED: "recovery_approved",
  NEW_PASSWORD: "new_password",
  CONTACT_INFORMATION_REVIEW: "contact_information_review",
  MFA_REVIEW: "mfa_review",
  SESSION_DEVICE_REVIEW: "session_device_review",
  RECOVERY_COMPLETED: "recovery_completed",
  RECOVERY_REJECTED_OR_ESCALATED: "recovery_rejected_or_escalated",
});

const ACCOUNT_RECOVERY_REASONS = new Set([
  "forgot_password",
  "lost_email_or_device",
  "lost_authenticator",
  "account_hacked",
  "account_information_changed",
  "unrecognized_activity",
]);

const IDENTITY_REQUIRED_RECOVERY_REASONS = new Set([
  "lost_authenticator",
  "account_information_changed",
]);

const DIRECT_RECOVERY_METHODS = new Set([
  "email",
  "recovery_code",
]);

const IDENTITY_ADAPTER_METHODS = new Set([
  "trusted_session",
  "recovery_contacts",
  "video_selfie",
  "identity_document",
  "manual_review",
]);

const STRONG_MFA_RESET_METHODS = new Set([
  "trusted_session",
  "recovery_contacts",
]);

const MFA_RESET_RECOVERY_REASONS = new Set([
  "lost_authenticator",
  "account_hacked",
  "account_information_changed",
]);

const PASSWORD_MIN_LENGTH = 10;
const PASSWORD_MAX_LENGTH = 128;

const RECOVERY_ADAPTER_KEYS = Object.freeze([
  "sms",
  "whatsapp",
  "trustedSession",
  "recoveryContacts",
  "videoSelfie",
  "identityDocument",
  "manualReview",
]);

function normalizeRecoveryIdentifier(value) {
  const identifier = String(value || "").trim();

  if (!identifier || identifier.length > 160) {
    return { type: "invalid", value: "" };
  }

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
    return {
      type: "email",
      value: identifier.toLowerCase(),
    };
  }

  const phone = identifier.replace(/[\s()-]/g, "");

  if (/^\+[1-9]\d{7,14}$/.test(phone)) {
    return { type: "phone", value: phone };
  }

  const username = identifier
    .replace(/^@/, "")
    .trim()
    .toLowerCase();

  if (/^[a-z0-9._]{3,30}$/.test(username)) {
    return { type: "username", value: username };
  }

  return { type: "invalid", value: "" };
}

function normalizeRecoveryReason(value) {
  const reason = String(value || "").trim().toLowerCase();

  if (reason === "lost_email_or_phone") {
    return "lost_email_or_device";
  }

  return ACCOUNT_RECOVERY_REASONS.has(reason)
    ? reason
    : "forgot_password";
}

function normalizeRecoveryCode(value) {
  return String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 16);
}

function normalizeEmailCode(value) {
  const code = String(value || "").replace(/\D/g, "").slice(0, 6);
  return /^\d{6}$/.test(code) ? code : "";
}

function createRecoveryCaseId() {
  return crypto.randomBytes(18).toString("base64url");
}

function createRecoverySecret() {
  return crypto.randomBytes(32).toString("base64url");
}

function createEmailCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

function createRecoveryCodes(count = 10) {
  return Array.from({ length: count }, () => {
    const raw = crypto.randomBytes(6).toString("hex").toUpperCase();
    return `VLNK-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  });
}

function createSecureDigest(secret, ...parts) {
  return crypto
    .createHmac("sha256", String(secret || ""))
    .update(parts.map((part) => String(part || "")).join(":"))
    .digest("hex");
}

function digestsEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ""), "hex");
  const rightBuffer = Buffer.from(String(right || ""), "hex");

  return leftBuffer.length > 0 &&
    leftBuffer.length === rightBuffer.length &&
    crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function maskEmailAddress(value) {
  const email = String(value || "").trim().toLowerCase();
  const separatorIndex = email.lastIndexOf("@");

  if (separatorIndex <= 0) {
    return "";
  }

  const localPart = email.slice(0, separatorIndex);
  const domain = email.slice(separatorIndex + 1);
  const first = localPart.charAt(0);
  const last = localPart.length > 2
    ? localPart.charAt(localPart.length - 1)
    : "";

  return `${first}${"•".repeat(Math.max(4, localPart.length - 2))}${last}@${domain}`;
}

function maskPhoneNumber(value) {
  const digits = String(value || "").replace(/\D/g, "");

  if (digits.length < 4) {
    return "";
  }

  return `•••• ${digits.slice(-3)}`;
}

function validateNewPassword(value) {
  const password = String(value || "");
  const errors = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push("length");
  }

  if (password.length > PASSWORD_MAX_LENGTH) {
    errors.push("maximum");
  }

  if (!/[a-z]/.test(password)) {
    errors.push("lowercase");
  }

  if (!/[A-Z]/.test(password)) {
    errors.push("uppercase");
  }

  if (!/\d/.test(password)) {
    errors.push("number");
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function normalizeRecoveryAdapterAvailability(value = {}) {
  return RECOVERY_ADAPTER_KEYS.reduce((availability, key) => {
    availability[key] = Boolean(value?.[key]);
    return availability;
  }, {});
}

function serializeRecoveryMethods({
  userRecord,
  recoveryCodesRemaining = 0,
  adapters = {},
}) {
  const methods = [];
  const availability = normalizeRecoveryAdapterAvailability(adapters);

  if (userRecord?.email && userRecord.emailVerified) {
    methods.push({
      id: "email",
      channel: "email",
      destination: maskEmailAddress(userRecord.email),
    });
  }

  if (recoveryCodesRemaining > 0) {
    methods.push({
      id: "recovery_code",
      channel: "offline",
      remaining: recoveryCodesRemaining,
    });
  }

  if (userRecord?.phoneNumber && availability.sms) {
    methods.push({
      id: "sms",
      channel: "sms",
      destination: maskPhoneNumber(userRecord.phoneNumber),
    });
  }

  if (userRecord?.phoneNumber && availability.whatsapp) {
    methods.push({
      id: "whatsapp",
      channel: "whatsapp",
      destination: maskPhoneNumber(userRecord.phoneNumber),
    });
  }

  return methods;
}

function serializeIdentityRecoveryMethods(adapters = {}) {
  const availability = normalizeRecoveryAdapterAvailability(adapters);

  return [
    ["trusted_session", "trustedSession"],
    ["recovery_contacts", "recoveryContacts"],
    ["video_selfie", "videoSelfie"],
    ["identity_document", "identityDocument"],
    ["manual_review", "manualReview"],
  ].map(([id, adapter]) => ({
    id,
    available: availability[adapter],
  }));
}

function filterRecoveryMethodsForReason(methods, reason) {
  const normalizedReason = normalizeRecoveryReason(reason);
  const availableMethods = Array.isArray(methods) ? methods : [];

  if (requiresIdentityVerificationForReason(normalizedReason)) {
    return [];
  }

  if (
    normalizedReason === "lost_email_or_device"
  ) {
    return availableMethods.filter((method) => method?.id !== "email");
  }

  return [...availableMethods];
}

function requiresIdentityVerificationForReason(reason) {
  return IDENTITY_REQUIRED_RECOVERY_REASONS.has(
    normalizeRecoveryReason(reason),
  );
}

function isDirectRecoveryMethod(value) {
  return DIRECT_RECOVERY_METHODS.has(String(value || ""));
}

function isIdentityAdapterMethod(value) {
  return IDENTITY_ADAPTER_METHODS.has(String(value || ""));
}

function shouldResetMfaAfterRecovery({ reason, selectedMethod } = {}) {
  return MFA_RESET_RECOVERY_REASONS.has(normalizeRecoveryReason(reason)) &&
    STRONG_MFA_RESET_METHODS.has(String(selectedMethod || "").trim());
}

module.exports = {
  ACCOUNT_RECOVERY_REASONS,
  ACCOUNT_RECOVERY_STATES,
  DIRECT_RECOVERY_METHODS,
  IDENTITY_REQUIRED_RECOVERY_REASONS,
  IDENTITY_ADAPTER_METHODS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  createEmailCode,
  createRecoveryCaseId,
  createRecoveryCodes,
  createRecoverySecret,
  createSecureDigest,
  digestsEqual,
  filterRecoveryMethodsForReason,
  isDirectRecoveryMethod,
  isIdentityAdapterMethod,
  maskEmailAddress,
  maskPhoneNumber,
  normalizeRecoveryAdapterAvailability,
  normalizeEmailCode,
  normalizeRecoveryCode,
  normalizeRecoveryIdentifier,
  normalizeRecoveryReason,
  requiresIdentityVerificationForReason,
  serializeIdentityRecoveryMethods,
  serializeRecoveryMethods,
  shouldResetMfaAfterRecovery,
  validateNewPassword,
};
