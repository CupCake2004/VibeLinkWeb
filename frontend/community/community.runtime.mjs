import { ADSENSE_CONFIG } from "../ads/adsense.config.mjs";
import { canLoadGoogleConsent } from "../ads/adsense.policy.mjs";
import { communityPost, reviewPayload, reviewCommunityPosts, communityAdContext } from "./community.policy.mjs";

// Backend and view ports keep real subscriptions testable without accessing accounts.
export function mountCommunity({ backend, view, createSlot, location, config = ADSENSE_CONFIG,
  now = () => new Date(), reviewPosts = reviewCommunityPosts,
  schedule = (fn, delay) => setTimeout(fn, delay), cancel = (timer) => clearTimeout(timer) }) {
  let disposed = false;
  let generation = 0;
  let reviewRevision = 0;
  let reviewWatch = 0;
  let subscriptions = [];
  let stopReviews;
  let expiryTimer;
  let renderKey = "";
  let state;
  const reset = (user = null) => ({ user, profile: null, lifecycle: null, preferences: null,
    profileReady: false, lifecycleReady: false, preferencesReady: false, billingReady: false, entitlement: null,
    posts: [], contentReady: false, reviewedContent: false });
  state = reset();
  const slot = createSlot(() => communityAdContext(state, now()));
  const refresh = () => slot.refreshEligibility();

  function invalidateReview() {
    reviewRevision++;
    cancel(expiryTimer);
    state.reviewedContent = false;
    refresh();
  }

  function stopSession() {
    generation++;
    reviewWatch++;
    subscriptions.forEach((stop) => stop());
    subscriptions = [];
    stopReviews?.(); stopReviews = null;
    invalidateReview();
  }

  function failContent() {
    reviewWatch++;
    state.posts = [];
    state.contentReady = false;
    renderKey = "";
    stopReviews?.(); stopReviews = null;
    invalidateReview();
    view.showState("unavailable");
  }

  function watchReviews(posts, session) {
    const watch = ++reviewWatch;
    stopReviews?.(); stopReviews = null;
    if (!state.contentReady || !posts.length || config.siteApproved !== true
        || !canLoadGoogleConsent(config, location)) return;
    stopReviews = backend.reviews(posts.map((post) => post.id), async (snapshot) => {
      if (disposed || session !== generation || watch !== reviewWatch) return;
      invalidateReview();
      if (!snapshot.ready) return;
      const revision = reviewRevision;
      try {
        const approved = await reviewPosts(posts, snapshot.reviews, now().getTime());
        if (disposed || session !== generation || watch !== reviewWatch || revision !== reviewRevision) return;
        const expires = approved
          ? Math.min(...posts.map((post) => snapshot.reviews.get(post.id).validUntil.toMillis())) : 0;
        state.reviewedContent = approved && expires > now().getTime();
        refresh();
        if (state.reviewedContent) {
          const delay = Math.max(0, expires - now().getTime());
          // Re-evaluate long validity periods without overflowing the browser timer.
          expiryTimer = schedule(() => invalidateReview(), Math.min(delay, 2147483647));
        }
      } catch { if (session === generation && watch === reviewWatch && revision === reviewRevision) invalidateReview(); }
    }, () => { if (!disposed && session === generation && watch === reviewWatch) invalidateReview(); });
  }

  const stopAuth = backend.auth((user) => {
    if (disposed) return;
    stopSession();
    state = reset(user);
    renderKey = "";
    refresh();
    view.showState(user ? "loading" : "signed-out");
    if (!user) return;
    const session = generation;
    const current = () => !disposed && session === generation;
    const watch = (collection, field, readyField) => {
      subscriptions.push(backend.document(collection, user.uid, (snapshot) => {
        if (!current()) return;
        state[field] = snapshot.data;
        state[readyField] = snapshot.ready;
        refresh();
        if (field === "lifecycle" && snapshot.ready && snapshot.data
            && snapshot.data.status !== "active") {
          stopSession();
          state = reset(user);
          refresh();
          view.showState("restricted");
        }
      }, () => {
        if (!current()) return;
        state[readyField] = false; refresh();
      }));
    };
    watch("user_account_lifecycle", "lifecycle", "lifecycleReady");
    if (!user.isAnonymous) {
      watch("users_profile", "profile", "profileReady");
      watch("user_ad_preferences", "preferences", "preferencesReady");
      watch("subscription_entitlements", "entitlement", "billingReady");
    }
    subscriptions.push(backend.posts((snapshot) => {
      if (!current()) return;
      const posts = snapshot.posts.map((post) => communityPost(post.id, post.data)).filter(Boolean);
      const nextKey = JSON.stringify(posts.map(reviewPayload));
      const changed = nextKey !== renderKey;
      const readyChanged = state.contentReady !== snapshot.ready;
      if (changed || readyChanged) invalidateReview(); // Pause BEFORE changing publisher content.
      state.posts = posts;
      state.contentReady = snapshot.ready;
      if (changed || !posts.length) {
        renderKey = nextKey;
        if (posts.length) view.renderPosts(posts);
        else view.showState("empty");
      }
      if (changed || readyChanged) watchReviews(posts, session);
      refresh();
    }, () => { if (current()) failContent(); }));
  });

  return {
    destroy() {
      if (disposed) return;
      disposed = true;
      stopAuth(); stopSession(); slot.destroy();
      state = reset();
      view.clear();
    },
  };
}
