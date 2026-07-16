import { auth, db } from '../login/firebase-config.js';

import {
    doc,
    getDoc,
    serverTimestamp,
    setDoc
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const DEFAULTS = {
    master: true,
    messages: true,
    comments: true,
    connections: true,
    system: true,
    push: false,
    vibration: true,

    quietHours: {
        enabled: false,
        start: '22:00',
        end: '08:00'
    }
};


const TIME_OPTIONS = Array.from(
    { length: 24 },
    (_, hour) => `${String(hour).padStart(2, '0')}:00`
);


let state = clone(DEFAULTS);
let savedState = clone(DEFAULTS);
let savedRawNotifications = {};

let currentUser = null;

let saveTimer = null;
let saveInProgress = false;
let savePending = false;

let authUnsubscribe = null;
let eventController = null;

let initVersion = 0;
let retryAction = null;


function getElement(id) {
    return document.getElementById(id);
}


function clone(value) {
    return JSON.parse(JSON.stringify(value));
}


function sameValue(left, right) {
    return JSON.stringify(left) === JSON.stringify(right);
}


function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    );
}


function getTranslation(key, fallback) {
    const translated = window.LanguageProvider?.getText?.(key);

    if (!translated || translated === key) {
        return fallback;
    }

    return translated;
}


function applyTranslations() {
    /*
     * Ecranul Notifications este încărcat dinamic.
     * Din acest motiv, chemăm traducerea din nou după încărcarea HTML-ului.
     */
    window.LanguageProvider?.translatePage?.();

    const quietStart = getElement('notification-quiet-start');
    const quietEnd = getElement('notification-quiet-end');

    quietStart?.setAttribute(
        'aria-label',
        getTranslation(
            'settings_notifications_quiet_start_aria',
            'Quiet hours start'
        )
    );

    quietEnd?.setAttribute(
        'aria-label',
        getTranslation(
            'settings_notifications_quiet_end_aria',
            'Quiet hours end'
        )
    );
}


function setStatus(status, translationKey, fallback) {
    const indicator = getElement('notification-save-indicator');

    if (!indicator) {
        return;
    }

    const icon = indicator.querySelector('i');
    const label = indicator.querySelector('span');

    indicator.dataset.state = status;

    if (label) {
        label.textContent = getTranslation(
            translationKey,
            fallback
        );
    }

    const iconClasses = {
        idle: 'fa-solid fa-cloud',
        saving: 'fa-solid fa-arrows-rotate',
        success: 'fa-solid fa-check',
        error: 'fa-solid fa-triangle-exclamation'
    };

    if (icon) {
        icon.className =
            iconClasses[status] ||
            iconClasses.idle;
    }
}


function showError(
    translationKey,
    fallback,
    action = null
) {
    const errorBox = getElement('notification-error');
    const errorMessage = getElement(
        'notification-error-message'
    );

    retryAction = action;

    if (!errorBox || !errorMessage) {
        return;
    }

    errorMessage.textContent = getTranslation(
        translationKey,
        fallback
    );

    errorBox.hidden = false;
}


function clearError() {
    retryAction = null;

    const errorBox = getElement('notification-error');

    if (errorBox) {
        errorBox.hidden = true;
    }
}


function setLoading(isLoading) {
    const loader = getElement('notification-loading');
    const content = getElement('notification-content');

    if (loader) {
        loader.hidden = !isLoading;
    }

    if (content) {
        content.hidden = isLoading;
    }
}


function populateTimeSelects() {
    const selectIds = [
        'notification-quiet-start',
        'notification-quiet-end'
    ];

    selectIds.forEach((selectId) => {
        const select = getElement(selectId);

        if (!select || select.options.length > 0) {
            return;
        }

        const fragment = document.createDocumentFragment();

        TIME_OPTIONS.forEach((time) => {
            const option = document.createElement('option');

            option.value = time;
            option.textContent = time;

            fragment.appendChild(option);
        });

        select.appendChild(fragment);
    });
}


function booleanOrDefault(value, fallback) {
    return typeof value === 'boolean'
        ? value
        : fallback;
}


function timeOrDefault(value, fallback) {
    return TIME_OPTIONS.includes(value)
        ? value
        : fallback;
}


function normalizeSettings(rawValue) {
    const raw = isObject(rawValue)
        ? rawValue
        : {};

    const quietHours = isObject(raw.quietHours)
        ? raw.quietHours
        : {};

    return {
        master: booleanOrDefault(
            raw.master,
            DEFAULTS.master
        ),

        messages: booleanOrDefault(
            raw.messages,
            DEFAULTS.messages
        ),

        comments: booleanOrDefault(
            raw.comments,
            DEFAULTS.comments
        ),

        connections: booleanOrDefault(
            raw.connections,
            DEFAULTS.connections
        ),

        system: booleanOrDefault(
            raw.system,
            DEFAULTS.system
        ),

        push: booleanOrDefault(
            raw.push,
            DEFAULTS.push
        ),

        /*
         * vib_general este păstrat ca fallback
         * pentru vechea structură Firebase.
         */
        vibration: booleanOrDefault(
            raw.vibration,
            booleanOrDefault(
                raw.vib_general,
                DEFAULTS.vibration
            )
        ),

        quietHours: {
            enabled: booleanOrDefault(
                quietHours.enabled,
                DEFAULTS.quietHours.enabled
            ),

            start: timeOrDefault(
                quietHours.start,
                DEFAULTS.quietHours.start
            ),

            end: timeOrDefault(
                quietHours.end,
                DEFAULTS.quietHours.end
            )
        }
    };
}


function getBrowserPermission() {
    if (!window.isSecureContext) {
        return {
            state: 'unsupported',
            disabled: true,
            canRequest: false,

            descriptionKey:
                'settings_notifications_browser_insecure',

            description:
                'Browser notifications require HTTPS or localhost.',

            statusKey:
                'settings_notifications_browser_unavailable',

            status:
                'Unavailable'
        };
    }

    if (!('Notification' in window)) {
        return {
            state: 'unsupported',
            disabled: true,
            canRequest: false,

            descriptionKey:
                'settings_notifications_browser_unsupported',

            description:
                'Browser notifications are not supported.',

            statusKey:
                'settings_notifications_browser_unavailable',

            status:
                'Unavailable'
        };
    }

    if (Notification.permission === 'denied') {
        return {
            state: 'denied',
            disabled: true,
            canRequest: false,

            descriptionKey:
                'settings_notifications_browser_denied',

            description:
                'Notifications are blocked in browser settings.',

            statusKey:
                'settings_notifications_browser_blocked',

            status:
                'Blocked'
        };
    }

    if (Notification.permission === 'default') {
        return {
            state: 'default',
            disabled: false,
            canRequest: true,

            descriptionKey:
                'settings_notifications_browser_permission',

            description:
                'Allow browser permission before enabling this option.',

            statusKey:
                'settings_notifications_browser_permission_needed',

            status:
                'Permission needed'
        };
    }

    return {
        state: 'granted',
        disabled: false,
        canRequest: false,

        descriptionKey:
            'settings_notifications_browser_granted',

        description:
            'Browser permission is granted.',

        statusKey:
            'settings_notifications_browser_allowed',

        status:
            'Allowed'
    };
}


function renderBrowserPermission(masterDisabled) {
    const input = getElement('notification-push');
    const description = getElement(
        'notification-push-copy'
    );

    const permissionButton = getElement(
        'notification-permission-button'
    );

    const browserStatus = getElement(
        'notification-browser-status'
    );

    const permission = getBrowserPermission();

    if (
        !input ||
        !description ||
        !permissionButton ||
        !browserStatus
    ) {
        return;
    }

    input.disabled =
        masterDisabled ||
        permission.disabled;

    description.textContent = getTranslation(
        permission.descriptionKey,
        permission.description
    );

    browserStatus.dataset.state =
        permission.state;

    browserStatus.textContent = getTranslation(
        permission.statusKey,
        permission.status
    );

    permissionButton.hidden =
        masterDisabled ||
        !permission.canRequest;

    permissionButton.disabled =
        masterDisabled;
}


function render() {
    const checkboxValues = {
        'notification-master':
            state.master,

        'notification-messages':
            state.messages,

        'notification-comments':
            state.comments,

        'notification-connections':
            state.connections,

        'notification-system':
            state.system,

        'notification-push':
            state.push,

        'notification-vibration':
            state.vibration,

        'notification-quiet-enabled':
            state.quietHours.enabled
    };

    Object.entries(checkboxValues).forEach(
        ([inputId, checked]) => {
            const input = getElement(inputId);

            if (input) {
                input.checked = Boolean(checked);
            }
        }
    );

    const quietStart = getElement(
        'notification-quiet-start'
    );

    const quietEnd = getElement(
        'notification-quiet-end'
    );

    const quietControls = getElement(
        'notification-quiet-controls'
    );

    if (quietStart) {
        quietStart.value =
            state.quietHours.start;
    }

    if (quietEnd) {
        quietEnd.value =
            state.quietHours.end;
    }

    if (quietControls) {
        quietControls.hidden =
            !state.quietHours.enabled;
    }

    const masterDisabled =
        !state.master;

    const dependentInputIds = [
        'notification-messages',
        'notification-comments',
        'notification-connections',
        'notification-system',
        'notification-vibration',
        'notification-quiet-enabled',
        'notification-quiet-start',
        'notification-quiet-end'
    ];

    dependentInputIds.forEach((inputId) => {
        const input = getElement(inputId);

        if (input) {
            input.disabled =
                masterDisabled;
        }
    });

    document
        .querySelectorAll(
            '[data-notification-dependent]'
        )
        .forEach((element) => {
            element.classList.toggle(
                'is-disabled',
                masterDisabled
            );

            element.setAttribute(
                'aria-disabled',
                String(masterDisabled)
            );
        });

    renderBrowserPermission(
        masterDisabled
    );
}


function buildFirebaseNotifications(
    stateToSave
) {
    /*
     * savedRawNotifications păstrează câmpurile
     * vechi care există deja, cum ar fi:
     *
     * vib_general
     * vib_app
     * vib_messages
     *
     * Astfel, nu le ștergem accidental.
     */
    return {
        ...clone(savedRawNotifications),
        ...clone(stateToSave),

        quietHours: clone(
            stateToSave.quietHours
        )
    };
}


async function saveSettings() {
    if (
        !currentUser ||
        sameValue(state, savedState)
    ) {
        return;
    }

    if (saveInProgress) {
        savePending = true;
        return;
    }

    saveInProgress = true;
    savePending = false;

    const userAtSaveStart =
        currentUser;

    const stateToSave =
        clone(state);

    const firebaseNotifications =
        buildFirebaseNotifications(
            stateToSave
        );

    let saveSucceeded = false;

    setStatus(
        'saving',
        'settings_notifications_status_saving',
        'Saving changes'
    );

    try {
        await setDoc(
            doc(
                db,
                'user_settings',
                userAtSaveStart.uid
            ),

            {
                notifications:
                    firebaseNotifications,

                last_updated:
                    serverTimestamp()
            },

            {
                merge: true
            }
        );

        saveSucceeded = true;

        savedRawNotifications =
            clone(firebaseNotifications);

        savedState =
            clone(stateToSave);

        clearError();

        if (
            sameValue(
                state,
                stateToSave
            )
        ) {
            setStatus(
                'success',
                'settings_notifications_status_saved',
                'All changes saved'
            );
        }
    } catch (error) {
        console.error(
            'Notification settings save failed:',
            error
        );

        setStatus(
            'error',
            'settings_notifications_status_error',
            'Could not save'
        );

        showError(
            'settings_notifications_error_save',

            'Your changes are visible, but they could not be saved.',

            saveSettings
        );
    } finally {
        saveInProgress = false;

        const stillHasUnsavedChanges =
            !sameValue(
                state,
                savedState
            );

        if (
            saveSucceeded &&
            (
                savePending ||
                stillHasUnsavedChanges
            )
        ) {
            savePending = false;
            void saveSettings();
        } else if (!saveSucceeded) {
            savePending = false;
        }
    }
}


function scheduleSave() {
    clearTimeout(saveTimer);

    setStatus(
        'saving',
        'settings_notifications_status_saving',
        'Saving changes'
    );

    saveTimer = window.setTimeout(() => {
        saveTimer = null;
        void saveSettings();
    }, 500);
}


function updateState(key, value) {
    if (key === 'quietHours') {
        state.quietHours = {
            ...state.quietHours,
            ...value
        };
    } else {
        state[key] = value;
    }

    clearError();
    render();
    scheduleSave();
}


async function requestBrowserPermission() {
    const permission =
        getBrowserPermission();

    if (!permission.canRequest) {
        return permission.state === 'granted'
            ? 'granted'
            : 'denied';
    }

    try {
        return await Notification.requestPermission();
    } catch (error) {
        console.error(
            'Notification permission request failed:',
            error
        );

        showError(
            'settings_notifications_error_permission_request',

            'The browser permission request could not be completed.'
        );

        return 'denied';
    }
}


async function handlePushChange(event) {
    if (!event.target.checked) {
        updateState(
            'push',
            false
        );

        return;
    }

    const permission =
        getBrowserPermission();

    if (permission.disabled) {
        event.target.checked = false;

        showError(
            'settings_notifications_error_permission_required',

            'Browser permission is required before enabling this option.'
        );

        render();
        return;
    }

    if (permission.state === 'default') {
        const result =
            await requestBrowserPermission();

        if (result !== 'granted') {
            event.target.checked = false;

            showError(
                'settings_notifications_error_permission_denied',

                'Permission was not granted. Change it in browser settings.'
            );

            render();
            return;
        }
    }

    updateState(
        'push',
        true
    );
}


function bindEvents() {
    /*
     * Oprirea vechiului controller împiedică
     * duplicarea listener-elor când ecranul
     * este încărcat din nou.
     */
    eventController?.abort();

    eventController =
        new AbortController();

    const { signal } =
        eventController;

    function bind(
        id,
        eventName,
        handler
    ) {
        getElement(id)?.addEventListener(
            eventName,
            handler,
            { signal }
        );
    }

    const checkboxMap = {
        'notification-master':
            'master',

        'notification-messages':
            'messages',

        'notification-comments':
            'comments',

        'notification-connections':
            'connections',

        'notification-system':
            'system',

        'notification-vibration':
            'vibration'
    };

    Object.entries(checkboxMap).forEach(
        ([inputId, stateKey]) => {
            bind(
                inputId,
                'change',
                (event) => {
                    updateState(
                        stateKey,
                        event.target.checked
                    );
                }
            );
        }
    );

    bind(
        'notification-push',
        'change',
        (event) => {
            void handlePushChange(event);
        }
    );

    bind(
        'notification-permission-button',
        'click',
        async () => {
            const result =
                await requestBrowserPermission();

            if (result === 'granted') {
                updateState(
                    'push',
                    true
                );

                return;
            }

            showError(
                'settings_notifications_error_permission_denied',

                'Permission was not granted. Change it in browser settings.'
            );

            render();
        }
    );

    bind(
        'notification-quiet-enabled',
        'change',
        (event) => {
            updateState(
                'quietHours',
                {
                    enabled:
                        event.target.checked
                }
            );
        }
    );

    bind(
        'notification-quiet-start',
        'change',
        (event) => {
            updateState(
                'quietHours',
                {
                    start: timeOrDefault(
                        event.target.value,
                        DEFAULTS.quietHours.start
                    )
                }
            );
        }
    );

    bind(
        'notification-quiet-end',
        'change',
        (event) => {
            updateState(
                'quietHours',
                {
                    end: timeOrDefault(
                        event.target.value,
                        DEFAULTS.quietHours.end
                    )
                }
            );
        }
    );

    bind(
        'notification-retry',
        'click',
        () => {
            if (
                typeof retryAction ===
                'function'
            ) {
                void retryAction();
            }
        }
    );
}


async function loadSettings(
    user,
    version
) {
    setLoading(true);
    clearError();

    setStatus(
        'idle',
        'settings_notifications_status_loading',
        'Loading settings'
    );

    try {
        const snapshot =
            await getDoc(
                doc(
                    db,
                    'user_settings',
                    user.uid
                )
            );

        if (version !== initVersion) {
            return;
        }

        const rawNotifications =
            snapshot.exists()
                ? snapshot.data().notifications
                : null;

        savedRawNotifications =
            isObject(rawNotifications)
                ? clone(rawNotifications)
                : {};

        state =
            normalizeSettings(
                rawNotifications
            );

        savedState =
            clone(state);

        render();
        setLoading(false);

        setStatus(
            'success',
            'settings_notifications_status_saved',
            'All changes saved'
        );
    } catch (error) {
        console.error(
            'Notification settings load failed:',
            error
        );

        if (version !== initVersion) {
            return;
        }

        setLoading(false);

        setStatus(
            'error',
            'settings_notifications_status_error',
            'Could not load'
        );

        showError(
            'settings_notifications_error_load',

            'Please check your connection and try again.',

            () => loadSettings(
                user,
                version
            )
        );
    }
}


export function destroyNotifications() {
    clearTimeout(saveTimer);
    saveTimer = null;

    eventController?.abort();
    eventController = null;

    authUnsubscribe?.();
    authUnsubscribe = null;

    currentUser = null;
    retryAction = null;

    initVersion += 1;
}


export function initNotifications() {
    const root = document.querySelector(
        '.notification-settings'
    );

    if (!root) {
        return;
    }

    destroyNotifications();

    state =
        clone(DEFAULTS);

    savedState =
        clone(DEFAULTS);

    savedRawNotifications = {};

    const version =
        initVersion;

    populateTimeSelects();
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

                currentUser = user;

                if (!user) {
                    setLoading(false);

                    setStatus(
                        'error',
                        'settings_notifications_status_error',
                        'Sign in required'
                    );

                    showError(
                        'settings_notifications_error_sign_in',

                        'Sign in to manage notification preferences.'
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


window.initNotifications =
    initNotifications;

window.destroyNotifications =
    destroyNotifications;