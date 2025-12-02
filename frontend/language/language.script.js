/* frontend/language/language.script.js */

// 1. IMPORTURI FIREBASE
import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

console.log("Language UI: Classic Reload + Firebase Sync 🚀");

const ALL_LANGUAGES = [
    { code: 'en', name: 'English', native: 'English' },
    { code: 'ro', name: 'Romanian', native: 'Română' },
    { code: 'es', name: 'Spanish', native: 'Español' },
    { code: 'fr', name: 'French', native: 'Français' },
    { code: 'de', name: 'German', native: 'Deutsch' },
    { code: 'it', name: 'Italian', native: 'Italiano' },
    { code: 'pt', name: 'Portuguese', native: 'Português' },
    { code: 'ru', name: 'Russian', native: 'Русский' },
    { code: 'ja', name: 'Japanese', native: '日本語' },
    { code: 'zh', name: 'Chinese', native: '中文' },
    { code: 'tr', name: 'Turkish', native: 'Türkçe' },
    { code: 'hu', name: 'Hungarian', native: 'Magyar' }
];

let filteredLangs = [...ALL_LANGUAGES];
let currentUser = null; 

// Luăm limba curentă din memoria locală
let currentLangCode = localStorage.getItem('appLang') || 'en'; 

// --- FUNCȚIA DE SELECTARE (GLOBALĂ + RELOAD) ---
// O punem direct pe window ca să fim SIGURI că HTML-ul o vede
window.selectLanguage = async function(code) {
    console.log(`Click pe limba: ${code}`);

    // 1. Salvăm local imediat (pentru viteză)
    localStorage.setItem('appLang', code);
    
    // 2. Dacă suntem logați, salvăm în Firebase (SYNC)
    if (currentUser) {
        try {
            console.log("Saving to Firebase...");
            const docRef = doc(db, "user_settings", currentUser.uid);
            
            // Așteptăm salvarea înainte de reload ca să fim siguri că ajunge la Android
            await setDoc(docRef, { 
                current_language: code,
                last_updated_web: new Date()
            }, { merge: true });
            
            console.log("Saved to Firebase!");
        } catch (e) {
            console.error("Firebase Error:", e);
        }
    }

    // 3. RELOAD PAGINĂ (Cum era codul original)
    // Asta asigură că toată aplicația trece pe noua limbă
    console.log("Reloading page...");
    location.reload();
};

window.initLanguageList = function() {
    console.log(">> INIT Language List...");
    const container = document.getElementById('language-list-wrapper');
    
    if (!container) { 
        setTimeout(window.initLanguageList, 100); 
        return; 
    }

    // Ascultăm Auth doar pentru a ști unde să salvăm, nu pentru a încărca (că avem reload)
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            // Încercăm să vedem dacă pe server e altă limbă decât local
            // Dar nu forțăm schimbarea imediat ca să nu dăm reload infinit
            checkCloudLanguage(user.uid);
        }
    });
    
    setupSearch();
    renderList();
};

// Verifică discret dacă limba din cloud e diferită
async function checkCloudLanguage(uid) {
    try {
        const docRef = doc(db, "user_settings", uid);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            if (data.current_language && data.current_language !== currentLangCode) {
                console.log("Cloud has different language:", data.current_language);
                // Aici decidem: suprascriem localul doar dacă vrem sync la pornire
                // localStorage.setItem('appLang', data.current_language);
                // location.reload(); // Decomentează linia asta dacă vrei auto-sync la login
            }
        }
    } catch (error) { console.error(error); }
}

function setupSearch() {
    const searchInput = document.getElementById('lang-search-input');
    if (searchInput) {
        const newInput = searchInput.cloneNode(true);
        searchInput.parentNode.replaceChild(newInput, searchInput);
        
        newInput.addEventListener('input', (e) => {
            const val = e.target.value.toLowerCase();
            filteredLangs = ALL_LANGUAGES.filter(l => 
                l.name.toLowerCase().includes(val) || 
                l.native.toLowerCase().includes(val)
            );
            renderList();
        });
    }
}

function renderList() {
    const container = document.getElementById('language-list-wrapper');
    if(!container) return;
    
    container.innerHTML = '';

    filteredLangs.forEach(lang => {
        const isSelected = (lang.code === currentLangCode);
        
        const item = document.createElement('div');
        item.className = `lang-item ${isSelected ? 'selected' : ''}`;
        
        // AICI ESTE CHEIA: Folosim onclick direct în HTML către funcția globală
        item.setAttribute('onclick', `selectLanguage('${lang.code}')`);

        item.innerHTML = `
            <div class="lang-text-group">
                <span class="lang-native">${lang.native}</span>
                ${lang.name !== lang.native ? `<span class="lang-en">${lang.name}</span>` : ''}
            </div>
            
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>
        `;

        container.appendChild(item);
    });
}

// Fallback Back Button
if (typeof window.goBackToSettingsMenu === 'undefined') {
    window.goBackToSettingsMenu = function() {
        if(typeof switchTab === 'function') window.switchTab(null, 'edit-profile');
    };
}