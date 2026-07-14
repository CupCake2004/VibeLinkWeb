import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { getDatabase, ref, remove } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-database.js";

const DEFAULT_AVATAR = '../assets/default_avatar.png'; // Calea corectată
let unsubscribeListener = null;

(function applyCacheImmediately() {
    if (window.visitingProfileId) return;
    try {
        const cachedAvatar = localStorage.getItem('app_user_avatar');
        const imgEl = document.getElementById('display-avatar');
        if (imgEl && cachedAvatar && !cachedAvatar.includes('default')) {
            if (imgEl.src !== cachedAvatar) imgEl.src = cachedAvatar;
            imgEl.classList.add('loaded'); 
            imgEl.style.display = 'block';
        } 
        const cachedName = localStorage.getItem('app_user_name');
        if (cachedName && document.getElementById('display-name')) {
            document.getElementById('display-name').innerText = cachedName;
        }
    } catch (e) {}
})();

window.initProfileView = async function(targetUserId = null) {
    if (unsubscribeListener) {
        unsubscribeListener();
        unsubscribeListener = null;
    }

    setupModalLogic();
    setTimeout(() => forceProfileLayoutRefresh(), 50);

    if (targetUserId) {
        window.visitingProfileId = targetUserId;
        loadVisitorProfile(targetUserId);
        return; 
    }

    window.visitingProfileId = null;
    setupMyProfileButtons(); 

    onAuthStateChanged(auth, (user) => {
        if (user) {
            prefillDataFromAuth(user);
            startRealTimeListener(user);
        }
    });
};

async function loadVisitorProfile(targetId) {
    const docRef = doc(db, "users_profile", targetId);
    const settingsBtn = document.getElementById('btn-profile-settings');
    
    if(settingsBtn) {
        settingsBtn.style.display = 'block';
        settingsBtn.className = "fa-solid fa-ellipsis settings-icon"; 
        
        settingsBtn.onclick = (e) => {
            e.stopPropagation();
            openSettingsModal('visitor');
        };
    }

    setupVisitorButtons(targetId);

    try {
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            updateUI(docSnap.data());
        } else {
            updateUI({ name: "Utilizator Necunoscut", username: "necunoscut" });
        }
        setTimeout(() => forceProfileLayoutRefresh(), 50);
    } catch (e) {}
}

function startRealTimeListener(user) {
    const settingsBtn = document.getElementById('btn-profile-settings');
    if(settingsBtn) {
        settingsBtn.style.display = 'block';
        settingsBtn.className = "fa-solid fa-gear settings-icon"; 
        
        settingsBtn.onclick = (e) => {
            e.stopPropagation();
            openSettingsModal('owner');
        };
    }

    const docRef = doc(db, "users_profile", user.uid);
    unsubscribeListener = onSnapshot(docRef, (docSnap) => {
        let data = docSnap.exists() ? docSnap.data() : {
            name: user.displayName || "Utilizator",
            username: user.displayName ? user.displayName.replace(/\s/g, '').toLowerCase() : "user",
            photoUrl: user.photoURL || ""
        };

        // REGULĂ DE AUR: Dacă ești cu Google, forțăm poza ta în loc de cea default din DB
        if (user.photoURL && (!data.photoUrl || data.photoUrl.includes('default'))) {
            data.photoUrl = user.photoURL;
        }

        updateUI(data);
        setTimeout(() => forceProfileLayoutRefresh(), 50);
    }, (error) => {
        updateUI({
            name: user.displayName || "Utilizator",
            username: user.displayName ? user.displayName.replace(/\s/g, '').toLowerCase() : "user",
            photoUrl: user.photoURL || ""
        });
        setTimeout(() => forceProfileLayoutRefresh(), 50);
    });
}

function updateUI(data) {
    if (data.name) document.getElementById('display-name').innerText = data.name;
    
    const handleText = document.getElementById('display-username');
    if (handleText) {
        const username = data.username || ((data.name || "user").replace(/\s/g, '').toLowerCase());
        handleText.innerText = username.startsWith('@') ? username : `@${username}`;
    }
    
    if (document.getElementById('display-bio')) document.getElementById('display-bio').innerText = data.bio || ""; 
    if (document.getElementById('val-friends')) document.getElementById('val-friends').innerText = data.friends_count || 0;
    if (document.getElementById('val-vibes')) document.getElementById('val-vibes').innerText = data.vibes_count || 0;
    
    updateAvatarVisuals(data.photoUrl);
}

function updateAvatarVisuals(url) {
    const imgEl = document.getElementById('display-avatar');
    if (!imgEl) return;
    
    let finalSrc = (url && !url.includes('default')) ? url : DEFAULT_AVATAR;
    if (imgEl.src !== finalSrc) imgEl.src = finalSrc;
    
    imgEl.classList.add('loaded');
    imgEl.style.display = 'block';
}

function prefillDataFromAuth(user) {
    const nameText = document.getElementById('display-name'); 
    if (nameText && (nameText.innerText === '' || nameText.innerText.includes('Încărcare'))) {
        nameText.innerText = user.displayName || "Utilizator";
    }
    
    const handleText = document.getElementById('display-username');
    if (handleText && (handleText.innerText === '' || handleText.innerText.includes('incarcare'))) {
        const fallbackUser = user.displayName ? user.displayName.replace(/\s/g, '').toLowerCase() : "user";
        handleText.innerText = `@${fallbackUser}`;
    }
    
    if (user.photoURL) {
        updateAvatarVisuals(user.photoURL);
    } else {
        updateAvatarVisuals(DEFAULT_AVATAR);
    }
}

function setupMyProfileButtons() {
    const btn1 = document.getElementById('btn-action-primary');
    const btn2 = document.getElementById('btn-action-secondary');

    if (btn1) {
        btn1.innerText = "Editare profil";
        btn1.className = "action-btn-wide"; 
        btn1.onclick = (e) => {
            e.stopPropagation();
            sessionStorage.setItem('settings_initial_tab', 'edit-profile'); // Setăm tab-ul dorit
            let settingsTrigger = document.querySelector('[data-page="settings"]');
            if(settingsTrigger) settingsTrigger.click(); // Deschidem overlay-ul Setări
        };
    }
    
    if (btn2) {
        btn2.innerText = "Arhivă";
        btn2.className = "action-btn-wide";
        btn2.style.display = "block";
        btn2.onclick = () => alert("Arhivă (În curând)");
    }
}

function setupVisitorButtons(targetId) {
    const btn1 = document.getElementById('btn-action-primary');
    const btn2 = document.getElementById('btn-action-secondary');

    if (btn1) {
        btn1.innerText = "Adaugă Prieten";
        btn1.className = "action-btn-wide"; 
        btn1.onclick = () => {
            alert("Cerere de prietenie trimisă!");
            btn1.innerText = "Cerere Trimisă";
            btn1.className = "action-btn-wide request-sent-mode"; 
        };
    }
    
    if (btn2) {
        btn2.innerText = "Mesaj";
        btn2.className = "action-btn-wide";
        btn2.style.display = "block";
        btn2.onclick = () => alert("Mesaje (În curând)");
    }
}

function setupModalLogic() {
    if (!window.hasGlobalModalListener) {
        document.addEventListener('click', (e) => {
            const overlay = document.getElementById('modal-settings-overlay');
            if (!overlay || overlay.style.display === 'none' || overlay.style.display === '') return;
            
            const modalBox = overlay.querySelector('.modal-content-box');
            const settingsBtn = document.getElementById('btn-profile-settings');
            
            const isClickInsideModal = modalBox && modalBox.contains(e.target);
            const isClickOnGear = settingsBtn && settingsBtn.contains(e.target);
            
            if (!isClickInsideModal && !isClickOnGear) {
                overlay.style.display = 'none';
            }
        }, true);

        window.addEventListener('popstate', () => {
            const overlay = document.getElementById('modal-settings-overlay');
            if (overlay) overlay.style.display = 'none';
        });

        window.hasGlobalModalListener = true;
    }
}

function openSettingsModal(type) {
    const overlay = document.getElementById('modal-settings-overlay');
    const list = document.getElementById('modal-options-list');
    
    if(!overlay || !list) return;

    list.innerHTML = ''; 
    let options = [];

    if (type === 'owner') {
        options = [
            { text: 'Apps and websites', action: () => alert('Aplicații și site-uri web (În curând)') },
            { text: 'QR code', action: () => { 
                overlay.style.display = 'none';
                const profileContainer = document.getElementById('profil-view');
                if (!profileContainer) return;

                fetch('/frontend/qr/qr.html')
                .then(res => res.text())
                .then(html => {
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
                        script.onload = () => { 
                            if (typeof window.initQRView === 'function') window.initQRView(); 
                        };
                        document.body.appendChild(script);
                    } else {
                        if (typeof window.initQRView === 'function') window.initQRView();
                    }
                });
            }},
            { text: 'Notifications', action: () => { 
                overlay.style.display = 'none';
                sessionStorage.setItem('settings_initial_tab', 'notifications');
                let settingsTrigger = document.querySelector('[data-page="settings"]');
                if(settingsTrigger) settingsTrigger.click(); 
            }},
            { text: 'Settings and privacy', action: () => { 
                overlay.style.display = 'none';
                sessionStorage.removeItem('settings_initial_tab');
                let settingsTrigger = document.querySelector('[data-page="settings"]');
                if(settingsTrigger) settingsTrigger.click(); 
            }},
            { text: 'Log Out', isDanger: true, action: async () => {
                overlay.style.display = 'none';
                
                let toastContainer = document.getElementById('achievement-toast-container');
                if (!toastContainer) {
                    toastContainer = document.createElement('div');
                    toastContainer.id = 'achievement-toast-container';
                    document.body.appendChild(toastContainer);
                }

                const toast = document.createElement('div');
                toast.className = 'achievement-toast';
                toast.style.borderColor = '#ff3b30';
                toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.4), 0 0 20px rgba(255,59,48,0.3)';
                
                const lang = localStorage.getItem('appLang') || 'ro';
                const toastText = lang === 'en' ? 'Logging out...' : 'Deconectare...';

                toast.innerHTML = `
                    <div class="toast-icon-wrap" style="background: rgba(255, 59, 48, 0.15);">
                        <i class="fa-solid fa-arrow-right-from-bracket" style="color: #ff3b30; filter: drop-shadow(0 0 5px #ff3b30);"></i>
                    </div>
                    <div class="toast-text-wrap">
                        <span class="toast-title" data-i18n="profile_logging_out">${toastText}</span>
                    </div>
                `;
                toastContainer.appendChild(toast);
                
                requestAnimationFrame(() => {
                    toast.classList.add('show');
                });
                
                try {
                    if (auth.currentUser) {
                        const dbRealtime = getDatabase();
                        const statusRef = ref(dbRealtime, `status/${auth.currentUser.uid}`);
                        await remove(statusRef);
                    }
                } catch (e) {}

                setTimeout(async () => {
                    localStorage.clear();
                    sessionStorage.clear();
                    await signOut(auth);
                    window.location.href = '../login/index.html';
                }, 1500);
            }}
        ];
    } else {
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
        
        li.onclick = (e) => {
            e.stopPropagation();
            opt.action();
            if (opt.text !== 'Log Out') overlay.style.display = 'none';
        };
        list.appendChild(li);
    });

    overlay.style.display = 'block'; 
}

function forceProfileLayoutRefresh() {
    const wrapper = document.getElementById('profile-isolated-scope');
    if (wrapper) {
        const forceReflow = wrapper.offsetHeight; 
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.initProfileView();
        setTimeout(() => forceProfileLayoutRefresh(), 50);
    });
} else if (!window.visitingProfileId) {
    window.initProfileView();
}