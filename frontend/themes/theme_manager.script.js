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


const ACCESSIBILITY_DEFAULTS = Object.freeze({
    themeMode: 'light',
    contrastLevel: 0,
    fontSizeLevel: 0,
    reduceMotion: false,
    highlightActions: false,
    screenReader: false
});


const ACCESSIBILITY_LIMITS = Object.freeze({
    contrastMinimum: 0,
    contrastMaximum: 50,
    fontMinimum: 0,
    fontMaximum: 100
});


function clampNumber(value, minimum, maximum, fallback = minimum) {
    const parsedValue = Number(value);

    if (!Number.isFinite(parsedValue)) {
        return fallback;
    }

    return Math.min(
        maximum,
        Math.max(minimum, parsedValue)
    );
}


function normalizeBoolean(value, fallback = false) {
    if (typeof value === 'boolean') {
        return value;
    }

    if (value === 'true') {
        return true;
    }

    if (value === 'false') {
        return false;
    }

    return fallback;
}


function normalizeTheme(value) {
    return value === 'dark'
        ? 'dark'
        : 'light';
}


function readLocalStorage(key, fallback = null) {
    try {
        const value = localStorage.getItem(key);

        return value === null
            ? fallback
            : value;
    } catch (error) {
        console.warn(
            `Nu s-a putut citi valoarea "${key}" din localStorage:`,
            error
        );

        return fallback;
    }
}


function writeLocalStorage(key, value) {
    try {
        localStorage.setItem(
            key,
            String(value)
        );

        return true;
    } catch (error) {
        console.warn(
            `Nu s-a putut salva valoarea "${key}" în localStorage:`,
            error
        );

        return false;
    }
}


function roundColor(value) {
    return Math.round(
        Math.min(255, Math.max(0, value))
    );
}


function rgb(red, green, blue) {
    return `rgb(${roundColor(red)}, ${roundColor(green)}, ${roundColor(blue)})`;
}


const ThemeProvider = {
    KEYS: {
        THEME: 'themeMode',
        CONTRAST: 'contrastLevel',
        FONT_SIZE: 'fontSizeLevel',
        REDUCE_MOTION: 'reduceMotion',
        HIGHLIGHT: 'highlightActions',
        SCREEN_READER: 'screenReader'
    },


    COLLECTION: 'user_accessibility',


    currentUser: null,
    initialized: false,
    ready: false,
    authUnsubscribe: null,
    syncPromise: null,
    LIGHT_SHIFT: 0.5,


    colorsLightStart: {
        start: [230, 240, 255],
        end: [145, 160, 235],
        card: [180, 210, 255],
        icon: [67, 97, 238]
    },


    colorsLightTarget: {
        start: [0, 220, 255],
        end: [255, 0, 150],
        card: [155, 195, 250],
        icon: [255, 0, 128]
    },


    colorsDarkStart: {
        start: [20, 18, 60],
        end: [80, 45, 130],
        card: [44, 62, 80],
        icon: [176, 108, 255]
    },


    colorsDarkTarget: {
        start: [0, 0, 0],
        end: [200, 0, 110],
        card: [25, 35, 55],
        icon: [255, 64, 129]
    },


    init: function() {
        if (this.initialized) {
            return;
        }

        this.initialized = true;

        try {
            this.injectAccessibilityStyles();
            this.loadAllLocal();

            this.ready = true;

            document.dispatchEvent(
                new CustomEvent('themeproviderready', {
                    detail: {
                        provider: this
                    }
                })
            );

            if (!auth) {
                console.warn(
                    'ThemeProvider nu poate accesa Firebase Auth.'
                );

                return;
            }

            this.authUnsubscribe = onAuthStateChanged(
                auth,
                async (user) => {
                    this.currentUser = user || null;

                    if (!user) {
                        return;
                    }

                    await this.syncFromCloud();
                }
            );
        } catch (error) {
            console.error(
                'ThemeProvider nu s-a putut inițializa:',
                error
            );
        }
    },


    destroy: function() {
        this.authUnsubscribe?.();

        this.authUnsubscribe = null;
        this.currentUser = null;
        this.syncPromise = null;
        this.initialized = false;
        this.ready = false;
    },


    injectAccessibilityStyles: function() {
        if (
            document.getElementById(
                'global-accessibility-styles'
            )
        ) {
            return;
        }

        const style = document.createElement('style');

        style.id = 'global-accessibility-styles';

        style.textContent = `
            :root {
                --app-zoom: 1;
                --dynamic-card-padding: 22px;
                --status-safe: #15966d;
                --status-danger: #d9465f;
                --status-warn: #d97706;
                --status-info: #3977e8;
                --toast-state-success:
                    var(--status-safe);
                --toast-state-error:
                    var(--status-danger);
                --toast-state-warning:
                    var(--status-warn);
                --toast-state-info:
                    var(--status-info);
                --accessibility-focus-ring:
                    color-mix(
                        in srgb,
                        var(--nav-icon-active) 55%,
                        transparent
                    );
            }

            .sr-only,
            .accessibility-sr-only {
                position: absolute !important;
                width: 1px !important;
                height: 1px !important;
                padding: 0 !important;
                margin: -1px !important;
                overflow: hidden !important;
                clip: rect(0, 0, 0, 0) !important;
                white-space: nowrap !important;
                border: 0 !important;
            }

            body.highlight-mode
            :is(
                button,
                a,
                input,
                textarea,
                select,
                [role="button"],
                [role="switch"],
                [role="radio"]
            ):focus-visible {
                outline:
                    4px solid
                    var(--nav-icon-active) !important;
                outline-offset: 4px !important;
            }

            html[data-screen-reader-mode="enhanced"]
            :is(
                button,
                a,
                input,
                textarea,
                select,
                [role="button"],
                [role="switch"],
                [role="radio"]
            ):focus-visible {
                outline-width: 4px;
            }

            html.reduce-motion *,
            html.reduce-motion *::before,
            html.reduce-motion *::after,
            body.reduce-motion *,
            body.reduce-motion *::before,
            body.reduce-motion *::after {
                scroll-behavior: auto !important;
                animation-duration: 0.01ms !important;
                animation-delay: 0ms !important;
                animation-iteration-count: 1 !important;
                transition-duration: 0.01ms !important;
                transition-delay: 0ms !important;
            }
        `;

        document.head.appendChild(style);
    },


    getLocalState: function() {
        return {
            themeMode: normalizeTheme(
                readLocalStorage(
                    this.KEYS.THEME,
                    ACCESSIBILITY_DEFAULTS.themeMode
                )
            ),

            contrastLevel: clampNumber(
                readLocalStorage(
                    this.KEYS.CONTRAST,
                    ACCESSIBILITY_DEFAULTS.contrastLevel
                ),
                ACCESSIBILITY_LIMITS.contrastMinimum,
                ACCESSIBILITY_LIMITS.contrastMaximum,
                ACCESSIBILITY_DEFAULTS.contrastLevel
            ),

            fontSizeLevel: clampNumber(
                readLocalStorage(
                    this.KEYS.FONT_SIZE,
                    ACCESSIBILITY_DEFAULTS.fontSizeLevel
                ),
                ACCESSIBILITY_LIMITS.fontMinimum,
                ACCESSIBILITY_LIMITS.fontMaximum,
                ACCESSIBILITY_DEFAULTS.fontSizeLevel
            ),

            reduceMotion: normalizeBoolean(
                readLocalStorage(
                    this.KEYS.REDUCE_MOTION,
                    ACCESSIBILITY_DEFAULTS.reduceMotion
                ),
                ACCESSIBILITY_DEFAULTS.reduceMotion
            ),

            highlightActions: normalizeBoolean(
                readLocalStorage(
                    this.KEYS.HIGHLIGHT,
                    ACCESSIBILITY_DEFAULTS.highlightActions
                ),
                ACCESSIBILITY_DEFAULTS.highlightActions
            ),

            screenReader: normalizeBoolean(
                readLocalStorage(
                    this.KEYS.SCREEN_READER,
                    ACCESSIBILITY_DEFAULTS.screenReader
                ),
                ACCESSIBILITY_DEFAULTS.screenReader
            )
        };
    },


    normalizeState: function(
        rawState,
        fallbackState = ACCESSIBILITY_DEFAULTS
    ) {
        const data =
            rawState &&
            typeof rawState === 'object'
                ? rawState
                : {};

        return {
            themeMode:
                data.themeMode !== undefined
                    ? normalizeTheme(data.themeMode)
                    : fallbackState.themeMode,

            contrastLevel:
                data.contrastLevel !== undefined
                    ? clampNumber(
                        data.contrastLevel,
                        ACCESSIBILITY_LIMITS.contrastMinimum,
                        ACCESSIBILITY_LIMITS.contrastMaximum,
                        fallbackState.contrastLevel
                    )
                    : fallbackState.contrastLevel,

            fontSizeLevel:
                data.fontSizeLevel !== undefined
                    ? clampNumber(
                        data.fontSizeLevel,
                        ACCESSIBILITY_LIMITS.fontMinimum,
                        ACCESSIBILITY_LIMITS.fontMaximum,
                        fallbackState.fontSizeLevel
                    )
                    : fallbackState.fontSizeLevel,

            reduceMotion:
                data.reduceMotion !== undefined
                    ? normalizeBoolean(
                        data.reduceMotion,
                        fallbackState.reduceMotion
                    )
                    : fallbackState.reduceMotion,

            highlightActions:
                data.highlightActions !== undefined
                    ? normalizeBoolean(
                        data.highlightActions,
                        fallbackState.highlightActions
                    )
                    : fallbackState.highlightActions,

            screenReader:
                data.screenReader !== undefined
                    ? normalizeBoolean(
                        data.screenReader,
                        fallbackState.screenReader
                    )
                    : fallbackState.screenReader
        };
    },


    loadAllLocal: function() {
        this.applyState(
            this.getLocalState(),
            false
        );
    },


    applyState: function(
        state,
        saveToCloud = false
    ) {
        const normalizedState =
            this.normalizeState(state);

        this.setThemeMode(
            normalizedState.themeMode,
            saveToCloud
        );

        this.setContrast(
            normalizedState.contrastLevel,
            saveToCloud
        );

        this.setFontSize(
            normalizedState.fontSizeLevel,
            saveToCloud
        );

        this.setReduceMotion(
            normalizedState.reduceMotion,
            saveToCloud
        );

        this.setHighlightActions(
            normalizedState.highlightActions,
            saveToCloud
        );

        this.setScreenReader(
            normalizedState.screenReader,
            saveToCloud
        );
    },


    saveSettingToCloud: async function(key, value) {
        if (!this.currentUser || !db) {
            return false;
        }

        try {
            await setDoc(
                doc(
                    db,
                    this.COLLECTION,
                    this.currentUser.uid
                ),
                {
                    [key]: value,
                    updatedAt: serverTimestamp()
                },
                {
                    merge: true
                }
            );

            return true;
        } catch (error) {
            console.error(
                `Setarea "${key}" nu a putut fi salvată:`,
                error
            );

            return false;
        }
    },


    saveStateToCloud: async function(state) {
        if (!this.currentUser || !db) {
            return false;
        }

        const normalizedState =
            this.normalizeState(state);

        try {
            await setDoc(
                doc(
                    db,
                    this.COLLECTION,
                    this.currentUser.uid
                ),
                {
                    ...normalizedState,
                    updatedAt: serverTimestamp()
                },
                {
                    merge: true
                }
            );

            return true;
        } catch (error) {
            console.error(
                'Setările de accesibilitate nu au putut fi salvate:',
                error
            );

            return false;
        }
    },


    syncFromCloud: async function() {
        if (!this.currentUser || !db) {
            return false;
        }

        if (this.syncPromise) {
            return this.syncPromise;
        }

        this.syncPromise = (async () => {
            try {
                const documentReference = doc(
                    db,
                    this.COLLECTION,
                    this.currentUser.uid
                );

                const snapshot = await getDoc(
                    documentReference
                );

                const localState =
                    this.getLocalState();

                if (!snapshot.exists()) {
                    await setDoc(
                        documentReference,
                        {
                            ...localState,
                            updatedAt: serverTimestamp()
                        },
                        {
                            merge: true
                        }
                    );

                    return true;
                }

                const cloudState =
                    this.normalizeState(
                        snapshot.data(),
                        localState
                    );

                this.applyState(
                    cloudState,
                    false
                );

                return true;
            } catch (error) {
                console.error(
                    'Setările de accesibilitate nu au putut fi sincronizate:',
                    error
                );

                return false;
            } finally {
                this.syncPromise = null;
            }
        })();

        return this.syncPromise;
    },


    lerp: function(start, end, progress) {
        return start + (end - start) * progress;
    },


    loadTheme: function() {
        this.applyTheme(
            normalizeTheme(
                readLocalStorage(
                    this.KEYS.THEME,
                    ACCESSIBILITY_DEFAULTS.themeMode
                )
            )
        );
    },


    applyTheme: function(mode) {
        const normalizedMode =
            normalizeTheme(mode);

        if (normalizedMode === 'dark') {
            document.documentElement.setAttribute(
                'data-theme',
                'dark'
            );

            document.documentElement.style.colorScheme =
                'dark';
        } else {
            document.documentElement.removeAttribute(
                'data-theme'
            );

            document.documentElement.style.colorScheme =
                'light';
        }

        const themeIcon =
            document.getElementById(
                'theme-toggle-icon'
            );

        if (themeIcon) {
            themeIcon.className =
                normalizedMode === 'dark'
                    ? 'fa-solid fa-moon'
                    : 'fa-solid fa-sun';
        }
    },


    setThemeMode: function(
        mode,
        saveToCloud = true
    ) {
        const normalizedMode =
            normalizeTheme(mode);

        writeLocalStorage(
            this.KEYS.THEME,
            normalizedMode
        );

        this.applyTheme(normalizedMode);

        this.applyContrast(
            readLocalStorage(
                this.KEYS.CONTRAST,
                ACCESSIBILITY_DEFAULTS.contrastLevel
            )
        );

        if (saveToCloud) {
            void this.saveSettingToCloud(
                'themeMode',
                normalizedMode
            );
        }

        return normalizedMode;
    },


    toggleTheme: function(forceDark) {
        const useDarkTheme =
            typeof forceDark === 'boolean'
                ? forceDark
                : document.documentElement.getAttribute(
                    'data-theme'
                ) !== 'dark';

        return this.setThemeMode(
            useDarkTheme
                ? 'dark'
                : 'light'
        );
    },


    loadContrast: function() {
        this.applyContrast(
            readLocalStorage(
                this.KEYS.CONTRAST,
                ACCESSIBILITY_DEFAULTS.contrastLevel
            )
        );
    },


    setContrast: function(
        value,
        saveToCloud = true
    ) {
        const normalizedValue =
            clampNumber(
                value,
                ACCESSIBILITY_LIMITS.contrastMinimum,
                ACCESSIBILITY_LIMITS.contrastMaximum,
                ACCESSIBILITY_DEFAULTS.contrastLevel
            );

        writeLocalStorage(
            this.KEYS.CONTRAST,
            normalizedValue
        );

        this.applyContrast(normalizedValue);

        if (saveToCloud) {
            void this.saveSettingToCloud(
                'contrastLevel',
                normalizedValue
            );
        }

        return normalizedValue;
    },


    applyContrast: function(value) {
        const sliderValue =
            clampNumber(
                value,
                ACCESSIBILITY_LIMITS.contrastMinimum,
                ACCESSIBILITY_LIMITS.contrastMaximum,
                ACCESSIBILITY_DEFAULTS.contrastLevel
            );

        const rawProgress =
            sliderValue /
            ACCESSIBILITY_LIMITS.contrastMaximum;

        const isDark =
            document.documentElement.getAttribute(
                'data-theme'
            ) === 'dark';

        const startSet =
            isDark
                ? this.colorsDarkStart
                : this.colorsLightStart;

        const targetSet =
            isDark
                ? this.colorsDarkTarget
                : this.colorsLightTarget;

        let progress;

        if (isDark) {
            progress = rawProgress;
        } else {
            progress =
                this.LIGHT_SHIFT +
                rawProgress *
                (1 - this.LIGHT_SHIFT);
        }

        const startColor = rgb(
            this.lerp(
                startSet.start[0],
                targetSet.start[0],
                progress
            ),
            this.lerp(
                startSet.start[1],
                targetSet.start[1],
                progress
            ),
            this.lerp(
                startSet.start[2],
                targetSet.start[2],
                progress
            )
        );

        const endColor = rgb(
            this.lerp(
                startSet.end[0],
                targetSet.end[0],
                progress
            ),
            this.lerp(
                startSet.end[1],
                targetSet.end[1],
                progress
            ),
            this.lerp(
                startSet.end[2],
                targetSet.end[2],
                progress
            )
        );

        const cardColor = rgb(
            this.lerp(
                startSet.card[0],
                targetSet.card[0],
                progress
            ),
            this.lerp(
                startSet.card[1],
                targetSet.card[1],
                progress
            ),
            this.lerp(
                startSet.card[2],
                targetSet.card[2],
                progress
            )
        );

        const iconColor = rgb(
            this.lerp(
                startSet.icon[0],
                targetSet.icon[0],
                progress
            ),
            this.lerp(
                startSet.icon[1],
                targetSet.icon[1],
                progress
            ),
            this.lerp(
                startSet.icon[2],
                targetSet.icon[2],
                progress
            )
        );

        const root =
            document.documentElement.style;

        root.setProperty(
            '--bg-gradient-start',
            startColor
        );

        root.setProperty(
            '--bg-gradient-end',
            endColor
        );

        root.setProperty(
            '--card-bg',
            cardColor
        );

        root.setProperty(
            '--nav-icon-active',
            iconColor
        );

        root.setProperty(
            '--text-main',
            isDark
                ? '#ffffff'
                : '#000000'
        );

        document.documentElement.dataset.contrastLevel =
            String(sliderValue);
        // Shared numeric theme contract, including intermediate slider values.
        // Decorative CSS combines this with its light/dark defaults.
        root.setProperty('--theme-contrast-progress', String(rawProgress));
    },


    loadFontSize: function() {
        this.applyFontSize(
            readLocalStorage(
                this.KEYS.FONT_SIZE,
                ACCESSIBILITY_DEFAULTS.fontSizeLevel
            )
        );
    },


    setFontSize: function(
        value,
        saveToCloud = true
    ) {
        const normalizedValue =
            clampNumber(
                value,
                ACCESSIBILITY_LIMITS.fontMinimum,
                ACCESSIBILITY_LIMITS.fontMaximum,
                ACCESSIBILITY_DEFAULTS.fontSizeLevel
            );

        writeLocalStorage(
            this.KEYS.FONT_SIZE,
            normalizedValue
        );

        this.applyFontSize(normalizedValue);

        if (saveToCloud) {
            void this.saveSettingToCloud(
                'fontSizeLevel',
                normalizedValue
            );
        }

        return normalizedValue;
    },


    applyFontSize: function(value) {
        const sliderValue =
            clampNumber(
                value,
                ACCESSIBILITY_LIMITS.fontMinimum,
                ACCESSIBILITY_LIMITS.fontMaximum,
                ACCESSIBILITY_DEFAULTS.fontSizeLevel
            );

        const dynamicPadding =
            Math.max(
                10,
                22 -
                sliderValue * 0.1
            );

        const root =
            document.documentElement;
        const widthGrowth = 'var(--app-layout-width-growth, 0px)';

        root.style.setProperty(
            '--app-zoom',
            '1'
        );

        root.style.setProperty(
            '--app-viewport-width',
            '100vw'
        );

        root.style.setProperty(
            '--app-viewport-height',
            '100vh'
        );

        root.style.setProperty(
            '--dynamic-card-padding',
            `calc(${dynamicPadding * 0.75}px + ${dynamicPadding} * ${widthGrowth})`
        );

        document.documentElement.dataset.fontSizeLevel =
            String(sliderValue);

        root.style.transform = '';
        root.style.transformOrigin = '';
        root.style.removeProperty('zoom');

        root.style.width = '100%';
        root.style.height = '100%';
        root.style.minHeight = '100%';
        const referenceFontSize = 12 + sliderValue * 0.024;
        root.style.fontSize = `calc(${referenceFontSize}px + ${referenceFontSize / 0.75} * ${widthGrowth})`;

        if (document.body) {
            document.body.style.transform = '';
            document.body.style.removeProperty('zoom');
            document.body.style.width = '100%';
            document.body.style.height = '100%';
            document.body.style.minHeight = '100%';
        }

        const layoutContainer =
            document.querySelector(
                '.layout-container'
            );

        if (layoutContainer) {
            layoutContainer.style.transform = '';
            layoutContainer.style.width = '100%';
            layoutContainer.style.height = '100%';
            layoutContainer.style.minHeight = '100%';
        }

    },


    loadMotion: function() {
        this.applyMotion(
            normalizeBoolean(
                readLocalStorage(
                    this.KEYS.REDUCE_MOTION,
                    ACCESSIBILITY_DEFAULTS.reduceMotion
                )
            )
        );
    },


    setReduceMotion: function(
        value,
        saveToCloud = true
    ) {
        const normalizedValue =
            Boolean(value);

        writeLocalStorage(
            this.KEYS.REDUCE_MOTION,
            normalizedValue
        );

        this.applyMotion(normalizedValue);

        if (saveToCloud) {
            void this.saveSettingToCloud(
                'reduceMotion',
                normalizedValue
            );
        }

        return normalizedValue;
    },


    applyMotion: function(value) {
        document.documentElement.classList.toggle(
            'reduce-motion',
            Boolean(value)
        );

        document.body?.classList.toggle(
            'reduce-motion',
            Boolean(value)
        );
    },


    loadHighlight: function() {
        this.applyHighlight(
            normalizeBoolean(
                readLocalStorage(
                    this.KEYS.HIGHLIGHT,
                    ACCESSIBILITY_DEFAULTS.highlightActions
                )
            )
        );
    },


    setHighlightActions: function(
        value,
        saveToCloud = true
    ) {
        const normalizedValue =
            Boolean(value);

        writeLocalStorage(
            this.KEYS.HIGHLIGHT,
            normalizedValue
        );

        this.applyHighlight(normalizedValue);

        if (saveToCloud) {
            void this.saveSettingToCloud(
                'highlightActions',
                normalizedValue
            );
        }

        return normalizedValue;
    },


    applyHighlight: function(value) {
        document.documentElement.classList.toggle(
            'highlight-mode',
            Boolean(value)
        );

        document.body?.classList.toggle(
            'highlight-mode',
            Boolean(value)
        );
    },


    loadScreenReader: function() {
        this.applyScreenReader(
            normalizeBoolean(
                readLocalStorage(
                    this.KEYS.SCREEN_READER,
                    ACCESSIBILITY_DEFAULTS.screenReader
                )
            )
        );
    },


    setScreenReader: function(
        value,
        saveToCloud = true
    ) {
        const normalizedValue =
            Boolean(value);

        writeLocalStorage(
            this.KEYS.SCREEN_READER,
            normalizedValue
        );

        this.applyScreenReader(normalizedValue);

        if (saveToCloud) {
            void this.saveSettingToCloud(
                'screenReader',
                normalizedValue
            );
        }

        return normalizedValue;
    },


    applyScreenReader: function(value) {
        document.documentElement.dataset.screenReaderMode =
            value
                ? 'enhanced'
                : 'standard';

        this.ensureLiveAnnouncer();
    },


    ensureLiveAnnouncer: function() {
        let announcer =
            document.getElementById(
                'global-accessibility-announcer'
            );

        if (announcer) {
            return announcer;
        }

        if (!document.body) {
            return null;
        }

        announcer =
            document.createElement('div');

        announcer.id =
            'global-accessibility-announcer';

        announcer.className =
            'accessibility-sr-only';

        announcer.setAttribute(
            'aria-live',
            'polite'
        );

        announcer.setAttribute(
            'aria-atomic',
            'true'
        );

        document.body.appendChild(announcer);

        return announcer;
    },


    announce: function(message) {
        if (
            document.documentElement.dataset
                .screenReaderMode !== 'enhanced'
        ) {
            return;
        }

        const announcer =
            this.ensureLiveAnnouncer();

        if (!announcer) {
            return;
        }

        announcer.textContent = '';

        window.setTimeout(() => {
            announcer.textContent =
                String(message || '');
        }, 30);
    }
};


window.ThemeProvider = ThemeProvider;


if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        () => ThemeProvider.init(),
        {
            once: true
        }
    );
} else {
    ThemeProvider.init();
}
