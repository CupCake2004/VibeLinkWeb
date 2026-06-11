import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("⚡ Profile Script: Layout Fix & Butoane Uniforme 🚀");

const DEFAULT_AVATAR = '../assets/default_avatar.png';
let unsubscribeListener = null;

// --- PASUL 0: CACHE VIZUAL (Ca să nu apară gol la refresh) ---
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
        } 
        const cachedName = localStorage.getItem('app_user_name');
        if (cachedName && document.getElementById('display-name')) {
            document.getElementById('display-name').innerText = cachedName;
        }
    } catch (e) { console.log("Cache error", e); }
})();

// --- PASUL 1: FUNCȚIA PRINCIPALĂ DE PORNIRE ---
window.initProfileView = async function(targetUserId = null) {
    console.log("🔄 Inițializare Profil pentru:", targetUserId ? targetUserId : "Mine (Owner)");

    // Oprim orice ascultare veche de Firebase
    if (unsubscribeListener) {
        unsubscribeListener();
        unsubscribeListener = null;
    }

    // Gestionare închidere modal (Meniu)
    setupModalLogic();

    // === FIX LAYOUT: FORȚĂM REDESENAREA IMEDIAT DUPĂ INIȚIALIZARE ===
    // Asta rezolvă problema unde elementele apar deformate inițial
    setTimeout(() => forceProfileLayoutRefresh(), 50);

    // === CAZUL 1: VIZITĂM PE ALTCINEVA ===
    if (targetUserId) {
        window.visitingProfileId = targetUserId;
        loadVisitorProfile(targetUserId);
        return; 
    }

    // === CAZUL 2: PROFILUL MEU ===
    window.visitingProfileId = null;
    
    // AICI E CHEIA: Setăm butoanele pentru "EU" (Edit Profile)
    setupMyProfileButtons(); 

    onAuthStateChanged(auth, (user) => {
        if (user) {
            prefillDataFromAuth(user);
            startRealTimeListener(user);
        }
    });
};

// --- LOGICĂ PENTRU VIZITATOR (ALTCINEVA) ---
async function loadVisitorProfile(targetId) {
    const docRef = doc(db, "users_profile", targetId);
    
    // 1. Schimbăm iconița de setări în "3 Puncte"
    const settingsBtn = document.getElementById('btn-profile-settings');
    if(settingsBtn) {
        settingsBtn.style.display = 'block';
        settingsBtn.className = "fa-solid fa-ellipsis settings-icon"; 
        settingsBtn.onclick = () => openSettingsModal('visitor');
    }

    // 2. Setăm butoanele pe "Adaugă Prieten" (DAR ÎN STIL STANDARD)
    setupVisitorButtons(targetId);

    try {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            updateUI(docSnap.data());
            // Mai dăm un refresh la layout și după ce vin datele, just in case
            setTimeout(() => forceProfileLayoutRefresh(), 50);
        } 
    } catch (e) { console.error("Eroare încărcare vizitator:", e); }
}

// --- LOGICĂ PENTRU PROFILUL MEU (EU) ---
function startRealTimeListener(user) {
    // 1. Schimbăm iconița de setări în "Rotiță"
    const settingsBtn = document.getElementById('btn-profile-settings');
    if(settingsBtn) {
        settingsBtn.style.display = 'block';
        settingsBtn.className = "fa-solid fa-gear settings-icon"; 
        settingsBtn.onclick = () => openSettingsModal('owner');
    }

    const docRef = doc(db, "users_profile", user.uid);
    unsubscribeListener = onSnapshot(docRef, (docSnap) => {
        if (docSnap.exists()) {
            updateUI(docSnap.data());
             // Refresh layout la fiecare update de date
            setTimeout(() => forceProfileLayoutRefresh(), 50);
        }
    });
}

// --- FUNCȚII UI GENERALE ---
function updateUI(data) {
    if (data.name) document.getElementById('display-name').innerText = data.name;
    const handleText = document.getElementById('display-username');
    if (handleText) {
        const username = data.username || ("@" + (data.name || "user").replace(/\s/g, '').toLowerCase());
        handleText.innerText = username.startsWith('@') ? username : `@${username}`;
    }
    if (document.getElementById('display-bio')) document.getElementById('display-bio').innerText = data.bio || ""; 
    
    // Actualizare statistici (verificăm dacă elementele există)
    if(document.getElementById('val-friends')) document.getElementById('val-friends').innerText = data.friends_count || 0;
    if(document.getElementById('val-vibes')) document.getElementById('val-vibes').innerText = data.vibes_count || 0;
    
    if (data.photoUrl) updateAvatarVisuals(data.photoUrl);
}

function updateAvatarVisuals(url) {
    const imgEl = document.getElementById('display-avatar');
    if (!imgEl) return;
    let finalSrc = (url && !url.includes('default')) ? url : DEFAULT_AVATAR;
    if (imgEl.src !== finalSrc) imgEl.src = finalSrc;
    imgEl.classList.add('loaded');
    imgEl.classList.remove('default-zoom');
    imgEl.style.display = 'block';
}

function prefillDataFromAuth(user) {
    const nameText = document.getElementById('display-name'); 
    if (nameText && (nameText.innerText === '' || nameText.innerText.includes('Încărcare'))) {
        nameText.innerText = user.displayName || "Utilizator";
    }
    if (user.photoURL) updateAvatarVisuals(user.photoURL);
}

// ============================================================
// LOGICA DE BUTOANE (REPARATĂ: TOATE SUNT LA FEL - STANDARD)
// ============================================================

// CAZUL A: BUTOANE PENTRU MINE (Edit Profile)
function setupMyProfileButtons() {
    const btn1 = document.getElementById('btn-action-primary');
    const btn2 = document.getElementById('btn-action-secondary');

    if (btn1) {
        btn1.innerText = "Editare profil";
        // Doar clasa standard 'action-btn-wide'.
        btn1.className = "action-btn-wide"; 
        
        btn1.onclick = (e) => {
            e.stopPropagation();
            sessionStorage.setItem('settings_initial_tab', 'edit-profile');
            let settingsTrigger = document.querySelector('[data-page="settings"]');
            if(settingsTrigger) settingsTrigger.click(); 
        };
    }
    
    if (btn2) {
        btn2.innerText = "Arhivă";
        btn2.className = "action-btn-wide"; // Tot Standard
        btn2.style.display = "block";
        btn2.onclick = () => alert("Arhivă (În curând)");
    }
}

// CAZUL B: BUTOANE PENTRU VIZITATOR (Add Friend)
function setupVisitorButtons(targetId) {
    const btn1 = document.getElementById('btn-action-primary');
    const btn2 = document.getElementById('btn-action-secondary');

    if (btn1) {
        btn1.innerText = "Adaugă Prieten";
        
        // MODIFICARE CHEIE: AM SCOS 'friend-mode'.
        // Acum e doar 'action-btn-wide', exact ca butonul de Mesaj.
        btn1.className = "action-btn-wide"; 
        
        btn1.onclick = () => {
            alert("Cerere de prietenie trimisă!");
            
            // Starea după click: Tot Standard, dar transparent (opțional)
            btn1.innerText = "Cerere Trimisă";
            btn1.className = "action-btn-wide request-sent-mode"; 
        };
    }
    
    if (btn2) {
        btn2.innerText = "Mesaj";
        btn2.className = "action-btn-wide"; // Rămâne Standard
        btn2.style.display = "block";
        btn2.onclick = () => alert("Mesaje (În curând)");
    }
}

// === MENIURI MODALE ===
function setupModalLogic() {
    const modalOverlay = document.getElementById('modal-settings-overlay');
    const closeBtn = document.getElementById('btn-close-modal');
    if(modalOverlay && closeBtn) {
        closeBtn.onclick = () => modalOverlay.style.display = 'none';
        modalOverlay.onclick = (e) => {
            if(e.target === modalOverlay) modalOverlay.style.display = 'none';
        }
    }
}

function openSettingsModal(type) {
    const overlay = document.getElementById('modal-settings-overlay');
    const list = document.getElementById('modal-options-list');
    
    if(!overlay || !list) return;

    list.innerHTML = ''; 
    let options = [];

    if (type === 'owner') {
        // Meniu Proprietar
        options = [
            { text: 'Apps and websites', action: () => alert('Apps clicked') },
            { text: 'QR code', action: () => { 
            overlay.style.display = 'none';
            const profileContainer = document.getElementById('profil-view');
            if (!profileContainer) return;

            fetch('/frontend/qr/qr.html')
    .then(res => res.text())
    .then(html => {
        // We keep your working logic: replacing the container's content
        profileContainer.innerHTML = html;

        if (!document.querySelector('link[href="/frontend/qr/qr.style.css"]')) {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = '/frontend/qr/qr.style.css';
            document.head.appendChild(link);
        }

        if (!document.querySelector('script[src="/frontend/qr/qr.script.js"]')) {
            const script = document.createElement('script');
            script.src = '/frontend/qr/qr.script.js';
            script.type = 'module';
            // BUG FIX: Changed from initQR() to initQRView()
            script.onload = () => { 
                if (typeof window.initQRView === 'function') window.initQRView(); 
            };
            document.body.appendChild(script);
        } else {
            // BUG FIX: Changed from initQR() to initQRView()
            if (typeof window.initQRView === 'function') window.initQRView();
        }
    });
        }},
            { text: 'Notifications', action: () => alert('Notif clicked') },
            { text: 'Settings and privacy', action: () => { 
                overlay.style.display = 'none';
                let settingsTrigger = document.querySelector('[data-page="settings"]');
                if(settingsTrigger) settingsTrigger.click(); 
            }},
            { text: 'Log Out', isDanger: true, action: () => {
                signOut(auth).then(() => {
                    alert("Ai fost delogat!");
                    location.reload();
                });
            }}
        ];
    } else {
        // Meniu Vizitator
        options = [
            { text: 'Block', isDanger: true, action: () => alert('Blocare utilizator...') },
            { text: 'Restrict', isDanger: true, action: () => alert('Restricționare...') },
            { text: 'Report', isDanger: true, action: () => alert('Raportare...') },
            { text: 'Share to...', action: () => alert('Share clicked') },
            { text: 'About this account', action: () => alert('About clicked') }
        ];
    }

    options.forEach(opt => {
        const li = document.createElement('li');
        li.innerText = opt.text;
        li.className = 'modal-item';
        if(opt.isDanger) li.classList.add('danger-text');
        
        li.onclick = () => {
            opt.action();
            overlay.style.display = 'none';
        };
        list.appendChild(li);
    });

    overlay.style.display = 'flex';
}

// === FUNCȚIE CHEIE PENTRU REPARAREA LAYOUT-ULUI ===
function forceProfileLayoutRefresh() {
    const wrapper = document.getElementById('profile-isolated-scope');
    if (wrapper) {
        // Truc JS: Citirea proprietății offsetHeight forțează browserul să recalculeze stilurile imediat
        const forceReflow = wrapper.offsetHeight; 
        console.log("🔄 Force Profile Layout Reflow executed (Fix Zoom/Scale).");
    }
}

// Dacă scriptul e încărcat direct
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.initProfileView();
        // Mai apelăm o dată și aici pentru siguranță
        setTimeout(() => forceProfileLayoutRefresh(), 50);
    });
}
else if (!window.visitingProfileId) {
    window.initProfileView();
}