/* frontend/home/home.script.js */
console.log("Home Module Loaded 🏠 - Ready to Connect");

window.initHome = function() {
    const connectBtn = document.getElementById('connect-now-btn');
    const statusText = document.getElementById('connection-status');

    if (!connectBtn) {
        console.error("Butonul Connect Now nu a fost găsit!");
        return;
    }

    // LISTENER PENTRU BUTONUL DE CONECTARE
    connectBtn.addEventListener('click', () => {
        console.log("🔌 Connect button clicked!");

        // 1. CITIM SETĂRILE DE FILTRARE (Din LocalStorage)
        const storedSettings = localStorage.getItem('explicitContentSettings');
        let filterSettings = { isEnabled: false, filterLevel: null };

        if (storedSettings) {
            try {
                filterSettings = JSON.parse(storedSettings);
            } catch (e) {
                console.error("Eroare la citirea setărilor de filtru:", e);
            }
        }

        // 2. MODIFICĂM INTERFAȚA (Feedback vizual - Loading)
        connectBtn.classList.add('pulse-animation'); 
        connectBtn.disabled = true; 
        connectBtn.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin"></i> Connecting...`;
        
        // Afișăm statusul
        if (statusText) {
            statusText.classList.remove('hidden');
            statusText.style.display = 'block';
            statusText.style.opacity = '1';
            
            // 3. APLICĂM LOGICA DE FILTRARE (Vizual)
            if (filterSettings.isEnabled) {
                if (filterSettings.filterLevel === 'strict') {
                    statusText.innerHTML = "Searching for matches... <br><span style='color: #4cd137; font-size: 0.9em;'><i class='fa-solid fa-shield'></i> Strict Filter Active</span>";
                } else {
                    statusText.innerHTML = "Searching for matches... <br><span style='color: #fbc531; font-size: 0.9em;'><i class='fa-solid fa-eye-slash'></i> Blurring Sensitive Content</span>";
                }
            } else {
                statusText.innerHTML = "Searching for matches... <br><span style='color: #ff5f56; font-size: 0.9em;'>Unfiltered Mode</span>";
            }
        }

        // 4. PREDAREA ȘTAFETEI CĂTRE CHAT
        // Aici am făcut modificarea: Așteaptă 1.5s și pornește chat-ul
        setTimeout(() => {
            
            // Verificăm dacă funcția din chat.logic.js este încărcată
            if (window.startChatSession) {
                console.log("✅ Match found! Starting chat...");
                window.startChatSession(); // <--- ASTA DESCHIDE CHATUL
            } else {
                // Doar pentru debugging, dacă ai uitat să pui scriptul de chat
                console.error("❌ Eroare: chat.logic.js nu a fost găsit!");
                connectBtn.classList.remove('pulse-animation');
                connectBtn.disabled = false;
                connectBtn.innerHTML = "Error: Chat Module Missing";
            }

        }, 1500); // 1.5 secunde de "căutare" falsă
    });
};

// Auto-start dacă modulul e încărcat independent
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        if(window.initHome) window.initHome();
    });
}