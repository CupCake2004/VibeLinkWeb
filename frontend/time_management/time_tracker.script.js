/* frontend/time_management/time_tracker.script.js */
import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc, updateDoc, increment } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";

console.log("⏳ Time Tracker: Firebase Connected (user_time) ☁️");

const TimeTracker = {
    STORAGE_KEY: 'vibelink_time_data',
    currentUser: null,
    localData: {},

    init: function() {
        // 1. Încărcăm datele locale imediat (pentru viteză)
        this.localData = this.getAllDataLocal();

        // 2. Ascultăm autentificarea pentru a sincroniza cu Cloud
        onAuthStateChanged(auth, async (user) => {
            if (user) {
                this.currentUser = user;
                console.log("Tracker: User authenticated. Syncing time...");
                await this.syncWithCloud();
            }
        });

        // 3. Pornim ceasul (1 minut)
        setInterval(() => {
            this.addMinute();
        }, 60000);
    },

    getDateKey: function(date) {
        return date.toISOString().split('T')[0]; 
    },

    // Funcție critică: Adaugă 1 minut (Local + Cloud)
    addMinute: function() {
        const todayKey = this.getDateKey(new Date());
        
        // A. Update Local
        if (!this.localData[todayKey]) this.localData[todayKey] = 0;
        this.localData[todayKey] += 1;
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.localData));

        // B. Update Cloud (doar dacă e logat)
        if (this.currentUser) {
            this.pushMinuteToCloud(todayKey);
        }
        
        // C. Update UI dacă e deschis
        if (typeof window.initTimeManagement === 'function' && document.getElementById('weekly-chart')) {
            window.initTimeManagement();
        }
    },

    // Trimite incrementul în Cloud
    pushMinuteToCloud: async function(dateKey) {
        try {
            const docRef = doc(db, "user_time", this.currentUser.uid);
            
            // Folosim 'increment(1)' pentru a evita conflictele de scriere simultană (Web + Android)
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
        if (!this.currentUser) return;
        try {
            const docRef = doc(db, "user_time", this.currentUser.uid);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                const cloudData = docSnap.data();
                
                // Combinăm inteligent: Luăm maximul dintre Local și Cloud pentru fiecare zi
                // (Ca să nu pierdem minutele numărate offline)
                let hasChanges = false;
                for (const [key, val] of Object.entries(cloudData)) {
                    if (key === 'last_updated') continue;
                    
                    const localVal = this.localData[key] || 0;
                    if (val > localVal) {
                        this.localData[key] = val;
                        hasChanges = true;
                    }
                }
                
                if (hasChanges) {
                    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.localData));
                    console.log("Tracker: Local data updated from Cloud.");
                    
                    // Refresh UI
                    if (typeof window.initTimeManagement === 'function') {
                        window.initTimeManagement();
                    }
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

    // Returnează datele pentru grafic
    getCurrentWeekData: function() {
        // Folosim datele din memorie (care sunt sincronizate)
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

TimeTracker.init();
window.TimeTracker = TimeTracker;