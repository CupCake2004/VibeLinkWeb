import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

// --- CONFIGURARE CATEGORII & TIERS ---
const CATEGORIES = [
    { id: 'social', titleKey: 'cat_social_title' },
    { id: 'time', titleKey: 'cat_time_title' },
    { id: 'secret', titleKey: 'cat_secret_title' }
];

const ACHIEVEMENT_DEFINITIONS = [
    {
        id: "msg_sent",
        icon: "fa-paper-plane",
        title: { en: "Chatterbox", ro: "Vorbăreț" },
        desc: { en: "Send {n} messages.", ro: "Trimite {n} mesaje." },
        tiers: [100, 1000, 10000, 100000], 
        category: "social"
    },
    {
        id: "days_streak",
        icon: "fa-fire",
        title: { en: "On Fire", ro: "Pe Val" },
        desc: { en: "Active for {n} days.", ro: "Activ {n} zile." },
        tiers: [3, 7, 30, 100], 
        category: "time"
    },
    {
        id: "replies",
        icon: "fa-reply",
        title: { en: "Connector", ro: "Conector" },
        desc: { en: "Get {n} replies.", ro: "Primește {n} răspunsuri." },
        tiers: [50, 500, 2500], 
        category: "social"
    },
    {
        id: "night_activity",
        icon: "fa-moon",
        title: { en: "Night Owl", ro: "Pasăre de Noapte" },
        desc: { en: "Active at night {n} times.", ro: "Activ noaptea de {n} ori." },
        tiers: [10, 50, 200], 
        category: "secret"
    }
];

const XP_PER_TIER = [100, 300, 1000, 5000]; 
let currentUserStats = {}; 

const init = () => {
    if (!auth) {
        console.error("Firebase Auth nu a putut fi încărcat.");
        return;
    }

    onAuthStateChanged(auth, async (user) => {
        if (user) {
            await loadStats(user.uid);
        } else {
            // Demo data pentru testare vizuală când nu ești logat
            currentUserStats = { msg_sent: 50, days_streak: 2 }; 
        }
        renderPage();
    });
};

const loadStats = async (uid) => {
    try {
        const snap = await getDoc(doc(db, "users", uid));
        if (snap.exists()) {
            currentUserStats = snap.data().stats || {};
        }
    } catch (e) { 
        console.error("Eroare stats:", e); 
    }
};

const renderPage = () => {
    const content = document.getElementById('achievements-content');
    if (!content) return;

    content.innerHTML = '';
    
    const lang = localStorage.getItem('appLang') || 'ro';
    const translation = window.LanguageProvider?.translations?.[lang] || null;

    let totalXP = 0;
    
    CATEGORIES.forEach(cat => {
        const categoryAchievements = [];
        
        ACHIEVEMENT_DEFINITIONS.filter(def => def.category === cat.id).forEach(def => {
            def.tiers.forEach((target, index) => {
                const currentVal = currentUserStats[def.id] || 0;
                const isDone = currentVal >= target;
                const xp = XP_PER_TIER[index] || 100;
                
                if (isDone) totalXP += xp;

                const baseTitle = def.title[lang] || def.title['en'];
                const roman = ["I", "II", "III", "IV", "V"];
                
                let baseDesc = def.desc[lang] || def.desc['en'];
                baseDesc = baseDesc.replace('{n}', target.toLocaleString());

                categoryAchievements.push({
                    title: `${baseTitle} ${roman[index]}`,
                    desc: baseDesc,
                    icon: def.icon,
                    target: target,
                    current: currentVal,
                    percent: Math.min(100, (currentVal / target) * 100),
                    isDone: isDone,
                    xp: xp
                });
            });
        });

        if (categoryAchievements.length > 0) {
            const catTitleText = translation ? translation[cat.titleKey] : (cat.id.toUpperCase());
            
            const h2 = document.createElement('h2');
            h2.className = 'category-title';
            h2.innerText = catTitleText;
            content.appendChild(h2);

            const grid = document.createElement('div');
            grid.className = 'achievements-grid';

            categoryAchievements.forEach(ach => {
                const card = document.createElement('div');
                card.className = `ach-card ${ach.isDone ? 'completed' : 'locked'}`;
                
                // AICI E SCHIMBAREA MAJORĂ DE STRUCTURĂ:
                // 1. Icon Box
                // 2. Info Box (Titlu + Descriere)
                // 3. Progress Box (Bară + Text în ea)
                card.innerHTML = `
                    <div class="ach-icon-box">
                        <i class="fas ${ach.icon}"></i>
                    </div>

                    <div class="ach-info-box">
                        <h3>${ach.title}</h3>
                        <p>${ach.desc}</p>
                    </div>
                    
                    <div class="ach-progress-box">
                        <div class="progress-track">
                            <div class="progress-fill" style="width: ${ach.percent}%"></div>
                            <span class="progress-text-overlay">
                                ${ach.current.toLocaleString()} / ${ach.target.toLocaleString()}
                            </span>
                        </div>
                    </div>
                `;
                grid.appendChild(card);
            });
            content.appendChild(grid);
        }
    });

    updateHeaderStats(totalXP, translation);
};

const updateHeaderStats = (xp, translation) => {
    const xpDisplay = document.getElementById('xp-display');
    const rankName = document.getElementById('current-rank-name');
    const fill = document.querySelector('.main-progress-fill');

    if(!xpDisplay || !rankName || !fill) return;

    let rName = "rank_1";
    let max = 1000;
    
    if (xp >= 1000) { rName = "rank_2"; max = 5000; }
    if (xp >= 5000) { rName = "rank_3"; max = 15000; }
    if (xp >= 15000) { rName = "rank_4"; max = 50000; }
    
    const finalRankName = translation ? translation[rName] : "Novice";

    xpDisplay.innerText = `${xp} XP`;
    rankName.innerText = finalRankName;
    fill.style.width = `${Math.min(100, (xp / max) * 100)}%`;
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}