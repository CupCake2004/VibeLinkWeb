import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    getApps,
    initializeApp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-app.js';

import {
    createUserWithEmailAndPassword,
    getAuth,
    inMemoryPersistence,
    onAuthStateChanged,
    setPersistence,
    signInWithEmailAndPassword,
    signOut,
    updateProfile
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    deleteDoc,
    doc,
    getFirestore,
    serverTimestamp,
    setDoc
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';


const SECONDARY_APP_NAME =
    'vibelink-secondary-account';

let addAccountPrimaryUser = null;
let addAccountSecondaryApp = null;
let addAccountSecondaryAuth = null;
let addAccountSecondaryDb = null;

let addAccountSubmitting = false;
let addAccountAuthUnsubscribe = null;
let addAccountEventController = null;
let addAccountToastTimer = null;
let addAccountLastFocusedElement = null;


function getAddAccountElement(id) {
    return document.getElementById(id);
}


function translateAddAccount(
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


function translateAddAccountPage() {
    window.LanguageProvider?.translatePage?.();

    document
        .querySelectorAll(
            '.add-account-page [data-i18n-placeholder]'
        )
        .forEach((element) => {
            element.placeholder =
                translateAddAccount(
                    element.dataset
                        .i18nPlaceholder
                );
        });

    document
        .querySelectorAll(
            '.add-account-page [data-i18n-aria-label]'
        )
        .forEach((element) => {
            element.setAttribute(
                'aria-label',
                translateAddAccount(
                    element.dataset
                        .i18nAriaLabel
                )
            );
        });
}


async function getSecondaryFirebase() {
    if (
        addAccountSecondaryAuth &&
        addAccountSecondaryDb
    ) {
        return {
            app:
                addAccountSecondaryApp,

            auth:
                addAccountSecondaryAuth,

            db:
                addAccountSecondaryDb
        };
    }

    addAccountSecondaryApp =
        getApps().find(
            (firebaseApp) =>
                firebaseApp.name ===
                SECONDARY_APP_NAME
        );

    if (!addAccountSecondaryApp) {
        addAccountSecondaryApp =
            initializeApp(
                auth.app.options,
                SECONDARY_APP_NAME
            );
    }

    addAccountSecondaryAuth =
        getAuth(
            addAccountSecondaryApp
        );

    addAccountSecondaryDb =
        getFirestore(
            addAccountSecondaryApp
        );

    await setPersistence(
        addAccountSecondaryAuth,
        inMemoryPersistence
    );

    if (
        addAccountSecondaryAuth
            .currentUser
    ) {
        await signOut(
            addAccountSecondaryAuth
        );
    }

    return {
        app:
            addAccountSecondaryApp,

        auth:
            addAccountSecondaryAuth,

        db:
            addAccountSecondaryDb
    };
}


function setPageStatus(
    translationKey = ''
) {
    const status =
        getAddAccountElement(
            'add-account-page-status'
        );

    if (!status) {
        return;
    }

    if (!translationKey) {
        status.hidden = true;
        status.textContent = '';
        return;
    }

    status.hidden = false;
    status.textContent =
        translateAddAccount(
            translationKey
        );
}


function setFormStatus(
    state,
    translationKey
) {
    const container =
        getAddAccountElement(
            'add-account-form-status'
        );

    const text =
        getAddAccountElement(
            'add-account-form-status-text'
        );

    if (!container || !text) {
        return;
    }

    const icon =
        container.querySelector('i');

    container.hidden = false;
    container.dataset.state =
        state;

    text.textContent =
        translateAddAccount(
            translationKey
        );

    if (icon) {
        icon.className =
            state === 'error'
                ? 'fa-solid fa-circle-exclamation'
                : 'fa-solid fa-circle-info';
    }
}


function clearFormStatus() {
    const container =
        getAddAccountElement(
            'add-account-form-status'
        );

    if (!container) {
        return;
    }

    container.hidden = true;
    container.removeAttribute(
        'data-state'
    );
}


function hideToast() {
    const toast =
        getAddAccountElement(
            'add-account-toast'
        );

    if (addAccountToastTimer) {
        window.clearTimeout(
            addAccountToastTimer
        );

        addAccountToastTimer = null;
    }

    if (toast) {
        toast.hidden = true;
    }
}


function showToast(
    titleKey,
    descriptionKey
) {
    const toast =
        getAddAccountElement(
            'add-account-toast'
        );

    const title =
        getAddAccountElement(
            'add-account-toast-title'
        );

    const description =
        getAddAccountElement(
            'add-account-toast-description'
        );

    if (
        !toast ||
        !title ||
        !description
    ) {
        return;
    }

    hideToast();

    title.textContent =
        translateAddAccount(titleKey);

    description.textContent =
        translateAddAccount(
            descriptionKey
        );

    toast.hidden = false;

    addAccountToastTimer =
        window.setTimeout(
            hideToast,
            6500
        );
}


function setSubmittingState(
    form,
    isSubmitting
) {
    addAccountSubmitting =
        isSubmitting;

    document
        .querySelectorAll(
            '.add-account-form input'
        )
        .forEach((input) => {
            input.disabled =
                isSubmitting;
        });

    document
        .querySelectorAll(
            '[data-close-add-account]'
        )
        .forEach((button) => {
            button.disabled =
                isSubmitting;
        });

    const submitButton =
        form?.querySelector(
            '.add-account-submit'
        );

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
}


function updateActionAvailability() {
    const buttons =
        document.querySelectorAll(
            '.add-account-option'
        );

    buttons.forEach((button) => {
        button.disabled =
            !addAccountPrimaryUser;
    });

    setPageStatus(
        addAccountPrimaryUser
            ? ''
            : 'settings_add_account_sign_in_required'
    );
}


function getModalTitleKey(mode) {
    return mode === 'create'
        ? 'settings_add_account_create_modal_title'
        : 'settings_add_account_existing_modal_title';
}


function openAddAccountModal(mode) {
    if (!addAccountPrimaryUser) {
        setPageStatus(
            'settings_add_account_sign_in_required'
        );

        return;
    }

    const modal =
        getAddAccountElement(
            'add-account-modal'
        );

    const title =
        getAddAccountElement(
            'add-account-dialog-title'
        );

    const dialogIcon =
        getAddAccountElement(
            'add-account-dialog-icon'
        );

    if (
        !modal ||
        !title ||
        !dialogIcon
    ) {
        return;
    }

    addAccountLastFocusedElement =
        document.activeElement;

    clearFormStatus();

    document
        .querySelectorAll(
            '[data-account-form]'
        )
        .forEach((form) => {
            form.hidden =
                form.dataset.accountForm !==
                mode;

            form.reset();
        });

    title.textContent =
        translateAddAccount(
            getModalTitleKey(mode)
        );

    dialogIcon.className =
        mode === 'create'
            ? 'fa-solid fa-user-plus'
            : 'fa-solid fa-right-to-bracket';

    modal.dataset.mode = mode;
    modal.hidden = false;

    document.body.classList.add(
        'add-account-modal-open'
    );

    window.setTimeout(() => {
        modal
            .querySelector(
                `[data-account-form="${mode}"] input`
            )
            ?.focus();
    }, 0);
}


function closeAddAccountModal() {
    if (addAccountSubmitting) {
        return;
    }

    const modal =
        getAddAccountElement(
            'add-account-modal'
        );

    if (!modal) {
        return;
    }

    modal.hidden = true;
    modal.removeAttribute(
        'data-mode'
    );

    document.body.classList.remove(
        'add-account-modal-open'
    );

    clearFormStatus();

    addAccountLastFocusedElement
        ?.focus?.();

    addAccountLastFocusedElement =
        null;
}


function getAccountRecord(
    user,
    source
) {
    return {
        uid:
            user.uid,

        email:
            user.email ||
            null,

        displayName:
            user.displayName ||
            null,

        photoURL:
            user.photoURL ||
            null,

        source,

        status:
            'active',

        linkedAt:
            serverTimestamp()
    };
}


async function saveAccountRelationship(
    primaryUser,
    secondaryUser,
    source,
    secondaryDb
) {
    const primaryReference =
        doc(
            db,
            'users',
            primaryUser.uid,
            'linked_accounts',
            secondaryUser.uid
        );

    const secondaryReference =
        doc(
            secondaryDb,
            'users',
            secondaryUser.uid,
            'linked_accounts',
            primaryUser.uid
        );

    await setDoc(
        primaryReference,
        getAccountRecord(
            secondaryUser,
            source
        ),
        {
            merge: true
        }
    );

    try {
        await setDoc(
            secondaryReference,
            getAccountRecord(
                primaryUser,
                source
            ),
            {
                merge: true
            }
        );
    } catch (error) {
        try {
            await deleteDoc(
                primaryReference
            );
        } catch (
            cleanupError
        ) {
            console.error(
                'Account relationship cleanup failed:',
                cleanupError
            );
        }

        throw error;
    }
}


function getAccountErrorKey(error) {
    const code =
        String(
            error?.code ||
            error?.message ||
            ''
        ).toLowerCase();

    if (
        code.includes(
            'email-already-in-use'
        )
    ) {
        return 'settings_add_account_error_email_used';
    }

    if (
        code.includes(
            'invalid-email'
        )
    ) {
        return 'settings_add_account_error_invalid_email';
    }

    if (
        code.includes(
            'weak-password'
        )
    ) {
        return 'settings_add_account_error_weak_password';
    }

    if (
        code.includes(
            'invalid-credential'
        ) ||
        code.includes(
            'wrong-password'
        ) ||
        code.includes(
            'user-not-found'
        )
    ) {
        return 'settings_add_account_error_credentials';
    }

    if (
        code.includes(
            'too-many-requests'
        )
    ) {
        return 'settings_add_account_error_too_many';
    }

    if (
        code.includes(
            'network-request-failed'
        ) ||
        code.includes(
            'unavailable'
        )
    ) {
        return 'settings_add_account_error_connection';
    }

    if (
        code.includes(
            'permission-denied'
        )
    ) {
        return 'settings_add_account_error_permission';
    }

    if (
        code.includes(
            'same-account'
        )
    ) {
        return 'settings_add_account_error_same_account';
    }

    return 'settings_add_account_error_generic';
}


async function handleExistingAccount(
    form
) {
    const email =
        getAddAccountElement(
            'add-existing-email'
        )
            .value
            .trim()
            .toLowerCase();

    const password =
        getAddAccountElement(
            'add-existing-password'
        ).value;

    const primaryUser =
        addAccountPrimaryUser;

    const secondaryFirebase =
        await getSecondaryFirebase();

    const credential =
        await signInWithEmailAndPassword(
            secondaryFirebase.auth,
            email,
            password
        );

    if (
        credential.user.uid ===
        primaryUser.uid
    ) {
        throw new Error(
            'add-account/same-account'
        );
    }

    await saveAccountRelationship(
        primaryUser,
        credential.user,
        'add_existing',
        secondaryFirebase.db
    );

    form.reset();
    closeAddAccountModal();

    showToast(
        'settings_add_account_success_title',
        'settings_add_account_success_existing'
    );
}


function validateCreateForm() {
    const name =
        getAddAccountElement(
            'create-account-name'
        );

    const password =
        getAddAccountElement(
            'create-account-password'
        );

    const confirmation =
        getAddAccountElement(
            'create-account-confirm'
        );

    const validName =
        name.value.trim().length >=
        2;

    name.setCustomValidity(
        validName
            ? ''
            : translateAddAccount(
                'settings_add_account_error_name'
            )
    );

    name.toggleAttribute(
        'aria-invalid',
        !validName
    );

    const passwordsMatch =
        password.value ===
        confirmation.value;

    confirmation.setCustomValidity(
        passwordsMatch
            ? ''
            : translateAddAccount(
                'settings_add_account_error_password_match'
            )
    );

    confirmation.toggleAttribute(
        'aria-invalid',
        !passwordsMatch
    );

    return (
        validName &&
        passwordsMatch
    );
}


async function handleCreateAccount(
    form
) {
    if (!validateCreateForm()) {
        form.reportValidity();
        return;
    }

    const displayName =
        getAddAccountElement(
            'create-account-name'
        )
            .value
            .trim();

    const email =
        getAddAccountElement(
            'create-account-email'
        )
            .value
            .trim()
            .toLowerCase();

    const password =
        getAddAccountElement(
            'create-account-password'
        ).value;

    const primaryUser =
        addAccountPrimaryUser;

    const secondaryFirebase =
        await getSecondaryFirebase();

    const credential =
        await createUserWithEmailAndPassword(
            secondaryFirebase.auth,
            email,
            password
        );

    await updateProfile(
        credential.user,
        {
            displayName
        }
    );

    await credential.user.reload();

    const refreshedUser =
        secondaryFirebase.auth
            .currentUser;

    await saveAccountRelationship(
        primaryUser,
        refreshedUser,
        'create_new',
        secondaryFirebase.db
    );

    form.reset();
    closeAddAccountModal();

    showToast(
        'settings_add_account_success_title',
        'settings_add_account_success_created'
    );
}


async function handleFormSubmit(
    event
) {
    event.preventDefault();

    if (addAccountSubmitting) {
        return;
    }

    if (!addAccountPrimaryUser) {
        setFormStatus(
            'error',
            'settings_add_account_sign_in_required'
        );

        return;
    }

    const form =
        event.currentTarget;

    if (!form.checkValidity()) {
        form.reportValidity();
        return;
    }

    clearFormStatus();
    setSubmittingState(
        form,
        true
    );

    try {
        if (
            form.dataset.accountForm ===
            'create'
        ) {
            await handleCreateAccount(
                form
            );
        } else {
            await handleExistingAccount(
                form
            );
        }
    } catch (error) {
        console.error(
            'Add account failed:',
            error
        );

        setFormStatus(
            'error',
            getAccountErrorKey(error)
        );
    } finally {
        try {
            if (
                addAccountSecondaryAuth
                    ?.currentUser
            ) {
                await signOut(
                    addAccountSecondaryAuth
                );
            }
        } catch (signOutError) {
            console.error(
                'Secondary account sign-out failed:',
                signOutError
            );
        }

        setSubmittingState(
            form,
            false
        );
    }
}


function handleAddAccountClick(
    event
) {
    const option =
        event.target.closest(
            '[data-account-mode]'
        );

    if (option) {
        openAddAccountModal(
            option.dataset.accountMode
        );

        return;
    }

    if (
        event.target.closest(
            '[data-close-add-account]'
        )
    ) {
        closeAddAccountModal();
    }
}


function handleAddAccountKeydown(
    event
) {
    if (
        event.key ===
        'Escape'
    ) {
        closeAddAccountModal();
    }
}


function clearFieldValidation(
    event
) {
    const field =
        event.target;

    if (
        field.matches(
            '.add-account-field input'
        )
    ) {
        field.setCustomValidity('');
        field.removeAttribute(
            'aria-invalid'
        );
    }
}


export function destroyAddAccount() {
    addAccountEventController
        ?.abort();

    addAccountEventController =
        null;

    addAccountAuthUnsubscribe?.();
    addAccountAuthUnsubscribe =
        null;

    if (addAccountToastTimer) {
        window.clearTimeout(
            addAccountToastTimer
        );

        addAccountToastTimer =
            null;
    }

    addAccountPrimaryUser = null;
    addAccountSubmitting = false;

    document.body.classList.remove(
        'add-account-modal-open'
    );

    const root =
        document.querySelector(
            '.add-account-page'
        );

    root?.removeAttribute(
        'data-ready'
    );
}


export function initAddAccount() {
    const root =
        document.querySelector(
            '.add-account-page'
        );

    if (
        !root ||
        root.dataset.ready ===
            'true'
    ) {
        return;
    }

    root.dataset.ready =
        'true';

    addAccountEventController =
        new AbortController();

    const { signal } =
        addAccountEventController;

    translateAddAccountPage();
    updateActionAvailability();

    root.addEventListener(
        'click',
        handleAddAccountClick,
        { signal }
    );

    root.addEventListener(
        'input',
        clearFieldValidation,
        { signal }
    );

    root.addEventListener(
        'keydown',
        handleAddAccountKeydown,
        { signal }
    );

    document
        .querySelectorAll(
            '.add-account-form'
        )
        .forEach((form) => {
            form.addEventListener(
                'submit',
                handleFormSubmit,
                { signal }
            );
        });

    getAddAccountElement(
        'add-account-toast-close'
    )?.addEventListener(
        'click',
        hideToast,
        { signal }
    );

    addAccountAuthUnsubscribe =
        onAuthStateChanged(
            auth,
            (user) => {
                addAccountPrimaryUser =
                    user;

                updateActionAvailability();

                if (
                    !user &&
                    !getAddAccountElement(
                        'add-account-modal'
                    )?.hidden
                ) {
                    addAccountSubmitting =
                        false;

                    closeAddAccountModal();
                }
            }
        );
}


window.initAddAccount =
    initAddAccount;

window.destroyAddAccount =
    destroyAddAccount;