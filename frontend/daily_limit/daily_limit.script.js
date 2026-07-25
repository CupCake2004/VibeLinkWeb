import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    doc,
    getDoc,
    setDoc,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const TIME_MANAGEMENT_TARGET =
    'time_management';

const DAILY_LIMIT_STORAGE_PREFIX =
    'vibelink_daily_limit_';

const LEGACY_DAILY_LIMIT_STORAGE_KEY =
    'dailyLimit';

const LIMIT_OPTIONS =
    Object.freeze([
        15,
        30,
        45,
        60,
        90,
        120,
        180,
        0
    ]);


function isValidLimit(value) {
    return LIMIT_OPTIONS.includes(
        Number(value)
    );
}


function readStorageLimit(key) {
    const rawValue =
        localStorage.getItem(
            key
        );

    if (rawValue === null) {
        return null;
    }

    const value =
        Number(rawValue);

    return isValidLimit(value)
        ? value
        : null;
}


function getLocalLimitKey(uid) {
    return uid
        ? `${DAILY_LIMIT_STORAGE_PREFIX}${uid}`
        : LEGACY_DAILY_LIMIT_STORAGE_KEY;
}


function readLocalLimit(uid = null) {
    try {
        if (uid) {
            const scopedValue =
                readStorageLimit(
                    getLocalLimitKey(uid)
                );

            if (scopedValue !== null) {
                return scopedValue;
            }
        }

        const legacyValue =
            readStorageLimit(
                LEGACY_DAILY_LIMIT_STORAGE_KEY
            );

        if (legacyValue === null) {
            return 0;
        }

        if (uid) {
            saveLocalLimit(
                legacyValue,
                uid
            );
        }

        return legacyValue;
    } catch (error) {
        console.error(
            'Daily limit local read failed:',
            error
        );

        return 0;
    }
}


function saveLocalLimit(
    minutes,
    uid = null
) {
    try {
        localStorage.setItem(
            getLocalLimitKey(uid),
            String(minutes)
        );

        return true;
    } catch (error) {
        console.error(
            'Daily limit local save failed:',
            error
        );

        return false;
    }
}


const DailyLimitPage = {
    root: null,
    list: null,
    backButton: null,
    feedback: null,

    currentUser: null,
    selectedLimit: 0,

    eventController: null,
    authUnsubscribe: null,

    isSaving: false,
    syncRevision: 0,


    getTranslation(
        key,
        replacements = {}
    ) {
        let value =
            window.LanguageProvider
                ?.getText?.(key) ||
            key;

        Object.entries(
            replacements
        ).forEach(
            ([name, replacement]) => {
                value =
                    value.replaceAll(
                        `{${name}}`,
                        String(replacement)
                    );
            }
        );

        return value;
    },


    getLocale() {
        const language =
            localStorage.getItem(
                'appLang'
            ) || 'en';

        return language === 'ro'
            ? 'ro-RO'
            : 'en-US';
    },


    formatLimit(minutes) {
        const totalMinutes =
            Math.max(
                0,
                Number(minutes) || 0
            );

        if (totalMinutes === 0) {
            return this.getTranslation(
                'status_off'
            );
        }

        if (totalMinutes < 60) {
            return new Intl.NumberFormat(
                this.getLocale(),
                {
                    style: 'unit',
                    unit: 'minute',
                    unitDisplay: 'long'
                }
            ).format(totalMinutes);
        }

        const hours =
            Math.floor(
                totalMinutes / 60
            );

        const remainingMinutes =
            totalMinutes % 60;

        const hourText =
            new Intl.NumberFormat(
                this.getLocale(),
                {
                    style: 'unit',
                    unit: 'hour',
                    unitDisplay: 'long'
                }
            ).format(hours);

        if (remainingMinutes === 0) {
            return hourText;
        }

        const minuteText =
            new Intl.NumberFormat(
                this.getLocale(),
                {
                    style: 'unit',
                    unit: 'minute',
                    unitDisplay: 'long'
                }
            ).format(
                remainingMinutes
            );

        return `${hourText} ${minuteText}`;
    },


    translatePage() {
        window.LanguageProvider
            ?.translatePage?.();

        this.root
            ?.querySelectorAll(
                '[data-i18n-aria-label]'
            )
            .forEach((element) => {
                element.setAttribute(
                    'aria-label',
                    this.getTranslation(
                        element.dataset
                            .i18nAriaLabel
                    )
                );
            });
    },


    createLimitOption(minutes) {
        const selected =
            minutes ===
            this.selectedLimit;

        const disabledOption =
            minutes === 0;

        const option =
            document.createElement(
                'button'
            );

        option.type = 'button';

        option.className =
            'daily-limit-option';

        option.dataset.limitMinutes =
            String(minutes);

        option.setAttribute(
            'role',
            'radio'
        );

        option.setAttribute(
            'aria-checked',
            String(selected)
        );

        option.classList.toggle(
            'is-selected',
            selected
        );

        option.classList.toggle(
            'is-disable-option',
            disabledOption
        );

        option.disabled =
            this.isSaving;


        const icon =
            document.createElement(
                'span'
            );

        icon.className =
            'daily-limit-option__icon';

        icon.setAttribute(
            'aria-hidden',
            'true'
        );

        const iconElement =
            document.createElement(
                'i'
            );

        iconElement.className =
            disabledOption
                ? 'fa-solid fa-ban'
                : 'fa-solid fa-hourglass-half';

        icon.appendChild(
            iconElement
        );


        const label =
            document.createElement(
                'span'
            );

        label.className =
            'daily-limit-option__label';

        label.textContent =
            this.formatLimit(
                minutes
            );


        const selection =
            document.createElement(
                'span'
            );

        selection.className =
            'daily-limit-option__selection';

        selection.setAttribute(
            'aria-hidden',
            'true'
        );


        const check =
            document.createElement(
                'i'
            );

        check.className =
            'fa-solid fa-check';

        selection.appendChild(
            check
        );


        option.append(
            icon,
            label,
            selection
        );

        return option;
    },


    renderList() {
        if (!this.list) {
            return;
        }

        const fragment =
            document.createDocumentFragment();

        LIMIT_OPTIONS.forEach(
            (minutes) => {
                fragment.appendChild(
                    this.createLimitOption(
                        minutes
                    )
                );
            }
        );

        this.list.replaceChildren(
            fragment
        );
    },


    setSaving(isSaving) {
        this.isSaving =
            isSaving;

        this.root?.setAttribute(
            'aria-busy',
            String(isSaving)
        );

        this.list
            ?.querySelectorAll(
                '.daily-limit-option'
            )
            .forEach((option) => {
                option.disabled =
                    isSaving;
            });
    },


    hideFeedback() {
        if (this.feedback) {
            this.feedback.hidden =
                true;
        }
    },


    showSaveError() {
        if (!this.feedback) {
            return;
        }

        const text =
            this.feedback.querySelector(
                'span'
            );

        if (text) {
            text.textContent =
                this.getTranslation(
                    'limit_save_error'
                );
        }

        this.feedback.hidden =
            false;
    },


    goBack() {
        if (
            typeof window
                .closeSettingsSubpage !==
            'function'
        ) {
            console.error(
                'Settings subpage navigation is unavailable.'
            );

            return;
        }

        window.closeSettingsSubpage(
            TIME_MANAGEMENT_TARGET
        );
    },


    getTodaySeconds() {
        const data =
            window.TimeTracker
                ?.getCurrentWeekData?.();

        return Math.max(
            0,
            Number(data?.today) || 0
        );
    },


    dispatchLimitEvents(minutes) {
        const enabled =
            minutes > 0;

        const todaySeconds =
            this.getTodaySeconds();

        const limitSeconds =
            minutes * 60;

        const alreadyExceeded =
            enabled &&
            todaySeconds >=
                limitSeconds;

        const detail = {
            enabled,
            minutes,
            limitSeconds,
            todaySeconds,
            alreadyExceeded,
            formattedLimit:
                this.formatLimit(
                    minutes
                )
        };

        window.dispatchEvent(
            new CustomEvent(
                'vibelink:daily-limit-changed',
                {
                    detail
                }
            )
        );

        /*
         * Evenimentul este pregătit pentru sistemul
         * global de notificări.
         *
         * Dacă sunt deja 48 de minute înregistrate și
         * limita selectată este 45 de minute, evenimentul
         * este emis imediat.
         */

        if (alreadyExceeded) {
            window.dispatchEvent(
                new CustomEvent(
                    'vibelink:daily-limit-exceeded',
                    {
                        detail
                    }
                )
            );
        }
    },


    async persistLimit(
        minutes,
        user
    ) {
        if (!user) {
            return;
        }

        await setDoc(
            doc(
                db,
                'user_settings',
                user.uid
            ),
            {
                dailyLimitEnabled:
                    minutes > 0,

                dailyLimitMinutes:
                    minutes,

                dailyLimitUpdatedAt:
                    serverTimestamp()
            },
            {
                merge: true
            }
        );
    },


    async selectLimit(minutes) {
        const numericLimit =
            Number(minutes);

        if (
            this.isSaving ||
            !isValidLimit(
                numericLimit
            )
        ) {
            return;
        }

        const previousLimit =
            this.selectedLimit;

        this.hideFeedback();

        this.selectedLimit =
            numericLimit;

        this.renderList();
        this.setSaving(true);

        if (
            !saveLocalLimit(
                numericLimit,
                this.currentUser?.uid ||
                    auth.currentUser?.uid
            )
        ) {
            this.selectedLimit =
                previousLimit;

            this.setSaving(false);
            this.renderList();
            this.showSaveError();

            return;
        }

        try {
            const user =
                this.currentUser ||
                auth.currentUser;

            await this.persistLimit(
                numericLimit,
                user
            );

            this.setSaving(false);
            this.renderList();

            this.dispatchLimitEvents(
                numericLimit
            );
        } catch (error) {
            console.error(
                'Daily limit save failed:',
                error
            );

            this.selectedLimit =
                previousLimit;

            saveLocalLimit(
                previousLimit,
                this.currentUser?.uid ||
                    auth.currentUser?.uid
            );

            this.setSaving(false);
            this.renderList();
            this.showSaveError();
        }
    },


    async readCloudLimit(user) {
        const [
            settingsSnapshot,
            legacySnapshot
        ] = await Promise.all([
            getDoc(
                doc(
                    db,
                    'user_settings',
                    user.uid
                )
            ),

            getDoc(
                doc(
                    db,
                    'user_time',
                    user.uid
                )
            )
        ]);

        const settingsData =
            settingsSnapshot.exists()
                ? settingsSnapshot.data()
                : {};

        const hasNewStructure =
            typeof settingsData
                .dailyLimitEnabled ===
                'boolean' ||
            Number.isFinite(
                Number(
                    settingsData
                        .dailyLimitMinutes
                )
            );

        if (hasNewStructure) {
            const enabled =
                Boolean(
                    settingsData
                        .dailyLimitEnabled
                );

            const minutes =
                Number(
                    settingsData
                        .dailyLimitMinutes
                ) || 0;

            return {
                minutes:
                    enabled &&
                    isValidLimit(minutes)
                        ? minutes
                        : 0,

                requiresMigration:
                    false
            };
        }

        const legacyData =
            legacySnapshot.exists()
                ? legacySnapshot.data()
                : {};

        const legacyLimit =
            Number(
                legacyData.dailyLimit
            );

        if (
            isValidLimit(
                legacyLimit
            )
        ) {
            return {
                minutes:
                    legacyLimit,

                requiresMigration:
                    true
            };
        }

        return {
            minutes:
                readLocalLimit(
                    user.uid
                ),

            requiresMigration:
                true
        };
    },


    async syncFromCloud(
        user,
        syncId
    ) {
        try {
            const result =
                await this.readCloudLimit(
                    user
                );

            if (
                syncId !==
                    this.syncRevision ||
                this.currentUser?.uid !==
                    user.uid
            ) {
                return;
            }

            this.selectedLimit =
                result.minutes;

            saveLocalLimit(
                result.minutes,
                user.uid
            );

            this.renderList();

            if (
                result.requiresMigration
            ) {
                await this.persistLimit(
                    result.minutes,
                    user
                );
            }
        } catch (error) {
            console.error(
                'Daily limit synchronization failed:',
                error
            );
        }
    },


    handleListClick(event) {
        const option =
            event.target.closest(
                '[data-limit-minutes]'
            );

        if (
            !option ||
            !this.list?.contains(option)
        ) {
            return;
        }

        this.selectLimit(
            option.dataset.limitMinutes
        );
    },


    refreshTranslations() {
        if (!this.root) {
            return;
        }

        this.translatePage();
        this.renderList();
    },


    init() {
        const root =
            document.querySelector(
                '.daily-limit-settings'
            );

        if (!root) {
            return;
        }

        if (
            this.root &&
            this.root !== root
        ) {
            this.destroy();
        }

        if (
            root.dataset.ready ===
            'true'
        ) {
            this.refreshTranslations();
            return;
        }

        const list =
            root.querySelector(
                '#daily-limit-list'
            );

        const backButton =
            root.querySelector(
                '#daily-limit-back'
            );

        const feedback =
            root.querySelector(
                '#daily-limit-feedback'
            );

        if (
            !list ||
            !backButton ||
            !feedback
        ) {
            console.error(
                'Daily Limit structure is incomplete.'
            );

            return;
        }

        this.root = root;
        this.list = list;
        this.backButton =
            backButton;
        this.feedback = feedback;

        this.currentUser =
            auth.currentUser;

        this.selectedLimit =
            readLocalLimit(
                this.currentUser?.uid
            );

        this.eventController =
            new AbortController();

        const { signal } =
            this.eventController;

        root.dataset.ready =
            'true';

        this.translatePage();
        this.renderList();

        backButton.addEventListener(
            'click',
            () => {
                this.goBack();
            },
            {
                signal
            }
        );

        list.addEventListener(
            'click',
            (event) => {
                this.handleListClick(
                    event
                );
            },
            {
                signal
            }
        );

        window.addEventListener(
            'vibelink:language-changed',
            () => {
                this.refreshTranslations();
            },
            {
                signal
            }
        );

        this.authUnsubscribe =
            onAuthStateChanged(
                auth,
                (user) => {
                    this.currentUser =
                        user;

                    this.syncRevision += 1;

                    const syncId =
                        this.syncRevision;

                    if (user) {
                        this.selectedLimit =
                            readLocalLimit(
                                user.uid
                            );

                        this.renderList();

                        this.syncFromCloud(
                            user,
                            syncId
                        );

                        return;
                    }

                    this.selectedLimit =
                        0;

                    this.renderList();
                }
            );
    },


    destroy() {
        this.eventController
            ?.abort();

        this.eventController =
            null;

        this.authUnsubscribe
            ?.();

        this.authUnsubscribe =
            null;

        this.syncRevision += 1;

        this.root
            ?.removeAttribute(
                'data-ready'
            );

        this.root = null;
        this.list = null;
        this.backButton = null;
        this.feedback = null;

        this.currentUser = null;
        this.selectedLimit = 0;
        this.isSaving = false;
    }
};


export function initDailyLimit() {
    DailyLimitPage.init();
}


export function destroyDailyLimit() {
    DailyLimitPage.destroy();
}


window.initDailyLimit =
    initDailyLimit;

window.destroyDailyLimit =
    destroyDailyLimit;

window.selectLimit =
    function selectLimit(minutes) {
        return DailyLimitPage
            .selectLimit(minutes);
    };