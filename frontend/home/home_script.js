console.log("Home Logic Loaded (Instant Fix + Modes) ⚡");

// --- 1. CONFIGURARE GLOBALĂ ---
window.initHome = function() {
    console.log("🏠 initHome: Resetting Visual State...");
    
    // Resetăm vizual elementele
    const idleState = document.getElementById('state-idle'); 
    const searchingState = document.getElementById('state-searching'); 
    const chatView = document.getElementById('local-chat-view'); 

    if(idleState) {
        idleState.classList.remove('hidden');
        idleState.style.display = ''; 
    }
    if(searchingState) searchingState.classList.add('hidden'); 
    if(chatView) chatView.classList.add('hidden'); 
};

// --- 2. EVENT LISTENER GLOBAL ---
if (!window.homeGlobalEventsAttached) {
    window.homeGlobalEventsAttached = true;
    console.log("✅ Global Home Listeners Attached to DOCUMENT");

    document.addEventListener('click', function(e) {
        
        // A. BUTONUL CONECTARE
        const connectBtn = e.target.closest('#connect-now-btn');
        if (connectBtn) {
            console.log("🖱️ CLICK DETECTAT: Connect Button");
            e.preventDefault();
            startConnectionProcess();
            return;
        }

        // B. BUTON SEND (Chat)
        const sendBtn = e.target.closest('#send-btn');
        if (sendBtn) {
            handleUserSend();
            return;
        }

        // C. BUTON CLOSE CHAT
        const closeBtn = e.target.closest('#close-chat-btn');
        if (closeBtn) {
            closeChat();
            return;
        }

        // D. SELECTOR VIBE
        const vibeOption = e.target.closest('.vibe-option');
        if (vibeOption) {
            document.querySelectorAll('.vibe-option').forEach(el => el.classList.remove('active'));
            vibeOption.classList.add('active');
        }

        // E. SELECTOR DE MODURI (NOU)
        const modeBtn = e.target.closest('.mode-btn');
        if (modeBtn) {
            document.querySelectorAll('.mode-btn').forEach(el => el.classList.remove('active'));
            modeBtn.classList.add('active');
            
            // Schimbăm UI-ul în funcție de mod
            const mode = modeBtn.dataset.mode;
            updateUIForMode(mode);
        }
    });

    // Ascultăm și tasta Enter pentru chat
    document.addEventListener('keypress', function(e) {
        if (e.key === 'Enter' && e.target.id === 'message-input') {
            handleUserSend();
        }
    });
}

// --- 3. FUNCȚIILE LOGICE ---

// Funcție care schimbă textele (pt Moduri)
function updateUIForMode(mode) {
    const btnText = document.getElementById('connect-btn-text');
    const descText = document.getElementById('mode-description');
    
    if(!btnText || !descText) return;

    if (mode === 'blind') {
        btnText.innerText = "ÎNCEPE CONVERSAȚIA";
        descText.innerText = "Mod Standard • 100% Anonim";
    } else if (mode === 'open') {
        btnText.innerText = "CAUTĂ PARTENER PUBLIC";
        descText.innerText = "Profil Vizibil • Vezi cu cine vorbești";
    } else if (mode === 'squad') {
        btnText.innerText = "INTRĂ ÎN GRUP";
        descText.innerText = "Grupuri Tematice • Maxim 5 persoane";
    } else if (mode === 'blitz') {
        btnText.innerText = "START BLITZ (60s)";
        descText.innerText = "Viteză Maximă • Nu gândi, scrie!";
    }
}

function startConnectionProcess() {
    const searchingState = document.getElementById('state-searching');
    const chatView = document.getElementById('local-chat-view');
    const messagesArea = document.getElementById('messages-area');
    const searchingText = document.getElementById('searching-text');

    // Luăm vibe-ul curent
    const activeVibe = document.querySelector('.vibe-option.active');
    const vibeType = activeVibe ? activeVibe.innerText.trim() : '...';
    
    // Luăm modul curent
    const activeMode = document.querySelector('.mode-btn.active');
    const modeType = activeMode ? activeMode.dataset.mode : 'blind';

    console.log(`🚀 Connecting: Vibe=${vibeType}, Mode=${modeType}`);

    // 1. Afișăm Loading-ul
    if(searchingState) {
        searchingState.classList.remove('hidden');
        if(searchingText) {
            if (modeType === 'squad') searchingText.innerText = `Căutăm un grup ${vibeType}...`;
            else if (modeType === 'blitz') searchingText.innerText = `Căutăm meci rapid...`;
            else searchingText.innerText = `Căutăm partener ${vibeType}...`;
        }
    } else {
        console.error("❌ EROARE: Nu găsesc elementul #state-searching");
    }

    // 2. După 2 secunde -> Intrăm în Chat
    setTimeout(() => {
        if(searchingState) searchingState.classList.add('hidden');
        
        if(chatView) {
            chatView.classList.remove('hidden');
        } else {
            console.error("❌ EROARE: Nu găsesc elementul #local-chat-view");
        }
        
        if(messagesArea) messagesArea.innerHTML = '';
        
        // Mesaj automat adaptat la mod
        let welcomeMsg = "Salut! 👋 Ești aici?";
        if (modeType === 'squad') welcomeMsg = "Bine ai venit în grup! 👥";
        if (modeType === 'blitz') welcomeMsg = "Ai 60 de secunde! Start! ⏱️";

        setTimeout(() => receiveMessage(welcomeMsg), 500);

    }, 2000);
}

function handleUserSend() {
    const input = document.getElementById('message-input');
    if(!input) return;
    
    const text = input.value.trim();
    if (text !== "") {
        addMessageToUI(text, 'sent');
        input.value = ''; 
        input.focus();
    }
}

function receiveMessage(text) {
    addMessageToUI(text, 'received');
}

function addMessageToUI(text, type) {
    const area = document.getElementById('messages-area');
    if(!area) return;

    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${type} fade-in`; 
    
    const now = new Date();
    const timeString = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    msgDiv.innerHTML = `
        <p>${text}</p>
        <span style="font-size: 0.7rem; opacity: 0.6; display: block; text-align: right; margin-top: 4px;">${timeString}</span>
    `;
    area.appendChild(msgDiv);
    area.scrollTop = area.scrollHeight;
}

function closeChat() {
    const chatView = document.getElementById('local-chat-view');
    const searchingState = document.getElementById('state-searching');
    
    if(chatView) chatView.classList.add('hidden');
    if(searchingState) searchingState.classList.add('hidden');
    
    console.log("❌ Chat Closed");
}

// Auto-init de siguranță
if (document.readyState === 'complete' || document.readyState === 'interactive') {
    if(typeof window.initHome === 'function') window.initHome();
} else {
    document.addEventListener('DOMContentLoaded', () => {
        if(typeof window.initHome === 'function') window.initHome();
    });
}