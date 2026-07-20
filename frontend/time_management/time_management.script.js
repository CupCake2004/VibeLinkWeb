import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    doc,
    getDoc
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const DAILY_LIMIT_TARGET =
    'daily_limit';


const TimeManagementPage = {
    root: null,
    chart: null,
    todayValue: null,
    averageValue: null,
    dailyLimitStatus: null,
    dailyLimitButton: null,

    currentUser: null,

    settings: {
        dailyLimitEnabled: false,
        dailyLimitMinutes: 0
    },

    eventController: null,
    authUnsubscribe: null,
    syncRevision: 0,


    /* ======================================================== */
    /* TRADUCERI                                                */
    /* ======================================================== */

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


    /* ======================================================== */
    /* FORMATAREA TIMPULUI                                      */
    /* ======================================================== */

    formatDuration(seconds) {
        const safeSeconds =
            Math.max(
                0,
                Number(seconds) || 0
            );

        const totalMinutes =
            Math.floor(
                safeSeconds / 60
            );

        if (totalMinutes < 60) {
            return new Intl.NumberFormat(
                this.getLocale(),

                {
                    style:
                        'unit',

                    unit:
                        'minute',

                    unitDisplay:
                        'short'
                }
            ).format(
                totalMinutes
            );
        }

        const hours =
            Math.floor(
                totalMinutes / 60
            );

        const minutes =
            totalMinutes % 60;

        const hourText =
            new Intl.NumberFormat(
                this.getLocale(),

                {
                    style:
                        'unit',

                    unit:
                        'hour',

                    unitDisplay:
                        'short'
                }
            ).format(
                hours
            );

        if (minutes === 0) {
            return hourText;
        }

        const minuteText =
            new Intl.NumberFormat(
                this.getLocale(),

                {
                    style:
                        'unit',

                    unit:
                        'minute',

                    unitDisplay:
                        'short'
                }
            ).format(
                minutes
            );

        return (
            `${hourText} ${minuteText}`
        );
    },


    formatMinutes(minutes) {
        return this.formatDuration(
            (
                Number(minutes) ||
                0
            ) * 60
        );
    },


    /* ======================================================== */
    /* DATE IMPLICITE PENTRU GRAFIC                             */
    /* ======================================================== */

    getEmptyWeekData() {
        const now =
            new Date();

        const mondayIndex =
            now.getDay() === 0
                ? 6
                : now.getDay() - 1;

        const monday =
            new Date(now);

        monday.setHours(
            12,
            0,
            0,
            0
        );

        monday.setDate(
            now.getDate() -
            mondayIndex
        );

        const dates = [];

        for (
            let index = 0;
            index < 7;
            index += 1
        ) {
            const date =
                new Date(monday);

            date.setDate(
                monday.getDate() +
                index
            );

            dates.push(date);
        }

        return {
            dates,

            values: [
                0,
                0,
                0,
                0,
                0,
                0,
                0
            ],

            today:
                0,

            totalAverage:
                0,

            todayIndex:
                mondayIndex
        };
    },


    getTrackerData() {
        return (
            window.TimeTracker
                ?.getCurrentWeekData?.() ||
            this.getEmptyWeekData()
        );
    },


    /* ======================================================== */
    /* STATISTICI                                               */
    /* ======================================================== */

    renderStatistics() {
        const data =
            this.getTrackerData();

        if (this.todayValue) {
            this.todayValue.textContent =
                this.formatDuration(
                    data.today
                );
        }

        if (this.averageValue) {
            this.averageValue.textContent =
                this.formatDuration(
                    data.totalAverage
                );
        }

        this.renderChart(data);
    },


    /* ======================================================== */
    /* GRAFIC SĂPTĂMÂNAL                                        */
    /* ======================================================== */

    renderChart(data) {
        if (!this.chart) {
            return;
        }

        const values =
            Array.isArray(
                data.values
            )
                ? data.values
                : [];

        const dates =
            Array.isArray(
                data.dates
            )
                ? data.dates
                : [];

        const maximum =
            Math.max(
                ...values,
                3600
            );

        const shortDayFormatter =
            new Intl.DateTimeFormat(
                this.getLocale(),

                {
                    weekday:
                        'narrow'
                }
            );

        const fullDayFormatter =
            new Intl.DateTimeFormat(
                this.getLocale(),

                {
                    weekday:
                        'long'
                }
            );

        const fragment =
            document.createDocumentFragment();

        values.forEach(
            (
                seconds,
                index
            ) => {
                const isToday =
                    index ===
                    data.todayIndex;

                const date =
                    dates[index] ||
                    new Date();

                const duration =
                    this.formatDuration(
                        seconds
                    );

                const dayName =
                    fullDayFormatter
                        .format(date);

                const column =
                    document.createElement(
                        'div'
                    );

                column.className =
                    'time-chart__column';

                column.classList.toggle(
                    'is-today',
                    isToday
                );

                const track =
                    document.createElement(
                        'div'
                    );

                track.className =
                    'time-chart__track';

                const bar =
                    document.createElement(
                        'span'
                    );

                bar.className =
                    'time-chart__bar';

                const height =
                    seconds > 0
                        ? Math.max(
                            5,

                            (
                                seconds /
                                maximum
                            ) * 100
                        )
                        : 0;

                bar.style.setProperty(
                    '--time-bar-height',
                    `${height}%`
                );

                track.appendChild(
                    bar
                );

                const label =
                    document.createElement(
                        'span'
                    );

                label.className =
                    'time-chart__day';

                label.textContent =
                    shortDayFormatter
                        .format(date);

                const accessibleLabel =
                    this.getTranslation(
                        'time_day_activity',

                        {
                            day:
                                dayName,

                            duration
                        }
                    );

                column.setAttribute(
                    'aria-label',
                    accessibleLabel
                );

                column.title =
                    accessibleLabel;

                column.append(
                    track,
                    label
                );

                fragment.appendChild(
                    column
                );
            }
        );

        this.chart.replaceChildren(
            fragment
        );
    },


    /* ======================================================== */
    /* DAILY LIMIT                                              */
    /* ======================================================== */

    renderSettings() {
        if (!this.dailyLimitStatus) {
            return;
        }

        if (
            this.settings
                .dailyLimitEnabled &&
            this.settings
                .dailyLimitMinutes > 0
        ) {
            this.dailyLimitStatus
                .textContent =
                this.getTranslation(
                    'time_limit_active',

                    {
                        duration:
                            this.formatMinutes(
                                this.settings
                                    .dailyLimitMinutes
                            )
                    }
                );

            return;
        }

        this.dailyLimitStatus
            .textContent =
            this.getTranslation(
                'status_off'
            );
    },


    async loadSettings(
        user,
        syncId
    ) {
        try {
            const snapshot =
                await getDoc(
                    doc(
                        db,
                        'user_settings',
                        user.uid
                    )
                );

            if (
                syncId !==
                    this.syncRevision ||
                this.currentUser?.uid !==
                    user.uid
            ) {
                return;
            }

            const data =
                snapshot.exists()
                    ? snapshot.data()
                    : {};

            this.settings = {
                dailyLimitEnabled:
                    Boolean(
                        data
                            .dailyLimitEnabled
                    ),

                dailyLimitMinutes:
                    Math.max(
                        0,

                        Number(
                            data
                                .dailyLimitMinutes
                        ) || 0
                    )
            };

            this.renderSettings();
        } catch (error) {
            console.error(
                'Time settings load failed:',
                error
            );
        }
    },


    openDailyLimit() {
        if (
            typeof window.switchTab !==
            'function'
        ) {
            console.error(
                'Settings navigation is not available.'
            );

            return;
        }

        window.switchTab(
            null,
            DAILY_LIMIT_TARGET
        );
    },


    /* ======================================================== */
    /* REFRESH                                                  */
    /* ======================================================== */

    refresh() {
        if (!this.root) {
            return;
        }

        this.translatePage();
        this.renderStatistics();
        this.renderSettings();
    },


    /* ======================================================== */
    /* INIT                                                     */
    /* ======================================================== */

    init() {
        const root =
            document.querySelector(
                '.time-management'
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
            this.refresh();
            return;
        }

        const chart =
            root.querySelector(
                '#weekly-chart'
            );

        const todayValue =
            root.querySelector(
                '#time-today-value'
            );

        const averageValue =
            root.querySelector(
                '#time-average-value'
            );

        const dailyLimitStatus =
            root.querySelector(
                '#time-daily-limit-status'
            );

        const dailyLimitButton =
            root.querySelector(
                '#time-open-daily-limit'
            );

        if (
            !chart ||
            !todayValue ||
            !averageValue ||
            !dailyLimitStatus ||
            !dailyLimitButton
        ) {
            console.error(
                'Time Management structure is incomplete.'
            );

            return;
        }

        this.root =
            root;

        this.chart =
            chart;

        this.todayValue =
            todayValue;

        this.averageValue =
            averageValue;

        this.dailyLimitStatus =
            dailyLimitStatus;

        this.dailyLimitButton =
            dailyLimitButton;

        this.currentUser =
            auth.currentUser;

        this.eventController =
            new AbortController();

        const {
            signal
        } = this.eventController;

        root.dataset.ready =
            'true';

        this.translatePage();
        this.renderStatistics();
        this.renderSettings();

        dailyLimitButton.addEventListener(
            'click',

            () => {
                this.openDailyLimit();
            },

            {
                signal
            }
        );

        window.addEventListener(
            'vibelink:time-updated',

            () => {
                this.renderStatistics();
            },

            {
                signal
            }
        );

        window.addEventListener(
            'vibelink:time-tracker-ready',

            () => {
                this.renderStatistics();
            },

            {
                signal
            }
        );

        window.addEventListener(
            'vibelink:daily-limit-changed',

            () => {
                if (!this.currentUser) {
                    return;
                }

                this.syncRevision += 1;

                void this.loadSettings(
                    this.currentUser,
                    this.syncRevision
                );
            },

            {
                signal
            }
        );

        window.addEventListener(
            'vibelink:language-changed',

            () => {
                this.refresh();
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

                    if (user) {
                        void this.loadSettings(
                            user,
                            this.syncRevision
                        );

                        return;
                    }

                    this.settings = {
                        dailyLimitEnabled:
                            false,

                        dailyLimitMinutes:
                            0
                    };

                    this.renderSettings();
                    this.renderStatistics();
                }
            );
    },


    /* ======================================================== */
    /* DESTROY                                                  */
    /* ======================================================== */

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

        this.root =
            null;

        this.chart =
            null;

        this.todayValue =
            null;

        this.averageValue =
            null;

        this.dailyLimitStatus =
            null;

        this.dailyLimitButton =
            null;

        this.currentUser =
            null;
    }
};


export function initTimeManagement() {
    TimeManagementPage.init();
}


export function destroyTimeManagement() {
    TimeManagementPage.destroy();
}


window.initTimeManagement =
    initTimeManagement;

window.destroyTimeManagement =
    destroyTimeManagement;