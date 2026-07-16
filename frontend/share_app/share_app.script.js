import { auth, db } from '../login/firebase-config.js';
import { addDoc, collection, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

function setShareStatus(message) { const status = document.getElementById('share-status'); if (status) status.textContent = message; }

async function logShare(channel) {
    if (!auth.currentUser) return;
    try { await addDoc(collection(db, 'share_events'), { uid: auth.currentUser.uid, channel, createdAt: serverTimestamp() }); }
    catch (error) { console.error('Share event failed:', error); }
}

export function initShareApp() {
    const copyButton = document.getElementById('share-copy-button');
    const nativeButton = document.getElementById('share-native-button');
    const value = document.getElementById('share-link-value');
    if (!copyButton || !nativeButton || copyButton.dataset.ready) return;
    copyButton.dataset.ready = 'true';
    const inviteUrl = `${window.location.origin}/invite/${auth.currentUser?.uid || 'vibelink'}`;
    value.textContent = inviteUrl;
    copyButton.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(inviteUrl); await logShare('copy'); setShareStatus('Link copiat.'); }
        catch { setShareStatus('Nu am putut copia automat linkul.'); }
    });
    nativeButton.addEventListener('click', async () => {
        if (navigator.share) {
            try { await navigator.share({ title: 'VibeLink', text: 'Hai pe VibeLink!', url: inviteUrl }); await logShare('native_share'); setShareStatus('Invitatia a fost distribuita.'); }
            catch (error) { if (error.name !== 'AbortError') setShareStatus('Distribuirea nu a reusit.'); }
        } else { copyButton.click(); }
    });
}

window.initShareApp = initShareApp;
