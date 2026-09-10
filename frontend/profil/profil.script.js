import {
  auth,
  db,
} from "../login/firebase-config.js";

import {
  doc,
  getDoc,
  onSnapshot,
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
} from "../profile_identity.runtime.js";

const DEFAULT_AVATAR =
  "../assets/default_avatar.png";

const GENERATED_ANONYMOUS_NAME_PATTERN =
  /^(Swift|Bright|Clever|Wild|Silent|Golden|Shadow|Frost|Storm|Mystic)(Panda|Eagle|Ghost|Phoenix|Comet|Viking|Wolf|Dragon|Raven|Titan)\d+$/i;

let profileUnsubscribe = null;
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
}

function stopAuthListener() {
  authUnsubscribe?.();
  authUnsubscribe = null;
}

function updateAvatarVisuals(url) {
  const image =
    document.getElementById(
      "display-avatar",
    );

  if (!image) {
    return;
  }

  const finalSource =
    typeof url === "string" &&
    url.trim() &&
    !/default_(?:profile_pic|avatar)\.png/i
      .test(url)
      ? url
      : DEFAULT_AVATAR;

  const revealImage = () => {
    image.classList.add("loaded");
    image.style.display = "block";
  };

  image.onload = revealImage;

  image.onerror = () => {
    image.onerror = null;

    if (
      image.getAttribute("src") !==
      DEFAULT_AVATAR
    ) {
      image.src = DEFAULT_AVATAR;
      return;
    }

    revealImage();
  };

  if (
    image.getAttribute("src") !==
    finalSource
  ) {
    image.src = finalSource;
  }

  if (
    image.complete &&
    image.naturalWidth > 0
  ) {
    revealImage();
  }
}

function clearProfileIdentity() {
  activeProfileUserId = null;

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

  if (interests) {
    interests.replaceChildren();
    interests.hidden = true;
  }

  if (firstImpression) {
    firstImpression.hidden = true;
  }

  if (friends) {
    friends.textContent = "0";
  }

  if (vibes) {
    vibes.textContent = "0";
  }

  updateAvatarVisuals(
    DEFAULT_AVATAR,
  );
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

  const interests =
    document.getElementById(
      "display-interests",
    );

  if (interests) {
    const values = Array.isArray(data.interests)
      ? data.interests
          .map((value) => String(value || "").trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

    interests.replaceChildren();

    values.forEach((value) => {
      const chip = document.createElement("span");

      chip.textContent = value;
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
    favorite_interest: ["edit_profile_impression_interest", "Favorite interest"],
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
    impressionText.textContent = impressionValue;
    impressionContainer.hidden = !impressionValue;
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

async function loadVisitorProfile(
  targetId,
) {
  const revision =
    ++visitorRequestRevision;

  const settingsButton =
    document.getElementById(
      "btn-profile-settings",
    );

  if (settingsButton) {
    settingsButton.style.display =
      "block";

    settingsButton.className =
      "fa-solid fa-ellipsis settings-icon";

    settingsButton.onclick =
      (event) => {
        event.stopPropagation();

        openSettingsModal(
          "visitor",
        );
      };
  }

  setupVisitorButtons(targetId);

  try {
    const snapshot =
      await getDoc(
        doc(
          db,
          "users_profile",
          targetId,
        ),
      );

    if (
      revision !==
        visitorRequestRevision ||
      window.visitingProfileId !==
        targetId
    ) {
      return;
    }

    if (snapshot.exists()) {
      const profile = snapshot.data();

      if (
        profile.accountStatus === "deactivated" ||
        profile.isDeactivated === true
      ) {
        if (settingsButton) {
          settingsButton.style.display = "none";
        }

        [
          "btn-action-primary",
          "btn-action-secondary",
        ].forEach((id) => {
          const button = document.getElementById(id);

          if (button) {
            button.style.display = "none";
          }
        });

        updateUI({
          name:
            window.LanguageProvider?.getText?.(
              "profile_deactivated_title",
            ) || "Account unavailable",
          username: "deactivated",
          bio:
            window.LanguageProvider?.getText?.(
              "profile_deactivated_description",
            ) || "This account is temporarily deactivated.",
        });

        return;
      }

      updateUI(profile);
    } else {
      updateUI({
        name:
          "Utilizator Necunoscut",

        username:
          "necunoscut",
      });
    }

    window.setTimeout(
      forceProfileLayoutRefresh,
      50,
    );
  } catch (error) {
    console.error(
      "Visitor profile loading failed:",
      error,
    );
  }
}

function startRealTimeListener(user) {
  stopProfileListener();

  const settingsButton =
    document.getElementById(
      "btn-profile-settings",
    );

  if (settingsButton) {
    settingsButton.style.display =
      "block";

    settingsButton.className =
      "fa-solid fa-gear settings-icon";

    settingsButton.onclick =
      (event) => {
        event.stopPropagation();

        openSettingsModal(
          "owner",
        );
      };
  }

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
      const storedUsername = String(
        snapshot.data()?.username || "",
      ).trim().replace(/^@/, "");
      const normalizedUsername =
        normalizeProfileUsername(
          storedUsername,
        );

      if (
        !user.isAnonymous &&
        (
          !normalizedUsername ||
          normalizedUsername !== storedUsername
        ) &&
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

  if (primaryButton) {
    primaryButton.textContent =
      "Editare profil";

    primaryButton.className =
      "action-btn-wide";

    primaryButton.onclick =
      (event) => {
        event.stopPropagation();

        sessionStorage.setItem(
          "settings_initial_tab",
          "edit-profile",
        );

        document
          .querySelector(
            '[data-page="settings"]',
          )
          ?.click();
      };
  }

  if (secondaryButton) {
    secondaryButton.textContent =
      "Arhivă";

    secondaryButton.className =
      "action-btn-wide";

    secondaryButton.style.display =
      "block";

    secondaryButton.onclick =
      () => {
        alert(
          "Arhivă (În curând)",
        );
      };
  }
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

  if (primaryButton) {
    primaryButton.style.display =
      "block";

    primaryButton.textContent =
      "Adaugă Prieten";

    primaryButton.className =
      "action-btn-wide";

    primaryButton.onclick =
      () => {
        alert(
          "Cerere de prietenie trimisă!",
        );

        primaryButton.textContent =
          "Cerere Trimisă";

        primaryButton.className =
          "action-btn-wide request-sent-mode";
      };
  }

  if (secondaryButton) {
    secondaryButton.textContent =
      "Mesaj";

    secondaryButton.className =
      "action-btn-wide";

    secondaryButton.style.display =
      "block";

    secondaryButton.onclick =
      () => {
        alert(
          "Mesaje (În curând)",
        );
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
    options = [
      {
        text:
          "Apps and websites",

        action: () => {
          alert(
            "Aplicații și site-uri web (În curând)",
          );
        },
      },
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
    options = [
      {
        text: "Block",
        isDanger: true,

        action: () => {
          alert(
            "Blocare utilizator...",
          );
        },
      },
      {
        text: "Restrict",
        isDanger: true,

        action: () => {
          alert(
            "Restricționare...",
          );
        },
      },
      {
        text: "Report",
        isDanger: true,

        action: () => {
          alert(
            "Raportare...",
          );
        },
      },
      {
        text: "Share to...",

        action: () => {
          alert("Share clicked");
        },
      },
      {
        text:
          "About this account",

        action: () => {
          alert("About clicked");
        },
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
