import { auth, db, storage } from '../login/firebase-config.js'; 
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

console.log("✏️ Edit Profile: INSTANT SYNC & AUTH FALLBACK 🚀");

const DEFAULT_AVATAR_LOCAL = '../assets/default_avatar.png'; 
let currentUser = null;
let selectedFile = null;

// --- 0. PRE-ÎNCĂRCARE DIN CACHE (INSTANT) ---
(function loadCacheInstant() {
    try {
        const imgEl = document.getElementById('preview-avatar');
        if(!imgEl) return;
        
        const cachedAvatar = localStorage.getItem('app_user_avatar');
        
        if (cachedAvatar && !cachedAvatar.includes('default')) {
            imgEl.src = cachedAvatar;
            imgEl.style.display = 'block';
        } else {
            // Dacă e default în cache, ascundem img tag (se vede background-ul)
            imgEl.style.display = 'none';
        }
        
        const cachedName = localStorage.getItem('app_user_name');
        const inpName = document.getElementById('inp-name');
        if(cachedName && inpName) inpName.value = cachedName;

    } catch (e) { console.log("Cache error edit:", e); }
})();

// --- 1. INITIALIZARE ---
window.initProfileEdit = function() {
    setupUploadListeners();
    const staticImg = document.querySelector('.img-static-default');
    if(staticImg) staticImg.src = DEFAULT_AVATAR_LOCAL;

    onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;

            // FIX PERFORMANȚĂ: Dacă nu avem cache, luăm datele din Google INSTANT
            if (!localStorage.getItem('app_user_avatar')) {
                applyAuthDataImmediately(user);
            }

            // Apoi cerem datele complete din baza de date
            await loadProfileData(user);
        } else {
            loadDataToForm(null);
        }
    });
};

// --- FUNCȚIE NOUĂ: Elimină delay-ul de 2 secunde la primul login ---
function applyAuthDataImmediately(user) {
    const inpName = document.getElementById('inp-name');
    if (inpName && !inpName.value) {
        inpName.value = user.displayName || "";
    }

    const imgEl = document.getElementById('preview-avatar');
    if (imgEl && user.photoURL) {
        imgEl.src = user.photoURL;
        imgEl.style.display = 'block';
        // Salvăm în cache ca să fie pregătit pentru celălalt ecran
        localStorage.setItem('app_user_avatar', user.photoURL);
    }
}

// --- 2. NOTIFICARE TOAST ---
function showToast(message, isError = false) {
    const toast = document.getElementById("toast-notification");
    if (!toast) return;
    toast.innerText = message;
    toast.className = "toast show"; 
    if (isError) toast.classList.add("error");
    setTimeout(function(){ toast.className = toast.className.replace("show", ""); }, 4000);
}

// --- 3. UPLOAD LISTENERS ---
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

// --- 4. ÎNCĂRCARE DATE FIRESTORE ---
async function loadProfileData(user) {
    try {
        const profileRef = doc(db, "users_profile", user.uid);
        const snap = await getDoc(profileRef);
        
        if (snap.exists()) {
            loadDataToForm(snap.data());
        } else {
            // Dacă nu există profil în DB, folosim Auth data ca fallback
            loadDataToForm(null);
        }
    } catch (e) { console.error("Eroare load:", e); }
}

function loadDataToForm(data) {
    const setVal = (id, val) => { const el = document.getElementById(id); if(el && !el.value) el.value = val || ''; };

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

    // Logică Imagine
    const imgEl = document.getElementById('preview-avatar');
    if (imgEl) {
        if (selectedFile) return; // Nu suprascriem dacă userul a ales un fișier local

        let photoUrl = (data && data.photoUrl) ? data.photoUrl : (currentUser ? currentUser.photoURL : null);
        const isDefault = !photoUrl || photoUrl.includes('default_avatar') || photoUrl.includes('default_profile_pic');

        if (!isDefault) {
            if (imgEl.src !== photoUrl && !imgEl.src.includes(photoUrl)) {
                imgEl.src = photoUrl;
            }
            imgEl.style.display = 'block';
            // Sync Cache
            localStorage.setItem('app_user_avatar', photoUrl);
        } else {
            // Dacă e default, ascundem img tag (pentru a vedea background-ul zoomed)
            imgEl.style.display = 'none';
        }
    }
}

// --- 5. SALVARE ---
window.saveProfileChanges = async function() {
    if(!currentUser) { showToast("Eroare: Autentificare necesară!", true); return; }
    if (!storage) { showToast("Eroare Config!", true); return; }

    const btn = document.getElementById('btn-save-profile');
    btn.disabled = true;
    btn.innerText = "Se salvează...";

    try {
        let photoDownloadUrl = null;

        // A. UPLOAD POZĂ
        if (selectedFile) {
            const fileName = `profile_pic_${Date.now()}`; 
            const storageRef = ref(storage, `user_avatars/${currentUser.uid}/${fileName}`);
            await uploadBytes(storageRef, selectedFile);
            photoDownloadUrl = await getDownloadURL(storageRef);
            
            // UPDATE INSTANT CACHE (pentru pagina Profil)
            localStorage.setItem('app_user_avatar', photoDownloadUrl);
            
        } else {
            photoDownloadUrl = localStorage.getItem('app_user_avatar') || currentUser.photoURL;
        }

        const newName = document.getElementById('inp-name').value;
        localStorage.setItem('app_user_name', newName);

        // B. SAVE DB
        const dataToSave = {
            name: newName,
            website: document.getElementById('inp-website').value,
            bio: document.getElementById('inp-bio').value,
            gender: document.getElementById('inp-gender').value,
            showSuggestions: document.getElementById('inp-suggestions').checked,
            lastUpdated: new Date().toISOString()
        };

        if (photoDownloadUrl) dataToSave.photoUrl = photoDownloadUrl;

        await updateProfile(currentUser, { displayName: newName, photoURL: photoDownloadUrl });
        await setDoc(doc(db, "users_profile", currentUser.uid), dataToSave, { merge: true });

        selectedFile = null; 
        showToast("Salvat cu succes!");
        setTimeout(() => { btn.innerText = "Salvare Modificări"; }, 1000);
        
    } catch (error) {
        showToast("Eroare: " + error.message, true);
        btn.innerText = "Reîncearcă";
    } finally {
        btn.disabled = false;
    }
};

const bioInp = document.getElementById('inp-bio');
if(bioInp) bioInp.addEventListener('input', function() { document.getElementById('char-count').innerText = this.value.length; });