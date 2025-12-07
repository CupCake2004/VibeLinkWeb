/* frontend/daily_limit/daily_limit.script.js */
import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

console.log("Daily Limit Logic: Firebase (user_time) ✅");

const LIMIT_OPTIONS = [
    { labelKey: 'status_off', value: 0 }, 
    { label: '15m', value: 15 },
    { label: '30m', value: 30 },
    { label: '45m', value: 45 },
    { label: '1h', value: 60 },
    { label: '1h 30m', value: 90 },
    { label: '2h', value: 120 },    
    { label: '3h', value: 180 }     
];

let currentUser = null;
let unsubscribeListener = null;

// ==========================================
// 1. INIT (Exportăm global pentru App Controller)
// ==========================================
window.initDailyLimit = function() {
    console.log(">> INIT: Daily Limit Module");

    // A. Buton Back -> Întoarcere la Time Management
    const backBtn = document.getElementById('btn-back-time');
    if (backBtn) {
        backBtn.onclick = function() {
            if (typeof window.loadSettingsModule === 'function') {
                window.loadSettingsModule('time_management');
            }
        };
    }

    // B. UI Instant (din LocalStorage)
    const localLimit = parseInt(localStorage.getItem('dailyLimit')) || 0;
    renderLimitList(localLimit);

    // C. Traducere
    if(window.LanguageProvider) window.LanguageProvider.translatePage();

    // D. Pornire Sync Firebase
    initFirebaseListener();
};

// ==========================================
// 2. FIREBASE SYNC (user_time)
// ==========================================
function initFirebaseListener() {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            
            // Folosim colecția 'user_time' așa cum ai cerut
            const docRef = doc(db, "user_time", user.uid);

            if (unsubscribeListener) unsubscribeListener();

            unsubscribeListener = onSnapshot(docRef, (docSnap) => {
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    const cloudLimit = data.dailyLimit || 0;

                    // Actualizăm UI doar dacă e diferit
                    if (cloudLimit != localStorage.getItem('dailyLimit')) {
                        console.log("☁️ Sync user_time:", cloudLimit);
                        localStorage.setItem('dailyLimit', cloudLimit);
                        renderLimitList(cloudLimit);
                    }
                }
            }, (error) => {
                console.error("Eroare citire user_time:", error);
            });
        }
    });
}

// ==========================================
// 3. RANDARE LISTĂ
// ==========================================
function renderLimitList(currentValue) {
    const container = document.getElementById('daily-limit-list');
    if (!container) return;

    container.innerHTML = '';

    LIMIT_OPTIONS.forEach(opt => {
        const isSelected = (opt.value === currentValue);
        
        let labelText = opt.label;
        if (opt.labelKey && window.LanguageProvider) {
            labelText = window.LanguageProvider.getText(opt.labelKey);
        } else if (opt.labelKey) {
            labelText = "Oprit"; 
        }

        const item = document.createElement('div');
        item.className = `limit-item ${isSelected ? 'selected' : ''}`;
        
        // Click -> Salvare
        item.onclick = () => window.selectLimit(opt.value);

        item.innerHTML = `
            <span class="limit-label">${labelText}</span>
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>
        `;
        container.appendChild(item);
    });
}

// ==========================================
// 4. SALVARE (user_time)
// ==========================================
window.selectLimit = async function(minutes) {
    console.log(`Limit Selected: ${minutes}m`);

    // Update UI & Local
    localStorage.setItem('dailyLimit', minutes);
    renderLimitList(minutes);

    // Update Firebase -> user_time
    if (currentUser) {
        try {
            const docRef = doc(db, "user_time", currentUser.uid);
            await setDoc(docRef, { 
                dailyLimit: minutes,
                lastUpdated: new Date()
            }, { merge: true });
            
            console.log("✅ Saved to user_time!");
        } catch (e) {
            console.error("Firebase Save Error:", e);
        }
    }
};