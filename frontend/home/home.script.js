import { auth, db } from '../login/firebase-config.js'; 
import { doc, onSnapshot, getDoc, setDoc, updateDoc, serverTimestamp, arrayUnion } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js"; 
import { beforeAuthStateChanged, onAuthStateChanged, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, get, onValue, onDisconnect, set, remove, push, serverTimestamp as rtdbTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

import { ChatController } from './chat.script.js';

const AppConfig = {
    APP_SEASON: "Season 1", 
};

const DEFAULT_PROFILE_AVATAR =
    "https://firebasestorage.googleapis.com/v0/b/vibelink3-888ba.appspot.com/o/default_profile_pic.png?alt=media";

const GENERATED_ANONYMOUS_NAME_PATTERN =
    /^(Swift|Bright|Clever|Wild|Silent|Golden|Shadow|Frost|Storm|Mystic)(Panda|Eagle|Ghost|Phoenix|Comet|Viking|Wolf|Dragon|Raven|Titan)\d+$/i;

function isAnonymousIdentityName(value) {
    if (typeof value !== "string" || !value.trim()) {
        return true;
    }

    const normalized = value.trim().toLowerCase();

    return (
        normalized === "anonymous" ||
        normalized === "anonim" ||
        normalized === "anonymous user" ||
        normalized === "utilizator anonim" ||
        normalized === "user" ||
        normalized === "utilizator" ||
        normalized.startsWith("anonymous_") ||
        normalized.startsWith("anonim_") ||
        normalized.includes("încărcare") ||
        normalized.includes("incarcare") ||
        GENERATED_ANONYMOUS_NAME_PATTERN.test(value.trim())
    );
}

function isUsableProfilePhoto(value) {
    return (
        typeof value === "string" &&
        Boolean(value.trim()) &&
        !/default_(?:profile_pic|avatar)\.png/i.test(value)
    );
}

function getRegisteredIdentity(user) {
    const emailName =
        user.email?.split("@")[0]?.trim() ||
        "Utilizator";

    const displayName =
        (
            !isAnonymousIdentityName(user.displayName)
                ? user.displayName?.trim()
                : ""
        ) ||
        emailName;

    const photoURL =
        (
            isUsableProfilePhoto(user.photoURL)
                ? user.photoURL
                : DEFAULT_PROFILE_AVATAR
        );

    return {
        displayName,
        photoURL,
    };
}

const UserHomeLogic = {
    userUnsubscribe: null, 
    previousTimeBank: null, 
    currentUserId: null, 
    isInitialized: false, 
    hasProcessedStreakThisSession: false,
    authUnsubscribe: null,
    beforeAuthUnsubscribe: null,
    presenceConnectedUnsubscribe: null,
    presenceUsersUnsubscribe: null,
    presenceConnectionRef: null,
    presenceLastOnlineRef: null,
    presenceDisconnectOperations: [],
    presenceUid: "",

    dailyTopics: [
        "Ce te-a făcut să zâmbești astăzi?",
        "Care a fost cea mai mare provocare depășită azi?",
        "Un lucru nou pe care l-ai învățat azi?",
        "Cum ți-ai descrie starea de spirit într-un cuvânt?",
        "Pentru ce ești recunoscător astăzi?",
        "Ce ai schimba la ziua de azi dacă ai putea?",
        "Cine te-a inspirat astăzi și de ce?"
    ],

    init: function() {
        if (this.isInitialized) return;
        
        const greetingEl = document.getElementById('user-greeting');
        const connectBtn = document.getElementById('connect-now-btn');

        if (!greetingEl || !connectBtn) return;

        this.isInitialized = true;

        const seasonEl = document.getElementById('app-season');
        if(seasonEl) seasonEl.innerText = AppConfig.APP_SEASON;

        this.setDailyTopic();
        this.injectChatHUD();
        this.initButtons();
        this.initInlineQuest(); 
        
        ChatController.init(() => this.restoreDashboard());
        this.ensureGlobalDataExists(); 
        this.startContentListeners();

        this.beforeAuthUnsubscribe = beforeAuthStateChanged(
            auth,
            async (nextUser) => {
                if (
                    this.presenceUid &&
                    nextUser?.uid !== this.presenceUid
                ) {
                    await this.clearRealPresence();
                }
            }
        );

        this.authUnsubscribe = onAuthStateChanged(auth, async (user) => {
            if (user) {
                this.currentUserId = user.uid;
                this.startUserListener(user);
                await this.setupRealPresence(user);
                return;
            }

            this.currentUserId = null;
            this.userUnsubscribe?.();
            this.userUnsubscribe = null;
        });
    },

    injectChatHUD: function() {
        const homeView = document.getElementById('home-view');
        const existingHud = document.querySelector('.chat-hud');

        if (existingHud) {
            if (homeView && !homeView.contains(existingHud)) {
                homeView.prepend(existingHud);
            }
            return;
        }

        if (!homeView) return;

        const hudHTML = `
            <div class="chat-hud" id="chat-hud-bar">
                <div class="hud-item">
                    <i class="fa-solid fa-hourglass-half hud-accent"></i> 
                    <span id="hud-timebank">0 min</span>
                </div>
                <div class="hud-logo" style="font-weight:800; letter-spacing:1px;">VIBELINK</div>
                <div class="hud-item">
                    <span id="hud-online">0</span> 
                    <span class="status-dot online" style="margin-left:5px;"></span>
                </div>
            </div>
        `;
        homeView.insertAdjacentHTML('afterbegin', hudHTML);
    },

    updateHUD: function(timeBank, onlineCount) {
        const hudTime = document.getElementById('hud-timebank');
        const hudOnline = document.getElementById('hud-online');
        if(hudTime) hudTime.innerText = `${timeBank} min`;
        if(hudOnline) hudOnline.innerText = onlineCount;
    },

    initButtons: function() {
        const connectBtn = document.getElementById('connect-now-btn');
        if (connectBtn) {
            const newBtn = connectBtn.cloneNode(true);
            connectBtn.parentNode.replaceChild(newBtn, connectBtn);
            
            newBtn.onclick = () => {
                this.startCinematicExit();
                ChatController.openTimeSelection();
            };
        }

        const buttons = document.querySelectorAll('.mode-mini');
        if(buttons) {
            buttons.forEach(btn => {
                btn.onclick = (e) => {
                    buttons.forEach(b => b.classList.remove('active'));
                    e.currentTarget.classList.add('active');
                };
            });
        }
    },

    startCinematicExit: function() {
        const leftPanel = document.querySelector('.left-panel');
        const rightPanel = document.querySelector('.right-panel');
        const hudBar = document.getElementById('chat-hud-bar');
        
        if(leftPanel) leftPanel.classList.add('slide-out-left');
        if(rightPanel) rightPanel.classList.add('slide-out-right');
        if(hudBar) hudBar.classList.add('visible');
    },

    restoreDashboard: function() {
        const dashboard = document.querySelector('.fixed-dashboard-grid');
        const leftPanel = document.querySelector('.left-panel');
        const rightPanel = document.querySelector('.right-panel');
        const hudBar = document.getElementById('chat-hud-bar');
        const radar = document.getElementById('matchmaking-overlay');
        const timeOverlay = document.getElementById('time-selection-overlay');

        if(hudBar) hudBar.classList.remove('visible');
        if(radar) radar.classList.add('hidden');
        if(timeOverlay) timeOverlay.classList.add('hidden');
        if(dashboard) dashboard.classList.remove('hidden');

        setTimeout(() => {
            if(leftPanel) leftPanel.classList.remove('slide-out-left');
            if(rightPanel) rightPanel.classList.remove('slide-out-right');
        }, 50);
    },

    setDailyTopic: function() {
        const topicEl = document.getElementById('daily-topic-text');
        if (!topicEl) return;
        const now = new Date();
        const start = new Date(now.getFullYear(), 0, 0);
        const diff = now - start;
        const oneDay = 1000 * 60 * 60 * 24;
        const dayOfYear = Math.floor(diff / oneDay);
        const topicIndex = dayOfYear % this.dailyTopics.length;
        topicEl.innerText = `"${this.dailyTopics[topicIndex]}"`;
    },

    initInlineQuest: function() {
        const submitBtn = document.getElementById('submit-quest-inline-btn');
        const input = document.getElementById('quest-inline-input');
        if (!submitBtn || !input) return;
        
        const newBtn = submitBtn.cloneNode(true);
        submitBtn.parentNode.replaceChild(newBtn, submitBtn);

        newBtn.onclick = async () => {
            const val = document.getElementById('quest-inline-input').value.trim();
            if (val.length < 3) { 
                this.showNotification("Scrie un răspuns mai lung! ✍️", "error");
                return;
            }
            newBtn.disabled = true;
            const originalContent = newBtn.innerHTML;
            newBtn.innerHTML = '<div class="loader-spinner" style="width:15px;height:15px;border-width:2px;margin:0;"></div>';
            await this.handleQuestSubmission(val, newBtn, originalContent);
        };
    },

    handleQuestSubmission: async function(answer, btnElement, originalContent) {
        if (!this.currentUserId) return;
        try {
            const userRef = doc(db, 'home', this.currentUserId);
            const journalEntry = {
                date: new Date().toISOString(),
                answer: answer
            };
            
            await updateDoc(userRef, {
                timeBank: (this.previousTimeBank || 0) + 5,
                lastDailyQuest: serverTimestamp(),
                dailyJournal: arrayUnion(journalEntry) 
            });
            this.toggleQuestUI(true);

            if (window.AchievementEngine) {
                window.AchievementEngine.increment('journalist', 1);
            }

        } catch (error) {
            this.showNotification("Eroare la salvare.", "error");
            if(btnElement) {
                btnElement.disabled = false;
                btnElement.innerHTML = originalContent;
            }
        }
    },

    toggleQuestUI: function(isDone) {
        const activeArea = document.getElementById('quest-active-area');
        const completedArea = document.getElementById('quest-completed-area');
        if (!activeArea || !completedArea) return; 
        if (isDone) {
            activeArea.classList.add('hidden');
            completedArea.classList.remove('hidden');
        } else {
            activeArea.classList.remove('hidden');
            completedArea.classList.add('hidden');
        }
    },
    
    startUserListener: function(user) {
        if (this.userUnsubscribe) this.userUnsubscribe();
        const userRef = doc(db, 'home', user.uid);
        const profileRef = doc(db, 'users_profile', user.uid);

        this.userUnsubscribe = onSnapshot(userRef, async (docSnap) => {
            if (docSnap.exists()) {
                const storedData = docSnap.data();
                let data = storedData;

                if (!user.isAnonymous) {
                    const registeredIdentity =
                        getRegisteredIdentity(user);

                    const repairedData = {
                        ...storedData,
                    };

                    let needsIdentityRepair = false;

                    if (
                        (storedData.email || null) !==
                        (user.email || null)
                    ) {
                        repairedData.email =
                            user.email || null;

                        needsIdentityRepair = true;
                    }

                    if (
                        isAnonymousIdentityName(
                            storedData.displayName
                        )
                    ) {
                        repairedData.displayName =
                            registeredIdentity.displayName;

                        needsIdentityRepair = true;
                    }

                    if (
                        !isUsableProfilePhoto(
                            storedData.photoURL
                        ) &&
                        isUsableProfilePhoto(
                            registeredIdentity.photoURL
                        )
                    ) {
                        repairedData.photoURL =
                            registeredIdentity.photoURL;

                        needsIdentityRepair = true;
                    }

                    data = repairedData;

                    if (needsIdentityRepair) {
                        try {
                            await updateDoc(
                                userRef,
                                {
                                    email:
                                        repairedData.email ||
                                        user.email ||
                                        null,

                                    displayName:
                                        repairedData.displayName,

                                    photoURL:
                                        repairedData.photoURL ||
                                        DEFAULT_PROFILE_AVATAR,

                                    identityRepairedAt:
                                        serverTimestamp(),
                                }
                            );
                        } catch (error) {
                            console.warn(
                                "Home identity repair failed:",
                                error
                            );
                        }
                    }
                }

                this.updatePersonalUI(data); 
                this.handleStreakLogic(userRef, data);
            } else {
                let displayNameToUse;
                let photoUrlToUse =
                    DEFAULT_PROFILE_AVATAR;

                if (user.isAnonymous) {
                    const adjectives = ['Swift', 'Bright', 'Clever', 'Wild', 'Silent', 'Golden', 'Shadow', 'Frost', 'Storm', 'Mystic'];
                    const nouns = ['Panda', 'Eagle', 'Ghost', 'Phoenix', 'Comet', 'Viking', 'Wolf', 'Dragon', 'Raven', 'Titan'];
                    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
                    const noun = nouns[Math.floor(Math.random() * nouns.length)];
                    displayNameToUse = `${adj}${noun}${Math.floor(Math.random() * 1000) + 1}`;
                } else {
                    const registeredIdentity =
                        getRegisteredIdentity(user);

                    displayNameToUse =
                        registeredIdentity.displayName;

                    photoUrlToUse =
                        registeredIdentity.photoURL;
                }

                try {
                    await updateProfile(
                        user,
                        {
                            displayName:
                                displayNameToUse,

                            photoURL:
                                isUsableProfilePhoto(
                                    photoUrlToUse
                                )
                                    ? photoUrlToUse
                                    : null,
                        }
                    );
                } catch(e) {}

                const healingHomeData = {
                    displayName: displayNameToUse,
                    email: user.email || null,
                    photoURL: photoUrlToUse,
                    currentStreak: 0,
                    lastStreakUpdate: new Date(0),
                    lastDailyQuest: null,
                    lastValidActivity: null,
                    timeBank: 30,
                    dailyJournal: [],
                    recentHistory: [],
                    createdAt: serverTimestamp()
                };

                const healingProfileData = {
                    name: displayNameToUse,
                    photoUrl: photoUrlToUse,
                    bio: "Hey there! I am using VibeLink.",
                    website: "",
                    showSuggestions: true,
                    lastUpdated: serverTimestamp()
                };

                try {
                    await setDoc(userRef, healingHomeData, { merge: true });
                    await setDoc(profileRef, healingProfileData, { merge: true });
                } catch(e) {
                    this.updatePersonalUI({ displayName: displayNameToUse, timeBank: 30, currentStreak: 0 });
                }
            }
        });
    },

    updatePersonalUI: function(data) {
        const greetingEl = document.getElementById('user-greeting');
        if (greetingEl) {
            const name = data.displayName || "Utilizator";
            const cleanName = name.length > 15 ? name.split(' ')[0] : name;
            greetingEl.innerHTML = `Salut, ${cleanName}! 👋`;
        }
        
        const streakEl = document.getElementById('user-streak-value');
        const showStreak = data.currentStreak || 0;
        if (streakEl) streakEl.innerText = `${showStreak} Zile`;
        
        const currentTimeBank = data.timeBank || 0;
        const timeEl = document.getElementById('user-timebank-value');
        if (timeEl) timeEl.innerText = `${currentTimeBank} min`;

        this.updateHUD(currentTimeBank, document.getElementById('online-count') ? document.getElementById('online-count').innerText : "0");

        this.previousTimeBank = currentTimeBank;
        
        const history = (data.recentHistory || []).slice().reverse(); 
        this.renderHistory(history);

        const now = new Date();
        const lastQuest = data.lastDailyQuest ? data.lastDailyQuest.toDate() : null;
        let isDone = false;
        if (lastQuest && lastQuest.getDate() === now.getDate() && 
            lastQuest.getMonth() === now.getMonth()) {
            isDone = true;
        }
        this.toggleQuestUI(isDone);
    },
    
    handleStreakLogic: async function(userRef, data) {
        if (!data) return;

        if (this.hasProcessedStreakThisSession) return;

        if (!data.lastDailyQuest && !data.lastValidActivity) return;

        const now = new Date();
        
        const lastQuestDate = data.lastDailyQuest ? data.lastDailyQuest.toDate() : new Date(0);
        const lastChatDate = data.lastValidActivity ? data.lastValidActivity.toDate() : new Date(0);
        
        const lastActivityDate = lastQuestDate > lastChatDate ? lastQuestDate : lastChatDate;
        const isActivityToday = lastActivityDate.toDateString() === now.toDateString();

        if (isActivityToday) {
            let streakLastUpdated = data.lastStreakUpdate ? data.lastStreakUpdate.toDate() : new Date(0);
            const isStreakUpdatedToday = streakLastUpdated.toDateString() === now.toDateString();

            if (!isStreakUpdatedToday) {
                let newStreak = 1;
                const currentStreak = data.currentStreak || 0;

                const yesterday = new Date();
                yesterday.setDate(now.getDate() - 1);
                
                const wasYesterday = streakLastUpdated.toDateString() === yesterday.toDateString();

                if (currentStreak > 0 && wasYesterday) {
                    newStreak = currentStreak + 1;
                }

                this.hasProcessedStreakThisSession = true;

                await updateDoc(userRef, {
                    currentStreak: newStreak,
                    lastStreakUpdate: serverTimestamp()
                });
                
                if (window.AchievementEngine) {
                    window.AchievementEngine.increment('days_streak', 1);

                    const currentDay = now.getDay();
                    if (currentDay === 0 || currentDay === 6) {
                        window.AchievementEngine.increment('weekend_warrior', 1);
                    }
                }

                this.showNotification(`🔥 Streak: ${newStreak} Zile!`, 'reward');
            }
        }
    },

    showNotification: function(message, type = 'success') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast-message ${type}`;
        let icon = type === 'reward' ? '<i class="fa-solid fa-gift"></i>' : (type === 'error' ? '<i class="fa-solid fa-circle-exclamation"></i>' : '<i class="fa-solid fa-circle-check"></i>');
        toast.innerHTML = `${icon} <span>${message}</span>`;
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('toast-out');
            toast.addEventListener('animationend', () => toast.remove());
        }, 4000);
    },

    renderHistory: function(historyArray) {
        const listContainer = document.getElementById('history-list');
        if (!listContainer) return;
        
        listContainer.innerHTML = ''; 
        
        if (!historyArray || historyArray.length === 0) {
            listContainer.innerHTML = `
                <div class="empty-history" style="opacity:0.5; text-align:center; padding:20px;">
                    <i class="fa-regular fa-clock" style="font-size:20px; margin-bottom:5px;"></i>
                    <p style="font-size:12px; margin:0;">Istoricul apare aici.</p>
                </div>`;
        } else {
            historyArray.slice(0, 10).forEach(item => {
                let dateStr = "Recent";
                if(item.date) {
                    const d = new Date(item.date);
                    const now = new Date();
                    const yesterday = new Date();
                    yesterday.setDate(now.getDate() - 1);

                    const isToday = now.toDateString() === d.toDateString();
                    const isYesterday = yesterday.toDateString() === d.toDateString();

                    const hours = d.getHours().toString().padStart(2, '0');
                    const mins = d.getMinutes().toString().padStart(2, '0');

                    if (isToday) {
                        dateStr = `Azi, ${hours}:${mins}`;
                    } else if (isYesterday) {
                        dateStr = `Ieri, ${hours}:${mins}`;
                    } else {
                        dateStr = d.toLocaleDateString('ro-RO') + ` ${hours}:${mins}`;
                    }
                }

                listContainer.innerHTML += `
                    <div class="recent-item">
                        <div class="avatar-small chill"><i class="fa-solid fa-user-secret"></i></div>
                        <div class="recent-info">
                            <span class="r-name">${item.partnerName || "Anonim"}</span>
                            <span class="r-time" style="font-size:11px; opacity:0.7;">
                                <i class="fa-regular fa-calendar"></i> ${dateStr} • 
                                <i class="fa-solid fa-stopwatch"></i> ${item.duration || "0s"}
                            </span>
                        </div>
                    </div>`;
            });
        }
    },
    
    clearRealPresence: async function() {
        this.presenceConnectedUnsubscribe?.();
        this.presenceUsersUnsubscribe?.();
        this.presenceConnectedUnsubscribe = null;
        this.presenceUsersUnsubscribe = null;

        const connectionRef = this.presenceConnectionRef;
        const lastOnlineRef = this.presenceLastOnlineRef;
        const disconnectOperations = [
            ...this.presenceDisconnectOperations,
        ];

        this.presenceConnectionRef = null;
        this.presenceLastOnlineRef = null;
        this.presenceDisconnectOperations = [];
        this.presenceUid = "";

        const [connectionRemoval] = await Promise.allSettled([
            connectionRef ? remove(connectionRef) : Promise.resolve(),
            lastOnlineRef
                ? set(lastOnlineRef, rtdbTimestamp())
                : Promise.resolve(),
        ]);
        const connectionRemoved =
            !connectionRef || connectionRemoval.status === "fulfilled";

        if (connectionRemoval.status === "rejected") {
            console.warn(
                "Current realtime presence could not be removed immediately.",
                connectionRemoval.reason,
            );
        }

        if (connectionRemoved) {
            await Promise.allSettled(
                disconnectOperations.map((operation) => operation.cancel()),
            );
        }
    },

    setupRealPresence: async function(user) {
        if (
            this.presenceUid === user.uid &&
            this.presenceConnectedUnsubscribe
        ) {
            return;
        }

        await this.clearRealPresence();

        const dbRealtime = getDatabase();
        const presenceUid = user.uid;
        const myConnectionsRef = ref(
            dbRealtime,
            `status/${presenceUid}/connections`,
        );
        const lastOnlineRef = ref(
            dbRealtime,
            `status/${presenceUid}/lastOnline`,
        );
        const connectedRef = ref(dbRealtime, ".info/connected");
        const allUsersRef = ref(dbRealtime, "status");
        const accountDeactivatedRef = ref(
            dbRealtime,
            `status/${presenceUid}/accountDeactivated`,
        );

        this.presenceUid = presenceUid;
        this.presenceLastOnlineRef = lastOnlineRef;

        try {
            const lifecycleSnapshot = await get(accountDeactivatedRef);

            if (lifecycleSnapshot.val() === true) {
                await this.clearRealPresence();
                await signOut(auth);
                window.location.replace(
                    "../login/index.html",
                );
                return;
            }
        } catch (error) {
            console.warn(
                "Account lifecycle could not be checked before presence registration.",
                error,
            );
            await this.clearRealPresence();
            return;
        }

        this.presenceConnectedUnsubscribe = onValue(
            connectedRef,
            async (snapshot) => {
                if (snapshot.val() !== true) {
                    this.presenceConnectionRef = null;
                    this.presenceDisconnectOperations = [];
                    return;
                }

                const connectionRef = push(myConnectionsRef);
                const connectionDisconnect = onDisconnect(connectionRef);
                const lastOnlineDisconnect = onDisconnect(lastOnlineRef);

                try {
                    await connectionDisconnect.remove();
                    await lastOnlineDisconnect.set(rtdbTimestamp());

                    if (this.presenceUid !== presenceUid) {
                        await remove(connectionRef);
                        return;
                    }

                    this.presenceConnectionRef = connectionRef;
                    this.presenceDisconnectOperations = [
                        connectionDisconnect,
                        lastOnlineDisconnect,
                    ];

                    await set(connectionRef, {
                        device: "web",
                        connected_at: rtdbTimestamp(),
                    });
                } catch (error) {
                    console.warn("Realtime presence could not be registered.", error);
                }
            },
        );

        this.presenceUsersUnsubscribe = onValue(allUsersRef, (snapshot) => {
            if (!snapshot.exists()) {
                this.updateOnlineStatus(0);
                this.updateHUD(this.previousTimeBank || 0, 0);
                return;
            }

            const allData = snapshot.val();
            let activeUsersCount = 0;

            for (const uid in allData) {
                const presence = allData[uid];

                if (presence?.accountDeactivated === true) {
                    continue;
                }

                const connections = presence?.connections;

                if (connections && Object.keys(connections).length > 0) {
                    activeUsersCount += 1;
                }
            }

            this.updateOnlineStatus(activeUsersCount);
            this.updateHUD(this.previousTimeBank || 0, activeUsersCount);
        });
    },
    
    startContentListeners: function() {
        const trendingRef = doc(db, 'app_data', 'trending');
        this.globalUnsubscribe = onSnapshot(trendingRef, (docSnap) => {
            if (docSnap.exists()) {
                this.renderTrending(docSnap.data().topics || []);
            }
        });
    },
    
    renderTrending: function(trendingArray) {
        const listContainer = document.getElementById('trending-list');
        if (!listContainer) return;
        listContainer.innerHTML = '';
        if (!trendingArray || trendingArray.length === 0) {
             listContainer.innerHTML = `<li class="trend-item"><span class="trend-name">Încă nu sunt date.</span></li>`;
             return;
        }
        trendingArray.forEach((item) => {
            listContainer.innerHTML += `
                <li class="trend-item">
                    <span class="trend-rank">#${item.rank}</span>
                    <span class="trend-name">${item.topic}</span>
                    <span class="trend-vol">🔥 ${item.vol || 'Nou'}</span>
                </li>`;
        });
    },

    ensureGlobalDataExists: async function() {
        try {
            const trendingRef = doc(db, 'app_data', 'trending');
            const trendingSnap = await getDoc(trendingRef);
            if (!trendingSnap.exists()) {
                await setDoc(trendingRef, {
                    topics: [{ rank: 1, topic: "Chill Vibe", vol: "1.2k" }, { rank: 2, topic: "Programare", vol: "850" }]
                });
            }
        } catch (e) {}
    },

    updateOnlineStatus: function(count) {
        const el = document.getElementById('online-count');
        if(el) el.innerText = count;
    }
};

window.VibeLinkPresence = {
    clearCurrentConnection: () =>
        UserHomeLogic.clearRealPresence(),
};

const waitForDOM = () => {
    const btn = document.getElementById('connect-now-btn');
    if (btn) {
        UserHomeLogic.init();
    } else {
        setTimeout(waitForDOM, 50);
    }
};

waitForDOM();
