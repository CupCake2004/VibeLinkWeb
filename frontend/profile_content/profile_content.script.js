import { auth, db, storage } from '../login/firebase-config.js'; 
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

console.log("✏️ Edit Profile: SYNC WITH PROFILE PAGE ✅");

const DEFAULT_AVATAR_LOCAL = '../assets/default_avatar.png'; 
let currentUser = null;
let selectedFile = null;

// --- 0. PRE-ÎNCĂRCARE DIN CACHE (INSTANT) ---
// Asta face ca poza să apară imediat, exact ca pe Profil
(function loadCacheInstant() {
    try {
        const imgEl = document.getElementById('preview-avatar');
        if(!imgEl) return;
        
        const cachedAvatar = localStorage.getItem('app_user_avatar');
        
        // Dacă avem poză în memorie, o punem pe ecran direct
        if (cachedAvatar && !cachedAvatar.includes('default')) {
            imgEl.src = cachedAvatar;
            imgEl.style.display = 'block';
        } else {
            // Dacă nu, o ascundem ca să se vadă cea default (Anonim)
            imgEl.style.display = 'none';
        }
        
        // Pre-încărcare nume
        const cachedName = localStorage.getItem('app_user_name');
        const inpName = document.getElementById('inp-name');
        if(cachedName && inpName) inpName.value = cachedName;

    } catch (e) {
        console.log("Cache error edit:", e);
    }
})();

// --- 1. INITIALIZARE ---
window.initProfileEdit = function() {
    setupUploadListeners();
    const staticImg = document.querySelector('.img-static-default');
    if(staticImg) staticImg.src = DEFAULT_AVATAR_LOCAL;

    onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            await loadProfileData(user);
        } else {
            console.log("⚠️ Nu e nimeni logat.");
            loadDataToForm(null);
        }
    });
};

// --- 2. NOTIFICARE TOAST ---
function showToast(message, isError = false) {
    const toast = document.getElementById("toast-notification");
    if (!toast) return;

    toast.innerText = message;
    toast.className = "toast show"; 
    if (isError) toast.classList.add("error");
    setTimeout(function(){ toast.className = toast.className.replace("show", ""); }, 4000);
}

// --- 3. SELECTARE + PREVIEW FIȘIER ---
window.triggerUpload = function() {
    document.getElementById('file-upload-input')?.click(); 
};

function setupUploadListeners() {
    const fileInput = document.getElementById('file-upload-input');
    const previewImg = document.getElementById('preview-avatar');

    if (fileInput) {
        fileInput.onchange = function(event) {
            const file = event.target.files[0];
            if (file) {
                console.log("📸 Fișier selectat:", file.name);
                selectedFile = file;
                const reader = new FileReader();
                reader.onload = function(e) {
                    if(previewImg) {
                        previewImg.src = e.target.result; 
                        previewImg.style.display = 'block'; 
                        previewImg.style.zIndex = '15'; 
                    }
                };
                reader.readAsDataURL(file);
            }
        };
    }
}

// --- 4. ÎNCĂRCARE DATE (DOAR DACĂ SUNT NOI) ---
async function loadProfileData(user) {
    try {
        const profileRef = doc(db, "users_profile", user.uid);
        const snap = await getDoc(profileRef);
        
        if (snap.exists()) {
            loadDataToForm(snap.data());
        } else {
            loadDataToForm(null);
        }
    } catch (e) { console.error("Eroare load:", e); }
}

function loadDataToForm(data) {
    const setVal = (id, val) => { const el = document.getElementById(id); if(el && !el.value) el.value = val || ''; };

    // Punem datele doar daca inputurile sunt goale (ca sa nu suprascriem cache-ul)
    if (!data) {
        setVal('inp-name', currentUser.displayName || '');
    } else {
        setVal('inp-name', data.name);
        setVal('inp-website', data.website);
        setVal('inp-bio', data.bio);
        setVal('inp-gender', data.gender || 'unspectified');
        const toggle = document.getElementById('inp-suggestions');
        if(toggle) toggle.checked = data.showSuggestions === true;
        const count = document.getElementById('char-count');
        if(count && data.bio) count.innerText = data.bio.length;
    }

    // Logică Imagine - Verificăm dacă linkul din DB e mai nou sau diferit
    const imgEl = document.getElementById('preview-avatar');
    if (imgEl) {
        if (selectedFile) return; // Dacă userul a ales deja o poză nouă, nu o schimbăm

        let photoUrl = (data && data.photoUrl) ? data.photoUrl : (currentUser ? currentUser.photoURL : null);
        const isDefault = !photoUrl || photoUrl.includes('default_avatar') || photoUrl.includes('default_profile_pic');

        if (!isDefault) {
            // Dacă imaginea e diferită de ce avem pe ecran (din cache), o actualizăm
            if (imgEl.src !== photoUrl && !imgEl.src.includes(photoUrl)) {
                imgEl.src = photoUrl;
                imgEl.style.display = 'block';
                // Actualizăm și cache-ul ca să fim siguri
                localStorage.setItem('app_user_avatar', photoUrl);
            } else {
                imgEl.style.display = 'block';
            }
        } else {
            // Doar dacă nu avem nimic în cache, o ascundem
            if(!localStorage.getItem('app_user_avatar')) {
                imgEl.style.display = 'none';
            }
        }
    }
}

// --- 5. SALVARE COMPLETĂ (CHEIA SINCRONIZĂRII) ---
window.saveProfileChanges = async function() {
    console.log("💾 Start Salvare...");
    
    if(!currentUser) { showToast("Eroare: Trebuie să fii autentificat!", true); return; }
    if (!storage) { showToast("Eroare Config: Storage lipsă!", true); return; }

    const btn = document.getElementById('btn-save-profile');
    btn.disabled = true;
    btn.innerText = "Se salvează...";

    try {
        let photoDownloadUrl = null;

        // A. UPLOAD POZĂ
        if (selectedFile) {
            console.log("🚀 Urcăm poza...");
            const fileName = `profile_pic_${Date.now()}`; 
            const storageRef = ref(storage, `user_avatars/${currentUser.uid}/${fileName}`);
            await uploadBytes(storageRef, selectedFile);
            photoDownloadUrl = await getDownloadURL(storageRef);
            console.log("✅ Link poză:", photoDownloadUrl);
            
            // --- CRITIC: ACTUALIZĂM CACHE-UL INSTANT ---
            // Asta face ca pagina de Profil să vadă poza nouă IMEDIAT
            localStorage.setItem('app_user_avatar', photoDownloadUrl);
            
        } else {
            // Dacă nu am schimbat poza, păstrăm ce era (sau din cache)
            photoDownloadUrl = localStorage.getItem('app_user_avatar') || currentUser.photoURL;
        }

        const newName = document.getElementById('inp-name').value;
        // Actualizăm și numele în cache
        localStorage.setItem('app_user_name', newName);

        // B. DATE FIRESTORE
        const dataToSave = {
            name: newName,
            website: document.getElementById('inp-website').value,
            bio: document.getElementById('inp-bio').value,
            gender: document.getElementById('inp-gender').value,
            showSuggestions: document.getElementById('inp-suggestions').checked,
            lastUpdated: new Date().toISOString()
        };

        if (photoDownloadUrl) {
            dataToSave.photoUrl = photoDownloadUrl;
        }

        // C. FIREBASE AUTH UPDATE
        await updateProfile(currentUser, {
            displayName: newName,
            photoURL: photoDownloadUrl
        });

        // D. FIRESTORE UPDATE
        const profileRef = doc(db, "users_profile", currentUser.uid);
        await setDoc(profileRef, dataToSave, { merge: true });

        // E. FINALIZARE
        selectedFile = null; 
        console.log("✅ SALVAT DEFINITIV!");
        showToast("Profil actualizat cu succes!");
        
        // Reset buton
        setTimeout(() => { btn.innerText = "Salvare Modificări"; }, 1000);
        
    } catch (error) {
        console.error("❌ EROARE:", error);
        showToast("Eroare: " + error.message, true);
        btn.innerText = "Reîncearcă";
    } finally {
        btn.disabled = false;
    }
};

const bioInp = document.getElementById('inp-bio');
if(bioInp) bioInp.addEventListener('input', function() { document.getElementById('char-count').innerText = this.value.length; });