import { auth, db } from '../login/firebase-config.js';
import { doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

export function initSafetyCenter() {
    const page = document.querySelector('.safety-page');
    if (!page || page.dataset.ready) return;
    page.dataset.ready = 'true';
    page.querySelectorAll('[data-settings-target]').forEach((button) => {
        button.addEventListener('click', () => window.switchTab?.(null, button.dataset.settingsTarget));
    });
    document.getElementById('safety-report-button')?.addEventListener('click', () => window.switchTab?.(null, 'report_issue'));
    if (auth.currentUser) {
        setDoc(doc(db, 'user_settings', auth.currentUser.uid), {
            safety_center: { lastVisitedAt: serverTimestamp() }
        }, { merge: true }).catch((error) => console.error('Safety Center sync failed:', error));
    }
}

window.initSafetyCenter = initSafetyCenter;
