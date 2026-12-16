import { auth, db } from '../login/firebase-config.js';
import { beforeAuthStateChanged, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { FACTS, CHOICES, ageAt, planDiscoverySave } from './discovery.model.mjs';
import { createDiscoverySession } from './discovery.session.mjs';
import { publishDiscoveryReadiness } from '../conversation-flow.runtime.mjs';

let mountedRoot = null;
let unsubscribe = null;
let abort = null;
let beforeAuthUnsubscribe = null;
let session = null;
let savedTimer = null;
const COPY = {
  ro: { loading: 'Se încarcă…', login: 'Autentifică-te pentru a salva alegerile.', choose: 'Alege un răspuns', allow: 'Include în joc', save: 'Salvează modificările', saving: 'Se salvează…', saved: '✓ Salvat', dirty: 'Modificări nesalvate', failed: 'Nu am putut salva. Alegerile tale sunt păstrate aici.', loadFailed: 'Profilul nu a putut fi încărcat. Încearcă din nou.', conflict: 'Profilul a fost modificat în altă fereastră. Reîncarcă înainte să salvezi.', reload: 'Reîncarcă', invalid: 'Verifică data nașterii și alegerile completate.', version: 'Această versiune a profilului necesită actualizarea aplicației.', dateHint: 'Data rămâne privată. În joc ar fi folosită doar vârsta.', activeCount: n => `${n} din ${FACTS.length} indicii active`, age: n => `${n} ${n === 1 ? 'an' : 'ani'}`, previewNote: 'Previzualizarea nu împărtășește răspunsul. În Reveal alegi din nou.', sampleNote: 'Exemplu vizual. Alege un indiciu activ pentru o previzualizare personalizată.', previous: 'Indiciul anterior', next: 'Indiciul următor' },
  en: { loading: 'Loading…', login: 'Sign in to save your choices.', choose: 'Choose an answer', allow: 'Include in game', save: 'Save changes', saving: 'Saving…', saved: '✓ Saved', dirty: 'Unsaved changes', failed: 'Could not save. Your choices are still here.', loadFailed: 'Could not load your profile. Please retry.', conflict: 'Your profile changed in another window. Reload before saving.', reload: 'Reload', invalid: 'Check your birth date and selected choices.', version: 'This profile version requires an app update.', dateHint: 'Your date stays private. Only age could be used in a game.', activeCount: n => `${n} of ${FACTS.length} clues enabled`, age: n => `${n} ${n === 1 ? 'year' : 'years'} old`, previewNote: 'This preview does not share your answer. You choose again in Reveal.', sampleNote: 'Visual example. Enable a clue for a personalized preview.', previous: 'Previous clue', next: 'Next clue' },
};
const FACT_DISPLAY = {
  birthDate: { icon: 'fa-cake-candles', description: ['Câți ani ai?', 'How old are you?'], question: ['Câți ani am?', 'How old am I?'] },
  music: { icon: 'fa-music', description: ['Ce muzică îți place?', 'What music are you into?'], question: ['Ce muzică îmi place?', 'What music am I into?'] },
  place: { icon: 'fa-mountain-sun', description: ['Unde te simți cel mai bine?', 'Where do you feel most at peace?'], question: ['Unde îmi place să evadez?', 'Where do I like to escape?'] },
  hobby: { icon: 'fa-camera', description: ['Ce-ți place să faci?', 'What do you love doing?'], question: ['Ce hobby îmi place?', 'What hobby do I enjoy?'] },
  weekend: { icon: 'fa-sun', description: ['Cum îți petreci weekendul?', 'How do you spend your weekends?'], question: ['Cum arată weekendul meu ideal?', 'What is my ideal weekend?'] },
  drink: { icon: 'fa-mug-hot', description: ['Ce alegi într-o pauză?', 'What is your go-to break drink?'], question: ['Ce beau într-o pauză?', 'What is my break-time drink?'] },
};
const VISUAL_ORDER = ['birthDate', 'music', 'place', 'hobby', 'weekend', 'drink'];
export function initDiscovery() {
  const root = document.querySelector('#discovery-view .discovery-page');
  if (!root || mountedRoot === root) return;
  destroyDiscovery(); abort = new AbortController(); mountedRoot = root;
  const language = window.LanguageProvider?.currentLang === 'en' ? 'en' : 'ro';
  const t = COPY[language];
  const $ = selector => root.querySelector(selector);
  let formVersion = -1;
  let previousPhase = null;
  let previewFactId = null;
  if (language === 'en') {
    const text = { '#discovery-title': 'Discover me', '#discovery-tagline': 'A few clues, a better connection.', '#discovery-preview-eyebrow': 'PREVIEW', '#discovery-preview-title': 'How it could look', '#discovery-selection-label': 'You choose what could be discovered.', '#discovery-help-label': 'How are answers used?', '#discovery-privacy-note': 'Answers do not appear on your public profile. You can withdraw permission at any time.', '#discovery-coming': 'Clues marked “Include in game” can appear in the “Guess about me” chat game. In Reveal you choose what to share again, and answers are shown only after both participants agree.' };
    for (const [selector, value] of Object.entries(text)) $(selector).textContent = value;
  }
  const langIndex = language === 'en' ? 1 : 0;
  const visualFacts = VISUAL_ORDER.map(id => FACTS.find(fact => fact.id === id));
  $('#discovery-facts').innerHTML = visualFacts.map(fact => `<div class="discovery-fact" data-fact="${fact.id}" data-enabled="false">
    <div class="discovery-fact-top"><span class="discovery-fact-icon" aria-hidden="true"><i class="fa-solid ${FACT_DISPLAY[fact.id].icon}"></i></span><div><label class="discovery-fact-heading" for="discovery-${fact.id}">${fact[language]}</label><p class="discovery-fact-description">${FACT_DISPLAY[fact.id].description[langIndex]}</p></div></div>
    <div class="discovery-fact-control">${fact.type === 'date' ? `<input id="discovery-${fact.id}" name="${fact.id}" type="date" max="${new Date().toISOString().slice(0, 10)}" aria-describedby="discovery-date-hint"><small id="discovery-date-hint">${t.dateHint}</small>` : `<span class="discovery-select"><i class="fa-solid ${FACT_DISPLAY[fact.id].icon}" aria-hidden="true"></i><select id="discovery-${fact.id}" name="${fact.id}"><option value="">${t.choose}</option>${fact.choices.map(id => `<option value="${id}">${CHOICES[id][langIndex]}</option>`).join('')}</select><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></span>`}</div>
    <label class="discovery-permission"><span>${t.allow}</span><input type="checkbox" data-permission="${fact.id}" aria-label="${t.allow}: ${fact[language]}"></label>
  </div>`).join('');
  $('#discovery-save').textContent = t.save; $('#discovery-reload').textContent = t.reload;
  $('#discovery-preview-prev').setAttribute('aria-label', t.previous);
  $('#discovery-preview-next').setAttribute('aria-label', t.next);
  function status(text) { $('#discovery-status').textContent = text; }
  function read() {
    return { answers: Object.fromEntries(FACTS.map(f => [f.id, $(`#discovery-${f.id}`).value])),
      enabledFacts: FACTS.filter(f => $(`[data-permission="${f.id}"]`).checked).map(f => f.id) };
  }
  function drawPreview(selected) {
    const current = selected.find(fact => fact.id === previewFactId) || selected[0] || null;
    previewFactId = current?.id || null;
    const sample = !current;
    const fact = current || FACTS.find(item => item.id === 'music');
    const raw = current ? $(`#discovery-${fact.id}`).value : '';
    let options;
    if (sample) {
      options = ['pop', 'rock', 'jazz', 'hiphop'].map(id => CHOICES[id][langIndex]);
    } else if (fact.type === 'date') {
      const age = ageAt(raw);
      const start = Math.min(Math.max((age ?? 0) - 1, 0), 117);
      options = Array.from({ length: 4 }, (_, index) => t.age(start + index));
    } else {
      const index = fact.choices.indexOf(raw);
      const start = Math.max(0, Math.min(index - 1, fact.choices.length - 4));
      options = fact.choices.slice(start, start + 4).map(id => CHOICES[id][langIndex]);
    }
    $('#discovery-preview-kind').textContent = sample ? (language === 'en' ? 'EXAMPLE' : 'EXEMPLU') : fact[language].toLocaleUpperCase(language);
    $('#discovery-preview-icon').className = `fa-solid ${FACT_DISPLAY[fact.id].icon}`;
    $('#discovery-preview-question').textContent = FACT_DISPLAY[fact.id].question[langIndex];
    $('#discovery-preview-note').textContent = sample ? t.sampleNote : t.previewNote;
    $('#discovery-preview-options').replaceChildren(...options.map(value => {
      const item = document.createElement('span'); item.className = 'discovery-preview-option'; item.textContent = value; return item;
    }));
    $('#discovery-preview-dots').replaceChildren(...selected.map((item, index) => {
      const button = document.createElement('button'); button.type = 'button';
      button.dataset.previewFact = item.id;
      button.setAttribute('aria-label', `${language === 'en' ? 'Preview' : 'Previzualizează'}: ${item[language]}`);
      button.setAttribute('aria-current', String(item.id === previewFactId));
      button.title = item[language];
      return button;
    }));
    $('#discovery-preview-prev').disabled = selected.length < 2;
    $('#discovery-preview-next').disabled = selected.length < 2;
  }
  function preview() {
    const selected = [];
    for (const fact of visualFacts) {
      const input = $(`[data-permission="${fact.id}"]`);
      const value = $(`#discovery-${fact.id}`).value;
      input.disabled = !value || (fact.type === 'date' && ageAt(value) === null);
      if (input.disabled) input.checked = false;
      $(`.discovery-fact[data-fact="${fact.id}"]`).dataset.enabled = String(input.checked);
      if (input.checked) selected.push(fact);
    }
    $('#discovery-count').textContent = t.activeCount(selected.length);
    $('#discovery-progress').replaceChildren(...FACTS.map((_, index) => {
      const segment = document.createElement('span');
      segment.classList.toggle('is-active', index < selected.length);
      return segment;
    }));
    $('#discovery-preview-list').replaceChildren(...selected.map(fact => {
      const item = document.createElement('li'); item.textContent = `✓ ${fact[language]}`; return item;
    }));
    const age = ageAt($('#discovery-birthDate').value);
    $('#discovery-date-hint').textContent = age === null ? t.dateHint : `${t.age(age)} · ${t.dateHint}`;
    drawPreview(selected);
  }
  function movePreview(step) {
    const selected = visualFacts.filter(fact => $(`[data-permission="${fact.id}"]`).checked);
    if (selected.length < 2) return;
    const currentIndex = selected.findIndex(fact => fact.id === previewFactId);
    previewFactId = selected[(currentIndex + step + selected.length) % selected.length].id;
    drawPreview(selected);
  }
  function fill(data = {}) {
    for (const fact of FACTS) {
      $(`#discovery-${fact.id}`).value = data.answers?.[fact.id] || '';
      $(`[data-permission="${fact.id}"]`).checked = data.enabledFacts?.includes(fact.id) || false;
    }
    preview();
  }
  // The visual example remains available even while a private account load is pending.
  preview();
  session = createDiscoverySession({
    store: {
      async load(owner) { return (await getDocFromServer(doc(db, 'users', owner, 'private', 'discovery'))).data(); },
      async save(owner, draft, expected, isCurrent) {
        const ref = doc(db, 'users', owner, 'private', 'discovery');
        return runTransaction(db, async transaction => {
          if (!isCurrent() || auth.currentUser?.uid !== owner) throw new Error('account-changed');
          const current = await transaction.get(ref);
          // Auth may change while the network read is pending, or between transaction retries.
          if (!isCurrent() || auth.currentUser?.uid !== owner) throw new Error('account-changed');
          const next = planDiscoverySave(current.data(), draft, expected);
          transaction.set(ref, { ...next, updatedAt: serverTimestamp() }); return next;
        });
      },
    },
    onChange(state) {
      if (mountedRoot !== root) return;
      if (formVersion !== state.formVersion) { formVersion = state.formVersion; fill(state.profile); }
      clearTimeout(savedTimer);
      const justSaved = state.phase === 'saved' && ['saving', 'save-delayed'].includes(previousPhase);
      const messages = { 'signed-out': t.login, loading: t.loading, ready: '', saved: '',
        dirty: t.dirty, saving: t.saving, 'save-error': t.failed, 'load-error': t.loadFailed,
        conflict: t.conflict, invalid: t.invalid, unsupported: t.version,
        'save-delayed': language === 'en' ? 'Saving is taking longer. Waiting for confirmation…' : 'Salvarea durează mai mult. Așteptăm confirmarea…' };
      status(messages[state.phase]);
      $('#discovery-save').textContent = justSaved ? t.saved : ['saving', 'save-delayed'].includes(state.phase) ? t.saving : t.save;
      if (justSaved) savedTimer = setTimeout(() => { $('#discovery-save').textContent = t.save; }, 2200);
      if (['saved', 'ready'].includes(state.phase)) publishDiscoveryReadiness(state.uid, state.profile.enabledFacts.length);
      else if (['signed-out', 'load-error'].includes(state.phase)) publishDiscoveryReadiness(null);
      previousPhase = state.phase;
      const editable = ['ready', 'saved', 'dirty', 'save-error', 'invalid', 'conflict'].includes(state.phase);
      $('#discovery-fields').disabled = !editable;
      $('#discovery-save').disabled = !editable || state.phase === 'conflict';
      $('#discovery-reload').hidden = !['load-error', 'conflict'].includes(state.phase);
    },
  });
  // An auth callback already queued before unsubscribe must target this mount,
  // never the replacement session mounted by a later route/account change.
  const mountedSession = session;
  $('#discovery-form').addEventListener('input', () => { preview(); mountedSession.markDirty(); }, { signal: abort.signal });
  $('#discovery-form').addEventListener('submit', event => { event.preventDefault(); void mountedSession.save(read()); }, { signal: abort.signal });
  $('#discovery-reload').addEventListener('click', () => { void mountedSession.reload(); }, { signal: abort.signal });
  $('#discovery-preview-prev').addEventListener('click', () => movePreview(-1), { signal: abort.signal });
  $('#discovery-preview-next').addEventListener('click', () => movePreview(1), { signal: abort.signal });
  $('#discovery-preview-dots').addEventListener('click', event => {
    const button = event.target.closest('button[data-preview-fact]');
    if (!button) return;
    previewFactId = button.dataset.previewFact;
    drawPreview(visualFacts.filter(fact => $(`[data-permission="${fact.id}"]`).checked));
  }, { signal: abort.signal });
  beforeAuthUnsubscribe = beforeAuthStateChanged(auth, next => {
    if (next?.uid !== mountedSession.getState().uid) void mountedSession.setOwner(null);
  });
  unsubscribe = onAuthStateChanged(auth, user => { void mountedSession.setOwner(user?.uid || null); });
}
window.initDiscovery = initDiscovery;

export function destroyDiscovery() {
  clearTimeout(savedTimer); savedTimer = null;
  mountedRoot = null;
  unsubscribe?.(); beforeAuthUnsubscribe?.(); abort?.abort(); session?.destroy();
  unsubscribe = null; beforeAuthUnsubscribe = null; abort = null; session = null; mountedRoot = null;
}
window.destroyDiscovery = destroyDiscovery;
