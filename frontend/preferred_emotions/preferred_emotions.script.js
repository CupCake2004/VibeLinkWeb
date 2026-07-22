/* frontend/preferred_emotions/preferred_emotions.script.js */

import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    doc,
    getDoc,
    serverTimestamp,
    setDoc
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const MAX_SELECTED_EMOTIONS = 5;
const AUTO_SAVE_DELAY = 450;

const EMOTION_GROUPS = [
    {
        translationKey: 'emotions_category_joy',
        emotions: [
            {
                key: 'Happy',
                translationKey: 'emo_Happy',
                icon: 'fa-face-smile'
            },
            {
                key: 'Enthusiastic',
                translationKey: 'emo_Enthusiastic',
                icon: 'fa-face-grin-stars'
            },
            {
                key: 'Delighted',
                translationKey: 'emo_Delighted',
                icon: 'fa-face-grin-beam'
            },
            {
                key: 'Optimistic',
                translationKey: 'emo_Optimistic',
                icon: 'fa-sun'
            },
            {
                key: 'Hopeful',
                translationKey: 'emo_Hopeful',
                icon: 'fa-rainbow'
            },
            {
                key: 'Playful',
                translationKey: 'emo_Playful',
                icon: 'fa-gamepad'
            }
        ]
    },
    {
        translationKey: 'emotions_category_calm',
        emotions: [
            {
                key: 'Calm',
                translationKey: 'emo_Calm',
                icon: 'fa-spa'
            },
            {
                key: 'Relaxed',
                translationKey: 'emo_Relaxed',
                icon: 'fa-cloud'
            },
            {
                key: 'Serene',
                translationKey: 'emo_Serene',
                icon: 'fa-snowflake'
            },
            {
                key: 'Peaceful',
                translationKey: 'emo_Peaceful',
                icon: 'fa-dove'
            },
            {
                key: 'Relief',
                translationKey: 'emo_Relief',
                icon: 'fa-face-smile-wink'
            },
            {
                key: 'Satisfied',
                translationKey: 'emo_Satisfied',
                icon: 'fa-circle-check'
            }
        ]
    },
    {
        translationKey: 'emotions_category_connection',
        emotions: [
            {
                key: 'Loved',
                translationKey: 'emo_Loved',
                icon: 'fa-heart'
            },
            {
                key: 'Grateful',
                translationKey: 'emo_Grateful',
                icon: 'fa-hands-praying'
            },
            {
                key: 'Admiring',
                translationKey: 'emo_Admiring',
                icon: 'fa-star-half-stroke'
            },
            {
                key: 'Respect',
                translationKey: 'emo_Respect',
                icon: 'fa-handshake'
            },
            {
                key: 'Compassion',
                translationKey: 'emo_Compassion',
                icon: 'fa-hand-holding-heart'
            },
            {
                key: 'Trust',
                translationKey: 'emo_Trust',
                icon: 'fa-lock'
            }
        ]
    },
    {
        translationKey: 'emotions_category_growth',
        emotions: [
            {
                key: 'Curious',
                translationKey: 'emo_Curious',
                icon: 'fa-magnifying-glass'
            },
            {
                key: 'Fascinated',
                translationKey: 'emo_Fascinated',
                icon: 'fa-microscope'
            },
            {
                key: 'Inspired',
                translationKey: 'emo_Inspired',
                icon: 'fa-lightbulb'
            },
            {
                key: 'Motivated',
                translationKey: 'emo_Motivated',
                icon: 'fa-arrow-trend-up'
            },
            {
                key: 'Brave',
                translationKey: 'emo_Brave',
                icon: 'fa-shield'
            },
            {
                key: 'Fulfillment',
                translationKey: 'emo_Fulfillment',
                icon: 'fa-list-check'
            }
        ]
    }
];

const AVAILABLE_EMOTION_KEYS = new Set(
    EMOTION_GROUPS.flatMap((group) => {
        return group.emotions.map((emotion) => emotion.key);
    })
);

let selectedEmotions = new Set();
let currentUser = null;
let authObserverUnsubscribe = null;
let autoSaveTimer = null;
let feedbackTimer = null;
let saveQueue = Promise.resolve();
let changeRevision = 0;
let isLoading = true;


/* TRADUCERI */

function getTranslatedText(translationKey) {
    const languageProvider = window.LanguageProvider;

    if (
        languageProvider &&
        typeof languageProvider.getText === 'function'
    ) {
        const translatedText =
            languageProvider.getText(translationKey);

        if (
            typeof translatedText === 'string' &&
            translatedText.trim()
        ) {
            return translatedText;
        }
    }

    return translationKey;
}

function replaceTranslationVariables(
    text,
    variables
) {
    let result = text;

    Object.entries(variables).forEach(
        ([variableName, variableValue]) => {
            result = result.replaceAll(
                `{${variableName}}`,
                String(variableValue)
            );
        }
    );

    return result;
}

function translateStaticContent() {
    if (
        window.LanguageProvider &&
        typeof window.LanguageProvider.translatePage === 'function'
    ) {
        window.LanguageProvider.translatePage();
    }
}


/* ELEMENTE */

function getPageElement() {
    return document.getElementById(
        'preferred-emotions-page'
    );
}

function getGridElement() {
    return document.getElementById(
        'emotions-grid-container'
    );
}

function getCounterElement() {
    return document.getElementById(
        'emotions-selection-counter'
    );
}

function getClearButton() {
    return document.getElementById(
        'clear-emotions-button'
    );
}

function getFeedbackElement() {
    return document.getElementById(
        'emotions-feedback'
    );
}

function getFeedbackTextElement() {
    return document.getElementById(
        'emotions-feedback-text'
    );
}

function getSaveStatusElement() {
    return document.getElementById(
        'emotions-save-status'
    );
}

function getSaveStatusTextElement() {
    return document.getElementById(
        'emotions-save-status-text'
    );
}


/* STATUS SALVARE */

function setSaveStatus(
    translationKey,
    state
) {
    const statusElement =
        getSaveStatusElement();

    const statusTextElement =
        getSaveStatusTextElement();

    if (
        !statusElement ||
        !statusTextElement
    ) {
        return;
    }

    statusElement.dataset.state = state;
    statusTextElement.textContent =
        getTranslatedText(translationKey);
}


/* FEEDBACK */

function hideFeedback() {
    const feedbackElement =
        getFeedbackElement();

    if (!feedbackElement) {
        return;
    }

    feedbackElement.hidden = true;

    if (feedbackTimer) {
        window.clearTimeout(feedbackTimer);
        feedbackTimer = null;
    }
}

function showFeedback(
    translationKey,
    autoHide = false
) {
    const feedbackElement =
        getFeedbackElement();

    const feedbackTextElement =
        getFeedbackTextElement();

    if (
        !feedbackElement ||
        !feedbackTextElement
    ) {
        return;
    }

    feedbackTextElement.textContent =
        getTranslatedText(translationKey);

    feedbackElement.hidden = false;

    if (feedbackTimer) {
        window.clearTimeout(feedbackTimer);
        feedbackTimer = null;
    }

    if (autoHide) {
        feedbackTimer = window.setTimeout(
            hideFeedback,
            2800
        );
    }
}


/* ORDINEA SELECȚIILOR */

function getOrderedSelection() {
    return EMOTION_GROUPS
        .flatMap((group) => group.emotions)
        .filter((emotion) => {
            return selectedEmotions.has(
                emotion.key
            );
        })
        .map((emotion) => emotion.key);
}


/* CONTOR ȘI CONTROALE */

function updateSelectionInformation() {
    const counterElement =
        getCounterElement();

    const clearButton =
        getClearButton();

    if (counterElement) {
        const counterTemplate =
            getTranslatedText(
                'emotions_selection_counter'
            );

        counterElement.textContent =
            replaceTranslationVariables(
                counterTemplate,
                {
                    count:
                        selectedEmotions.size,
                    max:
                        MAX_SELECTED_EMOTIONS
                }
            );
    }

    if (clearButton) {
        clearButton.disabled =
            isLoading ||
            !currentUser ||
            selectedEmotions.size === 0;
    }
}


/* RANDARE */

function createEmotionCard(emotion) {
    const isSelected =
        selectedEmotions.has(emotion.key);

    const emotionName =
        getTranslatedText(
            emotion.translationKey
        );

    const card =
        document.createElement('button');

    card.type = 'button';

    card.className =
        `emotion-item${isSelected ? ' is-selected' : ''}`;

    card.dataset.emotionKey =
        emotion.key;

    card.disabled =
        isLoading ||
        !currentUser;

    card.setAttribute(
        'aria-pressed',
        String(isSelected)
    );

    card.setAttribute(
        'aria-label',
        emotionName
    );

    const iconContainer =
        document.createElement('span');

    iconContainer.className =
        'emotion-item__icon';

    iconContainer.setAttribute(
        'aria-hidden',
        'true'
    );

    const icon =
        document.createElement('i');

    icon.className =
        `fa-solid ${emotion.icon}`;

    iconContainer.appendChild(icon);

    const name =
        document.createElement('span');

    name.className =
        'emotion-item__name';

    name.textContent =
        emotionName;

    const check =
        document.createElement('span');

    check.className =
        'emotion-item__check';

    check.setAttribute(
        'aria-hidden',
        'true'
    );

    const checkIcon =
        document.createElement('i');

    checkIcon.className =
        'fa-solid fa-check';

    check.appendChild(checkIcon);

    card.append(
        iconContainer,
        name,
        check
    );

    return card;
}

function renderEmotionsGrid() {
    const container =
        getGridElement();

    if (!container) {
        return;
    }

    container.innerHTML = '';

    container.setAttribute(
        'aria-busy',
        String(isLoading)
    );

    EMOTION_GROUPS.forEach(
        (group, groupIndex) => {
            const category =
                document.createElement('section');

            category.className =
                'emotion-category';

            const categoryTitle =
                document.createElement('h3');

            const categoryTitleId =
                `emotion-category-${groupIndex}`;

            categoryTitle.id =
                categoryTitleId;

            categoryTitle.className =
                'emotion-category__title';

            categoryTitle.textContent =
                getTranslatedText(
                    group.translationKey
                );

            const grid =
                document.createElement('div');

            grid.className =
                'emotion-grid';

            grid.setAttribute(
                'role',
                'group'
            );

            grid.setAttribute(
                'aria-labelledby',
                categoryTitleId
            );

            group.emotions.forEach(
                (emotion) => {
                    grid.appendChild(
                        createEmotionCard(
                            emotion
                        )
                    );
                }
            );

            category.append(
                categoryTitle,
                grid
            );

            container.appendChild(
                category
            );
        }
    );

    updateSelectionInformation();
}


/* FIREBASE: user_emotions/{uid} */

async function loadEmotionsFromFirebase(uid) {
    isLoading = true;
    hideFeedback();

    setSaveStatus(
        'emotions_status_loading',
        'loading'
    );

    renderEmotionsGrid();

    try {
        const emotionsReference =
            doc(
                db,
                'user_emotions',
                uid
            );

        const emotionsSnapshot =
            await getDoc(
                emotionsReference
            );

        let storedEmotions = [];

        if (emotionsSnapshot.exists()) {
            const emotionsData =
                emotionsSnapshot.data();

            if (
                Array.isArray(
                    emotionsData.emotions
                )
            ) {
                storedEmotions =
                    emotionsData.emotions;
            }
        }

        const validStoredEmotions =
            storedEmotions.filter(
                (emotionKey) => {
                    return AVAILABLE_EMOTION_KEYS.has(
                        emotionKey
                    );
                }
            );

        selectedEmotions =
            new Set(
                validStoredEmotions.slice(
                    0,
                    MAX_SELECTED_EMOTIONS
                )
            );

        isLoading = false;
        renderEmotionsGrid();

        if (selectedEmotions.size > 0) {
            setSaveStatus(
                'emotions_status_saved',
                'saved'
            );
        } else {
            setSaveStatus(
                'emotions_status_disabled',
                'disabled'
            );
        }
    } catch (error) {
        console.error(
            'Unable to load preferred emotions:',
            error
        );

        selectedEmotions.clear();
        isLoading = false;
        renderEmotionsGrid();

        setSaveStatus(
            'emotions_status_error',
            'error'
        );

        showFeedback(
            'emotions_load_error'
        );
    }
}

async function persistEmotionSelection(
    uid,
    emotionSelection,
    revision
) {
    setSaveStatus(
        'emotions_status_saving',
        'saving'
    );

    try {
        const emotionsReference =
            doc(
                db,
                'user_emotions',
                uid
            );

        await setDoc(
            emotionsReference,
            {
                emotions:
                    emotionSelection,

                emotional_matching_enabled:
                    emotionSelection.length > 0,

                last_emotions_update:
                    serverTimestamp()
            },
            {
                merge: true
            }
        );

        if (
            currentUser &&
            currentUser.uid === uid &&
            revision === changeRevision
        ) {
            if (emotionSelection.length > 0) {
                setSaveStatus(
                    'emotions_status_saved',
                    'saved'
                );
            } else {
                setSaveStatus(
                    'emotions_status_disabled',
                    'disabled'
                );
            }
        }
    } catch (error) {
        console.error(
            'Unable to save preferred emotions:',
            error
        );

        if (
            currentUser &&
            currentUser.uid === uid &&
            revision === changeRevision
        ) {
            setSaveStatus(
                'emotions_status_error',
                'error'
            );

            showFeedback(
                'emotions_save_error'
            );
        }
    }
}

function queueEmotionSave(
    revision,
    emotionSelection
) {
    if (!currentUser) {
        setSaveStatus(
            'emotions_status_login_required',
            'error'
        );

        return Promise.resolve();
    }

    const userId =
        currentUser.uid;

    saveQueue = saveQueue
        .catch(() => undefined)
        .then(() => {
            return persistEmotionSelection(
                userId,
                emotionSelection,
                revision
            );
        });

    return saveQueue;
}

function scheduleAutomaticSave() {
    if (!currentUser) {
        setSaveStatus(
            'emotions_status_login_required',
            'error'
        );

        return;
    }

    changeRevision += 1;

    const revision =
        changeRevision;

    setSaveStatus(
        'emotions_status_pending',
        'saving'
    );

    if (autoSaveTimer) {
        window.clearTimeout(
            autoSaveTimer
        );
    }

    autoSaveTimer =
        window.setTimeout(
            () => {
                autoSaveTimer = null;

                queueEmotionSave(
                    revision,
                    getOrderedSelection()
                );
            },
            AUTO_SAVE_DELAY
        );
}


/* SELECTARE */

function toggleEmotion(emotionKey) {
    if (
        isLoading ||
        !currentUser ||
        !AVAILABLE_EMOTION_KEYS.has(
            emotionKey
        )
    ) {
        return;
    }

    hideFeedback();

    if (
        selectedEmotions.has(
            emotionKey
        )
    ) {
        selectedEmotions.delete(
            emotionKey
        );

        renderEmotionsGrid();
        scheduleAutomaticSave();
        return;
    }

    if (
        selectedEmotions.size >=
        MAX_SELECTED_EMOTIONS
    ) {
        showFeedback(
            'emotions_limit_message',
            true
        );

        return;
    }

    selectedEmotions.add(
        emotionKey
    );

    renderEmotionsGrid();
    scheduleAutomaticSave();
}

function clearEmotionSelection() {
    if (
        isLoading ||
        !currentUser ||
        selectedEmotions.size === 0
    ) {
        return;
    }

    selectedEmotions.clear();
    hideFeedback();
    renderEmotionsGrid();
    scheduleAutomaticSave();
}


/* EVENIMENTE */

function handleGridClick(event) {
    const emotionCard =
        event.target.closest(
            '.emotion-item'
        );

    const container =
        getGridElement();

    if (
        !emotionCard ||
        !container ||
        !container.contains(emotionCard)
    ) {
        return;
    }

    toggleEmotion(
        emotionCard.dataset.emotionKey
    );
}

function handleBackButtonClick() {
    if (
        typeof window.goBackToSettingsMenu ===
        'function'
    ) {
        window.goBackToSettingsMenu();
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
    }
}

function bindPageEvents() {
    const grid =
        getGridElement();

    const clearButton =
        getClearButton();

    const backButton =
        document.getElementById(
            'emotions-back-button'
        );

    if (grid) {
        grid.onclick =
            handleGridClick;
    }

    if (clearButton) {
        clearButton.onclick =
            clearEmotionSelection;
    }

    if (backButton) {
        backButton.onclick =
            handleBackButtonClick;
    }
}


/* INIȚIALIZARE */

window.initPreferredEmotions =
    function initPreferredEmotions() {
        if (!getPageElement()) {
            return;
        }

        translateStaticContent();
        bindPageEvents();

        isLoading = true;
        selectedEmotions.clear();
        renderEmotionsGrid();

        if (authObserverUnsubscribe) {
            authObserverUnsubscribe();
            authObserverUnsubscribe = null;
        }

        authObserverUnsubscribe =
            onAuthStateChanged(
                auth,
                async (user) => {
                    currentUser = user;

                    if (!user) {
                        selectedEmotions.clear();
                        isLoading = false;
                        renderEmotionsGrid();

                        setSaveStatus(
                            'emotions_status_login_required',
                            'error'
                        );

                        return;
                    }

                    await loadEmotionsFromFirebase(
                        user.uid
                    );
                }
            );
    };

window.refreshPreferredEmotionsTranslations =
    function refreshPreferredEmotionsTranslations() {
        if (!getPageElement()) {
            return;
        }

        translateStaticContent();
        renderEmotionsGrid();

        if (isLoading) {
            setSaveStatus(
                'emotions_status_loading',
                'loading'
            );
        } else if (!currentUser) {
            setSaveStatus(
                'emotions_status_login_required',
                'error'
            );
        } else if (
            selectedEmotions.size > 0
        ) {
            setSaveStatus(
                'emotions_status_saved',
                'saved'
            );
        } else {
            setSaveStatus(
                'emotions_status_disabled',
                'disabled'
            );
        }
    };

window.saveEmotionsSelection =
    function saveEmotionsSelection() {
        if (
            !currentUser ||
            isLoading
        ) {
            return Promise.resolve();
        }

        if (autoSaveTimer) {
            window.clearTimeout(
                autoSaveTimer
            );

            autoSaveTimer = null;
        }

        changeRevision += 1;

        return queueEmotionSave(
            changeRevision,
            getOrderedSelection()
        );
    };


window.addEventListener(
    'languageChanged',
    () => {
        window
            .refreshPreferredEmotionsTranslations();
    }
);

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        () => {
            window.initPreferredEmotions();
        },
        {
            once: true
        }
    );
} else {
    window.initPreferredEmotions();
}