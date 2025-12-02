/* frontend/currency/currency.script.js */

// 1. IMPORTURI FIREBASE
import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

console.log("Currency Logic: Firebase Sync Loaded 💰");

const CURRENCIES_DB = [
    { code: 'USD', name: 'United States Dollar', symbol: '$' },
    { code: 'EUR', name: 'Euro', symbol: '€' },
    { code: 'RON', name: 'Romanian Leu', symbol: 'L' },
    { code: 'GBP', name: 'British Pound Sterling', symbol: '£' },
    { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
    { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
    { code: 'CAD', name: 'Canadian Dollar', symbol: '$' },
    { code: 'AUD', name: 'Australian Dollar', symbol: '$' },
    { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
    { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
    { code: 'RUB', name: 'Russian Ruble', symbol: '₽' },
    { code: 'BRL', name: 'Brazilian Real', symbol: 'R$' },
    { code: 'MXN', name: 'Mexican Peso', symbol: '$' },
    { code: 'ZAR', name: 'South African Rand', symbol: 'R' }
];

let currentUser = null;
// Default local sau USD
let currentCurrency = localStorage.getItem('appCurrency') || 'USD'; 

// --- INIȚIALIZARE ---
window.filterCurrencies = function(term) {
    if(!term) term = "";
    const lowerTerm = term.toLowerCase();

    const filtered = CURRENCIES_DB.filter(c => 
        c.name.toLowerCase().includes(lowerTerm) || 
        c.code.toLowerCase().includes(lowerTerm)
    );
    
    renderCurrencyList(filtered);
};

// Aceasta este funcția care pornește totul
// O expunem pe window ca să poată fi apelată de settings.script.js
window.filterCurrencies = function(term) {
    // Folosim această funcție și ca "init" (dacă term e undefined, arată tot)
    const listWrapper = document.getElementById('currency-list');
    if (!listWrapper) {
        // Retry system dacă HTML-ul nu e gata
        setTimeout(() => window.filterCurrencies(term), 100);
        return;
    }
    
    const searchTerm = term || document.getElementById('currency-search-input')?.value || "";
    const lowerTerm = searchTerm.toLowerCase();

    const filtered = CURRENCIES_DB.filter(c => 
        c.name.toLowerCase().includes(lowerTerm) || 
        c.code.toLowerCase().includes(lowerTerm)
    );

    renderCurrencyList(filtered);
};

// START LOGICĂ FIREBASE
(function initFirebaseLogic() {
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            console.log("User logged in (Currency):", user.uid);
            await loadCurrencyFromCloud(user.uid);
        } else {
            console.log("No user. Using local currency:", currentCurrency);
            window.filterCurrencies(); // Randăm cu ce avem local
        }
    });
})();

async function loadCurrencyFromCloud(uid) {
    try {
        const docRef = doc(db, "user_settings", uid);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            // Câmpul este 'selected_currency' (conform discuției pt Android)
            if (data.selected_currency) {
                console.log("Cloud Currency Found:", data.selected_currency);
                currentCurrency = data.selected_currency;
                localStorage.setItem('appCurrency', currentCurrency);
                
                // Re-randăm lista ca să se mute bifa
                window.filterCurrencies();
            }
        }
    } catch (e) {
        console.error("Error loading currency:", e);
    }
}

// --- SELECTARE (SYNC) ---
// Atașăm funcția pe window pentru a fi accesibilă din HTML onclick
window.selectCurrency = async function(code) {
    console.log(`Currency Selected: ${code}`);

    // 1. Update Local & UI Instant
    currentCurrency = code;
    localStorage.setItem('appCurrency', code);
    
    // Păstrăm ce a scris omul în search bar
    const searchInput = document.getElementById('currency-search-input');
    const term = searchInput ? searchInput.value : "";
    window.filterCurrencies(term);

    // 2. Update Cloud
    if (currentUser) {
        try {
            const docRef = doc(db, "user_settings", currentUser.uid);
            await setDoc(docRef, {
                selected_currency: code,
                last_updated_currency: new Date()
            }, { merge: true });
            
            console.log("Currency synced to Firebase!");
        } catch (e) {
            console.error("Firebase Sync Error:", e);
        }
    }
    
    // Opțional: Dacă vrei reload ca la limbă, decomentează linia de mai jos:
    // location.reload(); 
};

// Funcția de Randare
function renderCurrencyList(list) {
    const container = document.getElementById('currency-list');
    if (!container) return;

    container.innerHTML = '';

    list.forEach(curr => {
        const isSelected = (curr.code === currentCurrency);
        
        const card = document.createElement('div');
        card.className = `currency-item ${isSelected ? 'selected' : ''}`;
        
        // IMPORTANT: Apelăm funcția globală
        card.onclick = () => window.selectCurrency(curr.code);

        const rightIconHtml = `
            <div class="check-container">
                <div class="radio-circle">
                    <i class="fa-solid fa-check"></i>
                </div>
            </div>`;

        card.innerHTML = `
            <div class="currency-text-group">
                <span class="currency-name">${curr.code} (${curr.symbol})</span>
                <span class="currency-code">${curr.name}</span>
            </div>
            ${rightIconHtml}
        `;

        container.appendChild(card);
    });
}