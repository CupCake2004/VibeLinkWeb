import {
    auth,
    db
} from '../../../login/firebase-config.js';

import {
    doc,
    onSnapshot
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    getFunctions,
    httpsCallable
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';


const dataExportFunctions = getFunctions(
    auth.app,
    'us-central1'
);

const requestDataExportCallable = httpsCallable(
    dataExportFunctions,
    'requestDataExport'
);

const getDataExportDownloadUrlCallable = httpsCallable(
    dataExportFunctions,
    'getDataExportDownloadUrl'
);


let dataExportUser = null;
let dataExportReference = null;
let dataExportRequest = null;
let dataExportSubmitting = false;
let dataExportDownloading = false;
let dataExportAuthUnsubscribe = null;
let dataExportSnapshotUnsubscribe = null;
let dataExportEventController = null;
let dataExportToastTimer = null;


const ACTIVE_EXPORT_STATES = new Set([
    'queued',
    'pending',
    'processing'
]);


const EXPORT_STATE_CONTENT = {
    queued: {
        icon: 'fa-solid fa-clock',
        titleKey: 'settings_data_export_status_queued_title',
        descriptionKey: 'settings_data_export_status_queued_description'
    },
    pending: {
        icon: 'fa-solid fa-clock',
        titleKey: 'settings_data_export_status_queued_title',
        descriptionKey: 'settings_data_export_status_queued_description'
    },
    processing: {
        icon: 'fa-solid fa-arrows-rotate',
        titleKey: 'settings_data_export_status_processing_title',
        descriptionKey: 'settings_data_export_status_processing_description'
    },
    ready: {
        icon: 'fa-solid fa-circle-check',
        titleKey: 'settings_data_export_status_ready_title',
        descriptionKey: 'settings_data_export_status_ready_description'
    },
    failed: {
        icon: 'fa-solid fa-triangle-exclamation',
        titleKey: 'settings_data_export_status_failed_title',
        descriptionKey: 'settings_data_export_status_failed_description'
    },
    expired: {
        icon: 'fa-solid fa-hourglass-end',
        titleKey: 'settings_data_export_status_expired_title',
        descriptionKey: 'settings_data_export_status_expired_description'
    }
};


function getElement(id) {
    return document.getElementById(id);
}


function translate(key, replacements = {}) {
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


function translateDataExportPage() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelector('.data-export-settings')
        ?.querySelectorAll('[data-i18n-aria-label]')
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                translate(
                    element.dataset.i18nAriaLabel
                )
            );
        });
}


function setExportTooltipOpen(shouldOpen) {
    const wrapper = document.querySelector(
        '.data-export-info'
    );

    const button = getElement(
        'data-export-info-button'
    );

    if (!wrapper || !button) {
        return;
    }

    wrapper.classList.toggle(
        'is-open',
        shouldOpen
    );

    button.setAttribute(
        'aria-expanded',
        String(shouldOpen)
    );
}


function setFeedback(state, translationKey) {
    const icons = {
        info: 'fa-solid fa-circle-info',
        success: 'fa-solid fa-circle-check',
        error: 'fa-solid fa-circle-exclamation'
    };

    clearFeedback(true);

    let region = getElement('data-export-toast-region');

    if (!region) {
        region = document.createElement('div');
        region.id = 'data-export-toast-region';
        region.className = 'data-export-toast-region';
        region.setAttribute('aria-live', 'polite');
        region.setAttribute('aria-atomic', 'true');
        document.body.appendChild(region);
    }

    const toast = document.createElement('div');
    const iconBox = document.createElement('span');
    const icon = document.createElement('i');
    const message = document.createElement('span');
    const close = document.createElement('button');
    const closeIcon = document.createElement('i');

    toast.className = 'data-export-toast';
    toast.dataset.state = state;
    toast.setAttribute(
        'role',
        state === 'error' ? 'alert' : 'status'
    );

    iconBox.className = 'data-export-toast__icon';
    iconBox.setAttribute('aria-hidden', 'true');

    icon.className = icons[state] || icons.info;
    iconBox.appendChild(icon);

    message.className = 'data-export-toast__message';
    message.textContent = translate(translationKey);

    close.className = 'data-export-toast__close';
    close.type = 'button';

    close.setAttribute(
        'aria-label',
        translate('settings_data_export_toast_close')
    );

    closeIcon.className = 'fa-solid fa-xmark';
    close.appendChild(closeIcon);

    close.addEventListener(
        'click',
        () => clearFeedback(),
        { once: true }
    );

    toast.append(
        iconBox,
        message,
        close
    );

    region.appendChild(toast);

    const duration =
        state === 'error'
            ? 6500
            : 4500;

    dataExportToastTimer = window.setTimeout(
        () => clearFeedback(),
        duration
    );
}


function clearFeedback(immediate = false) {
    if (dataExportToastTimer) {
        window.clearTimeout(dataExportToastTimer);
        dataExportToastTimer = null;
    }

    const region = getElement(
        'data-export-toast-region'
    );

    const toast = region?.querySelector(
        '.data-export-toast'
    );

    if (!toast) {
        region?.remove();
        return;
    }

    if (immediate === true) {
        region.remove();
        return;
    }

    toast.classList.add('is-leaving');

    window.setTimeout(() => {
        toast.remove();

        if (!region.children.length) {
            region.remove();
        }
    }, 210);
}


function normalizeExportState(value) {
    const state = String(value || '')
        .trim()
        .toLowerCase();

    return EXPORT_STATE_CONTENT[state]
        ? state
        : 'queued';
}


function isActiveRequest(requestData) {
    if (!requestData) {
        return false;
    }

    return ACTIVE_EXPORT_STATES.has(
        String(requestData.status || '')
            .trim()
            .toLowerCase()
    );
}


function toDate(value) {
    if (!value) {
        return null;
    }

    if (typeof value.toDate === 'function') {
        return value.toDate();
    }

    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime())
        ? null
        : parsed;
}


function hasDownloadableArchive(requestData) {
    if (
        String(requestData?.status || '').toLowerCase() !== 'ready' ||
        typeof requestData?.storagePath !== 'string' ||
        !requestData.storagePath
    ) {
        return false;
    }

    const expiresAt = toDate(
        requestData.expiresAt
    );

    return Boolean(
        expiresAt &&
        expiresAt.getTime() > Date.now()
    );
}


function setRequestButtonState() {
    const button = getElement(
        'data-export-button'
    );

    if (!button) {
        return;
    }

    const disabled =
        !dataExportUser ||
        dataExportSubmitting ||
        isActiveRequest(dataExportRequest);

    button.disabled = disabled;

    button.classList.toggle(
        'is-loading',
        dataExportSubmitting
    );

    button.setAttribute(
        'aria-busy',
        String(dataExportSubmitting)
    );
}


function formatRequestDate(value) {
    const date = toDate(value);

    if (!date) {
        return '';
    }

    const language =
        window.LanguageProvider?.currentLang ||
        document.documentElement.lang ||
        'en';

    try {
        return new Intl.DateTimeFormat(
            language,
            {
                dateStyle: 'medium',
                timeStyle: 'short'
            }
        ).format(date);
    } catch {
        return date.toLocaleString();
    }
}


function renderEmptyHistory() {
    const empty = getElement(
        'data-export-empty'
    );

    const latest = getElement(
        'data-export-latest'
    );

    if (empty) {
        empty.hidden = false;
    }

    if (latest) {
        latest.hidden = true;
        latest.removeAttribute('data-state');
    }

    dataExportRequest = null;
    setRequestButtonState();
}


function renderLatestRequest(requestData) {
    if (!requestData) {
        renderEmptyHistory();
        return;
    }

    const empty = getElement(
        'data-export-empty'
    );

    const latest = getElement(
        'data-export-latest'
    );

    const icon = getElement(
        'data-export-latest-icon'
    )?.querySelector('i');

    const title = getElement(
        'data-export-latest-title'
    );

    const description = getElement(
        'data-export-latest-description'
    );

    const date = getElement(
        'data-export-latest-date'
    );

    const downloadButton = getElement(
        'data-export-download-button'
    );

    if (
        !latest ||
        !title ||
        !description ||
        !date ||
        !downloadButton
    ) {
        return;
    }

    const previousStatus = String(
        dataExportRequest?.status || ''
    ).toLowerCase();

    dataExportRequest = requestData;

    const state = normalizeExportState(
        requestData.status
    );

    const archiveReady =
        hasDownloadableArchive(requestData);

    const incompleteReady =
        state === 'ready' &&
        !archiveReady;

    const content = incompleteReady
        ? {
            icon: 'fa-solid fa-arrows-rotate',
            titleKey: 'settings_data_export_status_finalizing_title',
            descriptionKey: 'settings_data_export_status_finalizing_description'
        }
        : EXPORT_STATE_CONTENT[state];

    const formattedDate = formatRequestDate(
        requestData.requestedAt
    );

    if (empty) {
        empty.hidden = true;
    }

    latest.hidden = false;

    latest.dataset.state = incompleteReady
        ? 'processing'
        : state;

    if (icon) {
        icon.className = content.icon;
    }

    title.textContent = translate(
        content.titleKey
    );

    description.textContent = translate(
        content.descriptionKey
    );

    date.textContent = formattedDate
        ? translate(
            'settings_data_export_requested_at',
            {
                date: formattedDate
            }
        )
        : '';

    downloadButton.hidden = !archiveReady;
    downloadButton.disabled = dataExportDownloading;

    downloadButton.setAttribute(
        'aria-busy',
        String(dataExportDownloading)
    );

    if (
        archiveReady &&
        previousStatus &&
        previousStatus !== 'ready'
    ) {
        setFeedback(
            'success',
            'settings_data_export_ready_toast'
        );
    }

    if (
        state === 'failed' &&
        previousStatus &&
        previousStatus !== 'failed'
    ) {
        setFeedback(
            'error',
            'settings_data_export_failed_toast'
        );
    }

    setRequestButtonState();
}


async function requestArchive() {
    if (
        !dataExportUser ||
        !dataExportReference ||
        dataExportSubmitting ||
        isActiveRequest(dataExportRequest)
    ) {
        return;
    }

    dataExportSubmitting = true;
    setRequestButtonState();

    setFeedback(
        'info',
        'settings_data_export_request_sending'
    );

    try {
        await requestDataExportCallable({
            format: 'zip_json'
        });

        setFeedback(
            'success',
            'settings_data_export_request_success'
        );
    } catch (error) {
        console.error(
            'Data export request failed:',
            error
        );

        const errorKey =
            error?.code === 'functions/failed-precondition'
                ? 'settings_data_export_error_active'
                : error?.code === 'functions/unauthenticated'
                    ? 'settings_data_export_error_sign_in'
                    : 'settings_data_export_error_generic';

        setFeedback(
            'error',
            errorKey
        );
    } finally {
        dataExportSubmitting = false;
        setRequestButtonState();
    }
}


async function openArchiveDownload() {
    const button = getElement(
        'data-export-download-button'
    );

    if (
        !button ||
        dataExportDownloading ||
        !hasDownloadableArchive(dataExportRequest)
    ) {
        return;
    }

    const icon = button.querySelector('i');

    dataExportDownloading = true;
    button.disabled = true;

    button.setAttribute(
        'aria-busy',
        'true'
    );

    if (icon) {
        icon.className = 'fa-solid fa-spinner';
    }

    setFeedback(
        'info',
        'settings_data_export_download_preparing'
    );

    try {
        const result =
            await getDataExportDownloadUrlCallable();

        const candidate =
            result?.data?.url || '';

        const url = new URL(candidate);

        if (url.protocol !== 'https:') {
            throw new Error(
                'Invalid data export URL.'
            );
        }

        clearFeedback(true);

        const link =
            document.createElement('a');

        link.href = url.toString();

        link.download =
            result?.data?.fileName ||
            'vibelink-data.zip';

        link.rel = 'noopener noreferrer';
        link.style.display = 'none';

        document.body.appendChild(link);

        link.click();
        link.remove();
    } catch (error) {
        console.error(
            'Data export download failed:',
            error
        );

        const reason =
            error?.details?.reason || '';

        const errorKey =
            error?.code === 'functions/unauthenticated'
                ? 'settings_data_export_error_sign_in'
                : error?.code === 'functions/not-found'
                    ? 'settings_data_export_error_file_missing'
                    : error?.code === 'functions/internal'
                        ? 'settings_data_export_error_link'
                        : reason === 'archive-expired'
                            ? 'settings_data_export_error_expired'
                            : reason === 'archive-not-ready'
                                ? 'settings_data_export_error_not_ready'
                                : reason === 'archive-file-missing'
                                    ? 'settings_data_export_error_file_missing'
                                    : reason === 'link-generation-failed'
                                        ? 'settings_data_export_error_link'
                                        : 'settings_data_export_error_download';

        setFeedback(
            'error',
            errorKey
        );
    } finally {
        dataExportDownloading = false;
        button.disabled = false;

        button.setAttribute(
            'aria-busy',
            'false'
        );

        if (icon) {
            icon.className =
                'fa-solid fa-download';
        }
    }
}


function watchUserRequest(user) {
    dataExportSnapshotUnsubscribe?.();

    dataExportSnapshotUnsubscribe = null;
    dataExportReference = null;
    dataExportRequest = null;

    if (!user) {
        renderEmptyHistory();

        setFeedback(
            'error',
            'settings_data_export_error_sign_in'
        );

        return;
    }

    clearFeedback(true);

    dataExportReference = doc(
        db,
        'data_export_requests',
        user.uid
    );

    dataExportSnapshotUnsubscribe = onSnapshot(
        dataExportReference,
        (snapshot) => {
            renderLatestRequest(
                snapshot.exists()
                    ? snapshot.data()
                    : null
            );
        },
        (error) => {
            console.error(
                'Data export history failed:',
                error
            );

            renderEmptyHistory();

            setFeedback(
                'error',
                error?.code === 'permission-denied'
                    ? 'settings_data_export_error_permission'
                    : 'settings_data_export_error_history'
            );
        }
    );
}


function cleanupExportInformation() {
    setExportTooltipOpen(false);

    dataExportEventController?.abort();
    dataExportEventController = null;

    dataExportAuthUnsubscribe?.();
    dataExportAuthUnsubscribe = null;

    dataExportSnapshotUnsubscribe?.();
    dataExportSnapshotUnsubscribe = null;

    dataExportUser = null;
    dataExportReference = null;
    dataExportRequest = null;
    dataExportSubmitting = false;
    dataExportDownloading = false;

    clearFeedback(true);
}


export function destroyExportInformation() {
    cleanupExportInformation();

    document
        .querySelector('.data-export-settings')
        ?.removeAttribute('data-ready');
}


export function initExportInformation() {
    const root = document.querySelector(
        '.data-export-settings'
    );

    const requestButton = getElement(
        'data-export-button'
    );

    const downloadButton = getElement(
        'data-export-download-button'
    );

    const infoButton = getElement(
        'data-export-info-button'
    );

    const infoWrapper = root?.querySelector(
        '.data-export-info'
    );

    if (
        !root ||
        !requestButton ||
        !downloadButton ||
        !infoButton ||
        !infoWrapper ||
        root.dataset.ready === 'true'
    ) {
        return;
    }

    cleanupExportInformation();

    root.dataset.ready = 'true';

    dataExportEventController =
        new AbortController();

    const { signal } =
        dataExportEventController;

    requestButton.addEventListener(
        'click',
        requestArchive,
        { signal }
    );

    downloadButton.addEventListener(
        'click',
        openArchiveDownload,
        { signal }
    );

    infoButton.addEventListener(
        'click',
        (event) => {
            event.stopPropagation();

            setExportTooltipOpen(
                !infoWrapper.classList.contains(
                    'is-open'
                )
            );
        },
        { signal }
    );

    document.addEventListener(
        'click',
        (event) => {
            if (!infoWrapper.contains(event.target)) {
                setExportTooltipOpen(false);
            }
        },
        { signal }
    );

    document.addEventListener(
        'keydown',
        (event) => {
            if (
                event.key !== 'Escape' ||
                !infoWrapper.classList.contains(
                    'is-open'
                )
            ) {
                return;
            }

            setExportTooltipOpen(false);
            infoButton.focus({ preventScroll: true });
        },
        { signal }
    );

    infoWrapper.addEventListener(
        'focusout',
        (event) => {
            if (!infoWrapper.contains(event.relatedTarget)) {
                setExportTooltipOpen(false);
            }
        },
        { signal }
    );

    window.addEventListener(
        'vibelink:language-changed',
        translateDataExportPage,
        { signal }
    );

    translateDataExportPage();
    renderEmptyHistory();
    setRequestButtonState();

    dataExportAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                dataExportUser = user;
                setRequestButtonState();
                watchUserRequest(user);
            }
        );
}


window.initExportInformation = initExportInformation;
window.destroyExportInformation = destroyExportInformation;
