/* frontend/avatar/avatar.script.js */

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

const AVATAR_VERSION = 1;
const AUTO_SAVE_DELAY = 450;

const DEFAULT_AVATAR = Object.freeze({
    skinTone: 'warmMedium',
    hairStyle: 'short',
    hairColor: 'espresso',
    eyes: 'round',
    mouth: 'smile',
    outfitStyle: 'hoodie',
    outfitColor: 'vibePink',
    accessory: 'none',
    background: 'rose'
});

const AVATAR_CATALOG = {
    skin: [
        {
            titleKey: 'avatar_option_skin_tone',
            field: 'skinTone',
            type: 'color',
            options: [
                { value: 'porcelain', color: '#f6d2bd', labelKey: 'avatar_skin_porcelain' },
                { value: 'lightWarm', color: '#edb98a', labelKey: 'avatar_skin_light_warm' },
                { value: 'warmMedium', color: '#c9825d', labelKey: 'avatar_skin_warm_medium' },
                { value: 'goldenBrown', color: '#a85f3e', labelKey: 'avatar_skin_golden_brown' },
                { value: 'deepBrown', color: '#71452f', labelKey: 'avatar_skin_deep_brown' },
                { value: 'espresso', color: '#443027', labelKey: 'avatar_skin_espresso' }
            ]
        }
    ],
    hair: [
        {
            titleKey: 'avatar_option_hair_style',
            field: 'hairStyle',
            type: 'style',
            options: [
                { value: 'short', icon: 'fa-user', labelKey: 'avatar_hair_short' },
                { value: 'long', icon: 'fa-user', labelKey: 'avatar_hair_long' },
                { value: 'curly', icon: 'fa-cloud', labelKey: 'avatar_hair_curly' },
                { value: 'bun', icon: 'fa-circle', labelKey: 'avatar_hair_bun' },
                { value: 'locs', icon: 'fa-grip-lines-vertical', labelKey: 'avatar_hair_locs' },
                { value: 'buzz', icon: 'fa-user-large', labelKey: 'avatar_hair_buzz' }
            ]
        },
        {
            titleKey: 'avatar_option_hair_color',
            field: 'hairColor',
            type: 'color',
            options: [
                { value: 'midnight', color: '#171821', labelKey: 'avatar_color_midnight' },
                { value: 'espresso', color: '#3a2927', labelKey: 'avatar_color_espresso' },
                { value: 'chestnut', color: '#75452d', labelKey: 'avatar_color_chestnut' },
                { value: 'honey', color: '#d09a4a', labelKey: 'avatar_color_honey' },
                { value: 'copper', color: '#b95738', labelKey: 'avatar_color_copper' },
                { value: 'vibePink', color: '#e84a9b', labelKey: 'avatar_color_vibe_pink' }
            ]
        }
    ],
    face: [
        {
            titleKey: 'avatar_option_eyes',
            field: 'eyes',
            type: 'style',
            options: [
                { value: 'round', icon: 'fa-eye', labelKey: 'avatar_eyes_round' },
                { value: 'soft', icon: 'fa-minus', labelKey: 'avatar_eyes_soft' },
                { value: 'happy', icon: 'fa-face-smile-beam', labelKey: 'avatar_eyes_happy' },
                { value: 'wink', icon: 'fa-face-grin-wink', labelKey: 'avatar_eyes_wink' }
            ]
        },
        {
            titleKey: 'avatar_option_mouth',
            field: 'mouth',
            type: 'style',
            options: [
                { value: 'smile', icon: 'fa-face-smile', labelKey: 'avatar_mouth_smile' },
                { value: 'grin', icon: 'fa-face-grin', labelKey: 'avatar_mouth_grin' },
                { value: 'neutral', icon: 'fa-face-meh', labelKey: 'avatar_mouth_neutral' },
                { value: 'surprised', icon: 'fa-face-surprise', labelKey: 'avatar_mouth_surprised' },
                { value: 'smirk', icon: 'fa-face-smile', labelKey: 'avatar_mouth_smirk' }
            ]
        }
    ],
    outfit: [
        {
            titleKey: 'avatar_option_outfit_style',
            field: 'outfitStyle',
            type: 'style',
            options: [
                { value: 'hoodie', icon: 'fa-shirt', labelKey: 'avatar_outfit_hoodie' },
                { value: 'shirt', icon: 'fa-shirt', labelKey: 'avatar_outfit_shirt' },
                { value: 'jacket', icon: 'fa-vest', labelKey: 'avatar_outfit_jacket' },
                { value: 'sweater', icon: 'fa-shirt', labelKey: 'avatar_outfit_sweater' }
            ]
        },
        {
            titleKey: 'avatar_option_outfit_color',
            field: 'outfitColor',
            type: 'color',
            options: [
                { value: 'vibePink', color: '#ec4899', labelKey: 'avatar_color_vibe_pink' },
                { value: 'violet', color: '#8b5cf6', labelKey: 'avatar_color_violet' },
                { value: 'ocean', color: '#2887d8', labelKey: 'avatar_color_ocean' },
                { value: 'mint', color: '#28a982', labelKey: 'avatar_color_mint' },
                { value: 'sunset', color: '#e8763a', labelKey: 'avatar_color_sunset' },
                { value: 'graphite', color: '#3c4658', labelKey: 'avatar_color_graphite' }
            ]
        }
    ],
    accessory: [
        {
            titleKey: 'avatar_option_accessory',
            field: 'accessory',
            type: 'style',
            options: [
                { value: 'none', icon: 'fa-ban', labelKey: 'avatar_accessory_none' },
                { value: 'glasses', icon: 'fa-glasses', labelKey: 'avatar_accessory_glasses' },
                { value: 'sunglasses', icon: 'fa-glasses', labelKey: 'avatar_accessory_sunglasses' },
                { value: 'headphones', icon: 'fa-headphones', labelKey: 'avatar_accessory_headphones' },
                { value: 'earrings', icon: 'fa-gem', labelKey: 'avatar_accessory_earrings' }
            ]
        }
    ],
    background: [
        {
            titleKey: 'avatar_option_background',
            field: 'background',
            type: 'color',
            options: [
                { value: 'rose', color: '#f4b8d6', labelKey: 'avatar_background_rose' },
                { value: 'plum', color: '#6f1b61', labelKey: 'avatar_background_plum' },
                { value: 'sky', color: '#7cc7ed', labelKey: 'avatar_background_sky' },
                { value: 'mint', color: '#8ed6be', labelKey: 'avatar_background_mint' },
                { value: 'sun', color: '#f6c76d', labelKey: 'avatar_background_sun' },
                { value: 'night', color: '#27334d', labelKey: 'avatar_background_night' }
            ]
        }
    ]
};

const VALID_CATEGORIES = new Set(Object.keys(AVATAR_CATALOG));
const FIELD_OPTIONS = buildFieldOptions();

let currentUser = null;
let currentConfig = { ...DEFAULT_AVATAR };
let activeCategory = 'skin';
let isLoading = true;
let authObserverUnsubscribe = null;
let autoSaveTimer = null;
let saveQueue = Promise.resolve();
let changeRevision = 0;

function buildFieldOptions() {
    const result = new Map();

    Object.values(AVATAR_CATALOG)
        .flat()
        .forEach((group) => {
            result.set(
                group.field,
                new Map(
                    group.options.map((option) => [option.value, option])
                )
            );
        });

    return result;
}

/* TRADUCERI */

function getTranslatedText(translationKey) {
    const languageProvider = window.LanguageProvider;

    if (languageProvider && typeof languageProvider.getText === 'function') {
        const translatedText = languageProvider.getText(translationKey);

        if (typeof translatedText === 'string' && translatedText.trim()) {
            return translatedText;
        }
    }

    return translationKey;
}

function translateStaticContent() {
    if (window.LanguageProvider && typeof window.LanguageProvider.translatePage === 'function') {
        window.LanguageProvider.translatePage();
    }
}

/* CONFIGURAȚIE */

function sanitizeAvatarConfig(candidateConfig) {
    const safeConfig = { ...DEFAULT_AVATAR };

    if (!candidateConfig || typeof candidateConfig !== 'object') {
        return safeConfig;
    }

    Object.keys(DEFAULT_AVATAR).forEach((field) => {
        const allowedOptions = FIELD_OPTIONS.get(field);
        const candidateValue = candidateConfig[field];

        if (allowedOptions && allowedOptions.has(candidateValue)) {
            safeConfig[field] = candidateValue;
        }
    });

    return safeConfig;
}

function getOption(field, value) {
    return FIELD_OPTIONS.get(field)?.get(value) || null;
}

function getRandomOptionValue(field) {
    const options = Array.from(FIELD_OPTIONS.get(field)?.keys() || []);

    if (options.length === 0) {
        return DEFAULT_AVATAR[field];
    }

    return options[Math.floor(Math.random() * options.length)];
}

/* ELEMENTE ȘI FEEDBACK */

function getRoot() {
    return document.getElementById('avatar-creator-root');
}

function getPreviewSvg() {
    return document.getElementById('avatar-preview');
}

function setSaveStatus(translationKey, state) {
    const status = document.getElementById('avatar-save-status');
    const text = document.getElementById('avatar-save-status-text');

    if (!status || !text) {
        return;
    }

    status.dataset.state = state;
    text.textContent = getTranslatedText(translationKey);
}

function hideFeedback() {
    const feedback = document.getElementById('avatar-feedback');

    if (feedback) {
        feedback.hidden = true;
    }
}

function showFeedback(translationKey) {
    const feedback = document.getElementById('avatar-feedback');
    const text = document.getElementById('avatar-feedback-text');

    if (!feedback || !text) {
        return;
    }

    text.textContent = getTranslatedText(translationKey);
    feedback.hidden = false;
}

/* AVATAR SVG */

function toggleSvgVariants(svg, attributeName, activeValue) {
    svg.querySelectorAll(`[${attributeName}]`).forEach((element) => {
        element.style.display = element.getAttribute(attributeName) === activeValue
            ? ''
            : 'none';
    });
}

function applyAvatarConfigToSvg(svg, candidateConfig) {
    if (!svg) {
        return;
    }

    const config = sanitizeAvatarConfig(candidateConfig);
    const skinOption = getOption('skinTone', config.skinTone);
    const hairOption = getOption('hairColor', config.hairColor);
    const outfitOption = getOption('outfitColor', config.outfitColor);
    const backgroundOption = getOption('background', config.background);

    svg.style.setProperty('--avatar-skin-color', skinOption?.color || '#c9825d');
    svg.style.setProperty('--avatar-hair-color', hairOption?.color || '#3a2927');
    svg.style.setProperty('--avatar-outfit-color', outfitOption?.color || '#ec4899');

    const background = svg.querySelector('#avatar-background');
    if (background) {
        background.setAttribute('fill', backgroundOption?.color || '#f4b8d6');
    }

    toggleSvgVariants(svg, 'data-avatar-hair-back', config.hairStyle);
    toggleSvgVariants(svg, 'data-avatar-hair-front', config.hairStyle);
    toggleSvgVariants(svg, 'data-avatar-eyes', config.eyes);
    toggleSvgVariants(svg, 'data-avatar-mouth', config.mouth);
    toggleSvgVariants(svg, 'data-avatar-outfit', config.outfitStyle);
    toggleSvgVariants(svg, 'data-avatar-accessory', config.accessory);
}

function updateAvatarPreview() {
    applyAvatarConfigToSvg(getPreviewSvg(), currentConfig);
}

/* CONTROALE */

function createOptionButton(group, option) {
    const button = document.createElement('button');
    const isSelected = currentConfig[group.field] === option.value;
    const label = getTranslatedText(option.labelKey);

    button.type = 'button';
    button.className = `avatar-option${isSelected ? ' is-selected' : ''}`;
    button.dataset.avatarField = group.field;
    button.dataset.avatarValue = option.value;
    button.disabled = isLoading || !currentUser;
    button.setAttribute('aria-pressed', String(isSelected));
    button.setAttribute('aria-label', label);
    button.title = label;

    if (group.type === 'color') {
        button.classList.add('avatar-color-option');

        const swatch = document.createElement('span');
        swatch.className = 'avatar-color-option__swatch';
        swatch.style.setProperty('--option-color', option.color);
        button.appendChild(swatch);
    } else {
        const iconContainer = document.createElement('span');
        iconContainer.className = 'avatar-option__icon';

        const icon = document.createElement('i');
        icon.className = `fa-solid ${option.icon}`;
        icon.setAttribute('aria-hidden', 'true');
        iconContainer.appendChild(icon);

        const labelElement = document.createElement('span');
        labelElement.className = 'avatar-option__label';
        labelElement.textContent = label;

        button.append(iconContainer, labelElement);
    }

    const check = document.createElement('span');
    check.className = 'avatar-option__check';
    check.setAttribute('aria-hidden', 'true');

    const checkIcon = document.createElement('i');
    checkIcon.className = 'fa-solid fa-check';
    check.appendChild(checkIcon);
    button.appendChild(check);

    return button;
}

function renderOptions() {
    const container = document.getElementById('avatar-options-container');

    if (!container) {
        return;
    }

    container.innerHTML = '';

    AVATAR_CATALOG[activeCategory].forEach((group) => {
        const section = document.createElement('section');
        section.className = 'avatar-option-group';

        const title = document.createElement('h4');
        title.className = 'avatar-option-group__title';
        title.textContent = getTranslatedText(group.titleKey);

        const grid = document.createElement('div');
        grid.className = `avatar-option-grid${group.type === 'color' ? ' avatar-option-grid--colors' : ''}`;

        group.options.forEach((option) => {
            grid.appendChild(createOptionButton(group, option));
        });

        section.append(title, grid);
        container.appendChild(section);
    });
}

function updateCategoryTabs() {
    getRoot()?.querySelectorAll('[data-avatar-category]').forEach((button) => {
        const selected = button.dataset.avatarCategory === activeCategory;
        button.classList.toggle('is-active', selected);
        button.setAttribute('aria-selected', String(selected));
    });
}

function updateEditor() {
    updateAvatarPreview();
    updateCategoryTabs();
    renderOptions();

    const randomizeButton = document.getElementById('avatar-randomize-button');
    const resetButton = document.getElementById('avatar-reset-button');
    const disabled = isLoading || !currentUser;

    if (randomizeButton) {
        randomizeButton.disabled = disabled;
    }

    if (resetButton) {
        resetButton.disabled = disabled;
    }
}

function selectAvatarOption(field, value) {
    if (isLoading || !currentUser || !FIELD_OPTIONS.get(field)?.has(value)) {
        return;
    }

    if (currentConfig[field] === value) {
        return;
    }

    hideFeedback();
    currentConfig = {
        ...currentConfig,
        [field]: value
    };

    updateEditor();
    scheduleAutomaticSave();
}

function randomizeAvatar() {
    if (isLoading || !currentUser) {
        return;
    }

    const randomizedConfig = {};
    Object.keys(DEFAULT_AVATAR).forEach((field) => {
        randomizedConfig[field] = getRandomOptionValue(field);
    });

    currentConfig = randomizedConfig;
    hideFeedback();
    updateEditor();
    scheduleAutomaticSave();
}

function resetAvatar() {
    if (isLoading || !currentUser) {
        return;
    }

    currentConfig = { ...DEFAULT_AVATAR };
    hideFeedback();
    updateEditor();
    scheduleAutomaticSave();
}

/* FIREBASE */

async function loadAvatarFromFirebase(uid) {
    isLoading = true;
    hideFeedback();
    setSaveStatus('avatar_status_loading', 'loading');
    updateEditor();

    try {
        const avatarReference = doc(db, 'user_avatars', uid);
        const avatarSnapshot = await getDoc(avatarReference);

        currentConfig = avatarSnapshot.exists()
            ? sanitizeAvatarConfig(avatarSnapshot.data().configuration)
            : { ...DEFAULT_AVATAR };

        isLoading = false;
        updateEditor();
        setSaveStatus('avatar_status_saved', 'saved');
    } catch (error) {
        console.error('Unable to load avatar:', error);
        currentConfig = { ...DEFAULT_AVATAR };
        isLoading = false;
        updateEditor();
        setSaveStatus('avatar_status_error', 'error');
        showFeedback('avatar_load_error');
    }
}

async function persistAvatar(uid, configuration, revision) {
    setSaveStatus('avatar_status_saving', 'saving');

    try {
        await setDoc(
            doc(db, 'user_avatars', uid),
            {
                configuration,
                avatar_version: AVATAR_VERSION,
                updated_at: serverTimestamp()
            },
            { merge: true }
        );

        if (currentUser?.uid === uid && revision === changeRevision) {
            setSaveStatus('avatar_status_saved', 'saved');
        }
    } catch (error) {
        console.error('Unable to save avatar:', error);

        if (currentUser?.uid === uid && revision === changeRevision) {
            setSaveStatus('avatar_status_error', 'error');
            showFeedback('avatar_save_error');
        }
    }
}

function queueAvatarSave(revision, configuration) {
    if (!currentUser) {
        setSaveStatus('avatar_status_login_required', 'error');
        return Promise.resolve();
    }

    const uid = currentUser.uid;

    saveQueue = saveQueue
        .catch(() => undefined)
        .then(() => persistAvatar(uid, configuration, revision));

    return saveQueue;
}

function scheduleAutomaticSave() {
    if (!currentUser) {
        return;
    }

    changeRevision += 1;
    const revision = changeRevision;
    setSaveStatus('avatar_status_pending', 'saving');

    if (autoSaveTimer) {
        window.clearTimeout(autoSaveTimer);
    }

    autoSaveTimer = window.setTimeout(() => {
        autoSaveTimer = null;
        queueAvatarSave(revision, { ...currentConfig });
    }, AUTO_SAVE_DELAY);
}

/* EVENIMENTE */

function handleBackButtonClick() {
    if (typeof window.goBackToSettingsMenu === 'function') {
        window.goBackToSettingsMenu();
        return;
    }

    if (typeof window.switchTab === 'function') {
        window.switchTab(null, 'edit-profile');
    }
}

function bindEvents() {
    const root = getRoot();

    if (!root) {
        return;
    }

    const backButton = document.getElementById('avatar-back-button');
    const randomizeButton = document.getElementById('avatar-randomize-button');
    const resetButton = document.getElementById('avatar-reset-button');
    const optionsContainer = document.getElementById('avatar-options-container');

    if (backButton) {
        backButton.onclick = handleBackButtonClick;
    }

    if (randomizeButton) {
        randomizeButton.onclick = randomizeAvatar;
    }

    if (resetButton) {
        resetButton.onclick = resetAvatar;
    }

    root.querySelectorAll('[data-avatar-category]').forEach((button) => {
        button.onclick = () => {
            const category = button.dataset.avatarCategory;

            if (!VALID_CATEGORIES.has(category) || category === activeCategory) {
                return;
            }

            activeCategory = category;
            updateCategoryTabs();
            renderOptions();
        };
    });

    if (optionsContainer) {
        optionsContainer.onclick = (event) => {
            const button = event.target.closest('[data-avatar-field]');

            if (!button || !optionsContainer.contains(button)) {
                return;
            }

            selectAvatarOption(
                button.dataset.avatarField,
                button.dataset.avatarValue
            );
        };
    }
}

/* INIȚIALIZARE */

window.initAvatarCreator = function initAvatarCreator() {
    if (!getRoot()) {
        return;
    }

    translateStaticContent();
    bindEvents();
    currentConfig = { ...DEFAULT_AVATAR };
    activeCategory = 'skin';
    isLoading = true;
    updateEditor();

    if (authObserverUnsubscribe) {
        authObserverUnsubscribe();
        authObserverUnsubscribe = null;
    }

    authObserverUnsubscribe = onAuthStateChanged(auth, async (user) => {
        currentUser = user;

        if (!user) {
            currentConfig = { ...DEFAULT_AVATAR };
            isLoading = false;
            updateEditor();
            setSaveStatus('avatar_status_login_required', 'error');
            return;
        }

        await loadAvatarFromFirebase(user.uid);
    });
};

window.refreshAvatarCreatorTranslations = function refreshAvatarCreatorTranslations() {
    if (!getRoot()) {
        return;
    }

    translateStaticContent();
    updateEditor();

    if (isLoading) {
        setSaveStatus('avatar_status_loading', 'loading');
    } else if (!currentUser) {
        setSaveStatus('avatar_status_login_required', 'error');
    } else {
        setSaveStatus('avatar_status_saved', 'saved');
    }
};

window.VibeLinkAvatar = Object.freeze({
    version: AVATAR_VERSION,
    getDefaultConfig: () => ({ ...DEFAULT_AVATAR }),
    getCurrentConfig: () => ({ ...currentConfig }),
    sanitizeConfig: sanitizeAvatarConfig,
    applyConfigToSvg: applyAvatarConfigToSvg
});

window.addEventListener('languageChanged', () => {
    window.refreshAvatarCreatorTranslations();
});

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.initAvatarCreator();
    }, { once: true });
} else {
    window.initAvatarCreator();
}