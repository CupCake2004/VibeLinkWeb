import { FACTS, CHOICES } from '../discovery/discovery.model.mjs';

const facts = new Map(FACTS.map(fact => [fact.id, fact]));
const text = {
  ro: {
    opening: 'Se încarcă alegerile tale…', unavailable: 'Reveal nu a putut fi confirmat. Nu afișăm informații neconfirmate.',
    retry: 'Verifică din nou', intro: 'Alege ce vrei să împărtășești în această conversație. Partenerul nu vede nimic până nu confirmați amândoi.',
    empty: 'Nu ai indicii permise. În pagina Descoperă-mă, salvează și permite cel puțin un indiciu, apoi revino aici.',
    fieldset: 'Ce vrei să împărtășești?', consent: 'Confirm că vreau să împărtășesc selecția',
    ownConfirmed: 'Ce ai ales să împărtășești',
    waiting: 'Ai confirmat. Așteptăm acordul partenerului.', shared: 'Ce a ales partenerul să împărtășească',
    withdraw: 'Retrage acordul', date: age => `${age} ${age === 1 ? 'an' : 'ani'}`,
    failed: 'Acțiunea nu a fost confirmată. Verifică starea înainte de a continua.',
    connect: 'Conectează-te', connectSent: 'Cerere de conectare trimisă. Apare la partener în Profil.',
    connected: 'Sunteți conectați. Vă găsiți în Profil › Conexiuni.', connectFailed: 'Conectarea nu a reușit. Încearcă din nou.',
    identity: 'Cine sunt (nume și username)', identityNote: 'Dacă bifezi „Cine sunt”, partenerul îți va vedea numele și username-ul. Poți căuta apoi persoana în aplicație.',
  },
  en: {
    opening: 'Loading your choices…', unavailable: 'Reveal could not be verified. Unconfirmed details are not shown.',
    retry: 'Check again', intro: 'Choose what you want to share in this conversation. Your partner sees nothing until you both confirm.',
    empty: 'You haven’t enabled any clues. In Discover Me, save and enable at least one clue, then return here.',
    fieldset: 'What would you like to share?', consent: 'I agree to share my selected clues',
    ownConfirmed: 'What you chose to share',
    waiting: 'You confirmed. Waiting for your partner’s consent.', shared: 'What your partner chose to share',
    withdraw: 'Withdraw consent', date: age => `${age} ${age === 1 ? 'year' : 'years'} old`,
    failed: 'The action was not confirmed. Check the status before continuing.',
    connect: 'Connect', connectSent: 'Connection request sent. Your partner sees it in Profile.',
    connected: 'You are connected. Find each other in Profile › Connections.', connectFailed: 'Could not connect. Try again.',
    identity: 'Who I am (name and username)', identityNote: 'If you tick “Who I am”, your partner will see your name and username, so you can find each other in the app.',
  },
};

function safeFacts(entries) {
  if (!Array.isArray(entries)) return [];
  const found = new Map();
  for (const entry of entries) {
    if (entry?.id === 'identity' && !found.has('identity')) {
      const name = typeof entry.displayName === 'string' && entry.displayName.length <= 80 ? entry.displayName : null;
      const username = typeof entry.username === 'string' && /^[\p{L}\p{N}._-]{2,39}$/u.test(entry.username) ? entry.username : null;
      if (name || username) found.set('identity', { id: 'identity', displayName: name, username });
      continue;
    }
    const fact = facts.get(entry?.id);
    if (!fact || found.has(fact.id)) continue;
    if (fact.type === 'date') {
      if (Number.isInteger(entry.ageYears) && entry.ageYears >= 0 && entry.ageYears <= 120)
        found.set(fact.id, { id: fact.id, ageYears: entry.ageYears });
    } else if (fact.choices.includes(entry.choiceId)) found.set(fact.id, { id: fact.id, choiceId: entry.choiceId });
  }
  return [...found.values()];
}

export function createDiscoveryRevealPanel(doc, { request, isCurrent, language }) {
  const element = doc.createElement('div'); element.className = 'anonymous-discovery-reveal';
  let open = false, epoch = 0, pendingRead = null, pendingMutation = false;
  let snapshot = null, error = null, previousRender = '', connection = null, connecting = false;
  const draft = new Set();
  const t = () => text[language()];
  const live = (generation = epoch) => open && generation === epoch && isCurrent();
  function node(tag, value = '', className = '') {
    const item = doc.createElement(tag); item.className = className; item.textContent = value; return item;
  }
  function button(label, action, disabled = false) {
    const item = node('button', label); item.type = 'button'; item.onclick = action; item.disabled = disabled; return item;
  }
  function factText(item) {
    if (item.id === 'identity')
      return `${t().identity}: ${[item.displayName, item.username && '@' + item.username].filter(Boolean).join(' · ')}`;
    const fact = facts.get(item.id), lang = language();
    const value = fact.type === 'date' ? t().date(item.ageYears) : CHOICES[item.choiceId][lang === 'en' ? 1 : 0];
    return `${fact[lang]}: ${value}`;
  }
  function factList(items) {
    const list = node('ul', '', 'anonymous-discovery-shared');
    for (const fact of items) list.append(node('li', factText(fact)));
    return list;
  }
  function render() {
    const key = JSON.stringify([language(), snapshot, error, pendingMutation, connection, connecting]);
    if (key === previousRender) return;
    previousRender = key; element.replaceChildren();
    if (!snapshot) {
      const notice = node('p', error ? t()[error] : t().opening);
      notice.setAttribute('role', 'status'); element.append(notice);
      if (error) element.append(button(t().retry, () => { void refresh(); }));
      return;
    }
    if (!snapshot.options.length) { element.append(node('p', t().empty)); return; }
    if (!snapshot.confirmed) {
      element.append(node('p', t().intro));
      const group = node('fieldset'); group.disabled = pendingMutation;
      group.append(node('legend', t().fieldset));
      const consent = button(t().consent, () => { void mutate('revealConsent'); }, !draft.size || pendingMutation);
      for (const fact of snapshot.options) {
        const option = node('label', '', 'anonymous-discovery-option'), control = node('input');
        control.type = 'checkbox'; control.checked = draft.has(fact.id);
        control.onchange = () => {
          if (control.checked) draft.add(fact.id); else draft.delete(fact.id);
          consent.disabled = !draft.size || pendingMutation;
        };
        option.append(control, node('span', factText(fact))); group.append(option);
      }
      element.append(group);
      if (snapshot.options.some(option => option.id === 'identity')) element.append(node('p', t().identityNote, 'anonymous-discovery-note'));
      element.append(consent);
      return;
    }
    const chosen = snapshot.options.filter(item => snapshot.selectedIds.includes(item.id));
    const ownList = factList(chosen); ownList.className = 'anonymous-discovery-own';
    element.append(node('p', t().ownConfirmed), ownList);
    const status = node('p', snapshot.shared.length ? t().shared : t().waiting);
    status.setAttribute('role', 'status'); element.append(status);
    if (snapshot.shared.length) element.append(factList(snapshot.shared));
    // Both revealed who they are: offer a real connection (sent by the server).
    if (snapshot.selectedIds.includes('identity') && snapshot.shared.some(item => item.id === 'identity')) {
      if (connection === 'outgoing' || connection === 'connected') {
        const note = node('p', t()[connection === 'connected' ? 'connected' : 'connectSent'], 'anonymous-discovery-note');
        note.setAttribute('role', 'status'); element.append(note);
      } else {
        if (connection === 'failed') element.append(node('p', t().connectFailed, 'anonymous-discovery-note'));
        element.append(button(t().connect, () => { void connect(); }, connecting || pendingMutation));
      }
    }
    element.append(button(t().withdraw, () => { void mutate('revealWithdraw'); }, pendingMutation));
  }
  async function refresh() {
    if (!live() || pendingRead !== null || pendingMutation || doc.hidden) return;
    const generation = epoch, read = Symbol(); pendingRead = read;
    try {
      const reply = (await request({ action: 'revealState' }))?.discovery;
      if (!live(generation) || pendingRead !== read) return;
      if (!Number.isSafeInteger(reply?.revision) || reply.revision < 0 || !Array.isArray(reply.options)) throw Error('reveal-state-unavailable');
      const options = safeFacts(reply.options), confirmed = reply.confirmed === true;
      if (snapshot?.profileStamp !== reply.profileStamp) draft.clear();
      else for (const id of draft) if (!options.some(option => option.id === id)) draft.delete(id);
      snapshot = { revision: reply.revision, profileStamp: reply.profileStamp, options, confirmed,
        selectedIds: Array.isArray(reply.selectedIds) ? reply.selectedIds : [], shared: confirmed ? safeFacts(reply.shared) : [] };
      error = null;
    } catch { if (live(generation) && pendingRead === read) { snapshot = null; error = 'unavailable'; } }
    finally { if (pendingRead === read) { pendingRead = null; if (live(generation)) render(); } }
  }
  async function connect() {
    if (!live() || connecting) return;
    const generation = epoch; connecting = true; render();
    try {
      const reply = await request({ action: 'revealConnect' });
      if (live(generation)) connection = ['outgoing', 'connected'].includes(reply?.connection) ? reply.connection : 'failed';
    } catch { if (live(generation)) connection = 'failed'; }
    finally { if (live(generation)) { connecting = false; render(); } }
  }
  async function mutate(action) {
    if (!live() || pendingMutation || !snapshot) return;
    const granting = action === 'revealConsent';
    if (granting && (snapshot.confirmed || !draft.size || !snapshot.profileStamp) || !granting && !snapshot.confirmed) return;
    const body = { action, revision: snapshot.revision,
      ...(granting ? { profileStamp: snapshot.profileStamp, factIds: [...draft] } : {}) };
    const generation = ++epoch;
    pendingRead = null; pendingMutation = true; error = null;
    snapshot = { ...snapshot, shared: [] }; render();
    try { await request(body); }
    catch { if (live(generation)) error = 'failed'; }
    finally {
      if (live(generation)) {
        pendingMutation = false; snapshot = null; draft.clear(); render();
        // A failed mutation is never retried automatically. Only refresh the
        // read projection after a confirmed write.
        if (!error) void refresh();
      }
    }
  }
  return {
    element, refresh,
    open() { if (open || !isCurrent()) return; open = true; render(); void refresh(); },
    close() {
      epoch++; open = false; pendingRead = null; pendingMutation = false;
      snapshot = null; draft.clear(); error = null; previousRender = ''; connection = null; connecting = false; element.replaceChildren();
    },
  };
}
