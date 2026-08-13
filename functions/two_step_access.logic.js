"use strict";

const crypto = require("node:crypto");

const VERIFICATION_CODE_PATTERN = /^\d{6}$/;

function normalizeVerificationCode(value) {
  const code = String(value || "").replace(/\D/g, "").slice(0, 6);
  return VERIFICATION_CODE_PATTERN.test(code) ? code : "";
}

function createVerificationCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

function createChallengeId() {
  return crypto.randomBytes(18).toString("base64url");
}

function createOpaqueToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function createCodeDigest({ uid, challengeId, salt, code }) {
  return crypto
    .createHash("sha256")
    .update(`${uid}:${challengeId}:${salt}:${code}`)
    .digest("hex");
}

function createTokenDigest(token) {
  return crypto
    .createHash("sha256")
    .update(String(token || ""))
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
  const firstCharacter = localPart.charAt(0);
  const lastCharacter = localPart.length > 2
    ? localPart.charAt(localPart.length - 1)
    : "";
  const hiddenLength = Math.max(5, localPart.length - 2);

  return `${firstCharacter}${"*".repeat(hiddenLength)}${lastCharacter}@${domain}`;
}

function buildVerificationEmail({ code, language = "en", expiresMinutes = 10 }) {
  const isRomanian = String(language || "").toLowerCase().startsWith("ro");

  if (isRomanian) {
    return {
      subject: "Codul tău de confirmare VibeLink",
      text: [
        "Confirmă că ești tu înainte de a modifica autentificarea în doi pași.",
        "",
        `Cod de confirmare: ${code}`,
        `Codul expiră în ${expiresMinutes} minute.`,
        "",
        "Dacă nu ai solicitat acest cod, nu îl comunica nimănui.",
      ].join("\n"),
      html: `
        <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
          <h2 style="margin:0 0 12px">Confirmă că ești tu</h2>
          <p>Folosește codul de mai jos înainte de a modifica autentificarea în doi pași.</p>
          <p style="font-size:30px;font-weight:800;letter-spacing:8px;margin:24px 0">${code}</p>
          <p>Codul expiră în ${expiresMinutes} minute.</p>
          <p style="color:#6b7280">Dacă nu ai solicitat acest cod, nu îl comunica nimănui.</p>
        </div>
      `,
    };
  }

  return {
    subject: "Your VibeLink confirmation code",
    text: [
      "Confirm it is you before changing two-step verification.",
      "",
      `Confirmation code: ${code}`,
      `The code expires in ${expiresMinutes} minutes.`,
      "",
      "If you did not request this code, do not share it with anyone.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937">
        <h2 style="margin:0 0 12px">Confirm it is you</h2>
        <p>Use the code below before changing two-step verification.</p>
        <p style="font-size:30px;font-weight:800;letter-spacing:8px;margin:24px 0">${code}</p>
        <p>The code expires in ${expiresMinutes} minutes.</p>
        <p style="color:#6b7280">If you did not request this code, do not share it with anyone.</p>
      </div>
    `,
  };
}

module.exports = {
  buildVerificationEmail,
  createChallengeId,
  createCodeDigest,
  createOpaqueToken,
  createTokenDigest,
  createVerificationCode,
  digestsEqual,
  maskEmailAddress,
  normalizeVerificationCode,
};
