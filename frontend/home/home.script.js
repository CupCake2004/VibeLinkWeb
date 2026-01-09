/* frontend/home/home.script.js */

import { auth, db } from '../login/firebase-config.js'; 
import { doc, onSnapshot, getDoc, setDoc, updateDoc, serverTimestamp, arrayUnion } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js"; 
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, onValue, onDisconnect, set, remove, serverTimestamp as rtdbTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

console.log("🏠 Home Script: FIXED DUPLICATES & NOTIFICATIONS 🟢");

const AppConfig = {
    APP_SEASON: "Season 1", 
};

const UserHomeLogic = {
    userUnsubscribe: null, 
    globalUnsubscribe: null, 
    previousTimeBank: null, 
    currentUserId: null, 
    
    // 🔥 Flag nou ca să știm dacă am inițializat deja butoanele (Anti-Dublare)
    listenersInitialized: false, 

    init: function() {
        // Verificăm elementele critice
        if (!document.getElementById('user-greeting')) return;
        
        const seasonEl = document.getElementById('app-season');
        if(seasonEl) seasonEl.innerText = AppConfig.APP_SEASON;

        // Pornim ascultătorii doar o singură dată!
        if (!this.listenersInitialized) {
            this.initButtons();
            this.initInlineQuest(); 
            this.listenersInitialized = true; // Marcăm că am făcut asta
        }

        this.ensureGlobalDataExists(); 
        this.startContentListeners();

        onAuthStateChanged(auth, async (user) => {
            if (user) {
                this.currentUserId = user.uid;
                this.startUserListener(user);
                this.setupRealPresence(user);
            }
        });
    },

    // --- 🧊 SISTEMUL DE JURNAL INLINE (FIXED) ---
    initInlineQuest: function() {
        const submitBtn = document.getElementById('submit-quest-inline-btn');
        const input = document.getElementById('quest-inline-input');

        if (!submitBtn || !input) return;

        // 🔥 FOLOSIM .onclick PENTRU A SUPRASCRIE ORICE ASCULTĂTOR VECHI (Anti-Dublare 100%)
        submitBtn.onclick = async () => {
            const answer = input.value.trim();
            if (answer.length < 3) { 
                this.showNotification("Scrie un răspuns mai lung! ✍️", "error");
                return;
            }
            
            // Blocăm butonul imediat
            submitBtn.disabled = true;
            const originalContent = submitBtn.innerHTML;
            submitBtn.innerHTML = '<div class="loader-spinner" style="width:15px;height:15px;border-width:2px;margin:0;"></div>';

            await this.handleQuestSubmission(answer, submitBtn, originalContent);
        };
    },

    handleQuestSubmission: async function(answer, btnElement, originalContent) {
        if (!this.currentUserId) return;
        try {
            const userRef = doc(db, 'home', this.currentUserId);
            const docSnap = await getDoc(userRef);
            
            if (!docSnap.exists()) return;
            const data = docSnap.data();

            // Verificare dublă pe client (pentru siguranță)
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
                // Resetăm butonul că nu s-a trimis nimic
                if(btnElement) {
                    btnElement.disabled = false;
                    btnElement.innerHTML = originalContent;
                }
            } else {
                // ✅ SALVARE FIREBASE
                const questionEl = document.getElementById('daily-topic-text');
                const questionText = questionEl ? questionEl.innerText : "Jurnal Zilnic";

                const journalEntry = {
                    date: new Date().toISOString(),
                    question: questionText,
                    answer: answer
                };

                // 🔥 Facem update-ul. 
                // NOTĂ: Nu mai trimitem notificare AICI. O lăsăm pe cea automată din updatePersonalUI să facă treaba.
                await updateDoc(userRef, {
                    timeBank: (data.timeBank || 0) + 5,
                    lastDailyQuest: serverTimestamp(),
                    dailyJournal: arrayUnion(journalEntry) 
                });
                
                // Doar ascundem inputul. Notificarea vine singură când simte banii.
                this.toggleQuestUI(true);
            }
        } catch (error) {
            console.error("Eroare Quest:", error);
            this.showNotification("Eroare la salvare.", "error");
            // Reactivăm butonul doar la eroare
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
    
    // --- FIRESTORE LISTENERS ---
    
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
        }, (error) => console.error("Err User:", error));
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

        // --- 🔔 LOGICA DE NOTIFICARE (SINGURA ȘI UNICA) ---
        // Verificăm "previousTimeBank !== null" ca să nu dăm notif la prima încărcare a paginii
        if (this.previousTimeBank !== null && currentTimeBank > this.previousTimeBank) {
            const diff = currentTimeBank - this.previousTimeBank;
            // Afișăm notificare DOAR dacă diferența e pozitivă
            if(diff > 0) {
                this.showNotification(`Ai primit +${diff} minute! 🎉`, 'reward');
            }
        }
        
        // Actualizăm memoria
        this.previousTimeBank = currentTimeBank;

        const history = data.recentHistory || []; 
        this.renderHistory(history);

        // Verificăm Jurnalul pentru UI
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
                this.updateOnlineStatus(Object.keys(snap.val()).length);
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
    
    initButtons: function() {
        const buttons = document.querySelectorAll('.mode-mini');
        if(buttons) {
            buttons.forEach(btn => {
                // Folosim onclick pentru a suprascrie (anti-dublare)
                btn.onclick = (e) => {
                    buttons.forEach(b => b.classList.remove('active'));
                    e.currentTarget.classList.add('active');
                };
            });
        }
    },

    updateOnlineStatus: function(count) {
        const el = document.getElementById('online-count');
        if(el) el.innerText = count;
    }
};

window.initHome = function() { 
    // Folosim o mică întârziere și un flag extern ca extra protecție
    if(!window.homeInitialized) {
        setTimeout(() => { UserHomeLogic.init(); }, 100); 
        window.homeInitialized = true;
    }
};

if (document.getElementById('user-greeting')) { UserHomeLogic.init(); }