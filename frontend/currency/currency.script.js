import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Currency Manager: Loaded via Module System ✅");

const CurrencyPage = {
    currentUser: null,
    
    currencies: [
        { code: 'USD', name: 'United States Dollar', symbol: '$' },
        { code: 'EUR', name: 'Euro', symbol: '€' },
        { code: 'RON', name: 'Romanian Leu', symbol: 'L' },
        { code: 'GBP', name: 'British Pound', symbol: '£' },
        { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
        { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
        { code: 'CAD', name: 'Canadian Dollar', symbol: '$' },
        { code: 'AUD', name: 'Australian Dollar', symbol: '$' }
    ],

    // Funcția care pornește totul
    init: function() {
        console.log("CurrencyPage: STARTING initialization...");
        
        // 1. Activăm căutarea (cu protecție să nu dublăm listenerele)
        const searchInput = document.getElementById('currency-search-input');
        if (searchInput) {
            const newInput = searchInput.cloneNode(true);
            searchInput.parentNode.replaceChild(newInput, searchInput);
            newInput.addEventListener('keyup', (e) => this.filterList(e.target.value));
            this.searchInput = newInput;
        }

        // 2. Randăm lista imediat
        const currentCurr = localStorage.getItem('appCurrency') || 'USD';
        this.renderList(currentCurr);

        // 3. Traduceri
        if(window.LanguageProvider) window.LanguageProvider.translatePage();

        // 4. Conectare la Firebase
        if (auth) {
            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    this.currentUser = user;
                    await this.syncFromCloud();
                }
            });
        }
    },

    filterList: function(term) {
        if(!term) return; // Protecție
        const lower = term.toLowerCase();
        const filtered = this.currencies.filter(c => 
            c.code.toLowerCase().includes(lower) || 
            c.name.toLowerCase().includes(lower)
        );
        const current = localStorage.getItem('appCurrency');
        this.renderList(current, filtered);
    },

    renderList: function(selectedCode, listToRender = null) {
        const container = document.getElementById('currency-list-wrapper') || document.getElementById('currency-list');
        
        if (!container) {
            console.error("CurrencyPage: NU găsesc containerul html (#currency-list-wrapper)!");
            return;
        }

        container.innerHTML = '';
        const targetList = listToRender || this.currencies;

        targetList.forEach(curr => {
            const isSelected = (curr.code === selectedCode);
            const item = document.createElement('div');
            
            // Folosim clasele tale
            item.className = `currency-item ${isSelected ? 'selected' : ''}`;
            
            // Fallback styles
            if (!item.classList.contains('currency-item')) {
                 item.style.display = 'flex';
                 item.style.justifyContent = 'space-between';
                 item.style.padding = '15px';
                 item.style.border = '1px solid rgba(255,255,255,0.2)';
                 item.style.borderRadius = '12px';
                 item.style.marginBottom = '10px';
                 item.style.cursor = 'pointer';
                 if(isSelected) item.style.border = '2px solid #B06AB3';
            }

            item.onclick = () => this.selectCurrency(curr.code);

            let displayName = curr.name;
            if (window.LanguageProvider) {
                const translated = window.LanguageProvider.getText('curr_' + curr.code);
                if (translated && !translated.startsWith('curr_')) displayName = translated;
            }

            item.innerHTML = `
                <div class="currency-text-group">
                    <span class="currency-code-title">
                        <span style="font-weight:700; width:40px; display:inline-block;">${curr.code}</span>
                        <span>${curr.symbol}</span>
                    </span>
                    <span class="currency-full-name" style="opacity: 0.7; font-size:13px;">${displayName}</span>
                </div>
                
                <div class="check-container">
                    <div class="radio-circle">
                        <i class="fa-solid fa-check"></i>
                    </div>
                </div>
            `;
            container.appendChild(item);
        });
    },

    selectCurrency: async function(code) {
        console.log("Selected Currency:", code);
        localStorage.setItem('appCurrency', code);
        this.renderList(code);

        if (this.currentUser && db) {
            try {
                const docRef = doc(db, "user_settings", this.currentUser.uid);
                await setDoc(docRef, {
                    currency: code,
                    last_updated: new Date()
                }, { merge: true });
            } catch (e) {
                console.error("Eroare salvare monedă:", e);
            }
        }
    },

    syncFromCloud: async function() {
        if (!this.currentUser || !db) return;
        try {
            const docRef = doc(db, "user_settings", this.currentUser.uid);
            const snap = await getDoc(docRef);

            if (snap.exists()) {
                const data = snap.data();
                if (data.currency && data.currency !== localStorage.getItem('appCurrency')) {
                    localStorage.setItem('appCurrency', data.currency);
                    this.renderList(data.currency);
                }
            }
        } catch (e) {
            console.error("Eroare citire monedă:", e);
        }
    }
};

// === ASTA E PARTEA CRITICĂ PENTRU NOUL CONTROLLER ===
// Expunem o funcție clară de INIT, nu doar filtrul
window.initCurrencyPage = function() {
    CurrencyPage.init();
};

// Păstrăm și filtrul global în caz că HTML-ul îl cere
window.filterCurrencies = function(term) {
    if (CurrencyPage) CurrencyPage.filterList(term);
};