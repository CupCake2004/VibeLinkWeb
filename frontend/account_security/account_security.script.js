import { auth, db } from '../login/firebase-config.js';

// The score measures this browser and session, not the account (2026-12-18): the titles say
// so and point to the real account checkup. Registered here; the shared language file is unchanged.
const SECURITY_CENTER_TEXT = {
    "ro": {
        "sec_subtitle": "Starea acestui browser și a sesiunii curente",
        "sec_score_title": "SCORUL CONEXIUNII",
        "sec_score_explanation": "Scorul verifică doar sesiunea web, transportul securizat, contextul browserului și accesul la server. Protecțiile contului (parolă, verificare în doi pași, recuperare) sunt în Setări avansate → Parolă și securitate → Verificarea securității."
    },
    "en": {
        "sec_subtitle": "This browser and the current session",
        "sec_score_title": "CONNECTION SCORE",
        "sec_score_explanation": "The score only checks the web session, secure transport, browser context and server access. Account protections (password, two-step verification, recovery) are in Advanced settings → Password and security → Security checkup."
    }
};
for (const [language, texts] of Object.entries(SECURITY_CENTER_TEXT)) {
    const table = window.LanguageProvider?.translations?.[language];
    if (table) Object.assign(table, texts);
}

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    doc,
    getDoc,
    serverTimestamp,
    setDoc
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

const SECURITY_CHECK_WEIGHTS = Object.freeze({
    session: 20,
    https: 20,
    secureContext: 15,
    online: 10,
    provider: 15,
    cloud: 20
});

const SECURITY_CACHE_PREFIX = 'vibelinkWebSecurity_';
const SECURITY_NETWORK_INTERVAL = 15000;
const SECURITY_TIME_INTERVAL = 30000;
const SECURITY_AUTH_FALLBACK_DELAY = 6000;

let securityUser = null;
let securityAssessment = createEmptyAssessment();

let securityAuthUnsubscribe = null;
let securityEventController = null;
let securityAuthFallbackTimer = null;
let securityNetworkInterval = null;
let securityRelativeTimeInterval = null;
let securityToastTimer = null;

let securityThemeObserver = null;
let securityResizeObserver = null;
let securityConnectionObject = null;
let securityConnectionHandler = null;

let securityInitToken = 0;
let securityScanRunId = 0;
let securityIsScanning = false;
let securityNetworkBusy = false;

let securityLatencyHistory = new Array(24).fill(null);

function createEmptyAssessment() {
    return {
        score: null,
        checks: null,
        scannedAt: null
    };
}

function getElement(id) {
    return document.getElementById(id);
}

function getRoot() {
    return document.querySelector('.security-center');
}

function translate(key, replacements = {}) {
    const translated = window.LanguageProvider?.getText?.(key);
    let value = translated && translated !== key ? translated : key;

    Object.entries(replacements).forEach(([name, replacement]) => {
        value = String(value).replace(
            `{${name}}`,
            String(replacement)
        );
    });

    return String(value);
}

function applyTranslations() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelectorAll('[data-i18n-aria-label]')
        .forEach((element) => {
            const key = element.dataset.i18nAriaLabel;

            if (key) {
                element.setAttribute(
                    'aria-label',
                    translate(key)
                );
            }
        });
}

function getCurrentLanguage() {
    const language =
        window.LanguageProvider?.currentLang ||
        window.LanguageProvider?.currentLanguage ||
        localStorage.getItem('appLang') ||
        localStorage.getItem('language') ||
        document.documentElement.lang ||
        'en';

    return String(language)
        .toLowerCase()
        .split('-')[0];
}

function getLocale() {
    return getCurrentLanguage() === 'ro'
        ? 'ro-RO'
        : 'en-US';
}

function announce(message) {
    const announcer = getElement(
        'security-announcer'
    );

    if (!announcer) {
        return;
    }

    announcer.textContent = '';

    window.setTimeout(() => {
        announcer.textContent =
            String(message || '');
    }, 25);
}

function setLiveStatus(state, translationKey) {
    const container = getElement(
        'security-live-status'
    );

    const text = getElement(
        'security-live-status-text'
    );

    if (container) {
        container.dataset.state = state;
    }

    if (text) {
        text.textContent =
            translate(translationKey);
    }
}

function showError(translationKey) {
    const banner = getElement(
        'security-error-banner'
    );

    const message = getElement(
        'security-error-message'
    );

    if (message) {
        message.textContent =
            translate(translationKey);
    }

    if (banner) {
        banner.hidden = false;
    }
}

function clearError() {
    const banner = getElement(
        'security-error-banner'
    );

    if (banner) {
        banner.hidden = true;
    }
}

function ensureToast() {
    let toast = document.getElementById(
        'security-toast'
    );

    if (toast) {
        return toast;
    }

    toast = document.createElement('div');

    toast.id = 'security-toast';
    toast.className = 'security-toast';

    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.setAttribute('aria-atomic', 'true');

    toast.innerHTML = `
        <span
            class="security-toast__icon"
            aria-hidden="true"
        >
            <i class="fa-solid fa-check"></i>
        </span>

        <span class="security-toast__copy">
            <strong></strong>
            <span></span>
        </span>

        <button
            class="security-toast__close"
            type="button"
        >
            <i
                class="fa-solid fa-xmark"
                aria-hidden="true"
            ></i>
        </button>
    `;

    toast
        .querySelector(
            '.security-toast__close'
        )
        ?.addEventListener(
            'click',
            hideToast
        );

    document.body.appendChild(toast);

    return toast;
}

function hideToast() {
    clearTimeout(securityToastTimer);
    securityToastTimer = null;

    document
        .getElementById('security-toast')
        ?.classList.remove('is-visible');
}

function showToast(
    type,
    titleKey,
    messageKey
) {
    const toast = ensureToast();

    const icon = toast.querySelector(
        '.security-toast__icon i'
    );

    const title = toast.querySelector(
        '.security-toast__copy strong'
    );

    const message = toast.querySelector(
        '.security-toast__copy span'
    );

    const closeButton = toast.querySelector(
        '.security-toast__close'
    );

    toast.dataset.type = type;

    if (icon) {
        icon.className =
            type === 'error'
                ? 'fa-solid fa-circle-exclamation'
                : 'fa-solid fa-circle-check';
    }

    if (title) {
        title.textContent =
            translate(titleKey);
    }

    if (message) {
        message.textContent =
            translate(messageKey);
    }

    closeButton?.setAttribute(
        'aria-label',
        translate('common_close')
    );

    clearTimeout(securityToastTimer);

    toast.classList.remove('is-visible');

    window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
            toast.classList.add(
                'is-visible'
            );
        });
    });

    securityToastTimer =
        window.setTimeout(
            hideToast,
            4000
        );
}

function getProviderId(user) {
    return user?.isAnonymous
        ? 'anonymous'
        : 'password';
}

function getProviderLabel(user) {
    const providerId =
        getProviderId(user);

    return providerId === 'password'
        ? translate(
            'sec_provider_password'
        )
        : providerId;
}

function parseDate(value) {
    if (!value) {
        return null;
    }

    if (
        typeof value?.toDate ===
        'function'
    ) {
        return value.toDate();
    }

    if (
        typeof value?.toMillis ===
        'function'
    ) {
        return new Date(
            value.toMillis()
        );
    }

    const date =
        value instanceof Date
            ? value
            : new Date(value);

    return Number.isNaN(
        date.getTime()
    )
        ? null
        : date;
}

function formatFullDate(value) {
    const date = parseDate(value);

    if (!date) {
        return '—';
    }

    return date.toLocaleString(
        getLocale(),
        {
            dateStyle: 'medium',
            timeStyle: 'short'
        }
    );
}

function formatRelativeDate(value) {
    const date = parseDate(value);

    if (!date) {
        return translate(
            'sec_not_evaluated'
        );
    }

    const difference =
        Math.max(
            0,
            Date.now() -
            date.getTime()
        );

    const seconds =
        Math.floor(
            difference / 1000
        );

    if (seconds < 10) {
        return translate(
            'sec_just_now'
        );
    }

    if (seconds < 45) {
        return translate(
            'sec_few_seconds_ago'
        );
    }

    if (seconds < 60) {
        return translate(
            'sec_seconds_ago',
            {
                value: seconds
            }
        );
    }

    const minutes =
        Math.floor(
            seconds / 60
        );

    if (minutes === 1) {
        return translate(
            'sec_minute_ago'
        );
    }

    if (minutes < 60) {
        return translate(
            'sec_minutes_ago',
            {
                value: minutes
            }
        );
    }

    const hours =
        Math.floor(
            minutes / 60
        );

    if (hours === 1) {
        return translate(
            'sec_hour_ago'
        );
    }

    if (hours < 24) {
        return translate(
            'sec_hours_ago',
            {
                value: hours
            }
        );
    }

    const days =
        Math.floor(
            hours / 24
        );

    if (days === 1) {
        return translate(
            'sec_day_ago'
        );
    }

    if (days < 7) {
        return translate(
            'sec_days_ago',
            {
                value: days
            }
        );
    }

    const weeks =
        Math.floor(
            days / 7
        );

    if (weeks === 1) {
        return translate(
            'sec_week_ago'
        );
    }

    if (weeks < 5) {
        return translate(
            'sec_weeks_ago',
            {
                value: weeks
            }
        );
    }

    return formatFullDate(date);
}

function getDesktopPlatform() {
    const platform =
        navigator.userAgentData
            ?.platform ||
        navigator.platform ||
        '';

    if (/Win/i.test(platform)) {
        return 'Windows';
    }

    if (/Mac/i.test(platform)) {
        return 'macOS';
    }

    if (/Linux/i.test(platform)) {
        return 'Linux';
    }

    if (/CrOS/i.test(platform)) {
        return 'ChromeOS';
    }

    return translate(
        'sec_web_platform'
    );
}

function getBrowser() {
    const userAgent =
        navigator.userAgent;

    if (/Edg\//i.test(userAgent)) {
        return 'Microsoft Edge';
    }

    if (/OPR\//i.test(userAgent)) {
        return 'Opera';
    }

    if (
        /Chrome\//i.test(userAgent) &&
        !/Edg\//i.test(userAgent)
    ) {
        return 'Google Chrome';
    }

    if (/Firefox\//i.test(userAgent)) {
        return 'Mozilla Firefox';
    }

    if (
        /Safari\//i.test(userAgent) &&
        !/Chrome\//i.test(userAgent)
    ) {
        return 'Safari';
    }

    return translate(
        'sec_web_platform'
    );
}

function getConnectionObject() {
    return (
        navigator.connection ||
        navigator.mozConnection ||
        navigator.webkitConnection ||
        null
    );
}

function getTransportLabel(connection) {
    const translationKeys = {
        wifi: 'sec_network_wifi',
        ethernet: 'sec_network_ethernet',
        cellular: 'sec_network_cellular',
        bluetooth: 'sec_network_bluetooth',
        wimax: 'sec_network_wimax',
        other: 'sec_network_other',
        none: 'sec_offline',
        unknown: 'sec_not_reported'
    };

    return translate(
        translationKeys[
            connection?.type
        ] ||
        'sec_not_reported'
    );
}

function getQualityLabel(connection) {
    const translationKeys = {
        '4g': 'sec_quality_fast',
        '3g': 'sec_quality_moderate',
        '2g': 'sec_quality_slow',
        'slow-2g':
            'sec_quality_very_slow'
    };

    return translate(
        translationKeys[
            connection?.effectiveType
        ] ||
        'sec_not_reported'
    );
}

function getNetworkSnapshot() {
    const connection =
        getConnectionObject();

    const numericDownlink =
        Number(
            connection?.downlink
        );

    return {
        online:
            navigator.onLine,

        transport:
            getTransportLabel(
                connection
            ),

        quality:
            getQualityLabel(
                connection
            ),

        downlink:
            Number.isFinite(
                numericDownlink
            )
                ? `${numericDownlink.toFixed(1)} Mbps`
                : translate(
                    'sec_not_reported'
                ),

        effectiveType:
            connection?.effectiveType ||
            null,

        rtt:
            Number.isFinite(
                Number(connection?.rtt)
            )
                ? Number(connection.rtt)
                : null
    };
}

function getInitialChecks(user) {
    const localhost =
        window.location.hostname ===
            'localhost' ||
        window.location.hostname ===
            '127.0.0.1';

    return {
        session:
            Boolean(
                user &&
                !user.isAnonymous
            ),

        https:
            window.location.protocol ===
                'https:' ||
            localhost,

        secureContext:
            window.isSecureContext ||
            localhost,

        online:
            navigator.onLine,

        provider:
            Boolean(
                user?.providerData
                    ?.length
            ),

        cloud:
            null
    };
}

function normalizeChecks(rawChecks) {
    const source =
        rawChecks &&
        typeof rawChecks === 'object'
            ? rawChecks
            : {};

    const normalizeValue = (value) =>
        typeof value === 'boolean'
            ? value
            : null;

    return {
        session:
            normalizeValue(
                source.session
            ),

        https:
            normalizeValue(
                source.https
            ),

        secureContext:
            normalizeValue(
                source.secureContext
            ),

        online:
            normalizeValue(
                source.online
            ),

        provider:
            normalizeValue(
                source.provider
            ),

        cloud:
            normalizeValue(
                source.cloud
            )
    };
}

function calculateScore(checks) {
    return Object.entries(
        SECURITY_CHECK_WEIGHTS
    ).reduce(
        (
            score,
            [key, points]
        ) =>
            checks[key] === true
                ? score + points
                : score,
        0
    );
}

function countPassedChecks(checks) {
    return Object.values(
        checks || {}
    ).filter(
        (value) =>
            value === true
    ).length;
}

function getScoreLabel(score) {
    if (score >= 90) {
        return translate(
            'sec_qual_excel'
        );
    }

    if (score >= 70) {
        return translate(
            'sec_qual_good'
        );
    }

    if (score >= 40) {
        return translate(
            'sec_qual_attention'
        );
    }

    return translate(
        'sec_qual_vuln'
    );
}

function renderScore() {
    const ring = getElement(
        'security-score-ring'
    );

    const scoreElement = getElement(
        'security-score-display'
    );

    const labelElement = getElement(
        'security-score-label'
    );

    const lastScanElement =
        getElement(
            'security-last-scan'
        );

    const passedChecksElement =
        getElement(
            'security-passed-checks'
        );

    const score =
        Number.isFinite(
            Number(
                securityAssessment
                    .score
            )
        )
            ? Math.max(
                0,
                Math.min(
                    100,
                    Number(
                        securityAssessment
                            .score
                    )
                )
            )
            : null;

    ring?.style.setProperty(
        '--security-score',
        score ?? 0
    );

    if (scoreElement) {
        scoreElement.textContent =
            score === null
                ? '--%'
                : `${score}%`;
    }

    if (labelElement) {
        labelElement.textContent =
            score === null
                ? translate(
                    'sec_not_evaluated'
                )
                : getScoreLabel(
                    score
                );
    }

    if (lastScanElement) {
        lastScanElement.textContent =
            formatRelativeDate(
                securityAssessment
                    .scannedAt
            );

        lastScanElement.title =
            formatFullDate(
                securityAssessment
                    .scannedAt
            );
    }

    if (passedChecksElement) {
        const passed =
            securityAssessment.checks
                ? countPassedChecks(
                    securityAssessment
                        .checks
                )
                : 0;

        passedChecksElement.textContent =
            `${passed} / 6`;
    }
}

function renderSession(user) {
    const badge = getElement(
        'security-session-badge'
    );

    const description = getElement(
        'security-session-description'
    );

    const provider = getElement(
        'security-session-provider'
    );

    const lastSignIn = getElement(
        'security-session-signin'
    );

    const sessionId = getElement(
        'security-session-id'
    );

    const context = getElement(
        'security-session-context'
    );

    const validSession =
        Boolean(
            user &&
            !user.isAnonymous
        );

    if (badge) {
        badge.dataset.state =
            validSession
                ? 'safe'
                : 'danger';

        badge.textContent =
            validSession
                ? translate(
                    'sec_active'
                )
                : translate(
                    'sec_signin_required'
                );
    }

    if (description) {
        description.textContent =
            translate(
                'sec_active_session_description'
            );
    }

    if (provider) {
        provider.textContent =
            getProviderLabel(user);
    }

    if (lastSignIn) {
        lastSignIn.textContent =
            formatRelativeDate(
                user?.metadata
                    ?.lastSignInTime
            );

        lastSignIn.title =
            formatFullDate(
                user?.metadata
                    ?.lastSignInTime
            );
    }

    if (sessionId) {
        sessionId.textContent =
            user?.uid
                ? `${user.uid.slice(
                    0,
                    5
                )}••••${user.uid.slice(
                    -4
                )}`
                : '—';
    }

    if (context) {
        const isSecure =
            Boolean(
                window.isSecureContext
            );

        context.textContent =
            translate(
                isSecure
                    ? 'sec_secure'
                    : 'sec_insecure'
            );

        context.style.color =
            isSecure
                ? 'var(--security-safe)'
                : 'var(--security-warning)';
    }
}

function getCheckDefinitions() {
    return [
        {
            key: 'session',
            titleKey:
                'sec_check_session',
            descriptionKey:
                'sec_check_session_description'
        },

        {
            key: 'https',
            titleKey:
                'sec_check_https',
            descriptionKey:
                'sec_check_https_description'
        },

        {
            key: 'secureContext',
            titleKey:
                'sec_check_secure_context',
            descriptionKey:
                'sec_check_secure_context_description'
        },

        {
            key: 'online',
            titleKey:
                'sec_check_online',
            descriptionKey:
                'sec_check_online_description'
        },

        {
            key: 'provider',
            titleKey:
                'sec_check_provider',
            descriptionKey:
                'sec_check_provider_description'
        },

        {
            key: 'cloud',
            titleKey:
                'sec_check_cloud',
            descriptionKey:
                'sec_check_cloud_description'
        }
    ];
}

function renderChecks(checks) {
    const list = getElement(
        'security-check-list'
    );

    if (!list) {
        return;
    }

    const normalizedChecks =
        normalizeChecks(checks);

    list.innerHTML = '';

    getCheckDefinitions()
        .forEach((definition) => {
            const value =
                normalizedChecks[
                    definition.key
                ];

            const state =
                value === true
                    ? 'safe'
                    : value === false
                        ? 'warning'
                        : 'pending';

            const iconClass =
                value === true
                    ? 'fa-solid fa-check'
                    : value === false
                        ? 'fa-solid fa-exclamation'
                        : 'fa-solid fa-minus';

            const statusKey =
                value === true
                    ? 'sec_check_passed'
                    : value === false
                        ? 'sec_check_attention'
                        : 'sec_check_pending';

            const item =
                document.createElement(
                    'li'
                );

            item.className =
                'security-check-item';

            item.dataset.state =
                state;

            item.innerHTML = `
                <span class="security-check-item__icon">
                    <i
                        class="${iconClass}"
                        aria-hidden="true"
                    ></i>
                </span>

                <span class="security-check-item__copy">
                    <strong></strong>
                    <span></span>
                </span>

                <span class="security-check-item__points"></span>
            `;

            item
                .querySelector(
                    '.security-check-item__copy strong'
                )
                .textContent =
                    translate(
                        definition.titleKey
                    );

            item
                .querySelector(
                    '.security-check-item__copy span'
                )
                .textContent =
                    `${translate(
                        definition.descriptionKey
                    )} · ${translate(
                        statusKey
                    )}`;

            item
                .querySelector(
                    '.security-check-item__points'
                )
                .textContent =
                    value === true
                        ? `+${SECURITY_CHECK_WEIGHTS[
                            definition.key
                        ]}`
                        : `0/${SECURITY_CHECK_WEIGHTS[
                            definition.key
                        ]}`;

            list.appendChild(item);
        });
}

function renderFingerprint() {
    const list = getElement(
        'system-info-list'
    );

    if (!list) {
        return;
    }

    const screenWidth =
        window.screen?.width ||
        document.documentElement
            .clientWidth;

    const screenHeight =
        window.screen?.height ||
        document.documentElement
            .clientHeight;

    const timeZone =
        Intl.DateTimeFormat()
            .resolvedOptions()
            .timeZone ||
        translate(
            'sec_unavailable'
        );

    const rows = [
        {
            icon:
                'fa-solid fa-globe',
            titleKey:
                'sec_browser',
            value:
                getBrowser()
        },

        {
            icon:
                'fa-solid fa-desktop',
            titleKey:
                'sec_platform',
            value:
                getDesktopPlatform()
        },

        {
            icon:
                'fa-solid fa-language',
            titleKey:
                'sec_browser_language',
            value:
                navigator.language ||
                translate(
                    'sec_unavailable'
                )
        },

        {
            icon:
                'fa-solid fa-clock',
            titleKey:
                'sec_time_zone',
            value:
                timeZone
        },

        {
            icon:
                'fa-solid fa-expand',
            titleKey:
                'sec_screen_resolution',
            value:
                `${screenWidth} × ${screenHeight}`
        },

        {
            icon:
                'fa-solid fa-display',
            titleKey:
                'sec_pixel_ratio',
            value:
                String(
                    window.devicePixelRatio ||
                    1
                )
        }
    ];

    list.innerHTML = '';

    rows.forEach((row) => {
        const item =
            document.createElement(
                'li'
            );

        item.innerHTML = `
            <span>
                <i
                    class="${row.icon}"
                    aria-hidden="true"
                ></i>

                <span></span>
            </span>

            <strong></strong>
        `;

        item
            .querySelector(
                'span span'
            )
            .textContent =
                translate(
                    row.titleKey
                );

        item
            .querySelector(
                'strong'
            )
            .textContent =
                row.value;

        list.appendChild(item);
    });
}

function renderNetworkMetadata() {
    const snapshot =
        getNetworkSnapshot();

    const status = getElement(
        'net-status'
    );

    const transport = getElement(
        'security-network-transport'
    );

    const quality = getElement(
        'security-network-quality'
    );

    const downlink = getElement(
        'security-network-downlink'
    );

    if (status) {
        status.dataset.state =
            snapshot.online
                ? 'safe'
                : 'danger';

        status.textContent =
            translate(
                snapshot.online
                    ? 'sec_online'
                    : 'sec_offline'
            );
    }

    if (transport) {
        transport.textContent =
            snapshot.transport;
    }

    if (quality) {
        quality.textContent =
            snapshot.quality;
    }

    if (downlink) {
        downlink.textContent =
            snapshot.downlink;
    }
}

function updateLatencyDisplay(latency) {
    const value =
        latency === null
            ? '—'
            : `${latency} ms`;

    const pingValue = getElement(
        'ping-val'
    );

    const networkLatency =
        getElement(
            'security-network-latency'
        );

    if (pingValue) {
        pingValue.textContent =
            value;
    }

    if (networkLatency) {
        networkLatency.textContent =
            value;
    }
}

function getCacheKey(userId) {
    return (
        `${SECURITY_CACHE_PREFIX}` +
        `${userId}`
    );
}

function readCachedAssessment(userId) {
    try {
        const raw =
            localStorage.getItem(
                getCacheKey(userId)
            );

        if (!raw) {
            return null;
        }

        const parsed =
            JSON.parse(raw);

        return {
            score:
                Number.isFinite(
                    Number(
                        parsed.score
                    )
                )
                    ? Number(
                        parsed.score
                    )
                    : null,

            checks:
                parsed.checks
                    ? normalizeChecks(
                        parsed.checks
                    )
                    : null,

            scannedAt:
                parseDate(
                    parsed.scannedAt
                )
        };
    } catch (error) {
        console.warn(
            'Security cache could not be read:',
            error
        );

        return null;
    }
}

function writeCachedAssessment(
    userId,
    assessment
) {
    try {
        localStorage.setItem(
            getCacheKey(userId),
            JSON.stringify({
                score:
                    assessment.score,

                checks:
                    assessment.checks,

                scannedAt:
                    assessment.scannedAt
                        ? parseDate(
                            assessment
                                .scannedAt
                        )?.toISOString()
                        : null
            })
        );
    } catch (error) {
        console.warn(
            'Security cache could not be saved:',
            error
        );
    }
}

function normalizeAssessment(
    assessment
) {
    return {
        score:
            Number.isFinite(
                Number(
                    assessment?.score
                )
            )
                ? Math.max(
                    0,
                    Math.min(
                        100,
                        Number(
                            assessment.score
                        )
                    )
                )
                : null,

        checks:
            assessment?.checks
                ? normalizeChecks(
                    assessment.checks
                )
                : null,

        scannedAt:
            parseDate(
                assessment?.scannedAt
            )
    };
}

function shouldApplyAssessment(
    incoming
) {
    const currentDate =
        parseDate(
            securityAssessment
                .scannedAt
        );

    const incomingDate =
        parseDate(
            incoming.scannedAt
        );

    if (
        incoming.score === null &&
        securityAssessment.score !==
            null
    ) {
        return false;
    }

    if (
        currentDate &&
        !incomingDate
    ) {
        return false;
    }

    if (
        currentDate &&
        incomingDate &&
        incomingDate.getTime() <
            currentDate.getTime()
    ) {
        return false;
    }

    return true;
}

function applyAssessment(
    assessment,
    options = {}
) {
    const {
        saveCache = true,
        force = false
    } = options;

    const incoming =
        normalizeAssessment(
            assessment
        );

    if (
        !force &&
        !shouldApplyAssessment(
            incoming
        )
    ) {
        return false;
    }

    securityAssessment =
        incoming;

    renderScore();

    renderChecks(
        securityAssessment.checks ||
        getInitialChecks(
            securityUser
        )
    );

    if (
        saveCache &&
        securityUser &&
        securityAssessment.score !==
            null
    ) {
        writeCachedAssessment(
            securityUser.uid,
            securityAssessment
        );
    }

    return true;
}

async function loadSecurityAssessment(
    user,
    token
) {
    try {
        const snapshot =
            await getDoc(
                doc(
                    db,
                    'user_security',
                    user.uid
                )
            );

        if (
            token !==
                securityInitToken ||
            securityUser?.uid !==
                user.uid
        ) {
            return;
        }

        if (!snapshot.exists()) {
            return;
        }

        const data =
            snapshot.data();

        applyAssessment({
            score:
                data.last_scan_score,

            checks:
                data.last_scan_checks,

            scannedAt:
                parseDate(
                    data.last_scan_at
                ) ||
                parseDate(
                    data.client_scan_at
                )
        });

        clearError();
    } catch (error) {
        console.error(
            'Security assessment load failed:',
            error
        );

        if (
            token ===
            securityInitToken
        ) {
            showError(
                'sec_load_error'
            );
        }
    }
}

function setScanProgress(
    percentage,
    statusKey,
    currentCheck = ''
) {
    const value =
        Math.max(
            0,
            Math.min(
                100,
                Number(percentage) ||
                0
            )
        );

    const bar = getElement(
        'scan-progress-bar'
    );

    const percentageElement =
        getElement(
            'scan-percentage'
        );

    const statusElement =
        getElement(
            'scan-status-text'
        );

    const currentCheckElement =
        getElement(
            'security-current-check'
        );

    const track = getElement(
        'security-progress-track'
    );

    if (bar) {
        bar.style.width =
            `${value}%`;
    }

    if (percentageElement) {
        percentageElement.textContent =
            `${value}%`;
    }

    if (statusElement) {
        statusElement.textContent =
            translate(statusKey);
    }

    if (currentCheckElement) {
        currentCheckElement.textContent =
            currentCheck || '—';
    }

    track?.setAttribute(
        'aria-valuenow',
        String(value)
    );
}

function delay(milliseconds) {
    return new Promise((resolve) => {
        window.setTimeout(
            resolve,
            milliseconds
        );
    });
}

function withTimeout(
    promise,
    milliseconds
) {
    let timeoutId = null;

    const timeoutPromise =
        new Promise(
            (_, reject) => {
                timeoutId =
                    window.setTimeout(
                        () => {
                            reject(
                                new Error(
                                    'Security request timed out.'
                                )
                            );
                        },
                        milliseconds
                    );
            }
        );

    return Promise
        .race([
            promise,
            timeoutPromise
        ])
        .finally(() => {
            clearTimeout(timeoutId);
        });
}

async function testFirebaseAccess(user) {
    try {
        await withTimeout(
            getDoc(
                doc(
                    db,
                    'user_security',
                    user.uid
                )
            ),
            7000
        );

        return true;
    } catch (error) {
        console.error(
            'Firebase access check failed:',
            error
        );

        return false;
    }
}

async function measureLatency() {
    if (!navigator.onLine) {
        return null;
    }

    const controller =
        new AbortController();

    const timeout =
        window.setTimeout(
            () =>
                controller.abort(),
            4500
        );

    const start =
        performance.now();

    try {
        const target =
            new URL(
                '/favicon.ico',
                window.location.origin
            );

        target.searchParams.set(
            '_security_probe',
            String(Date.now())
        );

        await fetch(
            target.href,
            {
                method: 'HEAD',
                cache: 'no-store',
                credentials:
                    'same-origin',
                signal:
                    controller.signal
            }
        );

        return Math.round(
            performance.now() -
            start
        );
    } catch (error) {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

async function runDiagnostic() {
    if (
        !securityUser ||
        securityIsScanning
    ) {
        return;
    }

    securityIsScanning = true;

    const runId =
        ++securityScanRunId;

    const button = getElement(
        'btn-start-complex-scan'
    );

    const databaseState = getElement(
        'security-db-state'
    );

    if (button) {
        button.disabled = true;

        button.innerHTML = `
            <i
                class="fa-solid fa-spinner fa-spin"
                aria-hidden="true"
            ></i>

            <span>${translate(
                'sec_diagnostic_running'
            )}</span>
        `;
    }

    if (databaseState) {
        databaseState.dataset.state =
            'pending';

        databaseState.textContent =
            '...';
    }

    setLiveStatus(
        'loading',
        'sec_diagnostic_running'
    );

    clearError();

    const checks = {
        session: null,
        https: null,
        secureContext: null,
        online: null,
        provider: null,
        cloud: null
    };

    renderChecks(checks);

    const immediateChecks =
        getInitialChecks(
            securityUser
        );

    const definitions =
        getCheckDefinitions();

    const order = [
        'session',
        'https',
        'secureContext',
        'online',
        'provider'
    ];

    try {
        for (
            let index = 0;
            index < order.length;
            index += 1
        ) {
            if (
                runId !==
                securityScanRunId
            ) {
                return;
            }

            const key =
                order[index];

            const definition =
                definitions.find(
                    (item) =>
                        item.key === key
                );

            checks[key] =
                immediateChecks[key];

            setScanProgress(
                Math.round(
                    (
                        (index + 1) /
                        6
                    ) *
                    100
                ),
                'sec_diagnostic_running',
                translate(
                    definition
                        ?.titleKey ||
                    'sec_check_pending'
                )
            );

            renderChecks({
                ...checks
            });

            await delay(130);
        }

        setScanProgress(
            86,
            'sec_diagnostic_running',
            translate(
                'sec_check_cloud'
            )
        );

        checks.cloud =
            await testFirebaseAccess(
                securityUser
            );

        if (databaseState) {
            databaseState.dataset.state =
                checks.cloud
                    ? 'safe'
                    : 'danger';

            databaseState.textContent =
                translate(
                    checks.cloud
                        ? 'sec_online'
                        : 'sec_unavailable'
                );
        }

        renderChecks({
            ...checks
        });

        const latency =
            await measureLatency();

        if (latency !== null) {
            updateLatencyDisplay(
                latency
            );

            securityLatencyHistory
                .shift();

            securityLatencyHistory
                .push(latency);

            drawLatencyChart();
        }

        const score =
            calculateScore(checks);

        const scannedAt =
            new Date();

        applyAssessment(
            {
                score,
                checks,
                scannedAt
            },
            {
                force: true
            }
        );

        setScanProgress(
            100,
            'sec_diagnostic_complete',
            getScoreLabel(score)
        );

        const networkSnapshot =
            getNetworkSnapshot();

        const fingerprint = {
            browser:
                getBrowser(),

            platform:
                getDesktopPlatform(),

            language:
                navigator.language ||
                null,

            time_zone:
                Intl.DateTimeFormat()
                    .resolvedOptions()
                    .timeZone ||
                null,

            screen:
                `${window.screen?.width || 0}x${window.screen?.height || 0}`,

            pixel_ratio:
                window.devicePixelRatio ||
                1
        };

        try {
            await setDoc(
                doc(
                    db,
                    'user_security',
                    securityUser.uid
                ),
                {
                    last_scan_score:
                        score,

                    last_scan_checks: {
                        ...checks
                    },

                    last_scan_at:
                        serverTimestamp(),

                    client_scan_at:
                        scannedAt
                            .toISOString(),

                    last_web_fingerprint:
                        fingerprint,

                    last_connection_snapshot: {
                        online:
                            networkSnapshot
                                .online,

                        transport:
                            networkSnapshot
                                .transport,

                        quality:
                            networkSnapshot
                                .quality,

                        effective_type:
                            networkSnapshot
                                .effectiveType,

                        downlink:
                            networkSnapshot
                                .downlink,

                        browser_rtt:
                            networkSnapshot
                                .rtt,

                        measured_latency:
                            latency
                    },

                    auth_method:
                        getProviderId(
                            securityUser
                        ),

                    updated_at:
                        serverTimestamp()
                },
                {
                    merge: true
                }
            );

            showToast(
                'success',
                'sec_scan_saved_title',
                'sec_scan_saved_message'
            );
        } catch (saveError) {
            console.error(
                'Security assessment save failed:',
                saveError
            );

            showToast(
                'error',
                'sec_save_error_title',
                'sec_save_error_message'
            );

            showError(
                'sec_save_error_message'
            );
        }

        announce(
            `${translate(
                'sec_diagnostic_complete'
            )}: ${score}%`
        );

        setLiveStatus(
            score >= 70
                ? 'safe'
                : 'warning',
            'sec_monitoring_active'
        );
    } catch (error) {
        console.error(
            'Security diagnostic failed:',
            error
        );

        setScanProgress(
            100,
            'sec_diagnostic_failed',
            '—'
        );

        setLiveStatus(
            'warning',
            'sec_diagnostic_failed'
        );
    } finally {
        if (
            runId !==
            securityScanRunId
        ) {
            return;
        }

        await delay(1100);

        securityIsScanning = false;

        if (button) {
            button.disabled = false;

            button.innerHTML = `
                <i
                    class="fa-solid fa-shield-virus"
                    aria-hidden="true"
                ></i>

                <span>${translate(
                    'sec_btn_repeat'
                )}</span>
            `;
        }

        setScanProgress(
            0,
            'sec_state_standby',
            '—'
        );
    }
}

async function updateNetworkMonitoring() {
    if (securityNetworkBusy) {
        return;
    }

    securityNetworkBusy = true;

    renderNetworkMetadata();

    try {
        const latency =
            await measureLatency();

        if (latency === null) {
            updateLatencyDisplay(
                null
            );

            return;
        }

        securityLatencyHistory
            .shift();

        securityLatencyHistory
            .push(latency);

        updateLatencyDisplay(
            latency
        );

        drawLatencyChart();
    } finally {
        securityNetworkBusy = false;
    }
}

function getThemeValue(
    property,
    fallback
) {
    return (
        getComputedStyle(
            document.documentElement
        )
            .getPropertyValue(
                property
            )
            .trim() ||
        fallback
    );
}

function drawLatencyChart() {
    const canvas = getElement(
        'realTimeChart'
    );

    if (!canvas) {
        return;
    }

    const context =
        canvas.getContext('2d');

    const rectangle =
        canvas.getBoundingClientRect();

    if (
        !context ||
        rectangle.width <= 0 ||
        rectangle.height <= 0
    ) {
        return;
    }

    const ratio =
        Math.max(
            1,
            window.devicePixelRatio ||
            1
        );

    const width =
        Math.floor(
            rectangle.width *
            ratio
        );

    const height =
        Math.floor(
            rectangle.height *
            ratio
        );

    if (
        canvas.width !== width ||
        canvas.height !== height
    ) {
        canvas.width = width;
        canvas.height = height;
    }

    context.setTransform(
        ratio,
        0,
        0,
        ratio,
        0,
        0
    );

    context.clearRect(
        0,
        0,
        rectangle.width,
        rectangle.height
    );

    const lineColor =
        getThemeValue(
            '--nav-icon-active',
            '#8e63ca'
        );

    const gridColor =
        getThemeValue(
            '--border-color',
            'rgba(127,127,127,0.2)'
        );

    context.strokeStyle =
        gridColor;

    context.lineWidth = 1;

    for (
        let row = 1;
        row <= 2;
        row += 1
    ) {
        const y =
            rectangle.height *
            (row / 3);

        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(
            rectangle.width,
            y
        );
        context.stroke();
    }

    const validValues =
        securityLatencyHistory.filter(
            Number.isFinite
        );

    if (validValues.length === 0) {
        return;
    }

    const maximum =
        Math.max(
            200,
            ...validValues
        );

    const step =
        rectangle.width /
        Math.max(
            1,
            securityLatencyHistory
                .length -
            1
        );

    context.beginPath();

    let started = false;

    securityLatencyHistory
        .forEach(
            (value, index) => {
                if (
                    !Number.isFinite(
                        value
                    )
                ) {
                    return;
                }

                const x =
                    index * step;

                const y =
                    rectangle.height -
                    (
                        Math.min(
                            maximum,
                            Math.max(
                                0,
                                value
                            )
                        ) /
                        maximum
                    ) *
                    (
                        rectangle.height -
                        10
                    ) -
                    5;

                if (!started) {
                    context.moveTo(
                        x,
                        y
                    );

                    started = true;
                } else {
                    context.lineTo(
                        x,
                        y
                    );
                }
            }
        );

    context.strokeStyle =
        lineColor;

    context.lineWidth = 2;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke();
}

function startNetworkMonitoring() {
    stopNetworkMonitoring();

    void updateNetworkMonitoring();

    securityNetworkInterval =
        window.setInterval(
            () => {
                void updateNetworkMonitoring();
            },
            SECURITY_NETWORK_INTERVAL
        );
}

function stopNetworkMonitoring() {
    clearInterval(
        securityNetworkInterval
    );

    securityNetworkInterval = null;
    securityNetworkBusy = false;
}

function startRelativeTimeUpdates() {
    clearInterval(
        securityRelativeTimeInterval
    );

    securityRelativeTimeInterval =
        window.setInterval(
            () => {
                renderScore();

                if (securityUser) {
                    renderSession(
                        securityUser
                    );
                }
            },
            SECURITY_TIME_INTERVAL
        );
}

function refreshLanguage() {
    applyTranslations();
    renderScore();
    renderFingerprint();
    renderNetworkMetadata();

    renderChecks(
        securityAssessment.checks ||
        getInitialChecks(
            securityUser
        )
    );

    if (securityUser) {
        renderSession(
            securityUser
        );
    }
}

function startObservers() {
    securityThemeObserver
        ?.disconnect();

    securityThemeObserver =
        new MutationObserver(
            drawLatencyChart
        );

    securityThemeObserver.observe(
        document.documentElement,
        {
            attributes: true,
            attributeFilter: [
                'data-theme',
                'class',
                'style'
            ]
        }
    );

    const canvas = getElement(
        'realTimeChart'
    );

    if (
        canvas &&
        typeof ResizeObserver !==
            'undefined'
    ) {
        securityResizeObserver
            ?.disconnect();

        securityResizeObserver =
            new ResizeObserver(
                drawLatencyChart
            );

        securityResizeObserver.observe(
            canvas
        );
    }
}

function bindConnectionListener(signal) {
    securityConnectionObject =
        getConnectionObject();

    securityConnectionHandler =
        renderNetworkMetadata;

    if (
        !securityConnectionObject
            ?.addEventListener
    ) {
        return;
    }

    try {
        securityConnectionObject
            .addEventListener(
                'change',
                securityConnectionHandler,
                {
                    signal
                }
            );
    } catch (error) {
        securityConnectionObject
            .addEventListener(
                'change',
                securityConnectionHandler
            );
    }
}

function removeConnectionListener() {
    if (
        securityConnectionObject
            ?.removeEventListener &&
        securityConnectionHandler
    ) {
        securityConnectionObject
            .removeEventListener(
                'change',
                securityConnectionHandler
            );
    }

    securityConnectionObject = null;
    securityConnectionHandler = null;
}

function bindEvents() {
    securityEventController?.abort();

    securityEventController =
        new AbortController();

    const { signal } =
        securityEventController;

    getElement('btn-back-security')
        ?.addEventListener(
            'click',
            () => {
                if (
                    typeof window
                        .goBackToSettingsMenu ===
                    'function'
                ) {
                    window
                        .goBackToSettingsMenu();

                    return;
                }

                if (
                    typeof window.switchTab ===
                    'function'
                ) {
                    window.switchTab(
                        null,
                        'edit-profile'
                    );

                    return;
                }

                window.history.back();
            },
            {
                signal
            }
        );

    getElement('btn-guest-redirect')
        ?.addEventListener(
            'click',
            () => {
                window.location.href =
                    '../login/login.html';
            },
            {
                signal
            }
        );

    getElement(
        'btn-start-complex-scan'
    )?.addEventListener(
        'click',
        () => {
            void runDiagnostic();
        },
        {
            signal
        }
    );

    getElement(
        'security-error-close'
    )?.addEventListener(
        'click',
        clearError,
        {
            signal
        }
    );

    window.addEventListener(
        'online',
        renderNetworkMetadata,
        {
            signal
        }
    );

    window.addEventListener(
        'offline',
        renderNetworkMetadata,
        {
            signal
        }
    );

    window.addEventListener(
        'languageChanged',
        refreshLanguage,
        {
            signal
        }
    );

    window.addEventListener(
        'appLanguageChanged',
        refreshLanguage,
        {
            signal
        }
    );

    bindConnectionListener(signal);
}

function showGuestView() {
    const guestView = getElement(
        'guest-view'
    );

    const authenticatedView =
        getElement(
            'auth-view'
        );

    if (guestView) {
        guestView.hidden = false;
    }

    if (authenticatedView) {
        authenticatedView.hidden =
            true;
    }

    setLiveStatus(
        'danger',
        'sec_signin_required'
    );

    stopNetworkMonitoring();
}

function showAuthenticatedView(
    user,
    token
) {
    const guestView = getElement(
        'guest-view'
    );

    const authenticatedView =
        getElement(
            'auth-view'
        );

    if (guestView) {
        guestView.hidden = true;
    }

    if (authenticatedView) {
        authenticatedView.hidden =
            false;
    }

    setLiveStatus(
        'safe',
        'sec_monitoring_active'
    );

    renderSession(user);
    renderFingerprint();
    renderNetworkMetadata();

    const cachedAssessment =
        readCachedAssessment(
            user.uid
        );

    if (cachedAssessment) {
        applyAssessment(
            cachedAssessment,
            {
                saveCache: false,
                force: true
            }
        );
    } else {
        securityAssessment =
            createEmptyAssessment();

        renderScore();

        renderChecks(
            getInitialChecks(user)
        );
    }

    startNetworkMonitoring();
    startRelativeTimeUpdates();
    startObservers();

    void loadSecurityAssessment(
        user,
        token
    );
}

function handleAuthenticatedUser(
    user,
    token
) {
    if (
        token !==
            securityInitToken ||
        !getRoot()
    ) {
        return;
    }

    clearTimeout(
        securityAuthFallbackTimer
    );

    securityAuthFallbackTimer = null;

    if (
        !user ||
        user.isAnonymous
    ) {
        securityUser = null;

        showGuestView();
        return;
    }

    securityUser = user;

    showAuthenticatedView(
        user,
        token
    );
}

function cleanupAccountSecurity() {
    securityInitToken += 1;
    securityScanRunId += 1;
    securityIsScanning = false;

    clearTimeout(
        securityAuthFallbackTimer
    );

    securityAuthFallbackTimer = null;

    securityEventController?.abort();
    securityEventController = null;

    securityAuthUnsubscribe?.();
    securityAuthUnsubscribe = null;

    stopNetworkMonitoring();

    clearInterval(
        securityRelativeTimeInterval
    );

    securityRelativeTimeInterval =
        null;

    clearTimeout(
        securityToastTimer
    );

    securityToastTimer = null;

    securityThemeObserver
        ?.disconnect();

    securityThemeObserver = null;

    securityResizeObserver
        ?.disconnect();

    securityResizeObserver = null;

    removeConnectionListener();

    document
        .getElementById(
            'security-toast'
        )
        ?.remove();

    securityUser = null;

    securityAssessment =
        createEmptyAssessment();

    securityLatencyHistory =
        new Array(24).fill(null);
}

export function destroyAccountSecurity() {
    cleanupAccountSecurity();
}

export function initAccountSecurity() {
    const root = getRoot();

    if (!root) {
        return;
    }

    cleanupAccountSecurity();

    const token =
        securityInitToken;

    applyTranslations();
    bindEvents();
    clearError();

    setLiveStatus(
        'loading',
        'sec_checking_session'
    );

    securityAuthFallbackTimer =
        window.setTimeout(
            () => {
                handleAuthenticatedUser(
                    auth.currentUser,
                    token
                );
            },
            SECURITY_AUTH_FALLBACK_DELAY
        );

    try {
        securityAuthUnsubscribe =
            onAuthStateChanged(
                auth,

                (user) => {
                    handleAuthenticatedUser(
                        user,
                        token
                    );
                },

                (error) => {
                    console.error(
                        'Firebase authentication listener failed:',
                        error
                    );

                    if (
                        token !==
                        securityInitToken
                    ) {
                        return;
                    }

                    clearTimeout(
                        securityAuthFallbackTimer
                    );

                    securityAuthFallbackTimer =
                        null;

                    showError(
                        'sec_load_error'
                    );

                    handleAuthenticatedUser(
                        auth.currentUser,
                        token
                    );
                }
            );
    } catch (error) {
        console.error(
            'Security screen initialization failed:',
            error
        );

        showError(
            'sec_load_error'
        );

        handleAuthenticatedUser(
            auth.currentUser,
            token
        );
    }
}

window.initAccountSecurity =
    initAccountSecurity;

window.destroyAccountSecurity =
    destroyAccountSecurity;
