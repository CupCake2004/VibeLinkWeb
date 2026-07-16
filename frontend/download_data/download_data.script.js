import { auth, db } from '../login/firebase-config.js';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

function setExportStatus(message, isError = false) {
    const el = document.getElementById('data-export-status');
    if (!el) return;
    el.textContent = message;
    el.classList.toggle('error', isError);
}

function renderLatestExport(snapshot) {
    const target = document.getElementById('data-export-history');
    if (!target) return;
    const exportRequest = snapshot.exists() ? snapshot.data() : null;
    if (!exportRequest) { target.textContent = 'Nu exista arhive solicitate.'; return; }
    const state = exportRequest.status === 'ready' ? 'Arhiva este gata pentru descarcare.' : 'Solicitarea este in procesare.';
    target.textContent = state;
}

export function initDownloadData() {
    const button = document.getElementById('data-export-button');
    if (!button || button.dataset.ready) return;
    button.dataset.ready = 'true';
    auth.onAuthStateChanged((user) => {
        if (!user) { button.disabled = true; setExportStatus('Autentifica-te pentru a solicita o arhiva.', true); return; }
        const exportRef = doc(db, 'data_export_requests', user.uid);
        onSnapshot(exportRef, renderLatestExport, (error) => console.error('Export history failed:', error));
        button.addEventListener('click', async () => {
            button.disabled = true;
            setExportStatus('Solicitarea este trimisa...');
            try {
                await setDoc(exportRef, { uid: user.uid, status: 'pending', format: 'json', requestedAt: serverTimestamp() }, { merge: true });
                setExportStatus('Solicitarea a fost trimisa. Vei primi o notificare cand arhiva este gata.');
            } catch (error) { console.error('Export request failed:', error); setExportStatus('Solicitarea nu a putut fi trimisa.', true); }
            finally { button.disabled = false; }
        });
    });
}

window.initDownloadData = initDownloadData;
