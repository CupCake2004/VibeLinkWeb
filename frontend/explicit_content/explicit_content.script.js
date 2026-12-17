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


const CONTENT_SAFETY_DEFAULTS = Object.freeze({
    isEnabled: false,
    filterLevel: 'medium'
});

const CONTENT_SAFETY_STORAGE_KEY = 'vibelinkExplicitContent';

// Copy (2026-12-18): the filter masks explicit words in received chat messages; the old copy
// described images and posts, which the app does not filter.
const CONTENT_SAFETY_TEXT_UPDATE = {
    "ro": {
        "summaryOff": "Mesajele primite în conversații sunt afișate neschimbate.",
        "summaryMedium": "Cuvintele explicite din mesajele primite sunt mascate pe dispozitivul tău.",
        "summaryStrict": "Sunt mascate și cuvintele explicite mai blânde, nu doar cele grave.",
        "previewHeading": "Vezi cum apare un cuvânt mascat",
        "previewOff": "Cuvintele apar așa cum au fost scrise.",
        "previewMedium": "Cuvintele explicite apar ca „p•••”.",
        "previewStrict": "Sunt mascate mai multe cuvinte, inclusiv cele mai blânde.",
        "levelHeading": "Alege cât de strict este filtrul din chat",
        "blurDescription": "Maschează cuvintele explicite grave din mesajele primite.",
        "strictDescription": "Maschează și cuvintele explicite mai blânde.",
        "information": "Filtrul rulează doar pe dispozitivul tău și poate greși. Schimbă ce vezi tu, nu ce scrie partenerul.",
        "medium": "Standard",
        "strict": "Strict"
    },
    "en": {
        "summaryOff": "Messages you receive in conversations are shown unchanged.",
        "summaryMedium": "Explicit words in messages you receive are masked on your device.",
        "summaryStrict": "Milder explicit words are masked too, not only strong ones.",
        "previewHeading": "See how a masked word appears",
        "previewOff": "Words appear as they were written.",
        "previewMedium": "Explicit words appear as “p•••”.",
        "previewStrict": "More words are masked, including milder ones.",
        "levelHeading": "Choose how strict the chat filter is",
        "blurDescription": "Masks strong explicit words in the messages you receive.",
        "strictDescription": "Also masks milder explicit words.",
        "information": "The filter runs only on your device and can make mistakes. It changes what you see, not what your partner writes.",
        "medium": "Standard",
        "strict": "Strict"
    }
};

const CONTENT_SAFETY_COPY = {
    en: {
        reset: 'Restore defaults',
        resetConfirm:
            'Restore sensitive-content settings to their default values?',
        resetSuccessTitle: 'Settings restored',
        resetSuccessMessage:
            'Sensitive-content protection returned to its default level.',

        protectionOn: 'Protection on',
        protectionOff: 'Protection off',

        summaryOff: 'Flagged media remains visible.',
        summaryMedium:
            'Flagged images are blurred until you decide whether to view them.',
        summaryStrict:
            'Flagged images remain hidden behind a protected placeholder.',

        previewHeading: 'See how protected media appears',
        previewOff: 'Sensitive media is shown normally.',
        previewMedium: 'Sensitive media appears blurred.',
        previewStrict: 'Sensitive media stays hidden.',

        levelHeading: 'Choose what happens to flagged images',
        levelNoteOff: 'Turn on protection to choose a level.',
        levelNoteOn: 'Changes are saved automatically.',

        blurDescription:
            'Soften flagged images while keeping the post visible.',
        strictDescription:
            'Replace flagged media with a protected placeholder.',

        information:
            'Automated signals can make mistakes. This preference changes what you see, not what other people can upload.',

        off: 'Off',
        medium: 'Blur',
        strict: 'Hidden',

        errorTitle: 'Content preferences are unavailable',
        errorLoad:
            'Your saved preference could not be loaded. Local settings are still available.',
        errorSave:
            'Your content-protection preference could not be saved.',
        errorSignIn:
            'Sign in to manage sensitive-content protection.',
        retry: 'Retry',

        saveErrorTitle: 'Could not save',
        close: 'Close'
    },

    ro: {
        reset: 'Restabilește setările',
        resetConfirm:
            'Restabilești setările pentru conținut sensibil la valorile implicite?',
        resetSuccessTitle: 'Setări restabilite',
        resetSuccessMessage:
            'Protecția pentru conținut sensibil a revenit la nivelul implicit.',

        protectionOn: 'Protecție activă',
        protectionOff: 'Protecție oprită',

        summaryOff:
            'Conținutul marcat ca sensibil rămâne vizibil.',
        summaryMedium:
            'Imaginile marcate sunt estompate până când decizi dacă le vezi.',
        summaryStrict:
            'Imaginile marcate rămân ascunse în spatele unui substituent protejat.',

        previewHeading: 'Vezi cum apare conținutul protejat',
        previewOff: 'Conținutul sensibil este afișat normal.',
        previewMedium: 'Conținutul sensibil apare estompat.',
        previewStrict: 'Conținutul sensibil rămâne ascuns.',

        levelHeading:
            'Alege ce se întâmplă cu imaginile marcate',
        levelNoteOff:
            'Activează protecția pentru a alege un nivel.',
        levelNoteOn:
            'Modificările sunt salvate automat.',

        blurDescription:
            'Estompează imaginile marcate, păstrând postarea vizibilă.',
        strictDescription:
            'Înlocuiește imaginile marcate cu un substituent protejat.',

        information:
            'Semnalele automate pot greși. Această preferință schimbă ceea ce vezi tu, nu ceea ce pot încărca ceilalți.',

        off: 'Oprit',
        medium: 'Estompat',
        strict: 'Ascuns',

        errorTitle:
            'Preferințele pentru conținut nu sunt disponibile',
        errorLoad:
            'Preferința salvată nu a putut fi încărcată. Setările locale rămân disponibile.',
        errorSave:
            'Preferința pentru protecția conținutului nu a putut fi salvată.',
        errorSignIn:
            'Conectează-te pentru a gestiona protecția conținutului sensibil.',
        retry: 'Reîncearcă',

        saveErrorTitle: 'Salvarea a eșuat',
        close: 'Închide'
    }
};

for (const [language, texts] of Object.entries(CONTENT_SAFETY_TEXT_UPDATE)) {
    Object.assign(CONTENT_SAFETY_COPY[language], texts);
}

// Headings come from the shared language file; registered here so it stays unchanged.
const CONTENT_SAFETY_HEADINGS = {
    "ro": {
        "explicit_title": "Limbaj explicit",
        "explicit_desc": "Alege dacă VibeLink maschează cuvintele explicite din mesajele pe care le primești.",
        "explicit_toggle_title": "Filtrează limbajul explicit",
        "explicit_toggle_desc": "Cuvintele explicite din mesajele partenerului sunt mascate pe dispozitivul tău.",
        "explicit_examples_title": "Exemplu de mesaj filtrat",
        "explicit_hidden_label": "Cuvânt mascat",
        "explicit_caption_on": "Standard",
        "explicit_caption_off": "Strict",
        "explicit_options_title": "Nivelul filtrului"
    },
    "en": {
        "explicit_title": "Explicit language",
        "explicit_desc": "Choose whether VibeLink masks explicit words in the messages you receive.",
        "explicit_toggle_title": "Filter explicit language",
        "explicit_toggle_desc": "Explicit words in your partner’s messages are masked on your device.",
        "explicit_examples_title": "Example of a filtered message",
        "explicit_hidden_label": "Masked word",
        "explicit_caption_on": "Standard",
        "explicit_caption_off": "Strict",
        "explicit_options_title": "Filter level"
    }
};

for (const [language, texts] of Object.entries(CONTENT_SAFETY_HEADINGS)) {
    const table = window.LanguageProvider?.translations?.[language];
    if (table) Object.assign(table, texts);
}



let contentSafetyState = readLocalState();
let contentSafetySavedState = { ...contentSafetyState };

let contentSafetyUser = null;
let contentSafetyAuthUnsubscribe = null;
let contentSafetyEventController = null;

let contentSafetyInitToken = 0;
let contentSafetyRevision = 0;
let contentSafetyToastTimer = null;
let contentSafetySavingCount = 0;

let contentSafetySaveChain = Promise.resolve();


function getElement(id) {
    return document.getElementById(id);
}


function getRoot() {
    return document.querySelector('.content-safety');
}


function getCurrentLanguage() {
    const language =
        window.LanguageProvider?.currentLang ||
        localStorage.getItem('appLang') ||
        document.documentElement.lang ||
        'en';

    return String(language)
        .toLowerCase()
        .split('-')[0];
}


function copy(key) {
    const language = getCurrentLanguage();

    const translations =
        CONTENT_SAFETY_COPY[language] ||
        CONTENT_SAFETY_COPY.en;

    return translations[key] ??
        CONTENT_SAFETY_COPY.en[key] ??
        key;
}


function translate(key, fallback) {
    const value = window.LanguageProvider?.getText?.(key);

    if (!value || value === key) {
        return fallback;
    }

    return value;
}


function applyTranslations() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelectorAll('[data-content-copy]')
        .forEach((element) => {
            const key = element.dataset.contentCopy;

            if (key) {
                element.textContent = copy(key);
            }
        });

    getElement('content-safety-enabled')?.setAttribute(
        'aria-label',
        translate(
            'explicit_toggle_title',
            'Filter sensitive media'
        )
    );

    getElement('content-safety-levels')?.setAttribute(
        'aria-label',
        translate(
            'explicit_options_title',
            'Protection level'
        )
    );

    document
        .querySelector('.content-safety-info-button')
        ?.setAttribute(
            'aria-label',
            copy('information')
        );
}


function normalizeState(rawState) {
    const source =
        rawState &&
        typeof rawState === 'object'
            ? rawState
            : {};

    return {
        isEnabled:
            typeof source.isEnabled === 'boolean'
                ? source.isEnabled
                : CONTENT_SAFETY_DEFAULTS.isEnabled,

        filterLevel:
            source.filterLevel === 'strict' || source.filterLevel === 'high'
                ? 'strict'
                : 'medium'
    };
}

// The chat filter reads explicit_content.filterLevel and knows only 'low', 'medium' and
// 'high'. The page's strict level was stored as 'strict', which the chat ignored (no
// filtering at all); it is stored as 'high' now and both are read as strict.
function toStoredContentSafety(state) {
    return {
        isEnabled: state.isEnabled === true,
        filterLevel: state.filterLevel === 'strict' ? 'high' : 'medium'
    };
}


function statesAreEqual(left, right) {
    return (
        left.isEnabled === right.isEnabled &&
        left.filterLevel === right.filterLevel
    );
}


function readLocalState() {
    try {
        const rawValue = localStorage.getItem(
            CONTENT_SAFETY_STORAGE_KEY
        );

        if (!rawValue) {
            return { ...CONTENT_SAFETY_DEFAULTS };
        }

        return normalizeState(
            JSON.parse(rawValue)
        );
    } catch (error) {
        console.warn(
            'Could not read local content-safety settings:',
            error
        );

        return { ...CONTENT_SAFETY_DEFAULTS };
    }
}


function writeLocalState(state) {
    try {
        localStorage.setItem(
            CONTENT_SAFETY_STORAGE_KEY,
            JSON.stringify(
                normalizeState(state)
            )
        );
    } catch (error) {
        console.warn(
            'Could not save local content-safety settings:',
            error
        );
    }
}


function announce(message) {
    const announcer = getElement(
        'content-safety-announcer'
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


function setBusy(isBusy) {
    const content = getElement(
        'content-safety-content'
    );

    if (content) {
        content.setAttribute(
            'aria-busy',
            String(Boolean(isBusy))
        );
    }
}


function beginSaving() {
    contentSafetySavingCount += 1;
    setBusy(true);
}


function finishSaving() {
    contentSafetySavingCount = Math.max(
        0,
        contentSafetySavingCount - 1
    );

    setBusy(
        contentSafetySavingCount > 0
    );
}


function clearError() {
    const errorBox = getElement(
        'content-safety-error'
    );

    if (errorBox) {
        errorBox.hidden = true;
    }
}


function showError(message) {
    const errorBox = getElement(
        'content-safety-error'
    );

    const errorCopy = getElement(
        'content-safety-error-copy'
    );

    if (errorCopy) {
        errorCopy.textContent = message;
    }

    if (errorBox) {
        errorBox.hidden = false;
    }
}


function ensureToast() {
    let toast = document.getElementById(
        'content-safety-toast'
    );

    if (toast) {
        return toast;
    }

    toast = document.createElement('div');

    toast.id = 'content-safety-toast';
    toast.className = 'content-safety-toast';

    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.setAttribute('aria-atomic', 'true');

    toast.innerHTML = `
        <span
            class="content-safety-toast__icon"
            aria-hidden="true"
        >
            <i class="fa-solid fa-check"></i>
        </span>

        <span class="content-safety-toast__copy">
            <strong></strong>
            <span></span>
        </span>

        <button
            class="content-safety-toast__close"
            type="button"
        >
            <i
                class="fa-solid fa-xmark"
                aria-hidden="true"
            ></i>
        </button>
    `;

    toast
        .querySelector('.content-safety-toast__close')
        ?.addEventListener(
            'click',
            hideToast
        );

    document.body.appendChild(toast);

    return toast;
}


function hideToast() {
    clearTimeout(contentSafetyToastTimer);
    contentSafetyToastTimer = null;

    document
        .getElementById('content-safety-toast')
        ?.classList.remove('is-visible');
}


function showToast(type, title, message) {
    const toast = ensureToast();

    const icon = toast.querySelector(
        '.content-safety-toast__icon i'
    );

    const titleElement = toast.querySelector(
        '.content-safety-toast__copy strong'
    );

    const messageElement = toast.querySelector(
        '.content-safety-toast__copy span'
    );

    const closeButton = toast.querySelector(
        '.content-safety-toast__close'
    );

    toast.dataset.type = type;

    if (icon) {
        icon.className =
            type === 'error'
                ? 'fa-solid fa-circle-exclamation'
                : 'fa-solid fa-circle-check';
    }

    if (titleElement) {
        titleElement.textContent = title;
    }

    if (messageElement) {
        messageElement.textContent = message;
    }

    closeButton?.setAttribute(
        'aria-label',
        copy('close')
    );

    clearTimeout(contentSafetyToastTimer);

    toast.classList.remove('is-visible');

    window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
            toast.classList.add('is-visible');
        });
    });

    contentSafetyToastTimer =
        window.setTimeout(
            hideToast,
            4000
        );
}


function renderPreview(state) {
    const preview = getElement(
        'content-safety-preview'
    );

    const badge = getElement(
        'content-safety-preview-badge'
    );

    const previewCopy = getElement(
        'content-safety-preview-copy'
    );

    const previewIcon = getElement(
        'content-safety-preview-icon'
    );

    const mode = !state.isEnabled
        ? 'off'
        : state.filterLevel;

    if (preview) {
        preview.dataset.mode = mode;
    }

    if (badge) {
        badge.dataset.state = mode;

        badge.textContent =
            mode === 'strict'
                ? copy('strict')
                : mode === 'medium'
                    ? copy('medium')
                    : copy('off');
    }

    if (previewCopy) {
        previewCopy.textContent =
            mode === 'strict'
                ? copy('previewStrict')
                : mode === 'medium'
                    ? copy('previewMedium')
                    : copy('previewOff');
    }

    if (previewIcon) {
        previewIcon.className =
            mode === 'strict'
                ? 'fa-solid fa-lock'
                : mode === 'medium'
                    ? 'fa-solid fa-eye-slash'
                    : 'fa-regular fa-eye';
    }
}


function render() {
    const enabledInput = getElement(
        'content-safety-enabled'
    );

    const stateLabel = getElement(
        'content-safety-state-label'
    );

    const currentLevel = getElement(
        'content-safety-current-level'
    );

    const summary = getElement(
        'content-safety-summary'
    );

    const summaryIcon = getElement(
        'content-safety-summary-icon'
    );

    const levelNote = getElement(
        'content-safety-level-note'
    );

    const shieldIcon = getElement(
        'content-safety-shield-icon'
    );

    if (enabledInput) {
        enabledInput.checked =
            contentSafetyState.isEnabled;

        enabledInput.setAttribute(
            'aria-checked',
            String(
                contentSafetyState.isEnabled
            )
        );
    }

    if (stateLabel) {
        stateLabel.textContent =
            contentSafetyState.isEnabled
                ? copy('protectionOn')
                : copy('protectionOff');
    }

    if (currentLevel) {
        currentLevel.textContent =
            !contentSafetyState.isEnabled
                ? copy('off')
                : contentSafetyState.filterLevel === 'strict'
                    ? copy('strict')
                    : copy('medium');
    }

    if (summary) {
        summary.textContent =
            !contentSafetyState.isEnabled
                ? copy('summaryOff')
                : contentSafetyState.filterLevel === 'strict'
                    ? copy('summaryStrict')
                    : copy('summaryMedium');
    }

    if (summaryIcon) {
        summaryIcon.className =
            !contentSafetyState.isEnabled
                ? 'fa-regular fa-eye'
                : contentSafetyState.filterLevel === 'strict'
                    ? 'fa-solid fa-lock'
                    : 'fa-solid fa-eye-slash';
    }

    if (shieldIcon) {
        shieldIcon.className =
            contentSafetyState.isEnabled
                ? 'fa-solid fa-shield-heart'
                : 'fa-solid fa-shield';
    }

    if (levelNote) {
        levelNote.textContent =
            contentSafetyState.isEnabled
                ? copy('levelNoteOn')
                : copy('levelNoteOff');
    }

    document
        .querySelectorAll(
            '.content-safety-level'
        )
        .forEach((button) => {
            const isSelected =
                button.dataset.level ===
                contentSafetyState.filterLevel;

            button.classList.toggle(
                'is-selected',
                isSelected
            );

            button.setAttribute(
                'aria-checked',
                String(isSelected)
            );

            button.disabled =
                !contentSafetyState.isEnabled;
        });

    renderPreview(contentSafetyState);
}


function updateState(change) {
    contentSafetyRevision += 1;

    contentSafetyState = normalizeState({
        ...contentSafetyState,
        ...change
    });

    writeLocalState(contentSafetyState);
    render();

    void queueSave();
}


function withTimeout(promise, milliseconds) {
    return Promise.race([
        promise,

        new Promise((_, reject) => {
            window.setTimeout(() => {
                reject(
                    new Error(
                        'Content-safety request timed out.'
                    )
                );
            }, milliseconds);
        })
    ]);
}


function queueSave(options = {}) {
    const {
        force = false,
        successToast = false
    } = options;

    const user = contentSafetyUser;

    const stateSnapshot = {
        ...contentSafetyState
    };

    const token = contentSafetyInitToken;

    if (!user) {
        showError(copy('errorSignIn'));
        return Promise.resolve(false);
    }

    if (
        !force &&
        statesAreEqual(
            stateSnapshot,
            contentSafetySavedState
        )
    ) {
        return Promise.resolve(true);
    }

    contentSafetySaveChain =
        contentSafetySaveChain
            .catch(() => false)
            .then(async () => {
                if (
                    token !== contentSafetyInitToken ||
                    contentSafetyUser?.uid !== user.uid
                ) {
                    return false;
                }

                beginSaving();

                try {
                    await setDoc(
                        doc(
                            db,
                            'user_settings',
                            user.uid
                        ),
                        {
                            explicit_content: toStoredContentSafety(stateSnapshot),
                            last_updated:
                                serverTimestamp()
                        },
                        {
                            merge: true
                        }
                    );

                    if (
                        token !==
                            contentSafetyInitToken ||
                        contentSafetyUser?.uid !==
                            user.uid
                    ) {
                        return false;
                    }

                    contentSafetySavedState = {
                        ...stateSnapshot
                    };

                    clearError();

                    if (successToast) {
                        showToast(
                            'success',
                            copy('resetSuccessTitle'),
                            copy('resetSuccessMessage')
                        );
                    }

                    return true;
                } catch (error) {
                    console.error(
                        'Explicit content save failed:',
                        error
                    );

                    showError(
                        copy('errorSave')
                    );

                    showToast(
                        'error',
                        copy('saveErrorTitle'),
                        copy('errorSave')
                    );

                    return false;
                } finally {
                    finishSaving();
                }
            });

    return contentSafetySaveChain;
}


async function loadCloudState(user, token) {
    const revisionAtStart =
        contentSafetyRevision;

    beginSaving();
    clearError();

    try {
        const snapshot = await withTimeout(
            getDoc(
                doc(
                    db,
                    'user_settings',
                    user.uid
                )
            ),
            8000
        );

        if (
            token !== contentSafetyInitToken ||
            contentSafetyUser?.uid !== user.uid
        ) {
            return;
        }

        const savedState =
            snapshot.exists()
                ? snapshot.data().explicit_content
                : null;

        if (!savedState) {
            await setDoc(
                doc(
                    db,
                    'user_settings',
                    user.uid
                ),
                {
                    explicit_content: toStoredContentSafety(contentSafetyState),
                    last_updated:
                        serverTimestamp()
                },
                {
                    merge: true
                }
            );

            if (
                token !== contentSafetyInitToken ||
                contentSafetyUser?.uid !==
                    user.uid
            ) {
                return;
            }

            contentSafetySavedState = {
                ...contentSafetyState
            };

            return;
        }

        if (
            revisionAtStart !==
            contentSafetyRevision
        ) {
            return;
        }

        contentSafetyState =
            normalizeState(savedState);

        contentSafetySavedState = {
            ...contentSafetyState
        };

        writeLocalState(
            contentSafetyState
        );

        render();
    } catch (error) {
        console.error(
            'Explicit content load failed:',
            error
        );

        showError(
            copy('errorLoad')
        );

        render();
    } finally {
        finishSaving();
    }
}


function setControlsDisabled(disabled) {
    getRoot()
        ?.querySelectorAll(
            'button, input'
        )
        .forEach((control) => {
            control.disabled = disabled;
        });

    if (!disabled) {
        render();
    }
}


function bindEvents() {
    contentSafetyEventController?.abort();

    contentSafetyEventController =
        new AbortController();

    const { signal } =
        contentSafetyEventController;

    getElement('content-safety-enabled')
        ?.addEventListener(
            'change',
            (event) => {
                updateState({
                    isEnabled:
                        event.target.checked
                });

                announce(
                    event.target.checked
                        ? copy('protectionOn')
                        : copy('protectionOff')
                );
            },
            { signal }
        );

    document
        .querySelectorAll(
            '.content-safety-level'
        )
        .forEach((button) => {
            button.addEventListener(
                'click',
                () => {
                    if (
                        !contentSafetyState.isEnabled
                    ) {
                        return;
                    }

                    updateState({
                        filterLevel:
                            button.dataset.level ===
                            'strict'
                                ? 'strict'
                                : 'medium'
                    });

                    announce(
                        button.dataset.level ===
                            'strict'
                            ? copy('summaryStrict')
                            : copy('summaryMedium')
                    );
                },
                { signal }
            );
        });

    getElement('content-safety-reset')
        ?.addEventListener(
            'click',
            async () => {
                const confirmed =
                    window.confirm(
                        copy('resetConfirm')
                    );

                if (!confirmed) {
                    return;
                }

                contentSafetyRevision += 1;

                contentSafetyState = {
                    ...CONTENT_SAFETY_DEFAULTS
                };

                writeLocalState(
                    contentSafetyState
                );

                render();

                const saved = await queueSave({
                    force: true,
                    successToast: true
                });

                if (saved) {
                    announce(
                        copy('resetSuccessMessage')
                    );
                }
            },
            { signal }
        );

    getElement('content-safety-retry')
        ?.addEventListener(
            'click',
            () => {
                if (!contentSafetyUser) {
                    showError(
                        copy('errorSignIn')
                    );

                    return;
                }

                void loadCloudState(
                    contentSafetyUser,
                    contentSafetyInitToken
                );
            },
            { signal }
        );
}


function cleanupExplicitContent() {
    contentSafetyInitToken += 1;

    contentSafetyEventController?.abort();
    contentSafetyEventController = null;

    contentSafetyAuthUnsubscribe?.();
    contentSafetyAuthUnsubscribe = null;

    clearTimeout(
        contentSafetyToastTimer
    );

    contentSafetyToastTimer = null;

    document
        .getElementById(
            'content-safety-toast'
        )
        ?.remove();

    contentSafetyUser = null;
    contentSafetySavingCount = 0;

    setBusy(false);
}


export function initExplicitContent() {
    const root = getRoot();

    if (!root) {
        return;
    }

    cleanupExplicitContent();

    const token =
        contentSafetyInitToken;

    contentSafetyState =
        readLocalState();

    contentSafetySavedState = {
        ...contentSafetyState
    };

    applyTranslations();
    bindEvents();
    render();
    clearError();

    contentSafetyAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                if (
                    token !==
                    contentSafetyInitToken
                ) {
                    return;
                }

                contentSafetyUser =
                    user || null;

                if (!user) {
                    setControlsDisabled(true);

                    showError(
                        copy('errorSignIn')
                    );

                    return;
                }

                setControlsDisabled(false);

                void loadCloudState(
                    user,
                    token
                );
            }
        );
}


export function destroyExplicitContent() {
    cleanupExplicitContent();
}


window.initExplicitContent =
    initExplicitContent;

window.destroyExplicitContent =
    destroyExplicitContent;
