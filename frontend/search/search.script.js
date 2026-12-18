import { app, auth, db } from "../login/firebase-config.js";
import {
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const SEARCH_REGION = "us-central1";
const SEARCH_HISTORY_COLLECTION = "search_history_entries";
const SEARCH_HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const SEARCH_HISTORY_WRITE_DELAY_MS = 1000;
const SEARCH_HISTORY_MIN_LENGTH = 2;
const SEARCH_HISTORY_MAX_LENGTH = 120;
const SEARCH_INPUT_MAX_LENGTH = 40;
const SEARCH_DEBOUNCE_MS = 280;
const DEFAULT_AVATAR = `${window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" ? "/frontend" : ""}/assets/default_avatar.png`;

const searchPublicProfiles = httpsCallable(
  getFunctions(app, SEARCH_REGION),
  "searchPublicProfiles",
  { timeout: 12000 },
);

const searchDrawer = document.getElementById("search-drawer");
const searchOverlay = document.getElementById("search-overlay");
const resultsContainer = document.getElementById("search-results-container");
const inputField = document.getElementById("user-search-input");
const clearButton = document.querySelector(".search-clear-btn");
const closeButton = document.getElementById("close-search-button");
const openButton = document.getElementById("open-search-button");
const tabs = Array.from(document.querySelectorAll(".filter-tab"));
const sidebar = document.querySelector(".sidebar-area");
const contentWrapper = document.querySelector(".content-wrapper");
const appHeader = document.querySelector(".app-header");
const navigationButtons = Array.from(document.querySelectorAll(
  '.sidebar-area .nav-item:not(#open-search-button), .sidebar-area .dropdown-item',
));

let currentFilter = "users";
let searchTimer = null;
let historyDebounce = null;
let searchRevision = 0;
let previousFocus = null;

// "Emoții" alone did not say these are matching preferences (owner, 2026-12-18).
(function registerPreferredEmotionsLabel() {
  const ro = window.LanguageProvider?.translations?.ro;
  if (ro) ro.link_emotions = "Emoții preferate";
})();

const APP_DESTINATIONS = Object.freeze([
  { id: "home", titleKey: "nav_home", fallback: "Home", icon: "fa-house", kind: "page", page: "home", keywords: "home acasa dashboard principal" },
  { id: "analytics", titleKey: "nav_analytics", fallback: "Analytics", icon: "fa-chart-line", kind: "page", page: "analytics", keywords: "analytics analiza statistics statistici" },
  { id: "premium", titleKey: "nav_premium", fallback: "Premium", icon: "fa-gem", kind: "page", page: "premium", keywords: "premium subscription abonament" },
  { id: "profile", titleKey: "nav_profile", fallback: "Profile", icon: "fa-user", kind: "page", page: "profil", keywords: "profile profil account cont" },
  { id: "achievements", titleKey: "nav_achievements", fallback: "Achievements", icon: "fa-trophy", kind: "page", page: "achievements", keywords: "achievements realizari badges insigne" },
  { id: "journal", titleKey: "nav_vibe_journal", fallback: "Journal", icon: "fa-book-open", kind: "page", page: "vibe_journal", keywords: "journal jurnal vibe diary" },
  { id: "discovery", titleKey: "nav_discovery", fallback: "Descoperă-mă", icon: "fa-compass", kind: "page", page: "discovery", keywords: "discovery descopera-ma descopera profil indicii joc ghiceste" },
  { id: "settings", titleKey: "settings_title", fallback: "Settings", icon: "fa-gear", kind: "settings", tab: "edit-profile", keywords: "settings setari preferences preferinte" },
  { id: "edit-profile", titleKey: "link_edit_profile", fallback: "Edit profile", icon: "fa-user-pen", kind: "settings", tab: "edit-profile", keywords: "edit profile editeaza profil name bio" },
  { id: "visibility", titleKey: "link_visibility", fallback: "Profile visibility", icon: "fa-eye", kind: "settings", tab: "visibility", keywords: "visibility vizibilitate private public profile" },
  { id: "avatar", titleKey: "link_avatar", fallback: "Avatar", icon: "fa-id-badge", kind: "settings", tab: "avatar", keywords: "avatar profile photo poza profil" },
  { id: "saved", titleKey: "link_saved", fallback: "Saved content", icon: "fa-bookmark", kind: "settings", tab: "saved_content", keywords: "saved content salvat salvate bookmarks jurnal profil" },
  { id: "notifications", titleKey: "link_notif", fallback: "Notifications", icon: "fa-bell", kind: "settings", tab: "notifications", keywords: "notifications notificari alerts alerte" },
  { id: "emotions", titleKey: "link_emotions", fallback: "Preferred emotions", icon: "fa-face-smile", kind: "settings", tab: "preferred_emotions", keywords: "emotions emotii preferate preferred mood potrivire" },
  { id: "country", titleKey: "link_country", fallback: "Country & Region", icon: "fa-globe", kind: "settings", tab: "country_region", keywords: "country region tara regiune location locatie" },
  { id: "time", titleKey: "link_time", fallback: "Manage time", icon: "fa-clock", kind: "settings", tab: "time_management", keywords: "time timp daily limit sleep mode" },
  { id: "language", titleKey: "link_language", fallback: "Language", icon: "fa-language", kind: "settings", tab: "language", keywords: "language limba romana english" },
  { id: "currency", titleKey: "link_currency", fallback: "Currency", icon: "fa-coins", kind: "settings", tab: "currency", keywords: "currency moneda bani ron euro usd" },
  { id: "accessibility", titleKey: "link_access", fallback: "Accessibility", icon: "fa-universal-access", kind: "settings", tab: "accessibility", keywords: "accessibility accesibilitate theme tema font contrast" },
  { id: "blocked", titleKey: "link_blocked", fallback: "Blocked accounts", icon: "fa-user-slash", kind: "settings", tab: "blocked_users", keywords: "blocked users conturi blocate" },
  { id: "report", titleKey: "link_report", fallback: "Report a problem", icon: "fa-triangle-exclamation", kind: "settings", tab: "report_issue", keywords: "report problem raporteaza problema support suport" },
  { id: "faq", titleKey: "link_faq", fallback: "Help & FAQ", icon: "fa-circle-question", kind: "settings", tab: "faq", keywords: "faq help ajutor questions intrebari" },
  { id: "advanced", titleKey: "adv_page_title", fallback: "Advanced Settings", icon: "fa-sliders", kind: "settings", tab: "advanced_settings", keywords: "advanced settings setari avansate" },
  { id: "password-security", titleKey: "password_security_title", fallback: "Password & Security", icon: "fa-shield-halved", kind: "settings", tab: "advanced_settings", subpages: ["password_security"], keywords: "password security parola securitate" },
  { id: "two-step", titleKey: "password_security_two_step_title", fallback: "Two-step verification", icon: "fa-mobile-screen-button", kind: "settings", tab: "advanced_settings", subpages: ["password_security", "two_step_verification"], keywords: "two step 2fa authentication autentificare doi pasi" },
  { id: "login-activity", titleKey: "password_security_login_activity_title", fallback: "Login activity", icon: "fa-clock-rotate-left", kind: "settings", tab: "advanced_settings", subpages: ["password_security", "login_activity"], keywords: "login activity sessions activitate conectare sesiuni" },
  { id: "security-alerts", titleKey: "password_security_alerts_title", fallback: "Security alerts", icon: "fa-bell", kind: "settings", tab: "advanced_settings", subpages: ["password_security", "security_alerts"], keywords: "security alerts alerte securitate email push" },
  { id: "trusted-devices", titleKey: "password_security_trusted_devices_title", fallback: "Trusted devices", icon: "fa-laptop", kind: "settings", tab: "advanced_settings", subpages: ["password_security", "trusted_devices"], keywords: "trusted devices dispozitive incredere remember browser" },
  { id: "recovery-methods", titleKey: "password_security_recovery_methods_title", fallback: "Recovery methods", icon: "fa-life-ring", kind: "settings", tab: "advanced_settings", subpages: ["password_security", "recovery_methods"], keywords: "recovery account recuperare cont codes coduri" },
  { id: "recovery-contacts", titleKey: "password_security_recovery_contacts_title", fallback: "Recovery contacts", icon: "fa-user-group", kind: "settings", tab: "advanced_settings", subpages: ["password_security", "recovery_contacts"], keywords: "recovery contacts contacte recuperare" },
  { id: "payments_subscriptions", titleKey: "payments_subscriptions_title", fallback: "Payments & Subscriptions", icon: "fa-credit-card", kind: "settings", tab: "advanced_settings", subpages: ["payments_subscriptions"], keywords: "premium billing payments abonament plati card facturi payments subscriptions" },
  { id: "current_subscription", titleKey: "payments_subscriptions_current_title", fallback: "Current Subscription", icon: "fa-credit-card", kind: "settings", tab: "advanced_settings", subpages: ["payments_subscriptions", "current_subscription"], keywords: "premium billing payments abonament plati card facturi current subscription" },
  { id: "payment_methods", titleKey: "payments_subscriptions_methods_title", fallback: "Payment Methods", icon: "fa-credit-card", kind: "settings", tab: "advanced_settings", subpages: ["payments_subscriptions", "payment_methods"], keywords: "premium billing payments abonament plati card facturi payment methods" },
  { id: "transaction_history", titleKey: "payments_subscriptions_history_title", fallback: "Transaction History", icon: "fa-credit-card", kind: "settings", tab: "advanced_settings", subpages: ["payments_subscriptions", "transaction_history"], keywords: "premium billing payments abonament plati card facturi transaction history" },
  { id: "manage_subscription", titleKey: "payments_subscriptions_manage_title", fallback: "Manage Subscription", icon: "fa-credit-card", kind: "settings", tab: "advanced_settings", subpages: ["payments_subscriptions", "manage_subscription"], keywords: "premium billing payments abonament plati card facturi manage subscription" },
  { id: "ownership", titleKey: "account_ownership_title", fallback: "Account ownership", icon: "fa-user-shield", kind: "settings", tab: "advanced_settings", subpages: ["account_ownership"], keywords: "account ownership proprietate cont deactivate delete" },
  { id: "account-status", titleKey: "account_ownership_status_title", fallback: "Starea contului", icon: "fa-circle-info", kind: "settings", tab: "advanced_settings", subpages: ["account_ownership", "account_status"], keywords: "account status stare cont activ verificat stergere" },
  { id: "deactivation", titleKey: "account_ownership_deactivation_title", fallback: "Deactivate account", icon: "fa-user-slash", kind: "settings", tab: "advanced_settings", subpages: ["account_ownership", "deactivation"], keywords: "deactivate account dezactiveaza cont pauza" },
  { id: "deletion", titleKey: "account_ownership_deletion_title", fallback: "Delete account", icon: "fa-trash-can", kind: "settings", tab: "advanced_settings", subpages: ["account_ownership", "deletion"], keywords: "delete account stergere cont permanent" },
  { id: "ads", titleKey: "ads_preferences_title", fallback: "Ads Preferences", icon: "fa-rectangle-ad", kind: "settings", tab: "advanced_settings", subpages: ["ads_preferences"], keywords: "ads advertisements reclame preferences" },
  { id: "ad-personalization", titleKey: "personalized_ads_title", fallback: "Ad personalization", icon: "fa-wand-magic-sparkles", kind: "settings", tab: "advanced_settings", subpages: ["ads_preferences", "personalized_ads"], keywords: "personalized ads reclame personalizate consent" },
  { id: "ad-topics", titleKey: "ad_topics_title", fallback: "Ad topics", icon: "fa-tags", kind: "settings", tab: "advanced_settings", subpages: ["ads_preferences", "ad_topics"], keywords: "ad topics subiecte reclame google" },
  { id: "advertiser-activity", titleKey: "advertiser_activity_title", fallback: "Advertiser activity", icon: "fa-chart-line", kind: "settings", tab: "advanced_settings", subpages: ["ads_preferences", "advertiser_activity"], keywords: "advertisers activity agenti publicitate reclame" },
  { id: "information", titleKey: "information_permissions_title", fallback: "Information & Permissions", icon: "fa-database", kind: "settings", tab: "advanced_settings", subpages: ["information_permissions"], keywords: "information permissions date permisiuni" },
  { id: "access-information", titleKey: "access_information_title", fallback: "Access your information", icon: "fa-folder-open", kind: "settings", tab: "advanced_settings", subpages: ["information_permissions", "access_information"], keywords: "access information acceseaza informatii data areas" },
  { id: "export-information", titleKey: "settings_data_export_title", fallback: "Export information", icon: "fa-file-export", kind: "settings", tab: "advanced_settings", subpages: ["information_permissions", "export_information"], keywords: "export download data exporta descarca date" },
  { id: "search-history", titleKey: "search_history_title", fallback: "Search history", icon: "fa-clock-rotate-left", kind: "settings", tab: "advanced_settings", subpages: ["information_permissions", "search_history"], keywords: "search history istoric cautari delete searches" },
]);

function text(key, fallback = key) {
  const translated = window.LanguageProvider?.getText?.(key);
  return translated && translated !== key ? translated : fallback;
}

function formatText(key, replacements = {}, fallback = key) {
  return Object.entries(replacements).reduce(
    (value, [name, replacement]) => value.replaceAll(`{${name}}`, String(replacement)),
    text(key, fallback),
  );
}

function normalizeSearchTerm(term) {
  return String(term || "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, SEARCH_HISTORY_MAX_LENGTH);
}

function normalizeSearchKey(term) {
  return normalizeSearchTerm(term)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en-US");
}

async function createSearchHistoryId(uid, category, normalizedQuery) {
  const source = `${uid}\u0000${category}\u0000${normalizedQuery}`;
  if (window.crypto?.subtle && window.TextEncoder) {
    const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fallback_${(hash >>> 0).toString(16)}`;
}

function cancelPendingHistoryWrite() {
  if (!historyDebounce) return;
  window.clearTimeout(historyDebounce);
  historyDebounce = null;
}

function scheduleSearchHistoryWrite(term, category, resultCount) {
  cancelPendingHistoryWrite();
  const displayQuery = normalizeSearchTerm(term);
  const normalizedQuery = normalizeSearchKey(displayQuery);
  const user = auth.currentUser;
  if (!user || user.isAnonymous || normalizedQuery.length < SEARCH_HISTORY_MIN_LENGTH) return;
  const scheduledUid = user.uid;
  const scheduledRevision = searchRevision;

  historyDebounce = window.setTimeout(async () => {
    historyDebounce = null;
    if (
      searchRevision !== scheduledRevision ||
      auth.currentUser?.uid !== scheduledUid ||
      currentFilter !== category ||
      normalizeSearchKey(inputField?.value) !== normalizedQuery
    ) return;

    try {
      const entryId = await createSearchHistoryId(scheduledUid, category, normalizedQuery);
      if (searchRevision !== scheduledRevision || auth.currentUser?.uid !== scheduledUid) return;
      await setDoc(doc(db, SEARCH_HISTORY_COLLECTION, entryId), {
        uid: scheduledUid,
        query: displayQuery,
        normalizedQuery,
        category,
        resultCount: Math.min(100, Math.max(0, Number(resultCount) || 0)),
        searchedAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + SEARCH_HISTORY_RETENTION_MS),
        schemaVersion: 1,
      });
    } catch (error) {
      console.warn("Search history could not be saved:", error);
    }
  }, SEARCH_HISTORY_WRITE_DELAY_MS);
}

function setBusy(isBusy) {
  resultsContainer?.setAttribute("aria-busy", String(Boolean(isBusy)));
}

function renderState({ icon, title, description, actionLabel = "", onAction = null }) {
  if (!resultsContainer) return;
  const state = document.createElement("div");
  const card = document.createElement("div");
  const iconBox = document.createElement("span");
  const iconElement = document.createElement("i");
  const heading = document.createElement("h3");
  const copy = document.createElement("p");
  state.className = "search-state";
  card.className = "search-state-card";
  iconBox.className = "search-state-icon";
  iconElement.className = `fa-solid ${icon}`;
  iconElement.setAttribute("aria-hidden", "true");
  heading.className = "search-state-title";
  heading.textContent = title;
  copy.className = "search-state-description";
  copy.textContent = description;
  iconBox.append(iconElement);
  card.append(iconBox, heading, copy);
  if (actionLabel && typeof onAction === "function") {
    const action = document.createElement("button");
    action.className = "search-state-action";
    action.type = "button";
    action.textContent = actionLabel;
    action.addEventListener("click", onAction);
    card.append(action);
  }
  state.append(card);
  resultsContainer.replaceChildren(state);
  setBusy(false);
}

function renderInitialState() {
  const isPeople = currentFilter === "users";
  renderState({
    icon: isPeople ? "fa-user-group" : "fa-compass",
    title: text(isPeople ? "search_people_initial_title" : "search_app_initial_title", isPeople ? "Find people" : "Find anything in VibeLink"),
    description: text(isPeople ? "search_people_initial_description" : "search_app_initial_description", isPeople ? "Search by a person's name or exact username." : "Open pages and settings without hunting through menus."),
  });
}

function renderLoading() {
  if (!resultsContainer) return;
  const group = document.createElement("p");
  const list = document.createElement("div");
  group.className = "search-group-title";
  group.textContent = text("search_loading", "Searching…");
  list.className = "search-skeleton-list";
  for (let index = 0; index < 4; index += 1) {
    const row = document.createElement("div");
    const icon = document.createElement("span");
    const copy = document.createElement("span");
    const firstLine = document.createElement("span");
    const secondLine = document.createElement("span");
    row.className = "search-skeleton";
    icon.className = "search-skeleton-icon";
    copy.className = "search-skeleton-copy";
    firstLine.className = "search-skeleton-line";
    secondLine.className = "search-skeleton-line";
    copy.append(firstLine, secondLine);
    row.append(icon, copy);
    list.append(row);
  }
  resultsContainer.replaceChildren(group, list);
  setBusy(true);
}

function createResultButton({ title, subtitle, icon, photoUrl, onSelect }) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  const info = document.createElement("span");
  const name = document.createElement("span");
  const description = document.createElement("span");
  const arrow = document.createElement("i");
  button.className = "search-result-button";
  button.type = "button";
  button.addEventListener("click", onSelect);
  info.className = "result-info";
  name.className = "result-name";
  name.textContent = title;
  description.className = "result-email";
  description.textContent = subtitle;
  arrow.className = "fa-solid fa-chevron-right search-result-arrow";
  arrow.setAttribute("aria-hidden", "true");

  if (photoUrl !== undefined) {
    const avatar = document.createElement("img");
    avatar.className = "result-avatar";
    avatar.alt = "";
    avatar.src = photoUrl || DEFAULT_AVATAR;
    avatar.addEventListener("error", () => {
      if (!avatar.src.endsWith("/assets/default_avatar.png")) avatar.src = DEFAULT_AVATAR;
    }, { once: true });
    button.append(avatar);
  } else {
    const iconBox = document.createElement("span");
    const iconElement = document.createElement("i");
    iconBox.className = "search-result-icon";
    iconElement.className = `fa-solid ${icon || "fa-arrow-right"}`;
    iconElement.setAttribute("aria-hidden", "true");
    iconBox.append(iconElement);
    button.append(iconBox);
  }

  info.append(name, description);
  button.append(info, arrow);
  item.append(button);
  return item;
}

function renderResults(results, groupTitle, buildRow) {
  if (!resultsContainer) return;
  const group = document.createElement("p");
  const list = document.createElement("ul");
  group.className = "search-group-title";
  group.textContent = groupTitle;
  list.className = "search-results-list";
  list.setAttribute("role", "list");
  results.forEach((result) => list.append(buildRow(result)));
  resultsContainer.replaceChildren(group, list);
  setBusy(false);
}

function scoreDestination(destination, query) {
  const title = text(destination.titleKey, destination.fallback);
  const haystack = normalizeSearchKey(`${title} ${destination.keywords}`);
  const words = haystack.split(/\s+/);
  if (normalizeSearchKey(title) === query) return 0;
  if (normalizeSearchKey(title).startsWith(query)) return 1;
  if (words.some((word) => word.startsWith(query))) return 2;
  if (haystack.includes(query)) return 3;
  return Number.POSITIVE_INFINITY;
}

async function navigateToDestination(destination) {
  closeSearch(false);
  try {
    if (destination.kind === "page") {
      await window.VibeLinkNavigation?.openPage?.(destination.page);
      return;
    }
    await window.VibeLinkNavigation?.openSettings?.({
      tab: destination.tab,
      subpages: destination.subpages || [],
    });
  } catch (error) {
    console.error("Search destination could not be opened:", error);
  }
}

async function navigateToUserProfile(profile) {
  closeSearch(false);
  try {
    await window.VibeLinkNavigation?.openPage?.("profil", { userId: profile.uid });
  } catch (error) {
    console.error("Profile search result could not be opened:", error);
  }
}

function searchApp(term) {
  const query = normalizeSearchKey(term);
  const results = APP_DESTINATIONS
    .map((destination) => ({ destination, score: scoreDestination(destination, query) }))
    .filter((entry) => Number.isFinite(entry.score))
    .sort((left, right) => left.score - right.score || left.destination.fallback.localeCompare(right.destination.fallback))
    .slice(0, 20)
    .map((entry) => entry.destination);

  if (!results.length) {
    renderState({
      icon: "fa-magnifying-glass",
      title: formatText("search_empty_title", { query: term }, `No results for “${term}”`),
      description: text("search_empty_description", "Try another name or keyword."),
    });
    return 0;
  }

  renderResults(results, text("search_app_results_title", "VibeLink destinations"), (destination) => createResultButton({
    title: text(destination.titleKey, destination.fallback),
    subtitle: text(destination.kind === "page" ? "search_location_main" : "search_location_settings", destination.kind === "page" ? "VibeLink" : "Settings"),
    icon: destination.icon,
    onSelect: () => void navigateToDestination(destination),
  }));
  return results.length;
}

function friendlySearchError(error) {
  const code = String(error?.code || "");
  if (code.includes("unauthenticated") || code.includes("permission-denied")) {
    return text("search_auth_error_description", "Sign in with a saved account to search for people.");
  }
  if (code.includes("resource-exhausted")) {
    return text("search_rate_error_description", "Too many searches were made. Wait a moment and try again.");
  }
  return text("search_error_description", "Check your connection and try again.");
}

function canRenderPublicProfile(profile = {}) {
  if (
    profile.accountStatus === "deactivated" ||
    profile.isDeactivated === true
  ) {
    return false;
  }

  return Boolean(profile.uid);
}

async function searchPeople(term, revision) {
  if (resultsContainer?.getAttribute("aria-busy") !== "true") renderLoading();
  const uid = auth.currentUser?.uid;
  try {
    if (!uid || auth.currentUser.isAnonymous) {
      throw Object.assign(new Error("Sign-in required for people search."), { code: "unauthenticated" });
    }
    const response = await searchPublicProfiles({ query: term });
    if (revision !== searchRevision || currentFilter !== "users") return null;
    if (auth.currentUser?.uid !== uid) {
      renderInitialState();
      return null;
    }
    const results = (Array.isArray(response.data?.results) ? response.data.results : [])
      .filter(canRenderPublicProfile);
    if (!results.length) {
      renderState({
        icon: "fa-magnifying-glass",
        title: formatText("search_empty_title", { query: term }, `No results for “${term}”`),
        description: text("search_people_empty_description", "Check the spelling or try the exact username."),
      });
      return 0;
    }
    renderResults(results, text("search_people_results_title", "People"), (profile) => createResultButton({
      title: profile.name || text("search_unknown_person", "VibeLink user"),
      subtitle: profile.username ? `@${profile.username}` : text("search_profile_label", "VibeLink profile"),
      photoUrl: profile.photoUrl || "",
      onSelect: () => void navigateToUserProfile(profile),
    }));
    return results.length;
  } catch (error) {
    if (revision !== searchRevision || currentFilter !== "users") return null;
    console.error("People search failed:", error);
    renderState({
      icon: "fa-triangle-exclamation",
      title: text("search_error_title", "Search is unavailable"),
      description: friendlySearchError(error),
      actionLabel: text("search_retry", "Try again"),
      onAction: () => void performSearch(inputField?.value || ""),
    });
    return null;
  }
}

async function performSearch(rawTerm) {
  window.clearTimeout(searchTimer);
  const term = normalizeSearchTerm(rawTerm).slice(0, SEARCH_INPUT_MAX_LENGTH);
  const revision = ++searchRevision;
  cancelPendingHistoryWrite();
  if (term.length < SEARCH_HISTORY_MIN_LENGTH) {
    renderInitialState();
    return;
  }
  const requestedFilter = currentFilter;
  const count = requestedFilter === "app" ? searchApp(term) : await searchPeople(term, revision);
  if (revision !== searchRevision || count === null) return;
  scheduleSearchHistoryWrite(term, requestedFilter, count);
}

function updateClearButton() {
  clearButton?.classList.toggle("visible", Boolean(inputField?.value));
}

function selectFilter(filter) {
  currentFilter = filter === "app" ? "app" : "users";
  tabs.forEach((tab) => {
    const selected = tab.dataset.filter === currentFilter;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  resultsContainer?.setAttribute("aria-labelledby", currentFilter === "app" ? "search-tab-app" : "search-tab-users");
  void performSearch(inputField?.value);
}

function translateSearchChrome() {
  document.querySelectorAll("#search-drawer [data-i18n-aria-label]").forEach((element) => {
    const key = element.getAttribute("data-i18n-aria-label");
    element.setAttribute("aria-label", text(key, element.getAttribute("aria-label") || key));
  });
  if (searchDrawer?.classList.contains("active")) {
    void performSearch(inputField?.value);
  }
}

function setBackgroundInert(isInert) {
  if (contentWrapper) contentWrapper.inert = isInert;
  if (appHeader) appHeader.inert = isInert;
}

function closeSearch(restoreFocus = true) {
  if (!searchDrawer || !searchOverlay || !searchDrawer.classList.contains("active")) return;
  searchRevision += 1;
  window.clearTimeout(searchTimer);
  cancelPendingHistoryWrite();
  searchDrawer.classList.remove("active");
  searchOverlay.classList.remove("active");
  searchOverlay.setAttribute("aria-hidden", "true");
  openButton?.setAttribute("aria-expanded", "false");
  sidebar?.classList.remove("narrow");
  document.body.classList.remove("search-active");
  setBackgroundInert(false);
  if (restoreFocus && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  else if (searchDrawer.contains(document.activeElement)) document.activeElement.blur();
  searchDrawer.setAttribute("aria-hidden", "true");
  previousFocus = null;
}

window.openSearchDrawer = () => {
  if (!searchDrawer || !searchOverlay || searchDrawer.classList.contains("active")) return;
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : openButton;
  searchDrawer.classList.add("active");
  searchOverlay.classList.add("active");
  searchDrawer.setAttribute("aria-hidden", "false");
  searchOverlay.setAttribute("aria-hidden", "false");
  openButton?.setAttribute("aria-expanded", "true");
  sidebar?.classList.add("narrow");
  document.body.classList.add("search-active");
  setBackgroundInert(true);
  if (inputField) inputField.value = "";
  updateClearButton();
  renderInitialState();
  window.requestAnimationFrame(() => {
    if (searchDrawer.classList.contains("active")) inputField?.focus({ preventScroll: true });
  });
};

window.closeSearchDrawer = () => closeSearch(true);

inputField?.addEventListener("input", () => {
  updateClearButton();
  window.clearTimeout(searchTimer);
  searchRevision += 1;
  cancelPendingHistoryWrite();
  const term = inputField.value;
  if (normalizeSearchTerm(term).length < SEARCH_HISTORY_MIN_LENGTH) {
    renderInitialState();
    return;
  }
  renderLoading();
  searchTimer = window.setTimeout(() => void performSearch(term), SEARCH_DEBOUNCE_MS);
});

clearButton?.addEventListener("click", () => {
  if (inputField) inputField.value = "";
  updateClearButton();
  window.clearTimeout(searchTimer);
  searchRevision += 1;
  cancelPendingHistoryWrite();
  renderInitialState();
  inputField?.focus();
});

closeButton?.addEventListener("click", () => closeSearch(true));
searchOverlay?.addEventListener("click", () => closeSearch(true));
navigationButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (searchDrawer?.classList.contains("active")) closeSearch(false);
  });
});

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectFilter(tab.dataset.filter));
  tab.addEventListener("keydown", (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const offset = event.key === 'ArrowRight' ? 1 : -1;
    const nextTab = tabs[(index + offset + tabs.length) % tabs.length];
    selectFilter(nextTab.dataset.filter);
    nextTab.focus();
  });
});

document.addEventListener("keydown", (event) => {
  if (!searchDrawer?.classList.contains("active")) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeSearch(true);
    return;
  }
});

window.addEventListener("vibelink:language-changed", translateSearchChrome);
translateSearchChrome();
renderInitialState();
