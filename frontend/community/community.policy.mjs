import { normalizeAdPreferences } from "../ads/adsense.policy.mjs";

export const COMMUNITY_LIMIT = 30;
export const COMMUNITY_AD_POSITION = 6;

export function timestampMillis(value) {
  const result = typeof value?.toMillis === "function" ? value.toMillis() : NaN;
  return Number.isFinite(result) && result >= 0 && result <= 8640000000000000 ? result : null;
}

// An unknown age is never inferred from an email, name, theme or device.
export function isAdult(dateOfBirth, now = new Date()) {
  if (typeof dateOfBirth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return false;
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1
      || date.getUTCDate() !== day) return false;
  let age = now.getUTCFullYear() - year;
  if (now.getUTCMonth() + 1 < month || (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)) age--;
  return age >= 18 && age <= 125;
}

export function communityPost(id, data) {
  if (!data || data.authorAccountDeactivated === true || data.deleted === true
      || data.visibility === "private" || data.visibility === "hidden") return null;
  const text = typeof data.text === "string" ? data.text.trim().slice(0, 500) : "";
  if (!text || typeof id !== "string" || !id) return null;
  const author = typeof data.authorName === "string" ? data.authorName.trim().slice(0, 48) : "";
  return Object.freeze({ id, text, author, anonymous: data.isAnonymous === true,
    timestamp: timestampMillis(data.timestamp) });
}

// Hash exactly what is displayed, not mutable counters. Reviews live in a separate,
// server-write-only collection; an author-controlled "approved" flag is not trusted.
export function reviewPayload(post) {
  return JSON.stringify([1, post.id, post.text, post.author, post.anonymous, post.timestamp]);
}

export async function contentHash(post, crypto = globalThis.crypto) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(reviewPayload(post)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function reviewCommunityPosts(posts, reviews, now = Date.now(), crypto = globalThis.crypto) {
  if (!posts.length) return false;
  const results = await Promise.all(posts.map(async (post) => {
    const review = reviews.get(post.id);
    if (review?.schemaVersion !== 1 || review.status !== "approved"
        || !(timestampMillis(review.validUntil) > now)
        || !/^[a-f0-9]{64}$/.test(review.contentHash || "")) return false;
    return review.contentHash === await contentHash(post, crypto);
  }));
  return results.every(Boolean);
}

export function communityAdContext(state, now = new Date()) {
  return {
    uid: state.user?.uid || null,
    isAnonymous: state.user?.isAnonymous,
    isAdult: state.profileReady && isAdult(state.profile?.dateOfBirth, now),
    accountActive: state.lifecycleReady && (!state.lifecycle
      || state.lifecycle.status === "active"),
    preferencesReady: state.preferencesReady,
    billingReady: state.billingReady === true,
    adFree: state.entitlement?.adFree === true && state.entitlement?.status === 'active' && state.entitlement?.periodEnd > now.getTime(),
    preferences: normalizeAdPreferences(state.preferences),
    surface: "content-feed",
    reviewedContent: state.contentReady && state.reviewedContent,
    postCount: state.posts.length,
  };
}
