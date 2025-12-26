import { auth, db } from '../login/firebase-config.js';
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("⚡ Profile Script: ULTRA FAST SYNC 🚀");

const DEFAULT_AVATAR = '../assets/default_avatar.png';
let unsubscribeListener = null;

// --- PASUL 0: EXECUTARE IMEDIATĂ (CACHE) ---
(function applyCacheImmediately() {
    try {
        const cachedAvatar = localStorage.getItem('app_user_avatar');
        const imgEl = document.getElementById('display-avatar');
        
        if (imgEl && cachedAvatar && !cachedAvatar.includes('default')) {
            if (imgEl.src !== cachedAvatar) imgEl.src = cachedAvatar;
            imgEl.classList.add('loaded'); 
            imgEl.classList.remove('default-zoom'); // Dacă e din cache și nu e default, scoatem zoom
            imgEl.style.display = 'block';
        } else if (imgEl) {
             // Dacă nu avem cache, aplicăm stilul de default preventiv
             imgEl.classList.add('default-zoom');
        }

        const cachedName = localStorage.getItem('app_user_name');
        if (cachedName) {
            const nameEl = document.getElementById('display-name');
            if (nameEl) nameEl.innerText = cachedName;
        }
    } catch (e) { console.log("Cache error", e); }
})();

// --- PASUL 1: PORNIRE ---
window.initProfileView = function() {
    console.log("🔄 Pornire Logică...");

    const realAvatarImg = document.getElementById('display-avatar');
    if (realAvatarImg) {
        realAvatarImg.onerror = function() {
            this.src = DEFAULT_AVATAR;
            this.classList.add('loaded', 'default-zoom'); // Zoom dacă dă eroare
            this.style.display = 'block';
        };
    }

    onAuthStateChanged(auth, (user) => {
        if (user) {
            // OPTIMIZARE: Salvăm și afișăm datele Google IMEDIAT
            prefillDataFromAuth(user);
            startRealTimeListener(user);
        } else {
            // Anonim
            if(realAvatarImg) {
                realAvatarImg.src = DEFAULT_AVATAR;
                realAvatarImg.classList.add('loaded', 'default-zoom'); // Zoom obligatoriu la anonim
                realAvatarImg.style.display = 'block';
            }
        }
    });

    setupButtons();
};

function prefillDataFromAuth(user) {
    const nameText = document.getElementById('display-name'); 
    if (nameText && (nameText.innerText === '' || nameText.innerText.includes('Încărcare'))) {
        nameText.innerText = user.displayName || "Utilizator";
        // Salvăm numele în cache instant pentru navigare fluidă
        localStorage.setItem('app_user_name', user.displayName || "Utilizator");
    }
    
    if (user.photoURL) {
        updateAvatarVisuals(user.photoURL);
        // FIX CRITIC LAG: Salvăm poza în cache ACUM, nu așteptăm baza de date
        localStorage.setItem('app_user_avatar', user.photoURL);
    }
}

// --- PASUL 2: BAZA DE DATE ---
function startRealTimeListener(user) {
    if (unsubscribeListener) unsubscribeListener();
    const docRef = doc(db, "users_profile", user.uid);

    unsubscribeListener = onSnapshot(docRef, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            updateUI(data); 

            // Actualizăm memoria
            if(data.photoUrl) localStorage.setItem('app_user_avatar', data.photoUrl);
            if(data.name) localStorage.setItem('app_user_name', data.name);
        }
    });
}

function updateUI(data) {
    if (data.name) document.getElementById('display-name').innerText = data.name;
    
    const handleText = document.getElementById('display-username');
    if (handleText) {
        const username = data.username || ("@" + (data.name || "user").replace(/\s/g, '').toLowerCase());
        handleText.innerText = username.startsWith('@') ? username : `@${username}`;
    }

    if (data.bio) document.getElementById('display-bio').innerText = data.bio; 
    
    if(document.getElementById('val-connections')) document.getElementById('val-connections').innerText = data.connections_count || 0;
    if(document.getElementById('val-friends')) document.getElementById('val-friends').innerText = data.friends_count || 0;
    if(document.getElementById('val-vibes')) document.getElementById('val-vibes').innerText = data.vibes_count || 0;

    if (data.photoUrl) updateAvatarVisuals(data.photoUrl);
}

// --- FUNCȚIE VIZUALĂ ACTUALIZATĂ (Gestionează ZOOM-ul) ---
function updateAvatarVisuals(url) {
    const imgEl = document.getElementById('display-avatar');
    if (!imgEl) return;

    let finalSrc = url;
    let isDefault = false;

    // Verificăm dacă e default
    if (!finalSrc || finalSrc.includes('default_avatar') || finalSrc.includes('default_profile_pic')) {
        finalSrc = DEFAULT_AVATAR;
        isDefault = true;
    }

    if (imgEl.src !== finalSrc && !imgEl.src.includes(finalSrc)) {
        imgEl.src = finalSrc;
    }

    // APLICARE ZOOM DACĂ E DEFAULT
    if (isDefault) {
        imgEl.classList.add('default-zoom');
    } else {
        imgEl.classList.remove('default-zoom');
    }

    if (!imgEl.classList.contains('loaded')) imgEl.classList.add('loaded');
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