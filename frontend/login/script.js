import { app, auth, db } from "./firebase-config.js";

import {
    createMfaChallengeController,
} from "./mfa_challenge.script.js";

import {
    createAccountRecoveryController,
} from "./account_recovery.script.js?v=20260830-mfa-recovery";

import {
    ensureVisibilityPolicy,
} from "../visibility/visibility.service.js";

import {
    cancelAccountDeletion,
    isAccountDeletionPending,
} from "../account_deletion.runtime.js";

import {
    refreshRememberedDeviceAfterMfa,
    registerRememberedDevice,
    signInWithRememberedDevice,
} from "../remembered_device.runtime.js?v=20260820-1";

import {
    ensureCurrentProfileUsername,
} from "../profile_identity.runtime.js?v=20260912-human-usernames";

import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    signInAnonymously,
    sendEmailVerification,
    signOut,
    onAuthStateChanged,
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

import {
    getFunctions,
    httpsCallable,
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";

const DEFAULT_ANDROID_AVATAR =
    "https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media";

const DEFAULT_TIME_BANK = 30;
const PASSWORD_MIN_LENGTH = 8;
const VERIFICATION_POLL_DELAY = 4000;
const RESEND_COOLDOWN_DELAY = 30000;
const EMAIL_CHANGE_PENDING_KEY =
    "vibelink_email_change_pending";
const EMAIL_CHANGE_PENDING_MAX_AGE_MS =
    24 * 60 * 60 * 1000;
const PENDING_APP_TOAST_KEY =
    "vibelink_pending_app_toast";

const accountLifecycleFunctions =
    getFunctions(app, "us-central1");

const reactivateAccountRuntime =
    httpsCallable(
        accountLifecycleFunctions,
        "reactivateAccount",
    );

const GENERATED_ANONYMOUS_NAME_PATTERN =
    /^(Swift|Bright|Clever|Wild|Silent|Golden|Shadow|Frost|Storm|Mystic)(Panda|Eagle|Ghost|Phoenix|Comet|Viking|Wolf|Dragon|Raven|Titan)\d+$/i;

let verificationPollInterval = null;
let resendCooldownTimeout = null;
let authObserverUnsubscribe = null;
let isRegistering = false;
let isAuthenticating = false;
let isAwaitingVerification = false;
let isRedirecting = false;
let isVerificationCheckRunning = false;
let rememberedDeviceCandidate = null;
let isRememberingDevice = false;
let accountLifecycleViewHandler = null;
let accountDeletionViewHandler = null;
let accountLifecycleErrorHandler = null;

function getPendingEmailChange() {
    try {
        const value = JSON.parse(
            localStorage.getItem(
                EMAIL_CHANGE_PENDING_KEY,
            ) || "null",
        );

        const requestedAt = Number(
            value?.requestedAt,
        );

        if (
            !value?.uid ||
            !value?.newEmail ||
            !Number.isFinite(requestedAt) ||
            Date.now() - requestedAt >
                EMAIL_CHANGE_PENDING_MAX_AGE_MS
        ) {
            localStorage.removeItem(
                EMAIL_CHANGE_PENDING_KEY,
            );

            return null;
        }

        return value;
    } catch (error) {
        localStorage.removeItem(
            EMAIL_CHANGE_PENDING_KEY,
        );

        return null;
    }
}

function clearPendingEmailChange() {
    localStorage.removeItem(
        EMAIL_CHANGE_PENDING_KEY,
    );
}

// Terms v1.0: VibeLink is for people aged 18 or older. Change this value if the owner
// chooses a different minimum age (and update the Terms and Privacy Policy with it).
const MINIMUM_SIGNUP_AGE = 18;

function ageOnDate(isoDate, today = new Date()) {
    const [year, month, day] = String(isoDate).split("-").map(Number);
    let age = today.getUTCFullYear() - year;
    if (today.getUTCMonth() + 1 < month || (today.getUTCMonth() + 1 === month && today.getUTCDate() < day)) age -= 1;
    return age;
}

function registerMinimumAgeTexts() {
    const tables = window.LanguageProvider?.translations;
    if (!tables) return;
    Object.assign(tables.ro ||= {}, { auth_minimum_age: `Trebuie să ai cel puțin ${MINIMUM_SIGNUP_AGE} ani pentru a folosi VibeLink.` });
    Object.assign(tables.en ||= {}, { auth_minimum_age: `You must be at least ${MINIMUM_SIGNUP_AGE} years old to use VibeLink.` });
}

function getText(key) {
    const provider = window.LanguageProvider;

    if (provider && typeof provider.getText === "function") {
        const translatedValue = provider.getText(key);

        if (
            typeof translatedValue === "string" &&
            translatedValue.trim()
        ) {
            return translatedValue;
        }
    }

    return key;
}

function translateCurrentPage() {
    const provider = window.LanguageProvider;

    if (
        provider &&
        typeof provider.translatePage === "function"
    ) {
        provider.translatePage();
    }
}

function isDefaultAvatar(value) {
    if (
        typeof value !== "string" ||
        !value.trim()
    ) {
        return true;
    }

    return /default_(?:profile_pic|avatar)\.png/i.test(value);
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
        normalized.startsWith("anonymous_") ||
        normalized.startsWith("anonim_") ||
        GENERATED_ANONYMOUS_NAME_PATTERN.test(value.trim())
    );
}

function getRegisteredAuthIdentity(
    user,
    registrationData = null,
) {
    const registrationName = registrationData
        ? `${registrationData.firstName} ${registrationData.lastName}`.trim()
        : "";

    const emailName =
        user.email?.split("@")[0]?.trim() ||
        "User";

    const name =
        registrationName ||
        (!isAnonymousIdentityName(user.displayName)
            ? user.displayName?.trim()
            : "") ||
        emailName;

    return {
        name,
        photoUrl:
            user.photoURL ||
            DEFAULT_ANDROID_AVATAR,
    };
}

function isSupportedAuthSession(user) {
    if (!user || user.isAnonymous) {
        return true;
    }

    return (
        user.providerData.length > 0 &&
        user.providerData.every(
            (provider) =>
                provider.providerId === "password",
        )
    );
}

function getActiveAuthMethod(user) {
    if (!user) {
        return "unknown";
    }

    return user.isAnonymous
        ? "anonymous"
        : "password";
}

async function redirectToApp() {
    if (isRedirecting) {
        return;
    }

    isRedirecting = true;

    try {
        const user = auth.currentUser;

        if (await openAccountReactivationIfNeeded(user)) {
            isRedirecting = false;
            return;
        }

        window.location.replace(
            "../app/app.html",
        );
    } catch (error) {
        isRedirecting = false;

        console.error(
            "Account lifecycle could not be checked:",
            error,
        );

        accountLifecycleErrorHandler?.();
    }
}

async function openAccountReactivationIfNeeded(user) {
    if (!user || user.isAnonymous) {
        return false;
    }

    const [
        lifecycleSnapshot,
        deletionRequestSnapshot,
    ] = await Promise.all([
        getDoc(
            doc(
                db,
                "user_account_lifecycle",
                user.uid,
            ),
        ),
        getDoc(
            doc(
                db,
                "account_deletion_requests",
                user.uid,
            ),
        ),
    ]);

    if (
        !lifecycleSnapshot.exists() &&
        !deletionRequestSnapshot.exists()
    ) {
        return false;
    }

    const lifecycleData =
        lifecycleSnapshot.data() || {};
    const deletionRequestData =
        deletionRequestSnapshot.data() || {};

    const hasActiveDeletionRequest =
        deletionRequestData.status ===
            "pending_deletion" &&
        deletionRequestData.schemaVersion === 3;

    if (hasActiveDeletionRequest) {
        accountDeletionViewHandler?.(
            user,
            {
                ...lifecycleData,
                ...deletionRequestData,
                status: "pending_deletion",
            },
        );

        return true;
    }

    if (
        isAccountDeletionPending(
            lifecycleData?.status,
        )
    ) {
        accountDeletionViewHandler?.(
            user,
            lifecycleData,
        );

        return true;
    }

    if (lifecycleData?.status !== "deactivated") {
        return false;
    }

    accountLifecycleViewHandler?.(
        user,
        lifecycleData,
    );

    return true;
}

function queueAppToast(
    titleKey,
    bodyKey,
    category = "success",
) {
    try {
        window.sessionStorage.setItem(
            PENDING_APP_TOAST_KEY,
            JSON.stringify({
                titleKey,
                bodyKey,
                category,
                createdAt: Date.now(),
            }),
        );
    } catch (error) {
        console.warn(
            "Post-login notification could not be queued.",
            error,
        );
    }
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

        if (!response.ok) {
            return "Unknown";
        }

        const data = await response.json();

        return data.ip || "Unknown";
    } catch (error) {
        console.warn(
            "Public IP detection failed:",
            error,
        );

        return "Unknown";
    }
}

function getOS() {
    const userAgent = navigator.userAgent;

    if (userAgent.includes("Android")) {
        return "Android";
    }

    if (
        userAgent.includes("iPhone") ||
        userAgent.includes("iPad")
    ) {
        return "iOS";
    }

    if (userAgent.includes("Win")) {
        return "Windows";
    }

    if (userAgent.includes("Mac")) {
        return "MacOS";
    }

    if (userAgent.includes("Linux")) {
        return "Linux";
    }

    return "Unknown OS";
}

async function detectLocationAndDefaults() {
    try {
        const response = await fetch(
            "https://ipapi.co/json/",
        );

        if (!response.ok) {
            throw new Error(
                "Location request failed.",
            );
        }

        const data = await response.json();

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
    } catch (error) {
        console.warn(
            "Location detection failed:",
            error,
        );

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
    registrationData = null,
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
            getActiveAuthMethod(user);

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
                registrationData,
            );

        let name = user.isAnonymous
            ? generateRandomNameAndroidStyle()
            : registeredIdentity.name;

        let photoUrl = user.isAnonymous
            ? DEFAULT_ANDROID_AVATAR
            : registeredIdentity.photoUrl;

        const userAccountData = {
            uid: user.uid,
            email: user.email || null,

            accountType: user.isAnonymous
                ? "anonymous"
                : "registered",

            last_auth_method: authMethod,
        };

        if (!existingUserData.createdAt) {
            userAccountData.createdAt =
                serverTimestamp();
        }

        if (
            typeof existingUserData.is2FAEnabled !==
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
            const newProfileData = {
                name,
                photoUrl,
                bio: "",
                website: "",

                gender:
                    registrationData?.gender ||
                    "unspecified",

                showSuggestions: true,
                lastUpdated: serverTimestamp(),
            };

            if (registrationData) {
                newProfileData.firstName =
                    registrationData.firstName;

                newProfileData.lastName =
                    registrationData.lastName;

            }

            await setDoc(
                profileRef,
                newProfileData,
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
                name = storedName || name;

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
                    !storedName ||
                    hasAnonymousProfileIdentity;

                const shouldRepairPhoto =
                    !storedPhotoUrl ||
                    hasAnonymousProfileIdentity ||
                    isDefaultAvatar(
                        storedPhotoUrl,
                    );

                name = shouldRepairName
                    ? registeredIdentity.name
                    : storedName;

                photoUrl = shouldRepairPhoto
                    ? registeredIdentity.photoUrl
                    : storedPhotoUrl;

                const profileRepairData = {};

                if (name !== storedName) {
                    profileRepairData.name =
                        name;
                }

                if (
                    photoUrl !==
                    storedPhotoUrl
                ) {
                    profileRepairData.photoUrl =
                        photoUrl;
                }

                if (registrationData) {
                    profileRepairData.firstName =
                        registrationData.firstName;

                    profileRepairData.lastName =
                        registrationData.lastName;

                    profileRepairData.gender =
                        registrationData.gender;
                }

                if (
                    Object.keys(
                        profileRepairData,
                    ).length > 0
                ) {
                    profileRepairData.lastUpdated =
                        serverTimestamp();

                    await setDoc(
                        profileRef,
                        profileRepairData,
                        {
                            merge: true,
                        },
                    );
                }
            }
        }

        if (!user.isAnonymous) {
            if (
                user.emailVerified ||
                user.phoneNumber
            ) {
                try {
                    await ensureCurrentProfileUsername(
                        user,
                        profileSnapshot.data()?.username,
                    );
                } catch (error) {
                    console.warn(
                        "Canonical profile username assignment was deferred:",
                        error,
                    );
                }
            }

            const authProfileUpdate = {
                displayName: name,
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
                Object.prototype.hasOwnProperty.call(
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

        // The exact birth date is private: users_profile can be read by any signed-in
        // account, so it is kept in the owner-only users/{uid}/private/identity document.
        if (registrationData?.dateOfBirth) {
            await setDoc(
                doc(db, "users", user.uid, "private", "identity"),
                {
                    dateOfBirth: registrationData.dateOfBirth,
                    updatedAt: serverTimestamp(),
                },
                { merge: true },
            ).catch((error) => {
                console.warn("Private identity could not be saved:", error);
            });
        }

        const settingsSnapshot =
            await getDoc(settingsRef);

        if (!settingsSnapshot.exists()) {
            const defaults =
                await detectLocationAndDefaults();

            // The rules require the update stamps with language and currency;
            // without them this first write was refused and the rest of the
            // account setup (security, visibility, home, welcome) never ran.
            const initialSettings = {
                language: defaults.language,
                languageUpdatedAt: serverTimestamp(),
                currency: defaults.currency,
                currencyUpdatedAt: serverTimestamp(),
                country: defaults.country,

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
            };

            try {
                await setDoc(settingsRef, initialSettings);
            } catch (settingsError) {
                // A detected currency outside the supported list is refused by
                // the rules: keep the language, never block the account setup.
                delete initialSettings.currency;
                delete initialSettings.currencyUpdatedAt;
                await setDoc(settingsRef, initialSettings).catch((error) => {
                    console.warn("Initial settings could not be saved:", error);
                });
            }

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

            await setDoc(securityRef, {
                real_ip: realIP,
                real_os: getOS(),
                auth_method: authMethod,
                first_login: serverTimestamp(),
            });
        }

        await ensureVisibilityPolicy(user.uid);

        if (!homeSnapshot.exists()) {
            await setDoc(homeRef, {
                email: user.email || null,
                displayName: name,
                photoURL: photoUrl,
                currentStreak: 0,
                lastDailyQuest: null,
                lastValidActivity: null,
                lastStreakUpdate: new Date(0),

                lastLoginDate:
                    new Date().toISOString(),

                timeBank: DEFAULT_TIME_BANK,
                createdAt: serverTimestamp(),
                themePreference: "system",
                recentHistory: [],
            });

            await sendNotification(
                user.uid,

                getText(
                    "notification_welcome_title",
                ),

                getText(
                    "notification_welcome_body",
                ),

                "system",
            );
        } else {
            const homeData = {
                lastLoginDate:
                    new Date().toISOString(),
            };

            if (!user.isAnonymous) {
                homeData.email =
                    user.email || null;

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

document.addEventListener(
    "DOMContentLoaded",
    () => {
        const views = {
            entry:
                document.getElementById(
                    "entry-view",
                ),

            login:
                document.getElementById(
                    "login-view",
                ),

            register:
                document.getElementById(
                    "register-view",
                ),

            forgot:
                document.getElementById(
                    "forgot-password-view",
                ),

            verify:
                document.getElementById(
                    "verify-email-view",
                ),

            mfa:
                document.getElementById(
                    "mfa-view",
                ),

            rememberDevice:
                document.getElementById(
                    "remember-device-view",
                ),

            reactivateAccount:
                document.getElementById(
                    "reactivate-account-view",
                ),

            pendingDeletion:
                document.getElementById(
                    "pending-deletion-view",
                ),
        };

        const authPanel =
            document.querySelector(
                ".auth-panel",
            );

        const loader =
            document.getElementById(
                "loader",
            );

        const emailForm =
            document.getElementById(
                "email-form",
            );

        const registerForm =
            document.getElementById(
                "register-form",
            );

        const verificationEmail =
            document.getElementById(
                "verification-email",
            );

        const resendVerificationButton =
            document.getElementById(
                "resend-verification-btn",
            );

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

        const strengthCriteria = {
            length:
                document.getElementById(
                    "crit-length",
                ),

            upper:
                document.getElementById(
                    "crit-upper",
                ),

            lower:
                document.getElementById(
                    "crit-lower",
                ),

            number:
                document.getElementById(
                    "crit-number",
                ),
        };

        let hasPasswordPromptBeenShown =
            false;

        let viewportResizeFrame = null;

        const customSelectControllers =
            new Map();

        function fitLoginViewport() {
            const layout =
                document.querySelector(
                    ".split-layout",
                );

            if (!layout) {
                return;
            }

            layout.style.width = "100vw";
            layout.style.height = "100dvh";

            window.requestAnimationFrame(
                () => {
                    const layoutRect =
                        layout.getBoundingClientRect();

                    const widthRatio =
                        layoutRect.width /
                        window.innerWidth;

                    const heightRatio =
                        layoutRect.height /
                        window.innerHeight;

                    if (
                        widthRatio > 0 &&
                        widthRatio < 0.98
                    ) {
                        layout.style.width =
                            `${100 / widthRatio}vw`;
                    }

                    if (
                        heightRatio > 0 &&
                        heightRatio < 0.98
                    ) {
                        layout.style.height =
                            `${100 / heightRatio}dvh`;
                    }
                },
            );
        }

        function scheduleViewportFit() {
            if (viewportResizeFrame) {
                window.cancelAnimationFrame(
                    viewportResizeFrame,
                );
            }

            viewportResizeFrame =
                window.requestAnimationFrame(
                    () => {
                        viewportResizeFrame =
                            null;

                        fitLoginViewport();
                    },
                );
        }

        function showLoader(show) {
            if (!loader) {
                return;
            }

            if (show) {
                closePasswordPrompt();
                closeAllCustomSelects();
            }

            loader.classList.toggle(
                "hidden",
                !show,
            );

            loader.setAttribute(
                "aria-hidden",
                String(!show),
            );

            authPanel?.setAttribute(
                "aria-busy",
                String(show),
            );

            document.body.classList.toggle(
                "is-auth-loading",
                show,
            );
        }

        function showView(viewName) {
            Object.values(views).forEach(
                (view) => {
                    view?.classList.add(
                        "hidden",
                    );
                },
            );

            views[viewName]?.classList.remove(
                "hidden",
            );

            authPanel?.scrollTo({
                top: 0,
                behavior: "smooth",
            });
        }

        function showToast(
            translationKey,
            type = "error",
        ) {
            const container =
                document.getElementById(
                    "toast-container",
                );

            if (!container) {
                return;
            }

            const toast =
                document.createElement(
                    "div",
                );

            toast.className =
                `custom-toast ${type}`;

            let iconClass =
                "fa-circle-exclamation";

            if (type === "success") {
                iconClass =
                    "fa-circle-check";
            } else if (type === "info") {
                iconClass =
                    "fa-circle-info";
            }

            const iconWrapper =
                document.createElement(
                    "div",
                );

            iconWrapper.className =
                "toast-icon-wrap";

            const icon =
                document.createElement(
                    "i",
                );

            icon.className =
                `fa-solid ${iconClass}`;

            icon.setAttribute(
                "aria-hidden",
                "true",
            );

            const message =
                document.createElement(
                    "span",
                );

            message.className =
                "toast-title";

            message.textContent =
                getText(translationKey);

            iconWrapper.appendChild(icon);

            toast.append(
                iconWrapper,
                message,
            );

            container.appendChild(toast);

            window.requestAnimationFrame(
                () => {
                    window.setTimeout(() => {
                        toast.classList.add(
                            "show",
                        );
                    }, 10);
                },
            );

            window.setTimeout(() => {
                toast.classList.remove(
                    "show",
                );

                toast.addEventListener(
                    "transitionend",
                    () => {
                        toast.remove();
                    },
                    {
                        once: true,
                    },
                );
            }, 4500);
        }

        function maskAccountEmail(value) {
            const [name = "", domain = ""] =
                String(value || "").split("@");

            if (!domain) {
                return "";
            }

            return `${name.slice(0, 1)}${"*".repeat(
                Math.max(4, name.length - 1),
            )}@${domain}`;
        }

        function formatAccountLifecycleDate(value) {
            const date =
                typeof value?.toDate === "function"
                    ? value.toDate()
                    : value
                      ? new Date(value)
                      : null;

            if (
                !date ||
                Number.isNaN(date.getTime())
            ) {
                return "";
            }

            const locale =
                document.documentElement.lang
                    ?.toLowerCase()
                    .startsWith("ro")
                    ? "ro-RO"
                    : "en-US";

            return date.toLocaleString(locale, {
                dateStyle: "medium",
                timeStyle: "short",
            });
        }

        accountLifecycleViewHandler = (user) => {
            rememberedDeviceCandidate = null;
            isAuthenticating = false;
            showLoader(false);

            const email = document.getElementById(
                "reactivate-account-email",
            );

            if (email) {
                email.textContent = maskAccountEmail(
                    user?.email,
                );
            }

            showView("reactivateAccount");
        };

        accountDeletionViewHandler = (
            user,
            lifecycleData,
        ) => {
            rememberedDeviceCandidate = null;
            isAuthenticating = false;
            showLoader(false);

            const email = document.getElementById(
                "pending-deletion-email",
            );
            const deadline = document.getElementById(
                "pending-deletion-deadline",
            );

            if (email) {
                email.textContent = maskAccountEmail(
                    user?.email,
                );
            }

            if (deadline) {
                const formatted =
                    formatAccountLifecycleDate(
                        lifecycleData
                            ?.deletionEligibleAt,
                    );

                deadline.textContent = formatted
                    ? getText(
                          "pending_deletion_deadline_label",
                      ).replace("{date}", formatted)
                    : getText(
                          "pending_deletion_deadline_fallback",
                      );
            }

            showView("pendingDeletion");
        };

        accountLifecycleErrorHandler = () => {
            isAuthenticating = false;
            showLoader(false);

            void signOut(auth).catch((error) => {
                console.warn("The account session could not be closed:", error);
            }).finally(() => {
                showView("login");
                showToast(
                    "reactivate_account_state_error",
                    "error",
                );
            });
        };

        async function refreshRememberedBrowserAfterLifecycleResume(
            user,
        ) {
            try {
                await refreshRememberedDeviceAfterMfa(
                    user,
                );
            } catch (error) {
                console.warn(
                    "Remembered-browser context could not be refreshed after restoring account access.",
                    error,
                );
            }
        }

        async function handleAccountReactivation() {
            const button = document.getElementById(
                "reactivate-account-confirm-btn",
            );
            const label = button?.querySelector("span");
            const icon = button?.querySelector("i");

            if (!auth.currentUser || button?.disabled) {
                return;
            }

            if (button) {
                button.disabled = true;
                button.setAttribute("aria-busy", "true");
            }

            if (label) {
                label.textContent = getText(
                    "reactivate_account_working",
                );
            }

            if (icon) {
                icon.className =
                    "fa-solid fa-spinner fa-spin";
            }

            try {
                await reactivateAccountRuntime({
                    language:
                        document.documentElement.lang ||
                        "en",
                });

                await refreshRememberedBrowserAfterLifecycleResume(
                    auth.currentUser,
                );

                queueAppToast(
                    "reactivate_account_toast_title",
                    "reactivate_account_toast_body",
                );

                isRedirecting = true;
                window.location.replace(
                    "../app/app.html",
                );
            } catch (error) {
                console.error(
                    "Account reactivation failed:",
                    error,
                );

                if (button) {
                    button.disabled = false;
                    button.setAttribute(
                        "aria-busy",
                        "false",
                    );
                }

                if (label) {
                    label.textContent = getText(
                        "reactivate_account_confirm",
                    );
                }

                if (icon) {
                    icon.className =
                        "fa-solid fa-arrow-right";
                }

                showToast(
                    "reactivate_account_error",
                    "error",
                );
            }
        }

        async function handleAccountDeletionCancellation() {
            const button = document.getElementById(
                "pending-deletion-cancel-btn",
            );
            const label = button?.querySelector("span");
            const icon = button?.querySelector("i");

            if (!auth.currentUser || button?.disabled) {
                return;
            }

            if (button) {
                button.disabled = true;
                button.setAttribute("aria-busy", "true");
            }

            if (label) {
                label.textContent = getText(
                    "pending_deletion_cancelling",
                );
            }

            if (icon) {
                icon.className =
                    "fa-solid fa-spinner fa-spin";
            }

            try {
                await cancelAccountDeletion({
                    language:
                        document.documentElement.lang ||
                        "en",
                    source: "login_interruption",
                });

                await refreshRememberedBrowserAfterLifecycleResume(
                    auth.currentUser,
                );

                queueAppToast(
                    "pending_deletion_toast_title",
                    "pending_deletion_toast_body",
                );

                isRedirecting = true;
                window.location.replace(
                    "../app/app.html",
                );
            } catch (error) {
                console.error(
                    "Account deletion cancellation failed:",
                    error,
                );

                if (button) {
                    button.disabled = false;
                    button.setAttribute(
                        "aria-busy",
                        "false",
                    );
                }

                if (label) {
                    label.textContent = getText(
                        "pending_deletion_cancel",
                    );
                }

                if (icon) {
                    icon.className =
                        "fa-solid fa-arrow-right";
                }

                showToast(
                    "pending_deletion_error",
                    "error",
                );
            }
        }

        const mfaChallengeController =
            createMfaChallengeController({
                auth,
                showView,
                showLoader,
                showToast,
                onResolved: async (result) => {
                    try {
                        await completeEmailLoginResult(
                            result,
                            {
                                offerRememberedDevice:
                                    true,
                            },
                        );
                    } catch (error) {
                        console.error(
                            "MFA sign-in completion failed:",
                            error,
                        );

                        isAuthenticating = false;
                        showLoader(false);
                        showView("login");
                        showToast(
                            "login_mfa_completion_error",
                            "error",
                        );
                    }
                },
                onCancelled: () => {
                    isAuthenticating = false;
                    showLoader(false);
                    showView("login");
                },
            });

        const accountRecoveryController =
            createAccountRecoveryController({
                showView,
                showLoader,
                showToast,
                onReturnToLogin: (email = "") => {
                    const loginEmailInput =
                        document.getElementById(
                            "email",
                        );

                    if (loginEmailInput && email) {
                        loginEmailInput.value = email;
                    }

                    showView("login");
                    loginEmailInput?.focus();
                },
                onAccountMismatch: async () => {
                    await signOut(auth);
                    isAuthenticating = false;
                    showLoader(false);
                    showView("login");
                },
                onCompleted: () => {
                    redirectToApp();
                },
            });

        async function loadLoginVisual() {
            const placeholder = document.getElementById("visual-placeholder");
            if (!placeholder) return;

            try {
                const response = await fetch("login_visual.html?v=20261128");
                if (!response.ok) throw new Error(`Login visual HTTP ${response.status}`);

                placeholder.innerHTML = await response.text();
                translateCurrentPage();
                window.initLoginVisual?.();
            } catch (error) {
                console.error("Login visual loading failed:", error);
            }
        }

        function clearLegacyIdentityCache() {
            const keysToRemove = [
                "app_user_name",
                "app_user_avatar",
            ];

            keysToRemove.forEach((key) => {
                localStorage.removeItem(key);
            });
        }

        function stopVerificationPolling() {
            if (verificationPollInterval) {
                window.clearInterval(
                    verificationPollInterval,
                );

                verificationPollInterval =
                    null;
            }

            isVerificationCheckRunning =
                false;
        }

        function clearResendCooldown() {
            if (resendCooldownTimeout) {
                window.clearTimeout(
                    resendCooldownTimeout,
                );

                resendCooldownTimeout =
                    null;
            }

            if (resendVerificationButton) {
                resendVerificationButton.disabled =
                    false;
            }
        }

        function startResendCooldown() {
            clearResendCooldown();

            if (
                !resendVerificationButton
            ) {
                return;
            }

            resendVerificationButton.disabled =
                true;

            resendCooldownTimeout =
                window.setTimeout(() => {
                    resendVerificationButton.disabled =
                        false;

                    resendCooldownTimeout =
                        null;
                }, RESEND_COOLDOWN_DELAY);
        }

        async function completeVerification() {
            const verifiedUser = auth.currentUser;

            stopVerificationPolling();
            clearResendCooldown();

            isRegistering = false;
            isAuthenticating = true;
            isAwaitingVerification = false;

            showToast(
                "auth_email_verified_success",
                "success",
            );

            if (!verifiedUser) {
                isAuthenticating = false;
                showLoader(false);
                showView("login");
                return;
            }

            try {
                showLoader(true);
                await createOrUpdateUserProfile(
                    verifiedUser,
                );
            } catch (error) {
                console.warn(
                    "Verified account profile refresh was deferred:",
                    error,
                );
            }

            redirectToApp();
        }

        async function checkVerificationState() {
            if (
                isVerificationCheckRunning ||
                !auth.currentUser ||
                auth.currentUser.isAnonymous
            ) {
                return;
            }

            isVerificationCheckRunning =
                true;

            try {
                await auth.currentUser.reload();

                if (
                    auth.currentUser
                        ?.emailVerified
                ) {
                    await completeVerification();
                }
            } catch (error) {
                console.error(
                    "Email verification check failed:",
                    error,
                );
            } finally {
                isVerificationCheckRunning =
                    false;
            }
        }

        function startVerificationPolling() {
            stopVerificationPolling();

            verificationPollInterval =
                window.setInterval(() => {
                    void checkVerificationState();
                }, VERIFICATION_POLL_DELAY);
        }

        function openVerificationView(user) {
            isAwaitingVerification =
                true;

            if (verificationEmail) {
                verificationEmail.textContent =
                    user.email || "";
            }

            showLoader(false);
            showView("verify");
            startVerificationPolling();
        }

        async function leaveVerificationView() {
            stopVerificationPolling();
            clearResendCooldown();

            try {
                await signOut(auth);
            } catch (error) {
                console.error(
                    "Sign out after verification view failed:",
                    error,
                );
            }

            isRegistering = false;
            isAuthenticating = false;
            isAwaitingVerification = false;

            showLoader(false);
            showView("login");
        }

        async function handleAnonymousLogin() {
            if (isAuthenticating) {
                return;
            }

            if (getPendingEmailChange()) {
                showView("login");
                showToast(
                    "auth_email_change_creation_blocked",
                    "error",
                );
                return;
            }

            isAuthenticating = true;
            showLoader(true);

            try {
                const result =
                    await signInAnonymously(
                        auth,
                    );

                if (!result?.user) {
                    throw new Error(
                        "Anonymous user is unavailable.",
                    );
                }

                await createOrUpdateUserProfile(
                    result.user,
                );

                redirectToApp();
            } catch (error) {
                console.error(
                    "Anonymous authentication failed:",
                    error,
                );

                isAuthenticating = false;
                showLoader(false);

                showToast(
                    "auth_anonymous_error",
                    "error",
                );
            }
        }

        function isValidEmail(email) {
            return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                email,
            );
        }

        function normalizeName(value) {
            return value
                .trim()
                .replace(/\s+/g, " ");
        }

        function getPasswordState(value) {
            return {
                length:
                    value.length >=
                    PASSWORD_MIN_LENGTH,

                upper:
                    /[A-Z]/.test(value),

                lower:
                    /[a-z]/.test(value),

                number:
                    /[0-9\W_]/.test(value),
            };
        }

        function isStrongPassword(value) {
            return Object.values(
                getPasswordState(value),
            ).every(Boolean);
        }

        function getDateOfBirth() {
            const day = Number(
                document.getElementById(
                    "reg-dob-day",
                )?.value,
            );

            const month = Number(
                document.getElementById(
                    "reg-dob-month",
                )?.value,
            );

            const year = Number(
                document.getElementById(
                    "reg-dob-year",
                )?.value,
            );

            if (!day || !month || !year) {
                return null;
            }

            const date = new Date(
                Date.UTC(
                    year,
                    month - 1,
                    day,
                ),
            );

            const isValidDate =
                date.getUTCFullYear() ===
                    year &&
                date.getUTCMonth() ===
                    month - 1 &&
                date.getUTCDate() === day &&
                date <= new Date();

            if (!isValidDate) {
                return null;
            }

            return [
                String(year).padStart(
                    4,
                    "0",
                ),

                String(month).padStart(
                    2,
                    "0",
                ),

                String(day).padStart(
                    2,
                    "0",
                ),
            ].join("-");
        }

        function getRememberedDeviceErrorKey(
            error,
        ) {
            const code = String(
                error?.code ||
                error?.message ||
                "",
            ).toLowerCase();

            if (
                code.includes(
                    "platform_authenticator_unavailable",
                ) ||
                code.includes(
                    "webauthn_unavailable",
                )
            ) {
                return "remember_device_error_unsupported";
            }

            if (
                code.includes("network_changed") ||
                error?.details?.requiresMfa
            ) {
                return "remember_device_error_security_check";
            }

            if (
                code.includes("credential_unavailable") ||
                code.includes("device_not_trusted")
            ) {
                return "remember_device_error_unavailable";
            }

            return "remember_device_error_generic";
        }

        function isRememberedDeviceCancellation(
            error,
        ) {
            const name = String(
                error?.name || "",
            ).toLowerCase();
            const code = String(
                error?.code ||
                error?.message ||
                "",
            ).toLowerCase();

            return (
                name === "aborterror" ||
                name === "notallowederror" ||
                code.includes("cancelled") ||
                code.includes("canceled") ||
                code.includes("ceremony-aborted")
            );
        }

        async function offerRememberedDevice(
            user,
        ) {
            try {
                const refreshed =
                    await refreshRememberedDeviceAfterMfa(
                        user,
                    );

                if (refreshed?.remembered) {
                    redirectToApp();
                    return;
                }

                rememberedDeviceCandidate = user;
                showLoader(false);
                showView("rememberDevice");
            } catch (error) {
                console.warn(
                    "Remembered-device status could not be refreshed; the offer remains available:",
                    error,
                );
                rememberedDeviceCandidate = user;
                showLoader(false);
                showView("rememberDevice");
            }
        }

        async function completeEmailLoginResult(
            result,
            options = {},
        ) {
            if (!result?.user) {
                throw new Error(
                    "Authenticated user is unavailable.",
                );
            }

            const pendingEmailChange =
                getPendingEmailChange();

            if (
                pendingEmailChange &&
                result.user.uid !==
                    pendingEmailChange.uid
            ) {
                await signOut(auth);

                throw Object.assign(
                    new Error(
                        "The authenticated UID does not match the original account.",
                    ),
                    {
                        code:
                            "vibelink/uid-mismatch",
                    },
                );
            }

            if (
                pendingEmailChange &&
                result.user.uid ===
                    pendingEmailChange.uid &&
                result.user.email
                    ?.trim()
                    .toLowerCase() ===
                    String(
                        pendingEmailChange.newEmail,
                    )
                        .trim()
                        .toLowerCase() &&
                result.user.emailVerified
            ) {
                clearPendingEmailChange();
            }

            if (!result.user.emailVerified) {
                isAuthenticating = false;

                openVerificationView(
                    result.user,
                );

                showToast(
                    "auth_email_not_verified",
                    "info",
                );

                return;
            }

            if (
                await openAccountReactivationIfNeeded(
                    result.user,
                )
            ) {
                return;
            }

            await createOrUpdateUserProfile(
                result.user,
            );

            if (
                await accountRecoveryController
                    .resumeAfterSignIn(
                        result.user,
                    )
            ) {
                isAuthenticating = false;
                showLoader(false);
                return;
            }

            if (
                options.offerRememberedDevice
            ) {
                await offerRememberedDevice(
                    result.user,
                );
                return;
            }

            redirectToApp();
        }

        async function handleRememberDeviceConfirmation() {
            if (isRememberingDevice) {
                return;
            }

            const user =
                rememberedDeviceCandidate ||
                auth.currentUser;

            if (!user?.uid) {
                isAuthenticating = false;
                showView("login");
                showToast(
                    "remember_device_error_session",
                    "error",
                );
                return;
            }

            const confirmButton =
                document.getElementById(
                    "remember-device-confirm-btn",
                );
            const confirmLabel =
                confirmButton?.querySelector(
                    "span",
                );
            const confirmIcon =
                confirmButton?.querySelector(
                    "i",
                );

            isRememberingDevice = true;

            if (confirmButton) {
                confirmButton.disabled = true;
                confirmButton.setAttribute(
                    "aria-busy",
                    "true",
                );
            }

            if (confirmLabel) {
                confirmLabel.textContent =
                    getText(
                        "remember_device_saving",
                    );
            }

            if (confirmIcon) {
                confirmIcon.className =
                    "fa-solid fa-spinner fa-spin";
            }

            try {
                const registration =
                    await registerRememberedDevice(
                    user,
                );

                if (!registration?.remembered) {
                    throw new Error(
                        "REMEMBERED_BROWSER_REGISTRATION_NOT_CONFIRMED",
                    );
                }

                queueAppToast(
                    "remember_device_enabled_title",
                    "remember_device_enabled",
                    "success",
                );
                rememberedDeviceCandidate = null;
                isAuthenticating = false;
                showLoader(false);
                redirectToApp();
            } catch (error) {
                showLoader(false);
                showView("rememberDevice");

                if (
                    isRememberedDeviceCancellation(
                        error,
                    )
                ) {
                    showToast(
                        "remember_device_cancelled",
                        "info",
                    );
                    return;
                }

                console.error(
                    "Remembered-device registration failed:",
                    error,
                );
                showToast(
                    getRememberedDeviceErrorKey(
                        error,
                    ),
                    "error",
                );
            } finally {
                isRememberingDevice = false;

                if (confirmButton) {
                    confirmButton.disabled = false;
                    confirmButton.removeAttribute(
                        "aria-busy",
                    );
                }

                if (
                    confirmLabel &&
                    !isRedirecting
                ) {
                    confirmLabel.textContent =
                        getText(
                            "remember_device_confirm",
                        );
                }

                if (
                    confirmIcon &&
                    !isRedirecting
                ) {
                    confirmIcon.className =
                        "fa-solid fa-arrow-right";
                }
            }
        }

        function skipRememberedDevice() {
            rememberedDeviceCandidate = null;
            redirectToApp();
        }

        async function handleEmailLogin(event) {
            event.preventDefault();

            if (isAuthenticating) {
                return;
            }

            const email =
                document
                    .getElementById(
                        "email",
                    )
                    ?.value.trim();

            const password =
                document.getElementById(
                    "password",
                )?.value || "";

            if (
                !email ||
                !password ||
                !isValidEmail(email)
            ) {
                showToast(
                    "auth_login_fields_error",
                    "error",
                );

                return;
            }

            isAuthenticating = true;
            showLoader(true);

            try {
                try {
                    const rememberedSignIn =
                        await signInWithRememberedDevice(
                            email,
                            password,
                        );

                    if (
                        rememberedSignIn.remembered &&
                        rememberedSignIn.result
                    ) {
                        await completeEmailLoginResult(
                            rememberedSignIn.result,
                        );
                        return;
                    }

                    console.info(
                        "Remembered browser requires standard verification.",
                        {
                            reason:
                                rememberedSignIn.reason ||
                                "not_remembered",
                            requiresMfa: Boolean(
                                rememberedSignIn.requiresMfa,
                            ),
                        },
                    );
                } catch (rememberedError) {
                    const rememberedCode = String(
                        rememberedError?.code || "",
                    );

                    if (
                        rememberedCode.includes(
                            "invalid-credentials",
                        )
                    ) {
                        throw Object.assign(
                            rememberedError,
                            {
                                code:
                                    "auth/invalid-credential",
                            },
                        );
                    }

                    if (
                        rememberedCode.includes(
                            "too-many-attempts",
                        )
                    ) {
                        throw Object.assign(
                            rememberedError,
                            {
                                code:
                                    "auth/too-many-requests",
                            },
                        );
                    }

                    console.warn(
                        "Remembered-browser verification is unavailable; continuing with standard Firebase sign-in.",
                        rememberedError,
                    );
                }

                const result =
                    await signInWithEmailAndPassword(
                        auth,
                        email,
                        password,
                    );

                await completeEmailLoginResult(
                    result,
                );
            } catch (error) {
                if (
                    error?.code ===
                    "auth/multi-factor-auth-required"
                ) {
                    showLoader(false);
                    await mfaChallengeController
                        .start(error);
                    return;
                }

                console.error(
                    "Email authentication failed:",
                    error,
                );

                isAuthenticating = false;
                showLoader(false);

                const translationKey =
                    error.code ===
                    "vibelink/uid-mismatch"
                        ? "auth_email_change_uid_mismatch"
                        : error.code ===
                          "auth/too-many-requests"
                        ? "auth_too_many_requests"
                        : "auth_invalid_credentials";

                showToast(
                    translationKey,
                    "error",
                );
            }
        }

        async function handleRegistration(
            event,
        ) {
            event.preventDefault();

            if (
                isAuthenticating ||
                isRegistering
            ) {
                return;
            }

            if (getPendingEmailChange()) {
                showView("login");
                showToast(
                    "auth_email_change_creation_blocked",
                    "error",
                );
                return;
            }

            const honeypot =
                document.getElementById(
                    "reg-honeypot",
                );

            if (honeypot?.value) {
                return;
            }

            const firstName =
                normalizeName(
                    document.getElementById(
                        "reg-firstname",
                    )?.value || "",
                );

            const lastName =
                normalizeName(
                    document.getElementById(
                        "reg-lastname",
                    )?.value || "",
                );

            const email =
                document
                    .getElementById(
                        "reg-email",
                    )
                    ?.value.trim();

            const password =
                registrationPasswordInput
                    ?.value || "";

            const gender =
                document.getElementById(
                    "reg-gender",
                )?.value || "";

            const dateOfBirth =
                getDateOfBirth();

            if (
                !firstName ||
                !lastName ||
                !email ||
                !gender ||
                !dateOfBirth
            ) {
                showToast(
                    "auth_registration_required",
                    "error",
                );

                return;
            }

            if (ageOnDate(dateOfBirth) < MINIMUM_SIGNUP_AGE) {
                registerMinimumAgeTexts();
                showToast(
                    "auth_minimum_age",
                    "error",
                );

                return;
            }

            if (!isValidEmail(email)) {
                showToast(
                    "auth_invalid_email",
                    "error",
                );

                return;
            }

            if (
                !isStrongPassword(password)
            ) {
                updatePasswordStrength(
                    password,
                );

                showToast(
                    "auth_password_requirements",
                    "error",
                );

                return;
            }

            isRegistering = true;
            isAuthenticating = true;
            showLoader(true);

            try {
                const result =
                    await createUserWithEmailAndPassword(
                        auth,
                        email,
                        password,
                    );

                if (!result?.user) {
                    throw new Error(
                        "Registered user is unavailable.",
                    );
                }

                const registrationData = {
                    firstName,
                    lastName,
                    dateOfBirth,
                    gender,
                };

                try {
                    await updateProfile(
                        result.user,
                        {
                            displayName:
                                `${firstName} ${lastName}`,
                        },
                    );
                } catch (error) {
                    console.warn(
                        "Registered Auth profile update failed:",
                        error,
                    );
                }

                openVerificationView(
                    result.user,
                );

                const verificationRequest =
                    sendEmailVerification(
                        result.user,
                    );

                const profileInitialization =
                    createOrUpdateUserProfile(
                        result.user,
                        registrationData,
                    );

                try {
                    await verificationRequest;

                    startResendCooldown();

                    showToast(
                        "auth_verification_sent",
                        "success",
                    );
                } catch (error) {
                    console.error(
                        "Initial verification email failed:",
                        error,
                    );

                    showToast(
                        "auth_verification_send_error",
                        "error",
                    );
                }

                await profileInitialization;

                registerForm?.reset();
                updatePasswordStrength("");
                refreshCustomSelects();

                isAuthenticating = false;
                showLoader(false);
            } catch (error) {
                console.error(
                    "Account registration failed:",
                    error,
                );

                isRegistering = false;
                isAuthenticating = false;
                showLoader(false);

                let translationKey =
                    "auth_registration_error";

                if (
                    error.code ===
                    "auth/email-already-in-use"
                ) {
                    translationKey =
                        "auth_email_in_use";
                } else if (
                    error.code ===
                    "auth/invalid-email"
                ) {
                    translationKey =
                        "auth_invalid_email";
                } else if (
                    error.code ===
                    "auth/weak-password"
                ) {
                    translationKey =
                        "auth_password_requirements";
                } else if (
                    error.code ===
                    "auth/too-many-requests"
                ) {
                    translationKey =
                        "auth_too_many_requests";
                }

                showToast(
                    translationKey,
                    "error",
                );
            }
        }

        async function resendVerificationEmail() {
            const user =
                auth.currentUser;

            if (
                !user ||
                user.isAnonymous ||
                user.emailVerified
            ) {
                showToast(
                    "auth_verification_session_error",
                    "error",
                );

                return;
            }

            if (
                resendVerificationButton
                    ?.disabled
            ) {
                return;
            }

            resendVerificationButton.disabled =
                true;

            try {
                await sendEmailVerification(
                    user,
                );

                startResendCooldown();

                showToast(
                    "auth_verification_resent",
                    "success",
                );
            } catch (error) {
                console.error(
                    "Verification email resend failed:",
                    error,
                );

                resendVerificationButton.disabled =
                    false;

                const translationKey =
                    error.code ===
                    "auth/too-many-requests"
                        ? "auth_too_many_requests"
                        : "auth_verification_send_error";

                showToast(
                    translationKey,
                    "error",
                );
            }
        }

        function updatePasswordStrength(
            value,
        ) {
            const state =
                getPasswordState(value);

            const score =
                Object.values(state)
                    .filter(Boolean)
                    .length;

            Object.entries(state).forEach(
                ([key, isValid]) => {
                    const element =
                        strengthCriteria[key];

                    if (element) {
                        element.className =
                            isValid
                                ? "valid"
                                : "invalid";
                    }
                },
            );

            const strengthStates = {
                0: {
                    width: "0%",
                    color: "transparent",
                },

                1: {
                    width: "25%",
                    color: "#e5484d",
                },

                2: {
                    width: "50%",
                    color: "#ef8b2c",
                },

                3: {
                    width: "75%",
                    color: "#d6af27",
                },

                4: {
                    width: "100%",
                    color: "#24a866",
                },
            };

            if (strengthFill) {
                strengthFill.style.width =
                    strengthStates[
                        score
                    ].width;

                strengthFill.style.backgroundColor =
                    strengthStates[
                        score
                    ].color;
            }

            strengthContainer?.classList.toggle(
                "hidden",
                !value,
            );
        }

        function getSecureRandomIndex(max) {
            if (
                window.crypto?.getRandomValues
            ) {
                const randomValue =
                    new Uint32Array(1);

                window.crypto.getRandomValues(
                    randomValue,
                );

                return (
                    randomValue[0] %
                    max
                );
            }

            return Math.floor(
                Math.random() * max,
            );
        }

        function generateStrongPassword() {
            const lower =
                "abcdefghijklmnopqrstuvwxyz";

            const upper =
                "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

            const numbers =
                "0123456789";

            const symbols =
                "!@#$%^&*";

            const allCharacters =
                lower +
                upper +
                numbers +
                symbols;

            const characters = [
                lower[
                    getSecureRandomIndex(
                        lower.length,
                    )
                ],

                upper[
                    getSecureRandomIndex(
                        upper.length,
                    )
                ],

                numbers[
                    getSecureRandomIndex(
                        numbers.length,
                    )
                ],

                symbols[
                    getSecureRandomIndex(
                        symbols.length,
                    )
                ],
            ];

            while (
                characters.length < 16
            ) {
                characters.push(
                    allCharacters[
                        getSecureRandomIndex(
                            allCharacters.length,
                        )
                    ],
                );
            }

            for (
                let index =
                    characters.length - 1;
                index > 0;
                index -= 1
            ) {
                const targetIndex =
                    getSecureRandomIndex(
                        index + 1,
                    );

                [
                    characters[index],
                    characters[targetIndex],
                ] = [
                    characters[targetIndex],
                    characters[index],
                ];
            }

            return characters.join("");
        }

        function openPasswordPrompt() {
            if (
                !passwordOverlay ||
                !suggestedText ||
                hasPasswordPromptBeenShown ||
                registrationPasswordInput
                    ?.value
            ) {
                return;
            }

            hasPasswordPromptBeenShown =
                true;

            suggestedText.textContent =
                generateStrongPassword();

            passwordOverlay.classList.add(
                "active",
            );

            passwordOverlay.inert = false;

            registrationPasswordInput
                ?.blur();

            useSuggestedButton?.focus();
        }

        function closePasswordPrompt() {
            passwordOverlay?.classList.remove(
                "active",
            );

            if (passwordOverlay) {
                passwordOverlay.inert =
                    true;
            }
        }

        function initializeDateSelectors() {
            const daySelect =
                document.getElementById(
                    "reg-dob-day",
                );

            const yearSelect =
                document.getElementById(
                    "reg-dob-year",
                );

            if (
                daySelect &&
                daySelect.options.length ===
                    1
            ) {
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

                    daySelect.appendChild(
                        option,
                    );
                }
            }

            if (
                yearSelect &&
                yearSelect.options.length ===
                    1
            ) {
                const currentYear =
                    new Date().getFullYear();

                for (
                    let year =
                        currentYear;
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

                    yearSelect.appendChild(
                        option,
                    );
                }
            }
        }

        function rebuildCustomSelectOptions(
            select,
        ) {
            const controller =
                customSelectControllers.get(
                    select,
                );

            if (!controller) {
                return;
            }

            controller.menu.replaceChildren();

            Array.from(select.options)
                .filter(
                    (option) =>
                        !option.disabled &&
                        !option.hidden,
                )
                .forEach((option) => {
                    const item =
                        document.createElement(
                            "button",
                        );

                    item.type = "button";
                    item.className =
                        "custom-select-option";
                    item.dataset.value =
                        option.value;
                    item.setAttribute(
                        "role",
                        "option",
                    );
                    item.textContent =
                        option.textContent.trim();

                    controller.menu.appendChild(
                        item,
                    );
                });
        }

        function syncCustomSelect(
            select,
            rebuild = false,
        ) {
            const controller =
                customSelectControllers.get(
                    select,
                );

            if (!controller) {
                return;
            }

            if (rebuild) {
                rebuildCustomSelectOptions(
                    select,
                );
            }

            const selectedOption =
                select.options[
                    select.selectedIndex
                ] ||
                select.options[0];

            controller.value.textContent =
                selectedOption
                    ?.textContent
                    .trim() || "";

            controller.trigger.classList.toggle(
                "is-placeholder",
                !select.value,
            );

            controller.menu
                .querySelectorAll(
                    ".custom-select-option",
                )
                .forEach((item) => {
                    const isSelected =
                        item.dataset.value ===
                        select.value;

                    item.setAttribute(
                        "aria-selected",
                        String(isSelected),
                    );

                    item.tabIndex =
                        isSelected
                            ? 0
                            : -1;
                });
        }

        function closeCustomSelect(
            select,
            restoreFocus = false,
        ) {
            const controller =
                customSelectControllers.get(
                    select,
                );

            if (!controller) {
                return;
            }

            controller.shell.classList.remove(
                "is-open",
            );

            controller.menu.hidden = true;

            controller.trigger.setAttribute(
                "aria-expanded",
                "false",
            );

            if (restoreFocus) {
                controller.trigger.focus({
                    preventScroll: true,
                });
            }
        }

        function closeAllCustomSelects(
            exceptSelect = null,
        ) {
            customSelectControllers.forEach(
                (_, select) => {
                    if (
                        select !==
                        exceptSelect
                    ) {
                        closeCustomSelect(
                            select,
                        );
                    }
                },
            );
        }

        function openCustomSelect(select) {
            const controller =
                customSelectControllers.get(
                    select,
                );

            if (!controller) {
                return;
            }

            closeAllCustomSelects(select);
            syncCustomSelect(select);

            controller.menu.hidden = false;

            controller.shell.classList.add(
                "is-open",
            );

            controller.trigger.setAttribute(
                "aria-expanded",
                "true",
            );

            controller.trigger.scrollIntoView({
                behavior: "smooth",
                block: "center",
            });

            window.requestAnimationFrame(
                () => {
                    const selectedItem =
                        controller.menu.querySelector(
                            '.custom-select-option[aria-selected="true"]',
                        );

                    const firstItem =
                        controller.menu.querySelector(
                            ".custom-select-option",
                        );

                    (
                        selectedItem ||
                        firstItem
                    )?.focus({
                        preventScroll: true,
                    });
                },
            );
        }

        function toggleCustomSelect(
            select,
        ) {
            const controller =
                customSelectControllers.get(
                    select,
                );

            if (!controller) {
                return;
            }

            if (controller.menu.hidden) {
                openCustomSelect(select);
            } else {
                closeCustomSelect(
                    select,
                    true,
                );
            }
        }

        function moveCustomSelectFocus(
            menu,
            direction,
        ) {
            const options =
                Array.from(
                    menu.querySelectorAll(
                        ".custom-select-option",
                    ),
                );

            if (!options.length) {
                return;
            }

            const currentIndex =
                options.indexOf(
                    document.activeElement,
                );

            const nextIndex =
                currentIndex < 0
                    ? 0
                    : (
                        currentIndex +
                        direction +
                        options.length
                    ) %
                    options.length;

            options[nextIndex].focus({
                preventScroll: true,
            });
        }

        function enhanceSelect(select) {
            const shell =
                select.closest(
                    ".select-shell",
                );

            if (
                !shell ||
                customSelectControllers.has(
                    select,
                )
            ) {
                return;
            }

            const trigger =
                document.createElement(
                    "button",
                );

            trigger.type = "button";
            trigger.className =
                "custom-select-trigger";
            trigger.setAttribute(
                "aria-haspopup",
                "listbox",
            );
            trigger.setAttribute(
                "aria-expanded",
                "false",
            );

            const label =
                select
                    .closest(
                        ".input-group",
                    )
                    ?.querySelector(
                        "label",
                    )
                    ?.textContent
                    .trim();

            if (label) {
                trigger.setAttribute(
                    "aria-label",
                    label,
                );
            }

            const value =
                document.createElement(
                    "span",
                );

            value.className =
                "custom-select-value";

            trigger.appendChild(value);

            const menu =
                document.createElement(
                    "div",
                );

            menu.className =
                "custom-select-menu";
            menu.hidden = true;
            menu.setAttribute(
                "role",
                "listbox",
            );

            shell.classList.add(
                "custom-select-shell",
            );

            select.classList.add(
                "native-select-control",
            );

            select.hidden = true;
            select.tabIndex = -1;
            select.setAttribute(
                "aria-hidden",
                "true",
            );

            shell.append(
                trigger,
                menu,
            );

            customSelectControllers.set(
                select,
                {
                    shell,
                    trigger,
                    value,
                    menu,
                },
            );

            rebuildCustomSelectOptions(
                select,
            );
            syncCustomSelect(select);

            trigger.addEventListener(
                "click",
                (event) => {
                    event.stopPropagation();
                    toggleCustomSelect(
                        select,
                    );
                },
            );

            trigger.addEventListener(
                "keydown",
                (event) => {
                    if (
                        [
                            "ArrowDown",
                            "ArrowUp",
                            "Enter",
                            " ",
                        ].includes(
                            event.key,
                        )
                    ) {
                        event.preventDefault();
                        openCustomSelect(
                            select,
                        );
                    }
                },
            );

            menu.addEventListener(
                "click",
                (event) => {
                    const item =
                        event.target.closest(
                            ".custom-select-option",
                        );

                    if (!item) {
                        return;
                    }

                    event.stopPropagation();

                    select.value =
                        item.dataset.value ||
                        "";

                    select.dispatchEvent(
                        new Event(
                            "change",
                            {
                                bubbles: true,
                            },
                        ),
                    );

                    syncCustomSelect(
                        select,
                    );

                    closeCustomSelect(
                        select,
                        true,
                    );
                },
            );

            menu.addEventListener(
                "keydown",
                (event) => {
                    if (
                        event.key ===
                        "ArrowDown"
                    ) {
                        event.preventDefault();
                        moveCustomSelectFocus(
                            menu,
                            1,
                        );
                    } else if (
                        event.key ===
                        "ArrowUp"
                    ) {
                        event.preventDefault();
                        moveCustomSelectFocus(
                            menu,
                            -1,
                        );
                    } else if (
                        event.key ===
                        "Escape"
                    ) {
                        event.preventDefault();
                        closeCustomSelect(
                            select,
                            true,
                        );
                    }
                },
            );

            select.addEventListener(
                "change",
                () => {
                    syncCustomSelect(
                        select,
                    );
                },
            );
        }

        function initializeCustomSelects() {
            document
                .querySelectorAll(
                    ".select-shell select",
                )
                .forEach(enhanceSelect);
        }

        function refreshCustomSelects() {
            customSelectControllers.forEach(
                (_, select) => {
                    syncCustomSelect(
                        select,
                        true,
                    );
                },
            );
        }

        function initializeLegalOverlay() {
            const legalOverlay =
                document.getElementById(
                    "legal-overlay",
                );

            const closeLegalButton =
                document.getElementById(
                    "close-legal-btn",
                );

            if (
                !legalOverlay ||
                !closeLegalButton
            ) {
                return;
            }

            let isModalOpen = false;

            function closeLegalModal() {
                isModalOpen = false;

                legalOverlay.classList.remove(
                    "open",
                );

                legalOverlay.inert = true;

                window.setTimeout(() => {
                    legalOverlay
                        .querySelector(
                            "#legal-iframe",
                        )
                        ?.remove();
                }, 400);
            }

            document
                .querySelectorAll(
                    ".legal-link",
                )
                .forEach((link) => {
                    link.addEventListener(
                        "click",
                        (event) => {
                            event.preventDefault();

                            const url =
                                link.getAttribute(
                                    "href",
                                );

                            if (!url) {
                                return;
                            }

                            legalOverlay
                                .querySelector(
                                    "#legal-iframe",
                                )
                                ?.remove();

                            const iframe =
                                document.createElement(
                                    "iframe",
                                );

                            iframe.id =
                                "legal-iframe";

                            iframe.className =
                                "legal-iframe";

                            iframe.src = url;

                            iframe.title =
                                getText(
                                    "login_legal_document",
                                );

                            legalOverlay.appendChild(
                                iframe,
                            );

                            isModalOpen =
                                true;

                            window.location.hash =
                                "document-legal";

                            legalOverlay.classList.add(
                                "open",
                            );

                            legalOverlay.inert =
                                false;
                        },
                    );
                });

            closeLegalButton.addEventListener(
                "click",
                () => {
                    if (
                        window.location.hash ===
                        "#document-legal"
                    ) {
                        window.history.back();
                    } else {
                        closeLegalModal();
                    }
                },
            );

            window.addEventListener(
                "popstate",
                () => {
                    if (
                        isModalOpen &&
                        window.location.hash !==
                            "#document-legal"
                    ) {
                        closeLegalModal();
                    }
                },
            );
        }

        document
            .getElementById(
                "open-login-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    showView("login");

                    document
                        .getElementById(
                            "email",
                        )
                        ?.focus();
                },
            );

        document
            .getElementById(
                "open-register-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    if (
                        getPendingEmailChange()
                    ) {
                        showView("login");
                        showToast(
                            "auth_email_change_creation_blocked",
                            "error",
                        );
                        return;
                    }

                    showView("register");

                    document
                        .getElementById(
                            "reg-firstname",
                        )
                        ?.focus();
                },
            );

        document
            .getElementById(
                "anonymous-signin-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    void handleAnonymousLogin();
                },
            );

        document
            .getElementById(
                "back-from-login-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    emailForm?.reset();
                    showView("entry");
                },
            );

        document
            .getElementById(
                "back-from-register-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    registerForm?.reset();

                    updatePasswordStrength(
                        "",
                    );

                    refreshCustomSelects();

                    showView("entry");
                },
            );

        document
            .getElementById(
                "toggle-register-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    if (
                        getPendingEmailChange()
                    ) {
                        showView("login");
                        showToast(
                            "auth_email_change_creation_blocked",
                            "error",
                        );
                        return;
                    }

                    showView("register");
                },
            );

        document
            .getElementById(
                "back-to-login-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    showView("login");
                },
            );

        document
            .getElementById(
                "forgot-password-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    const loginEmail =
                        document
                            .getElementById(
                                "email",
                            )
                            ?.value.trim() ||
                        "";

                    accountRecoveryController.open(
                        loginEmail,
                    );
                },
            );

        document
            .getElementById(
                "back-to-login-from-verify-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    void leaveVerificationView();
                },
            );

        resendVerificationButton
            ?.addEventListener(
                "click",
                () => {
                    void resendVerificationEmail();
                },
            );

        emailForm?.addEventListener(
            "submit",
            handleEmailLogin,
        );

        document
            .getElementById(
                "remember-device-confirm-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    void handleRememberDeviceConfirmation();
                },
            );

        document
            .getElementById(
                "reactivate-account-confirm-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    void handleAccountReactivation();
                },
            );

        document
            .getElementById(
                "reactivate-account-signout-btn",
            )
            ?.addEventListener(
                "click",
                async () => {
                    await signOut(auth);
                    showView("login");
                },
            );

        document
            .getElementById(
                "pending-deletion-cancel-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    void handleAccountDeletionCancellation();
                },
            );

        document
            .getElementById(
                "pending-deletion-signout-btn",
            )
            ?.addEventListener(
                "click",
                async () => {
                    await signOut(auth);
                    showView("login");
                },
            );

        document
            .getElementById(
                "account-access-btn",
            )
            ?.addEventListener(
                "click",
                () => {
                    const loginEmail =
                        document
                            .getElementById(
                                "email",
                            )
                            ?.value.trim() ||
                        "";

                    accountRecoveryController.open(
                        loginEmail,
                        {
                            mode: "account-access",
                        },
                    );
                },
            );

        document
            .getElementById(
                "remember-device-skip-btn",
            )
            ?.addEventListener(
                "click",
                skipRememberedDevice,
            );

        registerForm?.addEventListener(
            "submit",
            handleRegistration,
        );

        document
            .querySelectorAll(
                ".toggle-pass-btn",
            )
            .forEach((button) => {
                button.addEventListener(
                    "click",
                    () => {
                        const input =
                            button
                                .closest(
                                    ".password-wrapper",
                                )
                                ?.querySelector(
                                    "input",
                                );

                        const icon =
                            button.querySelector(
                                "i",
                            );

                        if (
                            !input ||
                            !icon
                        ) {
                            return;
                        }

                        const shouldShow =
                            input.type ===
                            "password";

                        input.type =
                            shouldShow
                                ? "text"
                                : "password";

                        icon.className =
                            shouldShow
                                ? "fa-solid fa-eye-slash"
                                : "fa-solid fa-eye";
                    },
                );
            });

        registrationPasswordInput
            ?.addEventListener(
                "input",
                () => {
                    updatePasswordStrength(
                        registrationPasswordInput.value,
                    );
                },
            );

        registrationPasswordInput
            ?.addEventListener(
                "focus",
                openPasswordPrompt,
            );

        useSuggestedButton
            ?.addEventListener(
                "click",
                () => {
                    if (
                        !registrationPasswordInput ||
                        !suggestedText
                    ) {
                        return;
                    }

                    registrationPasswordInput.value =
                        suggestedText.textContent ||
                        "";

                    registrationPasswordInput.type =
                        "text";

                    const icon =
                        registrationPasswordInput
                            .closest(
                                ".password-wrapper",
                            )
                            ?.querySelector(
                                ".toggle-pass-btn i",
                            );

                    if (icon) {
                        icon.className =
                            "fa-solid fa-eye-slash";
                    }

                    closePasswordPrompt();

                    updatePasswordStrength(
                        registrationPasswordInput.value,
                    );

                    registrationPasswordInput.focus();
                },
            );

        useOwnButton?.addEventListener(
            "click",
            () => {
                closePasswordPrompt();

                window.setTimeout(() => {
                    registrationPasswordInput
                        ?.focus();
                }, 20);
            },
        );

        passwordOverlay?.addEventListener(
            "click",
            (event) => {
                if (
                    event.target ===
                    passwordOverlay
                ) {
                    closePasswordPrompt();

                    registrationPasswordInput
                        ?.focus();
                }
            },
        );

        document.addEventListener(
            "click",
            () => {
                closeAllCustomSelects();
            },
        );

        document.addEventListener(
            "keydown",
            (event) => {
                if (
                    event.key === "Escape"
                ) {
                    closeAllCustomSelects();
                }

                if (
                    event.key === "Escape" &&
                    passwordOverlay?.classList.contains(
                        "active",
                    )
                ) {
                    closePasswordPrompt();

                    registrationPasswordInput
                        ?.focus();
                }
            },
        );

        initializeDateSelectors();
        initializeLegalOverlay();
        clearLegacyIdentityCache();
        translateCurrentPage();
        initializeCustomSelects();

        const pendingEmailChange =
            getPendingEmailChange();

        if (pendingEmailChange) {
            const loginEmailInput =
                document.getElementById(
                    "email",
                );

            if (loginEmailInput) {
                loginEmailInput.value =
                    pendingEmailChange.newEmail;
            }

            showView("login");
            showToast(
                "auth_email_change_session_pending",
                "info",
            );
        }

        fitLoginViewport();

        void loadLoginVisual();

        window.addEventListener(
            "resize",
            scheduleViewportFit,
        );

        window.setTimeout(() => {
            document.body.classList.add("loaded");
            document.documentElement.style.backgroundColor = "";
        }, 10);

        authObserverUnsubscribe =
            onAuthStateChanged(
                auth,
                async (user) => {
                    if (
                        !user ||
                        isRegistering ||
                        isAuthenticating ||
                        isRedirecting ||
                        isAwaitingVerification
                    ) {
                        return;
                    }

                    const pendingEmailChange =
                        getPendingEmailChange();

                    if (
                        pendingEmailChange &&
                        user.uid !==
                            pendingEmailChange.uid
                    ) {
                        await signOut(auth);
                        showLoader(false);
                        showView("login");

                        showToast(
                            "auth_email_change_uid_mismatch",
                            "error",
                        );

                        return;
                    }

                    if (
                        pendingEmailChange &&
                        user.uid ===
                            pendingEmailChange.uid &&
                        user.email
                            ?.trim()
                            .toLowerCase() ===
                            String(
                                pendingEmailChange.newEmail,
                            )
                                .trim()
                                .toLowerCase() &&
                        user.emailVerified
                    ) {
                        clearPendingEmailChange();
                    }

                    if (
                        !isSupportedAuthSession(
                            user,
                        )
                    ) {
                        await signOut(auth);

                        showToast(
                            "auth_provider_not_supported",
                            "error",
                        );

                        return;
                    }

                    if (
                        !user.isAnonymous &&
                        !user.emailVerified
                    ) {
                        openVerificationView(
                            user,
                        );

                        return;
                    }

                    showLoader(true);

                    try {
                        if (await openAccountReactivationIfNeeded(user)) {
                            return;
                        }

                        await createOrUpdateUserProfile(user);

                        if (auth.currentUser?.uid !== user.uid) {
                            showLoader(false);
                            return;
                        }

                        if (await accountRecoveryController.resumeAfterSignIn(user)) {
                            showLoader(false);
                            return;
                        }

                        await redirectToApp();
                    } catch (error) {
                        console.error("The saved sign-in session could not be restored:", error);
                        if (auth.currentUser?.uid === user.uid) {
                            accountLifecycleErrorHandler();
                        } else {
                            showLoader(false);
                        }
                    }
                },
            );

        window.addEventListener(
            "pagehide",
            (event) => {
                if (event.persisted) return;

                window.destroyLoginVisual?.();
                mfaChallengeController.destroy();
                accountRecoveryController.destroy();
                stopVerificationPolling();
                clearResendCooldown();

                if (
                    typeof authObserverUnsubscribe ===
                    "function"
                ) {
                    authObserverUnsubscribe();

                    authObserverUnsubscribe =
                        null;
                }

                window.removeEventListener(
                    "resize",
                    scheduleViewportFit,
                );

                if (viewportResizeFrame) {
                    window.cancelAnimationFrame(
                        viewportResizeFrame,
                    );

                    viewportResizeFrame =
                        null;
                }
            },
        );
    },
);
