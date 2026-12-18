/* frontend/saved_content/saved_content.script.js */

import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    collection,
    deleteDoc,
    doc,
    getCountFromServer,
    getDocs,
    limit,
    orderBy,
    query,
    startAfter,
    where
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


// The texts say where saved items really come from (2026-12-18): Journal artwork and
// profiles. There is no Shop and no sticker source yet, so nothing promises them.
(function registerSavedSourceText(text) {
    const tables = window.LanguageProvider?.translations;
    if (!tables) return;
    for (const [key, [ro, en]] of Object.entries(text)) {
        (tables.ro ||= {})[key] = ro;
        (tables.en ||= {})[key] = en;
    }
})({
    saved_capacity_future: ['Salvezi imagini din Jurnal și profiluri (meniul ⋮ al unui profil).',
        'Save Journal artwork and profiles (a profile\'s ⋮ menu).'],
    saved_empty_media_description: ['Imaginile din Jurnal salvate cu butonul de semn de carte apar aici.',
        'Journal artwork you save with the bookmark button appears here.'],
    saved_empty_photos_description: ['Imaginile din Jurnal salvate cu butonul de semn de carte apar aici.',
        'Journal artwork you save with the bookmark button appears here.'],
    saved_empty_links_description: ['Profilurile salvate din meniul ⋮ al unui profil apar aici.',
        'Profiles you save from a profile\'s ⋮ menu appear here.'],
    saved_empty_stickers_description: ['Stickerele nu pot fi salvate încă; vor apărea aici când vor exista în chat.',
        'Stickers cannot be saved yet; they will appear here once chat has them.']
});

const DEFAULT_SAVED_CAPACITY = 500;
const PAGE_SIZE = 24;
const VALID_TABS = new Set([
    'media',
    'link',
    'sticker'
]);

const VALID_MEDIA_FILTERS = new Set([
    'all',
    'image',
    'video'
]);

let currentRoot = null;
let currentUser = null;
let authObserverUnsubscribe = null;

let activeTab = 'media';
let activeMediaFilter = 'all';
let usedCapacity = 0;
let maximumCapacity = DEFAULT_SAVED_CAPACITY;

const viewStates = new Map();


/* TRADUCERI */

function getTranslatedText(translationKey) {
    const languageProvider =
        window.LanguageProvider;

    if (
        languageProvider &&
        typeof languageProvider.getText === 'function'
    ) {
        const translatedText =
            languageProvider.getText(
                translationKey
            );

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


/* STAREA LISTELOR */

function createEmptyViewState() {
    return {
        items: [],
        lastDocument: null,
        hasMore: true,
        loaded: false,
        loading: false
    };
}

function getViewKey(
    tab = activeTab,
    mediaFilter = activeMediaFilter
) {
    if (tab === 'media') {
        return `media:${mediaFilter}`;
    }

    return tab;
}

function getViewState(viewKey) {
    if (!viewStates.has(viewKey)) {
        viewStates.set(
            viewKey,
            createEmptyViewState()
        );
    }

    return viewStates.get(viewKey);
}

function resetScreenState() {
    activeTab = 'media';
    activeMediaFilter = 'all';
    usedCapacity = 0;
    maximumCapacity =
        DEFAULT_SAVED_CAPACITY;

    viewStates.clear();
}


/* ELEMENTE */

function getElement(elementId) {
    if (!currentRoot) {
        return null;
    }

    return currentRoot.querySelector(
        `#${elementId}`
    );
}

function getActiveWrapper() {
    return getElement(
        `sc-wrapper-${activeTab}`
    );
}

function getActiveGrid() {
    return getElement(
        `sc-grid-${activeTab}`
    );
}

function getActiveEmptyView() {
    return getElement(
        `sc-empty-${activeTab}`
    );
}

function getActiveLoadMoreButton() {
    return getElement(
        `sc-load-more-${activeTab}`
    );
}


/* ERORI */

function hideError() {
    const errorView =
        getElement('sc-error-view');

    if (errorView) {
        errorView.hidden = true;
    }
}

function showError(translationKey) {
    const errorView =
        getElement('sc-error-view');

    const errorText =
        getElement('sc-error-text');

    if (
        !errorView ||
        !errorText
    ) {
        return;
    }

    errorText.textContent =
        getTranslatedText(
            translationKey
        );

    errorView.hidden = false;
}


/* CAPACITATE */

function updateCapacityInterface() {
    const countElement =
        getElement('sc-capacity-count');

    const progressElement =
        getElement('sc-capacity-progress');

    const progressFill =
        getElement('sc-capacity-progress-fill');

    const descriptionElement =
        getElement('sc-capacity-description');

    if (
        !countElement ||
        !progressElement ||
        !progressFill ||
        !descriptionElement
    ) {
        return;
    }

    const safeMaximum =
        Math.max(maximumCapacity, 1);

    const percentage =
        Math.min(
            (usedCapacity / safeMaximum) * 100,
            100
        );

    const remaining =
        Math.max(
            maximumCapacity - usedCapacity,
            0
        );

    countElement.textContent =
        `${usedCapacity} / ${maximumCapacity}`;

    progressFill.style.width =
        `${percentage}%`;

    progressElement.setAttribute(
        'aria-valuemax',
        String(maximumCapacity)
    );

    progressElement.setAttribute(
        'aria-valuenow',
        String(
            Math.min(
                usedCapacity,
                maximumCapacity
            )
        )
    );

    progressElement.classList.toggle(
        'is-warning',
        percentage >= 85 &&
        percentage < 100
    );

    progressElement.classList.toggle(
        'is-full',
        percentage >= 100
    );

    if (remaining === 0) {
        descriptionElement.textContent =
            getTranslatedText(
                'saved_capacity_full'
            );
    } else {
        const template =
            getTranslatedText(
                'saved_capacity_remaining'
            );

        descriptionElement.textContent =
            replaceTranslationVariables(
                template,
                {
                    remaining
                }
            );
    }
}

async function loadCapacityUsage() {
    if (!currentUser) {
        return;
    }

    try {
        const capacityQuery =
            query(
                collection(
                    db,
                    'saved_items'
                ),
                where(
                    'uid',
                    '==',
                    currentUser.uid
                )
            );

        const countSnapshot =
            await getCountFromServer(
                capacityQuery
            );

        usedCapacity =
            countSnapshot.data().count;

        updateCapacityInterface();
    } catch (error) {
        console.error(
            'Unable to calculate saved capacity:',
            error
        );

        showError(
            'saved_capacity_error'
        );
    }
}


/* INTEROGĂRI FIRESTORE */

function buildSavedItemsQuery(
    append = false
) {
    const viewKey =
        getViewKey();

    const viewState =
        getViewState(viewKey);

    const constraints = [
        where(
            'uid',
            '==',
            currentUser.uid
        ),
        where(
            'type',
            '==',
            activeTab
        )
    ];

    if (
        activeTab === 'media' &&
        activeMediaFilter !== 'all'
    ) {
        constraints.push(
            where(
                'mediaType',
                '==',
                activeMediaFilter
            )
        );
    }

    constraints.push(
        orderBy(
            'timestamp',
            'desc'
        )
    );

    if (
        append &&
        viewState.lastDocument
    ) {
        constraints.push(
            startAfter(
                viewState.lastDocument
            )
        );
    }

    constraints.push(
        limit(PAGE_SIZE)
    );

    return query(
        collection(
            db,
            'saved_items'
        ),
        ...constraints
    );
}

async function loadActiveView(
    append = false
) {
    if (!currentUser) {
        return;
    }

    const requestedViewKey =
        getViewKey();

    const viewState =
        getViewState(
            requestedViewKey
        );

    if (
        viewState.loading ||
        (
            append &&
            !viewState.hasMore
        )
    ) {
        return;
    }

    hideError();
    viewState.loading = true;

    if (!append) {
        viewState.items = [];
        viewState.lastDocument = null;
        viewState.hasMore = true;
    }

    renderActiveView();

    try {
        const snapshot =
            await getDocs(
                buildSavedItemsQuery(
                    append
                )
            );

        const loadedItems =
            snapshot.docs.map(
                (documentSnapshot) => {
                    return {
                        id:
                            documentSnapshot.id,

                        ...documentSnapshot.data()
                    };
                }
            );

        if (append) {
            viewState.items.push(
                ...loadedItems
            );
        } else {
            viewState.items =
                loadedItems;
        }

        viewState.lastDocument =
            snapshot.docs.length > 0
                ? snapshot.docs[
                    snapshot.docs.length - 1
                ]
                : null;

        viewState.hasMore =
            snapshot.docs.length ===
            PAGE_SIZE;

        viewState.loaded = true;
    } catch (error) {
        console.error(
            'Unable to load saved content:',
            error
        );

        showError(
            'saved_load_error'
        );
    } finally {
        viewState.loading = false;

        if (
            requestedViewKey ===
            getViewKey()
        ) {
            renderActiveView();
        }
    }
}


/* URL SIGUR */

function getSafeUrl(rawUrl) {
    if (
        typeof rawUrl !== 'string' ||
        !rawUrl.trim()
    ) {
        return null;
    }

    try {
        const parsedUrl =
            new URL(
                rawUrl,
                window.location.origin
            );

        if (
            parsedUrl.protocol !== 'https:' &&
            parsedUrl.protocol !== 'http:'
        ) {
            return null;
        }

        return parsedUrl.href;
    } catch {
        return null;
    }
}

// Journal artwork is stored as an inline image (data:image/...;base64); it is accepted for
// media only, never for links.
const INLINE_IMAGE = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i;

function getItemContentUrl(item) {
    const raw = item.content || item.url || item.downloadURL || '';
    if (item.type === 'media' && typeof raw === 'string' && INLINE_IMAGE.test(raw)) {
        return raw;
    }
    return getSafeUrl(raw);
}

// A saved VibeLink profile link (/app/app.html?profile=<uid>) opens inside the app.
function getAppProfileId(contentUrl) {
    try {
        const url = new URL(contentUrl);
        if (url.origin !== window.location.origin || url.pathname !== '/app/app.html') return '';
        const id = url.searchParams.get('profile') || '';
        return /^[A-Za-z0-9:_-]{1,128}$/.test(id) ? id : '';
    } catch {
        return '';
    }
}

// Browsers refuse to open data: URLs in a new tab, so images open in a simple viewer.
function openImageViewer(source, title) {
    document.querySelector('.sc-image-viewer')?.remove();
    const viewer = document.createElement('div');
    viewer.className = 'sc-image-viewer';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    viewer.setAttribute('aria-label', title || getTranslatedText('saved_photo_preview_alt'));
    const image = document.createElement('img');
    image.src = source;
    image.alt = title || getTranslatedText('saved_photo_preview_alt');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'sc-image-viewer__close';
    close.setAttribute('aria-label', window.LanguageProvider?.currentLang === 'en' ? 'Close' : 'Închide');
    close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
    const dismiss = () => { viewer.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (event) => { if (event.key === 'Escape') dismiss(); };
    close.addEventListener('click', dismiss);
    viewer.addEventListener('click', (event) => { if (event.target === viewer) dismiss(); });
    document.addEventListener('keydown', onKey);
    viewer.append(image, close);
    document.body.appendChild(viewer);
    close.focus();
}

function detectMediaType(item) {
    if (
        item.mediaType === 'image' ||
        item.mediaType === 'video'
    ) {
        return item.mediaType;
    }

    if (
        typeof item.mimeType === 'string' &&
        item.mimeType.startsWith('video/')
    ) {
        return 'video';
    }

    const contentUrl =
        getItemContentUrl(item);

    if (
        contentUrl &&
        /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(
            contentUrl
        )
    ) {
        return 'video';
    }

    return 'image';
}


/* CREAREA CARDURILOR */

function createDeleteButton(
    itemId
) {
    const deleteButton =
        document.createElement('button');

    deleteButton.type = 'button';
    deleteButton.className =
        'sc-delete-button';

    deleteButton.setAttribute(
        'aria-label',
        getTranslatedText(
            'saved_delete_button'
        )
    );

    const deleteIcon =
        document.createElement('i');

    deleteIcon.className =
        'fa-solid fa-trash';

    deleteIcon.setAttribute(
        'aria-hidden',
        'true'
    );

    deleteButton.appendChild(
        deleteIcon
    );

    deleteButton.addEventListener(
        'click',
        async (event) => {
            event.stopPropagation();

            await deleteSavedItem(
                itemId,
                deleteButton
            );
        }
    );

    return deleteButton;
}

function createMediaCard(item) {
    const card =
        document.createElement('article');

    card.className =
        'sc-item-card';

    card.tabIndex = 0;
    card.setAttribute(
        'role',
        'button'
    );

    const mediaType =
        detectMediaType(item);

    const contentUrl =
        getItemContentUrl(item);

    const thumbnailUrl =
        getSafeUrl(
            item.thumbnail ||
            item.thumbnailUrl ||
            ''
        );

    const preview =
        document.createElement('div');

    preview.className =
        'sc-media-preview';

    if (contentUrl) {
        if (
            mediaType === 'video' &&
            thumbnailUrl
        ) {
            const image =
                document.createElement('img');

            image.src =
                thumbnailUrl;

            image.alt =
                getTranslatedText(
                    'saved_video_preview_alt'
                );

            image.loading =
                'lazy';

            preview.appendChild(
                image
            );
        } else if (
            mediaType === 'video'
        ) {
            const video =
                document.createElement('video');

            video.src =
                contentUrl;

            video.preload =
                'metadata';

            video.muted = true;
            video.playsInline = true;

            preview.appendChild(
                video
            );
        } else {
            const image =
                document.createElement('img');

            image.src =
                contentUrl;

            image.alt =
                getTranslatedText(
                    'saved_photo_preview_alt'
                );

            image.loading =
                'lazy';

            preview.appendChild(
                image
            );
        }
    } else {
        const placeholder =
            document.createElement('span');

        placeholder.className =
            'sc-media-placeholder';

        const placeholderIcon =
            document.createElement('i');

        placeholderIcon.className =
            mediaType === 'video'
                ? 'fa-solid fa-video'
                : 'fa-solid fa-image';

        placeholder.appendChild(
            placeholderIcon
        );

        preview.appendChild(
            placeholder
        );
    }

    if (mediaType === 'video') {
        const videoIndicator =
            document.createElement('span');

        videoIndicator.className =
            'sc-video-indicator';

        const videoButton =
            document.createElement('span');

        const playIcon =
            document.createElement('i');

        playIcon.className =
            'fa-solid fa-play';

        videoButton.appendChild(
            playIcon
        );

        videoIndicator.appendChild(
            videoButton
        );

        preview.appendChild(
            videoIndicator
        );
    }

    card.append(
        preview,
        createDeleteButton(item.id)
    );

    bindCardOpenEvent(
        card,
        item,
        'media'
    );

    return card;
}

function createStickerCard(item) {
    const card =
        document.createElement('article');

    card.className =
        'sc-item-card';

    card.tabIndex = 0;
    card.setAttribute(
        'role',
        'button'
    );

    const preview =
        document.createElement('div');

    preview.className =
        'sc-sticker-preview';

    const contentUrl =
        getItemContentUrl(item);

    if (contentUrl) {
        const image =
            document.createElement('img');

        image.src =
            contentUrl;

        image.alt =
            getTranslatedText(
                'saved_sticker_preview_alt'
            );

        image.loading =
            'lazy';

        preview.appendChild(
            image
        );
    } else {
        const placeholder =
            document.createElement('span');

        placeholder.className =
            'sc-media-placeholder';

        const icon =
            document.createElement('i');

        icon.className =
            'fa-solid fa-face-smile-wink';

        placeholder.appendChild(
            icon
        );

        preview.appendChild(
            placeholder
        );
    }

    card.append(
        preview,
        createDeleteButton(item.id)
    );

    bindCardOpenEvent(
        card,
        item,
        'sticker'
    );

    return card;
}

function createLinkCard(item) {
    const card =
        document.createElement('article');

    card.className =
        'sc-item-card sc-item-card--link';

    card.tabIndex = 0;
    card.setAttribute(
        'role',
        'button'
    );

    const contentUrl =
        getItemContentUrl(item);

    let domain = '';

    if (contentUrl) {
        try {
            domain =
                new URL(contentUrl).hostname;
        } catch {
            domain = '';
        }
    }

    const linkIcon =
        document.createElement('span');

    linkIcon.className =
        'sc-link-icon';

    linkIcon.setAttribute(
        'aria-hidden',
        'true'
    );

    const icon =
        document.createElement('i');

    icon.className =
        'fa-solid fa-link';

    linkIcon.appendChild(icon);

    const information =
        document.createElement('div');

    information.className =
        'sc-link-information';

    const title =
        document.createElement('strong');

    title.textContent =
        item.title ||
        domain ||
        getTranslatedText(
            'saved_link_default_title'
        );

    const address =
        document.createElement('span');

    address.textContent =
        contentUrl ||
        getTranslatedText(
            'saved_invalid_link'
        );

    information.append(
        title,
        address
    );

    const openIcon =
        document.createElement('i');

    openIcon.className =
        'fa-solid fa-arrow-up-right-from-square sc-link-open-icon';

    openIcon.setAttribute(
        'aria-hidden',
        'true'
    );

    card.append(
        linkIcon,
        information,
        openIcon,
        createDeleteButton(item.id)
    );

    bindCardOpenEvent(
        card,
        item,
        'link'
    );

    return card;
}

function createSavedItemCard(
    item,
    tab
) {
    if (tab === 'link') {
        return createLinkCard(item);
    }

    if (tab === 'sticker') {
        return createStickerCard(item);
    }

    return createMediaCard(item);
}


/* DESCHIDERE */

function openSavedItem(
    item,
    type
) {
    const contentUrl =
        getItemContentUrl(item);

    if (!contentUrl) {
        showError(
            'saved_invalid_content'
        );

        return;
    }

    const appProfileId =
        type === 'link' ? getAppProfileId(contentUrl) : '';

    if (appProfileId && window.VibeLinkNavigation?.openPage) {
        void window.VibeLinkNavigation.openPage('profil', { userId: appProfileId });
        return;
    }

    if (type !== 'link' && contentUrl.startsWith('data:image/')) {
        openImageViewer(contentUrl, item.title);
        return;
    }

    if (
        type === 'link' &&
        typeof window.openWebPage === 'function'
    ) {
        window.openWebPage(
            contentUrl
        );

        return;
    }

    if (
        type !== 'link' &&
        typeof window.openMiniPage === 'function'
    ) {
        window.openMiniPage(
            contentUrl
        );

        return;
    }

    const openedWindow =
        window.open(
            contentUrl,
            '_blank',
            'noopener,noreferrer'
        );

    if (openedWindow) {
        openedWindow.opener = null;
    }
}

function bindCardOpenEvent(
    card,
    item,
    type
) {
    card.addEventListener(
        'click',
        () => {
            openSavedItem(
                item,
                type
            );
        }
    );

    card.addEventListener(
        'keydown',
        (event) => {
            if (
                event.key !== 'Enter' &&
                event.key !== ' '
            ) {
                return;
            }

            event.preventDefault();

            openSavedItem(
                item,
                type
            );
        }
    );
}


/* ȘTERGERE */

function removeItemFromCachedViews(
    itemId
) {
    viewStates.forEach(
        (viewState) => {
            viewState.items =
                viewState.items.filter(
                    (item) => {
                        return item.id !== itemId;
                    }
                );
        }
    );
}

async function deleteSavedItem(
    itemId,
    deleteButton
) {
    if (!currentUser) {
        return;
    }

    const confirmationMessage =
        getTranslatedText(
            'saved_delete_confirm'
        );

    if (
        !window.confirm(
            confirmationMessage
        )
    ) {
        return;
    }

    hideError();
    deleteButton.disabled = true;

    try {
        await deleteDoc(
            doc(
                db,
                'saved_items',
                itemId
            )
        );

        removeItemFromCachedViews(
            itemId
        );

        usedCapacity =
            Math.max(
                usedCapacity - 1,
                0
            );

        updateCapacityInterface();
        renderActiveView();
    } catch (error) {
        console.error(
            'Unable to delete saved item:',
            error
        );

        deleteButton.disabled = false;

        showError(
            'saved_delete_error'
        );
    }
}


/* EMPTY STATE MEDIA */

function updateMediaEmptyState() {
    const icon =
        getElement(
            'sc-empty-media-icon'
        );

    const title =
        getElement(
            'sc-empty-media-title'
        );

    const description =
        getElement(
            'sc-empty-media-description'
        );

    if (
        !icon ||
        !title ||
        !description
    ) {
        return;
    }

    if (activeMediaFilter === 'image') {
        icon.className =
            'fa-solid fa-image';

        title.textContent =
            getTranslatedText(
                'saved_empty_photos_title'
            );

        description.textContent =
            getTranslatedText(
                'saved_empty_photos_description'
            );

        return;
    }

    if (activeMediaFilter === 'video') {
        icon.className =
            'fa-solid fa-video';

        title.textContent =
            getTranslatedText(
                'saved_empty_videos_title'
            );

        description.textContent =
            getTranslatedText(
                'saved_empty_videos_description'
            );

        return;
    }

    icon.className =
        'fa-solid fa-photo-film';

    title.textContent =
        getTranslatedText(
            'saved_empty_media_title'
        );

    description.textContent =
        getTranslatedText(
            'saved_empty_media_description'
        );
}


/* RANDARE */

function updateTabInterface() {
    if (!currentRoot) {
        return;
    }

    currentRoot
        .querySelectorAll(
            '[data-saved-tab]'
        )
        .forEach((button) => {
            const isActive =
                button.dataset.savedTab ===
                activeTab;

            button.classList.toggle(
                'is-active',
                isActive
            );

            button.setAttribute(
                'aria-selected',
                String(isActive)
            );
        });

    currentRoot
        .querySelectorAll(
            '[data-tab-panel]'
        )
        .forEach((panel) => {
            panel.hidden =
                panel.dataset.tabPanel !==
                activeTab;
        });

    currentRoot
        .querySelectorAll(
            '[data-media-filter]'
        )
        .forEach((button) => {
            const isActive =
                button.dataset.mediaFilter ===
                activeMediaFilter;

            button.classList.toggle(
                'is-active',
                isActive
            );

            button.setAttribute(
                'aria-pressed',
                String(isActive)
            );
        });
}

function renderActiveView() {
    if (!currentRoot) {
        return;
    }

    updateTabInterface();

    if (activeTab === 'media') {
        updateMediaEmptyState();
    }

    const viewState =
        getViewState(
            getViewKey()
        );

    const grid =
        getActiveGrid();

    const emptyView =
        getActiveEmptyView();

    const loadingView =
        getElement('sc-loading-view');

    const loadMoreButton =
        getActiveLoadMoreButton();

    if (
        !grid ||
        !emptyView ||
        !loadingView ||
        !loadMoreButton
    ) {
        return;
    }

    const isInitialLoading =
        viewState.loading &&
        viewState.items.length === 0;

    loadingView.hidden =
        !isInitialLoading;

    grid.innerHTML = '';

    if (isInitialLoading) {
        grid.hidden = true;
        emptyView.hidden = true;
        loadMoreButton.hidden = true;
        return;
    }

    viewState.items.forEach(
        (item) => {
            grid.appendChild(
                createSavedItemCard(
                    item,
                    activeTab
                )
            );
        }
    );

    const hasItems =
        viewState.items.length > 0;

    grid.hidden =
        !hasItems;

    emptyView.hidden =
        hasItems;

    loadMoreButton.hidden =
        !hasItems ||
        !viewState.hasMore;

    loadMoreButton.disabled =
        viewState.loading;

    loadMoreButton.textContent =
        viewState.loading
            ? getTranslatedText(
                'saved_loading_more'
            )
            : getTranslatedText(
                'saved_load_more'
            );
}


/* NAVIGARE */

async function switchSavedTab(tab) {
    if (
        !VALID_TABS.has(tab) ||
        tab === activeTab
    ) {
        return;
    }

    activeTab = tab;
    hideError();
    updateTabInterface();

    const viewState =
        getViewState(
            getViewKey()
        );

    if (!viewState.loaded) {
        await loadActiveView(false);
    } else {
        renderActiveView();
    }
}

async function switchMediaFilter(
    mediaFilter
) {
    if (
        !VALID_MEDIA_FILTERS.has(
            mediaFilter
        ) ||
        mediaFilter ===
        activeMediaFilter
    ) {
        return;
    }

    activeMediaFilter =
        mediaFilter;

    hideError();
    updateTabInterface();

    const viewState =
        getViewState(
            getViewKey()
        );

    if (!viewState.loaded) {
        await loadActiveView(false);
    } else {
        renderActiveView();
    }
}


/* EVENIMENTE */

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

function bindScreenEvents() {
    if (!currentRoot) {
        return;
    }

    const backButton =
        getElement('sc-back-button');

    if (backButton) {
        backButton.onclick =
            handleBackButtonClick;
    }

    currentRoot
        .querySelectorAll(
            '[data-saved-tab]'
        )
        .forEach((button) => {
            button.onclick = () => {
                switchSavedTab(
                    button.dataset.savedTab
                );
            };
        });

    currentRoot
        .querySelectorAll(
            '[data-media-filter]'
        )
        .forEach((button) => {
            button.onclick = () => {
                switchMediaFilter(
                    button.dataset.mediaFilter
                );
            };
        });

    VALID_TABS.forEach((tab) => {
        const loadMoreButton =
            getElement(
                `sc-load-more-${tab}`
            );

        if (loadMoreButton) {
            loadMoreButton.onclick =
                () => {
                    loadActiveView(true);
                };
        }
    });
}


/* INIȚIALIZARE */

export async function initSavedItems(
    containerId = 'saved_content_root'
) {
    const requestedContainer =
        document.getElementById(
            containerId
        );

    currentRoot =
        requestedContainer ||
        document.getElementById(
            'saved_content_root'
        );

    if (!currentRoot) {
        return;
    }

    if (authObserverUnsubscribe) {
        authObserverUnsubscribe();
        authObserverUnsubscribe = null;
    }

    resetScreenState();
    translateStaticContent();
    bindScreenEvents();
    updateCapacityInterface();
    renderActiveView();

    authObserverUnsubscribe =
        onAuthStateChanged(
            auth,
            async (user) => {
                currentUser = user;
                resetScreenState();
                updateCapacityInterface();

                if (!user) {
                    renderActiveView();

                    showError(
                        'saved_login_required'
                    );

                    return;
                }

                hideError();

                await Promise.all([
                    loadCapacityUsage(),
                    loadActiveView(false)
                ]);
            }
        );
}

window.initSavedItems =
    initSavedItems;

window.initSavedContent =
    function initSavedContent(
        containerId = 'saved_content_root'
    ) {
        return initSavedItems(
            containerId
        );
    };

window.refreshSavedContentTranslations =
    function refreshSavedContentTranslations() {
        if (!currentRoot) {
            return;
        }

        translateStaticContent();
        updateCapacityInterface();
        renderActiveView();
    };

window.addEventListener(
    'languageChanged',
    () => {
        window
            .refreshSavedContentTranslations();
    }
);

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        () => {
            if (
                document.getElementById(
                    'saved_content_root'
                )
            ) {
                initSavedItems(
                    'saved_content_root'
                );
            }
        },
        {
            once: true
        }
    );
} else if (
    document.getElementById(
        'saved_content_root'
    )
) {
    initSavedItems(
        'saved_content_root'
    );
}