import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";
import { ADSENSE_CONFIG } from "../../frontend/ads/adsense.config.mjs";
import { COMMUNITY_AD_POSITION, isAdult, communityPost, contentHash, reviewCommunityPosts,
  communityAdContext } from "../../frontend/community/community.policy.mjs";
import { mountCommunity } from "../../frontend/community/community.runtime.mjs";

const now = new Date("2026-08-31T12:00:00Z");
const timestamp = (ms) => ({ toMillis: () => ms });
const rawPost = (id = "post-one") => ({ id, data: { text: "An actual community entry.", authorName: "Member",
  isAnonymous: false, timestamp: timestamp(now.getTime() - 60000) } });
const config = { ...ADSENSE_CONFIG, siteApproved: true, privacyReviewed: true, consentMessagePublished: true };
const location = { hostname: "vibelink3-888ba.web.app", protocol: "https:", pathname: "/community/community.html" };
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

test("age calculation rejects unknown, malformed, future and minor dates, including birthday boundary", () => {
  for (const input of [null, undefined, "", "true", "2008-09-01", "2030-01-01", "2000-02-30", "1999-13-01", "01/01/1990"]) {
    assert.equal(isAdult(input, now), false, String(input));
  }
  assert.equal(isAdult("2008-08-31", now), true);
  assert.equal(isAdult("2008-08-30", now), true);
  assert.equal(isAdult("2000-02-29", now), true);
});

test("post model excludes hidden/deactivated content, bounds strings and contains no raw HTML/image payload", () => {
  const raw = rawPost();
  for (const change of [{ deleted: true }, { authorAccountDeactivated: true }, { visibility: "private" },
    { visibility: "hidden" }, { text: "  " }]) assert.equal(communityPost(raw.id, { ...raw.data, ...change }), null);
  const post = communityPost(raw.id, { ...raw.data, text: "x".repeat(800), authorPhoto: "https://example.test/tracker" });
  assert.equal(post.text.length, 500);
  assert.equal("authorPhoto" in post, false);
});

test("publisher review requires an unexpired server review of precisely the displayed content", async () => {
  const raw = rawPost(); const post = communityPost(raw.id, raw.data);
  const review = { schemaVersion: 1, status: "approved", contentHash: await contentHash(post, webcrypto),
    validUntil: timestamp(now.getTime() + 60000) };
  const reviews = new Map([[post.id, review]]);
  assert.equal(await reviewCommunityPosts([post], reviews, now.getTime(), webcrypto), true);
  assert.equal(await reviewCommunityPosts([], reviews, now.getTime(), webcrypto), false);
  assert.equal(await reviewCommunityPosts([post], new Map(), now.getTime(), webcrypto), false);
  assert.equal(await reviewCommunityPosts([{ ...post, text: "Changed" }], reviews, now.getTime(), webcrypto), false);
  assert.equal(await reviewCommunityPosts([{ ...post, author: "Changed author" }], reviews, now.getTime(), webcrypto), false);
  assert.equal(await reviewCommunityPosts([post], reviews, now.getTime() + 60000, webcrypto), false);
  for (const change of [{ status: "rejected" }, { schemaVersion: 0 }, { contentHash: "forged" }, { validUntil: null }]) {
    assert.equal(await reviewCommunityPosts([post], new Map([[post.id, { ...review, ...change }]]), now.getTime(), webcrypto), false);
  }
});

test("context requires separate server-ready profile, lifecycle, content and account preference", () => {
  const state = { user: { uid: "one", isAnonymous: false }, profile: { dateOfBirth: "1990-01-01" }, profileReady: true,
    lifecycle: null, lifecycleReady: true, preferences: { personalizationEnabled: true }, preferencesReady: true,
    posts: [1, 2, 3, 4, 5, 6], contentReady: true, reviewedContent: true };
  assert.equal(COMMUNITY_AD_POSITION, 6);
  assert.equal(communityAdContext(state, now).isAdult, true);
  assert.equal(communityAdContext({ ...state, profileReady: false }, now).isAdult, false);
  assert.equal(communityAdContext({ ...state, lifecycleReady: false }, now).accountActive, false);
  for (const status of ["deactivated", "pending_deletion", "processing_deletion", "unknown"]) {
    assert.equal(communityAdContext({ ...state, lifecycle: { status } }, now).accountActive, false);
  }
  assert.equal(communityAdContext({ ...state, contentReady: false }, now).reviewedContent, false);
  assert.equal(communityAdContext({ ...state, preferences: { personalizationEnabled: "true" } }, now).preferences.personalizationEnabled, false);
});

function fixture(options = {}) {
  let auth;
  let getContext;
  const docs = [], feeds = [], reviews = [], timers = new Map(), events = [];
  const backend = {
    auth(cb) { auth = cb; return () => events.push("stop-auth"); },
    document(name, uid, cb, error) { const item = { name, uid, cb, error }; docs.push(item); return () => { item.stopped = true; }; },
    posts(cb, error) { const item = { cb, error }; feeds.push(item); return () => { item.stopped = true; }; },
    reviews(ids, cb, error) { const item = { ids, cb, error }; reviews.push(item); return () => { item.stopped = true; }; },
  };
  const view = { renderPosts(posts) { events.push(["render", posts]); }, showState(state) { events.push(["state", state]); },
    clear() { events.push("clear"); } };
  const runtime = mountCommunity({ backend, view, location, config: options.config || config, now: () => now,
    reviewPosts: options.reviewPosts || (async () => true),
    createSlot(fn) { getContext = fn; return { refreshEligibility() { events.push(["eligibility", fn()]); }, destroy() { events.push("destroy-slot"); } }; },
    schedule(fn, ms) { const key = timers.size + 1; timers.set(key, { fn, ms }); return key; }, cancel(key) { timers.delete(key); },
  });
  return { runtime, docs, feeds, reviews, events, timers, context: () => getContext(),
    login(uid = "one", anonymous = false) { auth(uid ? { uid, isAnonymous: anonymous } : null); },
    doc(name, data, ready = true) { docs.filter((item) => item.name === name).at(-1).cb({ data, ready }); },
    posts(posts = [rawPost()], ready = true) { feeds.at(-1).cb({ posts, ready }); },
    review() { reviews.at(-1).cb({ ready: true, reviews: new Map([["post-one", { validUntil: timestamp(now.getTime() + 1000) }]]) }); },
  };
}

test("real account preferences update placement context, while cache never enables it", () => {
  const env = fixture(); env.login();
  env.doc("users_profile", { dateOfBirth: "1990-01-01" }, false);
  env.doc("user_account_lifecycle", null);
  env.doc("user_ad_preferences", { personalizationEnabled: true }, false);
  assert.equal(env.context().preferencesReady, false);
  assert.equal(env.context().isAdult, false);
  env.doc("users_profile", { dateOfBirth: "1990-01-01" });
  env.doc("user_ad_preferences", { personalizationEnabled: true });
  assert.equal(env.context().preferences.personalizationEnabled, true);
  env.doc("user_ad_preferences", { personalizationEnabled: false });
  assert.equal(env.context().preferences.personalizationEnabled, false);
  env.runtime.destroy();
});

test("shipped flags skip moderation queries and keep ads hidden even though content renders", () => {
  const env = fixture({ config: ADSENSE_CONFIG }); env.login(); env.posts();
  assert.equal(env.reviews.length, 0);
  assert.equal(env.context().reviewedContent, false);
  assert.equal(env.context().postCount, 1);
  assert.ok(env.events.some((entry) => entry[0] === "render"));
  env.runtime.destroy();
});

test("cached posts cannot be reviewed; repeated counters do not remount or rerender the placement", async () => {
  const env = fixture(); env.login(); env.posts([rawPost()], false);
  assert.equal(env.reviews.length, 0);
  env.posts(); env.review(); await tick();
  assert.equal(env.context().reviewedContent, true);
  const count = env.events.filter((event) => event[0] === "render").length;
  env.posts([{ ...rawPost(), data: { ...rawPost().data, likedBy: ["two"] } }]);
  assert.equal(env.reviews.length, 1);
  assert.equal(env.events.filter((event) => event[0] === "render").length, count);
  env.runtime.destroy();
});

test("content mutation invalidates eligibility before rendering and review expires", async () => {
  const env = fixture(); env.login(); env.posts(); env.review(); await tick();
  assert.equal(env.context().reviewedContent, true);
  [...env.timers.values()][0].fn();
  assert.equal(env.context().reviewedContent, false);
  env.review(); await tick();
  const start = env.events.length;
  env.posts([{ ...rawPost(), data: { ...rawPost().data, text: "Edited" } }]);
  const events = env.events.slice(start);
  assert.equal(events[0][0], "eligibility");
  assert.equal(events[0][1].reviewedContent, false);
  assert.equal(events[1][0], "render");
  env.runtime.destroy(); assert.equal(env.timers.size, 0);
});

test("account switch, signout and lifecycle restriction clear content and ignore late callbacks", async () => {
  const env = fixture(); env.login(); env.posts();
  const oldFeed = env.feeds[0]; const oldProfile = env.docs.find((doc) => doc.name === "users_profile");
  env.login("two");
  oldFeed.cb({ posts: [rawPost()], ready: true }); oldProfile.cb({ data: { dateOfBirth: "1990-01-01" }, ready: true });
  assert.equal(env.context().uid, "two"); assert.equal(env.context().postCount, 0); assert.equal(env.context().isAdult, false);
  assert.equal(oldFeed.stopped, true);
  env.doc("user_account_lifecycle", { status: "pending_deletion" });
  assert.equal(env.context().accountActive, false);
  assert.ok(env.events.some((entry) => entry[0] === "state" && entry[1] === "restricted"));
  env.login(null); assert.equal(env.context().uid, null);
  env.runtime.destroy();
});

test("late asynchronous review from another account cannot authorize an ad", async () => {
  let resolve;
  const env = fixture({ reviewPosts: () => new Promise((r) => { resolve = r; }) });
  env.login(); env.posts(); env.review(); env.login("two"); resolve(true); await tick();
  assert.equal(env.context().uid, "two"); assert.equal(env.context().reviewedContent, false);
  env.runtime.destroy();
});

test("queued review from an older feed subscription cannot authorize changed posts", async () => {
  const env = fixture(); env.login(); env.posts();
  const oldReview = env.reviews[0];
  env.posts([{ ...rawPost(), data: { ...rawPost().data, text: "A different entry" } }]);
  oldReview.cb({ ready: true, reviews: new Map([["post-one", { validUntil: timestamp(now.getTime() + 1000) }]]) });
  await tick();
  assert.equal(oldReview.stopped, true);
  assert.equal(env.context().reviewedContent, false);
  env.runtime.destroy();
});

test("permission failure clears content and reviews; guests never subscribe to preferences/profile", () => {
  const env = fixture(); env.login("guest", true); env.posts();
  assert.equal(env.docs.length, 1);
  env.feeds[0].error(new Error("permission-denied"));
  assert.equal(env.context().postCount, 0);
  assert.equal(env.context().reviewedContent, false);
  env.runtime.destroy();
});

test("review authorization is separate from permissive live_feed writes; only the dedicated page mounts a unit", () => {
  const rules = readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8");
  assert.match(rules, /match \/live_feed_ad_reviews\/\{postId\}[\s\S]*?allow read: if isAuthenticated\(\);[\s\S]*?allow create, update, delete: if false;/);
  const page = readFileSync(new URL("../../frontend/community/community.html", import.meta.url), "utf8");
  assert.equal((page.match(/id="community-ad"/g) || []).length, 1);
  assert.ok(page.indexOf('id="community-before"') < page.indexOf('id="community-ad"'));
  assert.ok(page.indexOf('id="community-ad"') < page.indexOf('id="community-after"'));
  assert.doesNotMatch(page, /<script[^>]+googlesyndication|adsbygoogle.*push|iframe|<textarea|type="password"/);
  const script = readFileSync(new URL("../../frontend/community/community.script.js", import.meta.url), "utf8");
  assert.doesNotMatch(script, /\.innerHTML\s*=|signInAnonymously\(|setDoc\(|addDoc\(/);
  assert.match(script, /pagehide/); assert.match(script, /event\.persisted/);
});
