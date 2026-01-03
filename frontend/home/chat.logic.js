// chat.logic.js

console.log("💬 Chat Logic Loaded.");

// Funcție globală apelată de Home când conexiunea e "gata"
window.startChatSession = function() {
    console.log("🚀 Switching to Chat Interface...");
    
    // 1. Ascundem Home
    const home = document.querySelector('.home-container');
    if(home) home.style.display = 'none';

    // 2. Arătăm Chat
    const chat = document.getElementById('chat-interface');
    if(chat) chat.style.display = 'flex';
};

// Logica internă a chat-ului
document.addEventListener('DOMContentLoaded', () => {
    const sendBtn = document.getElementById('send-btn');
    const input = document.getElementById('message-input');
    const msgArea = document.getElementById('messages-area');
    const disconnectBtn = document.getElementById('disconnect-btn');

    let msgCount = 0;
    let fullHistory = "";
    const TARGET = 1; // TEST: Pune 1 pentru test rapid, apoi schimbă în 5

    function sendMessage() {
        const txt = input.value.trim();
        if(!txt) return;

        // UI: Adaugă mesaj
        const bubble = document.createElement('div');
        bubble.className = 'message-bubble me';
        bubble.textContent = txt;
        msgArea.appendChild(bubble);
        msgArea.scrollTop = msgArea.scrollHeight;
        
        input.value = '';

        // --- AURA TRIGGER ---
        msgCount++;
        fullHistory += txt + " ";

        // Update Bara Progres (dacă scriptul analytics e încărcat)
        if(window.updateAnalysisProgress) {
            window.updateAnalysisProgress(msgCount, TARGET);
        }

        // DEBLOCARE NEBULOASĂ
        if(msgCount === TARGET) {
            console.log("🔓 TARGET REACHED. Unlocking Aura...");
            if(window.unlockDashboard) {
                window.unlockDashboard(fullHistory);
                
                // Mesaj sistem în chat
                setTimeout(() => {
                    const sys = document.createElement('div');
                    sys.className = 'system-message';
                    sys.style.color = '#00E676';
                    sys.innerText = "System: Neural Analytics Unlocked.";
                    msgArea.appendChild(sys);
                }, 1000);
            }
        }
    }

    if(sendBtn) sendBtn.addEventListener('click', sendMessage);
    
    if(input) input.addEventListener('keypress', (e) => {
        if(e.key === 'Enter') sendMessage();
    });

    if(disconnectBtn) disconnectBtn.addEventListener('click', () => location.reload());
});