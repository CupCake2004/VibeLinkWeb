import { auth, db } from '../login/firebase-config.js';
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js";

const CATEGORIES = [
    { id: 'social', fallback: 'SOCIAL & COMUNICARE' },
    { id: 'time', fallback: 'TIMP & DEDICARE' },
    { id: 'secret', fallback: 'TITLURI ASCUNSE' }
];

const ACHIEVEMENT_DEFINITIONS = [
    { id: "msg_sent", icon: "fa-paper-plane", category: "social", title: { en: "Chatterbox", ro: "Vorbăreț" }, desc: { en: "Send {n} messages.", ro: "Trimite {n} mesaje." }, tiers: [100, 1000, 10000, 50000, 100000] },
    { id: "vibe_master", icon: "fa-face-smile-beam", category: "social", title: { en: "Vibe Master", ro: "Vibe Master" }, desc: { en: "Hit max vibe {n} times.", ro: "Atinge vibe maxim de {n} ori." }, tiers: [10, 50, 100, 500] },
    { id: "expressive", icon: "fa-icons", category: "social", title: { en: "Expressive", ro: "Expresiv" }, desc: { en: "Use emojis {n} times.", ro: "Folosește emoji de {n} ori." }, tiers: [50, 500, 2000, 5000] },
    { id: "days_streak", icon: "fa-fire", category: "time", title: { en: "On Fire", ro: "Pe Val" }, desc: { en: "Active for {n} consecutive days.", ro: "Activ {n} zile la rând." }, tiers: [3, 7, 14, 30, 60, 100, 180, 365] },
    { id: "journalist", icon: "fa-book", category: "time", title: { en: "Journalist", ro: "Jurnalistul" }, desc: { en: "Complete {n} daily quests.", ro: "Completează {n} quest-uri zilnice." }, tiers: [5, 15, 50, 100, 365] },
    { id: "time_traveler", icon: "fa-hourglass-half", category: "time", title: { en: "Time Traveler", ro: "Călător în Timp" }, desc: { en: "Accumulate {n} minutes.", ro: "Acumulează {n} minute în Time Bank." }, tiers: [60, 500, 2000, 10000] },
    { id: "marathon", icon: "fa-stopwatch", category: "time", title: { en: "Marathoner", ro: "Maratonistul" }, desc: { en: "Talk for {n} min in one session.", ro: "Vorbește {n} min într-o singură sesiune." }, tiers: [20, 40, 60, 120] },
    { id: "weekend_warrior", icon: "fa-calendar-day", category: "time", title: { en: "Weekend Warrior", ro: "Weekend Warrior" }, desc: { en: "Active {n} weekends in a row.", ro: "Activ {n} weekenduri la rând." }, tiers: [4, 12, 24, 48] },
    { id: "night_owl", icon: "fa-moon", category: "secret", title: { en: "Night Owl", ro: "Pasăre de Noapte" }, desc: { en: "Send {n} night messages.", ro: "Trimite {n} mesaje noaptea." }, tiers: [50, 200, 1000] },
    { id: "early_bird", icon: "fa-sun", category: "secret", title: { en: "Early Bird", ro: "Matinalul" }, desc: { en: "Send {n} morning messages.", ro: "Trimite {n} mesaje dimineața." }, tiers: [50, 200, 1000] },
    { id: "lightning", icon: "fa-bolt", category: "secret", title: { en: "Lightning", ro: "Fulgerul" }, desc: { en: "Reply in under 3s {n} times.", ro: "Răspunde sub 3s de {n} ori." }, tiers: [20, 100, 500, 2000, 5000] }
];

const XP_PER_TIER = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000]; 
let currentUserStats = {}; 
let unsubscribeStats = null;

const init = () => {
    setupModalListeners();

    if (!auth) return;

    onAuthStateChanged(auth, (user) => {
        if (user) {
            listenToStatsLive(user.uid);
        } else {
            if (unsubscribeStats) unsubscribeStats();
            currentUserStats = {}; 
            renderPage();
        }
    });
};

const setupModalListeners = () => {
    const openBtn = document.getElementById('openRanksBtn');
    const closeBtn = document.getElementById('closeRanksBtn');
    const modal = document.getElementById('ranksModal');

    if (openBtn && modal) {
        openBtn.addEventListener('click', () => {
            modal.classList.add('active');
        });
    }

    if (closeBtn && modal) {
        closeBtn.addEventListener('click', () => {
            modal.classList.remove('active');
        });
    }

    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
            }
        });
    }
};

const listenToStatsLive = (uid) => {
    if (unsubscribeStats) {
        unsubscribeStats();
    }

    const userRef = doc(db, "users", uid);
    
    unsubscribeStats = onSnapshot(userRef, (snap) => {
        if (snap.exists() && snap.data().stats) {
            currentUserStats = snap.data().stats;
        } else {
            currentUserStats = {};
        }
        renderPage(); 
    }, (error) => {
        console.error(error);
    });
};

const renderPage = () => {
    const content = document.getElementById('achievements-content');
    if (!content) return;

    content.innerHTML = '';
    
    const lang = localStorage.getItem('appLang') || 'ro';

    let totalXP = 0;
    
    CATEGORIES.forEach(cat => {
        const categoryAchievements = [];
        
        ACHIEVEMENT_DEFINITIONS.filter(def => def.category === cat.id).forEach(def => {
            const currentVal = currentUserStats[def.id] || 0;
            let currentTierIndex = -1;
            let isDone = false;
            
            for (let i = 0; i < def.tiers.length; i++) {
                if (currentVal >= def.tiers[i]) {
                    totalXP += XP_PER_TIER[Math.min(i, XP_PER_TIER.length - 1)];
                } else {
                    if (currentTierIndex === -1) {
                        currentTierIndex = i; 
                    }
                }
            }
            
            if (currentTierIndex === -1) {
                currentTierIndex = def.tiers.length - 1;
                isDone = true; 
            }
            
            const target = def.tiers[currentTierIndex];
            const baseTitle = def.title[lang] || def.title['en'];
            const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
            const rankNumeral = roman[Math.min(currentTierIndex, roman.length - 1)];
            
            let baseDesc = def.desc[lang] || def.desc['en'];
            baseDesc = baseDesc.replace('{n}', target.toLocaleString());

            categoryAchievements.push({
                title: `${baseTitle} ${rankNumeral}`,
                desc: baseDesc,
                icon: def.icon,
                target: target,
                current: currentVal,
                percent: Math.min(100, (currentVal / target) * 100),
                isDone: isDone
            });
        });

        if (categoryAchievements.length > 0) {
            const h2 = document.createElement('h2');
            h2.className = 'category-title';
            h2.innerText = cat.fallback;
            content.appendChild(h2);

            categoryAchievements.forEach(ach => {
                const card = document.createElement('div');
                card.className = `ach-card ${ach.isDone ? 'completed' : 'locked'}`;
                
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
                content.appendChild(card);
            });
        }
    });

    updateHeaderStats(totalXP, lang);

    if (window.LanguageProvider && typeof window.LanguageProvider.translatePage === 'function') {
        window.LanguageProvider.translatePage();
    }
};

const updateHeaderStats = (xp, lang) => {
    const xpDisplay = document.getElementById('xp-display');
    const xpTarget = document.querySelector('.xp-target');
    const rankName = document.getElementById('current-rank-name');
    const ringProgress = document.querySelector('.ring-progress');

    if(!xpDisplay || !rankName) return;

    let rName = "rank_1";
    let max = 1000;
    
    if (xp >= 1000) { rName = "rank_2"; max = 5000; }
    if (xp >= 5000) { rName = "rank_3"; max = 15000; }
    if (xp >= 15000) { rName = "rank_4"; max = 50000; }
    
    const fallbackNames = {
        "ro": { "rank_1": "Începător", "rank_2": "Adept", "rank_3": "Master", "rank_4": "Legend" },
        "en": { "rank_1": "Novice", "rank_2": "Adept", "rank_3": "Master", "rank_4": "Legend" }
    };
    
    const currentLangObj = fallbackNames[lang] || fallbackNames['en'];
    const finalRankName = currentLangObj[rName];

    xpDisplay.innerText = `${xp} XP`;
    if (xpTarget) xpTarget.innerText = `/ ${max} XP`;
    
    // MAGIC FIX: Ștergem atributul data-i18n de pe element ca să nu-l mai suprascrie traducătorul!
    rankName.removeAttribute('data-i18n');
    rankName.innerText = finalRankName;

    if (ringProgress) {
        const percentage = Math.min(100, (xp / max) * 100);
        const circumference = 283;
        const offset = circumference - (percentage / 100) * circumference;
        ringProgress.style.strokeDashoffset = offset;
    }
};

window.initAchievements = init;

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}