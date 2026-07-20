import { auth, db } from "../login/firebase-config.js";

import {
    doc,
    getDoc,
    serverTimestamp,
    setDoc
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

import {
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";


const DEFAULT_NOTIFICATIONS = Object.freeze({
    master: true,
    messages: true,
    comments: true,
    connections: true,
    timeReminders: true,
    productUpdates: true,
    vibration: true,

    quietHours: {
        enabled: false,
        start: "22:00",
        end: "08:00"
    }
});


const TIME_OPTIONS = Array.from(
    {
        length: 48
    },

    (_, index) => {
        const hour =
            Math.floor(index / 2);

        const minutes =
            index % 2 === 0
                ? "00"
                : "30";

        return (
            `${String(hour).padStart(2, "0")}` +
            `:${minutes}`
        );
    }
);


const BROWSER_KEY_PREFIX =
    "vibelink_browser_notifications_";

const POLICY_CACHE_PREFIX =
    "vibelink_notification_policy_";

const TIME_PICKER_IDS = [
    "notification-quiet-start",
    "notification-quiet-end"
];


let state =
    createDefaultState();

let savedState =
    createDefaultState();

let savedRawNotifications = {};
let currentUser = null;

let saveTimer = null;
let saveInProgress = false;
let savePending = false;

let authUnsubscribe = null;
let eventController = null;

let initVersion = 0;
let retryAction = null;


/* ============================================================ */
/* HELPERS                                                      */
/* ============================================================ */

function createDefaultState() {
    return {
        ...clone(DEFAULT_NOTIFICATIONS),

        sleepModeEnabled: false,
        browser: false
    };
}


function clone(value) {
    return JSON.parse(
        JSON.stringify(value)
    );
}


function isObject(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}


function sameValue(left, right) {
    return (
        JSON.stringify(left) ===
        JSON.stringify(right)
    );
}


function getElement(id) {
    return document.getElementById(id);
}


function translate(key) {
    return (
        window.LanguageProvider
            ?.getText?.(key) ||
        key
    );
}


function booleanOrDefault(
    value,
    fallback
) {
    return typeof value === "boolean"
        ? value
        : fallback;
}


function timeOrDefault(
    value,
    fallback
) {
    return TIME_OPTIONS.includes(value)
        ? value
        : fallback;
}


function getBrowserStorageKey(uid) {
    return `${BROWSER_KEY_PREFIX}${uid}`;
}


function getPolicyCacheKey(uid) {
    return `${POLICY_CACHE_PREFIX}${uid}`;
}


/* ============================================================ */
/* TRADUCERI                                                    */
/* ============================================================ */

function applyTranslations() {
    window.LanguageProvider
        ?.translatePage?.();

    document
        .querySelectorAll(
            ".notification-settings [data-i18n-aria-label]"
        )
        .forEach((element) => {
            element.setAttribute(
                "aria-label",
                translate(
                    element.dataset.i18nAriaLabel
                )
            );
        });
}


/* ============================================================ */
/* BROWSER PREFERENCE                                           */
/* ============================================================ */

function readBrowserPreference(
    uid,
    legacyValue
) {
    const stored =
        localStorage.getItem(
            getBrowserStorageKey(uid)
        );

    if (
        stored === "true" ||
        stored === "false"
    ) {
        return stored === "true";
    }

    return booleanOrDefault(
        legacyValue,
        false
    );
}


function writeBrowserPreference(
    uid,
    enabled
) {
    localStorage.setItem(
        getBrowserStorageKey(uid),
        String(Boolean(enabled))
    );
}


/* ============================================================ */
/* NORMALIZARE FIREBASE                                         */
/* ============================================================ */

function normalizeDocument(
    documentData,
    uid
) {
    const raw =
        isObject(documentData?.notifications)
            ? documentData.notifications
            : {};

    const quietHours =
        isObject(raw.quietHours)
            ? raw.quietHours
            : {};

    return {
        master:
            booleanOrDefault(
                raw.master,
                DEFAULT_NOTIFICATIONS.master
            ),

        messages:
            booleanOrDefault(
                raw.messages,
                DEFAULT_NOTIFICATIONS.messages
            ),

        comments:
            booleanOrDefault(
                raw.comments,
                DEFAULT_NOTIFICATIONS.comments
            ),

        connections:
            booleanOrDefault(
                raw.connections,
                DEFAULT_NOTIFICATIONS.connections
            ),

        timeReminders:
            booleanOrDefault(
                raw.timeReminders,
                DEFAULT_NOTIFICATIONS.timeReminders
            ),

        productUpdates:
            booleanOrDefault(
                raw.productUpdates,

                booleanOrDefault(
                    raw.system,
                    DEFAULT_NOTIFICATIONS.productUpdates
                )
            ),

        vibration:
            booleanOrDefault(
                raw.vibration,

                booleanOrDefault(
                    raw.vib_general,
                    DEFAULT_NOTIFICATIONS.vibration
                )
            ),

        quietHours: {
            enabled:
                booleanOrDefault(
                    quietHours.enabled,
                    DEFAULT_NOTIFICATIONS
                        .quietHours
                        .enabled
                ),

            start:
                timeOrDefault(
                    quietHours.start,
                    DEFAULT_NOTIFICATIONS
                        .quietHours
                        .start
                ),

            end:
                timeOrDefault(
                    quietHours.end,
                    DEFAULT_NOTIFICATIONS
                        .quietHours
                        .end
                )
        },

        sleepModeEnabled:
            booleanOrDefault(
                documentData?.sleepModeEnabled,
                false
            ),

        browser:
            readBrowserPreference(
                uid,
                raw.browser ?? raw.push
            )
    };
}


function buildFirebaseNotifications(value) {
    return {
        ...clone(savedRawNotifications),

        schemaVersion: 2,

        master:
            value.master,

        messages:
            value.messages,

        comments:
            value.comments,

        connections:
            value.connections,

        timeReminders:
            value.timeReminders,

        productUpdates:
            value.productUpdates,

        system:
            value.productUpdates,

        vibration:
            value.vibration,

        quietHours:
            clone(value.quietHours)
    };
}


function cloudComparable(value) {
    const copy =
        clone(value);

    delete copy.browser;

    return copy;
}


/* ============================================================ */
/* CACHE PENTRU RUNTIME                                         */
/* ============================================================ */

function cachePolicy() {
    if (!currentUser) {
        return;
    }

    const notificationPolicy = {
        master:
            state.master,

        messages:
            state.messages,

        comments:
            state.comments,

        connections:
            state.connections,

        timeReminders:
            state.timeReminders,

        productUpdates:
            state.productUpdates,

        vibration:
            state.vibration,

        quietHours:
            clone(state.quietHours),

        sleepModeEnabled:
            state.sleepModeEnabled,

        browser:
            state.browser
    };

    localStorage.setItem(
        getPolicyCacheKey(currentUser.uid),
        JSON.stringify(notificationPolicy)
    );

    window.dispatchEvent(
        new CustomEvent(
            "vibelink:notification-settings-changed",

            {
                detail:
                    clone(notificationPolicy)
            }
        )
    );
}


/* ============================================================ */
/* SAVE INDICATOR                                               */
/* ============================================================ */

function setStatus(
    status,
    translationKey
) {
    const indicator =
        getElement(
            "notification-save-indicator"
        );

    if (!indicator) {
        return;
    }

    const icon =
        indicator.querySelector("i");

    const label =
        indicator.querySelector("span");

    const icons = {
        idle:
            "fa-solid fa-cloud",

        saving:
            "fa-solid fa-arrows-rotate",

        success:
            "fa-solid fa-check",

        error:
            "fa-solid fa-triangle-exclamation"
    };

    indicator.dataset.state =
        status;

    if (icon) {
        icon.className =
            icons[status] ||
            icons.idle;
    }

    if (label) {
        label.textContent =
            translate(translationKey);
    }
}


/* ============================================================ */
/* LOADING ȘI ERORI                                             */
/* ============================================================ */

function setLoading(isLoading) {
    const loading =
        getElement(
            "notification-loading"
        );

    const content =
        getElement(
            "notification-content"
        );

    if (loading) {
        loading.hidden =
            !isLoading;
    }

    if (content) {
        content.hidden =
            isLoading;
    }
}


function showError(
    translationKey,
    action = null
) {
    const box =
        getElement(
            "notification-error"
        );

    const message =
        getElement(
            "notification-error-message"
        );

    retryAction =
        action;

    if (!box || !message) {
        return;
    }

    message.textContent =
        translate(translationKey);

    box.hidden =
        false;
}


function clearError() {
    retryAction =
        null;

    const box =
        getElement(
            "notification-error"
        );

    if (box) {
        box.hidden =
            true;
    }
}


/* ============================================================ */
/* SELECTOARE PERSONALIZATE PENTRU ORE                          */
/* ============================================================ */

function getTimePickerParts(id) {
    return {
        root:
            getElement(id),

        trigger:
            getElement(`${id}-trigger`),

        value:
            getElement(`${id}-value`),

        menu:
            getElement(`${id}-menu`)
    };
}


function populateTimePickers() {
    TIME_PICKER_IDS.forEach((id) => {
        const {
            menu
        } = getTimePickerParts(id);

        if (
            !menu ||
            menu.children.length > 0
        ) {
            return;
        }

        const fragment =
            document.createDocumentFragment();

        TIME_OPTIONS.forEach((time) => {
            const option =
                document.createElement(
                    "button"
                );

            option.type =
                "button";

            option.className =
                "notification-time-picker__option";

            option.dataset.value =
                time;

            option.setAttribute(
                "role",
                "option"
            );

            option.setAttribute(
                "aria-selected",
                "false"
            );

            option.textContent =
                time;

            fragment.appendChild(
                option
            );
        });

        menu.appendChild(
            fragment
        );
    });
}


function closeTimePicker(
    id,
    restoreFocus = false
) {
    const {
        root,
        trigger,
        menu
    } = getTimePickerParts(id);

    if (
        !root ||
        !trigger ||
        !menu
    ) {
        return;
    }

    menu.hidden =
        true;

    root.classList.remove(
        "is-open"
    );

    trigger.setAttribute(
        "aria-expanded",
        "false"
    );

    if (restoreFocus) {
        trigger.focus();
    }
}


function closeAllTimePickers(
    exceptId = null
) {
    TIME_PICKER_IDS.forEach((id) => {
        if (id !== exceptId) {
            closeTimePicker(id);
        }
    });
}


function focusTimeOption(
    menu,
    direction = 0
) {
    const options =
        Array.from(
            menu.querySelectorAll(
                ".notification-time-picker__option"
            )
        );

    if (options.length === 0) {
        return;
    }

    const selectedIndex =
        options.findIndex(
            (option) =>
                option.getAttribute(
                    "aria-selected"
                ) === "true"
        );

    const targetIndex =
        Math.max(
            0,

            Math.min(
                options.length - 1,
                selectedIndex + direction
            )
        );

    const target =
        options[
            selectedIndex < 0
                ? 0
                : targetIndex
        ];

    target.focus({
        preventScroll: true
    });

    target.scrollIntoView({
        block: "nearest"
    });
}


function openTimePicker(
    id,
    focusDirection = 0
) {
    const {
        root,
        trigger,
        menu
    } = getTimePickerParts(id);

    if (
        !root ||
        !trigger ||
        !menu ||
        trigger.disabled
    ) {
        return;
    }

    closeAllTimePickers(id);

    menu.hidden =
        false;

    root.classList.add(
        "is-open"
    );

    trigger.setAttribute(
        "aria-expanded",
        "true"
    );

    window.requestAnimationFrame(() => {
        focusTimeOption(
            menu,
            focusDirection
        );
    });
}


function syncTimePicker(
    id,
    selectedValue,
    disabled
) {
    const {
        root,
        trigger,
        value,
        menu
    } = getTimePickerParts(id);

    if (
        !root ||
        !trigger ||
        !value ||
        !menu
    ) {
        return;
    }

    value.textContent =
        selectedValue;

    trigger.disabled =
        Boolean(disabled);

    root.classList.toggle(
        "is-disabled",
        Boolean(disabled)
    );

    menu
        .querySelectorAll(
            ".notification-time-picker__option"
        )
        .forEach((option) => {
            const selected =
                option.dataset.value ===
                selectedValue;

            option.classList.toggle(
                "is-selected",
                selected
            );

            option.setAttribute(
                "aria-selected",
                String(selected)
            );
        });

    if (disabled) {
        closeTimePicker(id);
    }
}


/* ============================================================ */
/* PERMISIUNEA BROWSERULUI                                      */
/* ============================================================ */

function getBrowserPermission() {
    if (!window.isSecureContext) {
        return {
            state:
                "unsupported",

            canRequest:
                false,

            available:
                false,

            statusKey:
                "settings_notifications_browser_unavailable",

            copyKey:
                "settings_notifications_browser_insecure"
        };
    }

    if (!("Notification" in window)) {
        return {
            state:
                "unsupported",

            canRequest:
                false,

            available:
                false,

            statusKey:
                "settings_notifications_browser_unavailable",

            copyKey:
                "settings_notifications_browser_unsupported"
        };
    }

    if (
        Notification.permission ===
        "denied"
    ) {
        return {
            state:
                "denied",

            canRequest:
                false,

            available:
                false,

            statusKey:
                "settings_notifications_browser_blocked",

            copyKey:
                "settings_notifications_browser_denied"
        };
    }

    if (
        Notification.permission ===
        "default"
    ) {
        return {
            state:
                "default",

            canRequest:
                true,

            available:
                true,

            statusKey:
                "settings_notifications_browser_permission_needed",

            copyKey:
                "settings_notifications_browser_permission"
        };
    }

    return {
        state:
            "granted",

        canRequest:
            false,

        available:
            true,

        statusKey:
            "settings_notifications_browser_allowed",

        copyKey:
            "settings_notifications_browser_open_only"
    };
}


function renderBrowserPermission(
    notificationsDisabled
) {
    const input =
        getElement(
            "notification-browser"
        );

    const status =
        getElement(
            "notification-browser-status"
        );

    const copy =
        getElement(
            "notification-browser-copy"
        );

    const button =
        getElement(
            "notification-permission-button"
        );

    const permission =
        getBrowserPermission();

    if (
        !input ||
        !status ||
        !copy ||
        !button
    ) {
        return;
    }

    input.checked =
        state.browser;

    input.disabled =
        notificationsDisabled ||
        !permission.available;

    status.dataset.state =
        permission.state;

    status.textContent =
        translate(permission.statusKey);

    copy.textContent =
        translate(permission.copyKey);

    button.hidden =
        notificationsDisabled ||
        !permission.canRequest;

    button.disabled =
        notificationsDisabled;
}


/* ============================================================ */
/* VALIDAREA PROGRAMULUI DE LINIȘTE                             */
/* ============================================================ */

function renderQuietValidation() {
    const start =
        getElement(
            "notification-quiet-start-trigger"
        );

    const end =
        getElement(
            "notification-quiet-end-trigger"
        );

    const validation =
        getElement(
            "notification-quiet-validation"
        );

    const invalid =
        state.quietHours.enabled &&
        state.quietHours.start ===
            state.quietHours.end;

    start?.setAttribute(
        "aria-invalid",
        String(invalid)
    );

    end?.setAttribute(
        "aria-invalid",
        String(invalid)
    );

    if (validation) {
        validation.hidden =
            !invalid;
    }

    return !invalid;
}


/* ============================================================ */
/* RANDAREA INTERFEȚEI                                          */
/* ============================================================ */

function render() {
    const sleepModePaused =
        state.sleepModeEnabled;

    const effectiveMaster =
        state.master &&
        !sleepModePaused;

    const checkboxValues = {
        "notification-master":
            effectiveMaster,

        "notification-messages":
            state.messages,

        "notification-comments":
            state.comments,

        "notification-connections":
            state.connections,

        "notification-time-reminders":
            state.timeReminders,

        "notification-product-updates":
            state.productUpdates,

        "notification-vibration":
            state.vibration,

        "notification-sleep-mode":
            state.sleepModeEnabled,

        "notification-quiet-enabled":
            state.quietHours.enabled
    };

    Object.entries(
        checkboxValues
    ).forEach(([id, checked]) => {
        const input =
            getElement(id);

        if (input) {
            input.checked =
                Boolean(checked);
        }
    });

    const masterInput =
        getElement(
            "notification-master"
        );

    if (masterInput) {
        masterInput.checked =
            effectiveMaster;

        masterInput.disabled =
            sleepModePaused;

        masterInput.setAttribute(
            "aria-disabled",
            String(sleepModePaused)
        );
    }

    const masterContainer =
        document.querySelector(
            ".notification-master"
        );

    if (masterContainer) {
        masterContainer.classList.toggle(
            "is-sleep-paused",
            sleepModePaused
        );

        masterContainer.setAttribute(
            "data-sleep-paused",
            String(sleepModePaused)
        );
    }

    const quietControls =
        getElement(
            "notification-quiet-controls"
        );

    if (quietControls) {
        quietControls.hidden =
            !state.quietHours.enabled;

        if (quietControls.hidden) {
            closeAllTimePickers();
        }
    }

    const notificationsDisabled =
        !state.master ||
        sleepModePaused;

    [
        "notification-messages",
        "notification-comments",
        "notification-connections",
        "notification-time-reminders",
        "notification-product-updates",
        "notification-vibration",
        "notification-quiet-enabled"
    ].forEach((id) => {
        const input =
            getElement(id);

        if (input) {
            input.disabled =
                notificationsDisabled;
        }
    });

    syncTimePicker(
        "notification-quiet-start",
        state.quietHours.start,
        notificationsDisabled
    );

    syncTimePicker(
        "notification-quiet-end",
        state.quietHours.end,
        notificationsDisabled
    );

    document
        .querySelectorAll(
            ".notification-settings [data-master-dependent]"
        )
        .forEach((element) => {
            element.classList.toggle(
                "is-disabled",
                notificationsDisabled
            );

            element.setAttribute(
                "aria-disabled",
                String(notificationsDisabled)
            );
        });

    renderBrowserPermission(
        notificationsDisabled
    );

    renderQuietValidation();
}


/* ============================================================ */
/* ACTUALIZAREA STĂRII                                          */
/* ============================================================ */

function updateState(
    key,
    value
) {
    if (key === "quietHours") {
        state.quietHours = {
            ...state.quietHours,
            ...value
        };
    } else {
        state[key] =
            value;
    }

    clearError();
    render();
    cachePolicy();
    scheduleSave();
}


/* ============================================================ */
/* SALVARE                                                      */
/* ============================================================ */

function scheduleSave() {
    clearTimeout(
        saveTimer
    );

    setStatus(
        "saving",
        "settings_notifications_status_saving"
    );

    saveTimer =
        window.setTimeout(() => {
            saveTimer =
                null;

            void saveSettings();
        }, 450);
}


async function saveSettings() {
    if (
        !currentUser ||
        sameValue(state, savedState)
    ) {
        return;
    }

    if (!renderQuietValidation()) {
        setStatus(
            "error",
            "settings_notifications_status_error"
        );

        showError(
            "settings_notifications_quiet_same_error"
        );

        return;
    }

    if (saveInProgress) {
        savePending =
            true;

        return;
    }

    saveInProgress =
        true;

    savePending =
        false;

    let saveSucceeded =
        false;

    const userAtSaveStart =
        currentUser;

    const valueAtSaveStart =
        clone(state);

    const cloudChanged =
        !sameValue(
            cloudComparable(valueAtSaveStart),
            cloudComparable(savedState)
        );

    const sleepChanged =
        valueAtSaveStart.sleepModeEnabled !==
        savedState.sleepModeEnabled;

    setStatus(
        "saving",
        "settings_notifications_status_saving"
    );

    try {
        writeBrowserPreference(
            userAtSaveStart.uid,
            valueAtSaveStart.browser
        );

        if (cloudChanged) {
            const payload = {
                notifications:
                    buildFirebaseNotifications(
                        valueAtSaveStart
                    ),

                notificationsUpdatedAt:
                    serverTimestamp()
            };

            if (sleepChanged) {
                payload.sleepModeEnabled =
                    valueAtSaveStart
                        .sleepModeEnabled;

                payload.sleepModeUpdatedAt =
                    serverTimestamp();
            }

            await setDoc(
                doc(
                    db,
                    "user_settings",
                    userAtSaveStart.uid
                ),

                payload,

                {
                    merge: true
                }
            );
        }

        savedRawNotifications =
            buildFirebaseNotifications(
                valueAtSaveStart
            );

        savedState =
            clone(valueAtSaveStart);

        saveSucceeded =
            true;

        clearError();
        cachePolicy();

        setStatus(
            "success",
            "settings_notifications_status_saved"
        );
    } catch (error) {
        console.error(
            "Notification settings save failed:",
            error
        );

        setStatus(
            "error",
            "settings_notifications_status_error"
        );

        showError(
            "settings_notifications_error_save",
            saveSettings
        );
    } finally {
        saveInProgress =
            false;

        if (
            saveSucceeded &&
            (
                savePending ||
                !sameValue(state, savedState)
            )
        ) {
            savePending =
                false;

            void saveSettings();
        } else if (!saveSucceeded) {
            savePending =
                false;
        }
    }
}


/* ============================================================ */
/* BROWSER NOTIFICATIONS                                        */
/* ============================================================ */

async function requestBrowserPermission() {
    const permission =
        getBrowserPermission();

    if (!permission.canRequest) {
        return permission.state;
    }

    try {
        return await Notification
            .requestPermission();
    } catch (error) {
        console.error(
            "Browser notification permission failed:",
            error
        );

        showError(
            "settings_notifications_error_permission_request"
        );

        return "denied";
    }
}


async function enableBrowserNotifications() {
    const permission =
        getBrowserPermission();

    if (!permission.available) {
        showError(
            "settings_notifications_error_permission_required"
        );

        render();

        return;
    }

    const result =
        permission.state === "default"
            ? await requestBrowserPermission()
            : permission.state;

    if (result !== "granted") {
        updateState(
            "browser",
            false
        );

        showError(
            "settings_notifications_error_permission_denied"
        );

        return;
    }

    updateState(
        "browser",
        true
    );
}


/* ============================================================ */
/* EVENT LISTENERS                                              */
/* ============================================================ */

function bindEvents() {
    eventController?.abort();

    eventController =
        new AbortController();

    const {
        signal
    } = eventController;


    function bind(
        id,
        eventName,
        handler
    ) {
        getElement(id)
            ?.addEventListener(
                eventName,
                handler,

                {
                    signal
                }
            );
    }


    function bindTimePicker(
        id,
        field
    ) {
        const {
            root,
            trigger,
            menu
        } = getTimePickerParts(id);

        if (
            !root ||
            !trigger ||
            !menu
        ) {
            return;
        }

        trigger.addEventListener(
            "click",

            () => {
                if (menu.hidden) {
                    openTimePicker(id);
                } else {
                    closeTimePicker(id);
                }
            },

            {
                signal
            }
        );

        trigger.addEventListener(
            "keydown",

            (event) => {
                if (
                    event.key !== "ArrowDown" &&
                    event.key !== "ArrowUp"
                ) {
                    return;
                }

                event.preventDefault();

                openTimePicker(
                    id,

                    event.key === "ArrowDown"
                        ? 0
                        : -1
                );
            },

            {
                signal
            }
        );

        menu.addEventListener(
            "click",

            (event) => {
                const option =
                    event.target.closest(
                        ".notification-time-picker__option"
                    );

                if (!option) {
                    return;
                }

                updateState(
                    "quietHours",

                    {
                        [field]:
                            timeOrDefault(
                                option.dataset.value,
                                DEFAULT_NOTIFICATIONS
                                    .quietHours[field]
                            )
                    }
                );

                closeTimePicker(
                    id,
                    true
                );
            },

            {
                signal
            }
        );

        menu.addEventListener(
            "keydown",

            (event) => {
                const options =
                    Array.from(
                        menu.querySelectorAll(
                            ".notification-time-picker__option"
                        )
                    );

                const currentIndex =
                    options.indexOf(
                        document.activeElement
                    );

                let targetIndex =
                    null;

                if (
                    event.key ===
                    "ArrowDown"
                ) {
                    targetIndex =
                        Math.min(
                            options.length - 1,
                            currentIndex + 1
                        );
                } else if (
                    event.key ===
                    "ArrowUp"
                ) {
                    targetIndex =
                        Math.max(
                            0,
                            currentIndex - 1
                        );
                } else if (
                    event.key ===
                    "Home"
                ) {
                    targetIndex =
                        0;
                } else if (
                    event.key ===
                    "End"
                ) {
                    targetIndex =
                        options.length - 1;
                } else if (
                    event.key ===
                    "Escape"
                ) {
                    event.preventDefault();

                    closeTimePicker(
                        id,
                        true
                    );

                    return;
                }

                if (targetIndex === null) {
                    return;
                }

                event.preventDefault();

                options[targetIndex]
                    ?.focus({
                        preventScroll: true
                    });

                options[targetIndex]
                    ?.scrollIntoView({
                        block: "nearest"
                    });
            },

            {
                signal
            }
        );
    }


    const checkboxMap = {
        "notification-master":
            "master",

        "notification-messages":
            "messages",

        "notification-comments":
            "comments",

        "notification-connections":
            "connections",

        "notification-time-reminders":
            "timeReminders",

        "notification-product-updates":
            "productUpdates",

        "notification-vibration":
            "vibration",

        "notification-sleep-mode":
            "sleepModeEnabled"
    };


    Object.entries(
        checkboxMap
    ).forEach(([id, key]) => {
        bind(
            id,
            "change",

            (event) => {
                updateState(
                    key,
                    event.target.checked
                );
            }
        );
    });


    bind(
        "notification-browser",
        "change",

        (event) => {
            if (!event.target.checked) {
                updateState(
                    "browser",
                    false
                );

                return;
            }

            void enableBrowserNotifications();
        }
    );


    bind(
        "notification-permission-button",
        "click",

        () => {
            void enableBrowserNotifications();
        }
    );


    bind(
        "notification-quiet-enabled",
        "change",

        (event) => {
            updateState(
                "quietHours",

                {
                    enabled:
                        event.target.checked
                }
            );
        }
    );


    bindTimePicker(
        "notification-quiet-start",
        "start"
    );


    bindTimePicker(
        "notification-quiet-end",
        "end"
    );


    document.addEventListener(
        "pointerdown",

        (event) => {
            if (
                !event.target.closest(
                    ".notification-time-picker"
                )
            ) {
                closeAllTimePickers();
            }
        },

        {
            signal
        }
    );


    document.addEventListener(
        "keydown",

        (event) => {
            if (event.key === "Escape") {
                closeAllTimePickers();
            }
        },

        {
            signal
        }
    );


    bind(
        "notification-retry",
        "click",

        () => {
            if (
                typeof retryAction ===
                "function"
            ) {
                void retryAction();
            }
        }
    );
}


/* ============================================================ */
/* LOAD FIREBASE                                                */
/* ============================================================ */

async function loadSettings(
    user,
    version
) {
    setLoading(true);
    clearError();

    setStatus(
        "idle",
        "settings_notifications_status_loading"
    );

    try {
        const snapshot =
            await getDoc(
                doc(
                    db,
                    "user_settings",
                    user.uid
                )
            );

        if (version !== initVersion) {
            return;
        }

        const documentData =
            snapshot.exists()
                ? snapshot.data()
                : {};

        savedRawNotifications =
            isObject(
                documentData.notifications
            )
                ? clone(
                    documentData.notifications
                )
                : {};

        state =
            normalizeDocument(
                documentData,
                user.uid
            );

        savedState =
            clone(state);

        cachePolicy();
        render();
        setLoading(false);

        setStatus(
            "success",
            "settings_notifications_status_saved"
        );
    } catch (error) {
        console.error(
            "Notification settings load failed:",
            error
        );

        if (version !== initVersion) {
            return;
        }

        setLoading(false);

        setStatus(
            "error",
            "settings_notifications_status_error"
        );

        showError(
            "settings_notifications_error_load",

            () => loadSettings(
                user,
                version
            )
        );
    }
}


/* ============================================================ */
/* DESTROY                                                      */
/* ============================================================ */

export function destroyNotifications() {
    clearTimeout(
        saveTimer
    );

    saveTimer =
        null;

    eventController?.abort();

    eventController =
        null;

    authUnsubscribe?.();

    authUnsubscribe =
        null;

    currentUser =
        null;

    retryAction =
        null;

    saveInProgress =
        false;

    savePending =
        false;

    initVersion += 1;
}


/* ============================================================ */
/* INIT                                                         */
/* ============================================================ */

export function initNotifications() {
    const root =
        document.querySelector(
            ".notification-settings"
        );

    if (!root) {
        return;
    }

    destroyNotifications();

    state =
        createDefaultState();

    savedState =
        createDefaultState();

    savedRawNotifications = {};

    const version =
        initVersion;

    populateTimePickers();
    applyTranslations();
    bindEvents();
    render();
    setLoading(true);

    authUnsubscribe =
        onAuthStateChanged(
            auth,

            (user) => {
                if (
                    version !== initVersion ||
                    !root.isConnected
                ) {
                    return;
                }

                currentUser =
                    user;

                if (!user) {
                    setLoading(false);

                    setStatus(
                        "error",
                        "settings_notifications_status_sign_in"
                    );

                    showError(
                        "settings_notifications_error_sign_in"
                    );

                    return;
                }

                void loadSettings(
                    user,
                    version
                );
            }
        );
}


/* ============================================================ */
/* GLOBAL EXPORTS                                               */
/* ============================================================ */

window.initNotifications =
    initNotifications;

window.destroyNotifications =
    destroyNotifications;