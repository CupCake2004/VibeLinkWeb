"use strict";

const MAX_QUERY_LENGTH = 40;
const MAX_PROFILE_NAME_LENGTH = 100;
const MAX_PROFILE_USERNAME_LENGTH = 30;
const MAX_PROFILE_PHOTO_URL_LENGTH = 1000;
const MAX_PREFIXES = 180;

function safeText(value, maximum) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim()
    .slice(0, maximum);
}

function normalizeSearchText(value) {
  return safeText(value, MAX_QUERY_LENGTH)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9._\-\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeProfileUsername(value) {
  const username = safeText(value, MAX_PROFILE_USERNAME_LENGTH)
    .replace(/^@+/, "")
    .toLowerCase();

  return /^[a-z0-9._]{3,30}$/.test(username) ? username : "";
}

function createSearchPrefixes(profile = {}) {
  const username = normalizeSearchText(profile.username);
  const displayName = normalizeSearchText(
    profile.name || profile.displayName,
  );
  const tokens = new Set([
    username,
    displayName,
    ...displayName.split(" "),
  ].filter((token) => token.length >= 2));
  const prefixes = new Set();

  tokens.forEach((token) => {
    if (prefixes.size >= MAX_PREFIXES) return;
    const maximum = Math.min(token.length, MAX_QUERY_LENGTH);
    for (let length = 2; length <= maximum; length += 1) {
      prefixes.add(token.slice(0, length));
      if (prefixes.size >= MAX_PREFIXES) return;
    }
  });

  return Array.from(prefixes).sort();
}

function isProfileSearchable(profile = {}) {
  const status = String(profile.accountStatus || "active").toLowerCase();
  return profile.isDeactivated !== true && ![
    "deactivated",
    "pending_deletion",
    "processing_deletion",
  ].includes(status);
}

function sanitizePublicProfile(uid, profile = {}) {
  const normalizedUid = safeText(uid, 128);
  const username = normalizeProfileUsername(profile.username);
  const name = safeText(
    profile.name || profile.displayName || username || "VibeLink user",
    MAX_PROFILE_NAME_LENGTH,
  );
  const photoUrl = safeText(
    profile.photoUrl || profile.photoURL,
    MAX_PROFILE_PHOTO_URL_LENGTH,
  );

  return {
    uid: normalizedUid,
    name,
    username,
    photoUrl,
  };
}

function scorePublicProfile(profile, query) {
  const normalizedQuery = normalizeSearchText(query);
  const username = normalizeSearchText(profile?.username);
  const name = normalizeSearchText(profile?.name);

  if (!normalizedQuery) return Number.POSITIVE_INFINITY;
  if (username === normalizedQuery) return 0;
  if (username.startsWith(normalizedQuery)) return 1;
  if (name === normalizedQuery) return 2;
  if (name.startsWith(normalizedQuery)) return 3;
  if (name.split(" ").some((token) => token.startsWith(normalizedQuery))) return 4;
  if (username.includes(normalizedQuery)) return 5;
  if (name.includes(normalizedQuery)) return 6;
  return Number.POSITIVE_INFINITY;
}

module.exports = {
  MAX_QUERY_LENGTH,
  createSearchPrefixes,
  isProfileSearchable,
  normalizeProfileUsername,
  normalizeSearchText,
  sanitizePublicProfile,
  scorePublicProfile,
};
