import { auth, db } from "../login/firebase-config.js";
import "../themes/theme_manager.script.js";
import { startSecurityAlertsBootstrap } from "../security_alerts.bootstrap.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { collection, doc, documentId, limit, onSnapshot, orderBy, query, where }
  from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { createAdSlot } from "../ads/adsense.slot.mjs";
import { getGoogleConsent } from "../ads/google_consent.runtime.mjs";
import { COMMUNITY_AD_POSITION, COMMUNITY_LIMIT } from "./community.policy.mjs";
import { mountCommunity } from "./community.runtime.mjs";

startSecurityAlertsBootstrap();
const before = document.getElementById("community-before");
const after = document.getElementById("community-after");
const status = document.getElementById("community-state");
const ad = document.getElementById("community-ad");
const consentButton = document.getElementById("community-consent");
const toast = document.getElementById("community-toast");
const consent = getGoogleConsent();
let runtime;
let toastTimer;
let displayedPosts = [];
let displayedState = "loading";
let pageActive = true;

const t = (key) => window.LanguageProvider?.getText(key) || key;
const ready = (snapshot) => snapshot.metadata?.fromCache === false && snapshot.metadata?.hasPendingWrites === false;
const backend = {
  auth: (next) => onAuthStateChanged(auth, next),
  document: (name, uid, next, error) => onSnapshot(doc(db, name, uid), { includeMetadataChanges: true },
    (snapshot) => next({ data: snapshot.exists() ? snapshot.data() : null, ready: ready(snapshot) }), error),
  posts: (next, error) => onSnapshot(query(collection(db, "live_feed"), orderBy("timestamp", "desc"), limit(COMMUNITY_LIMIT)),
    { includeMetadataChanges: true }, (snapshot) => next({ ready: ready(snapshot),
      posts: snapshot.docs.map((post) => ({ id: post.id, data: post.data() })) }), error),
  reviews: (ids, next, error) => onSnapshot(query(collection(db, "live_feed_ad_reviews"), where(documentId(), "in", ids)),
    { includeMetadataChanges: true }, (snapshot) => next({ ready: ready(snapshot),
      reviews: new Map(snapshot.docs.map((review) => [review.id, review.data()])) }), error),
};

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function renderPosts(posts) {
  displayedPosts = posts;
  displayedState = null;
  status.hidden = true;
  const first = document.createDocumentFragment();
  const rest = document.createDocumentFragment();
  posts.forEach((post, index) => {
    const article = node("article", "community-post");
    const header = node("header");
    const name = post.author || t(post.anonymous ? "community_anonymous" : "community_member");
    const avatar = node("span", "community-avatar", Array.from(name)[0]?.toUpperCase() || "V");
    avatar.setAttribute("aria-hidden", "true");
    const info = node("div");
    info.append(node("h2", "", name));
    if (post.timestamp !== null) {
      const date = new Date(post.timestamp);
      const time = node("time", "", new Intl.DateTimeFormat(document.documentElement.lang || "en", {
        dateStyle: "medium", timeStyle: "short",
      }).format(date));
      time.dateTime = date.toISOString();
      info.append(time);
    }
    header.append(avatar, info);
    const footer = node("footer");
    const link = node("a", "", t("community_open_post"));
    link.href = `../app/app.html#feed-post-${encodeURIComponent(post.id)}`;
    footer.append(link);
    // User content is text only: never innerHTML, embedded images or arbitrary URLs.
    article.append(header, node("p", "", post.text), footer);
    (index < COMMUNITY_AD_POSITION ? first : rest).append(article);
  });
  // The ad container is a stable sibling, never moved/recreated by a feed snapshot.
  before.replaceChildren(first);
  after.replaceChildren(rest);
}

const view = {
  renderPosts,
  clear() { before.replaceChildren(); after.replaceChildren(); displayedPosts = []; },
  showState(state) {
    view.clear(); displayedState = state; status.hidden = false;
    const keys = { loading: "community_loading", empty: "community_empty", unavailable: "community_unavailable",
      "signed-out": "community_signed_out", restricted: "community_restricted" };
    status.dataset.i18n = keys[state];
    status.textContent = t(keys[state]);
  },
};

function translate() {
  window.LanguageProvider?.translatePage();
  document.documentElement.lang = window.LanguageProvider?.currentLang || "en";
  document.querySelectorAll("[data-i18n-aria]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.i18nAria));
  });
  // Leave the mounted ad alone when translating content around it.
  const label = ad.querySelector(".vibelink-ad-slot__label");
  if (label) label.textContent = t("community_ad");
  if (displayedPosts.length) renderPosts(displayedPosts);
  else if (displayedState) view.showState(displayedState);
}

consentButton.addEventListener("click", async () => {
  if (consentButton.disabled) return;
  consentButton.disabled = true;
  try {
    const opened = await consent.openChoices();
    if (!opened && pageActive) {
      toast.textContent = t(consent.getState().reason === "not-configured"
        ? "ads_consent_not_configured" : "ads_consent_unavailable");
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
    }
  } finally { consentButton.disabled = false; }
});

function start() {
  pageActive = true;
  runtime?.destroy();
  runtime = mountCommunity({ backend, view, location: window.location,
    createSlot: (getContext) => createAdSlot({ container: ad, getContext, consent }),
  });
}

window.addEventListener("pagehide", () => {
  pageActive = false;
  runtime?.destroy(); runtime = null;
  clearTimeout(toastTimer); toast.hidden = true;
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    void consent.refresh(); // Invalidates the cached decision synchronously, before remount.
    start();
  }
});
window.addEventListener("vibelink:language-changed", translate);
translate();
start();
