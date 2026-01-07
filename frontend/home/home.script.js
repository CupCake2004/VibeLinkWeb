/* frontend/home/home.script.js */

import { auth, db } from '../login/firebase-config.js'; 
import { doc, onSnapshot, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

// --- IMPORTURI NOI PENTRU PREZENȚĂ REALĂ (Realtime Database) ---
import { getDatabase, ref, onValue, onDisconnect, set, remove, serverTimestamp as rtdbTimestamp } 
from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

console.log("🏠 Home Script: REAL ONLINE PRESENCE 🟢");

const AppConfig = {
    APP_SEASON: "Season 1", 
};

const UserHomeLogic = {
    userUnsubscribe: null, 
    globalUnsubscribe: null,
    
    // Referințe pentru Realtime DB
    rtdb: null,
    userStatusRef: null,

    init: function() {
        console.log("🚀 Home Logic: START...");
        
        if (!document.getElementById('user-greeting')) return;

        const seasonEl = document.getElementById('app-season');
        if (seasonEl) seasonEl.innerText = AppConfig.APP_SEASON;

        this.initButtons();
        this.ensureGlobalDataExists(); // Doar pentru Trending acum

        // Pornim ascultătorii Firestore (Trending, Profil)
        this.startContentListeners();

        onAuthStateChanged(auth, async (user) => {
            if (user) {
                // 1. Ascultăm datele profilului (Firestore)
                this.startUserListener(user);

                // 2. ACTIVĂM SISTEMUL DE PREZENȚĂ REALĂ (Realtime DB)
                this.setupRealPresence(user);
            }
        });
    },

    // --- SISTEMUL REAL DE "ONLINE USERS" ---
    setupRealPresence: function(user) {
        // Inițializăm baza de date Realtime
        const dbRealtime = getDatabase(); 
        
        // Referința către starea conexiunii mele
        const myConnectionsRef = ref(dbRealtime, `status/${user.uid}`);
        
        // Referința către fișierul special ".info/connected"
        // (Asta e o chestie internă Firebase care ne zice dacă avem net)
        const connectedRef = ref(dbRealtime, '.info/connected');

        // Ascultăm starea conexiunii
        onValue(connectedRef, (snap) => {
            if (snap.val() === true) {
                // SUNTEM CONECTAȚI!
                
                // 1. Spunem serverului: "Când mă deconectez (închid tab-ul), ȘTERGE-MĂ!"
                onDisconnect(myConnectionsRef).remove();

                // 2. Ne scriem prezența ACUM: "Sunt online"
                set(myConnectionsRef, {
                    state: 'online',
                    last_seen: rtdbTimestamp(),
                    device: 'web'
                });
            }
        });

        // --- NUMĂRĂTOAREA REALĂ A TUTUROR ---
        // Ascultăm folderul "status" unde se scriu toți userii online
        const allUsersRef = ref(dbRealtime, 'status');
        
        onValue(allUsersRef, (snap) => {
            if (snap.exists()) {
                // Primim un obiect cu toți userii online
                const users = snap.val();
                // Numărăm cheile (ID-urile)
                const realCount = Object.keys(users).length;
                
                console.log(`🟢 Realtime Count: ${realCount} users online`);
                this.updateOnlineStatus(realCount);
            } else {
                this.updateOnlineStatus(0);
            }
        });
    },

    ensureGlobalDataExists: async function() {
        // Doar Trending mai e relevant aici, Stats le luăm live
        try {
            const trendingRef = doc(db, 'app_data', 'trending');
            const trendingSnap = await getDoc(trendingRef);
            if (!trendingSnap.exists()) {
                await setDoc(trendingRef, {
                    topics: [
                        { rank: 1, topic: "Chill Vibe", vol: "1.2k" },
                        { rank: 2, topic: "Programare", vol: "850" }
                    ]
                });
            }
        } catch (e) { console.error(e); }
    },

    initButtons: function() {
        const modeButtons = document.querySelectorAll('.mode-mini');
        modeButtons.forEach(btn => {
            btn.addEventListener('click', (e) => {
                modeButtons.forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
            });
        });
    },

    // --- FIRESTORE LISTENERS (Conținut) ---

    startUserListener: function(user) {
        if (this.userUnsubscribe) this.userUnsubscribe();
        const userRef = doc(db, 'home', user.uid);

        this.userUnsubscribe = onSnapshot(userRef, (docSnap) => {
            if (docSnap.exists()) {
                this.updatePersonalUI(docSnap.data()); 
            }
        });
    },

    startContentListeners: function() {
        // TRENDING (Firestore)
        const trendingRef = doc(db, 'app_data', 'trending');
        this.globalUnsubscribe = onSnapshot(trendingRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                this.renderTrending(data.topics || []);
            }
        });
    },

    // --- RENDERERS ---

    updatePersonalUI: function(data) {
        const greetingEl = document.getElementById('user-greeting');
        if (greetingEl) {
            const name = data.displayName || "Utilizator";
            const cleanName = name.length > 15 ? name.split(' ')[0] : name;
            greetingEl.innerHTML = `Salut, ${cleanName}! 👋`;
        }

        const streakEl = document.getElementById('user-streak-value');
        const timeEl = document.getElementById('user-timebank-value');
        
        if (streakEl) streakEl.innerText = `${data.currentStreak || 0} Zile`;
        if (timeEl) timeEl.innerText = `${data.timeBank || 0} min`;

        const history = data.recentHistory || []; 
        this.renderHistory(history);
    },

    renderHistory: function(historyArray) {
        const listContainer = document.getElementById('history-list');
        if (!listContainer) return;
        listContainer.innerHTML = ''; 

        if (!historyArray || historyArray.length === 0) {
            listContainer.innerHTML = `
                <div class="empty-history">
                    <i class="fa-regular fa-comments"></i>
                    <p>Nicio conexiune recentă.</p>
                </div>
            `;
        } else {
            historyArray.forEach(item => {
                const itemHTML = `
                    <div class="recent-item">
                        <div class="recent-info">
                            <span class="r-name">${item.partnerName || "Anonim"}</span>
                            <span class="r-time">${item.date || "Recent"} • ${item.duration || "0m"}</span>
                        </div>
                        <button class="icon-btn-small"><i class="fa-solid fa-chevron-right"></i></button>
                    </div>
                `;
                listContainer.innerHTML += itemHTML;
            });
        }
    },

    renderTrending: function(trendingArray) {
        const listContainer = document.getElementById('trending-list');
        if (!listContainer) return;
        listContainer.innerHTML = '';

        const trendInfoText = document.querySelector('.trend-info strong');
        if (trendInfoText && trendingArray.length > 0) {
            trendInfoText.innerText = `"${trendingArray[0].topic}"`;
        }

        if (!trendingArray || trendingArray.length === 0) {
             listContainer.innerHTML = `<li class="trend-item"><span class="trend-name">Încă nu sunt date.</span></li>`;
             return;
        }

        trendingArray.forEach((item) => {
            const html = `
                <li class="trend-item">
                    <span class="trend-rank">#${item.rank}</span>
                    <span class="trend-name">${item.topic}</span>
                    <span class="trend-vol">🔥 ${item.vol || 'Nou'}</span>
                </li>
            `;
            listContainer.innerHTML += html;
        });
    },

    updateOnlineStatus: function(count) {
        const el = document.getElementById('online-count');
        if(el) {
            // Afișăm numărul real
            el.innerText = count;
            
            // Dacă vrei să pari "mare" la început când ai puțini useri,
            // poți face un truc mic aici (ex: count + 50). 
            // Dar acum afișează strict REALUL.
        }
    }
};

window.initHome = function() {
    setTimeout(() => { UserHomeLogic.init(); }, 50);
};

if (document.getElementById('user-greeting')) {
    UserHomeLogic.init();
}