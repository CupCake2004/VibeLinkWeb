import { db, auth } from '../login/firebase-config.js'; 
import { 
    collection, addDoc, query, where, getDocs, updateDoc, doc, 
    onSnapshot, serverTimestamp, orderBy, limit, arrayUnion, runTransaction
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { planPromptSend, PACKS, countEmoji } from './conversation-catalog.mjs';
import { createConversationLibraryDialog, ensureLibraryStyle } from './conversation-library.mjs';
import { notifyConversationChanged } from '../conversation-flow.runtime.mjs';

export const ChatController = {
    isChatActive: false,
    exitCallback: null,
    currentRoomId: null,
    unsubscribeMessages: null,
    unsubscribeRoomStatus: null,
    timerInterval: null,
    selectedDuration: 15,
    roomData: null,
    library: null,
    sendingMessage: false,
    chatStartTime: null, 
    
    lastPartnerMessageTime: null,
    hasHitMaxVibeThisSession: false,
    
    emojiPicker: null, 

    vibeScore: 50,
    messagesCount: 0, 

    init: function(callbackFunction) {
        console.log("Chat Controller: INIT - Dynamic UI Active");
        this.exitCallback = callbackFunction;
        ensureLibraryStyle();
        if (!this.library) this.library = createConversationLibraryDialog({
            getContext: () => ({ uid: auth.currentUser?.uid, roomId: this.currentRoomId,
                active: this.isChatActive && this.roomData?.status === 'active', used: this.roomData?.promptIds || [] }),
            onSend: command => this.sendConversationPrompt(command),
        });
        document.querySelectorAll('[data-open-conversation-library]').forEach(button => {
            button.onclick = () => this.library.open();
        });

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
            btn.onclick = () => {
                const time = parseInt(btn.dataset.time);
                document.getElementById('time-selection-overlay').classList.add('hidden');
                this.startMatchmaking(time);
            };
        });

        const cancelBtn = document.getElementById('cancel-time-btn');
        if (cancelBtn) cancelBtn.onclick = () => {
            document.getElementById('time-selection-overlay').classList.add('hidden');
            if (this.exitCallback) this.exitCallback();
        };

        this.bindNewUIActions();
        this.bindModalsLogic();
        this.bindCatalogTabs();
    },

    bindCatalogTabs: function() {
        const tabs = document.querySelectorAll('#catalog-tabs .drawer-tab');
        const categories = document.querySelectorAll('.drawer-content .exp-category');
        
        tabs.forEach(tab => {
            tab.onclick = () => {
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                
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

    renderDynamicUI: function() {
        const copy = {
            'dynamic-reveal-list': 'Tu alegi ce împărtășești. Dezvăluirea datelor personale va fi disponibilă prin Descoperă-mă.',
            'dynamic-heat-content': 'Nu există un ritm corect. Puteți sări orice întrebare sau să continuați firul vostru.',
            'dynamic-objectives-container': 'Încercați o întrebare din bibliotecă. Invitațiile nu acordă automat XP.',
            'dynamic-compatibility-container': 'Compatibilitatea nu a fost evaluată. Interesele comune vor apărea doar din informații împărtășite.',
            'dynamic-score-container': 'Analiza conversației este în pregătire. Aici vor apărea observații bazate pe mesaje, când există suficiente date.',
        };
        for (const [id, text] of Object.entries(copy)) {
            const node = document.getElementById(id);
            if (node) { node.textContent = text; node.classList.add('chat-honest-state'); }
        }
        this.renderStatsPanel(0, "00:00", '—', '—');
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

    handleQuickAction: async function(action) {
        if (action === 'icebreak') this.library.open('icebreak');
        if (action === 'mysterybox') this.library.open(PACKS[Math.floor(Math.random() * PACKS.length)].id);
        if (action === 'superlike') await this.sendDirectMessage('⭐');
    },

    handleExperience: function(gameType) {
        const aliases = { deeptalk: 'deeper', funny: 'funny', wyr: 'choices', rapidfire: 'quick',
            emojiquiz: 'emoji', nhie: 'stories', '2t1l': 'stories', tod: 'stories', debate: 'perspectives' };
        this.library.open(aliases[gameType] || 'icebreak');
    },

    sendConversationPrompt: async function({ roomId, uid, promptId, language }) {
        if (!this.isChatActive || roomId !== this.currentRoomId || uid !== auth.currentUser?.uid) throw new Error('session-ended');
        const roomRef = doc(db, 'chat_rooms', roomId);
        const messageRef = doc(db, 'chat_rooms', roomId, 'messages', `prompt_${promptId}`);
        await runTransaction(db, async transaction => {
            const room = await transaction.get(roomRef);
            const existing = await transaction.get(messageRef);
            if (!room.exists() || ![room.data().user1, room.data().user2].includes(uid)) throw new Error('not-participant');
            // A retried successful operation by its original sender is a no-op.
            if (existing.exists()) {
                if (existing.data().senderId === uid && existing.data().promptId === promptId) return;
                throw new Error('already-used');
            }
            const plan = planPromptSend({ room: room.data(), uid, promptId, language });
            transaction.update(roomRef, { promptIds: plan.promptIds });
            transaction.set(messageRef, { ...plan.message, createdAt: serverTimestamp() });
        });
        if (this.currentRoomId === roomId) {
            this.roomData = { ...this.roomData, promptIds: [...new Set([...(this.roomData?.promptIds || []), promptId])] };
            this.library.refresh();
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
        if (!this.isChatActive || !this.currentRoomId || !auth.currentUser || !text?.trim() || this.sendingMessage) return false;
        if (text.length > 2000) { this.setSendStatus('Mesajul poate avea cel mult 2.000 de caractere.'); return false; }
        const roomId = this.currentRoomId;
        const uid = auth.currentUser.uid;
        this.sendingMessage = true;
        this.setSendStatus('');
        try {
            const msgsRef = collection(db, "chat_rooms", roomId, "messages");
            await addDoc(msgsRef, { text: text.trim(), senderId: uid, kind: 'text', createdAt: serverTimestamp() });
            if (auth.currentUser?.uid === uid) {
                this.recordConfirmedMessage(text);
                notifyConversationChanged(uid);
            }
            return true;
        } catch(e) {
            console.error('Message could not be sent:', e.code || 'unknown');
            this.setSendStatus('Mesajul nu a fost trimis. Verifică legătura și încearcă din nou.');
            return false;
        } finally { this.sendingMessage = false; }
    },

    setSendStatus: function(text) {
        const node = document.getElementById('chat-send-status');
        if (node) node.textContent = text;
    },

    sendMessage: async function() {
        const input = document.getElementById('message-input');
        if(!input || !input.value.trim()) return;
        const text = input.value.trim();
        const sent = await this.sendDirectMessage(text);
        if (sent && input.value.trim() === text) input.value = '';
    },

    recordConfirmedMessage: function(text) {
        if (window.AchievementEngine) {
            window.AchievementEngine.increment('msg_sent', 1);
            const emojiCount = countEmoji(text);
            if (emojiCount) window.AchievementEngine.increment('expressive', emojiCount);
            if (this.lastPartnerMessageTime && (Date.now() - this.lastPartnerMessageTime <= 3000)) {
                window.AchievementEngine.increment('lightning', 1);
                this.lastPartnerMessageTime = null; 
            }

            const messageHour = new Date().getHours();
            if (messageHour >= 22 || messageHour < 5) {
                window.AchievementEngine.increment('night_owl', 1);
            } else if (messageHour >= 5 && messageHour < 9) {
                window.AchievementEngine.increment('early_bird', 1);
            }
        }
    },

    _createPickerInstance: function() {
        const container = document.getElementById('emoji-picker-container');
        const input = document.getElementById('message-input');
        if (!container || this.emojiPicker) return;
        const choices = ['😀', '😊', '😂', '🥰', '🤔', '😮', '😔', '😎', '❤️', '👏', '🙌', '✨', '🌿', '☕', '🎵', '🌍'];
        container.classList.add('chat-emoji-grid');
        container.setAttribute('role', 'group'); container.setAttribute('aria-label', 'Emoji');
        for (const emoji of choices) {
            const button = document.createElement('button'); button.type = 'button'; button.textContent = emoji;
            button.onclick = () => { if (input) { input.value += emoji; input.focus(); } container.style.display = 'none'; };
            container.append(button);
        }
        this.emojiPicker = container;
    },

    toggleEmojiContainer: function() {
        const container = document.getElementById('emoji-picker-container');
        if (!container) return;

        if (container.style.display === 'none' || container.style.display === '') {
            container.style.display = 'grid';
            if (!this.emojiPicker) this._createPickerInstance();
        } else {
            container.style.display = 'none';
        }
    },

    openTimeSelection: function() { document.getElementById('time-selection-overlay').classList.remove('hidden'); },

    updateVibeUI: function() {
        const text = document.getElementById('vibe-text');
        if (text) text.textContent = 'În ritmul vostru';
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
            this.roomData = data;
            this.library?.refresh();
            const myUid = auth.currentUser ? auth.currentUser.uid : null;
            
            if (data.status === "active" && !this.isChatActive) this.enterChatRoom();
            if (data.status === "ended" && this.isChatActive) {
                notifyConversationChanged(myUid);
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
        this.unsubscribeMessages?.();
        const msgsArea = document.getElementById('messages-area');
        msgsArea.innerHTML = ''; 
        const msgsRef = collection(db, "chat_rooms", this.currentRoomId, "messages");
        const q = query(msgsRef, orderBy("createdAt", "asc"));
        
        this.unsubscribeMessages = onSnapshot(q, (snapshot) => {
            snapshot.docChanges().forEach((change) => {
                if (change.type === "added") {
                    const data = change.doc.data();
                    this.renderMessage(data);

                }
            });
        });
    },

    renderMessage: function(msgData) {
        const msgsArea = document.getElementById('messages-area');
        const myUid = auth.currentUser ? auth.currentUser.uid : null;
        
        const msgDiv = document.createElement('div');

        if (msgData.kind === 'conversation_prompt') {
            msgDiv.className = 'conversation-prompt-message';
            const label = document.createElement('small');
            label.textContent = msgData.senderId === myUid ? 'TU AI PROPUS O ÎNTREBARE' : 'O ÎNTREBARE PENTRU VOI';
            const text = document.createElement('p'); text.textContent = msgData.text;
            msgDiv.append(label, text);
        } else if (msgData.isSystem) {
            msgDiv.className = 'system-message';
            msgDiv.innerText = msgData.text;
        } else {
            const isMine = msgData.senderId === myUid;
            const created = msgData.createdAt?.toMillis?.();
            if (!isMine && Number.isFinite(created) && Date.now() - created >= 0 && Date.now() - created < 3000) this.lastPartnerMessageTime = created;
            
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

            const completedMinutes = Math.floor(durationSec / 60);
            if (completedMinutes > 0 && window.AchievementEngine) {
                window.AchievementEngine.increment('time_traveler', completedMinutes);
                window.AchievementEngine.recordMax?.('marathon', completedMinutes);
            }
        }
    },

    leaveChat: async function(skipDbUpdate = false) {
        const wasActive = this.isChatActive;
        this.isChatActive = false;
        this.library?.close();
        if (wasActive) await this.saveSessionToHistory();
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
        this.roomData = null;
        this.library?.refresh();

        const container = document.getElementById('emoji-picker-container');
        if(container) container.style.display = 'none';

        if(this.exitCallback) this.exitCallback();
    }
};
