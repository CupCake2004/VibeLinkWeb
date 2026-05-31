import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";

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

class AchievementEngineClass {
    constructor() {
        this.uid = null;
        this.stats = {};
        
        auth.onAuthStateChanged(async (user) => {
            if (user) {
                this.uid = user.uid;
                await this.loadStats();
            } else {
                this.uid = null;
                this.stats = {};
            }
        });
    }

    async loadStats() {
        if (!this.uid) return;
        try {
            const snap = await getDoc(doc(db, "users", this.uid));
            if (snap.exists() && snap.data().stats) {
                this.stats = snap.data().stats;
            }
        } catch (e) {
            console.error(e);
        }
    }

    async increment(achievementId, amount = 1) {
        if (!this.uid) return;

        const currentVal = this.stats[achievementId] || 0;
        const newVal = currentVal + amount;
        
        this.stats[achievementId] = newVal;

        this.checkUnlock(achievementId, currentVal, newVal);

        try {
            await setDoc(doc(db, "users", this.uid), {
                stats: { [achievementId]: newVal }
            }, { merge: true });
        } catch (e) {
            console.error(e);
        }
    }

    checkUnlock(achievementId, oldVal, newVal) {
        const def = ACHIEVEMENT_DEFINITIONS.find(a => a.id === achievementId);
        if (!def) return;

        const lang = localStorage.getItem('appLang') || 'ro';
        const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

        def.tiers.forEach((target, index) => {
            if (oldVal < target && newVal >= target) {
                const title = def.title[lang] || def.title['en'];
                const rankNumeral = roman[Math.min(index, roman.length - 1)];
                const displayTitle = `${title} ${rankNumeral}`;
                this.showToast(displayTitle, def.icon);
            }
        });
    }

    showToast(title, iconClass) {
        let container = document.getElementById('achievement-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'achievement-toast-container';
            document.body.appendChild(container);
        }

        const lang = localStorage.getItem('appLang') || 'ro';
        const unlockedText = lang === 'ro' ? 'Realizare Deblocată!' : 'Achievement Unlocked!';

        const toast = document.createElement('div');
        toast.className = 'achievement-toast';
        toast.innerHTML = `
            <div class="toast-icon-wrap">
                <i class="fas ${iconClass}"></i>
            </div>
            <div class="toast-text-wrap">
                <span class="toast-subtitle">${unlockedText}</span>
                <span class="toast-title">${title}</span>
            </div>
        `;

        container.appendChild(toast);
        setTimeout(() => toast.classList.add('show'), 10);

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 400);
        }, 4000);
    }
}

export const AchievementEngine = new AchievementEngineClass();
window.AchievementEngine = AchievementEngine;