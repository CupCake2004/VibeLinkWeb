/* frontend/country_region/country_region.script.js */
import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Country Manager: Root Sync & Design Updated 🌍✅");

const CountryManager = {
    currentUser: null,
    
    countries: [
        { code: 'RO', name: 'Romania', flag: '🇷🇴' },
        { code: 'US', name: 'United States', flag: '🇺🇸' },
        { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
        { code: 'DE', name: 'Germany', flag: '🇩🇪' },
        { code: 'FR', name: 'France', flag: '🇫🇷' },
        { code: 'IT', name: 'Italy', flag: '🇮🇹' },
        { code: 'ES', name: 'Spain', flag: '🇪🇸' },
        { code: 'MD', name: 'Moldova', flag: '🇲🇩' },
        { code: 'HU', name: 'Hungary', flag: '🇭🇺' },
        { code: 'TR', name: 'Turkey', flag: '🇹🇷' },
        { code: 'RU', name: 'Russia', flag: '🇷🇺' },
        { code: 'JP', name: 'Japan', flag: '🇯🇵' },
        { code: 'CN', name: 'China', flag: '🇨🇳' }
    ],

    init: function() {
        const searchInput = document.getElementById('country-search-input');
        if (searchInput) {
            searchInput.addEventListener('keyup', (e) => this.filterCountries(e.target.value));
        }

        // Luăm codul salvat sau default US
        const localCode = localStorage.getItem('appCountryCode') || 'US';
        this.renderList(localCode);

        if(window.LanguageProvider) window.LanguageProvider.translatePage();

        if (auth) {
            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    this.currentUser = user;
                    await this.syncFromCloud();
                }
            });
        }
    },

    filterCountries: function(term) {
        const lowerTerm = term.toLowerCase();
        const filtered = this.countries.filter(c => c.name.toLowerCase().includes(lowerTerm));
        const currentCode = localStorage.getItem('appCountryCode');
        this.renderList(currentCode, filtered);
    },

    renderList: function(selectedCode, listToRender = null) {
        const listContainer = document.getElementById('country-list-wrapper');
        if (!listContainer) return;

        listContainer.innerHTML = '';
        const targetList = listToRender || this.countries;

        targetList.forEach(country => {
            const isSelected = (country.code === selectedCode);
            
            const item = document.createElement('div');
            
            // Folosim clasa din CSS-ul tău: .country-item
            item.className = `country-item ${isSelected ? 'selected' : ''}`;
            
            item.onclick = () => this.selectCountry(country);
            
            // Structura HTML exactă pentru CSS-ul tău
            item.innerHTML = `
                <div class="country-text-group">
                    <span class="country-code-title">
                        <span style="font-weight: normal; margin-right: 8px;">${country.flag}</span>
                        ${country.name}
                    </span>
                    <span class="country-full-name" style="opacity: 0.6;">Region: ${country.code}</span>
                </div>
                
                <div class="check-container">
                    <div class="radio-circle">
                        <i class="fa-solid fa-check"></i>
                    </div>
                </div>
            `;
            
            listContainer.appendChild(item);
        });
    },

    selectCountry: async function(country) {
        console.log("Selected Country:", country.name);
        this.renderList(country.code);
        localStorage.setItem('appCountryCode', country.code);

        if (this.currentUser && db) {
            try {
                // MODIFICARE: Salvăm în user_settings/{uid} (Root Collection)
                const docRef = doc(db, "user_settings", this.currentUser.uid);
                
                await setDoc(docRef, {
                    country: country.name,
                    country_code: country.code,
                    last_updated: new Date()
                }, { merge: true });
                
                console.log("✅ Țara salvată în Cloud:", country.code);
            } catch (e) {
                console.error("Eroare salvare țară:", e);
            }
        }
    },

    syncFromCloud: async function() {
        if (!this.currentUser || !db) return;
        try {
            // MODIFICARE: Citim din user_settings/{uid} (Root Collection)
            const docRef = doc(db, "user_settings", this.currentUser.uid);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                const data = docSnap.data();
                if (data.country_code) {
                    // Actualizăm doar dacă e diferit de local
                    if (localStorage.getItem('appCountryCode') !== data.country_code) {
                        localStorage.setItem('appCountryCode', data.country_code);
                        this.renderList(data.country_code);
                    }
                }
            }
        } catch (e) {
            console.error("Eroare citire țară:", e);
        }
    }
};

window.initCountryRegion = function() {
    CountryManager.init();
};