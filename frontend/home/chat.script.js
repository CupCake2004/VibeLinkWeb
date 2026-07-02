import { db, auth } from '../login/firebase-config.js'; 
import { 
    collection, addDoc, query, where, getDocs, updateDoc, doc, 
    onSnapshot, serverTimestamp, orderBy, limit, arrayUnion 
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { createPicker } from 'https://unpkg.com/picmo@5.8.5/dist/index.js?module';

export const ChatController = {
    isChatActive: false,
    exitCallback: null,
    currentRoomId: null,
    unsubscribeMessages: null,
    unsubscribeRoomStatus: null,
    timerInterval: null,
    selectedDuration: 15,
    chatStartTime: null, 
    
    lastPartnerMessageTime: null,
    hasHitMaxVibeThisSession: false,
    
    emojiPicker: null, 

    vibeScore: 50,
    messagesCount: 0, 
    positiveWords: ['super', 'fain', 'tare', 'bun', 'haha', 'lol', 'wow', 'interesant', 'da', 'ok', 'bine', 'nice'],
    negativeWords: ['nu', 'urat', 'rau', 'trist', 'plictisitor', 'pa', 'deloc', 'greu', 'naspa', 'wtf'],

    init: function(callbackFunction) {
        console.log("Chat Controller: INIT - Dynamic UI Active");
        this.exitCallback = callbackFunction;

        const sendBtn = document.getElementById('send-btn');
        const input = document.getElementById('message-input');
        const emojiBtn = document.getElementById('emoji-trigger-btn');
        
        if (sendBtn) sendBtn.onclick = () => this.sendMessage();
        if (input) {
            input.onkeypress = (e) => { if(e.key === 'Enter') this.sendMessage(); };
        }

        if (emojiBtn) {
            emojiBtn.onclick = (e) => {
                e.preventDefault(); e.stopPropagation();
                this.toggleEmojiContainer();
            };
        }

        document.querySelectorAll('.time-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const time = parseInt(btn.dataset.time);
                document.getElementById('time-selection-overlay').classList.add('hidden');
                this.startMatchmaking(time);
            });
        });

        const cancelBtn = document.getElementById('cancel-time-btn');
        if (cancelBtn) cancelBtn.addEventListener('click', () => {
            document.getElementById('time-selection-overlay').classList.add('hidden');
            if (this.exitCallback) this.exitCallback();
        });

        this.bindNewUIActions();
        this.bindModalsLogic();
        this.bindCatalogTabs();
    },

    bindCatalogTabs: function() {
        const tabs = document.querySelectorAll('#catalog-tabs .drawer-tab');
        const categories = document.querySelectorAll('.drawer-content .exp-category');
        
        tabs.forEach(tab => {
            tab.onclick = () => {
                // Eliminate active state from all tabs
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                
                // Show only the targeted category
                const targetId = tab.getAttribute('data-target');
                categories.forEach(cat => {
                    if (cat.id === targetId) {
                        cat.classList.remove('hidden');
                    } else {
                        cat.classList.add('hidden');
                    }
                });
            };
        });
    },

    // ==========================================
    // DYNAMIC UI RENDERING
    // ==========================================
    renderDynamicUI: function() {
        this.renderRevealProgress();
        this.renderHeatMeter(78, "Conversația voastră devine din ce în ce mai interesantă!", ["Răspundeți rapid", "Întrebări"]);
        this.renderObjectives();
        this.renderCompatibility(85, "Interese comune", ["Muzică", "Călătorii", "Filme"], "+2 în comun");
        this.renderScore(92, "Conversația voastră este grozavă!");
        this.renderStatsPanel(0, "00:00", 0, 0);
    },

    renderRevealProgress: function() {
        const container = document.getElementById('dynamic-reveal-list');
        if(!container) return;
        
        // This data will eventually come from the backend state
        const revealData = [
            { time: "5 min", label: "Prenume", locked: false },
            { time: "10 min", label: "Hobby", locked: false },
            { time: "15 min", label: "Oraș", locked: true },
            { time: "Final", label: "Poză de profil", locked: true }
        ];

        container.innerHTML = revealData.map(item => `
            <div class="reveal-item ${item.locked ? 'locked' : 'completed'}">
                <span class="time">${item.time}</span><span class="label">${item.label}</span>
                <i class="fa-solid ${item.locked ? 'fa-lock' : 'fa-check'}"></i>
            </div>
        `).join('');
    },

    renderHeatMeter: function(percentage, message, tags) {
        const container = document.getElementById('dynamic-heat-content');
        if(!container) return;

        let tagsHtml = tags.map(t => `<span>${t}</span>`).join('');
        container.innerHTML = `
            <div class="heat-value"><i class="fa-solid fa-fire" style="color:#ff4757;"></i> ${percentage}%</div>
            <p>${message}</p>
            <div class="heat-tags">${tagsHtml}</div>
        `;
    },

    renderObjectives: function() {
        const container = document.getElementById('dynamic-objectives-container');
        if(!container) return;
        
        const currentXP = 50;
        const tasks = [
            { title: "Află 3 hobby-uri", xp: "+10 XP", completed: true },
            { title: "Găsește un film comun", xp: "+10 XP", completed: true },
            { title: "Descoperă ceva nou", xp: "+15 XP", completed: false }
        ];

        let completedCount = tasks.filter(t => t.completed).length;

        container.innerHTML = `
            <div class="obj-title">
                <h4>OBIECTIVE CHAT</h4>
                <p>Bifează obiectivele împreună și câștigați XP!</p>
                <div class="obj-progress">${completedCount}/${tasks.length}</div>
            </div>
            <div class="obj-tasks">
                ${tasks.map(task => `
                    <div class="obj-task ${task.completed ? 'completed' : 'active'}">
                        <i class="fa-solid ${task.completed ? 'fa-check' : 'fa-plus'}"></i> 
                        <span>${task.title}<br><small>${task.xp}</small></span>
                    </div>
                `).join('')}
            </div>
            <div class="obj-reward">
                <i class="fa-solid fa-star"></i>
                <div>
                    <h4>+${currentXP} XP</h4>
                    <p>la finalizarea obiectivelor</p>
                </div>
            </div>
        `;
    },

    renderCompatibility: function(percentage, subtitle, tags, extraText) {
        const container = document.getElementById('dynamic-compatibility-container');
        if(!container) return;

        let tagsHtml = tags.map(t => `<span class="tag"><i class="fa-solid fa-bolt"></i> ${t}</span>`).join('');
        
        container.innerHTML = `
            <div class="circular-progress" style="background: conic-gradient(var(--nav-icon-active) ${percentage}%, rgba(128,128,128,0.1) 0);">
                <span class="progress-value">${percentage}%</span>
            </div>
            <div class="compatibility-details">
                <p class="compat-title">Compatibilitate ridicată <i class="fa-solid fa-heart" style="color:var(--nav-icon-active);"></i></p>
                <p class="compat-subtitle">${subtitle}</p>
                <div class="tags-container">${tagsHtml}</div>
                <p class="compat-extra">${extraText}</p>
            </div>
        `;
    },

    renderScore: function(scoreValue, message) {
        const container = document.getElementById('dynamic-score-container');
        if(!container) return;

        const dashOffset = 125.6 - (125.6 * (scoreValue / 100)); // Dynamic SVG circle fill
        
        container.innerHTML = `
            <div class="score-gauge-container">
                <svg viewBox="0 0 100 50" class="score-gauge">
                    <path class="gauge-bg" d="M 10 50 A 40 40 0 0 1 90 50" />
                    <path class="gauge-fill" d="M 10 50 A 40 40 0 0 1 90 50" stroke-dasharray="125.6" stroke-dashoffset="${dashOffset}" />
                </svg>
                <div class="gauge-text"><span class="gauge-value">${scoreValue}</span><span class="gauge-label">Excelent! <i class="fa-solid fa-fire" style="color:#ff7675;"></i></span></div>
            </div>
            <p class="score-message">${message}</p>
            <div class="score-metrics">
                <div class="metric"><div class="metric-icon"><i class="fa-solid fa-reply"></i></div><span class="m-val">95%</span><span class="m-lbl">Răspunsuri</span></div>
                <div class="metric"><div class="metric-icon"><i class="fa-solid fa-circle-question"></i></div><span class="m-val">90%</span><span class="m-lbl">Întrebări</span></div>
                <div class="metric"><div class="metric-icon"><i class="fa-solid fa-heart-pulse"></i></div><span class="m-val">88%</span><span class="m-lbl">Vibe</span></div>
                <div class="metric"><div class="metric-icon"><i class="fa-solid fa-face-laugh-squint"></i></div><span class="m-val">95%</span><span class="m-lbl">Umor</span></div>
            </div>
            <div class="score-explainer">
                <h4>Ce înseamnă scorul?</h4>
                <p>Scorul se bazează pe răspunsuri rapide, întrebări, reacții și chimia generală.</p>
            </div>
        `;
    },

    renderStatsPanel: function(msgCount, timeString, questionsCount, challengesCount) {
        const container = document.getElementById('dynamic-stats-container');
        if(!container) return;

        container.innerHTML = `
            <div class="stat-item"><div class="stat-left"><i class="fa-solid fa-message"></i> Mesaje schimbate</div><span class="stat-right" id="val-msgs">${msgCount}</span></div>
            <div class="stat-item"><div class="stat-left"><i class="fa-solid fa-clock"></i> Timp activ</div><span class="stat-right" id="val-time">${timeString}</span></div>
            <div class="stat-item"><div class="stat-left"><i class="fa-solid fa-question"></i> Întrebări puse</div><span class="stat-right" id="val-questions">${questionsCount}</span></div>
            <div class="stat-item"><div class="stat-left"><i class="fa-solid fa-shield"></i> Provocări acceptate</div><span class="stat-right" id="val-challenges">${challengesCount}</span></div>
        `;
    },

    // Updates only specific stats dynamically during chat
    updateModul3Stats: function(activeMinutes, activeSeconds) {
        const valMsgs = document.getElementById('val-msgs');
        const valTime = document.getElementById('val-time');
        
        if (valMsgs) valMsgs.innerText = this.messagesCount; 
        if (valTime) {
            const m = activeMinutes < 10 ? "0" + activeMinutes : activeMinutes;
            const s = activeSeconds < 10 ? "0" + activeSeconds : activeSeconds;
            valTime.innerText = `${m}:${s}`; 
        }
    },

    // ==========================================

    bindNewUIActions: function() {
        const qaIce = document.querySelector('.qa-icebreak');
        const qaMys = document.querySelector('.qa-mysterybox');
        const qaSup = document.querySelector('.qa-superlike');
        const qaDet = document.querySelector('.qa-detective');
        const qaRev = document.querySelector('.qa-reveal');
        
        if(qaIce) qaIce.onclick = () => this.handleQuickAction('icebreak');
        if(qaMys) qaMys.onclick = () => this.handleQuickAction('mysterybox');
        if(qaSup) qaSup.onclick = () => this.handleQuickAction('superlike');
        if(qaDet) qaDet.onclick = () => this.handleQuickAction('detective');
        if(qaRev) qaRev.onclick = () => this.handleQuickAction('reveal');

        const reactBtn = document.getElementById('btn-quick-react');
        const reactPopover = document.getElementById('quick-react-popover');
        if (reactBtn && reactPopover) {
            reactBtn.onclick = (e) => {
                e.stopPropagation();
                reactPopover.classList.toggle('hidden');
            };
            document.querySelectorAll('.q-emoji').forEach(el => {
                el.onclick = (e) => {
                    e.stopPropagation();
                    this.sendDirectMessage(el.innerText);
                    reactPopover.classList.add('hidden');
                }
            });
            document.addEventListener('click', (e) => {
                if (!reactPopover.contains(e.target) && !reactBtn.contains(e.target)) {
                    reactPopover.classList.add('hidden');
                }
            });
        }

        document.querySelectorAll('.drawer-card[data-game]').forEach(card => {
            card.onclick = () => {
                const gameType = card.getAttribute('data-game');
                this.handleExperience(gameType);
            }
        });

        const mockAction = (msg) => { 
            alert(msg); 
            const drop = document.getElementById('chat-options-dropdown');
            if(drop) drop.classList.add('hidden'); 
        };
        
        const mPrem = document.getElementById('menu-premium');
        const mAi = document.getElementById('menu-ai');
        const mTheme = document.getElementById('menu-theme');
        const mSong = document.getElementById('menu-song');
        const mGif = document.getElementById('menu-gif');
        const mInv = document.getElementById('menu-invite');
        const mMute = document.getElementById('menu-mute');
        const mBlock = document.getElementById('menu-block');

        if(mPrem) mPrem.onclick = () => mockAction("🌟 Funcția Premium curând!");
        if(mAi) mAi.onclick = () => mockAction("🤖 AI Coach a fost activat.");
        if(mTheme) mTheme.onclick = () => mockAction("🎨 Schimbă tema (WIP).");
        if(mSong) mSong.onclick = () => mockAction("🎵 Trimite o piesă pe chat.");
        if(mGif) mGif.onclick = () => mockAction("✨ Deschide panoul de GIF-uri.");
        if(mInv) mInv.onclick = () => mockAction("🔗 Link-ul de invite copiat!");
        if(mMute) mMute.onclick = () => mockAction("🔇 Notificări oprite pentru acest chat.");
        if(mBlock) mBlock.onclick = () => mockAction("🚫 Utilizator blocat.");
    },

    bindModalsLogic: function() {
        const optionsBtn = document.getElementById('chat-options-btn');
        const dropdown = document.getElementById('chat-options-dropdown');

        const leaveModal = document.getElementById('leave-chat-modal');
        const forcedConfirmModal = document.getElementById('forced-exit-confirm-modal');
        const reportModal = document.getElementById('report-user-modal');
        const partnerLeaveModal = document.getElementById('partner-leave-request-modal');

        if (optionsBtn && dropdown) {
            optionsBtn.onclick = (e) => {
                e.stopPropagation();
                dropdown.classList.toggle('hidden');
            };
            document.addEventListener('click', (e) => {
                if (!optionsBtn.contains(e.target) && !dropdown.contains(e.target)) dropdown.classList.add('hidden');
            });
        }

        const btnOpenLeave = document.getElementById('btn-open-leave-modal');
        const btnOpenReport = document.getElementById('btn-open-report-modal');

        if (btnOpenLeave) btnOpenLeave.onclick = () => {
            if(dropdown) dropdown.classList.add('hidden');
            if(leaveModal) leaveModal.classList.remove('hidden');
        };

        if (btnOpenReport) btnOpenReport.onclick = () => {
            if(dropdown) dropdown.classList.add('hidden');
            if(reportModal) reportModal.classList.remove('hidden');
        };

        const btnLeaveMutual = document.getElementById('btn-leave-mutual');
        const btnLeaveForced = document.getElementById('btn-leave-forced');
        const btnCancelLeave = document.getElementById('btn-cancel-leave');

        if (btnLeaveMutual) btnLeaveMutual.onclick = async () => {
            leaveModal.classList.add('hidden');
            const myUid = auth.currentUser ? auth.currentUser.uid : null;
            if (this.currentRoomId && myUid) {
                try {
                    await updateDoc(doc(db, "chat_rooms", this.currentRoomId), { leaveRequest: "pending", leaveRequester: myUid });
                    alert("Cererea a fost trimisă. Se așteaptă răspunsul...");
                } catch (e) { console.error(e); }
            }
        };

        if (btnLeaveForced) btnLeaveForced.onclick = () => {
            leaveModal.classList.add('hidden');
            forcedConfirmModal.classList.remove('hidden'); 
        };

        if (btnCancelLeave) btnCancelLeave.onclick = () => leaveModal.classList.add('hidden');

        const btnRejectLeave = document.getElementById('btn-reject-leave');
        const btnAcceptLeave = document.getElementById('btn-accept-leave');

        if (btnRejectLeave) btnRejectLeave.onclick = async () => {
            if (partnerLeaveModal) partnerLeaveModal.classList.add('hidden');
            if (this.currentRoomId) {
                try { await updateDoc(doc(db, "chat_rooms", this.currentRoomId), { leaveRequest: "rejected" }); } catch(e){}
            }
        };

        if (btnAcceptLeave) btnAcceptLeave.onclick = async () => {
            if (partnerLeaveModal) partnerLeaveModal.classList.add('hidden');
            if (this.currentRoomId) {
                try { await updateDoc(doc(db, "chat_rooms", this.currentRoomId), { leaveRequest: "accepted" }); } catch(e){}
            }
        };

        const btnGoToReport = document.getElementById('btn-go-to-report');
        const btnConfirmForcedExit = document.getElementById('btn-confirm-forced-exit');
        const btnCancelForcedExit = document.getElementById('btn-cancel-forced-exit');

        if (btnGoToReport) btnGoToReport.onclick = () => {
            forcedConfirmModal.classList.add('hidden');
            reportModal.classList.remove('hidden');
        };

        if (btnConfirmForcedExit) btnConfirmForcedExit.onclick = () => {
            forcedConfirmModal.classList.add('hidden');
            this.leaveChat(); 
        };

        if (btnCancelForcedExit) btnCancelForcedExit.onclick = () => forcedConfirmModal.classList.add('hidden');

        const btnCancelReport = document.getElementById('btn-cancel-report');
        const btnSubmitReport = document.getElementById('btn-submit-report');

        if (btnCancelReport) btnCancelReport.onclick = () => reportModal.classList.add('hidden');

        if (btnSubmitReport) btnSubmitReport.onclick = () => {
            reportModal.classList.add('hidden');
            this.leaveChat(); 
        };
    },

    handleQuickAction: async function(actionType) {
        let systemText = "";
        if (actionType === 'icebreak') systemText = "❄️ ICEBREAK: Ce ai face dacă ai câștiga 1 milion de euro?";
        if (actionType === 'mysterybox') systemText = "🎁 MYSTERY BOX: Ai deblocat +20 XP și o provocare rară!";
        if (actionType === 'superlike') systemText = "⭐ SUPER LIKE: Partenerului îi place foarte mult conversația!";
        if (actionType === 'detective') systemText = "🕵 DETECTIVE: Crezi că partenerul este introvertit sau extrovertit?";
        if (actionType === 'reveal') systemText = "🔓 REVEAL: Partenerul a cerut deblocarea unui secret!";

        if (systemText) await this.sendSystemMessage(systemText);
    },

    handleExperience: async function(gameType) {
        const gamePrompts = {
            'deeptalk': "💬 DEEP TALK: Care este o amintire din copilărie pe care nu o vei uita niciodată?",
            'funny': "😂 FUNNY: Care este cel mai penibil lucru pe care l-ai făcut în public?",
            'wyr': "🎲 WOULD YOU RATHER: Ai prefera să poți citi gândurile sau să fii invizibil?",
            'rapidfire': "⚡ RAPID FIRE: 5 întrebări în 60 de secunde! Ești gata?",
            'detectivegame': "🕵 DETECTIVE GAME: Ghicește zodia partenerului în 3 încercări!",
            'emojiquiz': "🎨 EMOJI QUIZ: Exprimă ultimul film vizionat doar din emoji-uri!",
            'nhie': "🙈 NEVER HAVE I EVER: Niciodată nu m-am prefăcut bolnav ca să scap de obligații.",
            '2t1l': "🃏 2 TRUTHS 1 LIE: Scrie 2 adevăruri și o minciună despre tine, iar eu voi ghici!",
            'tod': "🎭 TRUTH OR DARE: Adevăr sau Provocare? Ce alegi?",
            'debate': "🔥 DEBATE: Câini sau Pisici? Argumentează!"
        };

        if (gamePrompts[gameType]) {
            await this.sendSystemMessage(gamePrompts[gameType]);
        }
    },

    sendSystemMessage: async function(text) {
        if (!this.currentRoomId) return;
        try {
            const myUid = auth.currentUser ? auth.currentUser.uid : "anon";
            const msgsRef = collection(db, "chat_rooms", this.currentRoomId, "messages");
            await addDoc(msgsRef, { 
                text: text, 
                senderId: 'system_' + myUid,
                isSystem: true,
                createdAt: serverTimestamp() 
            });
        } catch(e) { console.error(e); }
    },

    sendDirectMessage: async function(text) {
        if (!this.currentRoomId || !text) return;
        try {
            const myUid = auth.currentUser ? auth.currentUser.uid : "anon";
            const msgsRef = collection(db, "chat_rooms", this.currentRoomId, "messages");
            await addDoc(msgsRef, { text: text, senderId: myUid, createdAt: serverTimestamp() });
        } catch(e) { console.error(e); }
    },

    sendMessage: async function() {
        const input = document.getElementById('message-input');
        if(!input || !input.value.trim()) return;
        const text = input.value.trim();
        input.value = '';
        
        await this.sendDirectMessage(text);
        
        if (window.AchievementEngine) {
            window.AchievementEngine.increment('msg_sent', 1);
            if (this.lastPartnerMessageTime && (Date.now() - this.lastPartnerMessageTime <= 3000)) {
                window.AchievementEngine.increment('lightning', 1);
                this.lastPartnerMessageTime = null; 
            }
        }
    },

    _createPickerInstance: function() {
        const container = document.getElementById('emoji-picker-container');
        const input = document.getElementById('message-input');

        if (this.emojiPicker || !container) return; 

        try {
            this.emojiPicker = createPicker({
                rootElement: container, 
                theme: 'dark',
                visibleRows: 6, 
                showPreview: false, 
                autoFocus: 'search',
                initialCategory: 'smileys-people'
            });

            setTimeout(() => {
                const pickerRoot = container.querySelector('.picmo__picker');
                const navBar = container.querySelector('.picmo__categoryNavigationBar');
                if (pickerRoot && navBar) {
                    pickerRoot.appendChild(navBar);
                }
            }, 50);

            this.emojiPicker.addEventListener('emoji:select', (selection) => {
                if(input) {
                    input.value += selection.emoji;
                    input.focus();
                    if (window.AchievementEngine) window.AchievementEngine.increment('expressive', 1);
                }
            });

            setTimeout(() => {
                document.addEventListener('click', (e) => {
                    const trigger = document.getElementById('emoji-trigger-btn');
                    if (container && container.style.display === 'block') {
                        if (!container.contains(e.target) && e.target !== trigger && !trigger.contains(e.target)) {
                            container.style.display = 'none';
                        }
                    }
                });
            }, 100);
        } catch (err) { console.error("Picker Error:", err); }
    },

    toggleEmojiContainer: function() {
        const container = document.getElementById('emoji-picker-container');
        if (!container) return;

        if (container.style.display === 'none' || container.style.display === '') {
            container.style.display = 'block';
            if (!this.emojiPicker) this._createPickerInstance();
        } else {
            container.style.display = 'none';
        }
    },

    openTimeSelection: function() { document.getElementById('time-selection-overlay').classList.remove('hidden'); },

    analyzeSentiment: function(text) {
        const lowerText = text.toLowerCase();
        let scoreChange = 0;
        this.positiveWords.forEach(w => { if (lowerText.includes(w)) scoreChange += 5; });
        this.negativeWords.forEach(w => { if (lowerText.includes(w)) scoreChange -= 5; });
        
        this.vibeScore = Math.max(0, Math.min(100, this.vibeScore + scoreChange));
        this.updateVibeUI();

        if (this.vibeScore === 100 && !this.hasHitMaxVibeThisSession) {
            this.hasHitMaxVibeThisSession = true;
            if (window.AchievementEngine) window.AchievementEngine.increment('vibe_master', 1);
        }
    },

    updateVibeUI: function() {
        const glow = document.getElementById('vibe-background-glow');
        const text = document.getElementById('vibe-text');
        if (!glow || !text) return; 
        glow.style.width = `${this.vibeScore}%`;
        
        if (this.vibeScore < 30) {
            text.innerText = "Rece";
            glow.style.background = 'linear-gradient(90deg, rgba(255, 71, 87, 0.15), transparent)'; 
        } else if (this.vibeScore < 70) {
            text.innerText = "Neutru";
            glow.style.background = 'linear-gradient(90deg, rgba(176,108,255,0.15), transparent)'; 
        } else {
            text.innerText = "Vibe Bun!";
            glow.style.background = 'linear-gradient(90deg, rgba(46, 204, 113, 0.15), transparent)'; 
        }
    },

    startMatchmaking: async function(minutes) {
        this.selectedDuration = minutes;
        const myUid = auth.currentUser ? auth.currentUser.uid : null;
        if (!myUid) { alert("Auth Error"); this.leaveChat(); return; }

        document.getElementById('matchmaking-overlay').classList.remove('hidden');

        try {
            const roomsRef = collection(db, "chat_rooms");
            const q = query(roomsRef, where("status", "==", "waiting"), limit(20));
            const querySnapshot = await getDocs(q);
            let foundRoom = false;
            
            for (const docSnap of querySnapshot.docs) {
                const data = docSnap.data();
                if (data.duration === minutes && data.user1 !== myUid) {
                    await this.joinRoom(docSnap.id, myUid);
                    foundRoom = true; break; 
                }
            }
            if (!foundRoom) await this.createRoom(myUid, minutes);
        } catch (error) { console.error(error); this.leaveChat(); }
    },

    joinRoom: async function(roomId, myUid) {
        this.currentRoomId = roomId;
        try {
            await updateDoc(doc(db, "chat_rooms", roomId), { user2: myUid, status: "active", startedAt: serverTimestamp() });
            this.listenForRoomStatus();
            this.enterChatRoom();
        } catch(e) { this.startMatchmaking(this.selectedDuration); }
    },

    createRoom: async function(myUid, minutes) {
        try {
            const roomsRef = collection(db, "chat_rooms");
            const newRoom = await addDoc(roomsRef, { user1: myUid, user2: null, status: "waiting", duration: minutes, createdAt: serverTimestamp() });
            this.currentRoomId = newRoom.id;
            this.listenForRoomStatus();
        } catch (e) { console.error(e); }
    },

    listenForRoomStatus: function() {
        if (this.unsubscribeRoomStatus) this.unsubscribeRoomStatus();
        this.unsubscribeRoomStatus = onSnapshot(doc(db, "chat_rooms", this.currentRoomId), (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            const myUid = auth.currentUser ? auth.currentUser.uid : null;
            
            if (data.status === "active" && !this.isChatActive) this.enterChatRoom();
            if (data.status === "ended" && this.isChatActive) {
                alert("Partenerul a părăsit conversația.");
                this.leaveChat(true); 
            }

            if (data.leaveRequest === "pending" && data.leaveRequester !== myUid) {
                const partnerModal = document.getElementById('partner-leave-request-modal');
                if (partnerModal) partnerModal.classList.remove('hidden');
            } else if (data.leaveRequest === "accepted" && this.isChatActive) {
                this.leaveChat(); 
            } else if (data.leaveRequest === "rejected" && data.leaveRequester === myUid) {
                alert("Partenerul a respins cererea de ieșire. Mai stați puțin!");
                updateDoc(doc(db, "chat_rooms", this.currentRoomId), { leaveRequest: null });
            }
        });
    },

    enterChatRoom: function() {
        this.isChatActive = true;
        this.chatStartTime = new Date(); 
        this.vibeScore = 50; 
        this.messagesCount = 0; 
        
        this.lastPartnerMessageTime = null;
        this.hasHitMaxVibeThisSession = false;

        this.updateVibeUI();
        
        // Call UI renderer to populate layout
        this.renderDynamicUI();

        document.getElementById('matchmaking-overlay').classList.add('hidden');
        document.getElementById('local-chat-view').classList.remove('hidden');
        document.getElementById('local-chat-view').classList.add('fade-in-up');
        document.getElementById('active-timer').innerText = `${this.selectedDuration}:00`;

        this.listenForMessages();
        this.startTimer(this.selectedDuration * 60);
    },

    startTimer: function(durationSeconds) {
        let timer = durationSeconds;
        const totalDuration = durationSeconds;
        const display = document.getElementById('active-timer');
        
        if (this.timerInterval) clearInterval(this.timerInterval);
        
        this.timerInterval = setInterval(() => {
            if (!this.isChatActive) { clearInterval(this.timerInterval); return; }
            
            let m = parseInt(timer / 60, 10), s = parseInt(timer % 60, 10);
            m = m < 10 ? "0" + m : m; s = s < 10 ? "0" + s : s;
            
            if (display) {
                display.textContent = m + ":" + s;
                if(timer < 60) display.classList.add('low-time');
            }

            let timeElapsed = totalDuration - timer;
            let activeM = parseInt(timeElapsed / 60, 10);
            let activeS = parseInt(timeElapsed % 60, 10);
            this.updateModul3Stats(activeM, activeS);

            if (--timer < 0) this.endSessionByTimeout();
        }, 1000);
    },

    endSessionByTimeout: function() {
        clearInterval(this.timerInterval);
        alert("Timpul a expirat!");
        this.leaveChat();
    },

    listenForMessages: function() {
        const msgsArea = document.getElementById('messages-area');
        msgsArea.innerHTML = ''; 
        const msgsRef = collection(db, "chat_rooms", this.currentRoomId, "messages");
        const q = query(msgsRef, orderBy("createdAt", "asc"));
        
        this.unsubscribeMessages = onSnapshot(q, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
                if (change.type === "added") {
                    const data = change.doc.data();
                    this.renderMessage(data);
                    if(!data.isSystem) this.analyzeSentiment(data.text);
                }
            });
        });
    },

    renderMessage: function(msgData) {
        const msgsArea = document.getElementById('messages-area');
        const myUid = auth.currentUser ? auth.currentUser.uid : null;
        
        const msgDiv = document.createElement('div');

        if (msgData.isSystem) {
            msgDiv.className = 'system-message';
            msgDiv.innerText = msgData.text;
        } else {
            const isMine = msgData.senderId === myUid;
            if (!isMine) this.lastPartnerMessageTime = Date.now();
            
            msgDiv.className = `message-bubble ${isMine ? 'msg-me' : 'msg-partner'}`;
            msgDiv.innerText = msgData.text;
            this.messagesCount++;
        }
        
        msgsArea.appendChild(msgDiv);
        msgsArea.scrollTop = msgsArea.scrollHeight;
    },

    saveSessionToHistory: async function() {
        if (!this.chatStartTime) return;
        const endTime = new Date();
        const durationMs = endTime - this.chatStartTime;
        const durationSec = Math.floor(durationMs / 1000);
        const mins = Math.floor(durationSec / 60);
        const secs = durationSec % 60;
        const durationText = mins > 0 ? `${mins}m ${secs}s` : `${secs} sec`;

        const historyItem = { partnerName: "Anonim", date: new Date().toISOString(), duration: durationText, timestamp: Date.now() };
        
        const myUid = auth.currentUser ? auth.currentUser.uid : null;
        if (myUid) {
            try {
                const userRef = doc(db, 'home', myUid);
                let updateData = { recentHistory: arrayUnion(historyItem) };
                if (durationSec >= 60) updateData.lastValidActivity = serverTimestamp();
                await updateDoc(userRef, updateData);
            } catch (e) { console.error("Error saving history:", e); }
        }
    },

    leaveChat: async function(skipDbUpdate = false) {
        if (this.isChatActive) await this.saveSessionToHistory();

        this.isChatActive = false;
        this.chatStartTime = null; 

        if (this.timerInterval) clearInterval(this.timerInterval);
        if (this.unsubscribeMessages) this.unsubscribeMessages();
        if (this.unsubscribeRoomStatus) this.unsubscribeRoomStatus();
        
        if (this.currentRoomId && !skipDbUpdate) {
             try { await updateDoc(doc(db, "chat_rooms", this.currentRoomId), { status: "ended" }); } catch(e){}
        }

        document.getElementById('local-chat-view').classList.add('hidden');
        document.getElementById('local-chat-view').classList.remove('fade-in-up');
        this.currentRoomId = null;

        const container = document.getElementById('emoji-picker-container');
        if(container) container.style.display = 'none';

        if(this.exitCallback) this.exitCallback();
    }
};