import {auth, app} from '../../../login/firebase-config.js';
import {beforeAuthStateChanged, onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import {getFunctions, httpsCallable} from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
import {openLocalConversationStore} from '../../../crypto/local-conversation-store.mjs';
import {directPilotRequested, directQaOwner} from './gate.mjs';
import {watchPilotDelivery} from './delivery.mjs';
import ro from './delivery-copy.ro.mjs';
import en from './delivery-copy.en.mjs';

export function mountPilotDeliveryView(root, routeActive) {
  if (!directPilotRequested() || !root || !routeActive()) return () => {};
  const lp = window.LanguageProvider;
  for (const [lang, copy] of Object.entries({ro, en})) {
    Object.assign(lp.translations[lang], Object.fromEntries(Object.entries(copy).map(([k, v]) => ['pilot_delivery_'+k,v])));
  }
  const note = document.createElement('p');
  note.role = 'status'; note.hidden = true;
  root.append(note);
  const status = httpsCallable(getFunctions(app, 'us-central1'), 'postanalyseDirectQaPilot', {timeout: 15_000});
  let disposed = false, generation = 0, stopWatch, opened;
  const stop = () => { ++generation; stopWatch?.(); stopWatch = null; opened?.close(); opened = null; note.hidden = true; note.textContent = ''; };
  const before = beforeAuthStateChanged(auth, next => { if (next?.uid !== auth.currentUser?.uid) stop(); });
  const after = onAuthStateChanged(auth, async user => {
    stop();
    const uid = user?.uid, token = generation;
    const current = () => !disposed && token === generation && auth.currentUser?.uid === uid && routeActive();
    if (!directQaOwner(uid) || !current()) return;
    const show = key => {
      if (!current()) return;
      note.hidden = key === 'local' || key === 'no-snapshot';
      note.textContent = note.hidden ? '' : lp.getText('pilot_delivery_'+key);
    };
    try {
      const store = await openLocalConversationStore(uid);
      if (!current()) { store.close(); return; }
      opened = store;
      stopWatch = watchPilotDelivery({uid, store: store.directApp, isCurrent: current, onState: show,
        readStatus: async roomId => {
          if (!current()) throw Error('pilot-account-changed');
          return (await status({action: 'status', roomId})).data;
        },
        onSaved: () => window.dispatchEvent(new CustomEvent('vibelink:direct-pilot-result', {detail: {uid}})),
      });
    } catch { show('unavailable'); }
  });
  return () => { disposed = true; stop(); before(); after(); note.remove(); };
}
