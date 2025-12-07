/* frontend/notifications/notifications.script.js */
import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

console.log("Notifications Manager: Loaded & Syncing 🔔");

const NotificationsManager = {
    currentUser: null,
    
    // 1. CONFIGURARE DEFAULT (Trebuie să fie identică cu ce e în Login)
    state: {
        master: true,        // ATENȚIE: Cheia este 'master', nu 'masterEnabled'
        vib_general: true,
        vib_app: true,
        vib_messages: true
    },

    init: function() {
        console.log(">> INIT Notifications...");
        
        // 2. Încărcăm datele locale și desenăm IMEDIAT
        this.loadFromLocal();
        this.renderUI();

        // 3. Hack pentru siguranță: Mai desenăm o dată după 50ms
        // (Uneori HTML-ul nu e gata randat când rulăm prima oară)
        setTimeout(() => this.renderUI(), 50);

        // 4. Fallback Back Button
        const backBtn = document.querySelector('.notifications-header .back-icon');
        if(backBtn && typeof window.goBackToSettingsMenu === 'undefined') {
            backBtn.onclick = () => {
                if(typeof switchTab === 'function') switchTab(null, 'edit-profile');
            };
        }

        // 5. Sync Cloud
        if (auth) {
            onAuthStateChanged(auth, async (user) => {
                if (user) {
                    this.currentUser = user;
                    await this.syncFromCloud();
                }
            });
        }
    },

    // --- LOGICA DE STATE ---

    updateState: async function(key, value) {
        // Actualizăm starea internă
        this.state[key] = value;
        console.log(`Setting changed: ${key} = ${value}`);
        
        // Actualizăm UI-ul
        this.renderUI();
        
        // Salvăm Local
        localStorage.setItem('notificationSettings', JSON.stringify(this.state));

        // Salvăm în Cloud
        if (this.currentUser && db) {
            try {
                const docRef = doc(db, "user_settings", this.currentUser.uid);
                await setDoc(docRef, {
                    notifications: this.state, 
                    last_updated: new Date()
                }, { merge: true });
            } catch (e) { console.error("Firebase Save Error:", e); }
        }
    },

    loadFromLocal: function() {
        const stored = localStorage.getItem('notificationSettings');
        if (stored) {
            try { 
                const parsed = JSON.parse(stored);
                // Combinăm cu default-urile ca să nu avem valori undefined
                this.state = { ...this.state, ...parsed };
                console.log("Local State Loaded:", this.state);
            } catch(e) { console.error("Local load error", e); }
        }
    },

    syncFromCloud: async function() {
        if (!this.currentUser || !db) return;
        try {
            const snap = await getDoc(doc(db, "user_settings", this.currentUser.uid));
            if (snap.exists() && snap.data().notifications) {
                const cloudData = snap.data().notifications;
                
                // Ne asigurăm că folosim cheile corecte
                this.state = {
                    master: cloudData.master !== undefined ? cloudData.master : true,
                    vib_general: cloudData.vib_general !== undefined ? cloudData.vib_general : true,
                    vib_app: cloudData.vib_app !== undefined ? cloudData.vib_app : true,
                    vib_messages: cloudData.vib_messages !== undefined ? cloudData.vib_messages : true
                };

                localStorage.setItem('notificationSettings', JSON.stringify(this.state));
                this.renderUI();
                console.log("Cloud State Synced:", this.state);
            }
        } catch (e) { console.error(e); }
    },

    // --- LOGICA UI (AICI ERA PROBLEMA) ---

    renderUI: function() {
        // 1. Găsim elementele după ID-urile din HTML-ul tău
        const masterToggle = document.getElementById('master-notif-toggle');
        const vibGeneral = document.getElementById('vib-general');
        const vibApp = document.getElementById('vib-app');
        const vibMessages = document.getElementById('vib-messages');

        // 2. Setăm Master Switch
        if (masterToggle) {
            masterToggle.checked = this.state.master;
            this.updateGroupState(this.state.master);
        }

        // 3. Setăm Sub Switches
        if (vibGeneral) vibGeneral.checked = this.state.vib_general;
        if (vibApp) vibApp.checked = this.state.vib_app;
        if (vibMessages) vibMessages.checked = this.state.vib_messages;
    },

    updateGroupState: function(isEnabled) {
        const group = document.getElementById('vibration-settings-group');
        const subToggles = document.querySelectorAll('.sub-toggle');
        
        if (isEnabled) {
            if(group) group.classList.remove('disabled-group');
            subToggles.forEach(t => t.disabled = false);
        } else {
            if(group) group.classList.add('disabled-group');
            subToggles.forEach(t => t.disabled = true);
        }
    }
};

// --- EXPORT GLOBAL PENTRU HTML ONCHANGE ---

window.toggleMasterNotifications = function() {
    const masterToggle = document.getElementById('master-notif-toggle');
    if(masterToggle) {
        NotificationsManager.updateState('master', masterToggle.checked);
    }
};

window.saveNotifSetting = function(key, value) {
    // HTML-ul tău trimite 'vib_general' etc., ceea ce e corect acum
    NotificationsManager.updateState(key, value);
};

// --- INIT ---
window.initNotifications = function() {
    NotificationsManager.init();
};

// Auto-start
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => NotificationsManager.init());
} else {
    setTimeout(() => NotificationsManager.init(), 100);
}