import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    collection,
    doc,
    onSnapshot,
    runTransaction
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    getFunctions,
    httpsCallable
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';


const FAQ_CACHE_KEY =
    'vibelink_faqs_cache';

let faqItems = [];
let faqCurrentCategory = 'general';
let faqSearchQuery = '';
let faqCurrentUserUid = null;
let faqLoaded = false;
let faqLoadError = false;
let faqSubmitting = false;

let faqSnapshotUnsubscribe = null;
let faqAuthUnsubscribe = null;
let faqEventController = null;
let faqToastTimer = null;
let faqLastFocusedElement = null;


function getFaqRoot() {
    return document.getElementById(
        'faq'
    );
}


function getFaqElement(id) {
    return document.getElementById(id);
}


function translateFaq(
    key,
    replacements = {}
) {
    let value =
        window.LanguageProvider?.getText?.(key) ||
        key;

    Object.entries(replacements).forEach(
        ([name, replacement]) => {
            value = value.replaceAll(
                `{${name}}`,
                String(replacement)
            );
        }
    );

    return value;
}


function translateFaqPage() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelectorAll(
            '[data-i18n-placeholder]'
        )
        .forEach((element) => {
            element.placeholder =
                translateFaq(
                    element.dataset
                        .i18nPlaceholder
                );
        });

    document
        .querySelectorAll(
            '[data-i18n-aria-label]'
        )
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                translateFaq(
                    element.dataset
                        .i18nAriaLabel
                )
            );
        });
}


function getLocalizedValue(value) {
    if (
        typeof value === 'string'
    ) {
        return value.trim();
    }

    if (
        !value ||
        typeof value !== 'object'
    ) {
        return '';
    }

    const language =
        window.LanguageProvider
            ?.currentLang ||
        'en';

    return String(
        value[language] ||
        value.en ||
        Object.values(value)[0] ||
        ''
    ).trim();
}


function getTimestampValue(value) {
    if (!value) {
        return 0;
    }

    if (
        typeof value.toMillis ===
        'function'
    ) {
        return value.toMillis();
    }

    if (
        typeof value.toDate ===
        'function'
    ) {
        return value
            .toDate()
            .getTime();
    }

    if (
        typeof value.seconds ===
        'number'
    ) {
        return (
            value.seconds * 1000 +
            Math.floor(
                (
                    value.nanoseconds ||
                    0
                ) / 1000000
            )
        );
    }

    const timestamp =
        new Date(value)
            .getTime();

    return Number.isNaN(timestamp)
        ? 0
        : timestamp;
}


function showFaqToast(
    state,
    translationKey
) {
    const toast =
        getFaqElement('faq-toast');

    const text =
        getFaqElement(
            'faq-toast-text'
        );

    if (!toast || !text) {
        return;
    }

    if (faqToastTimer) {
        window.clearTimeout(
            faqToastTimer
        );
    }

    const icon =
        toast.querySelector(':scope > i');

    toast.dataset.state = state;
    toast.hidden = false;

    text.textContent =
        translateFaq(translationKey);

    if (icon) {
        icon.className =
            state === 'error'
                ? 'fa-solid fa-circle-exclamation'
                : 'fa-solid fa-circle-check';
    }

    faqToastTimer =
        window.setTimeout(
            hideFaqToast,
            5000
        );
}


function hideFaqToast() {
    const toast =
        getFaqElement('faq-toast');

    if (faqToastTimer) {
        window.clearTimeout(
            faqToastTimer
        );

        faqToastTimer = null;
    }

    if (toast) {
        toast.hidden = true;
    }
}


function setFaqModalStatus(
    state,
    translationKey
) {
    const container =
        getFaqElement(
            'faq-modal-status'
        );

    const text =
        getFaqElement(
            'faq-modal-status-text'
        );

    if (!container || !text) {
        return;
    }

    const icon =
        container.querySelector('i');

    container.hidden = false;
    container.dataset.state = state;

    text.textContent =
        translateFaq(translationKey);

    if (icon) {
        icon.className =
            state === 'error'
                ? 'fa-solid fa-circle-exclamation'
                : 'fa-solid fa-circle-info';
    }
}


function clearFaqModalStatus() {
    const container =
        getFaqElement(
            'faq-modal-status'
        );

    if (!container) {
        return;
    }

    container.hidden = true;
    container.removeAttribute(
        'data-state'
    );
}


function createTranslatedElement(
    tagName,
    translationKey,
    className = ''
) {
    const element =
        document.createElement(tagName);

    if (className) {
        element.className = className;
    }

    element.dataset.i18n =
        translationKey;

    element.textContent =
        translateFaq(translationKey);

    return element;
}


function createFaqState(
    iconClass,
    titleKey,
    descriptionKey
) {
    const container =
        document.createElement('div');

    const iconWrapper =
        document.createElement('span');

    const icon =
        document.createElement('i');

    const title =
        createTranslatedElement(
            'h3',
            titleKey
        );

    const description =
        createTranslatedElement(
            'p',
            descriptionKey
        );

    container.className =
        'faq-state';

    iconWrapper.className =
        'faq-state__icon';

    iconWrapper.setAttribute(
        'aria-hidden',
        'true'
    );

    icon.className =
        `fa-solid ${iconClass}`;

    iconWrapper.appendChild(icon);

    container.append(
        iconWrapper,
        title,
        description
    );

    return container;
}


function createFaqItem(faq) {
    const question =
        getLocalizedValue(
            faq.question
        ) ||
        translateFaq(
            'faq_question_unavailable'
        );

    const answer =
        getLocalizedValue(
            faq.answer
        );

    const likedBy =
        Array.isArray(faq.likedBy)
            ? faq.likedBy
            : [];

    const userLiked =
        faqCurrentUserUid
            ? likedBy.includes(
                faqCurrentUserUid
            )
            : false;

    const likes =
        Number.isFinite(
            Number(faq.likes)
        )
            ? Math.max(
                0,
                Number(faq.likes)
            )
            : likedBy.length;

    const article =
        document.createElement('article');

    const questionButton =
        document.createElement('button');

    const questionIcon =
        document.createElement('span');

    const questionIconElement =
        document.createElement('i');

    const questionText =
        document.createElement('span');

    const toggle =
        document.createElement('span');

    const toggleIcon =
        document.createElement('i');

    const details =
        document.createElement('div');

    const likeButton =
        document.createElement('button');

    const likeIcon =
        document.createElement('i');

    const likeCount =
        document.createElement('span');

    const state =
        document.createElement('span');

    const stateIcon =
        document.createElement('i');

    const stateText =
        document.createElement('span');

    const answerContainer =
        document.createElement('div');

    const answerInner =
        document.createElement('div');

    const answerLabel =
        createTranslatedElement(
            'span',
            answer
                ? 'faq_answer_label'
                : 'faq_waiting_label',
            'faq-item__answer-label'
        );

    const answerText =
        document.createElement('p');

    const safeId =
        String(faq.id)
            .replace(
                /[^a-zA-Z0-9_-]/g,
                ''
            );

    const answerId =
        `faq-answer-${safeId}`;

    article.className =
        'faq-item';

    article.dataset.faqId =
        faq.id;

    questionButton.className =
        'faq-item__question';

    questionButton.type =
        'button';

    questionButton.dataset.faqToggle =
        faq.id;

    questionButton.setAttribute(
        'aria-expanded',
        'false'
    );

    questionButton.setAttribute(
        'aria-controls',
        answerId
    );

    questionIcon.className =
        'faq-item__icon';

    questionIcon.setAttribute(
        'aria-hidden',
        'true'
    );

    questionIconElement.className =
        'fa-solid fa-circle-question';

    questionText.className =
        'faq-item__question-text';

    questionText.textContent =
        question;

    toggle.className =
        'faq-item__toggle';

    toggle.setAttribute(
        'aria-hidden',
        'true'
    );

    toggleIcon.className =
        'fa-solid fa-chevron-down';

    questionIcon.appendChild(
        questionIconElement
    );

    toggle.appendChild(
        toggleIcon
    );

    questionButton.append(
        questionIcon,
        questionText,
        toggle
    );

    details.className =
        'faq-item__details';

    likeButton.className =
        `faq-item__like${
            userLiked
                ? ' liked'
                : ''
        }`;

    likeButton.type =
        'button';

    likeButton.dataset.faqLike =
        faq.id;

    likeButton.setAttribute(
        'aria-pressed',
        String(userLiked)
    );

    likeButton.setAttribute(
        'aria-label',
        translateFaq(
            userLiked
                ? 'faq_unlike'
                : 'faq_like'
        )
    );

    likeIcon.className =
        userLiked
            ? 'fa-solid fa-thumbs-up'
            : 'fa-regular fa-thumbs-up';

    likeIcon.setAttribute(
        'aria-hidden',
        'true'
    );

    likeCount.textContent =
        String(likes);

    likeButton.append(
        likeIcon,
        likeCount
    );

    state.className =
        answer
            ? 'faq-item__state'
            : 'faq-item__state faq-item__state--waiting';

    stateIcon.className =
        answer
            ? 'fa-solid fa-circle-check'
            : 'fa-regular fa-clock';

    stateIcon.setAttribute(
        'aria-hidden',
        'true'
    );

    stateText.dataset.i18n =
        answer
            ? 'faq_answered'
            : 'faq_waiting';

    stateText.textContent =
        translateFaq(
            answer
                ? 'faq_answered'
                : 'faq_waiting'
        );

    state.append(
        stateIcon,
        stateText
    );

    details.append(
        likeButton,
        state
    );

    answerContainer.id =
        answerId;

    answerContainer.className =
        'faq-item__answer';

    answerContainer.hidden = true;

    answerInner.className =
        'faq-item__answer-inner';

    answerText.textContent =
        answer ||
        translateFaq(
            'faq_waiting_answer'
        );

    answerInner.append(
        answerLabel,
        answerText
    );

    answerContainer.appendChild(
        answerInner
    );

    article.append(
        questionButton,
        details,
        answerContainer
    );

    return article;
}


function getVisibleFaqs() {
    const normalizedSearch =
        faqSearchQuery
            .trim()
            .toLocaleLowerCase();

    let visibleFaqs =
        [...faqItems];

    if (normalizedSearch) {
        visibleFaqs =
            visibleFaqs.filter((faq) => {
                const question =
                    getLocalizedValue(
                        faq.question
                    )
                        .toLocaleLowerCase();

                const answer =
                    getLocalizedValue(
                        faq.answer
                    )
                        .toLocaleLowerCase();

                return (
                    question.includes(
                        normalizedSearch
                    ) ||
                    answer.includes(
                        normalizedSearch
                    )
                );
            });
    } else if (
        faqCurrentCategory !==
        'recent'
    ) {
        visibleFaqs =
            visibleFaqs.filter(
                (faq) =>
                    faq.category ===
                    faqCurrentCategory
            );
    }

    visibleFaqs.sort((first, second) => {
        if (
            faqCurrentCategory ===
                'recent' ||
            normalizedSearch
        ) {
            return (
                getTimestampValue(
                    second.createdAt ||
                    second.created
                ) -
                getTimestampValue(
                    first.createdAt ||
                    first.created
                )
            );
        }

        const firstOrder =
            Number(first.order || 0);

        const secondOrder =
            Number(second.order || 0);

        if (
            firstOrder !==
            secondOrder
        ) {
            return (
                firstOrder -
                secondOrder
            );
        }

        return (
            getTimestampValue(
                second.createdAt ||
                second.created
            ) -
            getTimestampValue(
                first.createdAt ||
                first.created
            )
        );
    });

    return visibleFaqs;
}


function renderFaqs() {
    const wrapper =
        getFaqElement(
            'faq-content-wrapper'
        );

    const feed =
        document.querySelector(
            '.faq-feed'
        );

    if (!wrapper) {
        return;
    }

    wrapper.replaceChildren();

    if (!faqLoaded) {
        wrapper.appendChild(
            createFaqState(
                'fa-spinner fa-spin',
                'faq_loading_title',
                'faq_loading_description'
            )
        );

        if (feed) {
            feed.setAttribute(
                'aria-busy',
                'true'
            );
        }

        return;
    }

    if (faqLoadError) {
        wrapper.appendChild(
            createFaqState(
                'fa-triangle-exclamation',
                'faq_error_title',
                'faq_error_description'
            )
        );

        if (feed) {
            feed.setAttribute(
                'aria-busy',
                'false'
            );
        }

        return;
    }

    const visibleFaqs =
        getVisibleFaqs();

    if (!visibleFaqs.length) {
        const hasSearch =
            Boolean(
                faqSearchQuery.trim()
            );

        wrapper.appendChild(
            createFaqState(
                hasSearch
                    ? 'fa-magnifying-glass'
                    : 'fa-comments',

                hasSearch
                    ? 'faq_no_results'
                    : 'faq_empty_title',

                hasSearch
                    ? 'faq_no_results_description'
                    : 'faq_empty_description'
            )
        );

        if (feed) {
            feed.setAttribute(
                'aria-busy',
                'false'
            );
        }

        translateFaqPage();
        return;
    }

    const fragment =
        document.createDocumentFragment();

    visibleFaqs.forEach((faq) => {
        fragment.appendChild(
            createFaqItem(faq)
        );
    });

    wrapper.appendChild(fragment);

    if (feed) {
        feed.setAttribute(
            'aria-busy',
            'false'
        );
    }

    translateFaqPage();
}


function updateTabs() {
    document
        .querySelectorAll(
            '.faq-tab'
        )
        .forEach((tab) => {
            const active =
                tab.dataset.category ===
                faqCurrentCategory;

            tab.classList.toggle(
                'active',
                active
            );

            tab.setAttribute(
                'aria-selected',
                String(active)
            );
        });
}


function setFaqCategory(category) {
    faqCurrentCategory =
        category;

    faqSearchQuery = '';

    const searchInput =
        getFaqElement('faq-search');

    const clearButton =
        getFaqElement(
            'faq-search-clear'
        );

    if (searchInput) {
        searchInput.value = '';
    }

    if (clearButton) {
        clearButton.hidden = true;
    }

    updateTabs();
    renderFaqs();
}


function toggleFaqItem(button) {
    const article =
        button.closest(
            '.faq-item'
        );

    const answer =
        article?.querySelector(
            '.faq-item__answer'
        );

    if (!article || !answer) {
        return;
    }

    const expanded =
        button.getAttribute(
            'aria-expanded'
        ) === 'true';

    document
        .querySelectorAll(
            '.faq-item.expanded'
        )
        .forEach((item) => {
            if (item === article) {
                return;
            }

            item.classList.remove(
                'expanded'
            );

            const itemButton =
                item.querySelector(
                    '.faq-item__question'
                );

            const itemAnswer =
                item.querySelector(
                    '.faq-item__answer'
                );

            itemButton?.setAttribute(
                'aria-expanded',
                'false'
            );

            if (itemAnswer) {
                itemAnswer.hidden = true;
            }
        });

    article.classList.toggle(
        'expanded',
        !expanded
    );

    button.setAttribute(
        'aria-expanded',
        String(!expanded)
    );

    answer.hidden =
        expanded;
}


async function toggleFaqLike(button) {
    if (!faqCurrentUserUid) {
        showFaqToast(
            'error',
            'faq_sign_in_to_like'
        );

        return;
    }

    const faqId =
        button.dataset.faqLike;

    if (!faqId) {
        return;
    }

    button.disabled = true;

    const faqReference =
        doc(
            db,
            'faqs',
            faqId
        );

    try {
        await runTransaction(
            db,
            async (transaction) => {
                const snapshot =
                    await transaction.get(
                        faqReference
                    );

                if (!snapshot.exists()) {
                    throw new Error(
                        'faq/not-found'
                    );
                }

                const data =
                    snapshot.data();

                const likedBy =
                    Array.isArray(
                        data.likedBy
                    )
                        ? [...data.likedBy]
                        : [];

                const hasLiked =
                    likedBy.includes(
                        faqCurrentUserUid
                    );

                const nextLikedBy =
                    hasLiked
                        ? likedBy.filter(
                            (uid) =>
                                uid !==
                                faqCurrentUserUid
                        )
                        : [
                            ...likedBy,
                            faqCurrentUserUid
                        ];

                transaction.update(
                    faqReference,
                    {
                        likedBy:
                            nextLikedBy,

                        likes:
                            nextLikedBy.length
                    }
                );
            }
        );
    } catch (error) {
        console.error(
            'FAQ like failed:',
            error
        );

        button.disabled = false;

        showFaqToast(
            'error',
            'faq_like_error'
        );
    }
}


function openFaqModal() {
    if (!faqCurrentUserUid) {
        showFaqToast(
            'error',
            'faq_sign_in_to_ask'
        );

        return;
    }

    const modal =
        getFaqElement('faq-modal');

    const form =
        getFaqElement(
            'faq-question-form'
        );

    const input =
        getFaqElement(
            'faq-new-question'
        );

    if (
        !modal ||
        !form ||
        !input
    ) {
        return;
    }

    faqLastFocusedElement =
        document.activeElement;

    form.reset();
    clearFaqModalStatus();
    updateQuestionCounter();

    modal.hidden = false;

    document.body.classList.add(
        'faq-modal-open'
    );

    window.setTimeout(
        () => input.focus(),
        0
    );
}


function closeFaqModal() {
    if (faqSubmitting) {
        return;
    }

    const modal =
        getFaqElement('faq-modal');

    if (!modal) {
        return;
    }

    modal.hidden = true;

    document.body.classList.remove(
        'faq-modal-open'
    );

    clearFaqModalStatus();

    faqLastFocusedElement
        ?.focus?.();

    faqLastFocusedElement = null;
}


function updateQuestionCounter() {
    const input =
        getFaqElement(
            'faq-new-question'
        );

    const counter =
        getFaqElement(
            'faq-question-counter'
        );

    if (!input || !counter) {
        return;
    }

    counter.textContent =
        `${input.value.length} / ${input.maxLength}`;
}


function setFaqSubmitting(
    isSubmitting
) {
    const submitButton =
        getFaqElement(
            'faq-modal-submit'
        );

    const cancelButton =
        getFaqElement(
            'faq-modal-cancel'
        );

    const closeButtons =
        document.querySelectorAll(
            '[data-close-faq-modal]'
        );

    const input =
        getFaqElement(
            'faq-new-question'
        );

    faqSubmitting =
        isSubmitting;

    if (submitButton) {
        submitButton.disabled =
            isSubmitting;

        submitButton.classList.toggle(
            'is-loading',
            isSubmitting
        );

        submitButton.setAttribute(
            'aria-busy',
            String(isSubmitting)
        );
    }

    if (cancelButton) {
        cancelButton.disabled =
            isSubmitting;
    }

    closeButtons.forEach((button) => {
        button.disabled =
            isSubmitting;
    });

    if (input) {
        input.disabled =
            isSubmitting;
    }
}


async function submitFaqQuestion(
    event
) {
    event.preventDefault();

    if (faqSubmitting) {
        return;
    }

    if (!faqCurrentUserUid) {
        setFaqModalStatus(
            'error',
            'faq_sign_in_to_ask'
        );

        return;
    }

    const form =
        event.currentTarget;

    const input =
        getFaqElement(
            'faq-new-question'
        );

    const question =
        input.value.trim();

    const valid =
        question.length >= 10 &&
        question.length <= 300;

    input.setCustomValidity(
        valid
            ? ''
            : translateFaq(
                'faq_question_validation'
            )
    );

    input.toggleAttribute(
        'aria-invalid',
        !valid
    );

    if (
        !valid ||
        !form.checkValidity()
    ) {
        form.reportValidity();
        return;
    }

    clearFaqModalStatus();
    setFaqSubmitting(true);

    try {
        const functions =
            getFunctions();

        const addQuestion =
            httpsCallable(
                functions,
                'addFAQQuestion'
            );

        await addQuestion({
            question
        });

        form.reset();
        updateQuestionCounter();

        setFaqSubmitting(false);
        closeFaqModal();

        showFaqToast(
            'success',
            'faq_question_sent_snackbar'
        );

        setFaqCategory(
            'community'
        );
    } catch (error) {
        console.error(
            'FAQ question failed:',
            error
        );

        setFaqModalStatus(
            'error',
            'faq_question_error_snackbar'
        );

        setFaqSubmitting(false);
    }
}


function handleFaqClick(event) {
    const tab =
        event.target.closest(
            '.faq-tab'
        );

    if (tab) {
        setFaqCategory(
            tab.dataset.category
        );

        return;
    }

    const toggleButton =
        event.target.closest(
            '[data-faq-toggle]'
        );

    if (toggleButton) {
        toggleFaqItem(
            toggleButton
        );

        return;
    }

    const likeButton =
        event.target.closest(
            '[data-faq-like]'
        );

    if (likeButton) {
        toggleFaqLike(
            likeButton
        );

        return;
    }

    if (
        event.target.closest(
            '[data-close-faq-modal]'
        )
    ) {
        closeFaqModal();
    }
}


function handleFaqInput(event) {
    if (
        event.target.id ===
        'faq-search'
    ) {
        faqSearchQuery =
            event.target.value
                .trim()
                .toLocaleLowerCase();

        const clearButton =
            getFaqElement(
                'faq-search-clear'
            );

        if (clearButton) {
            clearButton.hidden =
                !faqSearchQuery;
        }

        renderFaqs();
    }

    if (
        event.target.id ===
        'faq-new-question'
    ) {
        event.target
            .setCustomValidity('');

        event.target
            .removeAttribute(
                'aria-invalid'
            );

        updateQuestionCounter();
    }
}


function handleFaqKeydown(event) {
    if (
        event.key ===
        'Escape'
    ) {
        closeFaqModal();
    }
}


function loadFaqCache() {
    try {
        const cache =
            sessionStorage.getItem(
                FAQ_CACHE_KEY
            );

        if (!cache) {
            return;
        }

        const parsed =
            JSON.parse(cache);

        if (!Array.isArray(parsed)) {
            return;
        }

        faqItems = parsed;
        faqLoaded = true;
        faqLoadError = false;
    } catch (error) {
        console.warn(
            'FAQ cache could not be read:',
            error
        );
    }
}


function saveFaqCache() {
    try {
        sessionStorage.setItem(
            FAQ_CACHE_KEY,
            JSON.stringify(faqItems)
        );
    } catch (error) {
        console.warn(
            'FAQ cache could not be saved:',
            error
        );
    }
}


function goBackFromFaq(event) {
    if (
        typeof window.switchTab ===
        'function'
    ) {
        window.switchTab(
            event,
            'edit-profile'
        );
    }

    if (
        typeof window.loadContent ===
        'function'
    ) {
        window.loadContent(
            'edit-profile'
        );
    }
}


export function destroyFaq() {
    faqEventController?.abort();
    faqEventController = null;

    faqSnapshotUnsubscribe?.();
    faqSnapshotUnsubscribe = null;

    faqAuthUnsubscribe?.();
    faqAuthUnsubscribe = null;

    if (faqToastTimer) {
        window.clearTimeout(
            faqToastTimer
        );

        faqToastTimer = null;
    }

    faqItems = [];
    faqCurrentCategory = 'general';
    faqSearchQuery = '';
    faqCurrentUserUid = null;
    faqLoaded = false;
    faqLoadError = false;
    faqSubmitting = false;

    document.body.classList.remove(
        'faq-modal-open'
    );

    const root =
        getFaqRoot();

    root?.removeAttribute(
        'data-ready'
    );
}


export function initFaq() {
    const root =
        getFaqRoot();

    if (
        !root ||
        root.dataset.ready ===
            'true'
    ) {
        return;
    }

    root.dataset.ready = 'true';

    faqEventController =
        new AbortController();

    const { signal } =
        faqEventController;

    translateFaqPage();
    loadFaqCache();
    renderFaqs();

    root.addEventListener(
        'click',
        handleFaqClick,
        { signal }
    );

    root.addEventListener(
        'input',
        handleFaqInput,
        { signal }
    );

    getFaqElement(
        'faq-modal'
    )?.addEventListener(
        'click',
        handleFaqClick,
        { signal }
    );

    getFaqElement(
        'faq-modal'
    )?.addEventListener(
        'input',
        handleFaqInput,
        { signal }
    );

    document.addEventListener(
        'keydown',
        handleFaqKeydown,
        { signal }
    );

    getFaqElement(
        'faq-add-btn'
    )?.addEventListener(
        'click',
        openFaqModal,
        { signal }
    );

    getFaqElement(
        'faq-search-clear'
    )?.addEventListener(
        'click',
        () => {
            const input =
                getFaqElement(
                    'faq-search'
                );

            if (input) {
                input.value = '';
                input.focus();
            }

            faqSearchQuery = '';

            const clearButton =
                getFaqElement(
                    'faq-search-clear'
                );

            if (clearButton) {
                clearButton.hidden = true;
            }

            renderFaqs();
        },
        { signal }
    );

    getFaqElement(
        'faq-question-form'
    )?.addEventListener(
        'submit',
        submitFaqQuestion,
        { signal }
    );

    getFaqElement(
        'faq-toast-close'
    )?.addEventListener(
        'click',
        hideFaqToast,
        { signal }
    );

    getFaqElement(
        'faq-back-button'
    )?.addEventListener(
        'click',
        goBackFromFaq,
        { signal }
    );

    faqAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                faqCurrentUserUid =
                    user?.uid ||
                    null;

                renderFaqs();
            }
        );

    faqSnapshotUnsubscribe =
        onSnapshot(
            collection(db, 'faqs'),
            (snapshot) => {
                faqItems =
                    snapshot.docs.map(
                        (documentSnapshot) => ({
                            id:
                                documentSnapshot.id,

                            ...documentSnapshot.data()
                        })
                    );

                faqLoaded = true;
                faqLoadError = false;

                saveFaqCache();
                renderFaqs();
            },
            (error) => {
                console.error(
                    'FAQ loading failed:',
                    error
                );

                faqLoadError = true;
                faqLoaded = true;

                renderFaqs();
            }
        );
}


window.initFaq = initFaq;
window.destroyFaq = destroyFaq;