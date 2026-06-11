import { auth, db } from '../login/firebase-config.js';
import { collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, serverTimestamp, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const functions = getFunctions();

const VibeJournal = {
    fallbackPrompts: [
        "If your current mood were a landscape, what would it look like right now?",
        "What is a silent victory you achieved today that no one else saw?",
        "Describe a feeling you had today using only colors and weather terms."
    ],
    
    vibeHistory: [],
    activeColor: null,
    userId: null,
    dailyPrompt: null,
    promptRefreshInProgress: false,

    init: function() {
        this.cacheDOM();
        this.bindEvents();
        this.initInteractiveCursor();
        this.initDynamicAura();
        this.initUser();
    },

    initUser: function() {
        onAuthStateChanged(auth, (user) => {
            if (user) {
                this.userId = user.uid;
                this.loadHistory();
                this.loadDailyPromptAsync();
            } else {
                this.userId = null;
            }
        });
    },

    cacheDOM: function() {
        this.wrapper = document.getElementById('vj-wrapper');
        this.introScreen = document.getElementById('vj-intro-screen');
        this.whisperScreen = document.getElementById('vj-whisper-screen');
        this.witnessScreen = document.getElementById('vj-witness-screen');
        this.holdScreen = document.getElementById('vj-hold-screen');
        this.startBtn = document.getElementById('vj-start-btn');
        this.openArchiveBtn = document.getElementById('vj-open-archive');
        this.archiveSidebar = document.getElementById('vj-archive-sidebar');
        this.archiveOverlay = document.getElementById('vj-archive-overlay');
        this.closeArchiveBtn = document.getElementById('vj-close-archive');
        this.archiveGrid = document.getElementById('vj-archive-grid');
        this.promptTextElement = document.getElementById('vj-daily-prompt');
        this.colorDots = document.querySelectorAll('.vj-color-dot');
        this.auraContainer = document.getElementById('vj-aura-container');
    },

    bindEvents: function() {
        if (this.startBtn) {
            this.startBtn.replaceWith(this.startBtn.cloneNode(true));
            this.startBtn = document.getElementById('vj-start-btn');
            this.startBtn.addEventListener('click', () => this.goToWhisperScreen());
        }
        if (this.openArchiveBtn && this.archiveSidebar) {
            this.openArchiveBtn.addEventListener('click', () => {
                this.renderHistory();
                this.archiveSidebar.classList.add('active');
                this.archiveOverlay.classList.add('active');
            });
            this.closeArchiveBtn.addEventListener('click', () => this.closeArchive());
            this.archiveOverlay.addEventListener('click', () => this.closeArchive());
        }
        if (this.colorDots) {
            this.colorDots.forEach(dot => {
                dot.addEventListener('click', (e) => {
                    const selectedColor = e.currentTarget.style.backgroundColor || e.currentTarget.style.background;
                    if (selectedColor) {
                        this.activeColor = selectedColor;
                        document.querySelectorAll('.vj-aura-blob').forEach(blob => {
                            blob.style.background = `radial-gradient(circle, color-mix(in srgb, ${selectedColor} 40%, transparent) 0%, transparent 70%)`;
                        });
                    }
                });
            });
        }
    },

    closeArchive: function() {
        this.archiveSidebar.classList.remove('active');
        this.archiveOverlay.classList.remove('active');
    },

    initDynamicAura: function() {
        if (!this.auraContainer) return;
        this.spawnAuraBlob();
        setInterval(() => this.spawnAuraBlob(), 12000);
    },

    spawnAuraBlob: function() {
        if (!this.auraContainer) return;
        const activeBlobs = Array.from(document.querySelectorAll('.vj-aura-blob')).filter(b => b.style.opacity !== '0');
        if (activeBlobs.length >= 2) return;
        const blob = document.createElement('div');
        blob.className = 'vj-aura-blob';
        const size = Math.floor(Math.random() * 30 + 40);
        const posX = Math.floor(Math.random() * 80 - 10);
        const posY = Math.floor(Math.random() * 80 - 10);
        blob.style.width = `${size}vw`;
        blob.style.height = `${size}vw`;
        blob.style.left = `${posX}%`;
        blob.style.top = `${posY}%`;
        blob.style.transition = 'opacity 5s ease-in-out, transform 25s linear';
        blob.style.opacity = '0';
        blob.style.transform = `scale(0.8)`;
        const defaultColors = ['#e0457b', '#B06AB3', '#4568DC', '#c9b175'];
        const colorToUse = this.activeColor || defaultColors[Math.floor(Math.random() * defaultColors.length)];
        blob.style.background = `radial-gradient(circle, color-mix(in srgb, ${colorToUse} 30%, transparent) 0%, transparent 60%)`;
        this.auraContainer.appendChild(blob);
        setTimeout(() => {
            blob.style.opacity = '0.3';
            blob.style.transform = `scale(1.1) translate(${Math.random() * 30 - 15}px, ${Math.random() * 30 - 15}px)`;
        }, 100);
        setTimeout(() => {
            blob.style.opacity = '0';
            setTimeout(() => {
                if (blob.parentNode === this.auraContainer) blob.remove();
            }, 5500);
        }, 15000);
    },

    initInteractiveCursor: function() {
        if (!this.wrapper) return;
        this.wrapper.addEventListener('mousemove', (e) => {
            const trail = document.createElement('div');
            trail.className = 'vj-cursor-trail';
            trail.style.left = `${e.clientX}px`;
            trail.style.top = `${e.clientY}px`;
            document.body.appendChild(trail);
            setTimeout(() => { trail.remove(); }, 800);
        });
        this.wrapper.addEventListener('mousedown', (e) => {
            const ripple = document.createElement('div');
            ripple.className = 'vj-cursor-ripple';
            ripple.style.left = `${e.clientX}px`;
            ripple.style.top = `${e.clientY}px`;
            document.body.appendChild(ripple);
            setTimeout(() => { ripple.remove(); }, 800);
        });
    },

    loadHistory: async function() {
        if (!this.userId) return;
        try {
            const q = query(collection(db, 'user_journal', this.userId, 'vibeHistory'), orderBy('timestamp', 'desc'));
            const querySnapshot = await getDocs(q);
            this.vibeHistory = [];
            querySnapshot.forEach(docSnap => {
                this.vibeHistory.push({ id: docSnap.id, ...docSnap.data() });
            });
            this.renderHistory();
        } catch (error) {
            console.error("FIRESTORE LOAD ERROR:", error);
            this.renderHistory();
        }
    },

    saveToHistory: async function(paletteName, img1, reflectionText) {
        if (!this.userId || !img1 || !img1.startsWith("data:image")) return;
        const safeReflection = reflectionText && reflectionText.trim() !== "" ? reflectionText : "Sometimes, silence speaks louder than words.";
        const newItemData = {
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            title: paletteName,
            reflection: safeReflection,
            img: img1,
            timestamp: serverTimestamp()
        };
        try {
            const docRef = await addDoc(collection(db, 'user_journal', this.userId, 'vibeHistory'), newItemData);
            this.vibeHistory.unshift({ id: docRef.id, ...newItemData });
            this.renderHistory();
        } catch (error) {
            console.error("FIRESTORE SAVE ERROR:", error);
        }
    },

    deleteFromHistory: async function(id) {
        if (!this.userId) return;
        try {
            await deleteDoc(doc(db, 'user_journal', this.userId, 'vibeHistory', id));
            this.vibeHistory = this.vibeHistory.filter(item => item.id !== id);
            this.renderHistory();
        } catch (error) {
            console.error("FIRESTORE DELETE ERROR:", error);
        }
    },

    renderHistory: function() {
        if (!this.archiveGrid) return;
        this.archiveGrid.innerHTML = '';
        if (this.vibeHistory.length === 0) {
            this.archiveGrid.innerHTML = `<p style="color: color-mix(in srgb, var(--text-main) 40%, transparent); text-align: center; margin-top: 50px; font-style: italic;">No past whispers found.</p>`;
            return;
        }
        this.vibeHistory.forEach(item => {
            this.archiveGrid.innerHTML += `
                <div class="vj-history-item" id="hist-${item.id}">
                    <img src="${item.img}" alt="Past Art" />
                    <div class="vj-history-overlay" style="pointer-events: none;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; width: 100%; pointer-events: auto;">
                            <div>
                                <span class="vj-history-date">${item.date}</span>
                                <h4 class="vj-history-title">${item.title}</h4>
                            </div>
                            <button onclick="window.vjDeleteHistory('${item.id}')" style="background: transparent; border: none; color: color-mix(in srgb, var(--text-main) 50%, transparent); cursor: pointer; padding: 5px; position: relative; z-index: 10; transition: color 0.3s ease;" onmouseover="this.style.color='#e0457b'" onmouseout="this.style.color='color-mix(in srgb, var(--text-main) 50%, transparent)'">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        });
    },

    // ===== SISTEMUL DE CACHING PENTRU PROMPT (FIX 24 ORE) =====
    
    getCachedPrompt: async function() {
        if (!this.userId) return null;
        try {
            const promptDocRef = doc(db, 'user_journal', this.userId, 'prompts', 'daily');
            const docSnap = await getDoc(promptDocRef);
            if (docSnap.exists()) {
                const data = docSnap.data();
                const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                if (data.date === today && data.prompt) {
                    console.log("📦 Folosesc prompt-ul din cache (azi):", data.prompt);
                    return data.prompt;
                } else {
                    console.log("📅 Cache-ul e din altă zi, se va cere prompt nou");
                }
            }
            return null;
        } catch (error) {
            console.error("Eroare la citirea prompt-ului din cache:", error);
            return null;
        }
    },

    cachePromptInFirestore: async function(prompt) {
        if (!this.userId || !prompt) return;
        try {
            const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const promptDocRef = doc(db, 'user_journal', this.userId, 'prompts', 'daily');
            await setDoc(promptDocRef, {
                prompt: prompt,
                date: today,
                timestamp: serverTimestamp()
            });
            console.log("💾 Prompt salvat în cache pentru azi:", today);
        } catch (error) {
            console.error("Eroare la salvarea prompt-ului:", error);
        }
    },

    refreshPromptInBackground: async function() {
        if (!this.userId || this.promptRefreshInProgress) return;
        this.promptRefreshInProgress = true;
        
        try {
            // VERIFICĂM dacă există deja un prompt pentru azi
            const promptDocRef = doc(db, 'user_journal', this.userId, 'prompts', 'daily');
            const docSnap = await getDoc(promptDocRef);
            const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            
            // Dacă există un prompt pentru azi, NU mai cerem altul
            if (docSnap.exists() && docSnap.data().date === today) {
                console.log("📅 Prompt-ul de azi există deja, nu se face refresh");
                this.promptRefreshInProgress = false;
                return;
            }
            
            console.log("🔄 Se solicită un prompt nou pentru azi...");
            const getPromptFn = httpsCallable(functions, 'getDailyPrompt');
            const result = await getPromptFn();
            const data = result.data;
            
            if (data && data.success) {
                const newPrompt = data.prompt;
                if (newPrompt !== this.dailyPrompt) {
                    this.dailyPrompt = newPrompt;
                    await this.cachePromptInFirestore(newPrompt);
                    if (this.promptTextElement && this.introScreen.classList.contains('active')) {
                        this.promptTextElement.textContent = `"${newPrompt}"`;
                        console.log("✨ UI actualizat cu noul prompt");
                    }
                }
            }
        } catch (error) {
            console.error("Refresh-ul în background a eșuat:", error);
        } finally {
            this.promptRefreshInProgress = false;
        }
    },

    loadDailyPromptAsync: async function() {
        this.promptTextElement = document.getElementById('vj-daily-prompt');
        if (!this.promptTextElement) return;
        
        console.log("🎯 Se încarcă prompt-ul zilnic...");
        
        // PASUL 1: Încercăm să încărcăm din cache (afișare instantanee)
        const cachedPrompt = await this.getCachedPrompt();
        
        if (cachedPrompt) {
            // Avem prompt pentru azi - îl afișăm direct, fără refresh
            this.dailyPrompt = cachedPrompt;
            this.promptTextElement.textContent = `"${cachedPrompt}"`;
            console.log("✅ Prompt afișat instant din cache (aceeași zi)");
            // Nu mai facem refresh pentru că e același prompt
        } else {
            // Nu avem cache pentru azi, încărcăm de la funcție
            console.log("📡 Nu există cache pentru azi, se încarcă de la funcție...");
            try {
                const getPromptFn = httpsCallable(functions, 'getDailyPrompt');
                const result = await getPromptFn();
                const data = result.data;
                
                if (data && data.success) {
                    this.dailyPrompt = data.prompt;
                    this.promptTextElement.textContent = `"${data.prompt}"`;
                    console.log("✅ Prompt afișat de la funcție:", data.prompt);
                    await this.cachePromptInFirestore(data.prompt);
                } else {
                    this.dailyPrompt = this.fallbackPrompts[0];
                    this.promptTextElement.textContent = `"${this.fallbackPrompts[0]}"`;
                    console.log("⚠️ Funcția nu a returnat succes, folosim fallback");
                }
            } catch (error) {
                console.error("EROARE FUNCȚIE (Prompt):", error);
                this.dailyPrompt = this.fallbackPrompts[0];
                this.promptTextElement.textContent = `"${this.fallbackPrompts[0]}"`;
                console.log("❌ Eroare la încărcare, folosim fallback");
            }
        }
    },

    goToWhisperScreen: function() {
        if (this.introScreen && this.whisperScreen) {
            this.introScreen.classList.remove('active');
            setTimeout(() => {
                this.introScreen.classList.add('hidden');
                this.whisperScreen.classList.remove('hidden');
                setTimeout(() => {
                    this.whisperScreen.classList.add('active');
                    this.renderWhisperInterface();
                }, 50);
            }, 600);
        }
    },

    renderWhisperInterface: function() {
        let displayPrompt = this.dailyPrompt ? this.dailyPrompt : "What is on your mind?";
        this.whisperScreen.innerHTML = `
            <div class="vj-content-container" style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; max-width: 800px; margin: 0 auto; text-align: center; min-height: 70vh;">
                <span class="vj-step-num" style="margin-bottom: 20px; display: block;">01 &bull; WHISPER</span>
                <h2 class="vj-step-title" style="margin-bottom: 50px; font-size: clamp(2.5rem, 4vw, 4rem); max-width: 700px; margin-left: auto; margin-right: auto;">${displayPrompt}</h2>
                <textarea id="vj-whisper-input" placeholder="Start typing here..." style="width: 100%; height: 150px; background: transparent; border: none; border-bottom: 1px solid color-mix(in srgb, var(--text-main) 20%, transparent); color: var(--text-main); font-size: 1.5rem; font-family: 'Playfair Display', serif; outline: none; resize: none; text-align: center; margin-bottom: 50px; transition: border-color 0.3s ease;"></textarea>
                <div class="vj-action-row" style="justify-content: center; width: auto;">
                    <button class="vj-begin-btn" id="vj-generate-btn" style="margin: 0;">WITNESS ART</button>
                </div>
            </div>
        `;
        
        const inputField = document.getElementById('vj-whisper-input');
        if (inputField) {
            inputField.addEventListener('focus', function() { this.style.borderBottomColor = 'var(--nav-icon-active)'; });
            inputField.addEventListener('blur', function() { this.style.borderBottomColor = 'color-mix(in srgb, var(--text-main) 20%, transparent)'; });
        }
        const generateBtn = document.getElementById('vj-generate-btn');
        if (generateBtn) {
            generateBtn.addEventListener('click', () => this.goToWitnessScreen());
        }
    },

    goToWitnessScreen: function() {
        const input = document.getElementById('vj-whisper-input');
        const userText = input ? input.value.trim() : "";
        const wordCount = userText.split(/\s+/).filter(word => word.length > 0).length;
        if (wordCount < 3) {
            alert("Please share a little more. Tell me at least a few words about how you feel.");
            return;
        }
        if (wordCount > 100) {
            alert("Your thoughts are beautifully complex, but the canvas is small. Please shorten your whisper to under 100 words.");
            return;
        }
        this.whisperScreen.classList.remove('active');
        setTimeout(() => {
            this.whisperScreen.classList.add('hidden');
            this.witnessScreen.classList.remove('hidden');
            setTimeout(() => {
                this.witnessScreen.classList.add('active');
                this.renderWitnessLoadingInterface();
                this.callFirebaseAI(userText);
            }, 50);
        }, 600);
    },

    renderWitnessLoadingInterface: function() {
        this.witnessScreen.innerHTML = `
            <div class="vj-content-container" style="display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; text-align: center; min-height: 70vh;">
                <i class="fa-solid fa-circle-notch fa-spin" style="font-size: 3rem; color: var(--nav-icon-active); margin-bottom: 30px;"></i>
                <h2 class="vj-step-title">Witnessing...</h2>
                <p class="vj-desc" style="margin-top: 15px;">Translating your whisper into a cinematic masterpiece.</p>
            </div>
        `;
    },

    callFirebaseAI: async function(userText) {
        try {
            const analyzeVibeFn = httpsCallable(functions, 'analyzeVibe');
            const result = await analyzeVibeFn({ text: userText });
            const aiData = result.data;
            if (aiData && aiData.success) {
                this.transitionToHoldScreen(aiData.palette, aiData.reflection, aiData.img1, aiData.img2);
            } else {
                this.transitionToHoldScreen("enigmatic-dark", "Even in silence, there is beauty. The AI is resting.", null, null);
            }
        } catch (error) {
            console.error("FUNCTION EXECUTION ERROR:", error);
            this.transitionToHoldScreen("enigmatic-dark", "Your thoughts drift into the void. Connection interrupted.", null, null);
        }
    },

    transitionToHoldScreen: function(paletteName, reflectionText, img1Data, img2Data) {
        const fallbackImg = "https://images.unsplash.com/photo-1541961017774-22349e4a1262?q=80&w=1000&auto=format&fit=crop";
        let img1 = img1Data ? img1Data : fallbackImg;
        let img2 = img2Data ? img2Data : fallbackImg;
        this.saveToHistory(paletteName, img1, reflectionText);
        this.witnessScreen.classList.remove('active');
        setTimeout(() => {
            this.witnessScreen.classList.add('hidden');
            this.holdScreen.classList.remove('hidden');
            setTimeout(() => {
                this.holdScreen.classList.add('active');
                this.renderHoldInterface(paletteName, img1, img2, reflectionText);
            }, 50);
        }, 600);
    },

    renderHoldInterface: function(paletteName, img1, img2, reflectionText) {
        const safeReflection = reflectionText && reflectionText.trim() !== "" ? reflectionText : "Sometimes, silence speaks louder than words.";
        const flipLayout = Math.random() > 0.5;
        const textOrder = flipLayout ? 2 : 1;
        const imgOrder = flipLayout ? 1 : 2;
        this.holdScreen.innerHTML = `
            <div class="vj-content-container" style="display: flex; flex-direction: column; align-items: center; justify-content: flex-start; width: 100%; min-height: 80vh; padding-top: 40px; box-sizing: border-box;">
                <span class="vj-step-num" style="margin-bottom: 40px; display: block; text-align: center;">03 &bull; HOLD</span>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 60px; width: 100%; max-width: 1000px; align-items: center;">
                    <div style="order: ${textOrder}; display: flex; flex-direction: column; justify-content: center; height: 100%;">
                        <h3 style="font-family: 'Playfair Display', serif; font-size: clamp(1.4rem, 2.5vw, 2rem); font-style: italic; color: var(--text-main); text-align: left; line-height: 1.5; font-weight: 400; margin: 0;">
                            "${safeReflection}"
                        </h3>
                    </div>
                    <div style="order: ${imgOrder}; display: flex; justify-content: center; position: relative;">
                        <div class="vj-art-wrapper vj-layout-landscape" style="margin-top: 0; height: 350px; max-width: 100%;">
                            <div class="vj-palette-badge">
                                <span class="vj-badge-title">PALETTE</span>
                                <span class="vj-badge-name">${paletteName}</span>
                            </div>
                            <img src="${img1}" class="vj-canvas-back" alt="Art Background" style="display: none;" />
                            <img src="${img2}" class="vj-canvas-front" alt="Art Foreground" style="width: 100%; height: 100%; object-fit: cover; border-radius: 12px; box-shadow: 0 15px 45px rgba(0,0,0,0.7); border: 1px solid rgba(255,255,255,0.1);" />
                        </div>
                    </div>
                </div>
                <button class="vj-begin-btn" style="margin-top: 60px; margin-bottom: 40px;" id="vj-finish-btn">FINISH SESSION</button>
            </div>
        `;
        const finishBtn = document.getElementById('vj-finish-btn');
        if (finishBtn) {
            finishBtn.addEventListener('click', () => this.resetSession());
        }
    },

    resetSession: function() {
        this.holdScreen.classList.remove('active');
        setTimeout(() => {
            this.holdScreen.classList.add('hidden');
            this.introScreen.classList.remove('hidden');
            this.holdScreen.innerHTML = '';
            this.whisperScreen.innerHTML = '';
            this.witnessScreen.innerHTML = '';
            this.loadDailyPromptAsync();
            setTimeout(() => {
                this.introScreen.classList.add('active');
            }, 50);
        }, 600);
    }
};

window.vjDeleteHistory = function(id) {
    VibeJournal.deleteFromHistory(id);
};

window.initVibeJournal = () => VibeJournal.init();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', window.initVibeJournal);
} else {
    window.initVibeJournal();
}