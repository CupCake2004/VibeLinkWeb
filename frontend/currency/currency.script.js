/* frontend/currency/currency.script.js */

import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Currency Manager: Connected & Styled 💰✅");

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

    init: function() {
        // 1. Search
        const searchInput = document.getElementById('currency-search-input');
        if (searchInput) {
            searchInput.addEventListener('keyup', (e) => this.filterList(e.target.value));
        }

        // 2. Randare Locală
        const currentCurr = localStorage.getItem('appCurrency') || 'USD';
        this.renderList(currentCurr);

        // 3. Traducere
        if(window.LanguageProvider) window.LanguageProvider.translatePage();

        // 4. Firebase Sync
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
        const lower = term.toLowerCase();
        const filtered = this.currencies.filter(c => 
            c.code.toLowerCase().includes(lower) || 
            c.name.toLowerCase().includes(lower)
        );
        const current = localStorage.getItem('appCurrency');
        this.renderList(current, filtered);
    },

    renderList: function(selectedCode, listToRender = null) {
        const container = document.getElementById('currency-list-wrapper');
        // Fallback pentru vechiul ID
        const actualContainer = container || document.getElementById('currency-list'); 
        if (!actualContainer) return;

        actualContainer.innerHTML = '';
        const targetList = listToRender || this.currencies;

        targetList.forEach(curr => {
            const isSelected = (curr.code === selectedCode);
            
            const item = document.createElement('div');
            
            // === CLASE SPECIFICE CSS MONEDĂ (Identice cu structura Country) ===
            // Dacă nu ai currency-item în CSS, copiază stilul de la country-item
            item.className = `currency-item ${isSelected ? 'selected' : ''}`;
            
            // Stil de siguranță inline dacă lipsește clasa din CSS
            if (!item.className.includes('currency-item')) {
                 item.style.display = 'flex';
                 item.style.justifyContent = 'space-between';
                 item.style.padding = '15px';
                 item.style.border = '1px solid rgba(255,255,255,0.2)';
                 item.style.borderRadius = '12px';
                 item.style.marginBottom = '10px';
                 if(isSelected) item.style.borderColor = 'var(--nav-icon-active)';
            }

            item.onclick = () => this.selectCurrency(curr.code);

            // Traducere nume
            let displayName = curr.name;
            if (window.LanguageProvider) {
                const translated = window.LanguageProvider.getText('curr_' + curr.code);
                if (translated && !translated.startsWith('curr_')) displayName = translated;
            }

            // === STRUCTURĂ HTML ===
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
            actualContainer.appendChild(item);
        });
    },

    selectCurrency: async function(code) {
        console.log("Selected Currency:", code);
        
        localStorage.setItem('appCurrency', code);
        this.renderList(code);

        if (this.currentUser && db) {
            try {
                const docRef = doc(db, "users", this.currentUser.uid, "user_settings", "general");
                await setDoc(docRef, {
                    currency: code,
                    last_updated: new Date()
                }, { merge: true });
                console.log("✅ Monedă salvată în Cloud!");
            } catch (e) {
                console.error("Eroare salvare monedă:", e);
            }
        }
    },

    syncFromCloud: async function() {
        if (!this.currentUser || !db) return;
        try {
            const docRef = doc(db, "users", this.currentUser.uid, "user_settings", "general");
            const snap = await getDoc(docRef);

            if (snap.exists()) {
                const data = snap.data();
                if (data.currency) {
                    localStorage.setItem('appCurrency', data.currency);
                    this.renderList(data.currency);
                }
            }
        } catch (e) {
            console.error("Eroare citire monedă:", e);
        }
    }
};

window.filterCurrencies = function(term) {
    if (CurrencyPage) CurrencyPage.filterList(term);
};

// Pornire
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => CurrencyPage.init());
} else {
    CurrencyPage.init();
}