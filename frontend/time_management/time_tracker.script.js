import {
    auth,
    db
} from '../login/firebase-config.js';

import {
    doc,
    getDoc,
    setDoc,
    increment,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

import {
    onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';


const TRACKER_STORAGE_PREFIX =
    'vibelink_time_';

const TRACKER_VERSION =
    2;

// Same keys as the Daily limit settings page (scoped first, then legacy).
const DAILY_LIMIT_STORAGE_PREFIX =
    'vibelink_daily_limit_';
const LEGACY_DAILY_LIMIT_STORAGE_KEY =
    'dailyLimit';

const HEARTBEAT_INTERVAL_MS =
    15000;

const CLOUD_SYNC_INTERVAL_MS =
    5 * 60 * 1000;

const MAX_HEARTBEAT_ELAPSED_MS =
    30000;


function createEmptyTrackerData() {
    return {
        version: TRACKER_VERSION,
        days: {},
        pending: {}
    };
}


function isDateKey(value) {
    return /^\d{4}-\d{2}-\d{2}$/
        .test(value);
}


function normalizeSeconds(value) {
    const number =
        Number(value);

    if (
        !Number.isFinite(number) ||
        number < 0
    ) {
        return 0;
    }

    return Math.floor(number);
}


const TimeTracker = {
    initialized: false,

    currentUser: null,
    localData:
        createEmptyTrackerData(),

    heartbeatIntervalId: null,
    cloudSyncIntervalId: null,
    authUnsubscribe: null,
    eventController: null,

    lastTickAt: null,
    carryMilliseconds: 0,

    isFlushing: false,
    authRevision: 0,
    limitNoticeKey: null,


    // Minutes from the Daily limit page; 0 means no limit.
    readDailyLimitMinutes() {
        const uid =
            this.currentUser?.uid;

        for (const key of [uid ? DAILY_LIMIT_STORAGE_PREFIX + uid : null, LEGACY_DAILY_LIMIT_STORAGE_KEY]) {
            if (!key) continue;
            try {
                const raw = localStorage.getItem(key);
                const value = Number(raw);
                if (raw !== null && Number.isSafeInteger(value) && value >= 0 && value <= 24 * 60) return value;
            } catch (error) {
                return 0;
            }
        }
        return 0;
    },


    getDailyLimitState() {
        const limitMinutes =
            this.readDailyLimitMinutes();
        const usedSeconds =
            normalizeSeconds(this.localData.days[this.getLocalDateKey()]);
        return {
            limitMinutes,
            usedMinutes: Math.floor(usedSeconds / 60),
            exceeded: limitMinutes > 0 && usedSeconds >= limitMinutes * 60
        };
    },


    checkDailyLimit() {
        const state =
            this.getDailyLimitState();
        const key =
            `${this.getLocalDateKey()}:${state.limitMinutes}`;
        if (!state.exceeded || this.limitNoticeKey === key) return;
        this.limitNoticeKey = key;
        window.dispatchEvent(
            new CustomEvent(
                'vibelink:daily-limit-exceeded',
                {
                    detail: {
                        limitMinutes: state.limitMinutes,
                        usedMinutes: state.usedMinutes
                    }
                }
            )
        );
    },


    // The limit can be set on another device: keep the local copy in step.
    async syncDailyLimit(user, revision) {
        try {
            const snapshot = await getDoc(doc(db, 'user_settings', user.uid));
            if (revision !== this.authRevision || this.currentUser?.uid !== user.uid) return;
            const data = snapshot.exists() ? snapshot.data() : null;
            const minutes = Number(data?.dailyLimitMinutes);
            if (data && Number.isSafeInteger(minutes) && minutes >= 0 && minutes <= 24 * 60) {
                localStorage.setItem(DAILY_LIMIT_STORAGE_PREFIX + user.uid, String(data.dailyLimitEnabled === false ? 0 : minutes));
                this.checkDailyLimit();
            }
        } catch (error) {
            /* Offline or no settings yet: the local value stays in use. */
        }
    },


    getStorageKey(uid) {
        return (
            TRACKER_STORAGE_PREFIX +
            uid
        );
    },


    getLocalDateKey(date = new Date()) {
        const year =
            date.getFullYear();

        const month =
            String(
                date.getMonth() + 1
            ).padStart(2, '0');

        const day =
            String(
                date.getDate()
            ).padStart(2, '0');

        return `${year}-${month}-${day}`;
    },


    loadDataForUser(uid) {
        try {
            const raw =
                localStorage.getItem(
                    this.getStorageKey(uid)
                );

            if (!raw) {
                return createEmptyTrackerData();
            }

            const parsed =
                JSON.parse(raw);

            if (
                parsed?.version ===
                TRACKER_VERSION
            ) {
                return {
                    version:
                        TRACKER_VERSION,

                    days:
                        this.normalizeMap(
                            parsed.days
                        ),

                    pending:
                        this.normalizeMap(
                            parsed.pending
                        )
                };
            }

            /*
             * Migrare din structura veche:
             *
             * {
             *     "2026-07-20": 45
             * }
             *
             * Valorile vechi erau minute.
             */

            const migrated =
                createEmptyTrackerData();

            Object.entries(
                parsed || {}
            ).forEach(
                ([key, minutes]) => {
                    if (!isDateKey(key)) {
                        return;
                    }

                    migrated.days[key] =
                        normalizeSeconds(
                            minutes
                        ) * 60;
                }
            );

            this.saveRawData(
                uid,
                migrated
            );

            return migrated;
        } catch (error) {
            console.error(
                'Time Tracker local data recovery:',
                error
            );

            return createEmptyTrackerData();
        }
    },


    normalizeMap(value) {
        const normalized = {};

        Object.entries(
            value || {}
        ).forEach(
            ([key, seconds]) => {
                if (!isDateKey(key)) {
                    return;
                }

                normalized[key] =
                    normalizeSeconds(
                        seconds
                    );
            }
        );

        return normalized;
    },


    saveRawData(uid, data) {
        try {
            localStorage.setItem(
                this.getStorageKey(uid),
                JSON.stringify(data)
            );

            return true;
        } catch (error) {
            console.error(
                'Time Tracker local save failed:',
                error
            );

            return false;
        }
    },


    saveLocalData() {
        if (!this.currentUser) {
            return false;
        }

        return this.saveRawData(
            this.currentUser.uid,
            this.localData
        );
    },


    isAppVisible() {
        return (
            document.visibilityState ===
            'visible'
        );
    },


    beginVisibleSession() {
        if (
            !this.currentUser ||
            !this.isAppVisible()
        ) {
            this.lastTickAt = null;
            return;
        }

        this.lastTickAt =
            Date.now();
    },


    heartbeat() {
        if (
            !this.currentUser ||
            !this.isAppVisible()
        ) {
            this.lastTickAt = null;
            return;
        }

        const now =
            Date.now();

        if (!this.lastTickAt) {
            this.lastTickAt = now;
            return;
        }

        const elapsed =
            Math.min(
                now - this.lastTickAt,
                MAX_HEARTBEAT_ELAPSED_MS
            );

        this.lastTickAt = now;

        const totalMilliseconds =
            elapsed +
            this.carryMilliseconds;

        const seconds =
            Math.floor(
                totalMilliseconds /
                1000
            );

        this.carryMilliseconds =
            totalMilliseconds -
            seconds * 1000;

        if (seconds <= 0) {
            return;
        }

        this.recordSeconds(
            seconds
        );
    },


    recordSeconds(seconds) {
        if (!this.currentUser) {
            return;
        }

        const dateKey =
            this.getLocalDateKey();

        this.localData.days[dateKey] =
            normalizeSeconds(
                this.localData
                    .days[dateKey]
            ) + seconds;

        this.localData.pending[dateKey] =
            normalizeSeconds(
                this.localData
                    .pending[dateKey]
            ) + seconds;

        this.saveLocalData();

        window.dispatchEvent(
            new CustomEvent(
                'vibelink:time-updated',
                {
                    detail: {
                        dateKey,

                        activeSeconds:
                            this.localData
                                .days[dateKey]
                    }
                }
            )
        );

        this.checkDailyLimit();
    },


    getWeekDates() {
        const now =
            new Date();

        now.setHours(
            12,
            0,
            0,
            0
        );

        const todayIndex =
            now.getDay() === 0
                ? 6
                : now.getDay() - 1;

        const monday =
            new Date(now);

        monday.setDate(
            now.getDate() -
            todayIndex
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
            todayIndex
        };
    },


    getCurrentWeekData() {
        const {
            dates,
            todayIndex
        } = this.getWeekDates();

        const values =
            dates.map(
                (date) => {
                    const key =
                        this.getLocalDateKey(
                            date
                        );

                    return normalizeSeconds(
                        this.localData
                            .days[key]
                    );
                }
            );

        const today =
            values[todayIndex] || 0;

        const elapsedDays =
            values.slice(
                0,
                todayIndex + 1
            );

        const total =
            elapsedDays.reduce(
                (
                    sum,
                    seconds
                ) =>
                    sum + seconds,
                0
            );

        const totalAverage =
            elapsedDays.length > 0
                ? Math.round(
                    total /
                    elapsedDays.length
                )
                : 0;

        return {
            dates,
            values,
            today,
            totalAverage,
            todayIndex
        };
    },


    async readCloudWeek(user) {
        const {
            dates
        } = this.getWeekDates();

        const reads =
            dates.map(
                async (date) => {
                    const dateKey =
                        this.getLocalDateKey(
                            date
                        );

                    const snapshot =
                        await getDoc(
                            doc(
                                db,
                                'user_time',
                                user.uid,
                                'days',
                                dateKey
                            )
                        );

                    return {
                        dateKey,

                        activeSeconds:
                            snapshot.exists()
                                ? normalizeSeconds(
                                    snapshot
                                        .data()
                                        ?.activeSeconds
                                )
                                : 0
                    };
                }
            );

        return Promise.all(reads);
    },


    async readLegacyCloudData(user) {
        try {
            const snapshot =
                await getDoc(
                    doc(
                        db,
                        'user_time',
                        user.uid
                    )
                );

            if (!snapshot.exists()) {
                return {};
            }

            const legacyData = {};

            Object.entries(
                snapshot.data()
            ).forEach(
                ([key, minutes]) => {
                    if (!isDateKey(key)) {
                        return;
                    }

                    legacyData[key] =
                        normalizeSeconds(
                            minutes
                        ) * 60;
                }
            );

            return legacyData;
        } catch (error) {
            console.error(
                'Legacy time data read failed:',
                error
            );

            return {};
        }
    },


    async syncFromCloud(
        user,
        authRevision
    ) {
        try {
            const [
                cloudDays,
                legacyData
            ] = await Promise.all([
                this.readCloudWeek(user),
                this.readLegacyCloudData(user)
            ]);

            if (
                authRevision !==
                    this.authRevision ||
                this.currentUser?.uid !==
                    user.uid
            ) {
                return;
            }

            cloudDays.forEach(
                ({
                    dateKey,
                    activeSeconds
                }) => {
                    const pending =
                        normalizeSeconds(
                            this.localData
                                .pending[dateKey]
                        );

                    const legacySeconds =
                        normalizeSeconds(
                            legacyData[dateKey]
                        );

                    const remoteSeconds =
                        Math.max(
                            activeSeconds,
                            legacySeconds
                        );

                    const localSeconds =
                        normalizeSeconds(
                            this.localData
                                .days[dateKey]
                        );

                    this.localData
                        .days[dateKey] =
                        Math.max(
                            localSeconds,
                            remoteSeconds +
                            pending
                        );
                }
            );

            this.saveLocalData();

            window.dispatchEvent(
                new CustomEvent(
                    'vibelink:time-tracker-ready'
                )
            );

            await this.flushPending();
        } catch (error) {
            console.error(
                'Time Tracker cloud sync failed:',
                error
            );

            window.dispatchEvent(
                new CustomEvent(
                    'vibelink:time-tracker-ready'
                )
            );
        }
    },


    async flushPending() {
        if (
            this.isFlushing ||
            !this.currentUser
        ) {
            return;
        }

        const user =
            this.currentUser;

        const pendingEntries =
            Object.entries(
                this.localData.pending
            ).filter(
                ([dateKey, seconds]) =>
                    isDateKey(dateKey) &&
                    normalizeSeconds(
                        seconds
                    ) > 0
            );

        if (
            pendingEntries.length === 0
        ) {
            return;
        }

        this.isFlushing =
            true;

        const results =
            await Promise.allSettled(
                pendingEntries.map(
                    async ([
                        dateKey,
                        seconds
                    ]) => {
                        const amount =
                            normalizeSeconds(
                                seconds
                            );

                        await setDoc(
                            doc(
                                db,
                                'user_time',
                                user.uid,
                                'days',
                                dateKey
                            ),
                            {
                                activeSeconds:
                                    increment(
                                        amount
                                    ),

                                date:
                                    dateKey,

                                updatedAt:
                                    serverTimestamp()
                            },
                            {
                                merge: true
                            }
                        );

                        return {
                            dateKey,
                            amount
                        };
                    }
                )
            );

        if (
            this.currentUser?.uid ===
            user.uid
        ) {
            results.forEach(
                (result) => {
                    if (
                        result.status !==
                        'fulfilled'
                    ) {
                        console.error(
                            'Time Tracker batch item failed:',
                            result.reason
                        );

                        return;
                    }

                    const {
                        dateKey,
                        amount
                    } = result.value;

                    this.localData
                        .pending[dateKey] =
                        Math.max(
                            0,
                            normalizeSeconds(
                                this.localData
                                    .pending[
                                        dateKey
                                    ]
                            ) - amount
                        );

                    if (
                        this.localData
                            .pending[
                                dateKey
                            ] === 0
                    ) {
                        delete this
                            .localData
                            .pending[
                                dateKey
                            ];
                    }
                }
            );

            this.saveLocalData();
        }

        this.isFlushing =
            false;
    },


    handleVisibilityChange() {
        if (
            document.visibilityState ===
            'hidden'
        ) {
            this.heartbeat();
            this.lastTickAt = null;
            this.saveLocalData();
            this.flushPending();

            return;
        }

        this.beginVisibleSession();
    },


    handlePageHide() {
        this.heartbeat();
        this.lastTickAt = null;
        this.saveLocalData();
        this.flushPending();
    },


    startIntervals() {
        if (!this.heartbeatIntervalId) {
            this.heartbeatIntervalId =
                window.setInterval(
                    () => {
                        this.heartbeat();
                    },
                    HEARTBEAT_INTERVAL_MS
                );
        }

        if (!this.cloudSyncIntervalId) {
            this.cloudSyncIntervalId =
                window.setInterval(
                    () => {
                        this.flushPending();
                    },
                    CLOUD_SYNC_INTERVAL_MS
                );
        }
    },


    stopIntervals() {
        if (this.heartbeatIntervalId) {
            window.clearInterval(
                this.heartbeatIntervalId
            );

            this.heartbeatIntervalId =
                null;
        }

        if (this.cloudSyncIntervalId) {
            window.clearInterval(
                this.cloudSyncIntervalId
            );

            this.cloudSyncIntervalId =
                null;
        }
    },


    init() {
        if (this.initialized) {
            return;
        }

        this.initialized = true;

        this.eventController =
            new AbortController();

        const { signal } =
            this.eventController;

        document.addEventListener(
            'visibilitychange',
            () => {
                this.handleVisibilityChange();
            },
            {
                signal
            }
        );

        window.addEventListener(
            'pagehide',
            () => {
                this.handlePageHide();
            },
            {
                signal
            }
        );

        this.authUnsubscribe =
            onAuthStateChanged(
                auth,
                async (user) => {
                    this.authRevision += 1;

                    const revision =
                        this.authRevision;

                    if (
                        this.currentUser &&
                        this.currentUser.uid !==
                            user?.uid
                    ) {
                        this.heartbeat();
                        await this.flushPending();
                    }

                    this.currentUser =
                        user;

                    this.lastTickAt =
                        null;

                    this.carryMilliseconds =
                        0;

                    if (!user) {
                        this.localData =
                            createEmptyTrackerData();

                        window.dispatchEvent(
                            new CustomEvent(
                                'vibelink:time-updated'
                            )
                        );

                        return;
                    }

                    this.localData =
                        this.loadDataForUser(
                            user.uid
                        );

                    void this.syncDailyLimit(
                        user,
                        revision
                    );

                    this.beginVisibleSession();

                    await this.syncFromCloud(
                        user,
                        revision
                    );
                }
            );

        this.startIntervals();

        window.dispatchEvent(
            new CustomEvent(
                'vibelink:time-tracker-ready'
            )
        );
    },


    async destroy() {
        this.heartbeat();

        await this.flushPending();

        this.stopIntervals();

        this.eventController
            ?.abort();

        this.eventController =
            null;

        this.authUnsubscribe
            ?.();

        this.authUnsubscribe =
            null;

        this.currentUser = null;
        this.localData =
            createEmptyTrackerData();

        this.lastTickAt = null;
        this.carryMilliseconds = 0;
        this.isFlushing = false;
        this.initialized = false;

        this.authRevision += 1;
    }
};


export {
    TimeTracker
};


window.TimeTracker =
    TimeTracker;

window.destroyTimeTracker =
    function destroyTimeTracker() {
        return TimeTracker.destroy();
    };

TimeTracker.init();

