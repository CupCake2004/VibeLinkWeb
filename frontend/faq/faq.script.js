import { auth, db } from '../login/firebase-config.js';

import {
    collection,
    doc,
    onSnapshot,
    query,
    runTransaction,
    where
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    getFunctions,
    httpsCallable
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';

const FAQ_SUPPORTED_LANGUAGES = [
    'en',
    'ro',
    'es',
    'fr',
    'de',
    'it',
    'pt',
    'ru',
    'ja',
    'zh',
    'tr',
    'hu'
];

let faqRoot = null;
let faqUser = null;
let faqOfficialItems = [];
let faqCommunityItems = [];
let faqCategory = 'general';
let faqSearchQuery = '';
let faqSubmitting = false;
let faqOfficialLoaded = false;
let faqCommunityLoaded = false;
let faqOfficialError = false;
let faqCommunityError = false;
let faqEventController = null;
let faqAuthUnsubscribe = null;
let faqOfficialUnsubscribe = null;
let faqCommunityUnsubscribe = null;
let faqToastTimer = null;
let faqLastFocusedElement = null;
let faqExpandedId = null;

function faqElement(id) {
    return (
        faqRoot?.querySelector(`#${id}`) ||
        document.getElementById(id)
    );
}

function getLanguageProvider() {
    if (window.LanguageProvider) {
        return window.LanguageProvider;
    }

    if (typeof LanguageProvider !== 'undefined') {
        return LanguageProvider;
    }

    return null;
}

function faqTranslate(key) {
    return getLanguageProvider()?.getText?.(key) || key;
}

function translateFaqPage() {
    const provider = getLanguageProvider();

    provider?.translatePage?.();

    faqRoot
        ?.querySelectorAll('[data-i18n-placeholder]')
        .forEach((element) => {
            element.placeholder = faqTranslate(
                element.dataset.i18nPlaceholder
            );
        });

    faqRoot
        ?.querySelectorAll('[data-i18n-aria-label]')
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                faqTranslate(element.dataset.i18nAriaLabel)
            );
        });
}

function currentFaqLanguage() {
    const providerLanguage =
        getLanguageProvider()?.currentLang;

    const browserLanguage =
        navigator.language?.split('-')[0];

    const language =
        providerLanguage ||
        browserLanguage ||
        'en';

    return FAQ_SUPPORTED_LANGUAGES.includes(language)
        ? language
        : 'en';
}

function localizedValue(value, fallback = '') {
    if (typeof value === 'string') {
        return value.trim();
    }

    if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value)
    ) {
        return fallback;
    }

    const language = currentFaqLanguage();

    const translated =
        value[language] ||
        value.en ||
        value.ro ||
        Object.values(value).find((entry) => {
            return (
                typeof entry === 'string' &&
                entry.trim()
            );
        });

    return typeof translated === 'string'
        ? translated.trim()
        : fallback;
}

function questionText(item) {
    const fallback = String(
        item.q_base ||
        item.originalQuestion ||
        ''
    ).trim();

    return localizedValue(
        item.question,
        fallback
    );
}

function answerText(item) {
    const fallback = String(
        item.a_base || ''
    ).trim();

    return localizedValue(
        item.answer,
        fallback
    );
}

function timestampMillis(value) {
    if (!value) {
        return 0;
    }

    if (typeof value.toMillis === 'function') {
        return value.toMillis();
    }

    if (typeof value.seconds === 'number') {
        return value.seconds * 1000;
    }

    const parsed = new Date(value).getTime();

    return Number.isNaN(parsed)
        ? 0
        : parsed;
}

function itemTimestamp(item) {
    return timestampMillis(
        item.publishedAt ||
        item.updatedAt ||
        item.createdAt ||
        item.created
    );
}

function uniqueFaqItems() {
    const items = new Map();

    [
        ...faqOfficialItems,
        ...faqCommunityItems
    ].forEach((item) => {
        items.set(item.id, item);
    });

    return [...items.values()];
}

function visibleFaqItems() {
    return uniqueFaqItems().filter((item) => {
        return answerText(item).length > 0;
    });
}

function filteredFaqItems() {
    const language = currentFaqLanguage();

    const search =
        faqSearchQuery.toLocaleLowerCase(language);

    let items = visibleFaqItems();

    if (search) {
        items = items.filter((item) => {
            const question = questionText(item)
                .toLocaleLowerCase(language);

            const answer = answerText(item)
                .toLocaleLowerCase(language);

            return (
                question.includes(search) ||
                answer.includes(search)
            );
        });
    } else if (faqCategory === 'community') {
        items = items.filter((item) => {
            return item.category === 'community';
        });
    } else if (faqCategory === 'general') {
        items = items.filter((item) => {
            return item.category !== 'community';
        });
    }

    if (
        faqCategory === 'recent' ||
        search
    ) {
        items.sort((first, second) => {
            return (
                itemTimestamp(second) -
                itemTimestamp(first)
            );
        });
    }

    return items;
}

function normalizedLikedBy(value) {
    if (!Array.isArray(value)) {
        return [];
    }

    return [
        ...new Set(
            value.filter((uid) => {
                return (
                    typeof uid === 'string' &&
                    uid
                );
            })
        )
    ];
}

function translatedNode(
    tag,
    key,
    className = ''
) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    element.dataset.i18n = key;
    element.textContent = faqTranslate(key);

    return element;
}

function createFaqState(
    iconClass,
    titleKey,
    messageKey
) {
    const state = document.createElement('div');
    const iconBox = document.createElement('span');
    const icon = document.createElement('i');

    state.className = 'faq-state';
    iconBox.className = 'faq-state__icon';
    icon.className = `fa-solid ${iconClass}`;

    iconBox.setAttribute(
        'aria-hidden',
        'true'
    );

    iconBox.appendChild(icon);

    state.append(
        iconBox,
        translatedNode('h3', titleKey),
        translatedNode('p', messageKey)
    );

    return state;
}

function createFaqItem(item) {
    const question =
        questionText(item) ||
        faqTranslate('faq_question_unavailable');

    const answer = answerText(item);

    const likedBy = normalizedLikedBy(
        item.likedBy
    );

    const userLiked = Boolean(
        faqUser &&
        likedBy.includes(faqUser.uid)
    );

    const likes =
        likedBy.length ||
        Math.max(
            0,
            Number(item.likes) || 0
        );

    const isCommunity =
        item.category === 'community';

    const safeId = String(item.id).replace(
        /[^a-zA-Z0-9_-]/g,
        ''
    );

    const answerId =
        `faq-answer-${safeId}`;

    const expanded =
        faqExpandedId === item.id;

    const article =
        document.createElement('article');

    const toggle =
        document.createElement('button');

    const iconBox =
        document.createElement('span');

    const questionIcon =
        document.createElement('i');

    const copy =
        document.createElement('span');

    const questionLabel =
        document.createElement('span');

    const answerState = translatedNode(
        'small',
        'faq_answer_available',
        'faq-question-state'
    );

    const chevron =
        document.createElement('span');

    const chevronIcon =
        document.createElement('i');

    const meta =
        document.createElement('div');

    const likeButton =
        document.createElement('button');

    const likeIcon =
        document.createElement('i');

    const likeCount =
        document.createElement('span');

    const sourceBadge = translatedNode(
        'span',
        isCommunity
            ? 'faq_source_community'
            : 'faq_source_official',
        'faq-source-badge'
    );

    const answerBox =
        document.createElement('div');

    const answerDrawer =
        document.createElement('div');

    const answerInner =
        document.createElement('div');

    const answerParagraph =
        document.createElement('p');

    article.className =
        `faq-item${expanded ? ' expanded' : ''}`;

    article.dataset.faqId = item.id;

    toggle.className =
        'faq-question-toggle';

    toggle.type = 'button';
    toggle.dataset.faqToggle = item.id;

    toggle.setAttribute(
        'aria-expanded',
        String(expanded)
    );

    toggle.setAttribute(
        'aria-controls',
        answerId
    );

    iconBox.className =
        'faq-question-icon';

    iconBox.setAttribute(
        'aria-hidden',
        'true'
    );

    questionIcon.className =
        'fa-solid fa-question';

    copy.className =
        'faq-question-copy';

    questionLabel.className =
        'faq-question-text';

    questionLabel.textContent =
        question;

    chevron.className =
        'faq-chevron';

    chevron.setAttribute(
        'aria-hidden',
        'true'
    );

    chevronIcon.className =
        'fa-solid fa-chevron-down';

    meta.className =
        'faq-item__meta';

    likeButton.className =
        `faq-like${userLiked ? ' liked' : ''}`;

    likeButton.type = 'button';
    likeButton.dataset.faqLike = item.id;

    likeButton.setAttribute(
        'aria-pressed',
        String(userLiked)
    );

    likeButton.setAttribute(
        'aria-label',
        faqTranslate('faq_like_question')
    );

    likeIcon.className =
        'fa-solid fa-thumbs-up';

    likeCount.textContent =
        String(likes);

    answerBox.id = answerId;
    answerBox.className = 'faq-answer';

    answerBox.setAttribute(
        'aria-hidden',
        String(!expanded)
    );

    answerDrawer.className =
        'faq-answer__drawer';

    answerInner.className =
        'faq-answer__inner';

    answerParagraph.textContent =
        answer;

    iconBox.appendChild(
        questionIcon
    );

    copy.append(
        questionLabel,
        answerState
    );

    chevron.appendChild(
        chevronIcon
    );

    toggle.append(
        iconBox,
        copy,
        chevron
    );

    likeButton.append(
        likeIcon,
        likeCount
    );

    meta.append(
        likeButton,
        sourceBadge
    );

    answerInner.appendChild(
        answerParagraph
    );

    answerDrawer.appendChild(
        answerInner
    );

    answerBox.appendChild(
        answerDrawer
    );

    article.append(
        toggle,
        meta,
        answerBox
    );

    return article;
}

function renderFaqs() {
    const wrapper = faqElement(
        'faq-content-wrapper'
    );

    if (!wrapper) {
        return;
    }

    wrapper.replaceChildren();

    if (
        !faqOfficialLoaded ||
        !faqCommunityLoaded
    ) {
        wrapper.appendChild(
            createFaqState(
                'fa-spinner fa-spin',
                'faq_loading_title',
                'faq_loading_description'
            )
        );

        translateFaqPage();
        return;
    }

    if (
        faqOfficialError ||
        faqCommunityError
    ) {
        wrapper.appendChild(
            createFaqState(
                'fa-triangle-exclamation',
                'faq_error_title',
                'faq_error_description'
            )
        );

        translateFaqPage();
        return;
    }

    const items = filteredFaqItems();

    if (!items.length) {
        const hasSearch =
            Boolean(faqSearchQuery);

        wrapper.appendChild(
            createFaqState(
                'fa-magnifying-glass',
                hasSearch
                    ? 'faq_no_results'
                    : 'faq_empty_title',
                hasSearch
                    ? 'faq_no_results_description'
                    : 'faq_empty_description'
            )
        );

        translateFaqPage();
        return;
    }

    items.forEach((item) => {
        wrapper.appendChild(
            createFaqItem(item)
        );
    });

    translateFaqPage();
}

function findFaqItem(id) {
    return uniqueFaqItems().find((item) => {
        return item.id === id;
    });
}

async function toggleFaqLike(button) {
    if (!faqUser) {
        showFaqToast(
            'faq_sign_in_title',
            'faq_sign_in_like',
            'error'
        );

        return;
    }

    const item = findFaqItem(
        button.dataset.faqLike
    );

    if (!item || button.disabled) {
        return;
    }

    button.disabled = true;

    try {
        await runTransaction(
            db,
            async (transaction) => {
                const reference = doc(
                    db,
                    'faqs',
                    item.id
                );

                const snapshot =
                    await transaction.get(reference);

                if (!snapshot.exists()) {
                    throw new Error(
                        'FAQ not found.'
                    );
                }

                const current =
                    normalizedLikedBy(
                        snapshot.data().likedBy
                    );

                const alreadyLiked =
                    current.includes(
                        faqUser.uid
                    );

                const next = alreadyLiked
                    ? current.filter((uid) => {
                        return uid !== faqUser.uid;
                    })
                    : [
                        ...current,
                        faqUser.uid
                    ];

                transaction.update(
                    reference,
                    {
                        likedBy: next,
                        likes: next.length
                    }
                );
            }
        );
    } catch (error) {
        console.error(
            'FAQ like failed:',
            error
        );

        showFaqToast(
            'faq_like_error_title',
            'faq_like_error_description',
            'error'
        );
    } finally {
        button.disabled = false;
    }
}

function updateSearchClearButton() {
    const clearButton = faqElement(
        'faq-search-clear'
    );

    if (clearButton) {
        clearButton.hidden =
            !faqSearchQuery;
    }
}

function setFaqCategory(category) {
    faqCategory = category;

    faqRoot
        ?.querySelectorAll('.faq-tab')
        .forEach((tab) => {
            const active =
                tab.dataset.category === category;

            tab.classList.toggle(
                'active',
                active
            );

            tab.setAttribute(
                'aria-pressed',
                String(active)
            );
        });

    renderFaqs();
}

function setFaqFormStatus(key = '') {
    const container = faqElement(
        'faq-form-status'
    );

    const text = faqElement(
        'faq-form-status-text'
    );

    if (!container || !text) {
        return;
    }

    container.hidden = !key;

    text.textContent = key
        ? faqTranslate(key)
        : '';
}

function setFaqSubmitting(submitting) {
    faqSubmitting = submitting;

    const submit = faqElement(
        'faq-submit-button'
    );

    const input = faqElement(
        'faq-new-question'
    );

    if (submit) {
        submit.disabled = submitting;

        submit.classList.toggle(
            'is-loading',
            submitting
        );

        submit.setAttribute(
            'aria-busy',
            String(submitting)
        );
    }

    if (input) {
        input.disabled = submitting;
    }

    faqRoot
        ?.querySelectorAll('[data-faq-close]')
        .forEach((button) => {
            button.disabled = submitting;
        });
}

function updateQuestionCounter() {
    const input = faqElement(
        'faq-new-question'
    );

    const output = faqElement(
        'faq-question-counter'
    );

    if (input && output) {
        output.textContent =
            `${input.value.length} / ${input.maxLength}`;
    }
}

function openFaqModal() {
    if (!faqUser) {
        showFaqToast(
            'faq_sign_in_title',
            'faq_sign_in_question',
            'error'
        );

        return;
    }

    const modal = faqElement(
        'faq-modal'
    );

    const form = faqElement(
        'faq-question-form'
    );

    if (!modal || !form) {
        return;
    }

    faqLastFocusedElement =
        document.activeElement;

    form.reset();

    setFaqFormStatus();
    updateQuestionCounter();

    modal.hidden = false;

    document.body.classList.add(
        'faq-modal-open'
    );

    window.setTimeout(() => {
        faqElement(
            'faq-new-question'
        )?.focus();
    }, 0);
}

function closeFaqModal() {
    if (faqSubmitting) {
        return;
    }

    const modal = faqElement(
        'faq-modal'
    );

    if (!modal) {
        return;
    }

    modal.hidden = true;

    document.body.classList.remove(
        'faq-modal-open'
    );

    setFaqFormStatus();

    faqLastFocusedElement?.focus?.();
    faqLastFocusedElement = null;
}

function hideFaqToast() {
    if (faqToastTimer) {
        window.clearTimeout(
            faqToastTimer
        );
    }

    faqToastTimer = null;

    const toast = faqElement(
        'faq-toast'
    );

    if (toast) {
        toast.hidden = true;
    }
}

function showFaqToast(
    titleKey,
    messageKey,
    state = 'success'
) {
    const toast = faqElement(
        'faq-toast'
    );

    const title = faqElement(
        'faq-toast-title'
    );

    const message = faqElement(
        'faq-toast-message'
    );

    const icon = toast?.querySelector(
        '.faq-toast__icon i'
    );

    if (!toast || !title || !message) {
        return;
    }

    hideFaqToast();

    title.textContent =
        faqTranslate(titleKey);

    message.textContent =
        faqTranslate(messageKey);

    if (icon) {
        icon.className =
            state === 'error'
                ? 'fa-solid fa-circle-exclamation'
                : 'fa-solid fa-circle-check';
    }

    toast.dataset.state = state;
    toast.hidden = false;

    faqToastTimer = window.setTimeout(
        hideFaqToast,
        6500
    );
}

async function submitFaqQuestion(event) {
    event.preventDefault();

    if (faqSubmitting) {
        return;
    }

    if (!faqUser) {
        setFaqFormStatus(
            'faq_sign_in_question'
        );

        return;
    }

    const input = faqElement(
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
            : faqTranslate(
                'faq_question_validation'
            )
    );

    input.toggleAttribute(
        'aria-invalid',
        !valid
    );

    if (!valid) {
        input.reportValidity();
        return;
    }

    setFaqSubmitting(true);
    setFaqFormStatus();

    try {
        const functions = getFunctions(
            auth.app,
            'us-central1'
        );

        const addFAQQuestion =
            httpsCallable(
                functions,
                'addFAQQuestion'
            );

        await addFAQQuestion({
            question,
            sourceLanguage:
                currentFaqLanguage()
        });

        setFaqSubmitting(false);
        closeFaqModal();

        showFaqToast(
            'faq_submitted_title',
            'faq_submitted_description'
        );
    } catch (error) {
        console.error(
            'FAQ question submission failed:',
            error
        );

        setFaqFormStatus(
            error?.code ===
            'functions/unauthenticated'
                ? 'faq_sign_in_question'
                : 'faq_question_error_snackbar'
        );

        setFaqSubmitting(false);
    }
}

function toggleFaqAnswer(toggle) {
    const article = toggle.closest(
        '.faq-item'
    );

    if (!article) {
        return;
    }

    const answer = faqElement(
        toggle.getAttribute(
            'aria-controls'
        )
    );

    const expanded =
        toggle.getAttribute(
            'aria-expanded'
        ) === 'true';

    /*
     * Închide întrebarea deschisă anterior,
     * dacă utilizatorul deschide alta.
     */
    faqRoot
        .querySelectorAll(
            '.faq-item.expanded'
        )
        .forEach((openItem) => {
            if (openItem === article) {
                return;
            }

            openItem.classList.remove(
                'expanded'
            );

            const openToggle =
                openItem.querySelector(
                    '[data-faq-toggle]'
                );

            openToggle?.setAttribute(
                'aria-expanded',
                'false'
            );

            const openAnswer = faqElement(
                openToggle?.getAttribute(
                    'aria-controls'
                )
            );

            openAnswer?.setAttribute(
                'aria-hidden',
                'true'
            );
        });

    /*
     * Reține întrebarea deschisă.
     * Astfel, un update Firestore produs de like
     * nu închide drawer-ul.
     */
    faqExpandedId = expanded
        ? null
        : toggle.dataset.faqToggle;

    article.classList.toggle(
        'expanded',
        !expanded
    );

    toggle.setAttribute(
        'aria-expanded',
        String(!expanded)
    );

    answer?.setAttribute(
        'aria-hidden',
        String(expanded)
    );
}

function handleFaqClick(event) {
    if (
        event.target.closest(
            '#faq-back-button'
        )
    ) {
        window.switchTab?.(
            event,
            'edit-profile'
        );

        window.loadContent?.(
            'edit-profile'
        );

        return;
    }

    if (
        event.target.closest(
            '#faq-add-button'
        )
    ) {
        openFaqModal();
        return;
    }

    if (
        event.target.closest(
            '[data-faq-close]'
        )
    ) {
        closeFaqModal();
        return;
    }

    if (
        event.target.closest(
            '#faq-toast-close'
        )
    ) {
        hideFaqToast();
        return;
    }

    const tab = event.target.closest(
        '.faq-tab'
    );

    if (tab) {
        faqSearchQuery = '';

        faqElement(
            'faq-search'
        ).value = '';

        updateSearchClearButton();

        setFaqCategory(
            tab.dataset.category
        );

        return;
    }

    if (
        event.target.closest(
            '#faq-search-clear'
        )
    ) {
        faqSearchQuery = '';

        faqElement(
            'faq-search'
        ).value = '';

        updateSearchClearButton();
        renderFaqs();

        faqElement(
            'faq-search'
        ).focus();

        return;
    }

    const likeButton =
        event.target.closest(
            '[data-faq-like]'
        );

    if (likeButton) {
        toggleFaqLike(likeButton);
        return;
    }

    const toggle =
        event.target.closest(
            '[data-faq-toggle]'
        );

    if (toggle) {
        toggleFaqAnswer(toggle);
    }
}

function handleFaqInput(event) {
    if (
        event.target.id === 'faq-search'
    ) {
        faqSearchQuery =
            event.target.value.trim();

        updateSearchClearButton();
        renderFaqs();
    }

    if (
        event.target.id ===
        'faq-new-question'
    ) {
        event.target.setCustomValidity('');

        event.target.removeAttribute(
            'aria-invalid'
        );

        updateQuestionCounter();
    }
}

function handleFaqKeydown(event) {
    if (
        event.key === 'Escape' &&
        !faqElement('faq-modal')?.hidden
    ) {
        closeFaqModal();
    }
}

function handleFaqLanguageChange() {
    translateFaqPage();
    renderFaqs();
}

export function destroyFaq() {
    faqEventController?.abort();
    faqEventController = null;

    faqAuthUnsubscribe?.();
    faqOfficialUnsubscribe?.();
    faqCommunityUnsubscribe?.();

    faqAuthUnsubscribe = null;
    faqOfficialUnsubscribe = null;
    faqCommunityUnsubscribe = null;

    hideFaqToast();

    document.body.classList.remove(
        'faq-modal-open'
    );

    faqRoot?.removeAttribute(
        'data-ready'
    );

    faqRoot = null;
    faqUser = null;
    faqOfficialItems = [];
    faqCommunityItems = [];
    faqCategory = 'general';
    faqSearchQuery = '';
    faqSubmitting = false;
    faqOfficialLoaded = false;
    faqCommunityLoaded = false;
    faqOfficialError = false;
    faqCommunityError = false;
    faqLastFocusedElement = null;
    faqExpandedId = null;
}

export function initFaq(
    containerId = 'faq'
) {
    const root = document.getElementById(
        containerId
    );

    if (
        !root ||
        root.dataset.ready === 'true'
    ) {
        return;
    }

    faqRoot = root;
    faqRoot.dataset.ready = 'true';

    faqCategory = 'general';
    faqSearchQuery = '';
    faqSubmitting = false;
    faqExpandedId = null;

    faqEventController =
        new AbortController();

    const { signal } =
        faqEventController;

    const searchInput =
        faqElement('faq-search');

    if (searchInput) {
        searchInput.value = '';
    }

    updateSearchClearButton();

    faqRoot
        .querySelectorAll('.faq-tab')
        .forEach((tab) => {
            const active =
                tab.dataset.category ===
                faqCategory;

            tab.classList.toggle(
                'active',
                active
            );

            tab.setAttribute(
                'aria-pressed',
                String(active)
            );
        });

    translateFaqPage();
    renderFaqs();

    faqRoot.addEventListener(
        'click',
        handleFaqClick,
        { signal }
    );

    faqRoot.addEventListener(
        'input',
        handleFaqInput,
        { signal }
    );

    faqRoot.addEventListener(
        'keydown',
        handleFaqKeydown,
        { signal }
    );

    faqElement('faq-question-form')
        ?.addEventListener(
            'submit',
            submitFaqQuestion,
            { signal }
        );

    window.addEventListener(
        'languageChanged',
        handleFaqLanguageChange,
        { signal }
    );

    faqAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                faqUser = user;
                renderFaqs();
            }
        );

    const officialQuery = query(
        collection(db, 'faqs'),
        where(
            'category',
            '==',
            'general'
        )
    );

    faqOfficialUnsubscribe =
        onSnapshot(
            officialQuery,
            (snapshot) => {
                faqOfficialItems =
                    snapshot.docs.map((item) => ({
                        id: item.id,
                        ...item.data()
                    }));

                faqOfficialLoaded = true;
                faqOfficialError = false;

                renderFaqs();
            },
            (error) => {
                console.error(
                    'Official FAQ loading failed:',
                    error
                );

                faqOfficialLoaded = true;
                faqOfficialError = true;

                renderFaqs();
            }
        );

    const communityQuery = query(
        collection(db, 'faqs'),
        where(
            'status',
            '==',
            'published'
        )
    );

    faqCommunityUnsubscribe =
        onSnapshot(
            communityQuery,
            (snapshot) => {
                faqCommunityItems =
                    snapshot.docs
                        .map((item) => ({
                            id: item.id,
                            ...item.data()
                        }))
                        .filter((item) => {
                            return (
                                item.category ===
                                'community'
                            );
                        });

                faqCommunityLoaded = true;
                faqCommunityError = false;

                renderFaqs();
            },
            (error) => {
                console.error(
                    'Community FAQ loading failed:',
                    error
                );

                faqCommunityLoaded = true;
                faqCommunityError = true;

                renderFaqs();
            }
        );
}

window.initFaq = initFaq;
window.destroyFaq = destroyFaq;

if (document.getElementById('faq')) {
    initFaq('faq');
}
