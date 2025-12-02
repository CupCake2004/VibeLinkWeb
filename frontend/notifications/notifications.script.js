/* frontend/notifications/notifications.script.js */
console.log("Notifications Logic Loaded 🔔");

// Configurația Default
const DEFAULT_SETTINGS = {
    master: true,
    vib_general: true,
    vib_app: true,
    vib_messages: true
};

window.initNotifications = function() {
    console.log(">> INIT Notifications...");
    loadSettings();
    
    // Fallback Back Button
    if (typeof window.goBackToSettingsMenu === 'undefined') {
        // Atașăm manual dacă nu există global
        const backBtn = document.querySelector('.notifications-header .back-icon');
        if(backBtn) {
            backBtn.onclick = () => {
                if(typeof switchTab === 'function') switchTab(null, 'edit-profile');
            };
        }
    }
};

function loadSettings() {
    // Încărcăm Master Switch
    const masterState = localStorage.getItem('notif_master') !== 'false'; // Default true
    const masterToggle = document.getElementById('master-toggle');
    if (masterToggle) {
        masterToggle.checked = masterState;
        updateSubSettingsState(masterState);
    }

    // Încărcăm Sub-Setările
    ['vib_general', 'vib_app', 'vib_messages'].forEach(key => {
        const val = localStorage.getItem(`notif_${key}`) !== 'false';
        const el = document.getElementById(key.replace('_', '-')); // vib_general -> vib-general
        if (el) el.checked = val;
    });
}

window.toggleMasterNotifications = function() {
    const masterToggle = document.getElementById('master-toggle');
    const isEnabled = masterToggle.checked;
    
    localStorage.setItem('notif_master', isEnabled);
    console.log(`Master Notifications: ${isEnabled}`);
    
    // Activăm/Dezactivăm vizual restul opțiunilor
    updateSubSettingsState(isEnabled);
};

window.saveNotificationSetting = function(key, value) {
    localStorage.setItem(`notif_${key}`, value);
    console.log(`Setting ${key}: ${value}`);
};

function updateSubSettingsState(isEnabled) {
    const group = document.getElementById('vibration-settings-group');
    const subToggles = document.querySelectorAll('.sub-toggle');
    
    if (isEnabled) {
        group.classList.remove('disabled-group');
        subToggles.forEach(t => t.disabled = false);
    } else {
        group.classList.add('disabled-group');
        subToggles.forEach(t => t.disabled = true);
    }
}