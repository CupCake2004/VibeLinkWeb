"use strict";

const crypto = require("node:crypto");

const REMEMBERED_BROWSER_COOKIE_NAME = "__session";
const REMEMBERED_BROWSER_COOKIE_PREFIX = "vlrb1.";
const REMEMBERED_BROWSER_TTL_MS =
  30 * 24 * 60 * 60 * 1000;
const REMEMBERED_BROWSER_RATE_LIMIT_WINDOW_MS =
  60 * 1000;
const REMEMBERED_BROWSER_RATE_LIMIT_MAX_ATTEMPTS = 20;

const ALLOWED_ORIGINS = new Set([
  "https://vibelink3-888ba.web.app",
  "https://vibelink3-888ba.firebaseapp.com",
]);

function normalizeOrigin(value) {
  const raw = String(value || "").trim();

  if (!raw) {
    return "";
  }

  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

function isAllowedRememberedBrowserOrigin(value) {
  return ALLOWED_ORIGINS.has(normalizeOrigin(value));
}

function normalizeEmail(value) {
  const email = String(value || "")
    .trim()
    .toLowerCase();

  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return "";
  }

  return email;
}

function createRememberedBrowserToken() {
  return `${REMEMBERED_BROWSER_COOKIE_PREFIX}${crypto
    .randomBytes(32)
    .toString("base64url")}`;
}

function normalizeRememberedBrowserToken(value) {
  const token = String(value || "").trim();

  return /^vlrb1\.[A-Za-z0-9_-]{43}$/.test(token)
    ? token
    : "";
}

function hashRememberedBrowserToken(value, secret) {
  const token = normalizeRememberedBrowserToken(value);
  const key = String(secret || "").trim();

  if (!token || !key) {
    return "";
  }

  return crypto
    .createHmac("sha256", key)
    .update(token)
    .digest("hex");
}

function parseCookies(value) {
  return String(value || "")
    .split(";")
    .reduce((cookies, part) => {
      const separator = part.indexOf("=");

      if (separator <= 0) {
        return cookies;
      }

      const name = part.slice(0, separator).trim();
      const encodedValue = part.slice(separator + 1).trim();

      if (!name) {
        return cookies;
      }

      try {
        cookies[name] = decodeURIComponent(encodedValue);
      } catch {
        cookies[name] = encodedValue;
      }

      return cookies;
    }, {});
}

function readRememberedBrowserToken(cookieHeader) {
  const cookies = parseCookies(cookieHeader);

  return normalizeRememberedBrowserToken(
    cookies[REMEMBERED_BROWSER_COOKIE_NAME],
  );
}

function buildRememberedBrowserCookie(
  token,
  ttlMs = REMEMBERED_BROWSER_TTL_MS,
) {
  const normalizedToken =
    normalizeRememberedBrowserToken(token);

  if (!normalizedToken) {
    return "";
  }

  const maxAge = Math.max(
    1,
    Math.floor(Number(ttlMs || 0) / 1000),
  );

  return [
    `${REMEMBERED_BROWSER_COOKIE_NAME}=${encodeURIComponent(normalizedToken)}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "Secure",
    "SameSite=Strict",
  ].join("; ");
}

function timestampToMillis(value) {
  if (!value) {
    return 0;
  }

  if (typeof value.toMillis === "function") {
    return value.toMillis();
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime())
    ? 0
    : parsed.getTime();
}

function isRememberedBrowserAccountUsable(
  account = {},
  now = Date.now(),
) {
  return account.status === "active" &&
    !account.revokedAt &&
    timestampToMillis(account.expiresAt) > now;
}

function buildRememberedBrowserRateLimitId({
  networkHash,
  email,
  now = Date.now(),
}) {
  const normalizedNetwork = String(networkHash || "").trim();
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedNetwork || !normalizedEmail) {
    return "";
  }

  const bucket = Math.floor(
    now / REMEMBERED_BROWSER_RATE_LIMIT_WINDOW_MS,
  );

  return crypto
    .createHash("sha256")
    .update(`${normalizedNetwork}:${normalizedEmail}:${bucket}`)
    .digest("hex");
}

module.exports = {
  REMEMBERED_BROWSER_COOKIE_NAME,
  REMEMBERED_BROWSER_RATE_LIMIT_MAX_ATTEMPTS,
  REMEMBERED_BROWSER_RATE_LIMIT_WINDOW_MS,
  REMEMBERED_BROWSER_TTL_MS,
  buildRememberedBrowserCookie,
  buildRememberedBrowserRateLimitId,
  createRememberedBrowserToken,
  hashRememberedBrowserToken,
  isAllowedRememberedBrowserOrigin,
  isRememberedBrowserAccountUsable,
  normalizeEmail,
  normalizeOrigin,
  normalizeRememberedBrowserToken,
  parseCookies,
  readRememberedBrowserToken,
  timestampToMillis,
};
