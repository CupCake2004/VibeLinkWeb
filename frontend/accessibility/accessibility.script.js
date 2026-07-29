import { auth } from '../login/firebase-config.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const ACCESSIBILITY_DEFAULTS = Object.freeze({
    themeMode: 'light',
    fontSizeLevel: 0,
    contrastLevel: 0,
    reduceMotion: false,
    highlightActions: false,
    screenReader: false
});


let accessibilityProvider = null;
let accessibilityEventController = null;
let accessibilityAuthUnsubscribe = null;

let accessibilityFontTimer = null;
let accessibilityContrastTimer = null;
let accessibilityProviderTimer = null;
let accessibilityToastTimer = null;

let accessibilityCurrentUser = null;
let accessibilityInitialized = false;


function getElement(id) {
    return document.getElementById(id);
}


function getRoot() {
    return document.querySelector('.accessibility-settings');
}


function getTranslation(key, fallback) {
    const translated = window.LanguageProvider?.getText?.(key);

    if (!translated || translated === key) {
        return fallback;
    }

    return translated;
}


function getCurrentLanguage() {
    const provider = window.LanguageProvider;

    const providerLanguage =
        provider?.getCurrentLanguage?.() ||
        provider?.currentLanguage ||
        provider?.currentLang;

    const storedLanguage =
        localStorage.getItem('selectedLanguage') ||
        localStorage.getItem('appLanguage') ||
        localStorage.getItem('language') ||
        localStorage.getItem('lang');

    const documentLanguage =
        document.documentElement.lang;

    return String(
        providerLanguage ||
        storedLanguage ||
        documentLanguage ||
        'en'
    )
        .toLowerCase()
        .split('-')[0];
}


function getBooleanLabel(enabled) {
    const language = getCurrentLanguage();

    if (language === 'ro') {
        return enabled ? 'Pornit' : 'Oprit';
    }

    return enabled ? 'On' : 'Off';
}


function announce(message) {
    const announcer = getElement('accessibility-announcer');

    if (!announcer) {
        return;
    }

    announcer.textContent = '';

    window.setTimeout(() => {
        announcer.textContent = String(message || '');
    }, 25);
}


function ensureAccessibilityToast() {
    let toast = document.getElementById(
        'accessibility-reset-toast'
    );

    if (toast) {
        return toast;
    }

    toast = document.createElement('div');

    toast.id = 'accessibility-reset-toast';
    toast.className = 'accessibility-toast';

    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.setAttribute('aria-atomic', 'true');

    toast.innerHTML = `
        <span class="accessibility-toast__icon" aria-hidden="true">
            <i class="fa-solid fa-circle-check"></i>
        </span>

        <span class="accessibility-toast__content">
            <strong class="accessibility-toast__title"></strong>
            <span class="accessibility-toast__message"></span>
        </span>

        <button
            class="accessibility-toast__close"
            type="button"
            aria-label="Close"
        >
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
    `;

    toast
        .querySelector('.accessibility-toast__close')
        ?.addEventListener(
            'click',
            hideAccessibilityToast
        );

    document.body.appendChild(toast);

    return toast;
}


function hideAccessibilityToast() {
    clearTimeout(accessibilityToastTimer);
    accessibilityToastTimer = null;

    document
        .getElementById('accessibility-reset-toast')
        ?.classList.remove('is-visible');
}


function showAccessibilityToast(message) {
    const toast = ensureAccessibilityToast();

    const titleElement = toast.querySelector(
        '.accessibility-toast__title'
    );

    const messageElement = toast.querySelector(
        '.accessibility-toast__message'
    );

    const closeButton = toast.querySelector(
        '.accessibility-toast__close'
    );

    if (titleElement) {
        titleElement.textContent = getTranslation(
            'settings_accessibility_title',
            'Accessibility'
        );
    }

    if (messageElement) {
        messageElement.textContent = message;
    }

    closeButton?.setAttribute(
        'aria-label',
        getCurrentLanguage() === 'ro'
            ? 'Închide'
            : 'Close'
    );

    clearTimeout(accessibilityToastTimer);

    toast.classList.remove('is-visible');

    window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
            toast.classList.add('is-visible');
        });
    });

    accessibilityToastTimer = window.setTimeout(
        hideAccessibilityToast,
        4000
    );
}


function applyTranslations() {
    window.LanguageProvider?.translatePage?.();

    getElement('accessibility-font-size')?.setAttribute(
        'aria-label',
        getTranslation(
            'settings_accessibility_font_aria',
            'Text size'
        )
    );

    getElement('accessibility-contrast')?.setAttribute(
        'aria-label',
        getTranslation(
            'settings_accessibility_contrast_aria',
            'Contrast'
        )
    );

    document
        .querySelector('.accessibility-theme-options')
        ?.setAttribute(
            'aria-label',
            getTranslation(
                'settings_accessibility_theme_group_aria',
                'Application theme'
            )
        );
}


function clampNumber(
    value,
    minimum,
    maximum,
    fallback = minimum
) {
    const parsedValue = Number(value);

    if (!Number.isFinite(parsedValue)) {
        return fallback;
    }

    return Math.min(
        maximum,
        Math.max(minimum, parsedValue)
    );
}


function readBoolean(key) {
    return localStorage.getItem(key) === 'true';
}


function readState(provider) {
    return {
        themeMode:
            localStorage.getItem(provider.KEYS.THEME) === 'dark'
                ? 'dark'
                : 'light',

        fontSizeLevel: clampNumber(
            localStorage.getItem(provider.KEYS.FONT_SIZE),
            0,
            100,
            ACCESSIBILITY_DEFAULTS.fontSizeLevel
        ),

        contrastLevel: clampNumber(
            localStorage.getItem(provider.KEYS.CONTRAST),
            0,
            50,
            ACCESSIBILITY_DEFAULTS.contrastLevel
        ),

        reduceMotion: readBoolean(
            provider.KEYS.REDUCE_MOTION
        ),

        highlightActions: readBoolean(
            provider.KEYS.HIGHLIGHT
        ),

        screenReader: readBoolean(
            provider.KEYS.SCREEN_READER
        )
    };
}


function formatFontValue(value) {
    const numberValue = Number(value);

    if (numberValue === 0) {
        return getTranslation(
            'settings_accessibility_value_normal',
            'Normal'
        );
    }

    const relativeIncrease = Math.round(
        numberValue * 0.2
    );

    return `+${relativeIncrease}%`;
}


function formatContrastValue(value) {
    const numberValue = Number(value);

    if (numberValue === 0) {
        return getTranslation(
            'settings_accessibility_value_standard',
            'Standard'
        );
    }

    return `+${numberValue}`;
}


function setActiveTheme(themeMode) {
    document
        .querySelectorAll('.accessibility-theme-option')
        .forEach((button) => {
            const isActive =
                button.dataset.themeChoice === themeMode;

            button.classList.toggle(
                'is-active',
                isActive
            );

            button.setAttribute(
                'aria-checked',
                String(isActive)
            );

            button.tabIndex = isActive ? 0 : -1;
        });
}


function getUserName(user) {
    const displayName = user?.displayName?.trim();

    if (displayName) {
        return displayName;
    }

    const emailUsername = user?.email
        ?.split('@')[0]
        ?.trim();

    if (emailUsername) {
        return emailUsername;
    }

    return 'VibeLink';
}


function renderSummaryUser(user) {
    const nameElement = getElement(
        'accessibility-summary-user'
    );

    const avatar = getElement(
        'accessibility-summary-avatar'
    );

    const fallback = getElement(
        'accessibility-summary-avatar-fallback'
    );

    if (nameElement) {
        nameElement.textContent = getUserName(user);
    }

    if (!avatar || !fallback) {
        return;
    }

    const photoURL = user?.photoURL?.trim();

    avatar.onload = null;
    avatar.onerror = null;

    if (!photoURL) {
        avatar.hidden = true;
        avatar.removeAttribute('src');
        fallback.hidden = false;

        return;
    }

    avatar.hidden = true;
    fallback.hidden = false;

    avatar.onload = () => {
        avatar.hidden = false;
        fallback.hidden = true;
    };

    avatar.onerror = () => {
        avatar.hidden = true;
        avatar.removeAttribute('src');
        fallback.hidden = false;
    };

    avatar.src = photoURL;
}


function setSummaryBoolean(elementId, enabled) {
    const element = getElement(elementId);

    if (!element) {
        return;
    }

    const normalizedValue = Boolean(enabled);

    element.dataset.enabled = String(normalizedValue);
    element.textContent = getBooleanLabel(normalizedValue);
}


function updateAccessibilitySummary(state) {
    const fontValue = getElement(
        'accessibility-summary-font'
    );

    const contrastValue = getElement(
        'accessibility-summary-contrast'
    );

    const themeValue = getElement(
        'accessibility-summary-theme'
    );

    const themeIcon = getElement(
        'accessibility-summary-theme-icon'
    );

    if (fontValue) {
        fontValue.textContent = formatFontValue(
            state.fontSizeLevel
        );
    }

    if (contrastValue) {
        contrastValue.textContent = formatContrastValue(
            state.contrastLevel
        );
    }

    if (themeValue) {
        themeValue.textContent =
            state.themeMode === 'dark'
                ? getTranslation(
                    'settings_accessibility_theme_dark',
                    'Dark'
                )
                : getTranslation(
                    'settings_accessibility_theme_light',
                    'Light'
                );
    }

    if (themeIcon) {
        themeIcon.className =
            state.themeMode === 'dark'
                ? 'fa-solid fa-moon'
                : 'fa-solid fa-sun';
    }

    setSummaryBoolean(
        'accessibility-summary-motion',
        state.reduceMotion
    );

    setSummaryBoolean(
        'accessibility-summary-focus',
        state.highlightActions
    );

    setSummaryBoolean(
        'accessibility-summary-announcements',
        state.screenReader
    );

    renderSummaryUser(
        accessibilityCurrentUser ||
        auth.currentUser
    );
}


function render(provider) {
    const state = readState(provider);

    setActiveTheme(state.themeMode);

    const fontInput = getElement(
        'accessibility-font-size'
    );

    const contrastInput = getElement(
        'accessibility-contrast'
    );

    const fontOutput = getElement(
        'accessibility-font-value'
    );

    const contrastOutput = getElement(
        'accessibility-contrast-value'
    );

    const reduceMotionInput = getElement(
        'accessibility-reduce-motion'
    );

    const highlightInput = getElement(
        'accessibility-highlight'
    );

    const announcementsInput = getElement(
        'accessibility-reader'
    );

    if (fontInput) {
        fontInput.value = String(
            state.fontSizeLevel
        );
    }

    if (contrastInput) {
        contrastInput.value = String(
            state.contrastLevel
        );
    }

    if (fontOutput) {
        fontOutput.textContent = formatFontValue(
            state.fontSizeLevel
        );
    }

    if (contrastOutput) {
        contrastOutput.textContent = formatContrastValue(
            state.contrastLevel
        );
    }

    if (reduceMotionInput) {
        reduceMotionInput.checked =
            state.reduceMotion;
    }

    if (highlightInput) {
        highlightInput.checked =
            state.highlightActions;
    }

    if (announcementsInput) {
        announcementsInput.checked =
            state.screenReader;
    }

    updateAccessibilitySummary(state);
}


function disableControls(disabled) {
    getRoot()
        ?.querySelectorAll('button, input')
        .forEach((control) => {
            control.disabled = disabled;
        });
}


async function saveCompleteState(provider, state) {
    if (
        typeof provider.saveStateToCloud ===
        'function'
    ) {
        return provider.saveStateToCloud(state);
    }

    await Promise.all([
        provider.saveSettingToCloud?.(
            'themeMode',
            state.themeMode
        ),

        provider.saveSettingToCloud?.(
            'fontSizeLevel',
            state.fontSizeLevel
        ),

        provider.saveSettingToCloud?.(
            'contrastLevel',
            state.contrastLevel
        ),

        provider.saveSettingToCloud?.(
            'reduceMotion',
            state.reduceMotion
        ),

        provider.saveSettingToCloud?.(
            'highlightActions',
            state.highlightActions
        ),

        provider.saveSettingToCloud?.(
            'screenReader',
            state.screenReader
        )
    ]);

    return true;
}


function bindEvents(provider) {
    accessibilityEventController?.abort();

    accessibilityEventController =
        new AbortController();

    const { signal } = accessibilityEventController;

    document
        .querySelectorAll('.accessibility-theme-option')
        .forEach((button) => {
            button.addEventListener(
                'click',
                () => {
                    const themeMode =
                        button.dataset.themeChoice;

                    provider.setThemeMode(themeMode);

                    setActiveTheme(themeMode);

                    updateAccessibilitySummary(
                        readState(provider)
                    );

                    announce(
                        themeMode === 'dark'
                            ? getTranslation(
                                'settings_accessibility_theme_dark_announcement',
                                'Dark theme enabled.'
                            )
                            : getTranslation(
                                'settings_accessibility_theme_light_announcement',
                                'Light theme enabled.'
                            )
                    );
                },
                { signal }
            );
        });

    getElement('accessibility-font-size')
        ?.addEventListener(
            'input',
            (event) => {
                const value = clampNumber(
                    event.target.value,
                    0,
                    100,
                    0
                );

                provider.setFontSize(value, false);

                const output = getElement(
                    'accessibility-font-value'
                );

                if (output) {
                    output.textContent =
                        formatFontValue(value);
                }

                updateAccessibilitySummary({
                    ...readState(provider),
                    fontSizeLevel: value
                });

                clearTimeout(accessibilityFontTimer);

                accessibilityFontTimer =
                    window.setTimeout(async () => {
                        await provider
                            .saveSettingToCloud?.(
                                'fontSizeLevel',
                                value
                            );

                        announce(
                            getTranslation(
                                'settings_accessibility_font_saved_announcement',
                                'Text size updated.'
                            )
                        );
                    }, 450);
            },
            { signal }
        );

    getElement('accessibility-contrast')
        ?.addEventListener(
            'input',
            (event) => {
                const value = clampNumber(
                    event.target.value,
                    0,
                    50,
                    0
                );

                provider.setContrast(value, false);

                const output = getElement(
                    'accessibility-contrast-value'
                );

                if (output) {
                    output.textContent =
                        formatContrastValue(value);
                }

                updateAccessibilitySummary({
                    ...readState(provider),
                    contrastLevel: value
                });

                clearTimeout(
                    accessibilityContrastTimer
                );

                accessibilityContrastTimer =
                    window.setTimeout(async () => {
                        await provider
                            .saveSettingToCloud?.(
                                'contrastLevel',
                                value
                            );

                        announce(
                            getTranslation(
                                'settings_accessibility_contrast_saved_announcement',
                                'Contrast updated.'
                            )
                        );
                    }, 450);
            },
            { signal }
        );

    getElement('accessibility-reduce-motion')
        ?.addEventListener(
            'change',
            (event) => {
                const enabled =
                    event.target.checked;

                provider.setReduceMotion(enabled);

                updateAccessibilitySummary({
                    ...readState(provider),
                    reduceMotion: enabled
                });

                announce(
                    enabled
                        ? getTranslation(
                            'settings_accessibility_motion_enabled_announcement',
                            'Reduced motion enabled.'
                        )
                        : getTranslation(
                            'settings_accessibility_motion_disabled_announcement',
                            'Reduced motion disabled.'
                        )
                );
            },
            { signal }
        );

    getElement('accessibility-highlight')
        ?.addEventListener(
            'change',
            (event) => {
                const enabled =
                    event.target.checked;

                provider.setHighlightActions(enabled);

                updateAccessibilitySummary({
                    ...readState(provider),
                    highlightActions: enabled
                });

                announce(
                    enabled
                        ? getTranslation(
                            'settings_accessibility_focus_enabled_announcement',
                            'Strong focus indicators enabled.'
                        )
                        : getTranslation(
                            'settings_accessibility_focus_disabled_announcement',
                            'Strong focus indicators disabled.'
                        )
                );
            },
            { signal }
        );

    getElement('accessibility-reader')
        ?.addEventListener(
            'change',
            (event) => {
                const enabled =
                    event.target.checked;

                announce(
                    enabled
                        ? getTranslation(
                            'settings_accessibility_announcements_enabled',
                            'Accessibility announcements enabled.'
                        )
                        : getTranslation(
                            'settings_accessibility_announcements_disabled',
                            'Accessibility announcements disabled.'
                        )
                );

                provider.setScreenReader(enabled);

                updateAccessibilitySummary({
                    ...readState(provider),
                    screenReader: enabled
                });
            },
            { signal }
        );

    getElement('accessibility-reset')
        ?.addEventListener(
            'click',
            async () => {
                const confirmed = window.confirm(
                    getTranslation(
                        'settings_accessibility_reset_confirm',
                        'Restore all accessibility settings to their default values?'
                    )
                );

                if (!confirmed) {
                    return;
                }

                const resetButton = getElement(
                    'accessibility-reset'
                );

                if (resetButton) {
                    resetButton.disabled = true;
                }

                try {
                    clearTimeout(accessibilityFontTimer);
                    clearTimeout(accessibilityContrastTimer);

                    provider.applyState(
                        ACCESSIBILITY_DEFAULTS,
                        false
                    );

                    await saveCompleteState(
                        provider,
                        ACCESSIBILITY_DEFAULTS
                    );

                    render(provider);

                    const restoredMessage =
                        getTranslation(
                            'settings_accessibility_defaults_restored_announcement',
                            'Accessibility settings were restored to their default values.'
                        );

                    showAccessibilityToast(
                        restoredMessage
                    );

                    announce(restoredMessage);
                } catch (error) {
                    console.error(
                        'Accessibility settings could not be reset:',
                        error
                    );
                } finally {
                    if (resetButton) {
                        resetButton.disabled = false;
                    }
                }
            },
            { signal }
        );
}


function startAuthListener(provider) {
    accessibilityAuthUnsubscribe?.();

    accessibilityAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                accessibilityCurrentUser =
                    user || null;

                renderSummaryUser(
                    accessibilityCurrentUser
                );

                updateAccessibilitySummary(
                    readState(provider)
                );
            }
        );
}


function startAccessibility(provider) {
    const root = getRoot();

    if (
        !root ||
        !provider ||
        accessibilityInitialized
    ) {
        return;
    }

    accessibilityProvider = provider;
    accessibilityInitialized = true;

    clearTimeout(accessibilityProviderTimer);

    provider.init?.();

    applyTranslations();
    disableControls(false);

    render(provider);
    bindEvents(provider);
    startAuthListener(provider);

    Promise
        .resolve(provider.syncFromCloud?.())
        .finally(() => {
            if (
                accessibilityInitialized &&
                getRoot()
            ) {
                render(provider);
            }
        });
}


function waitForThemeProvider(attempt = 0) {
    if (window.ThemeProvider) {
        startAccessibility(
            window.ThemeProvider
        );

        return;
    }

    if (attempt >= 40) {
        console.error(
            'ThemeProvider was not found. Check theme_manager.script.js loading.'
        );

        disableControls(true);
        return;
    }

    accessibilityProviderTimer =
        window.setTimeout(() => {
            waitForThemeProvider(attempt + 1);
        }, 50);
}


export function destroyAccessibility() {
    clearTimeout(accessibilityFontTimer);
    clearTimeout(accessibilityContrastTimer);
    clearTimeout(accessibilityProviderTimer);
    clearTimeout(accessibilityToastTimer);

    accessibilityFontTimer = null;
    accessibilityContrastTimer = null;
    accessibilityProviderTimer = null;
    accessibilityToastTimer = null;

    accessibilityEventController?.abort();
    accessibilityEventController = null;

    accessibilityAuthUnsubscribe?.();
    accessibilityAuthUnsubscribe = null;

    document
        .getElementById('accessibility-reset-toast')
        ?.remove();

    accessibilityCurrentUser = null;
    accessibilityProvider = null;
    accessibilityInitialized = false;
}


export function initAccessibility() {
    const root = getRoot();

    if (!root) {
        return;
    }

    destroyAccessibility();

    applyTranslations();
    waitForThemeProvider();
}


window.initAccessibility = initAccessibility;
window.destroyAccessibility = destroyAccessibility;
