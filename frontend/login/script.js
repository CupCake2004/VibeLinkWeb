import {
  auth,
  db,
  googleProvider,
} from "./firebase-config.js";

import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  sendEmailVerification,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  getIdTokenResult,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  collection,
  addDoc,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

const DEFAULT_ANDROID_AVATAR =
  "https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media";

const DEFAULT_TIME_BANK = 30;

let verificationPollInterval = null;
let isRegistering = false;
let isAuthenticating = false;
let isRedirecting = false;

const GENERATED_ANONYMOUS_NAME_PATTERN =
  /^(Swift|Bright|Clever|Wild|Silent|Golden|Shadow|Frost|Storm|Mystic)(Panda|Eagle|Ghost|Phoenix|Comet|Viking|Wolf|Dragon|Raven|Titan)\d+$/i;

function isDefaultAvatar(value) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return true;
  }

  return /default_(?:profile_pic|avatar)\.png/i
    .test(value);
}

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

function getRegisteredAuthIdentity(
  user,
  authMethod,
) {
  const googleProfile =
    user.providerData.find(
      (provider) =>
        provider.providerId ===
        "google.com",
    );

  const emailName =
    user.email?.split("@")[0]?.trim() ||
    "User";

  const isGoogleSession =
    authMethod === "google.com";

  const name =
    isGoogleSession
      ? (
          googleProfile?.displayName?.trim() ||
          (
            !isAnonymousIdentityName(
              user.displayName,
            )
              ? user.displayName?.trim()
              : ""
          ) ||
          emailName
        )
      : emailName;

  const photoUrl =
    isGoogleSession
      ? (
          googleProfile?.photoURL ||
          user.photoURL ||
          DEFAULT_ANDROID_AVATAR
        )
      : DEFAULT_ANDROID_AVATAR;

  return {
    name,
    photoUrl,
  };
}

async function sendNotification(
  targetUserId,
  title,
  body,
  type,
) {
  try {
    await addDoc(
      collection(db, "notifications"),
      {
        userId: targetUserId,
        title,
        body,
        type,
        read: false,
        timestamp: serverTimestamp(),
      },
    );
  } catch (error) {
    console.error(
      "Notification delivery failed:",
      error,
    );
  }
}

async function getPublicIP() {
  try {
    const response = await fetch(
      "https://api.ipify.org?format=json",
    );

    const data = await response.json();

    return data.ip;
  } catch {
    return "Unknown";
  }
}

function getOS() {
  let os = "Unknown OS";

  if (
    navigator.userAgent.indexOf("Win") !== -1
  ) {
    os = "Windows";
  }

  if (
    navigator.userAgent.indexOf("Mac") !== -1
  ) {
    os = "MacOS";
  }

  if (
    navigator.userAgent.indexOf("Linux") !== -1
  ) {
    os = "Linux";
  }

  if (
    navigator.userAgent.indexOf("Android") !== -1
  ) {
    os = "Android";
  }

  if (
    navigator.userAgent.indexOf("iPhone") !== -1
  ) {
    os = "iOS";
  }

  return os;
}

async function getActiveAuthMethod(user) {
  if (!user) {
    return "unknown";
  }

  if (user.isAnonymous) {
    return "anonymous";
  }

  try {
    const tokenResult =
      await getIdTokenResult(user);

    const providerId =
      tokenResult.signInProvider ||
      tokenResult.claims
        ?.firebase
        ?.sign_in_provider;

    if (providerId) {
      return providerId;
    }
  } catch (error) {
    console.warn(
      "Could not read the active authentication provider:",
      error,
    );
  }

  return (
    user.providerData[0]?.providerId ||
    "password"
  );
}

function redirectToApp() {
  if (isRedirecting) {
    return;
  }

  isRedirecting = true;

  window.location.replace(
    "../app/app.html",
  );
}

document.addEventListener(
  "DOMContentLoaded",
  async () => {
    fetch("login_visual.html")
      .then((response) => response.text())
      .then((html) => {
        const placeholder =
          document.getElementById(
            "visual-placeholder",
          );

        if (!placeholder) {
          return;
        }

        placeholder.innerHTML = html;

        if (
          window.LanguageProvider &&
          typeof window.LanguageProvider
            .translatePage === "function"
        ) {
          window.LanguageProvider
            .translatePage();
        }

        if (
          typeof window.initLoginVisual ===
          "function"
        ) {
          window.initLoginVisual();
        }
      })
      .catch((error) => {
        console.error(
          "Login visual loading failed:",
          error,
        );
      });

    const keysToRemove = [
      "appLang",
      "appCurrency",
      "appCountryCode",
      "dailyLimit",
      "explicitContentSettings",
      "notificationSettings",
      "accountSecurityState",
      "app_user_name",
      "app_user_avatar",
    ];

    keysToRemove.forEach((key) => {
      localStorage.removeItem(key);
    });

    const socialLoginView =
      document.getElementById(
        "social-login-view",
      );

    const emailFormView =
      document.getElementById(
        "email-form-view",
      );

    const registerFormView =
      document.getElementById(
        "register-form-view",
      );

    const forgotPasswordView =
      document.getElementById(
        "forgot-password-view",
      );

    const verifyEmailView =
      document.getElementById(
        "verify-email-view",
      );

    const loader =
      document.getElementById("loader");

    function showLoader(show) {
      if (!loader) {
        return;
      }

      loader.classList.toggle(
        "hidden",
        !show,
      );
    }

    function showToast(
      message,
      type = "error",
    ) {
      const container =
        document.getElementById(
          "toast-container",
        );

      if (!container) {
        alert(message);
        return;
      }

      const toast =
        document.createElement("div");

      toast.className =
        `custom-toast ${type}`;

      let iconClass =
        "fa-circle-exclamation";

      let color = "#ff3b30";

      if (type === "success") {
        iconClass = "fa-circle-check";
        color = "#34c759";
      } else if (type === "info") {
        iconClass = "fa-circle-info";
        color = "#007aff";
      }

      toast.innerHTML = `
        <div
          class="toast-icon-wrap"
          style="background: ${color}20;"
        >
          <i
            class="fa-solid ${iconClass}"
            style="
              color: ${color};
              filter: drop-shadow(0 0 5px ${color});
            "
          ></i>
        </div>

        <div class="toast-text-wrap">
          <span class="toast-title"></span>
        </div>
      `;

      toast.querySelector(
        ".toast-title",
      ).textContent = message;

      container.appendChild(toast);

      window.requestAnimationFrame(() => {
        window.setTimeout(() => {
          toast.classList.add("show");
        }, 10);
      });

      window.setTimeout(() => {
        toast.classList.remove("show");

        toast.addEventListener(
          "transitionend",
          () => {
            toast.remove();
          },
          {
            once: true,
          },
        );
      }, 4000);
    }

    onAuthStateChanged(
      auth,
      async (user) => {
        if (
          !user ||
          isRegistering ||
          isAuthenticating ||
          isRedirecting
        ) {
          return;
        }

        if (
          !user.isAnonymous &&
          !user.emailVerified
        ) {
          console.warn(
            "Unverified session detected. Signing out automatically.",
          );

          await signOut(auth);

          return;
        }

        await createOrUpdateUserProfile(
          user,
        );

        redirectToApp();
      },
    );

    async function detectLocationAndDefaults() {
      try {
        const response = await fetch(
          "https://ipapi.co/json/",
        );

        const data =
          await response.json();

        return {
          country:
            data.country_name ||
            "United States",

          country_code:
            data.country_code ||
            "US",

          currency:
            data.currency ||
            "USD",

          language:
            data.country_code === "RO" ||
            data.country_code === "MD"
              ? "ro"
              : "en",
        };
      } catch {
        return {
          country: "United States",
          country_code: "US",
          currency: "USD",
          language: "en",
        };
      }
    }

    function generateRandomNameAndroidStyle() {
      const adjectives = [
        "Swift",
        "Bright",
        "Clever",
        "Wild",
        "Silent",
        "Golden",
      ];

      const nouns = [
        "Panda",
        "Eagle",
        "Ghost",
        "Phoenix",
        "Comet",
        "Viking",
      ];

      const adjective =
        adjectives[
          Math.floor(
            Math.random() *
            adjectives.length,
          )
        ];

      const noun =
        nouns[
          Math.floor(
            Math.random() *
            nouns.length,
          )
        ];

      const number =
        Math.floor(
          Math.random() * 1000,
        ) + 1;

      return `${adjective}${noun}${number}`;
    }

    async function createOrUpdateUserProfile(
      user,
    ) {
      const userRef = doc(
        db,
        "users",
        user.uid,
      );

      const profileRef = doc(
        db,
        "users_profile",
        user.uid,
      );

      const settingsRef = doc(
        db,
        "user_settings",
        user.uid,
      );

      const securityRef = doc(
        db,
        "user_security",
        user.uid,
      );

      const visibilityRef = doc(
        db,
        "user_visibility",
        user.uid,
      );

      const homeRef = doc(
        db,
        "home",
        user.uid,
      );

      try {
        const [
          userSnapshot,
          profileSnapshot,
          homeSnapshot,
        ] = await Promise.all([
          getDoc(userRef),
          getDoc(profileRef),
          getDoc(homeRef),
        ]);

        const authMethod =
          await getActiveAuthMethod(user);

        const existingUserData =
          userSnapshot.exists()
            ? userSnapshot.data()
            : {};

        const wasAnonymousAccount =
          existingUserData.accountType ===
            "anonymous" ||
          existingUserData.auth_method ===
            "anonymous";

        const registeredIdentity =
          getRegisteredAuthIdentity(
            user,
            authMethod,
          );

        let name = "User";

        let photoUrl =
          DEFAULT_ANDROID_AVATAR;

        if (user.isAnonymous) {
          name =
            generateRandomNameAndroidStyle();
        } else if (user.photoURL) {
          name =
            registeredIdentity.name;

          photoUrl =
            registeredIdentity.photoUrl;
        } else if (user.email) {
          name =
            registeredIdentity.name;

          photoUrl =
            registeredIdentity.photoUrl;
        }

        const userAccountData = {
          uid: user.uid,

          email:
            user.email ||
            null,

          accountType:
            user.isAnonymous
              ? "anonymous"
              : "registered",

          last_auth_method:
            authMethod,
        };

        if (
          !existingUserData.createdAt
        ) {
          userAccountData.createdAt =
            serverTimestamp();
        }

        if (
          typeof existingUserData
            .is2FAEnabled !==
          "boolean"
        ) {
          userAccountData.is2FAEnabled =
            false;
        }

        await setDoc(
          userRef,
          userAccountData,
          {
            merge: true,
          },
        );

        if (!profileSnapshot.exists()) {
          await setDoc(
            profileRef,
            {
              name,
              photoUrl,

              bio:
                "Hey there! I am using VibeLink.",

              website: "",

              gender:
                "unspecified",

              showSuggestions:
                true,

              lastUpdated:
                serverTimestamp(),
            },
            {
              merge: true,
            },
          );
        } else {
          const profileData =
            profileSnapshot.data();

          const storedName =
            typeof profileData.name ===
              "string"
              ? profileData.name.trim()
              : "";

          const storedPhotoUrl =
            typeof profileData.photoUrl ===
              "string"
              ? profileData.photoUrl.trim()
              : "";

          if (user.isAnonymous) {
            name =
              storedName ||
              name;

            photoUrl =
              storedPhotoUrl ||
              photoUrl;
          } else {
            const hasAnonymousProfileIdentity =
              wasAnonymousAccount ||
              isAnonymousIdentityName(
                storedName,
              );

            const shouldRepairName =
              hasAnonymousProfileIdentity;

            const shouldRepairPhoto =
              hasAnonymousProfileIdentity ||
              isDefaultAvatar(
                storedPhotoUrl,
              );

            name =
              shouldRepairName
                ? registeredIdentity.name
                : storedName;

            photoUrl =
              shouldRepairPhoto
                ? registeredIdentity.photoUrl
                : storedPhotoUrl;

            if (
              name !== storedName ||
              photoUrl !== storedPhotoUrl
            ) {
              await setDoc(
                profileRef,
                {
                  name,
                  photoUrl,

                  lastUpdated:
                    serverTimestamp(),
                },
                {
                  merge: true,
                },
              );
            }
          }
        }

        if (!user.isAnonymous) {
          const authProfileUpdate = {
            displayName:
              name,
          };

          if (!isDefaultAvatar(photoUrl)) {
            authProfileUpdate.photoURL =
              photoUrl;
          } else if (
            isDefaultAvatar(user.photoURL)
          ) {
            authProfileUpdate.photoURL =
              null;
          }

          const shouldUpdateAuthName =
            user.displayName !==
            authProfileUpdate.displayName;

          const shouldUpdateAuthPhoto =
            Object.prototype
              .hasOwnProperty.call(
                authProfileUpdate,
                "photoURL",
              ) &&
            user.photoURL !==
              authProfileUpdate.photoURL;

          if (
            shouldUpdateAuthName ||
            shouldUpdateAuthPhoto
          ) {
            try {
              await updateProfile(
                user,
                authProfileUpdate,
              );
            } catch (error) {
              console.warn(
                "Firebase Auth profile synchronization failed:",
                error,
              );
            }
          }
        }

        const settingsSnapshot =
          await getDoc(settingsRef);

        if (!settingsSnapshot.exists()) {
          const defaults =
            await detectLocationAndDefaults();

          await setDoc(
            settingsRef,
            {
              language:
                defaults.language,

              currency:
                defaults.currency,

              country:
                defaults.country,

              country_code:
                defaults.country_code,

              theme: "light",

              explicit_content: {
                isEnabled: false,
                filterLevel: null,
              },

              notifications: {
                master: true,
                vib_general: true,
                vib_app: true,
                vib_messages: true,
              },

              daily_limit: 0,
              auto_detected: true,
            },
          );

          localStorage.setItem(
            "appLang",
            defaults.language,
          );

          localStorage.setItem(
            "appCurrency",
            defaults.currency,
          );
        }

        const securitySnapshot =
          await getDoc(securityRef);

        if (!securitySnapshot.exists()) {
          const realIP =
            await getPublicIP();

          await setDoc(
            securityRef,
            {
              real_ip: realIP,
              real_os: getOS(),

              auth_method:
                authMethod,

              first_login:
                serverTimestamp(),
            },
          );
        }

        const visibilitySnapshot =
          await getDoc(visibilityRef);

        if (!visibilitySnapshot.exists()) {
          await setDoc(
            visibilityRef,
            {
              isPrivate: false,

              updatedAt:
                serverTimestamp(),
            },
          );
        }

        if (!homeSnapshot.exists()) {
          await setDoc(
            homeRef,
            {
              email:
                user.email ||
                null,

              displayName:
                name,

              photoURL:
                photoUrl,

              currentStreak:
                0,

              lastDailyQuest:
                null,

              lastValidActivity:
                null,

              lastStreakUpdate:
                new Date(0),

              lastLoginDate:
                new Date()
                  .toISOString(),

              timeBank:
                DEFAULT_TIME_BANK,

              createdAt:
                serverTimestamp(),

              themePreference:
                "system",

              recentHistory:
                [],
            },
          );

          await sendNotification(
            user.uid,
            "Bun venit pe VibeLink! 🎉",
            "Ne bucurăm să te avem în comunitate. Fii primul care sparge gheața în secțiunea Live Feed!",
            "system",
          );
        } else {
          const homeData = {
            lastLoginDate:
              new Date()
                .toISOString(),
          };

          if (!user.isAnonymous) {
            homeData.email =
              user.email ||
              null;

            homeData.displayName =
              name;

            homeData.photoURL =
              photoUrl;
          }

          await updateDoc(
            homeRef,
            homeData,
          );
        }
      } catch (error) {
        console.error(
          "Profile initialization failed:",
          error,
        );
      }
    }

    const handleLogin =
      async (method) => {
        if (isAuthenticating) {
          return;
        }

        isAuthenticating = true;
        showLoader(true);

        try {
          let result;

          if (method === "anon") {
            result =
              await signInAnonymously(auth);
          } else if (
            method === "google"
          ) {
            googleProvider
              .setCustomParameters({
                prompt:
                  "select_account",
              });

            result =
              await signInWithPopup(
                auth,
                googleProvider,
              );
          }

          if (result?.user) {
            await createOrUpdateUserProfile(
              result.user,
            );

            redirectToApp();
          }
        } catch (error) {
          isAuthenticating = false;

          let message =
            error.message;

          if (
            error.code ===
            "auth/account-exists-with-different-credential"
          ) {
            message =
              "This email is already registered with another sign-in method. Use the original method for this account.";
          }

          showToast(
            message,
            "error",
          );

          showLoader(false);
        }
      };

    const handleEmailAuth =
      async (event) => {
        event.preventDefault();

        if (isAuthenticating) {
          return;
        }

        const email =
          document
            .getElementById("email")
            .value
            .trim();

        const password =
          document.getElementById(
            "password",
          ).value;

        isAuthenticating = true;
        showLoader(true);

        try {
          const result =
            await signInWithEmailAndPassword(
              auth,
              email,
              password,
            );

          if (!result?.user) {
            throw new Error(
              "The authenticated user is unavailable.",
            );
          }

          if (
            !result.user.emailVerified
          ) {
            await signOut(auth);

            isAuthenticating = false;

            showToast(
              "Please verify your email address. Check your inbox or spam folder.",
              "error",
            );

            showLoader(false);

            return;
          }

          await createOrUpdateUserProfile(
            result.user,
          );

          redirectToApp();
        } catch (error) {
          isAuthenticating = false;

          let message =
            error.message;

          if (
            error.code ===
            "auth/invalid-email"
          ) {
            message =
              "Invalid email format.";
          }

          if (
            error.code ===
              "auth/user-not-found" ||
            error.code ===
              "auth/wrong-password" ||
            error.code ===
              "auth/invalid-credential"
          ) {
            message =
              "Invalid email or password.";
          }

          showToast(
            message,
            "error",
          );

          showLoader(false);
        }
      };

    const handleRegisterAuth =
      async (event) => {
        event.preventDefault();

        const honeypot =
          document.getElementById(
            "reg-honeypot",
          );

        if (
          honeypot &&
          honeypot.value !== ""
        ) {
          return;
        }

        const email =
          document
            .getElementById("reg-email")
            .value
            .trim();

        const password =
          document.getElementById(
            "reg-password",
          ).value;

        const passwordInput =
          document.getElementById(
            "reg-password",
          );

        passwordInput?.dispatchEvent(
          new Event("input"),
        );

        const lengthRegex = /.{6,}/;
        const upperRegex = /[A-Z]/;
        const lowerRegex = /[a-z]/;

        const numberSymbolRegex =
          /[0-9\W_]/;

        if (
          !lengthRegex.test(password) ||
          !upperRegex.test(password) ||
          !lowerRegex.test(password) ||
          !numberSymbolRegex.test(
            password,
          )
        ) {
          showToast(
            "Please check the password requirements marked in red.",
            "error",
          );

          return;
        }

        showLoader(true);
        isRegistering = true;

        try {
          const result =
            await createUserWithEmailAndPassword(
              auth,
              email,
              password,
            );

          if (!result?.user) {
            throw new Error(
              "The registered user is unavailable.",
            );
          }

          await createOrUpdateUserProfile(
            result.user,
          );

          await sendEmailVerification(
            result.user,
          );

          registerFormView
            ?.classList
            .add("hidden");

          verifyEmailView
            ?.classList
            .remove("hidden");

          document
            .getElementById("email-form")
            ?.reset();

          document
            .getElementById("register-form")
            ?.reset();

          showLoader(false);

          verificationPollInterval =
            window.setInterval(
              async () => {
                if (!auth.currentUser) {
                  return;
                }

                await auth.currentUser
                  .reload();

                if (
                  !auth.currentUser
                    .emailVerified
                ) {
                  return;
                }

                window.clearInterval(
                  verificationPollInterval,
                );

                verificationPollInterval =
                  null;

                await signOut(auth);

                isRegistering = false;

                verifyEmailView
                  ?.classList
                  .add("hidden");

                emailFormView
                  ?.classList
                  .remove("hidden");

                showToast(
                  "Email verified successfully! You can now log in.",
                  "success",
                );
              },
              3000,
            );
        } catch (error) {
          isRegistering = false;

          let message =
            error.message;

          if (
            error.code ===
            "auth/email-already-in-use"
          ) {
            message =
              "This email is already registered. Use the original sign-in method for this account.";
          } else if (
            error.code ===
            "auth/invalid-email"
          ) {
            message =
              "Invalid email format.";
          } else if (
            error.code ===
            "auth/weak-password"
          ) {
            message =
              "Password is too weak.";
          } else if (
            error.code ===
            "auth/missing-password"
          ) {
            message =
              "Please enter a password.";
          } else if (
            message.includes("Firebase:")
          ) {
            message =
              "Registration failed. Please check your details.";
          }

          showToast(
            message,
            "error",
          );

          showLoader(false);
        }
      };

    const handleForgotPassword =
      async (event) => {
        event.preventDefault();

        const email =
          document
            .getElementById("forgot-email")
            .value
            .trim();

        if (!email) {
          showToast(
            "Please enter your email address.",
            "error",
          );

          return;
        }

        showLoader(true);

        try {
          await sendPasswordResetEmail(
            auth,
            email,
          );

          showToast(
            "Password reset link sent! Please check your email.",
            "success",
          );

          document
            .getElementById("forgot-form")
            ?.reset();

          forgotPasswordView
            ?.classList
            .add("hidden");

          emailFormView
            ?.classList
            .remove("hidden");

          showLoader(false);
        } catch (error) {
          let message =
            error.message;

          if (
            error.code ===
            "auth/invalid-email"
          ) {
            message =
              "Invalid email format.";
          }

          if (
            error.code ===
            "auth/user-not-found"
          ) {
            message =
              "No user found with this email.";
          }

          showToast(
            message,
            "error",
          );

          showLoader(false);
        }
      };

    document
      .getElementById(
        "anonymous-signin-btn",
      )
      ?.addEventListener(
        "click",
        () => {
          void handleLogin("anon");
        },
      );

    document
      .getElementById(
        "google-signin-btn",
      )
      ?.addEventListener(
        "click",
        () => {
          void handleLogin("google");
        },
      );

    document
      .getElementById("email-form")
      ?.addEventListener(
        "submit",
        handleEmailAuth,
      );

    document
      .getElementById("register-form")
      ?.addEventListener(
        "submit",
        handleRegisterAuth,
      );

    document
      .getElementById("forgot-form")
      ?.addEventListener(
        "submit",
        handleForgotPassword,
      );

    document
      .getElementById(
        "email-signin-btn",
      )
      ?.addEventListener(
        "click",
        () => {
          socialLoginView
            ?.classList
            .add("hidden");

          emailFormView
            ?.classList
            .remove("hidden");
        },
      );

    document
      .getElementById(
        "back-to-social-btn",
      )
      ?.addEventListener(
        "click",
        () => {
          emailFormView
            ?.classList
            .add("hidden");

          socialLoginView
            ?.classList
            .remove("hidden");
        },
      );

    document
      .getElementById(
        "toggle-register-btn",
      )
      ?.addEventListener(
        "click",
        (event) => {
          event.preventDefault();

          emailFormView
            ?.classList
            .add("hidden");

          registerFormView
            ?.classList
            .remove("hidden");
        },
      );

    document
      .getElementById(
        "back-to-login-btn",
      )
      ?.addEventListener(
        "click",
        (event) => {
          event.preventDefault();

          registerFormView
            ?.classList
            .add("hidden");

          emailFormView
            ?.classList
            .remove("hidden");
        },
      );

    document
      .getElementById(
        "forgot-password-btn",
      )
      ?.addEventListener(
        "click",
        (event) => {
          event.preventDefault();

          emailFormView
            ?.classList
            .add("hidden");

          forgotPasswordView
            ?.classList
            .remove("hidden");
        },
      );

    document
      .getElementById(
        "back-to-login-from-forgot-btn",
      )
      ?.addEventListener(
        "click",
        (event) => {
          event.preventDefault();

          forgotPasswordView
            ?.classList
            .add("hidden");

          emailFormView
            ?.classList
            .remove("hidden");
        },
      );

    document
      .querySelectorAll(
        ".toggle-pass-btn",
      )
      .forEach((button) => {
        button.addEventListener(
          "click",
          (event) => {
            event.preventDefault();

            const input =
              button
                .closest(
                  ".password-wrapper",
                )
                ?.querySelector("input");

            const icon =
              button.querySelector("i");

            if (!input || !icon) {
              return;
            }

            const showPassword =
              input.type === "password";

            input.type =
              showPassword
                ? "text"
                : "password";

            icon.className =
              showPassword
                ? "fa-solid fa-eye-slash"
                : "fa-solid fa-eye";
          },
        );
      });

    const passwordOverlay =
      document.getElementById(
        "password-overlay",
      );

    const registrationPasswordInput =
      document.getElementById(
        "reg-password",
      );

    const suggestedText =
      document.getElementById(
        "overlay-suggested-password",
      );

    const useSuggestedButton =
      document.getElementById(
        "overlay-use-suggested-btn",
      );

    const useOwnButton =
      document.getElementById(
        "overlay-use-own-btn",
      );

    const strengthContainer =
      document.getElementById(
        "password-strength-container",
      );

    const strengthFill =
      document.getElementById(
        "strength-fill",
      );

    const criterionLength =
      document.getElementById(
        "crit-length",
      );

    const criterionUpper =
      document.getElementById(
        "crit-upper",
      );

    const criterionLower =
      document.getElementById(
        "crit-lower",
      );

    const criterionNumber =
      document.getElementById(
        "crit-number",
      );

    if (
      registrationPasswordInput &&
      passwordOverlay
    ) {
      registrationPasswordInput
        .addEventListener(
          "input",
          () => {
            const value =
              registrationPasswordInput
                .value;

            let score = 0;

            strengthContainer
              ?.classList
              .remove("hidden");

            const lengthRegex =
              /.{6,}/;

            const upperRegex =
              /[A-Z]/;

            const lowerRegex =
              /[a-z]/;

            const numberSymbolRegex =
              /[0-9\W_]/;

            const criteria = [
              {
                valid:
                  lengthRegex.test(value),

                element:
                  criterionLength,
              },
              {
                valid:
                  upperRegex.test(value),

                element:
                  criterionUpper,
              },
              {
                valid:
                  lowerRegex.test(value),

                element:
                  criterionLower,
              },
              {
                valid:
                  numberSymbolRegex
                    .test(value),

                element:
                  criterionNumber,
              },
            ];

            criteria.forEach(
              ({
                valid,
                element,
              }) => {
                if (element) {
                  element.className =
                    valid
                      ? "valid"
                      : "invalid";
                }

                if (valid) {
                  score += 1;
                }
              },
            );

            const strengthStates = {
              0: {
                width: "0%",
                color: "",
              },
              1: {
                width: "25%",
                color: "#F44336",
              },
              2: {
                width: "50%",
                color: "#FF9800",
              },
              3: {
                width: "75%",
                color: "#FFEB3B",
              },
              4: {
                width: "100%",
                color: "#4CAF50",
              },
            };

            const strengthState =
              strengthStates[score];

            if (strengthFill) {
              strengthFill.style.width =
                strengthState.width;

              strengthFill.style
                .backgroundColor =
                strengthState.color;
            }

            if (!value) {
              strengthContainer
                ?.classList
                .add("hidden");
            }
          },
        );

      registrationPasswordInput
        .addEventListener(
          "focus",
          () => {
            if (
              registrationPasswordInput
                .value
            ) {
              strengthContainer
                ?.classList
                .remove("hidden");

              return;
            }

            const characters =
              "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";

            let password = "";

            for (
              let index = 0;
              index < 16;
              index += 1
            ) {
              password +=
                characters.charAt(
                  Math.floor(
                    Math.random() *
                    characters.length,
                  ),
                );
            }

            if (suggestedText) {
              suggestedText.textContent =
                password;
            }

            passwordOverlay
              .classList
              .add("active");

            registrationPasswordInput
              .blur();
          },
        );

      useSuggestedButton
        ?.addEventListener(
          "click",
          (event) => {
            event.preventDefault();

            registrationPasswordInput
              .value =
              suggestedText
                ?.textContent ||
              "";

            registrationPasswordInput
              .type = "text";

            const icon =
              registrationPasswordInput
                .parentElement
                ?.querySelector(
                  ".toggle-pass-btn i",
                );

            if (icon) {
              icon.className =
                "fa-solid fa-eye-slash";
            }

            passwordOverlay
              .classList
              .remove("active");

            registrationPasswordInput
              .dispatchEvent(
                new Event("input"),
              );
          },
        );

      useOwnButton
        ?.addEventListener(
          "click",
          (event) => {
            event.preventDefault();

            passwordOverlay
              .classList
              .remove("active");

            window.setTimeout(() => {
              const currentValue =
                registrationPasswordInput
                  .value;

              registrationPasswordInput
                .value = " ";

              registrationPasswordInput
                .focus();

              registrationPasswordInput
                .value = currentValue;
            }, 10);
          },
        );
    }

    const daySelect =
      document.getElementById(
        "reg-dob-day",
      );

    if (daySelect) {
      for (
        let day = 1;
        day <= 31;
        day += 1
      ) {
        const option =
          document.createElement(
            "option",
          );

        option.value =
          String(day);

        option.textContent =
          String(day);

        daySelect.appendChild(option);
      }
    }

    const yearSelect =
      document.getElementById(
        "reg-dob-year",
      );

    if (yearSelect) {
      const currentYear =
        new Date().getFullYear();

      for (
        let year = currentYear;
        year >= 1905;
        year -= 1
      ) {
        const option =
          document.createElement(
            "option",
          );

        option.value =
          String(year);

        option.textContent =
          String(year);

        yearSelect.appendChild(option);
      }
    }
  },
);
