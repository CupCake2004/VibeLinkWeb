import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Profile Script: SWAPPED LOGIC 🔒");

const DEFAULT_AVATAR = '../assets/default_avatar.png';

window.initProfileView = function() {
    console.log("🔄 Inițializare Profil...");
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
        } else {
            window.location.href = '../login/login.html';
        }
    });
    setupButtons();
};

function prefillDataFromAuth(user) {
    const avatarImg = document.getElementById('display-avatar');
    // ATENȚIE: Acum display-name este SUS, display-username este JOS
    const nameText = document.getElementById('display-name'); 
    const handleText = document.getElementById('display-username');

    if (avatarImg) {
        avatarImg.classList.remove('is-anonymous');
        if (user.isAnonymous || !user.photoURL) {
            avatarImg.src = DEFAULT_AVATAR;
            avatarImg.classList.add('is-anonymous');
        } else {
            avatarImg.src = user.photoURL;
        }
    }

    // LOGICA INVERSATĂ:
    // 1. SUS (Nume Real sau "Cont Anonim")
    if (nameText) {
        if (user.isAnonymous) {
            nameText.innerText = "Cont Anonim";
        } else {
            nameText.innerText = user.displayName || "Utilizator";
        }
    }
    
    // 2. JOS (Handle cu @)
    if (handleText) {
        if (user.isAnonymous) {
            handleText.innerText = "@loading...";
        } else if (user.displayName) {
            // Generăm temporar un handle din nume până citim din DB
            handleText.innerText = "@" + user.displayName.replace(/\s/g, '').toLowerCase();
        } else {
            handleText.innerText = "@user";
        }
    }
}

async function loadProfileFromDB(user) {
    try {
        const docRef = doc(db, "users", user.uid);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
            const data = snap.data();
            
            // SUS: Numele Real
            if (data.name) document.getElementById('display-name').innerText = data.name;
            
            // JOS: Username cu @
            if (data.username) {
                document.getElementById('display-username').innerText = data.username.startsWith('@') ? data.username : `@${data.username}`;
            }
            
            const bioElem = document.getElementById('display-bio');
            if (bioElem) bioElem.innerText = data.bio ? data.bio : ""; 

            if (!user.isAnonymous && data.photoUrl && data.photoUrl.length > 5) {
                const avatarElem = document.getElementById('display-avatar');
                if (avatarElem.src !== data.photoUrl) {
                    avatarElem.src = data.photoUrl;
                    avatarElem.classList.remove('is-anonymous');
                }
            }
            document.getElementById('val-connections').innerText = data.connections_count || 0;
            document.getElementById('val-friends').innerText = data.friends_count || 0;
            document.getElementById('val-vibes').innerText = data.vibes_count || 0;
        }
    } catch (error) { console.error("Eroare DB:", error); }
}

function setupButtons() {
    const editBtn = document.getElementById('btn-edit-profile');
    if (editBtn) editBtn.onclick = () => window.location.href = '../settings/settings.html?module=edit-profile';
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window.initProfileView);
else window.initProfileView();