/* frontend/preferred_emotions/preferred_emotions.script.js */

import { auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-auth.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

console.log("Emotions UI: Syncing with Android & Translations 🎭🌐");

// LISTA COMPLETĂ (UI Keys - Prima literă mare, fără prefix)
const EMOTIONS_DATA = {
    'JOY & POSITIVITY': [
        { key: 'Happy', icon: 'fa-face-smile' },
        { key: 'Enthusiastic', icon: 'fa-face-grin-stars' },
        { key: 'Loved', icon: 'fa-heart' },
        { key: 'Grateful', icon: 'fa-hands-praying' },
        { key: 'Calm', icon: 'fa-spa' },
        { key: 'Delighted', icon: 'fa-face-grin-beam' },
        { key: 'Optimistic', icon: 'fa-sun' },
        { key: 'Satisfied', icon: 'fa-circle-check' },
        { key: 'Relaxed', icon: 'fa-cloud' },
        { key: 'Hopeful', icon: 'fa-rainbow' },
        { key: 'Playful', icon: 'fa-gamepad' },
        { key: 'Inspired', icon: 'fa-lightbulb' },
        { key: 'Motivated', icon: 'fa-arrow-trend-up' },
        { key: 'Serene', icon: 'fa-snowflake' },
        { key: 'Peaceful', icon: 'fa-music' },
        { key: 'Dreamy', icon: 'fa-wand-magic-sparkles' },
        { key: 'Ecstasy', icon: 'fa-champagne-glasses' },
        { key: 'Fascinated', icon: 'fa-microscope' },
        { key: 'Relief', icon: 'fa-face-smile-wink' },
        { key: 'Fulfillment', icon: 'fa-list-check' }
    ],
    'SADNESS & DISCOMFORT': [
        { key: 'Sad', icon: 'fa-face-frown' },
        { key: 'Lonely', icon: 'fa-user-xmark' },
        { key: 'Frustrated', icon: 'fa-face-tired' },
        { key: 'Tired', icon: 'fa-bed' },
        { key: 'Anxious', icon: 'fa-bolt-lightning' },
        { key: 'Melancholy', icon: 'fa-cloud-rain' },
        { key: 'Disappointed', icon: 'fa-face-frown-open' },
        { key: 'Guilty', icon: 'fa-triangle-exclamation' },
        { key: 'Pitiful', icon: 'fa-face-thermometer' },
        { key: 'Ashamed', icon: 'fa-eye-slash' },
        { key: 'Afraid', icon: 'fa-ghost' },
        { key: 'Shy', icon: 'fa-face-flushed' },
        { key: 'Bored', icon: 'fa-hourglass' },
        { key: 'Empty', icon: 'fa-circle-notch' },
        { key: 'Apathy', icon: 'fa-face-meh' },
        { key: 'Hurt', icon: 'fa-heart-crack' },
        { key: 'Vulnerable', icon: 'fa-shield-halved' },
        { key: 'Abandoned', icon: 'fa-person-walking-arrow-right' },
        { key: 'Painful', icon: 'fa-face-grimace' }
    ],
    'ANGER & IRRITATION': [
        { key: 'Nervous', icon: 'fa-face-grimace' },
        { key: 'Upset', icon: 'fa-face-angry' },
        { key: 'Manic', icon: 'fa-fire' },
        { key: 'Agitated', icon: 'fa-wind' },
        { key: 'Irritated', icon: 'fa-bullhorn' },
        { key: 'Eager', icon: 'fa-clock' },
        { key: 'Jealous', icon: 'fa-eye' },
        { key: 'Envy', icon: 'fa-scale-unbalanced' },
        { key: 'Annoyed', icon: 'fa-face-rolling-eyes' },
        { key: 'Resentment', icon: 'fa-ban' },
        { key: 'Contempt', icon: 'fa-thumbs-down' },
        { key: 'Disgust', icon: 'fa-face-dizzy' },
        { key: 'Tense', icon: 'fa-link' },
        { key: 'Stressed', icon: 'fa-explosion' },
        { key: 'Agony', icon: 'fa-skull' }
    ],
    'SURPRISE & CURIOSITY': [
        { key: 'Surprised', icon: 'fa-face-surprise' },
        { key: 'Curious', icon: 'fa-magnifying-glass' },
        { key: 'Shocked', icon: 'fa-bolt' },
        { key: 'Amazed', icon: 'fa-star' },
        { key: 'Dread', icon: 'fa-exclamation' },
        { key: 'Fear', icon: 'fa-spider' },
        { key: 'Confusion', icon: 'fa-question' },
        { key: 'Astonishment', icon: 'fa-poo-storm' }
    ],
    'OTHER': [
        { key: 'Neutral', icon: 'fa-face-meh-blank' },
        { key: 'Indifferent', icon: 'fa-minus' },
        { key: 'Romantic', icon: 'fa-heart-pulse' },
        { key: 'Nostalgic', icon: 'fa-book-open' },
        { key: 'Bold', icon: 'fa-gavel' },
        { key: 'Proud', icon: 'fa-medal' },
        { key: 'Brave', icon: 'fa-shield-cat' },
        { key: 'Admiring', icon: 'fa-star-half-stroke' },
        { key: 'Respect', icon: 'fa-handshake' },
        { key: 'Compassion', icon: 'fa-hand-holding-heart' },
        { key: 'Peace', icon: 'fa-dove' },
        { key: 'Trust', icon: 'fa-lock' },
        { key: 'Depressed', icon: 'fa-cloud-showers-heavy' }
    ]
};

let selectedEmotions = new Set();
let currentUser = null;

// --- FUNCȚII AUXILIARE PENTRU CONVERSIE (ANDROID FORMAT) ---

// UI: "Happy"  ---> DB: "emotions.happy"
function toDbFormat(uiKey) {
    return `emotions.${uiKey.toLowerCase()}`;
}

// DB: "emotions.happy" ---> UI: "Happy"
function fromDbFormat(dbKey) {
    if (!dbKey.startsWith('emotions.')) return dbKey; // Safety check
    const cleanWord = dbKey.replace('emotions.', '');
    // Facem prima literă mare (ex: happy -> Happy)
    return cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1);
}


window.initPreferredEmotions = function() {
    console.log(">> INIT Emotions...");
    
    onAuthStateChanged(auth, async (user) => {
        if (user) {
            currentUser = user;
            console.log("User logged in:", user.uid);
            await loadEmotionsFromFirebase(user.uid);
        } else {
            console.log("No user logged in.");
        }
        renderEmotionsGrid();
    });
};

// 1. ÎNCĂRCARE DIN FIREBASE (COLECȚIA: user_emotions)
async function loadEmotionsFromFirebase(uid) {
    try {
        const userDocRef = doc(db, "user_emotions", uid); 
        const docSnap = await getDoc(userDocRef);

        if (docSnap.exists()) {
            const data = docSnap.data();
            // Câmpul din DB este 'emotions' (array de stringuri)
            if (data.emotions && Array.isArray(data.emotions)) {
                
                // Convertim formatul Android în formatul UI
                const uiList = data.emotions.map(dbString => fromDbFormat(dbString));
                
                selectedEmotions = new Set(uiList);
                console.log("Emotions loaded & converted:", selectedEmotions);
            }
        }
    } catch (error) {
        console.error("Error loading emotions:", error);
    }
    renderEmotionsGrid();
}

// 2. SALVARE ÎN FIREBASE (COLECȚIA: user_emotions)
window.saveEmotionsSelection = async function() {
    if (!currentUser) {
        alert("You must be logged in to save preferences!");
        return;
    }

    const btn = document.querySelector('.save-emotions-btn');
    const originalText = btn.innerText;
    
    btn.innerText = "Saving...";
    
    // Convertim lista din UI în formatul Android ("emotions.word")
    const listUI = Array.from(selectedEmotions);
    const listForDB = listUI.map(uiKey => toDbFormat(uiKey));
    
    try {
        const userDocRef = doc(db, "user_emotions", currentUser.uid);
        
        await setDoc(userDocRef, { 
            emotions: listForDB,
            lastUpdated: new Date()
        }, { merge: true });

        btn.innerText = "Saved! ✓";
        btn.style.background = "linear-gradient(135deg, #28a745, #20c997)";
        console.log("Saved to user_emotions:", listForDB);

    } catch (error) {
        console.error("Error saving emotions:", error);
        btn.innerText = "Error!";
        btn.style.background = "red";
    }
    
    setTimeout(() => {
        btn.innerText = originalText;
        btn.style.background = ""; 
    }, 1500);
};

function renderEmotionsGrid() {
    const container = document.getElementById('emotions-grid-container');
    if (!container) {
        setTimeout(window.initPreferredEmotions, 100);
        return;
    }
    
    // Referință la Managerul de Limbi pentru traduceri
    const LP = window.LanguageProvider;

    container.innerHTML = '';

    for (const [category, emotions] of Object.entries(EMOTIONS_DATA)) {
        const catTitle = document.createElement('div');
        catTitle.className = 'emotion-category-title';
        catTitle.innerText = category;
        container.appendChild(catTitle);
        
        const grid = document.createElement('div');
        grid.className = 'emotion-grid';
        
        emotions.forEach(emo => {
            const isSelected = selectedEmotions.has(emo.key);
            
            // AICI ESTE MODIFICAREA PENTRU TRADUCERE:
            // Căutăm cheia de tip "emo_Happy", "emo_Sad" etc. în dicționar
            // Dacă nu o găsim, afișăm cheia originală (Fallback)
            const translatedName = LP ? LP.getText('emo_' + emo.key) : emo.key;

            const card = document.createElement('div');
            card.className = `emotion-item ${isSelected ? 'selected' : ''}`;
            card.onclick = () => toggleEmotion(emo.key);
            
            card.innerHTML = `
                <i class="fa-solid ${emo.icon} emotion-icon"></i>
                <span class="emotion-name">${translatedName}</span>
            `;
            
            grid.appendChild(card);
        });
        
        container.appendChild(grid);
    }
}

function toggleEmotion(key) {
    if (selectedEmotions.has(key)) {
        selectedEmotions.delete(key);
    } else {
        selectedEmotions.add(key);
    }
    renderEmotionsGrid(); 
}

if (typeof window.goBackToSettingsMenu === 'undefined') {
    window.goBackToSettingsMenu = function() {
        if(typeof switchTab === 'function') window.switchTab(null, 'edit-profile');
    };
}