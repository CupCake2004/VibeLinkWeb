import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    addDoc,
    collection,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


let shareUser = null;
let shareInviteUrl = '';
let shareAuthUnsubscribe = null;
let shareEventController = null;
let shareInProgress = false;


function getShareElement(id) {
    return document.getElementById(id);
}


function translateShare(key, replacements = {}) {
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


function translateSharePage() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelectorAll(
            '.share-app-settings [data-i18n-aria-label]'
        )
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                translateShare(
                    element.dataset.i18nAriaLabel
                )
            );
        });
}


function buildInviteUrl(user) {
    const inviteCode =
        user?.uid ||
        'vibelink';

    return new URL(
        `/invite/${encodeURIComponent(inviteCode)}`,
        window.location.origin
    ).toString();
}


function updateInviteUrl(user) {
    shareInviteUrl =
        buildInviteUrl(user);

    const input = getShareElement(
        'share-link-value'
    );

    if (input) {
        input.value =
            shareInviteUrl;
    }
}


function setShareStatus(
    state,
    translationKey
) {
    const container = getShareElement(
        'share-status'
    );

    const text = getShareElement(
        'share-status-text'
    );

    if (!container || !text) {
        return;
    }

    const icon =
        container.querySelector('i');

    const icons = {
        success:
            'fa-solid fa-circle-check',

        error:
            'fa-solid fa-circle-exclamation'
    };

    container.hidden = false;
    container.dataset.state = state;

    text.textContent =
        translateShare(translationKey);

    if (icon) {
        icon.className =
            icons[state] ||
            icons.success;
    }
}


function clearShareStatus() {
    const container = getShareElement(
        'share-status'
    );

    if (!container) {
        return;
    }

    container.hidden = true;
    container.removeAttribute(
        'data-state'
    );
}


function setShareLoading(isLoading) {
    const copyButton = getShareElement(
        'share-copy-button'
    );

    const shareButton = getShareElement(
        'share-native-button'
    );

    shareInProgress = isLoading;

    if (copyButton) {
        copyButton.disabled =
            isLoading;
    }

    if (shareButton) {
        shareButton.disabled =
            isLoading;

        shareButton.classList.toggle(
            'is-loading',
            isLoading
        );

        shareButton.setAttribute(
            'aria-busy',
            String(isLoading)
        );
    }
}


async function logShare(channel) {
    if (!shareUser) {
        return;
    }

    try {
        await addDoc(
            collection(
                db,
                'share_events'
            ),
            {
                uid:
                    shareUser.uid,

                channel,

                createdAt:
                    serverTimestamp()
            }
        );
    } catch (error) {
        console.error(
            'Share event failed:',
            error
        );
    }
}


function copyUsingSelection() {
    const input = getShareElement(
        'share-link-value'
    );

    if (!input) {
        return false;
    }

    input.focus();
    input.select();

    input.setSelectionRange(
        0,
        input.value.length
    );

    const copied =
        document.execCommand('copy');

    window.getSelection()
        ?.removeAllRanges();

    return copied;
}


async function copyInviteLink() {
    if (!shareInviteUrl) {
        return false;
    }

    if (
        navigator.clipboard?.writeText &&
        window.isSecureContext
    ) {
        await navigator.clipboard.writeText(
            shareInviteUrl
        );

        return true;
    }

    if (!copyUsingSelection()) {
        throw new Error(
            'share/copy-failed'
        );
    }

    return true;
}


async function handleCopy() {
    if (shareInProgress) {
        return;
    }

    clearShareStatus();
    setShareLoading(true);

    try {
        await copyInviteLink();
        await logShare('copy');

        setShareStatus(
            'success',
            'settings_share_app_status_copied'
        );
    } catch (error) {
        console.error(
            'Copy invitation failed:',
            error
        );

        setShareStatus(
            'error',
            'settings_share_app_error_copy'
        );
    } finally {
        setShareLoading(false);
    }
}


async function handleNativeShare() {
    if (shareInProgress) {
        return;
    }

    clearShareStatus();
    setShareLoading(true);

    try {
        if (!navigator.share) {
            await copyInviteLink();
            await logShare('copy');

            setShareStatus(
                'success',
                'settings_share_app_status_fallback'
            );

            return;
        }

        await navigator.share({
            title:
                translateShare(
                    'settings_share_app_share_title'
                ),

            text:
                translateShare(
                    'settings_share_app_share_message'
                ),

            url:
                shareInviteUrl
        });

        await logShare(
            'native_share'
        );

        setShareStatus(
            'success',
            'settings_share_app_status_shared'
        );
    } catch (error) {
        if (
            error?.name ===
            'AbortError'
        ) {
            return;
        }

        console.error(
            'Native share failed:',
            error
        );

        setShareStatus(
            'error',
            'settings_share_app_error_share'
        );
    } finally {
        setShareLoading(false);
    }
}


export function destroyShareApp() {
    shareEventController?.abort();
    shareEventController = null;

    shareAuthUnsubscribe?.();
    shareAuthUnsubscribe = null;

    shareUser = null;
    shareInviteUrl = '';
    shareInProgress = false;

    const root =
        document.querySelector(
            '.share-app-settings'
        );

    root?.removeAttribute(
        'data-ready'
    );
}


export function initShareApp() {
    const root =
        document.querySelector(
            '.share-app-settings'
        );

    const copyButton = getShareElement(
        'share-copy-button'
    );

    const shareButton = getShareElement(
        'share-native-button'
    );

    if (
        !root ||
        !copyButton ||
        !shareButton ||
        root.dataset.ready === 'true'
    ) {
        return;
    }

    root.dataset.ready = 'true';

    shareEventController =
        new AbortController();

    const { signal } =
        shareEventController;

    translateSharePage();
    updateInviteUrl(auth.currentUser);

    copyButton.addEventListener(
        'click',
        handleCopy,
        { signal }
    );

    shareButton.addEventListener(
        'click',
        handleNativeShare,
        { signal }
    );

    shareAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                shareUser = user;
                updateInviteUrl(user);
            }
        );
}


window.initShareApp =
    initShareApp;

window.destroyShareApp =
    destroyShareApp;