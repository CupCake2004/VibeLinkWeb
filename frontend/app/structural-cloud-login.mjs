import { loadFactualOverview } from '../analytics/analytics.factual.mjs';
import { RECIPROCITY_QA_MODE, requirePreviouslyStoredQaSummaries, structuralQaOrigin, structuralQaOwner, structuralQaRoomIds } from './structural-cloud-qa.mjs';

const form = document.getElementById('qa-login');
const email = document.getElementById('qa-email');
const password = document.getElementById('qa-password');
const status = document.getElementById('qa-login-status');

async function mount() {
  // Do not even initialize the normal Firebase config from this page on other origins.
  if (!structuralQaOrigin()) throw new Error('wrong-qa-origin');
  const { app, auth, structuralQa:config } = await import('../login/firebase-config.js');
  const { signInWithEmailAndPassword, signOut } = await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js');
  const { getFunctions, httpsCallable } = await import('https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js');
  const page = httpsCallable(getFunctions(app,'us-central1'),'getConversationAnalysisPageV2');
  for (const control of form.elements) control.disabled = false;
  status.textContent = 'Conectează-te cu parola furnizată local, nu prin chat.';
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const value = password.value;
    password.value = '';
    for (const control of form.elements) control.disabled = true;
    status.textContent = 'Se verifică sesiunea…';
    let signedIn = false;
    try {
      const {user} = await signInWithEmailAndPassword(auth, email.value.trim(), value);
      signedIn = true;
      if (!structuralQaOwner(user.uid) || !user.emailVerified) {
        await signOut(auth);
        status.textContent = 'Contul nu este aprobat sau nu este pregătit pentru această probă.';
        return;
      }
      status.textContent = 'Se verifică accesul App Check și istoricul QA…';
      const admitted = structuralQaRoomIds(user.uid);
      const overview = await loadFactualOverview(async (cursor,generation) => {
        if (!structuralQaOwner(user.uid) || auth.currentUser?.uid !== user.uid) throw Error('qa-account-changed');
        return (await page({cursor,generation})).data;
      });
      if (!structuralQaOwner(user.uid) || auth.currentUser?.uid !== user.uid) throw Error('qa-account-changed');
      const observed = overview.sources.filter(item => item.messageCount > 0);
      if (observed.length !== admitted.length || admitted.some((roomId,i) => roomId !== overview.roomIds[i]))
        throw Error('qa-history-not-as-expected');
      if (config.mode === RECIPROCITY_QA_MODE) {
        const {openLocalConversationStore} = await import('../crypto/local-conversation-store.mjs');
        await requirePreviouslyStoredQaSummaries({uid:user.uid,overview,admitted,openStore:openLocalConversationStore,
          isCurrent:()=>auth.currentUser?.uid===user.uid && structuralQaOwner(user.uid)});
      }
      location.replace('/frontend/app/app.html');
    } catch (error) {
      if (signedIn) {
        await signOut(auth).catch(() => {});
        status.textContent = error.message === 'reciprocity-qa-local-summaries-missing'
          ? 'Lipsesc rezumatele din acest profil. Folosește profilul original. Nu porni alte conversații.'
          : 'Autentificarea a reușit, dar App Check, istoricul sau datele locale nu au putut fi verificate. Nu porni conversații.';
      } else status.textContent = 'Conectarea nu a reușit. Verifică identitatea QA și dacă fereastra este activă.';
    } finally {
      for (const control of form.elements) control.disabled = false;
    }
  });
}

mount().catch(() => { status.textContent = 'Proba QA nu este disponibilă la această adresă sau fereastra a expirat.'; });
