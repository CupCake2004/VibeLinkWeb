console.log("✅ Visibility Module Loaded (Full Logic & Edit Profile Fix)");

// 1. IMPORTURI (Firebase v10.11.1)
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } 
    from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged } 
    from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const db = getFirestore();
const auth = getAuth();

// Variabilă globală pentru utilizator
let currentUser = null;

// =========================================================
// 🆕 FIX NAVIGARE: ÎNAPOI LA "EDITARE PROFIL" (Nu la Profilul mare)
// =========================================================
// Această funcție trebuie apelată de butonul săgeată din HTML
window.returnToEditProfile = function() {
    console.log("🔙 Navigare: Setări -> Editare Profil");

    // Încercăm metodele de navigare interne ale setărilor
    if (typeof window.switchTab === 'function') {
        // Varianta 1: Dacă folosești sistemul de tab-uri
        window.switchTab(null, 'edit-profile');
    } 
    else if (typeof window.loadSettingsModule === 'function') {
        // Varianta 2: Dacă folosești încărcarea de module
        window.loadSettingsModule('edit-profile');
    } 
    else {
        console.error("❌ Eroare Critică: Nu găsesc funcția de navigare în setări (switchTab sau loadSettingsModule)!");
        // Fallback de urgență: reîncarcă pagina sau închide overlay-ul dacă nu merge altceva
        const overlay = document.getElementById('overlay-container');
        if(overlay) overlay.style.display = 'none';
    }
};

// =========================================================
// FUNCȚIA DE INIȚIALIZARE (Apelată când se deschide modulul)
// =========================================================
window.initVisibility = function(containerId) {
    console.log(`🚀 Init Visibility Logic in: ${containerId}`);
    
    const toggle = document.getElementById('private-account-toggle');
    if(toggle) toggle.disabled = true; // Dezactivăm butonul până la încărcare

    // Așteptăm Auth
    onAuthStateChanged(auth, (user) => {
        if (user) {
            currentUser = user;
            console.log(`👤 Auth Detected: ${user.uid}`);
            
            // Încărcăm datele
            loadPrivacySetting();
            // Activăm listenerii
            setupEventListeners();
        } else {
            console.log("❌ No user logged in.");
            if(toggle) toggle.disabled = true;
        }
    });
};

// =========================================================
// CONFIGURARE LISTENERS
// =========================================================
function setupEventListeners() {
    const toggle = document.getElementById('private-account-toggle');
    
    if (toggle) {
        // Folosim onchange direct pentru a fi siguri
        toggle.onchange = function() {
            handlePrivacyToggle(this.checked);
        };
        console.log("👂 Toggle Listener attached.");
    } else {
        console.warn("⚠️ Butonul #private-account-toggle nu există în HTML!");
    }
}

// =========================================================
// 1. ÎNCĂRCARE STARE DIN BAZA DE DATE
// =========================================================
async function loadPrivacySetting() {
    if (!currentUser) return;

    const toggle = document.getElementById('private-account-toggle');
    
    try {
        const userRef = doc(db, "user_visibility", currentUser.uid);
        const docSnap = await getDoc(userRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            const isPrivate = data.isPrivate === true; 
            
            console.log(`📥 Status Privat: ${isPrivate}`);

            if(toggle) {
                toggle.checked = isPrivate;
                toggle.disabled = false;
                updateVisualState(isPrivate);
            }
        } else {
            console.log("📥 Nu există setare, creăm default (Public)");
            await setDoc(userRef, {
                isPrivate: false,
                updatedAt: serverTimestamp(),
                uid: currentUser.uid
            }, { merge: true });

            if(toggle) {
                toggle.checked = false;
                toggle.disabled = false;
            }
        }
    } catch (error) {
        console.error("Eroare încărcare setări:", error);
        if(toggle) toggle.disabled = false;
    }
}

// =========================================================
// 2. SALVARE STARE
// =========================================================
async function handlePrivacyToggle(isChecked) {
    if (!currentUser) {
        alert("Trebuie să fii autentificat!");
        // Reset switch visual
        const toggle = document.getElementById('private-account-toggle');
        if(toggle) toggle.checked = !isChecked;
        return;
    }

    console.log(`🔄 Salvare status: ${isChecked}`);
    
    try {
        const userRef = doc(db, "user_visibility", currentUser.uid);
        
        await setDoc(userRef, {
            isPrivate: isChecked, 
            updatedAt: serverTimestamp(),
            uid: currentUser.uid
        }, { merge: true });

        console.log("✅ Setare salvată cu succes.");
        updateVisualState(isChecked);

    } catch (error) {
        console.error("❌ Eroare la salvare:", error);
        const toggle = document.getElementById('private-account-toggle');
        if(toggle) toggle.checked = !isChecked;
        alert("Eroare la salvare. Verifică conexiunea.");
    }
}

// (Opțional) Schimbare iconiță în timp real pentru feedback vizual
function updateVisualState(isPrivate) {
    // Încercăm să găsim iconița din Hero Card
    const icon = document.querySelector('.vis-hero-card .hero-icon i');
    if (icon) {
        if (isPrivate) icon.className = "fa-solid fa-lock";
        else icon.className = "fa-solid fa-user-shield";
    }
}