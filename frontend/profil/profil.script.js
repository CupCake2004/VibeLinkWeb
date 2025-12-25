import { auth, db } from '../login/firebase-config.js';
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("⚡ Profile Script: HYBRID SYNC (Fast Img + Data)");

const DEFAULT_AVATAR = '../assets/default_avatar.png';
let unsubscribeListener = null;

// --- PASUL 0: EXECUTARE IMEDIATĂ (CACHE) ---
// Aici încărcăm instantaneu tot ce avem în memorie (Poză + Nume)
(function applyCacheImmediately() {
    try {
        // 1. POZA
        const cachedAvatar = localStorage.getItem('app_user_avatar');
        const imgEl = document.getElementById('display-avatar');
        
        if (imgEl && cachedAvatar && !cachedAvatar.includes('default')) {
            if (imgEl.src !== cachedAvatar) {
                imgEl.src = cachedAvatar;
            }
            imgEl.classList.add('loaded'); 
            imgEl.style.display = 'block';
        }

        // 2. NUMELE (Adăugat nou ca să apară și el instant)
        const cachedName = localStorage.getItem('app_user_name');
        if (cachedName) {
            const nameEl = document.getElementById('display-name');
            if (nameEl) nameEl.innerText = cachedName;
        }

    } catch (e) {
        console.log("Eroare la citirea cache-ului (minor).");
    }
})();

// --- PASUL 1: PORNIRE ---
window.initProfileView = function() {
    console.log("🔄 Pornire Logică...");

    // Fallback pentru erori de imagine
    const realAvatarImg = document.getElementById('display-avatar');
    if (realAvatarImg) {
        realAvatarImg.onerror = function() {
            this.src = DEFAULT_AVATAR;
            this.classList.add('loaded');
            this.style.display = 'block';
        };
    }

    onAuthStateChanged(auth, (user) => {
        if (user) {
            // Dacă nu avem cache deloc, punem datele din Google Auth temporar
            if (!localStorage.getItem('app_user_avatar')) {
                prefillDataFromAuth(user);
            }
            
            // Pornim conexiunea la baza de date
            startRealTimeListener(user);
        } else {
            // Nu e logat -> Default
            if(realAvatarImg) {
                realAvatarImg.src = DEFAULT_AVATAR;
                realAvatarImg.style.display = 'block';
            }
        }
    });

    setupButtons();
};

function prefillDataFromAuth(user) {
    const nameText = document.getElementById('display-name'); 
    // Punem numele doar dacă e gol sau "Încărcare..."
    if (nameText && (nameText.innerText === '' || nameText.innerText.includes('Încărcare'))) {
        nameText.innerText = user.displayName || "Utilizator";
    }
    
    if (user.photoURL) {
        updateAvatarVisuals(user.photoURL);
    }
}

// --- PASUL 2: BAZA DE DATE (DATELE REALE) ---
function startRealTimeListener(user) {
    if (unsubscribeListener) unsubscribeListener();

    const docRef = doc(db, "users_profile", user.uid);

    unsubscribeListener = onSnapshot(docRef, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            
            // Aici actualizăm textul și poza separat
            updateUI(data); 

            // Actualizăm memoria pentru data viitoare
            if(data.photoUrl) localStorage.setItem('app_user_avatar', data.photoUrl);
            if(data.name) localStorage.setItem('app_user_name', data.name);
        }
    });
}

function updateUI(data) {
    // --- ACTUALIZARE DATE (TEXT) ---
    if (data.name) document.getElementById('display-name').innerText = data.name;
    
    const handleText = document.getElementById('display-username');
    if (handleText) {
        const username = data.username || ("@" + (data.name || "user").replace(/\s/g, '').toLowerCase());
        handleText.innerText = username.startsWith('@') ? username : `@${username}`;
    }

    if (data.bio) document.getElementById('display-bio').innerText = data.bio; 
    
    // Statistici
    if(document.getElementById('val-connections')) document.getElementById('val-connections').innerText = data.connections_count || 0;
    if(document.getElementById('val-friends')) document.getElementById('val-friends').innerText = data.friends_count || 0;
    if(document.getElementById('val-vibes')) document.getElementById('val-vibes').innerText = data.vibes_count || 0;

    // --- ACTUALIZARE POZĂ ---
    if (data.photoUrl) {
        updateAvatarVisuals(data.photoUrl);
    }
}

// Funcție inteligentă pentru poză (NU strică ce e deja încărcat)
function updateAvatarVisuals(url) {
    const imgEl = document.getElementById('display-avatar');
    if (!imgEl) return;

    let finalSrc = url;
    // Validare
    if (!finalSrc || finalSrc.includes('default_avatar') || finalSrc.includes('default_profile_pic')) {
        finalSrc = DEFAULT_AVATAR;
    }

    // VERIFICARE CRITICĂ: 
    // Dacă browserul afișează deja poza corectă (din cache sau auth), NU o reîncărcăm.
    // Asta previne dispariția sau clipirea imaginii când se încarcă datele text.
    if (imgEl.src !== finalSrc && !imgEl.src.includes(finalSrc)) {
        imgEl.src = finalSrc;
    }

    // Asigurăm vizibilitatea
    if (!imgEl.classList.contains('loaded')) {
        imgEl.classList.add('loaded');
    }
    imgEl.style.display = 'block';
}

function setupButtons() {
    const editBtn = document.getElementById('btn-edit-profile');
    if (editBtn) {
        editBtn.onclick = (e) => {
            e.stopPropagation();
            sessionStorage.setItem('settings_initial_tab', 'edit-profile');
            let settingsTrigger = document.querySelector('.dropdown-item[data-page="settings"]');
            if (!settingsTrigger) settingsTrigger = document.querySelector('[data-page="settings"]');
            if(settingsTrigger) settingsTrigger.click(); 
            else if (typeof window.openSettingsOverlay === 'function') window.openSettingsOverlay('settings');
        };
    }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window.initProfileView);
else window.initProfileView();