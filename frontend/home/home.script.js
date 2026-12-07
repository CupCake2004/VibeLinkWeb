import { app, auth, db } from '../login/firebase-config.js';
import { doc, onSnapshot, getDoc, setDoc, updateDoc, serverTimestamp, arrayUnion } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js"; 
import { beforeAuthStateChanged, onAuthStateChanged, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";
import { getDatabase, ref, get, onValue, onDisconnect, set, remove, push, serverTimestamp as rtdbTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

import { ChatController } from './chat.script.js';
import { wireStructuralHome } from './structural-web-gate.mjs';
import { localConversationPilotRequested } from '../app/conversation-pilot.mjs?v=20261009-home-module-recovery';
import { structuralQaOrigin, deviceObservationsCloudQaRequested } from '../app/structural-cloud-qa.mjs';
import { HOME_ENCRYPTED_ANALYSIS_ENABLED, selectEncryptedHomeRoute } from './encrypted-home-route.mjs';

// Existing development routes are unchanged. Ordinary encrypted Home is a
// single per-account choice made before either controller binds this DOM.
const CHAT_V2_UI_ENABLED = localConversationPilotRequested();
const STRUCTURAL_CLOUD_QA = structuralQaOrigin();
const conversationFunctions = CHAT_V2_UI_ENABLED ? getFunctions(app, 'us-central1') : null;
const homeRoute = !CHAT_V2_UI_ENABLED && HOME_ENCRYPTED_ANALYSIS_ENABLED ? await selectEncryptedHomeRoute({
    locationLike: location, authReady: () => auth.authStateReady(), currentUser: () => auth.currentUser,
    readRecovery: async () => (await httpsCallable(getFunctions(app,'us-central1'),
        'getConversationE2eeRecoveryStatePilot',{timeout:6000})({})).data,
}) : {kind:'legacy'};
const ActiveChatController = CHAT_V2_UI_ENABLED || homeRoute.kind==='encrypted'
    ? (await import('./chat-v2.script.js?v=20261204-encrypted-home')).ChatV2Controller
    : homeRoute.kind==='blocked' ? null : ChatController;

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
    walletUnsubscribe: null,
    serverWalletAvailable: null,
    serverWalletStreak: 0,
    serverHistory: null,
    serverHistoryError: false,
    latestHomeData: null,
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
        
        ActiveChatController?.init(() => this.restoreDashboard(), homeRoute.kind==='encrypted'?{encryptedHome:homeRoute}:undefined);
        if(homeRoute.kind==='blocked')this.showEncryptionUnavailable();
        const copyPilotId = document.getElementById('conversation-v2-copy-test-id');
        if (CHAT_V2_UI_ENABLED && copyPilotId) {
            copyPilotId.hidden = false;
            copyPilotId.onclick = async () => {
                const uid = this.currentUserId;
                const status = document.getElementById('conversation-v2-copy-test-id-status');
                if (!uid || !status) return;
                try {
                    await navigator.clipboard.writeText(uid);
                    status.textContent = 'ID copiat. Lipește-l în chatul Codex.';
                } catch (_) {
                    status.textContent = `ID test: ${uid}`;
                }
                status.hidden = false;
            };
        }
        if (!STRUCTURAL_CLOUD_QA) this.startContentListeners();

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
                if (this.currentUserId !== user.uid) this.currentDailyRiddle = null;
                this.currentUserId = user.uid;
                // Local pilot diagnostics only; never rendered or sent to the partner.
                if (CHAT_V2_UI_ENABLED) document.body.dataset.conversationPilotUid = user.uid;
                this.startUserListener(user);
                if (CHAT_V2_UI_ENABLED) void this.loadConversationHistory(user.uid);
                if (!STRUCTURAL_CLOUD_QA) {
                    if (CHAT_V2_UI_ENABLED) await this.loadDailyRiddle();
                    await this.setupRealPresence(user);
                }
                return;
            }

            this.currentUserId = null;
            delete document.body.dataset.conversationPilotUid;
            this.userUnsubscribe?.();
            this.userUnsubscribe = null;
            this.walletUnsubscribe?.();
            this.walletUnsubscribe = null;
            this.serverWalletAvailable = null;
            this.serverWalletStreak = 0;
            this.latestHomeData = null;
            this.serverHistory = null;
            this.serverHistoryError = false;
            this.currentDailyRiddle = null;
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
                if (!ActiveChatController) { this.showEncryptionUnavailable(); return; }
                this.startCinematicExit();
                ActiveChatController.openTimeSelection();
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

    showEncryptionUnavailable: function() {
        const status=document.getElementById('home-encryption-status');
        if(!status)return;
        const en=window.LanguageProvider?.currentLang==='en';
        status.textContent=en?'The encrypted conversation could not be verified. Reload the page to try again.':
            'Conversația criptată nu a putut fi verificată. Reîncarcă pagina pentru a reîncerca.';
        status.hidden=false;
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
        if (CHAT_V2_UI_ENABLED && this.currentUserId)
            void this.loadConversationHistory(this.currentUserId);

        setTimeout(() => {
            if(leftPanel) leftPanel.classList.remove('slide-out-left');
            if(rightPanel) rightPanel.classList.remove('slide-out-right');
        }, 50);
    },

    setDailyTopic: function() {
        const topicEl = document.getElementById('daily-topic-text');
        if (!topicEl) return;
        if (CHAT_V2_UI_ENABLED) {
            topicEl.textContent = 'Se încarcă ghicitoarea zilei…';
            return;
        }
        const now = new Date();
        const start = new Date(now.getFullYear(), 0, 0);
        const diff = now - start;
        const oneDay = 1000 * 60 * 60 * 24;
        const dayOfYear = Math.floor(diff / oneDay);
        const topicIndex = dayOfYear % this.dailyTopics.length;
        topicEl.innerText = `"${this.dailyTopics[topicIndex]}"`;
    },

    loadDailyRiddle: async function() {
        if (STRUCTURAL_CLOUD_QA || !CHAT_V2_UI_ENABLED || !this.currentUserId) return;
        const ownerUid = this.currentUserId;
        const english = window.LanguageProvider?.currentLang === 'en';
        try {
            const result = (await httpsCallable(conversationFunctions,
                'getConversationDailyQuestV2')({ locale: english ? 'en' : 'ro' })).data;
            if (this.currentUserId !== ownerUid || !result?.question?.id) return;
            this.currentDailyRiddle = result;
            this.currentDailyRiddleEnglish = english;
            const label = document.querySelector('.icebreaker-header .ib-label');
            if (label) label.textContent = english ? 'Daily riddle' : 'Ghicitoarea zilei';
            const topic = document.getElementById('daily-topic-text');
            if (topic) topic.textContent = result.question.prompt;
            const input = document.getElementById('quest-inline-input');
            if (input) input.placeholder = english ? 'Number' : 'Numărul';
            this.renderDailyRiddleState(result);
        } catch (error) {
            const topic = document.getElementById('daily-topic-text');
            if (topic) topic.textContent = 'Ghicitoarea nu este disponibilă momentan.';
            const reason = typeof error?.details?.reason === 'string' &&
                /^[a-z0-9-]{1,64}$/u.test(error.details.reason) ? error.details.reason : 'unknown';
            document.body.dataset.dailyRiddleFailure = `${error?.code || 'unknown'}:${reason}`;
            console.warn('Daily riddle unavailable:', error?.code || 'unknown', reason);
        }
    },

    renderDailyRiddleState: function(result) {
        const exhausted = result.solved || result.attemptsUsed >= result.maxAttempts;
        this.toggleQuestUI(exhausted);
        const hint = document.querySelector('#quest-active-area .reward-hint');
        if (hint) hint.textContent = `+5 min · ${Math.max(0, result.maxAttempts - result.attemptsUsed)} ${this.currentDailyRiddleEnglish ? 'attempts left' : 'încercări rămase'}`;
        const badge = document.querySelector('#quest-completed-area .success-badge');
        if (badge) badge.textContent = result.solved ? (this.currentDailyRiddleEnglish ? 'Correct · +5 min' : 'Corect · +5 min') :
            result.legacyCompleted ? (this.currentDailyRiddleEnglish ? 'Today’s reward already claimed' : 'Premiul de azi a fost revendicat') :
                (this.currentDailyRiddleEnglish ? 'No attempts left today' : 'Încercările de azi s-au încheiat');
        const quote = document.querySelector('#quest-completed-area .quote-finish');
        if (quote) quote.textContent = this.currentDailyRiddleEnglish ? 'Come back tomorrow for a new riddle.' :
            'Revino mâine pentru o nouă ghicitoare.';
    },

    initInlineQuest: function() {
        const submitBtn = document.getElementById('submit-quest-inline-btn');
        const input = document.getElementById('quest-inline-input');
        if (!submitBtn || !input) return;
        
        const newBtn = submitBtn.cloneNode(true);
        submitBtn.parentNode.replaceChild(newBtn, submitBtn);

        newBtn.onclick = async () => {
            const val = document.getElementById('quest-inline-input').value.trim();
            if (!CHAT_V2_UI_ENABLED && val.length < 3) {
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
            if (CHAT_V2_UI_ENABLED) {
                if (!this.currentDailyRiddle?.question?.id) throw new Error('daily-riddle-not-ready');
                const result = (await httpsCallable(conversationFunctions,
                    'completeConversationDailyQuestV2')({
                    questionId: this.currentDailyRiddle.question.id, answer })).data;
                this.currentDailyRiddle = { ...this.currentDailyRiddle, ...result,
                    solved: result.correct === true };
                this.renderDailyRiddleState(this.currentDailyRiddle);
                if (!result.correct) this.showNotification(this.currentDailyRiddleEnglish
                    ? result.attemptsUsed >= result.maxAttempts ? 'No attempts left today.' : 'Not quite. Try again.'
                    : result.attemptsUsed >= result.maxAttempts ? 'Nu mai ai încercări azi.' :
                        'Nu este răspunsul corect. Mai încearcă.', 'error');
                if (result.awarded && window.AchievementEngine)
                    window.AchievementEngine.increment('journalist', 1);
                if (btnElement) {
                    btnElement.disabled = false;
                    btnElement.innerHTML = originalContent;
                }
                return;
            }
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
        this.walletUnsubscribe?.();
        this.serverWalletAvailable = null;
        this.serverWalletStreak = 0;
        this.latestHomeData = null;
        this.serverHistory = null;
        this.serverHistoryError = false;
        if (CHAT_V2_UI_ENABLED) this.walletUnsubscribe = onSnapshot(
            doc(db, 'conversation_wallets', user.uid), snapshot => {
                this.serverWalletAvailable = snapshot.exists() ? snapshot.data().availableMinutes : 30;
                this.serverWalletStreak = snapshot.exists() ? snapshot.data().currentStreak || 0 : 0;
                if (this.latestHomeData && this.currentUserId === user.uid)
                    this.updatePersonalUI(this.latestHomeData);
            }, error => console.warn('Could not load V2 Time Bank:', error));
        if (STRUCTURAL_CLOUD_QA) {
            this.latestHomeData = {displayName: user.displayName || 'QA'};
            this.updatePersonalUI(this.latestHomeData);
            return;
        }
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

                this.latestHomeData = data;
                this.updatePersonalUI(data); 
                if (!CHAT_V2_UI_ENABLED) this.handleStreakLogic(userRef, data);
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
            greetingEl.textContent = `Salut, ${cleanName}! 👋`;
        }
        
        const streakEl = document.getElementById('user-streak-value');
        const showStreak = CHAT_V2_UI_ENABLED ? (this.serverWalletStreak || 0) : (data.currentStreak || 0);
        if (streakEl) streakEl.innerText = `${showStreak} Zile`;
        
        const currentTimeBank = CHAT_V2_UI_ENABLED ? (this.serverWalletAvailable ?? 30) : (data.timeBank || 0);
        const timeEl = document.getElementById('user-timebank-value');
        if (timeEl) timeEl.innerText = `${currentTimeBank} min`;

        this.updateHUD(currentTimeBank, document.getElementById('online-count') ? document.getElementById('online-count').innerText : "0");

        this.previousTimeBank = currentTimeBank;
        
        this.renderCurrentHistory();

        const now = new Date();
        const lastQuest = data.lastDailyQuest ? data.lastDailyQuest.toDate() : null;
        let isDone = false;
        if (lastQuest && (CHAT_V2_UI_ENABLED
            ? lastQuest.toISOString().slice(0, 10) === now.toISOString().slice(0, 10)
            : lastQuest.getDate() === now.getDate() && lastQuest.getMonth() === now.getMonth())) {
            isDone = true;
        }
        if (!CHAT_V2_UI_ENABLED) this.toggleQuestUI(isDone);
        else if (this.currentDailyRiddle) this.renderDailyRiddleState(this.currentDailyRiddle);
    },
    
    handleStreakLogic: async function(userRef, data) {
        if (!data) return;

        if (this.hasProcessedStreakThisSession) return;

        // Daily journaling earns Time Bank, but it is not a conversation streak.
        if (!data.lastValidActivity) return;

        const now = new Date();
        
        const lastChatDate = data.lastValidActivity ? data.lastValidActivity.toDate() : new Date(0);
        const isActivityToday = lastChatDate.toDateString() === now.toDateString();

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
        toast.innerHTML = icon;
        const label = document.createElement('span');
        label.textContent = String(message);
        toast.appendChild(label);
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('toast-out');
            toast.addEventListener('animationend', () => toast.remove());
        }, 4000);
    },

    loadConversationHistory: async function(uid) {
        if (!CHAT_V2_UI_ENABLED || !uid || deviceObservationsCloudQaRequested()) return;
        try {
            const result = (await httpsCallable(conversationFunctions,
                'getConversationHistoryV2')({})).data;
            if (this.currentUserId !== uid) return;
            if (result?.schemaVersion !== 1 || !Array.isArray(result.entries))
                throw new Error('invalid-conversation-history');
            this.serverHistory = result.entries.filter(item =>
                Number.isSafeInteger(item.startedAtMs) &&
                Number.isSafeInteger(item.endedAtMs) &&
                Number.isSafeInteger(item.durationSeconds) && item.durationSeconds >= 0
            ).map(item => ({ date: item.startedAtMs, partnerName: 'Anonim',
                duration: `${Math.floor(item.durationSeconds / 60)} min ${item.durationSeconds % 60} sec` }));
            this.serverHistoryError = false;
        } catch (error) {
            if (this.currentUserId !== uid) return;
            this.serverHistory = null;
            this.serverHistoryError = true;
            console.warn('Could not load V2 conversation history:', error?.code || 'unknown');
        }
        this.renderCurrentHistory();
    },

    renderCurrentHistory: function() {
        const legacy = Array.isArray(this.latestHomeData?.recentHistory)
            ? [...this.latestHomeData.recentHistory].reverse() : [];
        const combined = CHAT_V2_UI_ENABLED && Array.isArray(this.serverHistory)
            ? [...this.serverHistory, ...legacy] : legacy;
        combined.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
        this.renderHistory(combined);
    },

    renderHistory: function(historyArray) {
        const listContainer = document.getElementById('history-list');
        if (!listContainer) return;
        
        listContainer.innerHTML = ''; 
        
        if (CHAT_V2_UI_ENABLED && this.serverHistoryError) {
            const warning = document.createElement('p');
            warning.className = 'history-load-error';
            warning.textContent = 'Istoricul conversațiilor nu poate fi încărcat momentan.';
            listContainer.appendChild(warning);
        }
        if (!historyArray || historyArray.length === 0) {
            listContainer.insertAdjacentHTML('beforeend', `
                <div class="empty-history" style="opacity:0.5; text-align:center; padding:20px;">
                    <i class="fa-regular fa-clock" style="font-size:20px; margin-bottom:5px;"></i>
                    <p style="font-size:12px; margin:0;">Istoricul apare aici.</p>
                </div>`);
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

                const row = document.createElement('div');
                row.innerHTML = `
                    <div class="recent-item">
                        <div class="avatar-small chill"><i class="fa-solid fa-user-secret"></i></div>
                        <div class="recent-info">
                            <span class="r-name"></span>
                            <span class="r-time" style="font-size:11px; opacity:0.7;">
                                <i class="fa-regular fa-calendar"></i> <span class="r-date"></span> •
                                <i class="fa-solid fa-stopwatch"></i> <span class="r-duration"></span>
                            </span>
                        </div>
                    </div>`;
                row.querySelector('.r-name').textContent = item.partnerName || 'Anonim';
                row.querySelector('.r-date').textContent = dateStr;
                row.querySelector('.r-duration').textContent = item.duration || '0 sec';
                listContainer.appendChild(row.firstElementChild);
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
            const data = docSnap.exists() ? docSnap.data() : null;
            this.latestTrending = data;
            this.renderTrending(data?.schemaVersion === 2 &&
                data.day === new Date().toISOString().slice(0, 10) ? data.topics : []);
        });
        // The day may change without a Firestore update.
        this.trendingDayTimer ||= setInterval(() => {
            const data = this.latestTrending;
            const today = new Date().toISOString().slice(0, 10);
            this.renderTrending(data?.schemaVersion === 2 &&
                data.day === today ? data.topics : []);
            if (CHAT_V2_UI_ENABLED && this.currentUserId &&
                this.currentDailyRiddle?.day !== today) void this.loadDailyRiddle();
        }, 60000);
    },
    
    renderTrending: function(trendingArray) {
        const listContainer = document.getElementById('trending-list');
        if (!listContainer) return;
        listContainer.replaceChildren();
        const topics = Array.isArray(trendingArray) ? trendingArray : [];
        if (topics.length === 0) {
            const empty = document.createElement('li');
            empty.className = 'trend-item';
            empty.textContent = window.LanguageProvider?.currentLang === 'en'
                ? 'Not enough conversations for Trending yet.'
                : 'Încă nu sunt suficiente conversații pentru Trending.';
            listContainer.append(empty);
            return;
        }
        topics.forEach((item, index) => {
            if (typeof item?.topic !== 'string' || typeof item?.labelEn !== 'string' ||
                !Number.isSafeInteger(item?.rooms) || item.rooms < 3) return;
            const english = window.LanguageProvider?.currentLang === 'en';
            const row = document.createElement('li');
            row.className = 'trend-item';
            for (const [className, value] of [
                ['trend-rank', `#${index + 1}`], ['trend-name', english ? item.labelEn : item.topic],
                ['trend-vol', `🔥 ${item.rooms} ${english ? 'conversations' : 'conversații'}`]
            ]) {
                const span = document.createElement('span');
                span.className = className;
                span.textContent = value;
                row.append(span);
            }
            listContainer.append(row);
        });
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
        // initButtons replaces the original node when it binds the legacy chat.
        wireStructuralHome(document.getElementById('connect-now-btn'));
    } else {
        setTimeout(waitForDOM, 50);
    }
};

waitForDOM();
