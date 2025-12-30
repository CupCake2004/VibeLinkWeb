/* frontend/profil/profil.script.js */
import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("⚡ Profile Script: Friends System Ready 🚀");

const DEFAULT_AVATAR = '../assets/default_avatar.png';
let unsubscribeListener = null;

// --- PASUL 0: EXECUTARE IMEDIATĂ (CACHE) ---
(function applyCacheImmediately() {
    if (window.visitingProfileId) return;

    try {
        const cachedAvatar = localStorage.getItem('app_user_avatar');
        const imgEl = document.getElementById('display-avatar');
        
        if (imgEl && cachedAvatar && !cachedAvatar.includes('default')) {
            if (imgEl.src !== cachedAvatar) imgEl.src = cachedAvatar;
            imgEl.classList.add('loaded'); 
            imgEl.classList.remove('default-zoom'); 
            imgEl.style.display = 'block';
        } else if (imgEl) {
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
window.initProfileView = async function(targetUserId = null) {
    console.log("🔄 Pornire Profil...", targetUserId ? `(Vizitator: ${targetUserId})` : "(Eu)");

    // Resetăm listener-ul vechi
    if (unsubscribeListener) {
        unsubscribeListener();
        unsubscribeListener = null;
    }

    const realAvatarImg = document.getElementById('display-avatar');
    if (realAvatarImg) {
        realAvatarImg.onerror = function() {
            this.src = DEFAULT_AVATAR;
            this.classList.add('loaded', 'default-zoom'); 
            this.style.display = 'block';
        };
    }

    // === CAZUL 1: VIZITĂM PE ALTCINEVA ===
    if (targetUserId) {
        window.visitingProfileId = targetUserId;
        loadVisitorProfile(targetUserId);
        return; 
    }

    // === CAZUL 2: PROFILUL MEU ===
    window.visitingProfileId = null;
    setupMyProfileButtons();

    onAuthStateChanged(auth, (user) => {
        if (user) {
            prefillDataFromAuth(user);
            startRealTimeListener(user);
        } else {
            // Anonim
            if(realAvatarImg) {
                realAvatarImg.src = DEFAULT_AVATAR;
                realAvatarImg.classList.add('loaded', 'default-zoom'); 
                realAvatarImg.style.display = 'block';
            }
        }
    });
};

// --- LOGICĂ VIZITATOR ---
async function loadVisitorProfile(targetId) {
    const docRef = doc(db, "users_profile", targetId);
    
    // Ascundem setările (nu e contul nostru)
    const settingsBtn = document.getElementById('btn-profile-settings');
    if(settingsBtn) settingsBtn.style.display = 'none';

    // Setăm butoanele pe "Adaugă Prieten"
    setupVisitorButtons(targetId);

    try {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            const data = docSnap.data();
            updateUI(data); 
        }
    } catch (e) {
        console.error("Eroare încărcare vizitator:", e);
    }
}

function prefillDataFromAuth(user) {
    const nameText = document.getElementById('display-name'); 
    if (nameText && (nameText.innerText === '' || nameText.innerText.includes('Încărcare'))) {
        nameText.innerText = user.displayName || "Utilizator";
        localStorage.setItem('app_user_name', user.displayName || "Utilizator");
    }
    
    if (user.photoURL) {
        updateAvatarVisuals(user.photoURL);
        localStorage.setItem('app_user_avatar', user.photoURL);
    }
}

// --- PASUL 2: BAZA DE DATE (DOAR PENTRU MINE) ---
function startRealTimeListener(user) {
    const settingsBtn = document.getElementById('btn-profile-settings');
    if(settingsBtn) settingsBtn.style.display = 'block';

    const docRef = doc(db, "users_profile", user.uid);

    unsubscribeListener = onSnapshot(docRef, (docSnap) => {
        if (docSnap.exists()) {
            const data = docSnap.data();
            updateUI(data); 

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

    const bioEl = document.getElementById('display-bio');
    if (bioEl) bioEl.innerText = data.bio || ""; 
    
    // Actualizăm doar elementele care există în noul HTML (Vibes & Friends)
    if(document.getElementById('val-friends')) document.getElementById('val-friends').innerText = data.friends_count || 0;
    if(document.getElementById('val-vibes')) document.getElementById('val-vibes').innerText = data.vibes_count || 0;

    if (data.photoUrl) updateAvatarVisuals(data.photoUrl);
}

// --- FUNCȚIE VIZUALĂ (Gestionează ZOOM-ul) ---
function updateAvatarVisuals(url) {
    const imgEl = document.getElementById('display-avatar');
    if (!imgEl) return;

    let finalSrc = url;
    let isDefault = false;

    if (!finalSrc || finalSrc.includes('default_avatar') || finalSrc.includes('default_profile_pic')) {
        finalSrc = DEFAULT_AVATAR;
        isDefault = true;
    }

    if (imgEl.src !== finalSrc && !imgEl.src.includes(finalSrc)) {
        imgEl.src = finalSrc;
    }

    if (isDefault) {
        imgEl.classList.add('default-zoom');
    } else {
        imgEl.classList.remove('default-zoom');
    }

    if (!imgEl.classList.contains('loaded')) imgEl.classList.add('loaded');
    imgEl.style.display = 'block';
}

// === CONFIGURARE BUTOANE (EU) ===
function setupMyProfileButtons() {
    const btn1 = document.getElementById('btn-action-primary');
    const btn2 = document.getElementById('btn-action-secondary');

    if (btn1) {
        btn1.innerText = "Editare profil";
        btn1.className = "action-btn"; // Stil normal
        btn1.onclick = (e) => {
            e.stopPropagation();
            sessionStorage.setItem('settings_initial_tab', 'edit-profile');
            let settingsTrigger = document.querySelector('[data-page="settings"]');
            if(settingsTrigger) settingsTrigger.click(); 
        };
    }

    if (btn2) {
        btn2.innerText = "Arhivă";
        btn2.style.display = "block";
        btn2.onclick = () => alert("Arhivă (În curând)");
    }
}

// === CONFIGURARE BUTOANE (VIZITATOR / PRIETENI) ===
function setupVisitorButtons(targetId) {
    const btn1 = document.getElementById('btn-action-primary');
    const btn2 = document.getElementById('btn-action-secondary');

    if (btn1) {
        // Starea inițială: Nu suntem prieteni
        btn1.innerText = "Adaugă Prieten";
        btn1.className = "action-btn friend-mode"; // Albastru
        
        btn1.onclick = () => {
            // Simulare trimitere cerere
            alert("Cerere de prietenie trimisă!");
            
            // Schimbare vizuală buton
            btn1.innerText = "Cerere Trimisă";
            btn1.className = "action-btn request-sent-mode"; // Gri transparent
            // Aici va veni logica de backend (update Firebase)
        };
    }

    if (btn2) {
        btn2.innerText = "Mesaj";
        btn2.style.display = "block";
        btn2.onclick = () => alert("Mesaje (În curând)");
    }
}

// Dacă scriptul e încărcat direct (nu prin modul), pornește pe profilul meu
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => window.initProfileView());
else if (!window.visitingProfileId) window.initProfileView();