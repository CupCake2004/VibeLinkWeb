import { auth, db } from '../login/firebase-config.js';
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js";
import { ACHIEVEMENT_DEFINITIONS } from './achievement_definitions.js';

const ACHIEVEMENT_BY_ID = new Map(
    ACHIEVEMENT_DEFINITIONS.map((definition) => [definition.id, definition])
);

export function buildPublicAchievementSummary(stats = {}) {
    const safeStats = stats && typeof stats === 'object' ? stats : {};
    const items = ACHIEVEMENT_DEFINITIONS.flatMap((definition) => {
        const currentValue = Math.max(0, Number(safeStats[definition.id]) || 0);
        const level = definition.tiers.filter((target) => currentValue >= target).length;
        return level > 0 ? [{ id: definition.id, level, maxLevel: definition.tiers.length }] : [];
    });

    return {
        schemaVersion: 1,
        unlockedCount: items.length,
        items,
    };
}

class AchievementEngineClass {
    constructor() {
        this.uid = null;
        this.stats = {};
        this.ready = Promise.resolve();
        this.pendingOperations = new Map();
        
        auth.onAuthStateChanged((user) => {
            if (user) {
                this.uid = user.uid;
                this.ready = this.loadStats(user.uid);
            } else {
                this.uid = null;
                this.stats = {};
                this.ready = Promise.resolve();
                this.pendingOperations.clear();
            }
        });
    }

    async loadStats(uid = this.uid) {
        if (!uid) return;
        try {
            const snap = await getDoc(doc(db, "users", uid));
            if (this.uid === uid) {
                this.stats = snap.exists() && snap.data().stats && typeof snap.data().stats === 'object'
                    ? { ...snap.data().stats }
                    : {};
                await this.publishPublicSummary(uid);
            }
        } catch (e) {
            console.error(e);
        }
    }

    async publishPublicSummary(uid = this.uid) {
        if (!uid || this.uid !== uid) return;

        try {
            await setDoc(doc(db, "users_profile", uid), {
                achievementSummary: buildPublicAchievementSummary(this.stats)
            }, { merge: true });
        } catch (error) {
            console.warn("Public achievement summary could not be synchronized:", error);
        }
    }

    enqueue(achievementId, operation) {
        const previous = this.pendingOperations.get(achievementId) || Promise.resolve();
        const pending = previous
            .catch(() => undefined)
            .then(async () => {
                await this.ready;
                return operation();
            });

        this.pendingOperations.set(achievementId, pending);
        pending.finally(() => {
            if (this.pendingOperations.get(achievementId) === pending) {
                this.pendingOperations.delete(achievementId);
            }
        });
        return pending;
    }

    increment(achievementId, amount = 1) {
        const numericAmount = Number(amount);
        if (!ACHIEVEMENT_BY_ID.has(achievementId) || !Number.isFinite(numericAmount) || numericAmount <= 0) return Promise.resolve();

        return this.enqueue(achievementId, async () => {
            if (!this.uid) return;
            const uid = this.uid;
            const currentVal = Number(this.stats[achievementId]) || 0;
            const newVal = currentVal + numericAmount;
            this.stats[achievementId] = newVal;

            try {
                await setDoc(doc(db, "users", uid), {
                    stats: { [achievementId]: newVal }
                }, { merge: true });
                if (this.uid === uid) this.checkUnlock(achievementId, currentVal, newVal);
                await this.publishPublicSummary(uid);
            } catch (e) {
                if (this.uid === uid) this.stats[achievementId] = currentVal;
                console.error(e);
            }
        });
    }

    recordMax(achievementId, value) {
        const numericValue = Math.max(0, Number(value) || 0);
        if (!ACHIEVEMENT_BY_ID.has(achievementId)) return Promise.resolve();

        return this.enqueue(achievementId, async () => {
            if (!this.uid) return;
            const uid = this.uid;
            const currentVal = Number(this.stats[achievementId]) || 0;
            if (numericValue <= currentVal) return;

            this.stats[achievementId] = numericValue;

            try {
                await setDoc(doc(db, "users", uid), {
                    stats: { [achievementId]: numericValue }
                }, { merge: true });
                if (this.uid === uid) this.checkUnlock(achievementId, currentVal, numericValue);
                await this.publishPublicSummary(uid);
            } catch (e) {
                if (this.uid === uid) this.stats[achievementId] = currentVal;
                console.error(e);
            }
        });
    }

    checkUnlock(achievementId, oldVal, newVal) {
        const def = ACHIEVEMENT_BY_ID.get(achievementId);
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
