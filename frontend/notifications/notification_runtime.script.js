import { auth, db } from '../login/firebase-config.js';

import {
    doc,
    onSnapshot
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const DEFAULT_POLICY = Object.freeze({
    master: true,
    messages: true,
    comments: true,
    connections: true,
    timeReminders: true,
    productUpdates: true,
    vibration: true,
    browser: false,
    sleepModeEnabled: false,

    quietHours: {
        enabled: false,
        start: '22:00',
        end: '08:00'
    }
});


const CATEGORY_ALIASES = Object.freeze({
    message: 'messages',
    messages: 'messages',

    comment: 'comments',
    comments: 'comments',
    interaction: 'comments',
    interactions: 'comments',

    connection: 'connections',
    connections: 'connections',

    wellbeing: 'timeReminders',
    time: 'timeReminders',
    timeReminders: 'timeReminders',

    system: 'productUpdates',
    product: 'productUpdates',
    productUpdates: 'productUpdates',

    critical: 'critical',
    security: 'critical',
    account: 'critical',
    payment: 'critical'
});


const POLICY_CACHE_PREFIX =
    'vibelink_notification_policy_';

const BROWSER_KEY_PREFIX =
    'vibelink_browser_notifications_';

const LIMIT_NOTICE_PREFIX =
    'vibelink_daily_limit_notice_';

const PENDING_APP_TOAST_KEY =
    'vibelink_pending_app_toast';

const PENDING_APP_TOAST_MAX_AGE_MS =
    30 * 1000;


let policy =
    clone(DEFAULT_POLICY);

let currentUser = null;

let authUnsubscribe = null;
let settingsUnsubscribe = null;
let profileStatusUnsubscribe = null;
let activeStatus = 'online';
let eventController = null;

let pendingDailyLimit = null;


function clone(value) {
    return JSON.parse(
        JSON.stringify(value)
    );
}


function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    );
}


function booleanOrDefault(
    value,
    fallback
) {
    return typeof value === 'boolean'
        ? value
        : fallback;
}


function translate(
    key,
    replacements = {}
) {
    let value =
        window.LanguageProvider
            ?.getText?.(key) ||
        key;

    Object.entries(
        replacements
    ).forEach(
        ([name, replacement]) => {
            value =
                value.replaceAll(
                    `{${name}}`,
                    String(replacement)
                );
        }
    );

    return value;
}


function getLocalDateKey(
    date = new Date()
) {
    const year =
        date.getFullYear();

    const month =
        String(
            date.getMonth() + 1
        ).padStart(2, '0');

    const day =
        String(
            date.getDate()
        ).padStart(2, '0');

    return `${year}-${month}-${day}`;
}


function getCachedPolicy(uid) {
    try {
        const raw =
            localStorage.getItem(
                `${POLICY_CACHE_PREFIX}${uid}`
            );

        return raw
            ? JSON.parse(raw)
            : null;
    } catch (error) {
        console.warn(
            'Notification policy cache could not be read:',
            error
        );

        return null;
    }
}


function getBrowserPreference(
    uid,
    fallback = false
) {
    const stored =
        localStorage.getItem(
            `${BROWSER_KEY_PREFIX}${uid}`
        );

    if (
        stored === 'true' ||
        stored === 'false'
    ) {
        return stored === 'true';
    }

    return fallback;
}


function normalizePolicy(
    documentData = {},
    uid = ''
) {
    const raw =
        isObject(
            documentData.notifications
        )
            ? documentData.notifications
            : {};

    const cached =
        uid
            ? getCachedPolicy(uid)
            : null;

    const quiet =
        isObject(raw.quietHours)
            ? raw.quietHours
            : isObject(
                cached?.quietHours
            )
                ? cached.quietHours
                : {};

    return {
        master:
            booleanOrDefault(
                raw.master,

                booleanOrDefault(
                    cached?.master,
                    DEFAULT_POLICY.master
                )
            ),

        messages:
            booleanOrDefault(
                raw.messages,

                booleanOrDefault(
                    cached?.messages,
                    DEFAULT_POLICY.messages
                )
            ),

        comments:
            booleanOrDefault(
                raw.comments,

                booleanOrDefault(
                    cached?.comments,
                    DEFAULT_POLICY.comments
                )
            ),

        connections:
            booleanOrDefault(
                raw.connections,

                booleanOrDefault(
                    cached?.connections,
                    DEFAULT_POLICY.connections
                )
            ),

        timeReminders:
            booleanOrDefault(
                raw.timeReminders,

                booleanOrDefault(
                    cached?.timeReminders,
                    DEFAULT_POLICY.timeReminders
                )
            ),

        productUpdates:
            booleanOrDefault(
                raw.productUpdates,

                booleanOrDefault(
                    raw.system,

                    booleanOrDefault(
                        cached?.productUpdates,
                        DEFAULT_POLICY.productUpdates
                    )
                )
            ),

        vibration:
            booleanOrDefault(
                raw.vibration,

                booleanOrDefault(
                    cached?.vibration,
                    DEFAULT_POLICY.vibration
                )
            ),

        browser:
            getBrowserPreference(
                uid,

                booleanOrDefault(
                    cached?.browser,
                    raw.browser ??
                        raw.push ??
                        false
                )
            ),

        sleepModeEnabled:
            booleanOrDefault(
                documentData.sleepModeEnabled,

                booleanOrDefault(
                    cached?.sleepModeEnabled,
                    DEFAULT_POLICY.sleepModeEnabled
                )
            ),

        quietHours: {
            enabled:
                booleanOrDefault(
                    quiet.enabled,
                    DEFAULT_POLICY.quietHours.enabled
                ),

            start:
                typeof quiet.start === 'string'
                    ? quiet.start
                    : DEFAULT_POLICY.quietHours.start,

            end:
                typeof quiet.end === 'string'
                    ? quiet.end
                    : DEFAULT_POLICY.quietHours.end
        }
    };
}


function normalizeCategory(category) {
    return (
        CATEGORY_ALIASES[category] ||
        'productUpdates'
    );
}


function timeToMinutes(value) {
    const [
        hours,
        minutes
    ] = String(value)
        .split(':')
        .map(Number);

    if (
        !Number.isInteger(hours) ||
        !Number.isInteger(minutes)
    ) {
        return null;
    }

    return (
        hours * 60 +
        minutes
    );
}


function isQuietNow(
    date = new Date()
) {
    if (!policy.quietHours.enabled) {
        return false;
    }

    const start =
        timeToMinutes(
            policy.quietHours.start
        );

    const end =
        timeToMinutes(
            policy.quietHours.end
        );

    if (
        start === null ||
        end === null ||
        start === end
    ) {
        return false;
    }

    const now =
        date.getHours() * 60 +
        date.getMinutes();

    if (start < end) {
        return (
            now >= start &&
            now < end
        );
    }

    return (
        now >= start ||
        now < end
    );
}


function canDeliver(
    category,
    options = {}
) {
    const normalizedCategory =
        normalizeCategory(category);

    const critical =
        options.critical === true ||
        normalizedCategory ===
            'critical';

    if (critical) {
        return {
            allowed: true,
            reason: 'critical',
            category: 'critical'
        };
    }

    if (activeStatus === 'dnd') {
        return {
            allowed: false,
            reason: 'do-not-disturb',
            category: normalizedCategory
        };
    }

    if (!policy.master) {
        return {
            allowed: false,
            reason: 'master-disabled',
            category: normalizedCategory
        };
    }

    if (!policy[normalizedCategory]) {
        return {
            allowed: false,
            reason: 'category-disabled',
            category: normalizedCategory
        };
    }

    if (policy.sleepModeEnabled) {
        return {
            allowed: false,
            reason: 'sleep-mode',
            category: normalizedCategory
        };
    }

    if (isQuietNow()) {
        return {
            allowed: false,
            reason: 'quiet-hours',
            category: normalizedCategory
        };
    }

    return {
        allowed: true,
        reason: 'allowed',
        category: normalizedCategory
    };
}


function getToastContainer() {
    let container =
        document.getElementById(
            'vibelink-toast-region'
        );

    if (!container) {
        container =
            document.createElement(
                'div'
            );

        container.id =
            'vibelink-toast-region';

        container.className =
            'vibelink-toast-region';

        container.setAttribute(
            'aria-live',
            'polite'
        );

        container.setAttribute(
            'aria-atomic',
            'false'
        );

        document.body.appendChild(
            container
        );
    }

    return container;
}


function getCategoryIcon(category) {
    const icons = {
        messages:
            'fa-solid fa-message',

        comments:
            'fa-regular fa-comment',

        connections:
            'fa-solid fa-user-plus',

        timeReminders:
            'fa-solid fa-hourglass-half',

        productUpdates:
            'fa-solid fa-bullhorn',

        critical:
            'fa-solid fa-shield-halved',

        success:
            'fa-solid fa-circle-check',

        error:
            'fa-solid fa-circle-exclamation',

        warning:
            'fa-solid fa-triangle-exclamation',

        info:
            'fa-solid fa-circle-info'
    };

    return (
        icons[category] ||
        icons.productUpdates
    );
}


function showToast({
    title,
    body,
    category,
    critical,
    duration
}) {
    const container =
        getToastContainer();

    const toast =
        document.createElement(
            'article'
        );

    const icon =
        document.createElement(
            'span'
        );

    const copy =
        document.createElement(
            'div'
        );

    const heading =
        document.createElement(
            'strong'
        );

    const description =
        document.createElement(
            'p'
        );

    const close =
        document.createElement(
            'button'
        );

    toast.className =
        'vibelink-toast';

    toast.dataset.category =
        category;

    toast.dataset.critical =
        String(Boolean(critical));

    toast.setAttribute(
        'role',
        critical
            ? 'alert'
            : 'status'
    );

    icon.className =
        'vibelink-toast__icon';

    icon.setAttribute(
        'aria-hidden',
        'true'
    );

    icon.innerHTML =
        `<i class="${getCategoryIcon(category)}"></i>`;

    copy.className =
        'vibelink-toast__copy';

    heading.textContent =
        title;

    description.textContent =
        body;

    copy.append(
        heading,
        description
    );

    close.className =
        'vibelink-toast__close';

    close.type =
        'button';

    close.setAttribute(
        'aria-label',

        translate(
            'settings_notifications_runtime_close'
        )
    );

    close.innerHTML =
        '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';

    const dismiss = () => {
        toast.classList.add(
            'is-leaving'
        );

        window.setTimeout(
            () => toast.remove(),
            180
        );
    };

    close.addEventListener(
        'click',
        dismiss,
        { once: true }
    );

    toast.append(
        icon,
        copy,
        close
    );

    container.prepend(
        toast
    );

    window.setTimeout(
        dismiss,

        duration ||
            (
                critical
                    ? 9000
                    : 6500
            )
    );

    return toast;
}


function showPendingAppToast() {
    let pending = null;

    try {
        pending = JSON.parse(
            window.sessionStorage.getItem(
                PENDING_APP_TOAST_KEY
            ) || 'null'
        );

        window.sessionStorage.removeItem(
            PENDING_APP_TOAST_KEY
        );
    } catch (error) {
        window.sessionStorage.removeItem(
            PENDING_APP_TOAST_KEY
        );

        console.warn(
            'Post-login notification could not be read:',
            error
        );

        return;
    }

    const createdAt =
        Number(pending?.createdAt || 0);

    const allowedCategories =
        new Set([
            'success',
            'info',
            'warning',
            'error'
        ]);

    if (
        !pending?.titleKey ||
        !pending?.bodyKey ||
        !Number.isFinite(createdAt) ||
        Date.now() - createdAt < 0 ||
        Date.now() - createdAt >
            PENDING_APP_TOAST_MAX_AGE_MS
    ) {
        return;
    }

    showToast({
        title: translate(
            String(pending.titleKey)
        ),
        body: translate(
            String(pending.bodyKey)
        ),
        category:
            allowedCategories.has(
                pending.category
            )
                ? pending.category
                : 'info',
        critical: false,
        duration: 6500
    });
}


function showBrowserNotification({
    title,
    body,
    tag,
    category
}) {
    if (
        !policy.browser ||
        !window.isSecureContext ||
        !('Notification' in window) ||
        Notification.permission !==
            'granted' ||
        document.visibilityState ===
            'visible'
    ) {
        return false;
    }

    try {
        const notification =
            new Notification(
                title,
                {
                    body,

                    tag:
                        tag ||
                        `vibelink-${category}`,

                    renotify:
                        false
                }
            );

        notification.onclick =
            () => {
                window.focus();
                notification.close();
            };

        return true;
    } catch (error) {
        console.error(
            'Browser notification could not be displayed:',
            error
        );

        return false;
    }
}


function vibrateIfAllowed(pattern) {
    if (
        !policy.vibration ||
        typeof navigator.vibrate !==
            'function'
    ) {
        return false;
    }

    return navigator.vibrate(
        pattern ||
        [80, 40, 80]
    );
}


function notify(options = {}) {
    const decision =
        canDeliver(
            options.category,
            options
        );

    if (!decision.allowed) {
        window.dispatchEvent(
            new CustomEvent(
                'vibelink:notification-suppressed',
                {
                    detail: {
                        ...decision,

                        notification:
                            clone(options)
                    }
                }
            )
        );

        return {
            delivered: false,
            ...decision
        };
    }

    const replacements =
        options.replacements || {};

    const title =
        options.title ||
        translate(
            options.titleKey,
            replacements
        );

    const body =
        options.body ||
        translate(
            options.bodyKey,
            replacements
        );

    const critical =
        options.critical === true ||
        decision.category ===
            'critical';

    showToast({
        title,
        body,
        category:
            decision.category,
        critical,
        duration:
            options.duration
    });

    showBrowserNotification({
        title,
        body,
        tag:
            options.tag,
        category:
            decision.category
    });

    vibrateIfAllowed(
        options.vibrationPattern
    );

    const result = {
        delivered: true,
        reason:
            decision.reason,
        category:
            decision.category
    };

    window.dispatchEvent(
        new CustomEvent(
            'vibelink:notification-delivered',
            {
                detail: {
                    ...result,

                    notification:
                        clone(options)
                }
            }
        )
    );

    return result;
}


function getDailyLimitValues(
    detail = {}
) {
    const limit =
        Number(
            detail.limitMinutes ??
            detail.limit ??
            localStorage.getItem(
                'dailyLimit'
            ) ??
            0
        );

    let used =
        Number(
            detail.usedMinutes ??
            detail.todayMinutes ??
            detail.currentMinutes ??
            0
        );

    if (
        !used &&
        typeof window.TimeTracker
            ?.getCurrentWeekData ===
            'function'
    ) {
        used =
            Number(
                window.TimeTracker
                    .getCurrentWeekData()
                    ?.today ||
                0
            );
    }

    return {
        limit:
            Math.max(
                0,
                Math.round(limit)
            ),

        used:
            Math.max(
                0,
                Math.round(used)
            )
    };
}


function getLimitNoticeKey(limit) {
    const uid =
        currentUser?.uid ||
        'local';

    return (
        `${LIMIT_NOTICE_PREFIX}` +
        `${uid}_` +
        `${getLocalDateKey()}_` +
        `${limit}`
    );
}


function deliverDailyLimit(
    detail = {}
) {
    const values =
        getDailyLimitValues(
            detail
        );

    if (values.limit <= 0) {
        return {
            delivered: false,
            reason: 'invalid-limit'
        };
    }

    const noticeKey =
        getLimitNoticeKey(
            values.limit
        );

    if (
        localStorage.getItem(
            noticeKey
        ) === 'true'
    ) {
        return {
            delivered: false,
            reason: 'already-delivered'
        };
    }

    const result =
        notify({
            category:
                'timeReminders',

            titleKey:
                'settings_notifications_runtime_limit_title',

            bodyKey:
                'settings_notifications_runtime_limit_body',

            replacements: {
                limit:
                    values.limit,

                used:
                    values.used
            },

            tag:
                `daily-limit-${getLocalDateKey()}`,

            vibrationPattern:
                [120, 70, 120]
        });

    if (result.delivered) {
        localStorage.setItem(
            noticeKey,
            'true'
        );

        pendingDailyLimit =
            null;
    } else if (
        [
            'sleep-mode',
            'quiet-hours',
            'do-not-disturb'
        ].includes(result.reason)
    ) {
        pendingDailyLimit =
            clone(detail);
    }

    return result;
}


function applyPolicy(nextPolicy) {
    if (!isObject(nextPolicy)) {
        return;
    }

    policy = {
        ...policy,
        ...nextPolicy,

        quietHours: {
            ...policy.quietHours,

            ...(
                isObject(
                    nextPolicy.quietHours
                )
                    ? nextPolicy.quietHours
                    : {}
            )
        }
    };

    if (
        pendingDailyLimit &&
        canDeliver('timeReminders').allowed
    ) {
        deliverDailyLimit(
            pendingDailyLimit
        );
    }
}


function bindGlobalEvents() {
    eventController?.abort();

    eventController =
        new AbortController();

    const { signal } =
        eventController;

    window.addEventListener(
        'vibelink:daily-limit-exceeded',

        (event) => {
            deliverDailyLimit(
                event.detail || {}
            );
        },

        { signal }
    );

    window.addEventListener(
        'vibelink:notification-settings-changed',

        (event) => {
            applyPolicy(
                event.detail
            );
        },

        { signal }
    );

    window.addEventListener(
        'vibelink:security-push-message',

        (event) => {
            if (
                document.visibilityState !==
                    'visible'
            ) {
                return;
            }

            const detail =
                event.detail || {};

            notify({
                title:
                    String(
                        detail.title ||
                        'VibeLink Security'
                    ),

                body:
                    String(
                        detail.body || ''
                    ),

                category: 'critical',

                critical:
                    [
                        'high',
                        'critical'
                    ].includes(
                        String(
                            detail.severity ||
                            'low'
                        )
                    ),

                tag:
                    detail.alertId
                        ? `security-alert-${detail.alertId}`
                        : 'security-alert',

                duration: 8500
            });
        },

        { signal }
    );
}


function watchUserPresence(user) {
    profileStatusUnsubscribe?.();
    profileStatusUnsubscribe = null;
    activeStatus = 'online';
    if (!user) return;

    // Read the same setting used by Change Status and the Profile badge.
    // Do not rewrite notification preferences when entering/leaving DND.
    profileStatusUnsubscribe = onSnapshot(
        doc(db, 'users_profile', user.uid),
        snapshot => {
            if (currentUser?.uid !== user.uid) return;
            activeStatus = snapshot.exists() ? snapshot.data().activeStatus : 'online';
            if (pendingDailyLimit && canDeliver('timeReminders').allowed) {
                deliverDailyLimit(pendingDailyLimit);
            }
        },
        error => console.error('Notification runtime presence sync failed:', error)
    );
}

function watchUserSettings(user) {
    settingsUnsubscribe?.();

    settingsUnsubscribe =
        null;

    if (!user) {
        policy =
            clone(
                DEFAULT_POLICY
            );

        return;
    }

    const cached =
        getCachedPolicy(
            user.uid
        );

    if (cached) {
        applyPolicy(
            cached
        );
    }

    settingsUnsubscribe =
        onSnapshot(
            doc(
                db,
                'user_settings',
                user.uid
            ),

            (snapshot) => {
                applyPolicy(
                    normalizePolicy(
                        snapshot.exists()
                            ? snapshot.data()
                            : {},

                        user.uid
                    )
                );
            },

            (error) => {
                console.error(
                    'Notification runtime settings sync failed:',
                    error
                );
            }
        );
}


function initNotificationRuntime() {
    if (authUnsubscribe) {
        return;
    }

    bindGlobalEvents();
    showPendingAppToast();

    authUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                if (currentUser?.uid !== user?.uid) pendingDailyLimit = null;
                currentUser =
                    user;

                watchUserPresence(user);
                watchUserSettings(
                    user
                );
            }
        );
}


function destroyNotificationRuntime() {
    eventController?.abort();

    eventController =
        null;

    settingsUnsubscribe?.();

    settingsUnsubscribe =
        null;

    profileStatusUnsubscribe?.();
    profileStatusUnsubscribe = null;
    activeStatus = 'online';

    authUnsubscribe?.();

    authUnsubscribe =
        null;

    currentUser =
        null;

    pendingDailyLimit =
        null;

    policy =
        clone(
            DEFAULT_POLICY
        );
}


window.VibeLinkNotifications = {
    init:
        initNotificationRuntime,

    destroy:
        destroyNotificationRuntime,

    notify,

    canDeliver,

    isQuietNow,

    getPolicy:
        () => clone(policy)
};


initNotificationRuntime();
