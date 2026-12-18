import { auth, db } from '../login/firebase-config.js';
import { collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, serverTimestamp, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";
import { saveWithToast } from "../saved_content/saved-items.mjs?v=20261218-saved";

const functions = getFunctions();
const MIN_WHISPER_WORDS = 3;
const MAX_WHISPER_WORDS = 100;
const MAX_WHISPER_CHARACTERS = 5000;

// Romanian interface (2026-12-18): the journal was English-only. Templates stay as they are;
// known English texts are swapped for Romanian when the app language is Romanian, and the
// Gemini prompt and reflection are requested in the same language.
const journalLanguage = () => (window.LanguageProvider?.currentLang === 'ro' ? 'ro' : 'en');
const JOURNAL_RO = new Map([
    ['A CINEMATIC MOOD JOURNAL', 'UN JURNAL CINEMATIC AL STĂRILOR'],
    // The title keeps its original wording (owner preference).
    ['Whisper how you feel. A piece of art is painted from your words, and a quiet reflection is written back to you. Collect them — your inner weather, charted over time.',
     'Spune în șoaptă ce simți. Din cuvintele tale se pictează o imagine, iar o reflecție liniștită îți este scrisă înapoi. Adună-le: vremea ta interioară, urmărită în timp.'],
    ['EMOTION SPECTRUM:', 'SPECTRUL EMOȚIILOR:'], ['Dreamy', 'Visător'], ['Passionate', 'Pasional'], ['Balanced', 'Echilibrat'],
    ['BEGIN SESSION', 'ÎNCEPE SESIUNEA'], ['ARCHIVE', 'ARHIVĂ'], ["Today's Prompt", 'Tema zilei'],
    ['Whisper', 'Șoptește'], ['Witness', 'Privește'], ['Hold', 'Păstrează'],
    ['DESCRIBE YOUR', 'DESCRIE-ȚI'], ['MOOD, FREELY', 'STAREA, LIBER'], ['YOUR FEELING', 'SENTIMENTUL TĂU'],
    ['BECOMES ART', 'DEVINE ARTĂ'], ['A REFLECTION,', 'O REFLECȚIE,'], ['WRITTEN FOR YOU', 'SCRISĂ PENTRU TINE'],
    ['PAST WHISPERS', 'ȘOAPTE TRECUTE'], ['Journal', 'Jurnal'], ['Back to Journal', 'Înapoi la Jurnal'],
    ['Your reflection', 'Reflecția ta'], ['Write what you feel in at least three words...', 'Scrie ce simți în cel puțin trei cuvinte...'],
    ['3–100 words', '3–100 de cuvinte'], ['WITNESS ART', 'VEZI ARTA'], ['Turning feeling into form', 'Sentimentul prinde formă'],
    ['Your reflection is taking shape as one unique artwork.', 'Reflecția ta devine o lucrare unică.'],
    ['03 • HOLD', '03 • PĂSTREAZĂ'], ['PALETTE', 'PALETĂ'], ['FINISH SESSION', 'ÎNCHEIE SESIUNEA'],
    ['Artwork generated from your reflection', 'Imagine generată din reflecția ta'],
    ['No past whispers found.', 'Încă nu ai reflecții salvate.'], ['Past journal artwork', 'Imagine din jurnal'],
    ['Saved reflection', 'Reflecție salvată'], ['Untitled palette', 'Paletă fără nume'],
    ['Delete this journal entry', 'Șterge această intrare'], ['SAVE', 'SALVEAZĂ'], ['Save to Saved', 'Salvează în Salvate'], ['What is on your mind?', 'La ce te gândești?'],
    ['Sometimes, silence speaks louder than words.', 'Uneori, tăcerea spune mai mult decât cuvintele.'],
    ['Shorten your reflection to 100 words or fewer.', 'Scurtează reflecția la cel mult 100 de cuvinte.'],
    ['Share at least three words so the artwork has something real to hold.', 'Scrie cel puțin trei cuvinte, ca imaginea să aibă de la ce porni.'],
    ['Shorten your reflection to 5,000 characters or fewer.', 'Scurtează reflecția la cel mult 5.000 de caractere.'],
    ['The artwork could not be created. Please try again.', 'Imaginea nu a putut fi creată. Încearcă din nou.'],
    ['The connection was interrupted. Your text is still here, so you can try again.', 'Conexiunea s-a întrerupt. Textul tău a rămas aici, poți încerca din nou.'],
    ['The artwork response was incomplete. Please try again.', 'Răspunsul a fost incomplet. Încearcă din nou.'],
    ['Your reflection must contain between 3 and 100 words.', 'Reflecția trebuie să aibă între 3 și 100 de cuvinte.'],
    ['Your reflection must contain 5,000 characters or fewer.', 'Reflecția trebuie să aibă cel mult 5.000 de caractere.'],
]);
const JOURNAL_FALLBACK_PROMPTS_RO = [
    'Dacă starea ta de acum ar fi un peisaj, cum ar arăta?',
    'Ce victorie tăcută ai obținut azi, fără să o vadă nimeni?',
    'Descrie un sentiment de azi folosind doar culori și vreme.',
];
function translateJournalTree(root) {
    if (journalLanguage() !== 'ro' || !root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const key = node.nodeValue.trim();
        if (key && JOURNAL_RO.has(key)) node.nodeValue = node.nodeValue.replace(key, JOURNAL_RO.get(key));
    }
    root.querySelectorAll('[placeholder],[aria-label],[alt],[title]').forEach((element) => {
        for (const name of ['placeholder', 'aria-label', 'alt', 'title']) {
            const value = element.getAttribute(name)?.trim();
            if (value && JOURNAL_RO.has(value)) element.setAttribute(name, JOURNAL_RO.get(value));
        }
    });
}
let journalTranslationObserver = null;
function watchJournalLanguage(root) {
    journalTranslationObserver?.disconnect();
    journalTranslationObserver = null;
    if (journalLanguage() !== 'ro' || !root) return;
    translateJournalTree(root);
    journalTranslationObserver = new MutationObserver(() => translateJournalTree(root));
    journalTranslationObserver.observe(root, { childList: true, subtree: true, characterData: true });
}

function escapeHtml(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function getWhisperWordCount(value) {
    const normalized = String(value ?? '').trim();
    return normalized ? normalized.split(/\s+/).length : 0;
}

function getSafeImageSource(value) {
    const source = String(value ?? '').trim();
    if (/^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(source)) {
        return source;
    }
    if (/^https:\/\//i.test(source)) {
        return source;
    }
    return '';
}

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
    generationInProgress: false,
    initializedWrapper: null,
    authUnsubscribe: null,
    auraIntervalId: null,
    cursorWrapper: null,
    cursorMoveHandler: null,
    cursorDownHandler: null,

    init: function() {
        this.cacheDOM();
        watchJournalLanguage(document.getElementById('vj-wrapper'));
        if (!this.wrapper || this.initializedWrapper === this.wrapper) {
            return;
        }

        this.teardownRuntime();
        this.initializedWrapper = this.wrapper;
        this.bindEvents();
        this.initInteractiveCursor();
        this.initDynamicAura();
        this.initUser();
    },

    teardownRuntime: function() {
        if (typeof this.authUnsubscribe === 'function') {
            this.authUnsubscribe();
        }
        this.authUnsubscribe = null;

        if (this.auraIntervalId) {
            window.clearInterval(this.auraIntervalId);
        }
        this.auraIntervalId = null;

        if (this.cursorWrapper && this.cursorMoveHandler) {
            this.cursorWrapper.removeEventListener('mousemove', this.cursorMoveHandler);
        }
        if (this.cursorWrapper && this.cursorDownHandler) {
            this.cursorWrapper.removeEventListener('mousedown', this.cursorDownHandler);
        }
        this.cursorWrapper = null;
        this.cursorMoveHandler = null;
        this.cursorDownHandler = null;
    },

    initUser: function() {
        this.authUnsubscribe = onAuthStateChanged(auth, (user) => {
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
                            blob.style.background = `radial-gradient(circle, color-mix(in srgb, ${selectedColor} 58%, transparent) 0%, transparent 72%)`;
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

    getTodayPromptDate: function() {
        // The cached prompt is per day and per language.
        return new Date().toLocaleDateString(
            'en-US',
            { month: 'short', day: 'numeric', year: 'numeric' }
        ) + '|' + journalLanguage();
    },

    getFallbackPromptForToday: function() {
        const dayNumber = Math.floor(Date.now() / 86400000);
        const prompts = journalLanguage() === 'ro' ? JOURNAL_FALLBACK_PROMPTS_RO : this.fallbackPrompts;
        return prompts[dayNumber % prompts.length];
    },

    getLocalPromptCacheKey: function() {
        return this.userId
            ? `vibelink:journal:daily-prompt:${this.userId}`
            : null;
    },

    getLocallyCachedPrompt: function() {
        const cacheKey = this.getLocalPromptCacheKey();
        if (!cacheKey) return null;

        try {
            const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
            return cached?.date === this.getTodayPromptDate() && cached?.prompt
                ? String(cached.prompt)
                : null;
        } catch {
            return null;
        }
    },

    cachePromptLocally: function(prompt) {
        const cacheKey = this.getLocalPromptCacheKey();
        if (!cacheKey || !prompt) return;

        try {
            localStorage.setItem(cacheKey, JSON.stringify({
                date: this.getTodayPromptDate(),
                prompt: String(prompt)
            }));
        } catch {
            // Firestore remains the durable cache when local storage is unavailable.
        }
    },

    displayDailyPrompt: function(prompt) {
        if (!prompt) return;
        this.dailyPrompt = String(prompt);
        if (this.promptTextElement) {
            this.promptTextElement.textContent = `"${this.dailyPrompt}"`;
        }
    },

    initDynamicAura: function() {
        if (!this.auraContainer) return;
        this.spawnAuraBlob();
        this.auraIntervalId = window.setInterval(() => this.spawnAuraBlob(), 12000);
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
        blob.style.background = `radial-gradient(circle, color-mix(in srgb, ${colorToUse} 44%, transparent) 0%, transparent 64%)`;
        this.auraContainer.appendChild(blob);
        setTimeout(() => {
            blob.style.opacity = '0.46';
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
        
        const getZoomFactor = () => {
            const rootStyle = getComputedStyle(document.documentElement);
            const zoom = parseFloat(rootStyle.getPropertyValue('--app-zoom')) || 1;
            return zoom;
        };

        this.cursorWrapper = this.wrapper;
        this.cursorMoveHandler = (e) => {
            if (e.target.closest('textarea, input, button, a, select, [contenteditable]')) {
                return;
            }

            const zoom = getZoomFactor();
            const trail = document.createElement('div');
            trail.className = 'vj-cursor-trail';
            
            trail.style.left = `${e.clientX / zoom}px`;
            trail.style.top = `${e.clientY / zoom}px`;
            
            document.body.appendChild(trail);
            setTimeout(() => { trail.remove(); }, 800);
        };

        this.cursorDownHandler = (e) => {
            if (e.target.closest('textarea, input, button, a, select, [contenteditable]')) {
                return;
            }

            const zoom = getZoomFactor();
            const ripple = document.createElement('div');
            ripple.className = 'vj-cursor-ripple';
            
            ripple.style.left = `${e.clientX / zoom}px`;
            ripple.style.top = `${e.clientY / zoom}px`;
            
            document.body.appendChild(ripple);
            setTimeout(() => { ripple.remove(); }, 800);
        };

        this.cursorWrapper.addEventListener('mousemove', this.cursorMoveHandler);
        this.cursorWrapper.addEventListener('mousedown', this.cursorDownHandler);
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

    saveToHistory: async function(paletteName, imageData, reflectionText) {
        if (!this.userId || !imageData || !imageData.startsWith("data:image")) return;
        const safeReflection = reflectionText && reflectionText.trim() !== "" ? reflectionText : "Sometimes, silence speaks louder than words.";
        const newItemData = {
            date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
            title: paletteName,
            reflection: safeReflection,
            img: imageData,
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

    saveArtwork: async function(button, image, paletteName) {
        if (button.disabled) return;
        button.disabled = true;
        const status = await saveWithToast({ type: 'media', mediaType: 'image', content: image,
            title: String(paletteName || 'Untitled palette'), source: 'journal' });
        button.disabled = false;
        if (status === 'saved') {
            button.classList.add('is-saved');
            button.querySelector('i')?.classList.replace('fa-regular', 'fa-solid');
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
            const emptyState = document.createElement('p');
            emptyState.className = 'vj-archive-empty';
            emptyState.textContent = 'No past whispers found.';
            this.archiveGrid.appendChild(emptyState);
            return;
        }
        this.vibeHistory.forEach(item => {
            const imageSource = getSafeImageSource(item.img);
            if (!imageSource) return;

            const historyItem = document.createElement('article');
            historyItem.className = 'vj-history-item';
            historyItem.id = `hist-${String(item.id).replace(/[^a-z0-9_-]/gi, '')}`;

            const image = document.createElement('img');
            image.src = imageSource;
            image.alt = 'Past journal artwork';

            const overlay = document.createElement('div');
            overlay.className = 'vj-history-overlay';

            const meta = document.createElement('div');
            meta.className = 'vj-history-meta';

            const copy = document.createElement('div');
            const date = document.createElement('span');
            date.className = 'vj-history-date';
            date.textContent = String(item.date || 'Saved reflection');

            const title = document.createElement('h4');
            title.className = 'vj-history-title';
            title.textContent = String(item.title || 'Untitled palette');
            copy.append(date, title);

            const deleteButton = document.createElement('button');
            deleteButton.className = 'vj-history-delete';
            deleteButton.type = 'button';
            deleteButton.setAttribute('aria-label', 'Delete this journal entry');
            deleteButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i>';
            deleteButton.addEventListener('click', () => this.deleteFromHistory(item.id));

            // Saved (Settings > Saved) keeps a copy of the artwork as media.
            const saveButton = document.createElement('button');
            saveButton.className = 'vj-history-delete vj-history-save';
            saveButton.type = 'button';
            saveButton.setAttribute('aria-label', 'Save to Saved');
            saveButton.title = 'Save to Saved';
            saveButton.innerHTML = '<i class="fa-regular fa-bookmark" aria-hidden="true"></i>';
            saveButton.addEventListener('click', () => this.saveArtwork(saveButton, imageSource, item.title));
            const actions = document.createElement('div');
            actions.className = 'vj-history-actions';
            actions.append(saveButton, deleteButton);

            meta.append(copy, actions);
            overlay.appendChild(meta);
            historyItem.append(image, overlay);
            this.archiveGrid.appendChild(historyItem);
        });
    },

    getCachedPrompt: async function() {
        if (!this.userId) return null;

        const locallyCachedPrompt = this.getLocallyCachedPrompt();
        if (locallyCachedPrompt) {
            return locallyCachedPrompt;
        }

        try {
            const promptDocRef = doc(db, 'user_journal', this.userId, 'prompts', 'daily');
            const docSnap = await getDoc(promptDocRef);
            if (docSnap.exists()) {
                const data = docSnap.data();
                const today = this.getTodayPromptDate();
                if (data.date === today && data.prompt) {
                    console.log("Using cached prompt:", data.prompt);
                    this.cachePromptLocally(data.prompt);
                    return data.prompt;
                } else {
                    console.log("Cache is from another day, requesting new prompt");
                }
            }
            return null;
        } catch (error) {
            console.error("Cache read error:", error);
            return null;
        }
    },

    cachePromptInFirestore: async function(prompt) {
        if (!this.userId || !prompt) return;
        this.cachePromptLocally(prompt);
        try {
            const today = this.getTodayPromptDate();
            const promptDocRef = doc(db, 'user_journal', this.userId, 'prompts', 'daily');
            await setDoc(promptDocRef, {
                prompt: prompt,
                date: today,
                timestamp: serverTimestamp()
            });
            console.log("Prompt cached for today:", today);
        } catch (error) {
            console.error("Prompt save error:", error);
        }
    },

    refreshPromptInBackground: async function() {
        if (!this.userId || this.promptRefreshInProgress) return;
        this.promptRefreshInProgress = true;
        
        try {
            const promptDocRef = doc(db, 'user_journal', this.userId, 'prompts', 'daily');
            const docSnap = await getDoc(promptDocRef);
            const today = this.getTodayPromptDate();
            
            if (docSnap.exists() && docSnap.data().date === today) {
                console.log("Today's prompt already exists, skipping refresh");
                this.promptRefreshInProgress = false;
                return;
            }
            
            console.log("Requesting new prompt for today...");
            const getPromptFn = httpsCallable(functions, 'getDailyPrompt');
            const result = await getPromptFn({ language: journalLanguage() });
            const data = result.data;
            
            if (data && data.success) {
                const newPrompt = data.prompt;
                if (newPrompt !== this.dailyPrompt) {
                    this.dailyPrompt = newPrompt;
                    await this.cachePromptInFirestore(newPrompt);
                    if (this.promptTextElement && this.introScreen.classList.contains('active')) {
                        this.promptTextElement.textContent = `"${newPrompt}"`;
                        console.log("UI updated with new prompt");
                    }
                }
            }
        } catch (error) {
            console.error("Background refresh failed:", error);
        } finally {
            this.promptRefreshInProgress = false;
        }
    },

    loadDailyPromptAsync: async function() {
        this.promptTextElement = document.getElementById('vj-daily-prompt');
        if (!this.promptTextElement) return;

        this.displayDailyPrompt(
            this.getLocallyCachedPrompt() ||
            this.dailyPrompt ||
            this.getFallbackPromptForToday()
        );
        
        const cachedPrompt = await this.getCachedPrompt();
        
        if (cachedPrompt) {
            this.displayDailyPrompt(cachedPrompt);
            console.log("Prompt displayed instantly from cache");
        } else {
            console.log("No cache for today, loading from function...");
            try {
                const getPromptFn = httpsCallable(functions, 'getDailyPrompt');
                const result = await getPromptFn({ language: journalLanguage() });
                const data = result.data;
                
                if (data && data.success) {
                    this.displayDailyPrompt(data.prompt);
                    console.log("Prompt loaded from function:", data.prompt);
                    await this.cachePromptInFirestore(data.prompt);
                } else {
                    this.displayDailyPrompt(this.getFallbackPromptForToday());
                    console.log("Function did not return success, using fallback");
                }
            } catch (error) {
                console.error("FUNCTION ERROR (Prompt):", error);
                this.displayDailyPrompt(this.getFallbackPromptForToday());
                console.log("Loading error, using fallback");
            }
        }
    },

    goToWhisperScreen: function() {
        if (this.introScreen && this.whisperScreen) {
            this.introScreen.classList.remove('active');
            setTimeout(() => {
                this.introScreen.classList.add('hidden');
                this.renderWhisperInterface();
                this.whisperScreen.classList.remove('hidden');
                window.requestAnimationFrame(() => {
                    window.requestAnimationFrame(() => {
                    this.whisperScreen.classList.add('active');
                    });
                });
            }, 260);
        }
    },

    renderWhisperInterface: function() {
        const displayPrompt = escapeHtml(this.dailyPrompt || "What is on your mind?");
        this.whisperScreen.innerHTML = `
            <button
                class="vj-stage-back"
                id="vj-whisper-back"
                type="button"
                aria-label="Back to Journal"
            >
                <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
                <span>Journal</span>
            </button>
            <div class="vj-whisper-layout">
                <div class="vj-whisper-kicker">
                    <span>01</span>
                    <span aria-hidden="true">&bull;</span>
                    <span>Whisper</span>
                </div>
                <h2 class="vj-whisper-prompt">${displayPrompt}</h2>
                <div class="vj-whisper-card">
                    <span class="vj-whisper-label" id="vj-whisper-label">Your reflection</span>
                    <div class="vj-whisper-editor">
                        <textarea
                            id="vj-whisper-input"
                            aria-labelledby="vj-whisper-label"
                            aria-describedby="vj-whisper-guidance vj-whisper-error"
                            placeholder="Write what you feel in at least three words..."
                            maxlength="5000"
                            rows="4"
                            spellcheck="true"
                        ></textarea>
                    </div>
                    <div class="vj-whisper-footer">
                        <span id="vj-whisper-guidance">3–100 words</span>
                        <span id="vj-whisper-count">0 / 100</span>
                    </div>
                    <p class="vj-whisper-error" id="vj-whisper-error" aria-live="polite"></p>
                </div>
                <div class="vj-whisper-actions">
                    <button class="vj-begin-btn" id="vj-generate-btn" type="button" disabled>
                        WITNESS ART
                        <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
                    </button>
                </div>
            </div>
        `;

        const inputField = document.getElementById('vj-whisper-input');
        const generateBtn = document.getElementById('vj-generate-btn');
        const backBtn = document.getElementById('vj-whisper-back');

        backBtn?.addEventListener('click', () => this.returnToIntroScreen());

        if (inputField) {
            inputField.addEventListener('input', () => {
                this.updateWhisperFeedback();
            });
            inputField.addEventListener('keydown', (event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault();
                    if (!generateBtn?.disabled) {
                        this.goToWitnessScreen();
                    }
                } else if (event.key === 'Escape') {
                    this.returnToIntroScreen();
                }
            });
        }
        if (generateBtn) {
            generateBtn.addEventListener('click', () => this.goToWitnessScreen());
        }
        this.updateWhisperFeedback();
    },

    returnToIntroScreen: function() {
        if (!this.introScreen || !this.whisperScreen || this.generationInProgress) {
            return;
        }

        this.whisperScreen.classList.remove('active');
        window.setTimeout(() => {
            this.whisperScreen.classList.add('hidden');
            this.whisperScreen.innerHTML = '';
            this.introScreen.classList.remove('hidden');
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    this.introScreen.classList.add('active');
                    this.startBtn?.focus({ preventScroll: true });
                });
            });
        }, 260);
    },

    updateWhisperFeedback: function(message = '') {
        const input = document.getElementById('vj-whisper-input');
        const countElement = document.getElementById('vj-whisper-count');
        const errorElement = document.getElementById('vj-whisper-error');
        const generateBtn = document.getElementById('vj-generate-btn');
        const wordCount = getWhisperWordCount(input?.value);
        const isValid = wordCount >= MIN_WHISPER_WORDS && wordCount <= MAX_WHISPER_WORDS;

        if (!message && wordCount > MAX_WHISPER_WORDS) {
            message = 'Shorten your reflection to 100 words or fewer.';
        }

        if (countElement) {
            countElement.textContent = `${wordCount} / ${MAX_WHISPER_WORDS}`;
            countElement.classList.toggle('is-over-limit', wordCount > MAX_WHISPER_WORDS);
        }
        if (errorElement) {
            errorElement.textContent = message;
            errorElement.classList.toggle('is-visible', Boolean(message));
        }
        if (generateBtn) {
            generateBtn.disabled = !isValid || this.generationInProgress;
        }
    },

    goToWitnessScreen: function() {
        if (this.generationInProgress) return;

        const input = document.getElementById('vj-whisper-input');
        const userText = String(input?.value || '').trim();
        const wordCount = getWhisperWordCount(userText);
        if (wordCount < MIN_WHISPER_WORDS) {
            this.updateWhisperFeedback('Share at least three words so the artwork has something real to hold.');
            return;
        }
        if (wordCount > MAX_WHISPER_WORDS) {
            this.updateWhisperFeedback('Shorten your reflection to 100 words or fewer.');
            return;
        }
        if (userText.length > MAX_WHISPER_CHARACTERS) {
            this.updateWhisperFeedback('Shorten your reflection to 5,000 characters or fewer.');
            return;
        }

        this.generationInProgress = true;
        this.updateWhisperFeedback();
        this.whisperScreen.classList.remove('active');
        setTimeout(() => {
            this.whisperScreen.classList.add('hidden');
            this.renderWitnessLoadingInterface();
            this.witnessScreen.classList.remove('hidden');
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    this.witnessScreen.classList.add('active');
                });
            });
            this.callFirebaseAI(userText);
        }, 260);
    },

    renderWitnessLoadingInterface: function() {
        this.witnessScreen.innerHTML = `
            <div class="vj-witness-loading" aria-live="polite" aria-busy="true">
                <div class="vj-witness-kicker">
                    <span>02</span>
                    <span aria-hidden="true">&bull;</span>
                    <span>Witness</span>
                </div>
                <div class="vj-witness-card">
                    <div class="vj-witness-orbit" aria-hidden="true">
                        <span class="vj-witness-orbit-ring"></span>
                        <span class="vj-witness-orbit-core">
                            <i class="fa-solid fa-wand-magic-sparkles"></i>
                        </span>
                    </div>
                    <div class="vj-witness-copy">
                        <h2>Turning feeling into form</h2>
                        <p>Your reflection is taking shape as one unique artwork.</p>
                    </div>
                    <div class="vj-witness-progress" aria-hidden="true">
                        <span></span>
                    </div>
                    <p class="vj-witness-note">Keep this page open while the artwork is painted.</p>
                </div>
            </div>
        `;
    },

    callFirebaseAI: async function(userText) {
        try {
            const analyzeVibeFn = httpsCallable(
                functions,
                'analyzeVibe',
                { timeout: 180000 }
            );
            const result = await analyzeVibeFn({ text: userText, language: journalLanguage() });
            const aiData = result.data;
            const image = aiData?.image || null;
            if (aiData?.success && image) {
                this.transitionToHoldScreen(aiData.palette, aiData.reflection, image);
            } else {
                this.returnToWhisperWithError(aiData?.error || 'The artwork could not be created. Please try again.');
            }
        } catch (error) {
            console.error("FUNCTION EXECUTION ERROR:", error);
            this.returnToWhisperWithError('The connection was interrupted. Your text is still here, so you can try again.');
        }
    },

    returnToWhisperWithError: function(message) {
        this.generationInProgress = false;
        this.witnessScreen.classList.remove('active');
        window.setTimeout(() => {
            this.witnessScreen.classList.add('hidden');
            this.whisperScreen.classList.remove('hidden');
            this.updateWhisperFeedback(message);
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    this.whisperScreen.classList.add('active');
                });
            });
        }, 260);
    },

    transitionToHoldScreen: function(paletteName, reflectionText, imageData) {
        const image = getSafeImageSource(imageData);
        if (!image) {
            this.returnToWhisperWithError('The artwork response was incomplete. Please try again.');
            return;
        }

        this.saveToHistory(paletteName, image, reflectionText);
        this.witnessScreen.classList.remove('active');
        setTimeout(() => {
            this.witnessScreen.classList.add('hidden');
            this.renderHoldInterface(paletteName, image, reflectionText);
            this.holdScreen.classList.remove('hidden');
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    this.holdScreen.classList.add('active');
                });
            });
        }, 260);
    },

    renderHoldInterface: function(paletteName, image, reflectionText) {
        const safeReflection = reflectionText && reflectionText.trim() !== "" ? reflectionText : "Sometimes, silence speaks louder than words.";
        const reflectionMarkup = escapeHtml(safeReflection);
        const paletteMarkup = escapeHtml(paletteName || 'enigmatic-dark');
        const flipLayout = Math.random() > 0.5;
        const textOrder = flipLayout ? 2 : 1;
        const imgOrder = flipLayout ? 1 : 2;
        this.holdScreen.innerHTML = `
            <div class="vj-content-container" style="display: flex; flex-direction: column; align-items: center; justify-content: flex-start; width: 100%; min-height: 80vh; padding-top: 40px; box-sizing: border-box;">
                <span class="vj-step-num" style="margin-bottom: 40px; display: block; text-align: center;">03 &bull; HOLD</span>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 60px; width: 100%; max-width: 1000px; align-items: center;">
                    <div style="order: ${textOrder}; display: flex; flex-direction: column; justify-content: center; height: 100%;">
                        <h3 style="font-family: 'Playfair Display', serif; font-size: clamp(1.4rem, 2.5vw, 2rem); font-style: italic; color: var(--text-main); text-align: left; line-height: 1.5; font-weight: 400; margin: 0;">
                            "${reflectionMarkup}"
                        </h3>
                    </div>
                    <div style="order: ${imgOrder}; display: flex; justify-content: center; position: relative;">
                        <div class="vj-art-wrapper vj-layout-landscape" style="margin-top: 0; height: 350px; max-width: 100%;">
                            <div class="vj-palette-badge">
                                <span class="vj-badge-title">PALETTE</span>
                                <span class="vj-badge-name">${paletteMarkup}</span>
                            </div>
                            <img src="${image}" class="vj-canvas-front" alt="Artwork generated from your reflection" />
                        </div>
                    </div>
                </div>
                <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; margin-top: 60px; margin-bottom: 40px;">
                    <button class="vj-begin-btn vj-save-art-btn" type="button" id="vj-save-art-btn"><i class="fa-regular fa-bookmark" aria-hidden="true"></i> SAVE</button>
                    <button class="vj-begin-btn" type="button" id="vj-finish-btn">FINISH SESSION</button>
                </div>
            </div>
        `;
        const saveBtn = document.getElementById('vj-save-art-btn');
        saveBtn?.addEventListener('click', () => this.saveArtwork(saveBtn, image, paletteName));
        const finishBtn = document.getElementById('vj-finish-btn');
        if (finishBtn) {
            finishBtn.addEventListener('click', () => this.resetSession());
        }
    },

    resetSession: function() {
        this.generationInProgress = false;
        this.holdScreen.classList.remove('active');
        setTimeout(() => {
            this.holdScreen.classList.add('hidden');
            this.introScreen.classList.remove('hidden');
            this.holdScreen.innerHTML = '';
            this.whisperScreen.innerHTML = '';
            this.witnessScreen.innerHTML = '';
            this.loadDailyPromptAsync();
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    this.introScreen.classList.add('active');
                });
            });
        }, 260);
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
