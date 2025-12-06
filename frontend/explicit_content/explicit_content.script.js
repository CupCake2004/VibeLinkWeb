/* frontend/explicit_content/explicit_content.script.js */
import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Explicit Filter: Event Listener Mode 🛡️✅");

const ExplicitManager = {
    currentUser: null,
    
    // MODIFICARE: Stare inițială corectă (FilterLevel este NULL la început)
    state: {
        isEnabled: false,
        filterLevel: null 
    },

    init: function() {
        console.log(">> INIT Explicit Filter...");

        const toggleBtn = document.getElementById('explicit-filter-toggle');
        const cardStrict = document.getElementById('card-strict');
        const cardMedium = document.getElementById('card-medium');

        if (!toggleBtn || !cardStrict) {
            setTimeout(() => this.init(), 100);
            return;
        }

        // Clonăm pentru a curăța listenerii vechi
        const newToggle = toggleBtn.cloneNode(true);
        toggleBtn.parentNode.replaceChild(newToggle, toggleBtn);
        
        const newCardStrict = cardStrict.cloneNode(true);
        cardStrict.parentNode.replaceChild(newCardStrict, cardStrict);
        
        const newCardMedium = cardMedium.cloneNode(true);
        cardMedium.parentNode.replaceChild(newCardMedium, cardMedium);

        // --- LISTENERI ---

        // 1. Switch Principal
        newToggle.addEventListener('change', (e) => {
            const isChecked = e.target.checked;
            // Când activăm, păstrăm nivelul existent (sau null), doar schimbăm starea generală
            this.updateState('isEnabled', isChecked);
        });

        // 2. Card Strict
        newCardStrict.addEventListener('click', (e) => {
            // Putem selecta nivelul DOAR dacă filtrul este activat
            if (this.state.isEnabled) {
                // Prevenim dubla declanșare dacă se dă click direct pe switch-ul mic
                if (e.target.tagName !== 'INPUT') {
                    const switchStrict = document.getElementById('switch-strict');
                    if(switchStrict && !switchStrict.disabled) switchStrict.checked = true;
                }
                this.updateState('filterLevel', 'strict');
            }
        });

        // 3. Card Mediu
        newCardMedium.addEventListener('click', (e) => {
            if (this.state.isEnabled) {
                 // Prevenim dubla declanșare
                 if (e.target.tagName !== 'INPUT') {
                    const switchMedium = document.getElementById('switch-medium');
                    if(switchMedium && !switchMedium.disabled) switchMedium.checked = true;
                }
                this.updateState('filterLevel', 'medium');
            }
        });

        // Încărcare date
        this.loadFromLocal();
        
        if (auth) {
            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    this.currentUser = user;
                    await this.syncFromCloud();
                }
            });
        }

        this.renderUI();

        if(window.LanguageProvider) window.LanguageProvider.translatePage();
    },

    updateState: async function(key, value) {
        // Actualizăm starea locală
        this.state[key] = value;
        
        // Dacă dezactivăm filtrul, putem alege să resetăm nivelul la null sau să îl păstrăm în memorie.
        // Pentru UI curat, dacă e disabled, vizual nu contează, dar logic e bine să rămână setat ca să nu piardă preferința userului.
        // Totuși, cerința ta a fost ca la început să fie null.
        
        this.renderUI();
        
        localStorage.setItem('explicitContentSettings', JSON.stringify(this.state));

        if (this.currentUser && db) {
            try {
                console.log("Sending to Firebase:", this.state);
                const docRef = doc(db, "user_settings", this.currentUser.uid);
                await setDoc(docRef, {
                    explicit_content: this.state,
                    last_updated: new Date()
                }, { merge: true });
            } catch (e) { console.error("Firebase Error:", e); }
        }
    },

    renderUI: function() {
        const toggle = document.getElementById('explicit-filter-toggle');
        const container = document.getElementById('protection-levels-container');
        
        // Luăm switch-urile mici
        const switchStrict = document.getElementById('switch-strict');
        const switchMedium = document.getElementById('switch-medium');

        if (!toggle) return;

        // 1. Setăm Switch-ul Principal
        toggle.checked = this.state.isEnabled;

        // 2. Gestionăm zona de jos (Activat/Dezactivat)
        if (this.state.isEnabled) {
            container.classList.remove('disabled-section');
            container.style.opacity = "1";
            container.style.pointerEvents = "auto";
            container.style.filter = "none";

            // IMPORTANT: Scoatem atributul disabled de pe input-uri ca să poată fi clickuite
            if(switchStrict) switchStrict.disabled = false;
            if(switchMedium) switchMedium.disabled = false;

        } else {
            container.classList.add('disabled-section');
            container.style.opacity = "0.4";
            container.style.pointerEvents = "none";
            container.style.filter = "grayscale(1)";

            // Le dezactivăm și în HTML
            if(switchStrict) switchStrict.disabled = true;
            if(switchMedium) switchMedium.disabled = true;
        }

        // 3. Setăm care switch este bifat (Logica de NULL inclusă)
        if (switchStrict && switchMedium) {
            if (this.state.filterLevel === 'strict') {
                switchStrict.checked = true;
                switchMedium.checked = false;
            } else if (this.state.filterLevel === 'medium') {
                switchStrict.checked = false;
                switchMedium.checked = true;
            } else {
                // CAZUL NULL: Niciunul nu este selectat
                switchStrict.checked = false;
                switchMedium.checked = false;
            }
        }
    },

    loadFromLocal: function() {
        const stored = localStorage.getItem('explicitContentSettings');
        if (stored) { 
            try { 
                const parsed = JSON.parse(stored);
                // Ne asigurăm că avem structura corectă
                this.state = {
                    isEnabled: parsed.isEnabled || false,
                    filterLevel: parsed.filterLevel || null // Dacă nu există, e null
                };
            } catch(e){} 
        }
    },

    syncFromCloud: async function() {
        if (!this.currentUser || !db) return;
        try {
            const snap = await getDoc(doc(db, "user_settings", this.currentUser.uid));
            if (snap.exists() && snap.data().explicit_content) {
                const cloudData = snap.data().explicit_content;
                
                // Actualizăm starea cu ce vine din cloud
                this.state = {
                    isEnabled: cloudData.isEnabled || false,
                    filterLevel: cloudData.filterLevel || null // Respectă null dacă vine din bază
                };

                localStorage.setItem('explicitContentSettings', JSON.stringify(this.state));
                this.renderUI();
            }
        } catch (e) { console.error(e); }
    }
};

window.initExplicitContent = function() {
    ExplicitManager.init();
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => ExplicitManager.init());
} else {
    setTimeout(() => ExplicitManager.init(), 100);
}