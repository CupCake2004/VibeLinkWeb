/* frontend/language/language.script.js */

import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Language Manager: Connected & Styled ✅");

const LanguagePage = {
    currentUser: null,
    
    languages: [
        { code: 'en', name: 'English', native: 'English' },
        { code: 'ro', name: 'Română', native: 'Romanian' },
        { code: 'es', name: 'Español', native: 'Spanish' },
        { code: 'fr', name: 'Français', native: 'French' },
        { code: 'de', name: 'Deutsch', native: 'German' },
        { code: 'it', name: 'Italiano', native: 'Italian' },
        { code: 'pt', name: 'Português', native: 'Portuguese' },
        { code: 'ru', name: 'Русский', native: 'Russian' },
        { code: 'ja', name: '日本語', native: 'Japanese' },
        { code: 'zh', name: '中文', native: 'Chinese' },
        { code: 'tr', name: 'Türkçe', native: 'Turkish' },
        { code: 'hu', name: 'Magyar', native: 'Hungarian' }
    ],

    init: function() {
        // 1. Search
        const searchInput = document.getElementById('language-search-input');
        if (searchInput) {
            searchInput.addEventListener('keyup', (e) => this.filterList(e.target.value));
        }

        // 2. Randare Locală
        const currentLang = localStorage.getItem('appLang') || 'en';
        this.renderList(currentLang);

        // 3. Traducere statică
        if(window.LanguageProvider) window.LanguageProvider.translatePage();

        // 4. Sync Firebase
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
        const filtered = this.languages.filter(l => 
            l.name.toLowerCase().includes(lower) || 
            l.native.toLowerCase().includes(lower)
        );
        const current = localStorage.getItem('appLang');
        this.renderList(current, filtered);
    },

    renderList: function(selectedCode, listToRender = null) {
        const container = document.getElementById('language-list-wrapper');
        if (!container) return;

        container.innerHTML = '';
        const targetList = listToRender || this.languages;

        targetList.forEach(lang => {
            const isSelected = (lang.code === selectedCode);
            
            const item = document.createElement('div');
            
            // === CLASE SPECIFICE CSS LIMBĂ ===
            item.className = `lang-item ${isSelected ? 'selected' : ''}`;
            
            item.onclick = () => this.selectLanguage(lang.code);

            // === STRUCTURĂ HTML SPECIFICĂ ===
            item.innerHTML = `
                <div class="lang-text-group">
                    <span class="lang-native">${lang.name}</span>
                    <span class="lang-en">${lang.native}</span>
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

    selectLanguage: async function(code) {
        console.log("Selected Language:", code);
        
        localStorage.setItem('appLang', code);
        this.renderList(code);

        // Aplică limba global
        if (window.LanguageProvider) {
            window.LanguageProvider.setLanguage(code); 
        }

        // Firebase Save
        if (this.currentUser && db) {
            try {
                const docRef = doc(db, "users", this.currentUser.uid, "user_settings", "general");
                await setDoc(docRef, {
                    language: code,
                    last_updated: new Date()
                }, { merge: true });
            } catch (e) {
                console.error("Eroare salvare limbă:", e);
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
                if (data.language) {
                    if (data.language !== localStorage.getItem('appLang')) {
                        localStorage.setItem('appLang', data.language);
                        this.renderList(data.language);
                        if (window.LanguageProvider) window.LanguageProvider.setLanguage(data.language);
                    } else {
                        this.renderList(data.language);
                    }
                }
            }
        } catch (e) {
            console.error("Eroare citire limbă:", e);
        }
    }
};

window.initLanguageList = function() {
    LanguagePage.init();
};