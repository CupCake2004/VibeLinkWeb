/* frontend/home/home.script.js */

import { auth, db } from '../login/firebase-config.js'; 
import { doc, onSnapshot, getDoc, setDoc, updateDoc, serverTimestamp, arrayUnion } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js"; 
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, onValue, onDisconnect, set, remove, serverTimestamp as rtdbTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

// 🔥 IMPORTĂM NOUL MODUL DE CHAT
import { ChatController } from './chat.script.js';

console.log("🏠 Home Script: WAITING FOR DOM... 🟡");

const AppConfig = {
    APP_SEASON: "Season 1", 
};

const UserHomeLogic = {
    userUnsubscribe: null, 
    previousTimeBank: null, 
    currentUserId: null, 
    isInitialized: false, 

    dailyTopics: [
        "Ce te-a făcut să zâmbești astăzi?",
        "Care a fost cea mai mare provocare depășită azi?",
        "Un lucru nou pe care l-ai învățat azi?",
        "Cum ți-ai descrie starea de spirit într-un cuvânt?",
        "Pentru ce ești recunoscător astăzi?",
        "Ce ai schimba la ziua de azi dacă ai putea?",
        "Cine te-a inspirat astăzi și de ce?",
        "Care a fost momentul tău de liniște azi?",
        "Ce așteptări ai pentru ziua de mâine?",
        "O melodie care descrie ziua ta?",
        "Ce faptă bună ai făcut azi (chiar și mică)?",
        "Ce culoare ar avea ziua ta de azi?",
        "Cu cine ți-ar fi plăcut să vorbești azi?",
        "Un obiect care a fost important pentru tine azi?",
        "Ce ți-a dat energie astăzi?"
    ],

    // --- 1. INITIALIZARE ---
    init: function() {
        // Dacă am inițializat deja, ne oprim (protecție dublă)
        if (this.isInitialized) return;
        
        // 🔥 VERIFICARE CRITICĂ: Dacă nu găsim elementele, nu are sens să continuăm.
        // Scriptul de start de jos se asigură că ajungem aici doar când elementele există.
        const greetingEl = document.getElementById('user-greeting');
        const connectBtn = document.getElementById('connect-now-btn');

        if (!greetingEl || !connectBtn) {
            console.warn("⚠️ Elementele Home nu sunt gata. Se reîncearcă...");
            return;
        }

        this.isInitialized = true;
        console.log("🚀 UserHomeLogic: START! (Elements found)");

        const seasonEl = document.getElementById('app-season');
        if(seasonEl) seasonEl.innerText = AppConfig.APP_SEASON;

        this.setDailyTopic();
        this.injectChatHUD();

        // Inițializăm butoanele și chat-ul
        this.initButtons();
        this.initInlineQuest(); 
        
        ChatController.init(() => this.restoreDashboard()); 

        this.ensureGlobalDataExists(); 
        this.startContentListeners();

        // Ascultăm userul Firebase
        onAuthStateChanged(auth, async (user) => {
            if (user) {
                this.currentUserId = user.uid;
                this.startUserListener(user);
                this.setupRealPresence(user);
            }
        });
    },

    // --- 🏗️ HUD GLOBAL ---
    injectChatHUD: function() {
        if(document.querySelector('.chat-hud')) return;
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
        document.body.insertAdjacentHTML('afterbegin', hudHTML);
    },

    updateHUD: function(timeBank, onlineCount) {
        const hudTime = document.getElementById('hud-timebank');
        const hudOnline = document.getElementById('hud-online');
        if(hudTime) hudTime.innerText = `${timeBank} min`;
        if(hudOnline) hudOnline.innerText = onlineCount;
    },

    // --- 🚀 TRANZIȚII ---
    initButtons: function() {
        const connectBtn = document.getElementById('connect-now-btn');
        if (connectBtn) {
            // Curățăm listenerii vechi (cloneNode) pentru a evita duplicate la reîncărcări SPA
            const newBtn = connectBtn.cloneNode(true);
            connectBtn.parentNode.replaceChild(newBtn, connectBtn);
            
            newBtn.onclick = () => {
                console.log("🖱️ Click Start Chat");
                this.startCinematicExit();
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

        ChatController.startMatchmaking(); 
    },

    restoreDashboard: function() {
        const dashboard = document.querySelector('.fixed-dashboard-grid');
        const leftPanel = document.querySelector('.left-panel');
        const rightPanel = document.querySelector('.right-panel');
        const hudBar = document.getElementById('chat-hud-bar');

        if(hudBar) hudBar.classList.remove('visible');
        if(dashboard) dashboard.classList.remove('hidden');

        setTimeout(() => {
            if(leftPanel) leftPanel.classList.remove('slide-out-left');
            if(rightPanel) rightPanel.classList.remove('slide-out-right');
        }, 50);
    },

    // --- LOGICA DE BAZĂ (Jurnal, Firebase) ---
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
        
        // Clone pentru a curăța listeneri vechi
        const newBtn = submitBtn.cloneNode(true);
        submitBtn.parentNode.replaceChild(newBtn, submitBtn);

        newBtn.onclick = async () => {
            const val = document.getElementById('quest-inline-input').value.trim(); // Recitim inputul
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
            const docSnap = await getDoc(userRef);
            if (!docSnap.exists()) return;
            const data = docSnap.data();
            const now = new Date();
            const lastQuest = data.lastDailyQuest ? data.lastDailyQuest.toDate() : null;
            let alreadyDoneToday = false;
            if (lastQuest) {
                const isSameDay = lastQuest.getDate() === now.getDate() && 
                                  lastQuest.getMonth() === now.getMonth() && 
                                  lastQuest.getFullYear() === now.getFullYear();
                if (isSameDay) alreadyDoneToday = true;
            }
            if (alreadyDoneToday) {
                this.showNotification("Ai scris deja în jurnal azi. 📖", "warning");
                if(btnElement) {
                    btnElement.disabled = false;
                    btnElement.innerHTML = originalContent;
                }
            } else {
                const questionEl = document.getElementById('daily-topic-text');
                const journalEntry = {
                    date: new Date().toISOString(),
                    question: questionEl ? questionEl.innerText : "Jurnal",
                    answer: answer
                };
                await updateDoc(userRef, {
                    timeBank: (data.timeBank || 0) + 5,
                    lastDailyQuest: serverTimestamp(),
                    dailyJournal: arrayUnion(journalEntry) 
                });
                this.toggleQuestUI(true);
            }
        } catch (error) {
            console.error("Eroare Quest:", error);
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
        this.userUnsubscribe = onSnapshot(userRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                this.updatePersonalUI(data); 
                this.handleStreakLogic(userRef, data);
            } else {
                this.createInitialUserDoc(userRef, user);
            }
        });
    },
    
    createInitialUserDoc: async function(userRef, user) {
        try {
            await setDoc(userRef, {
                displayName: user.displayName || user.email.split('@')[0],
                currentStreak: 0,
                lastStreakUpdate: serverTimestamp(),
                timeBank: 30, 
                dailyJournal: [], 
                recentHistory: []
            });
        } catch (e) { console.error("Err Create:", e); }
    },

    updatePersonalUI: function(data) {
        const greetingEl = document.getElementById('user-greeting');
        if (greetingEl) {
            const name = data.displayName || "Utilizator";
            const cleanName = name.length > 15 ? name.split(' ')[0] : name;
            greetingEl.innerHTML = `Salut, ${cleanName}! 👋`;
        }
        const streakEl = document.getElementById('user-streak-value');
        if (streakEl) streakEl.innerText = `${data.currentStreak || 0} Zile`;
        
        const currentTimeBank = data.timeBank || 0;
        const timeEl = document.getElementById('user-timebank-value');
        if (timeEl) timeEl.innerText = `${currentTimeBank} min`;

        this.updateHUD(currentTimeBank, document.getElementById('online-count') ? document.getElementById('online-count').innerText : "0");

        if (this.previousTimeBank !== null && currentTimeBank > this.previousTimeBank) {
            const diff = currentTimeBank - this.previousTimeBank;
            if(diff > 0) this.showNotification(`Ai primit +${diff} minute! 🎉`, 'reward');
        }
        this.previousTimeBank = currentTimeBank;
        const history = data.recentHistory || []; 
        this.renderHistory(history);
        const now = new Date();
        const lastQuest = data.lastDailyQuest ? data.lastDailyQuest.toDate() : null;
        let isDone = false;
        if (lastQuest && lastQuest.getDate() === now.getDate() && 
            lastQuest.getMonth() === now.getMonth() && 
            lastQuest.getFullYear() === now.getFullYear()) {
            isDone = true;
        }
        this.toggleQuestUI(isDone);
    },
    
    handleStreakLogic: async function(userRef, data) {
        const now = new Date();
        const lastLoginTimestamp = data.lastStreakUpdate ? data.lastStreakUpdate.toDate() : null;
        if (!lastLoginTimestamp) return;
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const lastDate = new Date(lastLoginTimestamp.getFullYear(), lastLoginTimestamp.getMonth(), lastLoginTimestamp.getDate());
        const diffTime = Math.abs(today - lastDate);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
        if (diffDays > 1) {
            await updateDoc(userRef, { currentStreak: 0 });
        } 
    },

    showNotification: function(message, type = 'success') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast-message ${type}`;
        let icon = type === 'reward' ? '<i class="fa-solid fa-gift"></i>' : (type === 'error' ? '<i class="fa-solid fa-circle-exclamation"></i>' : '<i class="fa-solid fa-check-circle"></i>');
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
            listContainer.innerHTML = `<div class="empty-history"><i class="fa-regular fa-comments"></i><p>Nicio conexiune recentă.</p></div>`;
        } else {
            historyArray.forEach(item => {
                listContainer.innerHTML += `
                    <div class="recent-item">
                        <div class="avatar-small chill"><i class="fa-solid fa-mug-hot"></i></div>
                        <div class="recent-info">
                            <span class="r-name">${item.partnerName || "Anonim"}</span>
                            <span class="r-time">${item.date || "Recent"} • ${item.duration || "0m"}</span>
                        </div>
                        <button class="icon-btn-small"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>`;
            });
        }
    },
    
    setupRealPresence: function(user) {
        const dbRealtime = getDatabase(); 
        const myConnectionsRef = ref(dbRealtime, `status/${user.uid}`);
        const connectedRef = ref(dbRealtime, '.info/connected');
        onValue(connectedRef, (snap) => {
            if (snap.val() === true) {
                onDisconnect(myConnectionsRef).remove();
                set(myConnectionsRef, { state: 'online', last_seen: rtdbTimestamp(), device: 'web' });
            }
        });
        const allUsersRef = ref(dbRealtime, 'status');
        onValue(allUsersRef, (snap) => {
            if (snap.exists()) {
                const count = Object.keys(snap.val()).length;
                this.updateOnlineStatus(count);
                this.updateHUD(this.previousTimeBank || 0, count);
            } else {
                this.updateOnlineStatus(0);
            }
        });
    },
    
    startContentListeners: function() {
        const trendingRef = doc(db, 'app_data', 'trending');
        this.globalUnsubscribe = onSnapshot(trendingRef, (docSnap) => {
            if (docSnap.exists()) {
                this.renderTrending(docSnap.data().topics || []);
            }
        }, (err) => console.log("Trending gol sau eroare:", err));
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
        } catch (e) { console.error(e); }
    },

    updateOnlineStatus: function(count) {
        const el = document.getElementById('online-count');
        if(el) el.innerText = count;
    }
};

// 🔥 FIX FINAL PENTRU PRIMA ÎNCĂRCARE
// Această funcție încearcă să găsească elementele de 10 ori pe secundă până când apar.
const waitForDOM = () => {
    const btn = document.getElementById('connect-now-btn');
    if (btn) {
        // Elementele sunt aici! Pornim.
        UserHomeLogic.init();
    } else {
        // Elementele nu sunt încă aici. Mai încercăm în 50ms.
        setTimeout(waitForDOM, 50);
    }
};

// Pornim bucla de căutare
waitForDOM();