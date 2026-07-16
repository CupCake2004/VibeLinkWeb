import { auth, db } from '../login/firebase-config.js';
import { doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

export function initHelp() {
    const page = document.querySelector('.help-page');
    if (!page || page.dataset.ready) return;
    page.dataset.ready = 'true';
    page.querySelectorAll('[data-settings-target]').forEach((button) => button.addEventListener('click', () => window.switchTab?.(null, button.dataset.settingsTarget)));
    document.getElementById('help-email-button')?.addEventListener('click', () => { window.location.href = 'mailto:support@vibelink.app?subject=VibeLink%20Support'; });
    if (auth.currentUser) {
        setDoc(doc(db, 'user_settings', auth.currentUser.uid), { help: { lastVisitedAt: serverTimestamp() } }, { merge: true })
            .catch((error) => console.error('Help analytics failed:', error));
    }
}

window.initHelp = initHelp;
