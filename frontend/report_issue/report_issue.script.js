import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    collection,
    doc,
    serverTimestamp,
    setDoc
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    deleteObject,
    getStorage,
    ref,
    uploadBytes
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js';


const REPORT_MAX_FILES = 3;
const REPORT_MAX_FILE_SIZE = 5 * 1024 * 1024;

const REPORT_ALLOWED_FILE_TYPES = [
    'image/png',
    'image/jpeg',
    'image/webp'
];

let reportUser = null;
let reportFiles = [];
let reportSubmitting = false;
let reportStorage = null;
let reportAuthUnsubscribe = null;
let reportEventController = null;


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


function translateReportPage() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelectorAll(
            '.report-issue-settings [data-i18n-placeholder]'
        )
        .forEach((element) => {
            element.placeholder = translate(
                element.dataset.i18nPlaceholder
            );
        });
}


function setReportStatus(
    state,
    translationKey,
    replacements = {}
) {
    const container = getElement(
        'issue-report-status'
    );

    const text = getElement(
        'issue-report-status-text'
    );

    if (!container || !text) {
        return;
    }

    const icon = container.querySelector('i');

    const icons = {
        info: 'fa-solid fa-circle-info',
        sending: 'fa-solid fa-arrows-rotate',
        success: 'fa-solid fa-circle-check',
        error: 'fa-solid fa-circle-exclamation'
    };

    container.hidden = false;
    container.dataset.state = state;

    text.textContent = translate(
        translationKey,
        replacements
    );

    if (icon) {
        icon.className =
            icons[state] ||
            icons.info;
    }
}


function clearReportStatus() {
    const container = getElement(
        'issue-report-status'
    );

    if (!container) {
        return;
    }

    container.hidden = true;
    container.removeAttribute('data-state');
}


function setSubmittingState(isSubmitting) {
    const button = getElement(
        'issue-report-submit'
    );

    if (!button) {
        return;
    }

    button.disabled =
        isSubmitting ||
        !reportUser;

    button.classList.toggle(
        'is-loading',
        isSubmitting
    );

    button.setAttribute(
        'aria-busy',
        String(isSubmitting)
    );
}


function updateCounter(field) {
    if (!field?.id) {
        return;
    }

    const output = document.querySelector(
        `[data-counter-output="${field.id}"]`
    );

    if (!output) {
        return;
    }

    output.textContent = translate(
        'settings_report_issue_counter',
        {
            current: field.value.length,
            maximum: field.maxLength
        }
    );
}


function validateDescription() {
    const field = getElement(
        'issue-description'
    );

    const length =
        field?.value.trim().length ||
        0;

    const valid =
        length >= 20 &&
        length <= 2000;

    if (!field) {
        return false;
    }

    field.setCustomValidity(
        valid
            ? ''
            : translate(
                'settings_report_issue_validation_description'
            )
    );

    field.toggleAttribute(
        'aria-invalid',
        !valid
    );

    return valid;
}


function validateReport() {
    const form = getElement(
        'issue-report-form'
    );

    const descriptionValid =
        validateDescription();

    const formValid =
        form?.checkValidity() ||
        false;

    if (
        descriptionValid &&
        formValid
    ) {
        return true;
    }

    setReportStatus(
        'error',
        'settings_report_issue_validation_required'
    );

    const firstInvalid =
        form?.querySelector(
            '[aria-invalid="true"], :invalid'
        );

    firstInvalid?.focus?.();
    form?.reportValidity();

    return false;
}


function formatFileSize(bytes) {
    const megabyte =
        1024 * 1024;

    if (bytes >= megabyte) {
        return translate(
            'settings_report_issue_size_mb',
            {
                value:
                    (bytes / megabyte)
                        .toFixed(1)
            }
        );
    }

    return translate(
        'settings_report_issue_size_kb',
        {
            value:
                Math.ceil(bytes / 1024)
        }
    );
}


function createFileId(file) {
    return [
        file.name,
        file.size,
        file.lastModified
    ].join(':');
}


function sanitizeFileName(fileName) {
    return fileName
        .normalize('NFKD')
        .replace(
            /[\u0300-\u036f]/g,
            ''
        )
        .replace(
            /[^a-zA-Z0-9._-]+/g,
            '-'
        )
        .replace(
            /-+/g,
            '-'
        )
        .replace(
            /^-|-$/g,
            ''
        )
        .slice(0, 90) ||
        'capture';
}


function revokeFilePreview(fileItem) {
    if (fileItem?.previewUrl) {
        URL.revokeObjectURL(
            fileItem.previewUrl
        );
    }
}


function renderFiles() {
    const list = getElement(
        'issue-attachment-list'
    );

    if (!list) {
        return;
    }

    list.replaceChildren();

    list.hidden =
        reportFiles.length === 0;

    reportFiles.forEach((fileItem) => {
        const row =
            document.createElement('div');

        const preview =
            document.createElement('span');

        const image =
            document.createElement('img');

        const copy =
            document.createElement('span');

        const name =
            document.createElement('strong');

        const size =
            document.createElement('small');

        const removeButton =
            document.createElement('button');

        const removeIcon =
            document.createElement('i');

        row.className =
            'report-issue-attachment';

        preview.className =
            'report-issue-attachment__preview';

        copy.className =
            'report-issue-attachment__copy';

        removeButton.className =
            'report-issue-attachment__remove';

        image.src =
            fileItem.previewUrl;

        image.alt = '';

        name.textContent =
            fileItem.file.name;

        size.textContent =
            formatFileSize(
                fileItem.file.size
            );

        removeButton.type =
            'button';

        removeButton.dataset.fileId =
            fileItem.id;

        removeButton.setAttribute(
            'aria-label',
            translate(
                'settings_report_issue_remove_attachment',
                {
                    fileName:
                        fileItem.file.name
                }
            )
        );

        removeIcon.className =
            'fa-solid fa-xmark';

        removeIcon.setAttribute(
            'aria-hidden',
            'true'
        );

        preview.appendChild(image);
        copy.append(name, size);
        removeButton.appendChild(removeIcon);

        row.append(
            preview,
            copy,
            removeButton
        );

        list.appendChild(row);
    });
}


function clearFiles() {
    reportFiles.forEach(
        revokeFilePreview
    );

    reportFiles = [];

    const input = getElement(
        'issue-attachments'
    );

    if (input) {
        input.value = '';
    }

    renderFiles();
}


function removeFile(fileId) {
    const selectedFile =
        reportFiles.find(
            (fileItem) =>
                fileItem.id === fileId
        );

    revokeFilePreview(selectedFile);

    reportFiles =
        reportFiles.filter(
            (fileItem) =>
                fileItem.id !== fileId
        );

    renderFiles();
}


function addFiles(fileList) {
    const incomingFiles =
        Array.from(fileList || []);

    if (!incomingFiles.length) {
        return;
    }

    const containsInvalidType =
        incomingFiles.some(
            (file) =>
                !REPORT_ALLOWED_FILE_TYPES
                    .includes(file.type)
        );

    if (containsInvalidType) {
        setReportStatus(
            'error',
            'settings_report_issue_upload_invalid_type'
        );

        return;
    }

    const containsLargeFile =
        incomingFiles.some(
            (file) =>
                file.size >
                REPORT_MAX_FILE_SIZE
        );

    if (containsLargeFile) {
        setReportStatus(
            'error',
            'settings_report_issue_upload_too_large'
        );

        return;
    }

    const existingIds =
        new Set(
            reportFiles.map(
                (fileItem) =>
                    fileItem.id
            )
        );

    const uniqueFiles =
        incomingFiles.filter(
            (file) =>
                !existingIds.has(
                    createFileId(file)
                )
        );

    if (
        reportFiles.length +
        uniqueFiles.length >
        REPORT_MAX_FILES
    ) {
        setReportStatus(
            'error',
            'settings_report_issue_upload_too_many',
            {
                maximum:
                    REPORT_MAX_FILES
            }
        );

        return;
    }

    uniqueFiles.forEach((file) => {
        reportFiles.push({
            id: createFileId(file),
            file,
            previewUrl:
                URL.createObjectURL(file)
        });
    });

    clearReportStatus();
    renderFiles();
}


function getReportStorage() {
    if (!reportStorage) {
        reportStorage =
            getStorage();
    }

    return reportStorage;
}


async function deleteUploadedFiles(
    uploadedFiles
) {
    await Promise.allSettled(
        uploadedFiles.map(
            (uploadedFile) =>
                deleteObject(
                    uploadedFile.storageReference
                )
        )
    );
}


async function uploadReportFiles(
    userId,
    reportId
) {
    if (!reportFiles.length) {
        return [];
    }

    const storage =
        getReportStorage();

    const results =
        await Promise.allSettled(
            reportFiles.map(
                async (
                    fileItem,
                    index
                ) => {
                    const file =
                        fileItem.file;

                    const storagePath = [
                        'support_reports',
                        userId,
                        reportId,
                        `${index + 1}-${sanitizeFileName(
                            file.name
                        )}`
                    ].join('/');

                    const storageReference =
                        ref(
                            storage,
                            storagePath
                        );

                    const snapshot =
                        await uploadBytes(
                            storageReference,
                            file,
                            {
                                contentType:
                                    file.type
                            }
                        );

                    return {
                        storageReference,
                        metadata: {
                            name:
                                file.name.slice(
                                    0,
                                    120
                                ),
                            path:
                                snapshot.ref.fullPath,
                            contentType:
                                file.type,
                            size:
                                file.size
                        }
                    };
                }
            )
        );

    const uploadedFiles =
        results
            .filter(
                (result) =>
                    result.status ===
                    'fulfilled'
            )
            .map(
                (result) =>
                    result.value
            );

    const uploadFailed =
        results.some(
            (result) =>
                result.status ===
                'rejected'
        );

    if (uploadFailed) {
        await deleteUploadedFiles(
            uploadedFiles
        );

        throw new Error(
            'report/upload-failed'
        );
    }

    return uploadedFiles;
}


function buildTechnicalContext() {
    const connection =
        navigator.connection ||
        navigator.mozConnection ||
        navigator.webkitConnection;

    return {
        appVersion: 'web',
        page: window.location.pathname,
        browser: navigator.userAgent,

        platform:
            navigator.userAgentData?.platform ||
            navigator.platform ||
            null,

        language:
            navigator.language ||
            null,

        screen: {
            width:
                window.screen?.width ||
                null,

            height:
                window.screen?.height ||
                null,

            pixelRatio:
                window.devicePixelRatio ||
                1
        },

        connectionType:
            connection?.effectiveType ||
            connection?.type ||
            null,

        online:
            navigator.onLine,

        timeZone:
            Intl.DateTimeFormat()
                .resolvedOptions()
                .timeZone ||
            null
    };
}


function getErrorTranslationKey(error) {
    const code =
        String(
            error?.code ||
            error?.message ||
            ''
        ).toLowerCase();

    if (
        code.includes(
            'permission-denied'
        ) ||
        code.includes(
            'unauthorized'
        )
    ) {
        return 'settings_report_issue_error_permission';
    }

    if (
        code.includes('network') ||
        code.includes('unavailable') ||
        code.includes('offline')
    ) {
        return 'settings_report_issue_error_connection';
    }

    if (
        code.includes('storage') ||
        code.includes('upload')
    ) {
        return 'settings_report_issue_error_upload';
    }

    return 'settings_report_issue_error_generic';
}


async function submitReport(event) {
    event.preventDefault();

    if (reportSubmitting) {
        return;
    }

    if (!reportUser) {
        setReportStatus(
            'error',
            'settings_report_issue_error_sign_in'
        );

        return;
    }

    if (!validateReport()) {
        return;
    }

    const form =
        event.currentTarget;

    const reportReference =
        doc(
            collection(
                db,
                'support_reports'
            )
        );

    let uploadedFiles = [];

    reportSubmitting = true;
    setSubmittingState(true);

    setReportStatus(
        'sending',
        'settings_report_issue_status_sending'
    );

    try {
        uploadedFiles =
            await uploadReportFiles(
                reportUser.uid,
                reportReference.id
            );

        await setDoc(
            reportReference,
            {
                uid:
                    reportUser.uid,

                reportId:
                    reportReference.id,

                reporter: {
                    displayName:
                        reportUser.displayName ||
                        null,

                    email:
                        reportUser.email ||
                        null
                },

                issue: {
                    category:
                        getElement(
                            'issue-category'
                        ).value,

                    frequency:
                        getElement(
                            'issue-frequency'
                        ).value,

                    description:
                        getElement(
                            'issue-description'
                        )
                            .value
                            .trim()
                },

                attachments:
                    uploadedFiles.map(
                        (uploadedFile) =>
                            uploadedFile.metadata
                    ),

                technicalContext:
                    getElement(
                        'issue-include-device'
                    ).checked
                        ? buildTechnicalContext()
                        : null,

                status: 'open',
                source:
                    'settings_report_issue',

                createdAt:
                    serverTimestamp()
            }
        );

        form.reset();
        clearFiles();

        updateCounter(
            getElement(
                'issue-description'
            )
        );

        getElement(
            'issue-description'
        )?.removeAttribute(
            'aria-invalid'
        );

        setReportStatus(
            'success',
            'settings_report_issue_status_success',
            {
                reportId:
                    reportReference.id
            }
        );
    } catch (error) {
        console.error(
            'Issue report failed:',
            error
        );

        if (uploadedFiles.length) {
            await deleteUploadedFiles(
                uploadedFiles
            );
        }

        setReportStatus(
            'error',
            getErrorTranslationKey(error)
        );
    } finally {
        reportSubmitting = false;
        setSubmittingState(false);
    }
}


function handleFieldInput(event) {
    const field =
        event.target;

    if (
        field.matches(
            '[data-counter]'
        )
    ) {
        updateCounter(field);
    }

    if (
        field.id ===
        'issue-description'
    ) {
        field.setCustomValidity('');
        field.removeAttribute(
            'aria-invalid'
        );
    }
}


function handleFormChange(event) {
    const field =
        event.target;

    if (
        field.id ===
        'issue-attachments'
    ) {
        addFiles(field.files);
        field.value = '';
    }

    if (field.matches('select')) {
        field.removeAttribute(
            'aria-invalid'
        );
    }
}


function handleFormClick(event) {
    const removeButton =
        event.target.closest(
            '.report-issue-attachment__remove'
        );

    if (removeButton) {
        removeFile(
            removeButton.dataset.fileId
        );
    }
}


export function destroyReportIssue() {
    reportEventController?.abort();
    reportEventController = null;

    reportAuthUnsubscribe?.();
    reportAuthUnsubscribe = null;

    clearFiles();

    reportUser = null;
    reportSubmitting = false;

    const form = getElement(
        'issue-report-form'
    );

    form?.removeAttribute(
        'data-ready'
    );
}


export function initReportIssue() {
    const root =
        document.querySelector(
            '.report-issue-settings'
        );

    const form = getElement(
        'issue-report-form'
    );

    if (
        !root ||
        !form ||
        form.dataset.ready === 'true'
    ) {
        return;
    }

    form.dataset.ready = 'true';

    reportEventController =
        new AbortController();

    const { signal } =
        reportEventController;

    translateReportPage();

    // A legacy chat cannot claim direct moderation. It can only prepare a
    // support draft; the user reviews and submits the existing form explicitly.
    try {
        const raw = sessionStorage.getItem('vibelink:pending-chat-support');
        sessionStorage.removeItem('vibelink:pending-chat-support');
        const context = raw ? JSON.parse(raw) : null;
        if (/^[A-Za-z0-9_-]{16,80}$/.test(context?.roomId || '') &&
            ['limbaj', 'spam', 'inadecvat'].includes(context?.reason)) {
            getElement('issue-category').value = 'messages';
            getElement('issue-frequency').value = 'once';
            const english = window.LanguageProvider?.currentLang === 'en';
            const labels = english
                ? { limbaj: 'abusive language', spam: 'spam', inadecvat: 'inappropriate behaviour' }
                : { limbaj: 'limbaj abuziv', spam: 'spam', inadecvat: 'comportament inadecvat' };
            getElement('issue-description').value =
                english
                    ? `Report about conversation ${context.roomId}. Reason: ${labels[context.reason]}. Please review the conversation and the reported behaviour.`
                    : `Raport privind conversația ${context.roomId}. Motiv: ${labels[context.reason]}. Vă rog să verificați conversația și comportamentul raportat.`;
        }
    } catch (error) {
        // A malformed/stale draft never blocks the normal support form.
    }

    updateCounter(
        getElement(
            'issue-description'
        )
    );

    renderFiles();

    form.addEventListener(
        'submit',
        submitReport,
        { signal }
    );

    form.addEventListener(
        'input',
        handleFieldInput,
        { signal }
    );

    form.addEventListener(
        'change',
        handleFormChange,
        { signal }
    );

    form.addEventListener(
        'click',
        handleFormClick,
        { signal }
    );

    reportAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                reportUser = user;

                setSubmittingState(
                    reportSubmitting
                );

                if (!user) {
                    setReportStatus(
                        'error',
                        'settings_report_issue_error_sign_in'
                    );
                } else if (
                    getElement(
                        'issue-report-status'
                    )?.dataset.state ===
                    'error'
                ) {
                    clearReportStatus();
                }
            }
        );
}


window.initReportIssue =
    initReportIssue;

window.destroyReportIssue =
    destroyReportIssue;
