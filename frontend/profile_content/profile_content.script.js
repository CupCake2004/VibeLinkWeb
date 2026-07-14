import { auth, db, storage } from '../login/firebase-config.js'; 
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged, updateProfile } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-storage.js";

console.log("Edit Profile: FORCE OVERWRITE ENABLED");

const DEFAULT_AVATAR_LOCAL = '../assets/default_avatar.png'; 
let currentUser = null;
let selectedFile = null;
let originalProfileData = { name: '', bio: '' };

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
    } catch (e) {}
})();

window.initProfileEdit = function() {
    setupUploadListeners();
    const staticImg = document.querySelector('.img-static-default');
    if(staticImg) staticImg.src = DEFAULT_AVATAR_LOCAL;

    onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            if (!localStorage.getItem('app_user_avatar')) {
                applyAuthDataImmediately(user);
            }
            await loadProfileData(user);
        } else {
            loadDataToForm(null);
        }
    });
};

function applyAuthDataImmediately(user) {
    const inpName = document.getElementById('inp-name');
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

function showToast(message, isError = false) {
    const toast = document.getElementById("toast-notification");
    if (!toast) return;
    toast.innerText = message;
    toast.className = "toast show"; 
    if (isError) toast.classList.add("error");
    setTimeout(function(){ toast.className = toast.className.replace("show", ""); }, 4000);
}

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

async function loadProfileData(user) {
    try {
        const profileRef = doc(db, "users_profile", user.uid);
        const snap = await getDoc(profileRef);
        
        if (snap.exists()) {
            loadDataToForm(snap.data());
        } else {
            loadDataToForm(null);
        }
    } catch (e) {}
}

function loadDataToForm(data) {
    const setVal = (id, val) => { 
        const el = document.getElementById(id); 
        if(el) el.value = val || ''; 
    };

    if (!data) {
        if(currentUser) {
            setVal('inp-name', currentUser.displayName || '');
            originalProfileData.name = currentUser.displayName || '';
            originalProfileData.bio = '';
        }
    } else {
        setVal('inp-name', data.name);
        setVal('inp-website', data.website);
        setVal('inp-bio', data.bio);
        setVal('inp-gender', data.gender || 'unspecified');
        
        originalProfileData.name = data.name || '';
        originalProfileData.bio = data.bio || '';

        const toggle = document.getElementById('inp-suggestions');
        if(toggle) toggle.checked = data.showSuggestions === true;
        
        const count = document.getElementById('char-count');
        if(count && data.bio) count.innerText = data.bio.length;

        if(data.name) localStorage.setItem('app_user_name', data.name);
    }

    const imgEl = document.getElementById('preview-avatar');
    if (imgEl) {
        if (selectedFile) return; 

        let photoUrl = (data && data.photoUrl) ? data.photoUrl : "";

        // REGULA DE AUR: Forțăm poza din Google Auth dacă în baza de date este cea gri default
        if (currentUser && currentUser.photoURL && (!photoUrl || photoUrl.includes('default'))) {
            photoUrl = currentUser.photoURL;
        }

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

window.saveProfileChanges = async function() {
    if(!currentUser) { showToast("Eroare: Autentificare necesară!", true); return; }
    if (!storage) { showToast("Eroare Config!", true); return; }

    const btn = document.getElementById('btn-save-profile');
    btn.disabled = true;
    btn.innerText = "Se salvează...";

    try {
        let photoDownloadUrl = null;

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
        const newBio = document.getElementById('inp-bio').value;
        
        localStorage.setItem('app_user_name', newName);

        const dataToSave = {
            name: newName,
            website: document.getElementById('inp-website').value,
            bio: newBio,
            gender: document.getElementById('inp-gender').value,
            showSuggestions: document.getElementById('inp-suggestions').checked,
            lastUpdated: new Date().toISOString()
        };

        if (photoDownloadUrl) dataToSave.photoUrl = photoDownloadUrl;

        await updateProfile(currentUser, { displayName: newName, photoURL: photoDownloadUrl });
        await setDoc(doc(db, "users_profile", currentUser.uid), dataToSave, { merge: true });
        
        const homeRef = doc(db, "home", currentUser.uid);
        await setDoc(homeRef, { displayName: newName, photoURL: photoDownloadUrl || "" }, { merge: true });

        if (typeof window.logActivity === 'function') {
            if (newName !== originalProfileData.name) {
                window.logActivity('account', 'fa-id-card', 'al_name', 'al_name_changed', newName);
            }
            if (newBio !== originalProfileData.bio) {
                if (newBio.trim() === '') {
                    window.logActivity('account', 'fa-eraser', 'al_bio', 'al_bio_removed', '');
                } else {
                    window.logActivity('account', 'fa-pen', 'al_bio', 'al_bio_changed_to', newBio);
                }
            }
        }

        originalProfileData.name = newName;
        originalProfileData.bio = newBio;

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