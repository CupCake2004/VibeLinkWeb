/* frontend/time_management/time_tracker.script.js */

// 1. IMPORTURI (V10.11.1 - Standardul nostru)
import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc, increment } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("⏳ Time Tracker: Connected to user_time ☁️");

const TimeTracker = {
    // NU mai folosim o cheie fixă. Cheia va fi dinamică pe baza ID-ului userului.
    baseStorageKey: 'vibelink_time_', 
    currentUser: null,
    localData: {},
    intervalId: null,

    init: function() {
        // NU încărcăm nimic la start. Așteptăm să vedem CINE e logat.
        this.localData = {};

        // 2. Ascultăm autentificarea
        if (auth) {
            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    // === USER LOGAT (Google sau Anonim) ===
                    this.currentUser = user;
                    console.log(`⏳ Tracker: User identified (${user.isAnonymous ? 'Anon' : 'Registered'}). ID: ${user.uid}`);

                    // A. Încărcăm datele locale SPECIFICE acestui user (dacă există)
                    // Pentru Anonim nou, asta va returna {} (gol), deci începe de la 0.
                    this.localData = this.loadDataForUser(user.uid);

                    // B. Încercăm să aducem date din Cloud (dacă există)
                    await this.syncWithCloud();
                } else {
                    // === USER DELOGAT ===
                    this.currentUser = null;
                    this.localData = {}; // Resetăm memoria RAM
                    console.log("⏳ Tracker: No user. Tracker paused.");
                    
                    // Actualizăm interfața să arate 0
                    if (typeof window.initTimeManagement === 'function') {
                        window.initTimeManagement();
                    }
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

    // Generează cheia unică de stocare: "vibelink_time_IDUL_UTILIZATORULUI"
    getUserStorageKey: function(uid) {
        return this.baseStorageKey + uid;
    },

    // Încarcă datele doar pentru userul curent
    loadDataForUser: function(uid) {
        const key = this.getUserStorageKey(uid);
        const raw = localStorage.getItem(key);
        // Dacă nu găsește nimic (ex: cont Anonim nou), returnează obiect gol
        return raw ? JSON.parse(raw) : {};
    },

    // Salvează datele doar pentru userul curent
    saveDataForUser: function() {
        if (!this.currentUser) return;
        const key = this.getUserStorageKey(this.currentUser.uid);
        localStorage.setItem(key, JSON.stringify(this.localData));
    },

    getDateKey: function(date) {
        return date.toISOString().split('T')[0]; // Format: YYYY-MM-DD
    },

    // Funcție critică: Adaugă 1 minut
    addMinute: function() {
        // Numărăm doar dacă avem un user identificat
        if (!this.currentUser) return;

        const todayKey = this.getDateKey(new Date());
        
        // A. Update Local (Memorie)
        if (!this.localData[todayKey]) this.localData[todayKey] = 0;
        this.localData[todayKey] += 1;
        
        // B. Salvare pe Disk (în sertarul specific userului)
        this.saveDataForUser();

        // C. Update Cloud (Firestore)
        this.pushMinuteToCloud(todayKey);
        
        // D. Update UI
        if (typeof window.initTimeManagement === 'function' && document.getElementById('weekly-chart')) {
            window.initTimeManagement();
        }
    },

    // Trimite incrementul în Cloud
    pushMinuteToCloud: async function(dateKey) {
        if (!this.currentUser || !db) return;
        
        try {
            const docRef = doc(db, "user_time", this.currentUser.uid);
            
            await setDoc(docRef, {
                [dateKey]: increment(1),
                last_updated: new Date()
            }, { merge: true });
            
        } catch (e) {
            console.error("Time Sync Error (Cloud):", e);
        }
    },

    // Sincronizare Cloud -> Local
    syncWithCloud: async function() {
        if (!this.currentUser || !db) return;
        
        try {
            const docRef = doc(db, "user_time", this.currentUser.uid);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                const cloudData = docSnap.data();
                
                // Dacă găsim date în Cloud (ex: cont Google vechi), actualizăm localul
                let dataChanged = false;

                for (const [key, val] of Object.entries(cloudData)) {
                    if (key.match(/^\d{4}-\d{2}-\d{2}$/)) { 
                        // Luăm valoarea maximă dintre Cloud și Local (ca să nu pierdem minutele curente)
                        // De obicei Cloud-ul e autoritatea la login.
                        if (this.localData[key] !== val) {
                            this.localData[key] = val;
                            dataChanged = true;
                        }
                    }
                }
                
                if (dataChanged) {
                    this.saveDataForUser();
                    console.log("⏳ Tracker: Synced data from Cloud.");
                }
            } else {
                // Dacă nu există document în Cloud (ex: Anonim Nou)
                // Nu facem nimic, rămânem cu ce avem local (adică {} - zero).
                console.log("⏳ Tracker: No cloud data found (Fresh User). Starting fresh.");
            }

            // Refresh UI
            if (typeof window.initTimeManagement === 'function') {
                window.initTimeManagement();
            }

        } catch (e) {
            console.error("Cloud Fetch Error:", e);
        }
    },

    // Returnează datele procesate pentru grafic
    getCurrentWeekData: function() {
        // Dacă nu e nimeni logat, returnăm zero
        if (!this.currentUser) {
            return {
                labels: ['Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm', 'Dum'],
                values: [0,0,0,0,0,0,0],
                totalAvg: 0,
                today: 0,
                todayIndex: new Date().getDay() === 0 ? 6 : new Date().getDay() - 1
            };
        }

        const allData = this.localData;
        
        const result = {
            labels: ['Lun', 'Mar', 'Mie', 'Joi', 'Vin', 'Sâm', 'Dum'],
            values: [],
            totalAvg: 0,
            today: 0,
            todayIndex: -1
        };

        const now = new Date();
        let currentDay = now.getDay(); 
        let jsDay = currentDay === 0 ? 6 : currentDay - 1;
        result.todayIndex = jsDay; 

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