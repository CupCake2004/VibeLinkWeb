// 1. IMPORTURI FIREBASE (Exact ca la Currency)
import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

console.log("Daily Limit Logic: Firebase Sync & UI Loaded ⏳🔥");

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
// 2. FUNCȚIA DE INIȚIALIZARE (Apelată de Settings)
// ==========================================
window.initDailyLimit = function() {
    console.log(">> INIT: Daily Limit Module");

    // A. REPARARE BUTON BACK (Critic)
    // Căutăm butonul și îi asignăm funcția de întoarcere
    const backBtn = document.getElementById('btn-back-time');
    if (backBtn) {
        backBtn.onclick = function() {
            console.log("🔙 Going back to Time Management...");
            // Încercăm ambele metode de navigare pentru siguranță
            if (typeof window.switchTab === 'function') {
                window.switchTab(null, 'time_management');
            } else if (typeof window.loadContent === 'function') {
                window.loadContent('time_management');
            }
        };
    } else {
        console.warn("⚠️ Butonul Back nu a fost găsit în HTML!");
    }

    // B. RENDERARE INSTANTĂ (Local Storage)
    // Asta asigură că lista apare IMEDIAT, chiar înainte să răspundă Firebase
    const localLimit = parseInt(localStorage.getItem('dailyLimit')) || 0;
    renderLimitList(localLimit);

    // C. TRADUCERI
    if(window.LanguageProvider) window.LanguageProvider.translatePage();

    // D. START SYNC FIREBASE
    initFirebaseListener();
};

// ==========================================
// 3. LOGICA FIREBASE (Model Currency)
// ==========================================
function initFirebaseListener() {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            console.log("User logged in (Limit):", user.uid);
            
            // Ascultăm în timp real schimbările din 'user_time/{uid}'
            const docRef = doc(db, "user_time", user.uid);

            if (unsubscribeListener) unsubscribeListener();

            unsubscribeListener = onSnapshot(docRef, (docSnap) => {
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    const cloudLimit = data.dailyLimit || 0;

                    // Dacă valoarea din cloud e diferită, actualizăm UI-ul
                    if (cloudLimit != localStorage.getItem('dailyLimit')) {
                        console.log("☁️ Sync update:", cloudLimit);
                        localStorage.setItem('dailyLimit', cloudLimit);
                        renderLimitList(cloudLimit);
                    }
                }
            }, (error) => {
                console.error("Eroare citire user_time:", error);
            });

        } else {
            console.log("No user. Using local limit only.");
        }
    });
}

// ==========================================
// 4. RANDARE LISTĂ (UI)
// ==========================================
function renderLimitList(currentValue) {
    const container = document.getElementById('daily-limit-list');
    if (!container) return;

    container.innerHTML = '';

    LIMIT_OPTIONS.forEach(opt => {
        const isSelected = (opt.value === currentValue);
        
        // Traducere Label
        let labelText = opt.label;
        if (opt.labelKey && window.LanguageProvider) {
            labelText = window.LanguageProvider.getText(opt.labelKey);
        } else if (opt.labelKey) {
            labelText = "Off"; 
        }

        // Creare Element
        const item = document.createElement('div');
        item.className = `limit-item ${isSelected ? 'selected' : ''}`;
        
        // Click Handler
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
// 5. SELECTARE & SALVARE
// ==========================================
window.selectLimit = async function(minutes) {
    console.log(`Limit Selected: ${minutes}m`);

    // 1. Update UI Instant
    localStorage.setItem('dailyLimit', minutes);
    renderLimitList(minutes);

    // 2. Update Firebase (user_time -> uid -> dailyLimit)
    if (currentUser) {
        try {
            const docRef = doc(db, "user_time", currentUser.uid);
            
            // Folosim merge: true ca să nu ștergem alte date din user_time (ex: statistici)
            await setDoc(docRef, { 
                dailyLimit: minutes,
                lastUpdated: new Date()
            }, { merge: true });
            
            console.log("✅ Limit synced to Firebase!");
        } catch (e) {
            console.error("Firebase Sync Error:", e);
        }
    }
};