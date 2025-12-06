/* frontend/home/home.script.js */
console.log("Home Module Loaded 🏠 - Ready to Connect");

window.initHome = function() {
    const connectBtn = document.getElementById('connect-now-btn');
    const statusText = document.getElementById('connection-status'); // Asigură-te că ai <p id="connection-status"> în HTML

    if (!connectBtn) {
        console.error("Butonul Connect Now nu a fost găsit!");
        return;
    }

    // LISTENER PENTRU BUTONUL DE CONECTARE
    connectBtn.addEventListener('click', () => {
        console.log("🔌 Connect button clicked!");

        // 1. CITIM SETĂRILE DE FILTRARE (Din LocalStorage - e cel mai rapid)
        const storedSettings = localStorage.getItem('explicitContentSettings');
        let filterSettings = { isEnabled: false, filterLevel: null };

        if (storedSettings) {
            try {
                filterSettings = JSON.parse(storedSettings);
            } catch (e) {
                console.error("Eroare la citirea setărilor de filtru:", e);
            }
        }

        // 2. MODIFICĂM INTERFAȚA (Feedback vizual)
        connectBtn.classList.add('pulse-animation'); // Adaugă efectul de pulsare
        connectBtn.disabled = true; // Previne click-uri duble
        connectBtn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Connecting...`;
        
        // Afișăm statusul
        if (statusText) {
            statusText.classList.remove('hidden');
            statusText.style.display = 'block';
            statusText.style.opacity = '1';
            
            // 3. APLICĂM LOGICA DE FILTRARE
            if (filterSettings.isEnabled) {
                // CAZUL: FILTRU ACTIVAT 🛡️
                if (filterSettings.filterLevel === 'strict') {
                    console.log("🛡️ FILTRU STRICT: Se caută doar conținut 'Family Friendly'.");
                    statusText.innerHTML = "Searching for matches... <br><span style='color: #4cd137; font-size: 0.9em;'><i class='fa-solid fa-shield'></i> Strict Filter Active</span>";
                    
                    // AICI va veni logica de backend: where('isExplicit', '==', false)
                } else {
                    // CAZUL: MEDIU (SAU NULL - Default Safe)
                    console.log("🛡️ FILTRU MEDIU: Se caută, dar imaginile vor fi blurate.");
                    statusText.innerHTML = "Searching for matches... <br><span style='color: #fbc531; font-size: 0.9em;'><i class='fa-solid fa-eye-slash'></i> Blurring Sensitive Content</span>";
                }
            } else {
                // CAZUL: FILTRU DEZACTIVAT 💀
                console.log("⚠️ FILTRU OPRIT: Se afișează tot conținutul.");
                statusText.innerHTML = "Searching for matches... <br><span style='color: #ff5f56; font-size: 0.9em;'>Unfiltered Mode</span>";
            }
        }

        // 4. SIMULARE CONEXIUNE (Doar ca să vezi că merge)
        setTimeout(() => {
            connectBtn.classList.remove('pulse-animation');
            connectBtn.disabled = false;
            connectBtn.innerHTML = `<i class="fa-solid fa-brain"></i> Connect Now`;
            
            if(statusText) statusText.innerHTML = "Connection timed out (Simulation).";
            
            // Aici, în viitor, vom deschide fereastra de chat (OpenChatWindow...)
        }, 3000);
    });
};

// Auto-start dacă modulul e încărcat independent (fallback)
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        if(window.initHome) window.initHome();
    });
}