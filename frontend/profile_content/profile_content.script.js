import { auth, db, storage } from '../login/firebase-config.js'; 
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

console.log("✏️ Edit Profile: FORCE OVERWRITE ENABLED 🚀");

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

            // Încărcăm Auth Data rapid, dar baza de date va fi autoritatea finală
            if (!localStorage.getItem('app_user_avatar')) {
                applyAuthDataImmediately(user);
            }

            // Cerem datele complete din baza de date
            await loadProfileData(user);
        } else {
            loadDataToForm(null);
        }
    });
};

function applyAuthDataImmediately(user) {
    const inpName = document.getElementById('inp-name');
    // Aici păstrăm verificarea !value doar pentru Auth data (ca fallback rapid)
    if (inpName && !inpName.value) {
        inpName.value = user.displayName || "";
    }

    const imgEl = document.getElementById('preview-avatar');
    if (imgEl && user.photoURL) {
        imgEl.src = user.photoURL;
        imgEl.style.display = 'block';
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
            // Dacă găsim date în DB, le trimitem la formular
            loadDataToForm(snap.data());
        } else {
            // Dacă nu există, fallback la null
            loadDataToForm(null);
        }
    } catch (e) { console.error("Eroare load:", e); }
}

function loadDataToForm(data) {
    // === FIX MAJOR AICI ===
    // Am scos condiția "!el.value". 
    // Acum setVal SUPRASCRIE orice valoare (inclusiv cache-ul "Bright Comet") cu datele reale din DB.
    const setVal = (id, val) => { 
        const el = document.getElementById(id); 
        if(el) el.value = val || ''; // Force update
    };

    if (!data) {
        // Fallback Auth
        if(currentUser) setVal('inp-name', currentUser.displayName || '');
    } else {
        // Date reale din DB
        setVal('inp-name', data.name);
        setVal('inp-website', data.website);
        setVal('inp-bio', data.bio);
        setVal('inp-gender', data.gender || 'unspecified');
        
        const toggle = document.getElementById('inp-suggestions');
        if(toggle) toggle.checked = data.showSuggestions === true;
        
        const count = document.getElementById('char-count');
        if(count && data.bio) count.innerText = data.bio.length;

        // Actualizăm și cache-ul local cu numele corect ca să nu mai apară cel vechi data viitoare
        if(data.name) localStorage.setItem('app_user_name', data.name);
    }

    // Logică Imagine
    const imgEl = document.getElementById('preview-avatar');
    if (imgEl) {
        if (selectedFile) return; 

        let photoUrl = (data && data.photoUrl) ? data.photoUrl : (currentUser ? currentUser.photoURL : null);
        const isDefault = !photoUrl || photoUrl.includes('default_avatar') || photoUrl.includes('default_profile_pic');

        if (!isDefault) {
            if (imgEl.src !== photoUrl && !imgEl.src.includes(photoUrl)) {
                imgEl.src = photoUrl;
            }
            imgEl.style.display = 'block';
            localStorage.setItem('app_user_avatar', photoUrl);
        } else {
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

        // Facem update și pe Auth și pe Firestore
        await updateProfile(currentUser, { displayName: newName, photoURL: photoDownloadUrl });
        await setDoc(doc(db, "users_profile", currentUser.uid), dataToSave, { merge: true });
        
        // IMPORTANT: Actualizăm și în HOME ca să se vadă numele nou imediat
        const homeRef = doc(db, "home", currentUser.uid);
        await setDoc(homeRef, { displayName: newName, photoURL: photoDownloadUrl || "" }, { merge: true });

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