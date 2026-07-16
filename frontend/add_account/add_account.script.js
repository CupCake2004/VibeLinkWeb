import { auth, db } from '../login/firebase-config.js';
import { doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

function setAddAccountStatus(message) { const status = document.getElementById('add-account-status'); if (status) status.textContent = message; }

export function initAddAccount() {
    const login = document.getElementById('add-account-login');
    const create = document.getElementById('add-account-create');
    if (!login || !create || login.dataset.ready) return;
    login.dataset.ready = 'true';
    const goToLogin = async (intent) => {
        if (auth.currentUser) {
            await setDoc(doc(db, 'user_settings', auth.currentUser.uid), { accountSwitcher: { lastIntent: intent, updatedAt: serverTimestamp() } }, { merge: true });
        }
        sessionStorage.setItem('vibelink_auth_intent', intent);
        setAddAccountStatus('Te redirectionam spre autentificare...');
        window.location.href = '../login/index.html';
    };
    login.addEventListener('click', () => goToLogin('add_existing').catch(() => setAddAccountStatus('Redirectionarea nu a reusit.')));
    create.addEventListener('click', () => goToLogin('create_new').catch(() => setAddAccountStatus('Redirectionarea nu a reusit.')));
}

window.initAddAccount = initAddAccount;
