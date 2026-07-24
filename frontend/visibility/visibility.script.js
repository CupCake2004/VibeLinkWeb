// frontend/visibility/visibility.script.js

import {
    auth
} from '../login/firebase-config.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';

import {
    createVisibilityPolicy,
    ensureVisibilityPolicy,
    saveVisibilityPolicy
} from './visibility.service.js';


const VisibilityPage = {
    root: null,
    backButton: null,
    toggle: null,
    mainCard: null,
    mainIcon: null,
    stateLabel: null,
    policyCards: [],
    feedback: null,
    feedbackMessage: null,
    retryButton: null,
    toast: null,
    toastIcon: null,
    toastTitle: null,
    toastMessage: null,
    toastClose: null,
    announcer: null,

    currentUser: null,
    currentPolicy: null,

    eventController: null,
    authUnsubscribe: null,
    toastTimer: null,

    requestRevision: 0,
    isSaving: false,


    getCopy(key) {
        const translation =
            window.LanguageProvider
                ?.getText?.(key);

        if (
            translation &&
            translation !== key
        ) {
            return translation;
        }

        const fallback =
            this.root
                ?.querySelector(
                    `[data-visibility-copy="${key}"]`
                )
                ?.textContent
                ?.trim();

        return fallback || key;
    },


    translatePage() {
        window.LanguageProvider
            ?.translatePage?.();

        this.root
            ?.querySelectorAll(
                '[data-i18n-aria-label]'
            )
            .forEach((element) => {
                const key =
                    element.dataset
                        .i18nAriaLabel;

                const translation =
                    this.getCopy(key);

                if (
                    translation &&
                    translation !== key
                ) {
                    element.setAttribute(
                        'aria-label',
                        translation
                    );
                }
            });
    },


    goBack() {
        if (
            typeof window.switchTab ===
            'function'
        ) {
            window.switchTab(
                null,
                'edit-profile'
            );

            return;
        }

        if (
            typeof window
                .loadSettingsModule ===
                'function'
        ) {
            window.loadSettingsModule(
                'edit-profile',
                'tab'
            );
        }
    },


    setBusy(isBusy) {
        this.root?.setAttribute(
            'aria-busy',
            String(isBusy)
        );

        if (this.toggle) {
            this.toggle.disabled =
                isBusy ||
                !this.currentUser;
        }
    },


    setSaving(isSaving) {
        this.isSaving =
            isSaving;

        this.root?.classList.toggle(
            'is-saving',
            isSaving
        );

        this.setBusy(isSaving);
    },


    setStateCopy(
        element,
        key
    ) {
        if (!element) {
            return;
        }

        element.textContent =
            this.getCopy(key);

        element.dataset.i18n =
            key;
    },


    renderPolicy(policy) {
        const normalizedPolicy =
            policy ||
            createVisibilityPolicy(
                false,
                {
                    uid:
                        this.currentUser
                            ?.uid || ''
                }
            );

        const restricted =
            normalizedPolicy.isPrivate ===
            true;

        this.currentPolicy =
            normalizedPolicy;

        if (this.toggle) {
            this.toggle.checked =
                restricted;

            this.toggle.setAttribute(
                'aria-checked',
                String(restricted)
            );
        }

        if (this.mainCard) {
            this.mainCard.dataset.mode =
                restricted
                    ? 'restricted'
                    : 'public';
        }

        if (this.stateLabel) {
            this.stateLabel.dataset.state =
                restricted
                    ? 'restricted'
                    : 'public';

            this.setStateCopy(
                this.stateLabel,
                restricted
                    ? 'visibility_state_restricted'
                    : 'visibility_state_public'
            );
        }

        if (this.mainIcon) {
            const icon =
                this.mainIcon.querySelector(
                    'i'
                );

            if (icon) {
                icon.className =
                    restricted
                        ? 'fa-solid fa-lock'
                        : 'fa-solid fa-user-shield';
            }
        }

        this.policyCards.forEach(
            (card) => {
                card.dataset.active =
                    String(restricted);

                const state =
                    card.querySelector(
                        '[data-visibility-policy-state]'
                    );

                this.setStateCopy(
                    state,
                    restricted
                        ? 'visibility_status_active'
                        : 'visibility_status_inactive'
                );
            }
        );
    },


    showFeedback(copyKey) {
        if (
            !this.feedback ||
            !this.feedbackMessage
        ) {
            return;
        }

        this.feedbackMessage.textContent =
            this.getCopy(copyKey);

        this.feedbackMessage.dataset.i18n =
            copyKey;

        this.feedback.hidden =
            false;
    },


    hideFeedback() {
        if (this.feedback) {
            this.feedback.hidden =
                true;
        }
    },


    hideToast() {
        if (!this.toast) {
            return;
        }

        window.clearTimeout(
            this.toastTimer
        );

        this.toastTimer =
            null;

        this.toast.classList.remove(
            'is-visible'
        );

        this.toast.setAttribute(
            'aria-hidden',
            'true'
        );
    },


    showToast(
        type,
        titleKey,
        messageKey
    ) {
        if (
            !this.toast ||
            !this.toastTitle ||
            !this.toastMessage
        ) {
            return;
        }

        window.clearTimeout(
            this.toastTimer
        );

        this.toast.dataset.type =
            type;

        this.toastTitle.textContent =
            this.getCopy(titleKey);

        this.toastMessage.textContent =
            this.getCopy(messageKey);

        if (this.toastIcon) {
            const icon =
                this.toastIcon.querySelector(
                    'i'
                );

            if (icon) {
                icon.className =
                    type === 'error'
                        ? 'fa-solid fa-triangle-exclamation'
                        : 'fa-solid fa-circle-check';
            }
        }

        this.toast.classList.add(
            'is-visible'
        );

        this.toast.setAttribute(
            'aria-hidden',
            'false'
        );

        if (this.announcer) {
            this.announcer.textContent =
                `${this.toastTitle.textContent}. ${this.toastMessage.textContent}`;
        }

        this.toastTimer =
            window.setTimeout(
                () => {
                    this.hideToast();
                },
                4200
            );
    },


    async loadPolicy() {
        const user =
            this.currentUser;

        if (!user) {
            this.setBusy(false);

            this.showFeedback(
                'visibility_error_auth'
            );

            return;
        }

        const revision =
            ++this.requestRevision;

        this.hideFeedback();
        this.setBusy(true);

        if (this.mainCard) {
            this.mainCard.dataset.mode =
                'loading';
        }

        if (this.stateLabel) {
            this.stateLabel.dataset.state =
                'loading';

            this.setStateCopy(
                this.stateLabel,
                'visibility_state_loading'
            );
        }

        try {
            const policy =
                await ensureVisibilityPolicy(
                    user.uid
                );

            if (
                revision !==
                    this.requestRevision ||
                this.currentUser?.uid !==
                    user.uid
            ) {
                return;
            }

            this.renderPolicy(policy);
            this.setBusy(false);
        } catch (error) {
            console.error(
                'Visibility preference load failed:',
                error
            );

            if (
                revision !==
                this.requestRevision
            ) {
                return;
            }

            this.renderPolicy(
                createVisibilityPolicy(
                    false,
                    {
                        uid:
                            user.uid
                    }
                )
            );

            this.setBusy(false);

            this.showFeedback(
                'visibility_error_load'
            );
        }
    },


    async handleToggle(
        nextValue
    ) {
        if (
            this.isSaving ||
            !this.currentUser
        ) {
            this.renderPolicy(
                this.currentPolicy
            );

            return;
        }

        const user =
            this.currentUser;

        const previousPolicy =
            this.currentPolicy ||
            createVisibilityPolicy(
                false,
                {
                    uid:
                        user.uid
                }
            );

        const optimisticPolicy =
            createVisibilityPolicy(
                nextValue,
                {
                    uid:
                        user.uid,

                    createdAt:
                        previousPolicy
                            .createdAt
                }
            );

        const revision =
            ++this.requestRevision;

        this.hideFeedback();

        this.renderPolicy(
            optimisticPolicy
        );

        this.setSaving(true);

        try {
            const savedPolicy =
                await saveVisibilityPolicy(
                    user.uid,
                    nextValue
                );

            if (
                revision !==
                    this.requestRevision ||
                this.currentUser?.uid !==
                    user.uid
            ) {
                return;
            }

            this.renderPolicy(
                savedPolicy
            );

            window.dispatchEvent(
                new CustomEvent(
                    'vibelink:visibility-changed',
                    {
                        detail: {
                            uid:
                                user.uid,

                            policy:
                                savedPolicy
                        }
                    }
                )
            );

            this.showToast(
                'success',
                'visibility_toast_saved_title',
                nextValue
                    ? 'visibility_toast_restricted'
                    : 'visibility_toast_public'
            );
        } catch (error) {
            console.error(
                'Visibility preference save failed:',
                error
            );

            if (
                revision !==
                this.requestRevision
            ) {
                return;
            }

            this.renderPolicy(
                previousPolicy
            );

            this.showFeedback(
                'visibility_error_save'
            );

            this.showToast(
                'error',
                'visibility_toast_error_title',
                'visibility_error_save'
            );
        } finally {
            if (
                revision ===
                this.requestRevision
            ) {
                this.setSaving(false);
            }
        }
    },


    init() {
        const root =
            document.querySelector(
                '.visibility-settings'
            );

        if (!root) {
            return;
        }

        this.destroy();

        const backButton =
            root.querySelector(
                '#visibility-back-button'
            );

        const toggle =
            root.querySelector(
                '#private-account-toggle'
            );

        const mainCard =
            root.querySelector(
                '#visibility-main-card'
            );

        const mainIcon =
            root.querySelector(
                '#visibility-main-icon'
            );

        const stateLabel =
            root.querySelector(
                '#visibility-state-label'
            );

        const feedback =
            root.querySelector(
                '#visibility-feedback'
            );

        const feedbackMessage =
            root.querySelector(
                '#visibility-feedback-message'
            );

        const retryButton =
            root.querySelector(
                '#visibility-retry-button'
            );

        const toast =
            root.querySelector(
                '#visibility-toast'
            );

        const toastIcon =
            toast?.querySelector(
                '.visibility-toast__icon'
            );

        const toastTitle =
            root.querySelector(
                '#visibility-toast-title'
            );

        const toastMessage =
            root.querySelector(
                '#visibility-toast-message'
            );

        const toastClose =
            root.querySelector(
                '#visibility-toast-close'
            );

        const announcer =
            root.querySelector(
                '#visibility-announcer'
            );

        if (
            !backButton ||
            !toggle ||
            !mainCard ||
            !mainIcon ||
            !stateLabel ||
            !feedback ||
            !feedbackMessage ||
            !retryButton ||
            !toast ||
            !toastIcon ||
            !toastTitle ||
            !toastMessage ||
            !toastClose ||
            !announcer
        ) {
            console.error(
                'Visibility page structure is incomplete.'
            );

            return;
        }

        this.root =
            root;

        this.backButton =
            backButton;

        this.toggle =
            toggle;

        this.mainCard =
            mainCard;

        this.mainIcon =
            mainIcon;

        this.stateLabel =
            stateLabel;

        this.policyCards =
            Array.from(
                root.querySelectorAll(
                    '[data-visibility-policy]'
                )
            );

        this.feedback =
            feedback;

        this.feedbackMessage =
            feedbackMessage;

        this.retryButton =
            retryButton;

        this.toast =
            toast;

        this.toastIcon =
            toastIcon;

        this.toastTitle =
            toastTitle;

        this.toastMessage =
            toastMessage;

        this.toastClose =
            toastClose;

        this.announcer =
            announcer;

        this.eventController =
            new AbortController();

        const { signal } =
            this.eventController;

        this.translatePage();

        backButton.addEventListener(
            'click',
            () => {
                this.goBack();
            },
            {
                signal
            }
        );

        toggle.addEventListener(
            'change',
            () => {
                this.handleToggle(
                    toggle.checked
                );
            },
            {
                signal
            }
        );

        retryButton.addEventListener(
            'click',
            () => {
                this.loadPolicy();
            },
            {
                signal
            }
        );

        toastClose.addEventListener(
            'click',
            () => {
                this.hideToast();
            },
            {
                signal
            }
        );

        this.setBusy(true);

        this.authUnsubscribe =
            onAuthStateChanged(
                auth,
                (user) => {
                    this.requestRevision +=
                        1;

                    this.currentUser =
                        user;

                    if (!user) {
                        this.currentPolicy =
                            null;

                        this.renderPolicy(
                            createVisibilityPolicy(
                                false
                            )
                        );

                        this.setBusy(false);

                        this.showFeedback(
                            'visibility_error_auth'
                        );

                        return;
                    }

                    this.loadPolicy();
                }
            );
    },


    destroy() {
        this.requestRevision +=
            1;

        this.eventController
            ?.abort();

        this.eventController =
            null;

        this.authUnsubscribe
            ?.();

        this.authUnsubscribe =
            null;

        window.clearTimeout(
            this.toastTimer
        );

        this.toastTimer =
            null;

        this.root = null;
        this.backButton = null;
        this.toggle = null;
        this.mainCard = null;
        this.mainIcon = null;
        this.stateLabel = null;
        this.policyCards = [];
        this.feedback = null;
        this.feedbackMessage = null;
        this.retryButton = null;
        this.toast = null;
        this.toastIcon = null;
        this.toastTitle = null;
        this.toastMessage = null;
        this.toastClose = null;
        this.announcer = null;

        this.currentUser = null;
        this.currentPolicy = null;
        this.isSaving = false;
    }
};


export function initVisibility() {
    VisibilityPage.init();
}


export function destroyVisibility() {
    VisibilityPage.destroy();
}


export function returnToEditProfile() {
    VisibilityPage.goBack();
}


window.initVisibility =
    initVisibility;

window.destroyVisibility =
    destroyVisibility;

window.returnToEditProfile =
    returnToEditProfile;