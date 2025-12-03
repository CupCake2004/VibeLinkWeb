/* frontend/time_management/time_tracker.script.js */

// 1. IMPORTURI (V10.11.1 - Standardul nostru)
import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc, increment } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("⏳ Time Tracker: Connected to user_time ☁️");

const TimeTracker = {
    STORAGE_KEY: 'vibelink_time_data',
    currentUser: null,
    localData: {},
    intervalId: null,

    init: function() {
        // 1. Încărcăm datele locale (sau golim dacă nu există)
        this.localData = this.getAllDataLocal();

        // 2. Ascultăm autentificarea
        if (auth) {
            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    // USER LOGAT -> Sincronizăm cu Cloud
                    this.currentUser = user;
                    console.log(`⏳ Tracker: User ${user.uid} detected. Syncing...`);
                    await this.syncWithCloud();
                } else {
                    // USER DELOGAT -> Oprim sync-ul și resetăm memoria temporară
                    this.currentUser = null;
                    this.localData = {}; // Curățăm datele din memorie ca să nu le vadă următorul
                    localStorage.removeItem(this.STORAGE_KEY); // Ștergem și de pe disc
                    console.log("⏳ Tracker: User logged out. Local data cleared.");
                }
            });
        }

        // 3. Pornim ceasul (dacă nu e deja pornit)
        if (!this.intervalId) {
            this.intervalId = setInterval(() => {
                this.addMinute();
            }, 60000); // 1 minut
        }
    },

    getDateKey: function(date) {
        return date.toISOString().split('T')[0]; // Format: YYYY-MM-DD
    },

    // Funcție critică: Adaugă 1 minut
    addMinute: function() {
        // Dacă nu e nimeni logat, nu numărăm (sau putem număra local, depinde de tine)
        // Aici aleg varianta sigură: Numărăm doar dacă avem un user (chiar și anonim)
        if (!this.currentUser) return;

        const todayKey = this.getDateKey(new Date());
        
        // A. Update Local (Memorie + Storage)
        if (!this.localData[todayKey]) this.localData[todayKey] = 0;
        this.localData[todayKey] += 1;
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.localData));

        // B. Update Cloud (Firestore)
        this.pushMinuteToCloud(todayKey);
        
        // C. Update UI (Dacă utilizatorul se uită la grafic în timp real)
        if (typeof window.initTimeManagement === 'function' && document.getElementById('weekly-chart')) {
            window.initTimeManagement();
        }
    },

    // Trimite incrementul în Cloud
    pushMinuteToCloud: async function(dateKey) {
        if (!this.currentUser || !db) return;
        
        try {
            const docRef = doc(db, "user_time", this.currentUser.uid);
            
            // Folosim increment(1) atomic pentru siguranță
            await setDoc(docRef, {
                [dateKey]: increment(1),
                last_updated: new Date()
            }, { merge: true });
            
        } catch (e) {
            console.error("Time Sync Error:", e);
        }
    },

    // Descarcă tot istoricul din Cloud la login
    syncWithCloud: async function() {
        if (!this.currentUser || !db) return;
        
        try {
            const docRef = doc(db, "user_time", this.currentUser.uid);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                const cloudData = docSnap.data();
                
                // Suprascriem datele locale cu cele din Cloud (sursa adevărului)
                // Filtrăm cheile care nu sunt date (ex: last_updated)
                for (const [key, val] of Object.entries(cloudData)) {
                    if (key.match(/^\d{4}-\d{2}-\d{2}$/)) { // Doar cheile de tip dată YYYY-MM-DD
                        this.localData[key] = val;
                    }
                }
                
                // Salvăm noul adevăr în local
                localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.localData));
                console.log("⏳ Tracker: Synced from Cloud.", this.localData);
                
                // Refresh UI imediat după sync
                if (typeof window.initTimeManagement === 'function') {
                    window.initTimeManagement();
                }
            }
        } catch (e) {
            console.error("Cloud Fetch Error:", e);
        }
    },

    getAllDataLocal: function() {
        const raw = localStorage.getItem(this.STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    },

    // Returnează datele procesate pentru grafic
    getCurrentWeekData: function() {
        const allData = this.localData;
        
        const result = {
            labels: ['Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm', 'Dum'],
            values: [],
            totalAvg: 0,
            today: 0,
            todayIndex: -1
        };

        const now = new Date();
        // Ajustăm indexul zilei (0 = Duminică în JS -> vrem 6)
        let currentDay = now.getDay(); 
        let jsDay = currentDay === 0 ? 6 : currentDay - 1;
        result.todayIndex = jsDay; 

        // Calculăm data de Luni a săptămânii curente
        const monday = new Date(now);
        monday.setDate(now.getDate() - jsDay); 

        let totalSum = 0;
        let daysCounted = 0;

        for (let i = 0; i < 7; i++) {
            const d = new Date(monday);
            d.setDate(monday.getDate() + i);
            
            const key = this.getDateKey(d);
            const minutes = allData[key] || 0;
            
            result.values.push(minutes);
            
            // Calculăm media doar pentru zilele care au trecut (inclusiv azi)
            if (i <= jsDay) {
                totalSum += minutes;
                daysCounted++;
                if (i === jsDay) result.today = minutes;
            }
        }

        result.totalAvg = daysCounted > 0 ? Math.round(totalSum / daysCounted) : 0;
        return result;
    }
};

// Pornire automată
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => TimeTracker.init());
} else {
    TimeTracker.init();
}

window.TimeTracker = TimeTracker;