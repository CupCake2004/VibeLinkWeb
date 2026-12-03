import { directQaOwner, DIRECT_QA_UIDS } from '../analysis/direct-base/pilot/gate.mjs';
import { onlineQaRequested, readOnlineQaWindow } from './analytics.account-window.mjs';
export { onlineQaRequested, readOnlineQaWindow };

async function boot() {
  const status = document.querySelector('#read-qa-status');
  const heading = document.querySelector('#read-qa-heading');
  const defaultHeading = heading.textContent;
  if (!onlineQaRequested(location)) {
    status.textContent = 'Proba este disponibilă numai local, fără opțiuni de replay sau inferență.';
    return;
  }
  const [config, authSdk, functionsSdk, storage, presentation] = await Promise.all([
    import('../login/firebase-config.js'),
    import('https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js'),
    import('../crypto/local-conversation-store.mjs'),
    import('../analysis/direct-base/main-app/analytics.mjs'),
    import('../themes/language_manager.script.js'),
  ]);
  const { auth, app } = config;
  const fetchPage = functionsSdk.httpsCallable(functionsSdk.getFunctions(app, 'us-central1'),
    'getConversationAnalysisPageV2', { timeout: 12000 });
  const html = await fetch(new URL('./analytics.html', import.meta.url));
  if (!html.ok) throw new Error('analytics-markup-unavailable');
  const markup = new DOMParser().parseFromString(await html.text(), 'text/html');
  const root = document.importNode(markup.querySelector('#conversation-analytics'), true);
  root.querySelector('.analytics-links').hidden = true;
  const host = document.querySelector('#read-qa-host');
  const proof = document.querySelector('#read-qa-proof');
  const rooms = proof.querySelector('ol');
  let epoch = 0, render;

  function clear() {
    epoch++; render?.(); render = null;
    host.replaceChildren(); rooms.replaceChildren(); proof.hidden = true;
    heading.textContent = defaultHeading;
    status.removeAttribute('data-account');
  }
  authSdk.beforeAuthStateChanged(auth, next => {
    if (next?.uid !== auth.currentUser?.uid) clear();
  });
  authSdk.onAuthStateChanged(auth, user => {
    clear();
    const owner = user?.uid, stamp = epoch;
    if (!directQaOwner(owner)) {
      status.textContent = owner ? 'Sesiunea deschisă nu este a unui cont QA aprobat.' : 'Nu există o sesiune QA autentificată în acest profil.';
      return;
    }
    const account = DIRECT_QA_UIDS.indexOf(owner) + 1;
    status.dataset.account = String(account);
    heading.textContent = `QA local · cont P${account} · numai citire`;
    status.textContent = 'Se citesc recepțiile contului QA…';
    host.append(root);
    const isCurrent = () => stamp === epoch && auth.currentUser?.uid === owner;
    let request = 0;
    render = presentation.mountMainDirectAnalytics(root, {
      async analysisWindow() {
        const cycle = ++request;
        const current = () => isCurrent() && cycle === request;
        try {
          const result = await readOnlineQaWindow({ owner, isCurrent: current,
            fetchPage: async payload => (await fetchPage(payload)).data,
            openStore: storage.openLocalConversationStore });
          if (!current()) return null;
          status.textContent = `Cloud: ${result.receipts} recepții proprii, ${result.eligible} eligibile. Rezumate locale din selecție: ${result.localSummaries}/${result.roomIds.length}.`;
          rooms.replaceChildren(...result.roomIds.map(id => {
            const li = document.createElement('li'); li.textContent = id; return li;
          }));
          proof.hidden = false;
          return result.view;
        } catch (error) {
          if (current()) {
            rooms.replaceChildren(); proof.hidden = true;
            const safe = value => typeof value === 'string' && /^[a-z][a-z0-9/-]{1,90}$/.test(value) ? value : null;
            const code = safe(error?.code) ?? safe(error?.message) ?? 'citire-indisponibila';
            const reason = safe(error?.details?.reason);
            status.textContent = `Citire cloud indisponibilă: ${code}${reason ? ` · ${reason}` : ''}.`;
          }
          throw error;
        }
      },
    }, { onlineQa: true });
  });
}

if (typeof document !== 'undefined') boot().catch(() => {
  document.querySelector('#read-qa-status').textContent = 'Interfața Analytics QA nu a putut fi inițializată.';
});
