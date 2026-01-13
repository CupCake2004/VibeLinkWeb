/* frontend/home/chat.script.js */
import { db } from '../login/firebase-config.js'; 
import { doc, updateDoc, arrayUnion, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js"; 

export const ChatController = {
    isChatActive: false,
    exitCallback: null, // Funcția care ne duce înapoi în Home
    
    // --- 1. INITIALIZARE ---
    init: function(callbackFunction) {
        console.log("💬 Chat Module Loaded");
        this.exitCallback = callbackFunction; 
        
        // Ascultăm butoanele specifice chat-ului
        const closeBtn = document.getElementById('close-chat-btn');
        const sendBtn = document.getElementById('send-btn');
        const input = document.getElementById('message-input');
        
        // Folosim arrow functions ca să păstrăm "this" corect
        if (closeBtn) closeBtn.onclick = () => this.closeChat();
        
        if (sendBtn) sendBtn.onclick = () => this.sendMessage();
        
        // Trimite cu Enter
        if (input) {
            input.onkeypress = (e) => {
                if(e.key === 'Enter') this.sendMessage();
            };
        }
    },

    // --- 2. LOGICA DE MATCHMAKING (RADAR) ---
    startMatchmaking: function() {
        this.showRadar();
    },

    showRadar: function() {
        const matchOverlay = document.getElementById('matchmaking-overlay');
        const dashboard = document.querySelector('.fixed-dashboard-grid');

        // Afișăm radarul
        if(matchOverlay) matchOverlay.classList.remove('hidden');

        // Ascundem dashboard-ul (home-ul) după ce animația de slide s-a terminat (800ms)
        setTimeout(() => {
            if(dashboard) dashboard.classList.add('hidden');
        }, 800);

        // Simulăm găsirea partenerului după 3.5 secunde
        // (Aici vom pune Firebase mai târziu)
        setTimeout(() => {
            this.enterChatRoom();
        }, 3500);
    },

    // --- 3. INTRAREA ÎN CHAT ---
    enterChatRoom: function() {
        this.isChatActive = true;
        const matchOverlay = document.getElementById('matchmaking-overlay');
        const chatView = document.getElementById('local-chat-view');

        // Oprim radarul
        if(matchOverlay) matchOverlay.classList.add('hidden');
        
        // Afișăm fereastra de chat
        if(chatView) {
            chatView.classList.remove('hidden');
            chatView.classList.add('fade-in-up');
            
            // Mesaj de sistem de start
            const msgsArea = document.getElementById('messages-area');
            if(msgsArea) {
                // Curățăm chat-ul vechi
                msgsArea.innerHTML = `
                    <div class="system-message">
                        <i class="fa-solid fa-sparkles"></i> Te-am conectat! Spune "Salut".
                    </div>`;
            }
        }
    },

    // --- 4. IEȘIREA DIN CHAT ---
    closeChat: function() {
        this.isChatActive = false;
        const chatView = document.getElementById('local-chat-view');
        
        // Ascundem chat-ul
        if(chatView) {
            chatView.classList.add('hidden');
            chatView.classList.remove('fade-in-up');
        }

        // Apelăm funcția din Home care restaurează dashboard-ul
        if(this.exitCallback) this.exitCallback();
    },

    // --- 5. TRIMITERE MESAJE (STILIZAT CORECT) ---
    sendMessage: function() {
        const input = document.getElementById('message-input');
        if(!input || !input.value.trim()) return;
        
        const text = input.value.trim();
        const msgsArea = document.getElementById('messages-area');
        
        // 1. MESAJUL MEU (Folosim clasa CSS 'msg-me')
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message-bubble msg-me'; 
        msgDiv.innerText = text;
        
        msgsArea.appendChild(msgDiv);
        msgsArea.scrollTop = msgsArea.scrollHeight; // Scroll automat jos
        
        input.value = '';
        
        // 2. SIMULARE RĂSPUNS PARTENER
        setTimeout(() => {
             if(!this.isChatActive) return;
             
             const replyDiv = document.createElement('div');
             replyDiv.className = 'message-bubble msg-partner'; // Folosim clasa CSS 'msg-partner'
             replyDiv.innerText = "Salut! Îmi place vibe-ul tău. Ce faci?";
             
             msgsArea.appendChild(replyDiv);
             msgsArea.scrollTop = msgsArea.scrollHeight;
        }, 1500);
    }
};