import {
  app,
} from "./login/firebase-config.js";

import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const REGION = "us-central1";
const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;
const functions = getFunctions(app, REGION);
const ensureUsername = httpsCallable(functions, "ensureProfileUsername");
const pendingRequests = new Map();

export function normalizeProfileUsername(value) {
  const username = String(value || "")
    .trim()
    .replace(/^@/, "")
    .toLowerCase();

  return USERNAME_PATTERN.test(username) ? username : "";
}

function isLegacyHashedProfileUsername(value) {
  const username = normalizeProfileUsername(value);

  return Boolean(username) && (
    /^user\.[a-f0-9]{16}$/.test(username) ||
    /^[a-z0-9._]{1,21}\.[a-f0-9]{8}$/.test(username)
  );
}

export async function ensureCurrentProfileUsername(
  user,
  currentUsername = "",
) {
  if (!user?.uid || user.isAnonymous) {
    return "";
  }

  const normalizedCurrent = normalizeProfileUsername(currentUsername);
  const storedCurrent = String(currentUsername || "")
    .trim()
    .replace(/^@/, "");

  if (
    normalizedCurrent &&
    storedCurrent === normalizedCurrent &&
    !isLegacyHashedProfileUsername(normalizedCurrent)
  ) {
    return normalizedCurrent;
  }

  if (pendingRequests.has(user.uid)) {
    return pendingRequests.get(user.uid);
  }

  const request = ensureUsername()
    .then((result) => {
      const username = normalizeProfileUsername(result.data?.username);

      if (!username) {
        throw new Error("PROFILE_USERNAME_NOT_ASSIGNED");
      }

      return username;
    })
    .finally(() => {
      if (pendingRequests.get(user.uid) === request) {
        pendingRequests.delete(user.uid);
      }
    });

  pendingRequests.set(user.uid, request);
  return request;
}
