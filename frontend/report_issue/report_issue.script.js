import { auth, db } from '../login/firebase-config.js';
import { addDoc, collection, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

function setReportStatus(message, isError = false) {
    const status = document.getElementById('issue-report-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', isError);
}

export function initReportIssue() {
    const form = document.getElementById('issue-report-form');
    if (!form || form.dataset.ready) return;
    form.dataset.ready = 'true';
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const user = auth.currentUser;
        if (!user) { setReportStatus('Autentifica-te pentru a trimite un raport.', true); return; }
        const submit = form.querySelector('button[type="submit"]');
        submit.disabled = true;
        setReportStatus('Raportul se trimite...');
        try {
            const includeDevice = document.getElementById('issue-include-device').checked;
            await addDoc(collection(db, 'support_reports'), {
                uid: user.uid,
                category: document.getElementById('issue-category').value,
                description: document.getElementById('issue-description').value.trim(),
                technicalContext: includeDevice ? { language: navigator.language, platform: navigator.platform, appVersion: 'web' } : null,
                status: 'open',
                createdAt: serverTimestamp()
            });
            form.reset();
            setReportStatus('Multumim. Raportul tau a fost trimis.');
        } catch (error) { console.error('Issue report failed:', error); setReportStatus('Raportul nu a putut fi trimis.', true); }
        finally { submit.disabled = false; }
    });
}

window.initReportIssue = initReportIssue;
