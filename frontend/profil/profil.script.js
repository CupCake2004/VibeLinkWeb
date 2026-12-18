import {
  auth,
  db,
} from "../login/firebase-config.js";

import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  closeCurrentSecuritySession,
} from "../security_alerts.bootstrap.js";

import {
  ensureCurrentProfileUsername,
  normalizeProfileUsername,
} from "../profile_identity.runtime.js?v=20260912-human-usernames";

import { renderProfilePresence } from "../profile_presence.runtime.js?v=20260915-profile-dnd-v13";
import { bindVisitorConnection, connectionStatus, mountConnectionInbox } from "./profile-connections.mjs?v=20261216-connections";
import { setProfileAvatarSource } from "../profile_avatar.runtime.js?v=20260915-profile-status-v12";
import { saveWithToast } from "../saved_content/saved-items.mjs?v=20261218-saved";
import { ACHIEVEMENT_DEFINITIONS } from "../themes/achievement_definitions.js?v=20260919-profile-achievements-v24";
import {
  normalizeAchievements,
  summarizeAchievements,
} from "../achievements/achievements.model.js?v=20260919-profile-achievements-v24";

const DEFAULT_AVATAR =
  "../assets/default_avatar.png";

const GENERATED_ANONYMOUS_NAME_PATTERN =
  /^(Swift|Bright|Clever|Wild|Silent|Golden|Shadow|Frost|Storm|Mystic)(Panda|Eagle|Ghost|Phoenix|Comet|Viking|Wolf|Dragon|Raven|Titan)\d+$/i;

const PROFILE_INTERESTS = new Map([
  ["music", { icon: "fa-solid fa-music", color: "#ff3b8d" }],
  ["technology", { icon: "fa-solid fa-microchip", color: "#9565e8" }],
  ["gaming", { icon: "fa-solid fa-gamepad", color: "#7c6cf2" }],
  ["art", { icon: "fa-solid fa-palette", color: "#ef5da8" }],
  ["travel", { icon: "fa-solid fa-plane", color: "#31b8e6" }],
  ["fitness", { icon: "fa-solid fa-dumbbell", color: "#ff6b6b" }],
  ["books", { icon: "fa-solid fa-book-open", color: "#f2b84b" }],
  ["movies", { icon: "fa-solid fa-film", color: "#e95a9e" }],
  ["photography", { icon: "fa-solid fa-camera-retro", color: "#a867e8" }],
  ["cooking", { icon: "fa-solid fa-utensils", color: "#f37a43" }],
  ["nature", { icon: "fa-solid fa-leaf", color: "#34c77b" }],
  ["self improvement", { icon: "fa-solid fa-seedling", color: "#19bfa4" }],
  ["science", { icon: "fa-solid fa-flask", color: "#25add6" }],
  ["sports", { icon: "fa-solid fa-futbol", color: "#84bd47" }],
  ["fashion", { icon: "fa-solid fa-shirt", color: "#df65d4" }],
  ["pets", { icon: "fa-solid fa-paw", color: "#e9a33d" }],
]);

const PROFILE_INTEREST_FALLBACKS = [
  { icon: "fa-solid fa-star", color: "#9565e8" },
  { icon: "fa-solid fa-sparkles", color: "#ff3b8d" },
  { icon: "fa-solid fa-compass", color: "#31b8e6" },
  { icon: "fa-solid fa-heart", color: "#19d49b" },
];

const PROFILE_ACHIEVEMENT_COLORS = new Map([
  ["msg_sent", "#a94ff3"],
  ["vibe_master", "#9565e8"],
  ["expressive", "#ffd447"],
  ["days_streak", "#ff4b8e"],
  ["journalist", "#1de0a1"],
  ["time_traveler", "#d05cf1"],
  ["marathon", "#c05bea"],
  ["weekend_warrior", "#ff7a59"],
  ["night_owl", "#9565e8"],
  ["early_bird", "#f2b84b"],
  ["lightning", "#ff6aa9"],
]);

const ROMAN_TIERS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

let profileUnsubscribe = null;
let profileStatsUnsubscribe = null;
let profileConnectionsUnsubscribe = null;
let authUnsubscribe = null;
let activeProfileUserId = null;
let visitorRequestRevision = 0;
const usernameRepairAttempts = new Set();

function isAnonymousIdentityName(value) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return true;
  }

  const normalized =
    value.trim().toLowerCase();

  return (
    normalized === "anonymous" ||
    normalized === "anonim" ||
    normalized === "anonymous user" ||
    normalized === "utilizator anonim" ||
    normalized === "user" ||
    normalized === "utilizator" ||
    normalized.startsWith(
      "anonymous_",
    ) ||
    normalized.startsWith(
      "anonim_",
    ) ||
    normalized.includes(
      "încărcare",
    ) ||
    normalized.includes(
      "incarcare",
    ) ||
    GENERATED_ANONYMOUS_NAME_PATTERN
      .test(value.trim())
  );
}

function isUsableProfilePhoto(value) {
  return (
    typeof value === "string" &&
    Boolean(value.trim()) &&
    !/default_(?:profile_pic|avatar)\.png/i
      .test(value)
  );
}

function stopProfileListener() {
  profileUnsubscribe?.();
  profileUnsubscribe = null;
  profileStatsUnsubscribe?.();
  profileStatsUnsubscribe = null;
  profileConnectionsUnsubscribe?.();
  profileConnectionsUnsubscribe = null;
}

function stopAuthListener() {
  authUnsubscribe?.();
  authUnsubscribe = null;
}

function updateAvatarVisuals(url) {
  const fallbackPhoto = activeProfileUserId === auth.currentUser?.uid
    ? auth.currentUser.photoURL : "";
  setProfileAvatarSource(document.getElementById("display-avatar"), url, fallbackPhoto);
}

function getInterestPresentation(value) {
  const normalized = String(value || "").trim().toLowerCase();
  const catalogValue = PROFILE_INTERESTS.get(normalized);

  if (catalogValue) {
    return catalogValue;
  }

  let seed = 0;
  for (const character of normalized) {
    seed = (seed * 31 + character.codePointAt(0)) >>> 0;
  }

  return PROFILE_INTEREST_FALLBACKS[seed % PROFILE_INTEREST_FALLBACKS.length];
}

export function renderAchievementSummary(stats = {}) {
  const safeStats = stats && typeof stats === "object" ? stats : {};
  const language = window.LanguageProvider?.currentLang === "ro" || localStorage.getItem("appLang") === "ro"
    ? "ro"
    : "en";
  const progress = normalizeAchievements(ACHIEVEMENT_DEFINITIONS.map((definition) => {
    const current = Math.max(0, Number(safeStats[definition.id]) || 0);
    const unlockedTiers = definition.tiers.filter((target) => current >= target).length;
    const previousTarget = unlockedTiers > 0 ? definition.tiers[unlockedTiers - 1] : 0;
    const nextIndex = Math.min(unlockedTiers, definition.tiers.length - 1);
    const isComplete = unlockedTiers === definition.tiers.length;
    const target = definition.tiers[nextIndex];
    const tierSpan = Math.max(1, target - previousTarget);
    const percent = isComplete ? 100 : Math.min(100, ((current - previousTarget) / tierSpan) * 100);
    const title = definition.title?.[language] || definition.title?.en || definition.id;
    const description = String(definition.desc?.[language] || definition.desc?.en || "")
      .replaceAll("{n}", target.toLocaleString(language));

    return {
      ...definition,
      title,
      description,
      icon: `fa-solid ${definition.icon || "fa-trophy"}`,
      color: PROFILE_ACHIEVEMENT_COLORS.get(definition.id) || "#a857ef",
      thresholds: definition.tiers,
      currentValue: current,
      currentLevel: unlockedTiers,
      maxLevel: definition.tiers.length,
      nextThreshold: target,
      progress: percent / 100,
      current,
      unlockedTiers,
      nextIndex,
      isComplete,
      target,
      percent,
    };
  }));

  const count = document.getElementById("val-achievements");
  if (count) count.textContent = String(summarizeAchievements(progress).unlocked);

  const featured = [...progress].sort((first, second) => {
    const firstPriority = first.state === "in-progress" ? 2 : first.completed ? 1 : 0;
    const secondPriority = second.state === "in-progress" ? 2 : second.completed ? 1 : 0;
    if (firstPriority !== secondPriority) return secondPriority - firstPriority;
    return second.percent - first.percent;
  })[0];

  if (featured) {
    const title = document.getElementById("profile-featured-achievement-title");
    const description = document.getElementById("profile-featured-achievement-description");
    const progressLabel = document.getElementById("profile-featured-achievement-progress");
    const fill = document.getElementById("profile-featured-achievement-fill");
    const featuredIcon = document.querySelector(".profile-achievement-hex--featured i");
    const featuredHex = document.querySelector(".profile-achievement-hex--featured");

    if (title) title.textContent = `${featured.title} ${ROMAN_TIERS[featured.nextIndex] || ""}`.trim();
    if (description) description.textContent = featured.description;
    if (progressLabel) {
      progressLabel.textContent = featured.isComplete
        ? "All tiers unlocked"
        : `${featured.current.toLocaleString()} of ${featured.target.toLocaleString()} toward the next achievement`;
    }
    if (fill) fill.style.width = `${featured.percent}%`;
    if (featuredIcon) featuredIcon.className = featured.icon;
    if (featuredHex) featuredHex.style.setProperty("--achievement-color", featured.color);
  }

  const badges = document.getElementById("profile-achievement-badges");
  if (!badges) return;

  badges.replaceChildren();
  progress.slice(0, 5).forEach((achievement) => {
    const article = document.createElement("article");
    const icon = document.createElement("div");
    const iconGlyph = document.createElement("i");
    const title = document.createElement("strong");
    const detail = document.createElement("small");

    article.className = `profile-achievement-badge${achievement.unlocked ? "" : " is-locked"}`;
    article.style.setProperty("--achievement-color", achievement.color);
    icon.className = "profile-achievement-hex";
    iconGlyph.className = achievement.icon;
    iconGlyph.setAttribute("aria-hidden", "true");
    title.textContent = achievement.title;
    detail.textContent = achievement.isComplete
      ? "All tiers unlocked"
      : `${achievement.current.toLocaleString()} / ${achievement.target.toLocaleString()}`;
    icon.appendChild(iconGlyph);
    article.append(icon, title, detail);
    badges.appendChild(article);
  });
}

export function publicAchievementSummaryToStats(summary = {}) {
  const definitions = new Map(ACHIEVEMENT_DEFINITIONS.map((definition) => [definition.id, definition]));
  const stats = {};

  for (const item of Array.isArray(summary?.items) ? summary.items.slice(0, ACHIEVEMENT_DEFINITIONS.length) : []) {
    const definition = definitions.get(String(item?.id || ""));
    if (!definition) continue;
    const level = Math.max(0, Math.min(definition.tiers.length, Math.floor(Number(item.level) || 0)));
    if (level > 0) stats[definition.id] = definition.tiers[level - 1];
  }

  return stats;
}

function normalizeConnectionEntries(data = {}) {
  const sources = [data.connections, data.items, data.friends];
  const entries = [];

  const addEntry = (value, fallbackUid = "") => {
    if (typeof value === "string") {
      entries.push({ uid: value, name: "", photoUrl: "" });
      return;
    }

    if (value === true && fallbackUid) {
      entries.push({ uid: fallbackUid, name: "", photoUrl: "" });
      return;
    }

    if (!value || typeof value !== "object") return;
    entries.push({
      uid: String(value.uid || value.userId || value.id || fallbackUid || ""),
      name: String(value.name || value.displayName || value.username || ""),
      photoUrl: String(value.photoUrl || value.photoURL || value.avatarUrl || ""),
    });
  };

  for (const source of sources) {
    if (Array.isArray(source)) {
      source.forEach((entry) => addEntry(entry));
      break;
    }
    if (source && typeof source === "object") {
      Object.entries(source).forEach(([uid, entry]) => addEntry(entry, uid));
      break;
    }
  }

  return entries.filter((entry, index, all) =>
    (entry.uid || entry.name) && all.findIndex((candidate) => (candidate.uid || candidate.name) === (entry.uid || entry.name)) === index,
  );
}

function renderConnectionSummary(data = null) {
  const preview = document.getElementById("profile-connections-preview");
  if (!preview) return;

  const source = data && typeof data === "object" ? data : {};
  const entries = normalizeConnectionEntries(source);
  const numericCount = [source.connectionsCount, source.connectionCount, source.count]
    .map(Number)
    .find((value) => Number.isFinite(value) && value >= 0);
  const count = numericCount ?? entries.length;
  const metricCount = document.getElementById("val-friends");

  if (data) {
    if (metricCount) metricCount.textContent = String(count);
  }

  preview.replaceChildren();
  preview.classList.toggle("has-items", entries.length > 0);

  entries.slice(0, 5).forEach((entry) => {
    const avatar = document.createElement("button");
    avatar.type = "button";
    avatar.className = "profile-connection-avatar";
    avatar.title = entry.name || "VibeLink connection";

    if (entry.photoUrl) {
      const image = document.createElement("img");
      image.src = entry.photoUrl;
      image.alt = entry.name || "Connection";
      image.onerror = () => image.replaceWith(createConnectionFallback(entry.name));
      avatar.appendChild(image);
    } else {
      avatar.appendChild(createConnectionFallback(entry.name));
    }

    if (entry.uid) {
      avatar.onclick = () => void window.VibeLinkNavigation?.openPage?.("profil", { userId: entry.uid });
    }
    preview.appendChild(avatar);
  });

  const requestCount = Math.max(0, Number(source.pendingRequests || source.requestsCount) || 0);
  const requestPill = document.getElementById("profile-new-requests");
  // The pill is owned by the requests inbox unless an old summary carries a count.
  if (requestPill && (source.pendingRequests !== undefined || source.requestsCount !== undefined)) {
    requestPill.hidden = requestCount === 0;
    requestPill.textContent = requestCount ? `${requestCount} new request${requestCount === 1 ? "" : "s"}` : "";
  }
}

function createConnectionFallback(name) {
  const fallback = document.createElement("span");
  const initial = String(name || "").trim().charAt(0).toUpperCase();
  fallback.textContent = initial || "•";
  return fallback;
}

function listenToProfileStats(uid) {
  profileStatsUnsubscribe?.();
  profileStatsUnsubscribe = onSnapshot(
    doc(db, "users", uid),
    (snapshot) => renderAchievementSummary(snapshot.data()?.stats || {}),
    (error) => {
      console.warn("Profile achievement summary is unavailable:", error);
      renderAchievementSummary({});
    },
  );
}

function showPrivateConnectionSummary() {
  profileConnectionsUnsubscribe?.();
  profileConnectionsUnsubscribe = null;
  renderConnectionSummary(null);
  const metricCount = document.getElementById("val-friends");
  if (metricCount) metricCount.textContent = "–";
}

function listenToConnections(uid) {
  profileConnectionsUnsubscribe?.();
  profileConnectionsUnsubscribe = onSnapshot(
    doc(db, "connections", uid),
    (snapshot) => renderConnectionSummary(snapshot.exists() ? snapshot.data() : null),
    (error) => {
      console.warn("Profile connections summary is unavailable:", error);
      renderConnectionSummary(null);
    },
  );
}

function clearProfileIdentity() {
  activeProfileUserId = null;
  renderProfilePresence(document.getElementById("profile-presence-badge"), null);

  const name =
    document.getElementById(
      "display-name",
    );

  const username =
    document.getElementById(
      "display-username",
    );

  const bio =
    document.getElementById(
      "display-bio",
    );

  const signature =
    document.getElementById(
      "display-signature",
    );

  const profileMotto =
    document.getElementById(
      "display-profile-motto",
    );

  const interests =
    document.getElementById(
      "display-interests",
    );

  const firstImpression =
    document.getElementById(
      "display-first-impression",
    );

  const friends =
    document.getElementById(
      "val-friends",
    );

  const vibes =
    document.getElementById(
      "val-vibes",
    );

  if (name) {
    name.textContent = "";
  }

  if (username) {
    username.textContent = "";
  }

  if (bio) {
    bio.textContent = "";
  }

  if (signature) {
    signature.textContent = "";
    signature.hidden = true;
  }

  if (profileMotto) {
    profileMotto.textContent = "Good Conversations\nBrighter People.";
    profileMotto.hidden = false;
  }

  if (interests) {
    interests.replaceChildren();
    interests.hidden = true;
  }

  if (firstImpression) {
    firstImpression.hidden = false;
  }

  const firstImpressionLabel = document.getElementById(
    "display-first-impression-label",
  );

  const firstImpressionValue = document.getElementById(
    "display-first-impression-value",
  );

  if (firstImpressionLabel) {
    firstImpressionLabel.textContent = "First impression";
  }

  if (firstImpressionValue) {
    firstImpressionValue.textContent =
      "Give people an easy way to start talking with you.";
  }

  if (friends) {
    friends.textContent = "0";
  }

  const achievements = document.getElementById(
    "val-achievements",
  );

  if (achievements) {
    achievements.textContent = "0";
  }

  if (vibes) {
    vibes.textContent = "0";
  }

  updateAvatarVisuals(
    DEFAULT_AVATAR,
  );

  renderAchievementSummary({});
  renderConnectionSummary(null);
}

function getAuthFallbackProfile(user) {
  const fallbackName =
    user.isAnonymous
      ? user.displayName || "Utilizator"
      : !isAnonymousIdentityName(
            user.displayName,
          )
        ? user.displayName
        : (
            user.email?.split("@")[0] ||
            "Utilizator"
          );

  return {
    name: fallbackName,

    username: "",

    photoUrl:
      user.photoURL ||
      "",

    bio: "",

    signature: "",

    interests: [],

    firstImpression: {
      type: "ask_me",
      value: "",
    },

    friends_count: 0,
    vibes_count: 0,
    activeStatus: "online",
  };
}

function resolveOwnerProfile(
  data,
  user,
) {
  const storedProfile =
    data &&
    typeof data === "object"
      ? data
      : {};

  const authFallback =
    getAuthFallbackProfile(user);

  const storedName =
    typeof storedProfile.name ===
      "string"
      ? storedProfile.name.trim()
      : "";

  const storedPhotoUrl =
    typeof storedProfile.photoUrl ===
      "string"
      ? storedProfile.photoUrl.trim()
      : "";

  return {
    ...authFallback,
    ...storedProfile,

    name:
      user.isAnonymous
        ? (
            storedName ||
            authFallback.name
          )
        : (
            isAnonymousIdentityName(
              storedName,
            )
              ? authFallback.name
              : storedName
          ),

    photoUrl:
      isUsableProfilePhoto(
        storedPhotoUrl,
      )
        ? storedPhotoUrl
        : authFallback.photoUrl,
  };
}

function updateUI(data = {}) {
  renderProfilePresence(document.getElementById("profile-presence-badge"), data.activeStatus);
  const name =
    document.getElementById(
      "display-name",
    );

  if (name) {
    name.textContent =
      data.name ||
      "";
  }

  const username =
    document.getElementById(
      "display-username",
    );

  if (username) {
    const resolvedUsername =
      normalizeProfileUsername(
        data.username,
      );

    username.textContent = resolvedUsername
      ? `@${resolvedUsername}`
      : "";
    username.hidden = !resolvedUsername;
  }

  const bio =
    document.getElementById(
      "display-bio",
    );

  if (bio) {
    bio.textContent =
      data.bio ||
      "";
  }

  const signature =
    document.getElementById(
      "display-signature",
    );

  if (signature) {
    const value =
      typeof data.signature === "string"
        ? data.signature.trim()
        : "";

    signature.textContent = value;
    signature.hidden = !value;
  }

  const mottoElement =
    document.getElementById(
      "display-profile-motto",
    );

  if (mottoElement) {
    const mottoLabels = {
      good_people: "Good Conversations\nBrighter People.",
      stay_curious: "Stay Curious\nStay Kind.",
      real_connections: "Real Talks\nReal Connections.",
    };
    const motto = mottoLabels[data.profileMotto] || mottoLabels.good_people;

    mottoElement.textContent = motto;
    mottoElement.hidden = false;
  }

  const interests =
    document.getElementById(
      "display-interests",
    );

  if (interests) {
    const values = Array.isArray(data.interests)
      ? data.interests
          .map((value) => String(value || "").trim())
          .filter(Boolean)
          .slice(0, 3)
      : [];

    interests.replaceChildren();

    values.forEach((value) => {
      const chip = document.createElement("span");
      const icon = document.createElement("i");
      const label = document.createElement("span");
      const presentation = getInterestPresentation(value);

      chip.style.setProperty("--interest-color", presentation.color);
      icon.className = presentation.icon;
      icon.setAttribute("aria-hidden", "true");
      label.textContent = value;
      chip.append(icon, label);
      interests.appendChild(chip);
    });

    interests.hidden = values.length === 0;
  }

  const impression =
    data.firstImpression &&
    typeof data.firstImpression === "object"
      ? data.firstImpression
      : {};

  const impressionValue =
    typeof impression.value === "string"
      ? impression.value.trim()
      : "";

  const impressionLabels = {
    ask_me: ["edit_profile_impression_ask", "Ask me about…"],
    favorite_interest: ["edit_profile_impression_ask", "Ask me about…"],
    conversation_starter: ["edit_profile_impression_starter", "Conversation starter"],
    vibe: ["edit_profile_impression_vibe", "Current vibe"],
  };

  const impressionContainer =
    document.getElementById(
      "display-first-impression",
    );

  const impressionLabel =
    document.getElementById(
      "display-first-impression-label",
    );

  const impressionText =
    document.getElementById(
      "display-first-impression-value",
    );

  if (impressionContainer && impressionLabel && impressionText) {
    const [labelKey, fallbackLabel] =
      impressionLabels[impression.type] ||
      impressionLabels.ask_me;

    const translatedLabel =
      window.LanguageProvider?.getText?.(labelKey);

    impressionLabel.textContent =
      translatedLabel && translatedLabel !== labelKey
        ? translatedLabel
        : fallbackLabel;
    impressionText.textContent = impressionValue ||
      "Give people an easy way to start talking with you.";
    impressionContainer.hidden = false;
  }

  const friends =
    document.getElementById(
      "val-friends",
    );

  if (friends) {
    friends.textContent =
      String(
        data.friends_count ||
        0,
      );
  }

  const vibes =
    document.getElementById(
      "val-vibes",
    );

  if (vibes) {
    vibes.textContent =
      String(
        data.vibes_count ||
        0,
      );
  }

  updateAvatarVisuals(
    data.photoUrl,
  );
}

function configureProfileOptions(isVisitor) {
  const button = document.getElementById("btn-profile-settings");
  if (button) {
    button.hidden = !isVisitor;
    button.style.display = isVisitor ? "grid" : "none";
    button.onclick = isVisitor ? (event) => {
      event.stopPropagation();
      openSettingsModal("visitor");
    } : null;
  }
  // Do not carry an open visitor menu back into My Profile.
  const overlay = document.getElementById("modal-settings-overlay");
  if (overlay) overlay.style.display = "none";
}

function loadVisitorProfile(
  targetId,
) {
  const revision =
    ++visitorRequestRevision;

  activeProfileUserId = targetId;
  // Another person's connection list is private (rules: owner-only read).
  showPrivateConnectionSummary();

  configureProfileOptions(true);

  setupVisitorButtons(targetId);

  // Real connection state drives the buttons and private-profile access.
  const visitorConnection = connectionStatus(targetId);
  void visitorConnection.then((status) => {
    if (revision !== visitorRequestRevision || window.visitingProfileId !== targetId) return;
    bindVisitorConnection({
      primary: document.getElementById("btn-action-primary"),
      secondary: document.getElementById("btn-action-secondary"),
      targetUid: targetId,
      setActionButton,
      initialStatus: status,
      isCurrent: () => revision === visitorRequestRevision && window.visitingProfileId === targetId,
    });
  });

  // Settings > Visibility: a private profile shows only its name and username
  // to people who are not connected. Unknown = public, as before.
  const privateProfile = Promise.all([
    getDoc(doc(db, "user_visibility", targetId))
      .then((snapshot) => snapshot.exists() && snapshot.data()?.isPrivate === true)
      .catch(() => false),
    visitorConnection,
  ]).then(([isPrivate, status]) => isPrivate && status !== "connected");

  const profileReference = doc(db, "users_profile", targetId);
  profileUnsubscribe = onSnapshot(
    profileReference,
    async (snapshot) => {
      const isPrivate = await privateProfile;
      if (
        revision !== visitorRequestRevision ||
        window.visitingProfileId !== targetId
      ) return;

      if (snapshot.exists() && isPrivate) {
        const profile = snapshot.data();
        const english = window.LanguageProvider?.currentLang === "en";
        updateUI({
          name: profile.name || profile.displayName || "",
          username: profile.username || "",
          activeStatus: "offline",
          bio: english
            ? "This profile is private."
            : "Acest profil este privat.",
        });
        renderAchievementSummary({});
        window.setTimeout(forceProfileLayoutRefresh, 50);
        return;
      }

      if (snapshot.exists()) {
        const profile = snapshot.data();

        if (
          profile.accountStatus === "deactivated" ||
          profile.isDeactivated === true
        ) {
          configureProfileOptions(false);

          ["btn-action-primary", "btn-action-secondary"].forEach((id) => {
            const button = document.getElementById(id);

            if (button) button.style.display = "none";
          });

          updateUI({
            name: window.LanguageProvider?.getText?.("profile_deactivated_title") || "Account unavailable",
            username: "deactivated",
            activeStatus: "offline",
            bio: window.LanguageProvider?.getText?.("profile_deactivated_description") || "This account is temporarily deactivated.",
          });
          renderAchievementSummary({});
          return;
        }

        updateUI(profile);
        renderAchievementSummary(publicAchievementSummaryToStats(profile.achievementSummary));
      } else {
        updateUI({ name: "Utilizator Necunoscut", username: "necunoscut" });
        renderAchievementSummary({});
      }

      window.setTimeout(forceProfileLayoutRefresh, 50);
    },
    (error) => {
      if (revision !== visitorRequestRevision) return;
      console.error("Visitor profile loading failed:", error);
      renderAchievementSummary({});
    },
  );
}

function startRealTimeListener(user) {
  stopProfileListener();

  activeProfileUserId = user.uid;
  listenToProfileStats(user.uid);
  listenToConnections(user.uid);

  configureProfileOptions(false);

  // Incoming connection requests (accept / decline) under "Recent connections".
  if (!user.isAnonymous) mountConnectionInbox({
    anchor: document.getElementById("profile-connections-preview"),
    pill: document.getElementById("profile-new-requests"),
    isCurrent: () => activeProfileUserId === user.uid && !window.visitingProfileId,
    openProfile: (uid) => void window.VibeLinkNavigation?.openPage?.("profil", { userId: uid }),
  });

  const profileReference = doc(
    db,
    "users_profile",
    user.uid,
  );

  profileUnsubscribe = onSnapshot(
    profileReference,
    (snapshot) => {
      if (
        activeProfileUserId !==
          user.uid ||
        auth.currentUser?.uid !==
          user.uid
      ) {
        return;
      }

      const profile =
        snapshot.exists()
          ? resolveOwnerProfile(
              snapshot.data(),
              user,
            )
          : getAuthFallbackProfile(
              user,
            );
      if (
        !user.isAnonymous &&
        !usernameRepairAttempts.has(
          user.uid,
        )
      ) {
        usernameRepairAttempts.add(
          user.uid,
        );

        void ensureCurrentProfileUsername(
          user,
          snapshot.data()?.username,
        ).catch((error) => {
          console.warn(
            "Profile username assignment was deferred:",
            error,
          );
        });
      }

      updateUI(profile);

      window.setTimeout(
        forceProfileLayoutRefresh,
        50,
      );
    },
    (error) => {
      console.error(
        "Profile listener failed:",
        error,
      );

      if (
        activeProfileUserId !==
          user.uid ||
        auth.currentUser?.uid !==
          user.uid
      ) {
        return;
      }

      updateUI(
        getAuthFallbackProfile(user),
      );

      window.setTimeout(
        forceProfileLayoutRefresh,
        50,
      );
    },
  );
}

window.initProfileView =
  async function (
    targetUserId = null,
  ) {
    stopProfileListener();
    stopAuthListener();

    visitorRequestRevision += 1;

    setupModalLogic();
    bindProfileDashboardActions();
    window.setTimeout(
      forceProfileLayoutRefresh,
      50,
    );

    if (targetUserId) {
      clearProfileIdentity();

      window.visitingProfileId =
        targetUserId;

      void loadVisitorProfile(
        targetUserId,
      );

      return;
    }

    window.visitingProfileId = null;

    clearProfileIdentity();
    setupMyProfileButtons();

    authUnsubscribe =
      onAuthStateChanged(
        auth,
        (user) => {
          stopProfileListener();
          clearProfileIdentity();

          if (!user) {
            return;
          }

          activeProfileUserId =
            user.uid;

          startRealTimeListener(user);
        },
      );
  };

function setupMyProfileButtons() {
  const primaryButton =
    document.getElementById(
      "btn-action-primary",
    );

  const secondaryButton =
    document.getElementById(
      "btn-action-secondary",
    );

  const connectionsTitle = document.getElementById("profile-connections-title");
  const achievementsTitle = document.querySelector("#profile-achievements-title span");
  if (connectionsTitle) connectionsTitle.textContent = "Your Connections";
  if (achievementsTitle) achievementsTitle.textContent = "Your Achievements";

  if (primaryButton) {
    primaryButton.style.display = "inline-flex";
    setActionButton(
      primaryButton,
      "fa-solid fa-user-pen",
      "Edit profile",
      "action-btn-wide action-btn-wide--primary",
    );

    primaryButton.onclick =
      (event) => {
        event.stopPropagation();
        openProfileEditor("identity");
      };
  }

  if (secondaryButton) {
    setActionButton(
      secondaryButton,
      "fa-solid fa-share-nodes",
      "Share profile",
      "action-btn-wide",
    );

    secondaryButton.style.display =
      "inline-flex";

    secondaryButton.onclick = () => void shareVisibleProfile();
  }

  document.getElementById("profile-view-as-others")?.removeAttribute("hidden");
  document.getElementById("profile-edit-impression")?.removeAttribute("hidden");
}

function setupVisitorButtons() {
  const primaryButton =
    document.getElementById(
      "btn-action-primary",
    );

  const secondaryButton =
    document.getElementById(
      "btn-action-secondary",
    );

  const connectionsTitle = document.getElementById("profile-connections-title");
  const achievementsTitle = document.querySelector("#profile-achievements-title span");
  if (connectionsTitle) connectionsTitle.textContent = "Connections";
  if (achievementsTitle) achievementsTitle.textContent = "Achievements";

  if (primaryButton) {
    primaryButton.style.display =
      "inline-flex";

    setActionButton(
      primaryButton,
      "fa-solid fa-user-plus",
      "Connect",
      "action-btn-wide action-btn-wide--primary",
    );

    // Replaced by the real connection state (profile-connections.mjs).
    primaryButton.onclick = null;
  }

  if (secondaryButton) {
    setActionButton(
      secondaryButton,
      "fa-regular fa-message",
      "Message",
      "action-btn-wide",
    );

    // Direct messages do not exist yet: no placeholder button.
    secondaryButton.style.display =
      "none";

    secondaryButton.onclick = null;
  }

  document.getElementById("profile-view-as-others")?.setAttribute("hidden", "");
  document.getElementById("profile-edit-impression")?.setAttribute("hidden", "");
}

function setActionButton(button, iconClass, label, className) {
  const icon = document.createElement("i");
  const text = document.createElement("span");

  icon.className = iconClass;
  icon.setAttribute("aria-hidden", "true");
  text.textContent = label;
  button.replaceChildren(icon, text);
  button.className = className;
}

async function openProfileEditor(panel = "identity") {
  sessionStorage.setItem("settings_initial_tab", "edit-profile");
  sessionStorage.setItem("profile_editor_target", panel);

  if (window.VibeLinkNavigation?.openSettings) {
    try {
      await window.VibeLinkNavigation.openSettings({ tab: "edit-profile" });
      window.openProfileEditorPanel?.(panel);
    } catch (error) {
      console.warn("Profile editor navigation failed:", error);
    }
    return;
  }

  document.querySelector('[data-page="settings"]')?.click();
}

// A block made from a profile: stored in user_blocks (owner-only rules). Blocked people are
// never matched again and cannot connect; the block is listed in Settings > Blocked users.
async function blockVisitedProfile(targetId) {
  const user = auth.currentUser;
  const english = window.LanguageProvider?.currentLang === "en";
  const notify = (type, title) => window.VibeLinkNotifications?.showToast?.({ type, title });
  if (!user || !targetId || targetId === user.uid || !/^[A-Za-z0-9_-]{1,128}$/.test(targetId)) return;
  const question = english
    ? "Block this person? You will not be matched again and they cannot connect with you."
    : "Blochezi această persoană? Nu veți mai fi potriviți, iar ea nu se mai poate conecta cu tine.";
  if (!window.confirm(question)) return;
  const name = document.getElementById("display-name")?.textContent?.trim() || "";
  const username = (document.getElementById("display-username")?.textContent?.trim() || "").replace(/^@/, "");
  try {
    await setDoc(doc(db, "user_blocks", `${user.uid}_${targetId}`), {
      blockerId: user.uid,
      blockedId: targetId,
      blockedDisplayName: name.slice(0, 80),
      blockedUsername: username.slice(0, 40),
      blockedAt: serverTimestamp(),
    });
    notify("success", english ? "Blocked. You can undo it in Settings > Blocked users."
      : "Persoana a fost blocată. Poți anula din Setări > Conturi blocate.");
  } catch (error) {
    // The rules refuse a second write to an existing block: it is already in place.
    notify(error?.code === "permission-denied" ? "success" : "error", error?.code === "permission-denied"
      ? (english ? "This person is already blocked." : "Persoana este deja blocată.")
      : (english ? "The block could not be saved. Try again." : "Blocarea nu a putut fi salvată. Încearcă din nou."));
  }
}

// Saved > Links keeps the profile's app link (the same link as "Share profile").
async function saveVisitedProfile(targetId) {
  if (!targetId || !/^[A-Za-z0-9:_-]{1,128}$/.test(targetId) || targetId === auth.currentUser?.uid) return;
  const link = new URL("/app/app.html", window.location.origin);
  link.searchParams.set("profile", targetId);
  const name = document.getElementById("display-name")?.textContent?.trim() || "";
  const username = document.getElementById("display-username")?.textContent?.trim() || "";
  await saveWithToast({ type: "link", content: link.href, title: [name, username].filter(Boolean).join(" · ") || "VibeLink", source: "profile" });
}

async function shareVisibleProfile() {
  const name = document.getElementById("display-name")?.textContent?.trim() || "VibeLink profile";
  const username = document.getElementById("display-username")?.textContent?.trim() || "";
  const text = [name, username].filter(Boolean).join(" · ");
  const profileId = window.visitingProfileId || activeProfileUserId || auth.currentUser?.uid;
  const shareUrl = new URL(window.location.href);
  shareUrl.hash = "";
  shareUrl.search = "";
  if (profileId) shareUrl.searchParams.set("profile", profileId);

  try {
    if (navigator.share) {
      await navigator.share({ title: name, text, url: shareUrl.href });
    } else {
      await navigator.clipboard.writeText(`${text}\n${shareUrl.href}`);
      window.VibeLinkNotifications?.showToast?.({ type: "success", title: "Profile link copied." });
    }
  } catch (error) {
    if (error?.name !== "AbortError") {
      console.warn("Profile sharing was not available:", error);
    }
  }
}

function bindProfileDashboardActions() {
  const openPage = (pageId) => {
    if (window.VibeLinkNavigation?.openPage) {
      void window.VibeLinkNavigation.openPage(pageId);
      return;
    }

    document.querySelector(`[data-page="${pageId}"]`)?.click();
  };
  const openHome = () => openPage("home");
  const openAchievements = () => {
    if (!window.visitingProfileId) openPage("achievements");
  };
  const openPeople = () => window.openSearchDrawer?.();

  const backButton = document.getElementById("profile-back-button");
  if (backButton) {
    backButton.onclick = () => {
      if (window.visitingProfileId) {
        void window.initProfileView();
      } else {
        openHome();
      }
    };
  }

  ["profile-achievements-metric", "profile-view-achievements"].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.onclick = openAchievements;
  });

  ["profile-connections-metric", "profile-view-connections", "profile-find-people"].forEach((id) => {
    const button = document.getElementById(id);
    if (button) button.onclick = openPeople;
  });

  const editImpression = document.getElementById("profile-edit-impression");
  if (editImpression) editImpression.onclick = () => openProfileEditor("impression");

  const viewAsOthers = document.getElementById("profile-view-as-others");
  if (viewAsOthers) {
    viewAsOthers.onclick = () => {
      if (auth.currentUser?.uid) void window.initProfileView(auth.currentUser.uid);
    };
  }
}

function setupModalLogic() {
  if (window.hasGlobalModalListener) {
    return;
  }

  document.addEventListener(
    "click",
    (event) => {
      const overlay =
        document.getElementById(
          "modal-settings-overlay",
        );

      if (
        !overlay ||
        overlay.style.display ===
          "none" ||
        overlay.style.display ===
          ""
      ) {
        return;
      }

      const modalBox =
        overlay.querySelector(
          ".modal-content-box",
        );

      const settingsButton =
        document.getElementById(
          "btn-profile-settings",
        );

      const clickedInside =
        modalBox?.contains(
          event.target,
        );

      const clickedGear =
        settingsButton?.contains(
          event.target,
        );

      if (
        !clickedInside &&
        !clickedGear
      ) {
        overlay.style.display =
          "none";
      }
    },
    true,
  );

  window.addEventListener(
    "popstate",
    () => {
      const overlay =
        document.getElementById(
          "modal-settings-overlay",
        );

      if (overlay) {
        overlay.style.display =
          "none";
      }
    },
  );

  window.hasGlobalModalListener = true;
}

function openSettingsModal(type) {
  const overlay =
    document.getElementById(
      "modal-settings-overlay",
    );

  const list =
    document.getElementById(
      "modal-options-list",
    );

  if (!overlay || !list) {
    return;
  }

  list.replaceChildren();

  let options = [];

  if (type === "owner") {
    // "Apps and websites" was a placeholder alert (no such feature): removed.
    options = [
      {
        text: "QR code",

        action: () => {
          overlay.style.display =
            "none";

          const profileContainer =
            document.getElementById(
              "profil-view",
            );

          if (!profileContainer) {
            return;
          }

          fetch(
            "/frontend/qr/qr.html",
          )
            .then(
              (response) =>
                response.text(),
            )
            .then((html) => {
              profileContainer.innerHTML =
                html;

              if (
                !document.querySelector(
                  'link[href="/frontend/qr/qr.style.css"]',
                )
              ) {
                const link =
                  document.createElement(
                    "link",
                  );

                link.rel =
                  "stylesheet";

                link.href =
                  "/frontend/qr/qr.style.css";

                document.head
                  .appendChild(link);
              }

              const existingScript =
                document.querySelector(
                  'script[src="/frontend/qr/qr.script.js"]',
                );

              if (!existingScript) {
                const script =
                  document.createElement(
                    "script",
                  );

                script.src =
                  "/frontend/qr/qr.script.js";

                script.type =
                  "module";

                script.onload =
                  () => {
                    window
                      .initQRView?.();
                  };

                document.body
                  .appendChild(script);
              } else {
                window.initQRView?.();
              }
            })
            .catch((error) => {
              console.error(
                "QR page loading failed:",
                error,
              );
            });
        },
      },
      {
        text: "Notifications",

        action: () => {
          overlay.style.display =
            "none";

          sessionStorage.setItem(
            "settings_initial_tab",
            "notifications",
          );

          document
            .querySelector(
              '[data-page="settings"]',
            )
            ?.click();
        },
      },
      {
        text:
          "Settings and privacy",

        action: () => {
          overlay.style.display =
            "none";

          sessionStorage.removeItem(
            "settings_initial_tab",
          );

          document
            .querySelector(
              '[data-page="settings"]',
            )
            ?.click();
        },
      },
      {
        text: "Log Out",
        isDanger: true,

        action: async () => {
          overlay.style.display =
            "none";

          let toastContainer =
            document.getElementById(
              "achievement-toast-container",
            );

          if (!toastContainer) {
            toastContainer =
              document.createElement(
                "div",
              );

            toastContainer.id =
              "achievement-toast-container";

            document.body.appendChild(
              toastContainer,
            );
          }

          const toast =
            document.createElement(
              "div",
            );

          toast.className =
            "achievement-toast";

          toast.style.borderColor =
            "#ff3b30";

          toast.style.boxShadow =
            "0 10px 30px rgba(0,0,0,0.4), 0 0 20px rgba(255,59,48,0.3)";

          const language =
            localStorage.getItem(
              "appLang",
            ) ||
            "ro";

          const toastText =
            language === "en"
              ? "Logging out..."
              : "Deconectare...";

          toast.innerHTML = `
            <div
              class="toast-icon-wrap"
              style="
                background: rgba(255, 59, 48, 0.15);
              "
            >
              <i
                class="fa-solid fa-arrow-right-from-bracket"
                style="
                  color: #ff3b30;
                  filter: drop-shadow(0 0 5px #ff3b30);
                "
              ></i>
            </div>

            <div class="toast-text-wrap">
              <span
                class="toast-title"
                data-i18n="profile_logging_out"
              ></span>
            </div>
          `;

          toast.querySelector(
            ".toast-title",
          ).textContent = toastText;

          toastContainer.appendChild(
            toast,
          );

          window.requestAnimationFrame(
            () => {
              toast.classList.add(
                "show",
              );
            },
          );

          window.setTimeout(
            async () => {
              try {
                const currentUser =
                  auth.currentUser;

                if (
                  currentUser &&
                  !currentUser.isAnonymous
                ) {
                  await closeCurrentSecuritySession(
                    currentUser,
                  );
                }

                stopProfileListener();
                stopAuthListener();

                await signOut(auth);

                window.location.replace(
                  "../login/index.html",
                );
              } catch (error) {
                console.error(
                  "Profile logout failed:",
                  error,
                );

                const errorText =
                  language === "en"
                    ? "Logout could not be completed. Try again."
                    : "Deconectarea nu a putut fi finalizată. Încearcă din nou.";

                toast.classList.remove(
                  "show",
                );
                toast.remove();

                window.VibeLinkNotifications
                  ?.showToast?.({
                    type: "error",
                    title: errorText,
                  });
              }
            },
            1500,
          );
        },
      },
    ];
  } else {
    // Real actions on another person's profile (they used to show placeholder alerts).
    const targetId = window.visitingProfileId;
    const english = window.LanguageProvider?.currentLang === "en";
    options = [
      {
        text: english ? "Block" : "Blochează",
        isDanger: true,
        action: () => void blockVisitedProfile(targetId),
      },
      {
        text: english ? "Report" : "Raportează",
        isDanger: true,
        action: () => void window.VibeLinkNavigation?.openSettings?.({ tab: "report_issue" }),
      },
      {
        text: english ? "Share profile" : "Distribuie profilul",
        action: () => void shareVisibleProfile(),
      },
      {
        text: english ? "Save profile" : "Salvează profilul",
        action: () => void saveVisitedProfile(targetId),
      },
    ];
  }

  options.forEach((option) => {
    const item =
      document.createElement("li");

    item.textContent =
      option.text;

    item.className =
      "modal-item";

    if (option.isDanger) {
      item.classList.add(
        "danger-text",
      );
    }

    item.onclick =
      (event) => {
        event.stopPropagation();

        option.action();

        if (
          option.text !==
          "Log Out"
        ) {
          overlay.style.display =
            "none";
        }
      };

    list.appendChild(item);
  });

  overlay.style.display = "block";
}

function forceProfileLayoutRefresh() {
  const wrapper =
    document.getElementById(
      "profile-isolated-scope",
    );

  if (wrapper) {
    void wrapper.offsetHeight;
  }
}

window.destroyProfileView =
  function () {
    visitorRequestRevision += 1;

    stopProfileListener();
    stopAuthListener();

    activeProfileUserId = null;
    window.visitingProfileId = null;
  };
