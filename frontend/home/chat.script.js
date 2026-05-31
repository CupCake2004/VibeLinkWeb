import { db, auth } from '../login/firebase-config.js'; 
import { 
    collection, addDoc, query, where, getDocs, updateDoc, doc, 
    onSnapshot, serverTimestamp, orderBy, limit, arrayUnion 
} from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js"; 

import { createPicker } from 'https://unpkg.com/picmo@5.8.5/dist/index.js?module';
import { AchievementEngine } from '../themes/achievement_engine.script.js';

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
    positiveWords: ['super', 'fain', 'tare', 'bun', 'haha', 'lol', 'wow', 'interesant', 'da', 'ok', 'bine'],
    negativeWords: ['nu', 'urat', 'rau', 'trist', 'plictisitor', 'pa', 'deloc', 'greu', 'naspa', 'wtf'],

    topicsPool: [], 
    currentTopicIndex: 0,
    rawTopics: [
        "Muzică & Concerte", "Filmele preferate", "Cea mai tare vacanță", "Hobby-uri", 
        "Mâncare & Restaurante", "Jobul ideal", "Amintiri din copilărie", "Planuri pe 5 ani", 
        "Jocuri video", "Sport", "Animale de companie", "Visuri", "Extratereștrii?", "Bani sau Timp?"
    ],

    init: function(callbackFunction) {
        console.log("Chat Controller: INIT");
        this.exitCallback = callbackFunction; 
        this.shuffleTopics();

        const closeBtn = document.getElementById('close-chat-btn');
        const sendBtn = document.getElementById('send-btn');
        const input = document.getElementById('message-input');
        const topicBtn = document.getElementById('roll-topic-btn');
        const emojiBtn = document.getElementById('emoji-trigger-btn');
        
        if (closeBtn) closeBtn.onclick = () => this.leaveChat();
        if (sendBtn) sendBtn.onclick = () => this.sendMessage();
        if (topicBtn) topicBtn.onclick = () => this.nextTopic();
        
        if (input) {
            input.onkeypress = (e) => {
                if(e.key === 'Enter') this.sendMessage();
            };
        }

        if (emojiBtn) {
            emojiBtn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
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
                    
                    // FEATURE: Expressive Achievement
                    if (AchievementEngine) {
                        AchievementEngine.increment('expressive', 1);
                    }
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

        } catch (err) {
            console.error("Picker Error:", err);
        }
    },

    toggleEmojiContainer: function() {
        const container = document.getElementById('emoji-picker-container');
        if (!container) return;

        if (container.style.display === 'none' || container.style.display === '') {
            container.style.display = 'block'; 
            if (!this.emojiPicker) {
                this._createPickerInstance();
            }
        } else {
            container.style.display = 'none';
        }
    },

    openTimeSelection: function() {
        document.getElementById('time-selection-overlay').classList.remove('hidden');
    },

    shuffleTopics: function() {
        this.topicsPool = [...this.rawTopics].sort(() => Math.random() - 0.5);
        this.currentTopicIndex = 0;
    },

    nextTopic: function() {
        const topicEl = document.getElementById('topic-suggestion');
        if(!topicEl) return;
        const topic = this.topicsPool[this.currentTopicIndex];
        this.currentTopicIndex = (this.currentTopicIndex + 1) % this.topicsPool.length;
        
        topicEl.style.opacity = 0;
        setTimeout(() => { topicEl.innerText = `"${topic}"`; topicEl.style.opacity = 1; }, 200);
    },

    analyzeSentiment: function(text) {
        const lowerText = text.toLowerCase();
        let scoreChange = 0;
        this.positiveWords.forEach(w => { if (lowerText.includes(w)) scoreChange += 5; });
        this.negativeWords.forEach(w => { if (lowerText.includes(w)) scoreChange -= 5; });
        this.vibeScore = Math.max(0, Math.min(100, this.vibeScore + scoreChange));
        this.updateVibeUI();
        
        // FEATURE: Vibe Master Achievement
        if (this.vibeScore === 100 && !this.hasHitMaxVibeThisSession) {
            this.hasHitMaxVibeThisSession = true;
            if (AchievementEngine) AchievementEngine.increment('vibe_master', 1);
        }
    },

    updateVibeUI: function() {
        const fill = document.getElementById('vibe-fill');
        const text = document.getElementById('vibe-text');
        if (!fill || !text) return; 
        fill.style.width = `${this.vibeScore}%`;
        text.innerText = this.vibeScore < 30 ? "Rece" : (this.vibeScore < 70 ? "Neutru" : "Vibe Bun!");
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
                    foundRoom = true;
                    break; 
                }
            }
            if (!foundRoom) await this.createRoom(myUid, minutes);
        } catch (error) { console.error(error); this.leaveChat(); }
    },

    joinRoom: async function(roomId, myUid) {
        this.currentRoomId = roomId;
        try {
            await updateDoc(doc(db, "chat_rooms", roomId), {
                user2: myUid, status: "active", startedAt: serverTimestamp()
            });
            this.enterChatRoom();
        } catch(e) { this.startMatchmaking(this.selectedDuration); }
    },

    createRoom: async function(myUid, minutes) {
        try {
            const roomsRef = collection(db, "chat_rooms");
            const newRoom = await addDoc(roomsRef, {
                user1: myUid, user2: null, status: "waiting", duration: minutes, createdAt: serverTimestamp()
            });
            this.currentRoomId = newRoom.id;
            this.unsubscribeRoomStatus = onSnapshot(doc(db, "chat_rooms", this.currentRoomId), (snap) => {
                if (snap.exists() && snap.data().status === "active") this.enterChatRoom();
            });
        } catch (e) { console.error(e); }
    },

    enterChatRoom: function() {
        this.isChatActive = true;
        this.chatStartTime = new Date(); 
        this.vibeScore = 50; 
        
        this.lastPartnerMessageTime = null;
        this.hasHitMaxVibeThisSession = false;

        this.updateVibeUI();
        this.nextTopic(); 

        document.getElementById('matchmaking-overlay').classList.add('hidden');
        document.getElementById('local-chat-view').classList.remove('hidden');
        document.getElementById('local-chat-view').classList.add('fade-in-up');
        document.getElementById('active-timer').innerText = `${this.selectedDuration}:00`;

        this.listenForMessages();
        this.startTimer(this.selectedDuration * 60);
    },

    startTimer: function(durationSeconds) {
        let timer = durationSeconds;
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
                    this.analyzeSentiment(data.text);
                }
            });
        });
    },

    renderMessage: function(msgData) {
        const msgsArea = document.getElementById('messages-area');
        const myUid = auth.currentUser ? auth.currentUser.uid : null;
        const isMine = msgData.senderId === myUid;
        
        // FEATURE: Lightning trigger tracker
        if (!isMine) {
            this.lastPartnerMessageTime = Date.now();
        }

        const msgDiv = document.createElement('div');
        msgDiv.className = `message-bubble ${isMine ? 'msg-me' : 'msg-partner'}`;
        msgDiv.innerText = msgData.text;
        msgsArea.appendChild(msgDiv);
        msgsArea.scrollTop = msgsArea.scrollHeight;
    },

    sendMessage: async function() {
        const input = document.getElementById('message-input');
        if(!input || !input.value.trim()) return;
        const text = input.value.trim();
        input.value = '';
        try {
            const myUid = auth.currentUser ? auth.currentUser.uid : "anon";
            const msgsRef = collection(db, "chat_rooms", this.currentRoomId, "messages");
            await addDoc(msgsRef, { text: text, senderId: myUid, createdAt: serverTimestamp() });
            
            if (AchievementEngine) {
                // FEATURE: Msg Sent
                AchievementEngine.increment('msg_sent', 1);
                
                // FEATURE: Lightning Achievement
                if (this.lastPartnerMessageTime && (Date.now() - this.lastPartnerMessageTime <= 3000)) {
                    AchievementEngine.increment('lightning', 1);
                    this.lastPartnerMessageTime = null; 
                }

                // FEATURE: Early Bird & Night Owl
                const currentHour = new Date().getHours();
                if (currentHour >= 0 && currentHour <= 4) {
                    AchievementEngine.increment('night_owl', 1);
                } else if (currentHour >= 5 && currentHour <= 8) {
                    AchievementEngine.increment('early_bird', 1);
                }
            }
            
        } catch(e) { console.error(e); }
    },

    saveSessionToHistory: async function() {
        if (!this.chatStartTime) return; 

        const endTime = new Date();
        const durationMs = endTime - this.chatStartTime;
        const durationSec = Math.floor(durationMs / 1000);
        
        const mins = Math.floor(durationSec / 60);
        const secs = durationSec % 60;
        const durationText = mins > 0 ? `${mins}m ${secs}s` : `${secs} sec`;

        if (AchievementEngine && mins > 0) {
            // FEATURE: Time Traveler
            AchievementEngine.increment('time_traveler', mins);
            
            // FEATURE: Marathoner (Only updates if current session is longer than record)
            const currentMarathon = AchievementEngine.stats['marathon'] || 0;
            if (mins > currentMarathon) {
                AchievementEngine.increment('marathon', mins - currentMarathon);
            }
        }

        const historyItem = {
            partnerName: "Anonim", 
            date: new Date().toISOString(), 
            duration: durationText,
            timestamp: Date.now() 
        };

        const myUid = auth.currentUser ? auth.currentUser.uid : null;
        if (myUid) {
            try {
                const userRef = doc(db, 'home', myUid);
                
                let updateData = {
                    recentHistory: arrayUnion(historyItem)
                };

                if (durationSec >= 60) {
                    updateData.lastValidActivity = serverTimestamp();
                }

                await updateDoc(userRef, updateData);
                console.log("Session saved. Valid for streak:", durationSec >= 60);

            } catch (e) {
                console.error("Error saving history:", e);
            }
        }
    },

    leaveChat: async function() {
        if (this.isChatActive) {
            await this.saveSessionToHistory();
        }

        this.isChatActive = false;
        this.chatStartTime = null; 

        if (this.timerInterval) clearInterval(this.timerInterval);
        if (this.unsubscribeMessages) this.unsubscribeMessages();
        if (this.unsubscribeRoomStatus) this.unsubscribeRoomStatus();
        
        if (this.currentRoomId) {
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