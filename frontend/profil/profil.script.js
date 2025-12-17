import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Profile Script: CONNECTED 🔗");

const DEFAULT_AVATAR = '../assets/default_avatar.png';

window.initProfileView = function() {
    console.log("🔄 Inițializare Date Profil...");
    
    // Fallback avatar
    const avatarImg = document.getElementById('display-avatar');
    if (avatarImg) {
        avatarImg.onerror = function() {
            if (this.src.indexOf('default_avatar.png') === -1) {
                this.src = DEFAULT_AVATAR;
                this.classList.add('is-anonymous');
            }
        };
    }

    onAuthStateChanged(auth, async (user) => {
        if (user) {
            prefillDataFromAuth(user);
            await loadProfileFromDB(user);
        }
    });

    setupButtons();
};

function prefillDataFromAuth(user) {
    const avatarImg = document.getElementById('display-avatar');
    const nameText = document.getElementById('display-name'); 
    const handleText = document.getElementById('display-username');

    if (avatarImg) {
        avatarImg.classList.remove('is-anonymous');
        avatarImg.src = (user.photoURL && user.photoURL.length > 5) ? user.photoURL : DEFAULT_AVATAR;
    }
    if (nameText) nameText.innerText = user.isAnonymous ? "Cont Anonim" : (user.displayName || "Utilizator");
    if (handleText) handleText.innerText = user.isAnonymous ? "@anon" : ("@" + (user.displayName || "user").replace(/\s/g, '').toLowerCase());
}

async function loadProfileFromDB(user) {
    try {
        const docRef = doc(db, "users", user.uid);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
            const data = snap.data();
            if (data.name) document.getElementById('display-name').innerText = data.name;
            if (data.username) document.getElementById('display-username').innerText = data.username.startsWith('@') ? data.username : `@${data.username}`;
            if (data.bio) document.getElementById('display-bio').innerText = data.bio; 
            if (data.photoUrl) document.getElementById('display-avatar').src = data.photoUrl;
            
            // Stats
            if(document.getElementById('val-connections')) document.getElementById('val-connections').innerText = data.connections_count || 0;
            if(document.getElementById('val-friends')) document.getElementById('val-friends').innerText = data.friends_count || 0;
            if(document.getElementById('val-vibes')) document.getElementById('val-vibes').innerText = data.vibes_count || 0;
        }
    } catch (error) { console.error("Eroare DB:", error); }
}

// --- LEGĂTURA CU SETĂRILE ---
function setupButtons() {
    const editBtn = document.getElementById('btn-edit-profile');
    
    if (editBtn) {
        editBtn.onclick = (e) => {
            e.stopPropagation();
            console.log("🔔 Click Edit Profile -> Declanșare Setări...");

            // 1. Spunem sistemului ce tab să deschidă
            sessionStorage.setItem('settings_initial_tab', 'edit-profile');

            // 2. Căutăm butonul de Settings din aplicație pentru a deschide Overlay-ul
            // Încercăm să găsim butonul din meniul More sau un buton direct
            let settingsTrigger = document.querySelector('.dropdown-item[data-page="settings"]');
            
            // Fallback: Dacă nu e în dropdown, poate e vizibil direct
            if (!settingsTrigger) {
                settingsTrigger = document.querySelector('[data-page="settings"]');
            }

            if(settingsTrigger) {
                settingsTrigger.click(); // Asta deschide overlay-ul folosind app.script.js
            } else {
                console.error("Nu găsesc butonul de setări în meniu pentru a declanșa deschiderea.");
                // Ultimul resort: dacă funcția globală există
                if (typeof window.openSettingsOverlay === 'function') {
                    window.openSettingsOverlay('settings');
                }
            }
        };
    }
}

// Inițializare
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window.initProfileView);
else window.initProfileView();