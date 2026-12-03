import { createAccountAnalysisSession } from './session.mjs';
import { loadFactualOverview } from './analytics/analytics.factual.mjs';
import { CENTERS } from './analytics/analytics.model.mjs';
import { projectAccountAnalysis } from './analysis/indicators/structural-window.mjs';
import { mountIndicators } from './analysis/indicators/presentation.mjs';
import { mountIndicatorSynapse } from './analysis/indicators/synapse.mjs';
import { DEMONSTRATED_CODES } from './analysis/indicators/demonstrated-observations-v1.mjs';
import { composeFinalReflection } from './analysis/indicators/final-reflection.mjs';
import { REQUIRED_CONVERSATIONS } from './analysis/indicators/window.mjs';
import { openReleaseSummaryReader } from './summary-reader.mjs';

const COPY = {
  ro: { subtitle: 'Analiza conversațiilor tale', progress: 'conversații eligibile încheiate',
    waiting: 'Analiza se deschide la 3/3.', loading: 'Se verifică progresul contului…', refresh: 'Reîncarcă progresul',
    error: 'Progresul nu este disponibil. Poți reîncerca.', title: 'Analiza celor trei conversații',
    scope: 'Rezultatele provin din rezumatele locale ale primelor trei conversații eligibile. Ritmul apare doar dacă intervalele comparabile sunt disponibile.',
    heading: 'Observațiile tale', note: 'Observații demonstrate de reguli pe cele trei conversații. Nu se acordă scoruri semantice.',
    room: 'Conversația', none: 'Analizat, fără observații.', unavailable: 'Date indisponibile pe acest dispozitiv.',
    partial: 'Date indisponibile pentru una sau mai multe conversații.', centerNone: 'Nu avem nicio observație demonstrată pentru această direcție.' },
  en: { subtitle: 'Your conversation analysis', progress: 'eligible completed conversations',
    waiting: 'Analysis unlocks at 3/3.', loading: 'Checking account progress…', refresh: 'Reload progress',
    error: 'Account progress is unavailable. You can retry.', title: 'Analysis across three conversations',
    scope: 'Results use local summaries of the first three eligible conversations. Rhythm appears only when comparable intervals are available.',
    heading: 'Your observations', note: 'Rule-verified observations across the three conversations. No semantic scores are assigned.',
    room: 'Conversation', none: 'Analyzed, no observations.', unavailable: 'Data is unavailable on this device.',
    partial: 'Data is unavailable for one or more conversations.', centerNone: 'No verified observation for this direction.' },
};

async function readWindow({ owner, isCurrent, fetchPage }) {
  const current = () => isCurrent();
  const check = () => { if (!current()) throw new Error('analytics-owner-changed'); };
  check();
  const progress = await loadFactualOverview((cursor, generation) => {
    check(); return fetchPage({ cursor, generation });
  });
  check();
  let facts = [];
  if (progress.roomIds.length === REQUIRED_CONVERSATIONS) {
    let store;
    try {
      store = await openReleaseSummaryReader(owner, current);
      check();
      facts = (await Promise.all(progress.roomIds.map(id => store.getFacts(id).catch(() => null)))).filter(Boolean);
    } catch { /* Missing local material never reduces server progress. */ }
    finally { store?.close(); }
  }
  check();
  const view = projectAccountAnalysis(progress, facts, { includeRhythm: true, demonstratedOwner: owner });
  return { view };
}

export function mountRelease({ root, uid, currentUid, call, release }) {
  const stop = new AbortController(), signal = stop.signal;
  const doc = root.ownerDocument, find = id => root.querySelector('#' + id);
  const lang = window.LanguageProvider?.currentLang === 'en' ? 'en' : 'ro', copy = COPY[lang];
  const add = (parent, tag, text, id) => {
    const node = doc.createElement(tag); if (text) node.textContent = text;
    if (id) node.id = id; parent.append(node); return node;
  };
  root.dataset.analyticsV1Release = '';
  find('analytics-subtitle').textContent = copy.subtitle;
  root.querySelectorAll('.analytics-coverage,#analytics-data-status').forEach(node => { node.hidden = true; });
  const progress = add(root, 'p', copy.loading, 'direct-analysis-progress'); progress.setAttribute('role', 'status');
  const summary = add(root, 'section', null, 'direct-demonstrated-summary');
  root.querySelector('.analytics-header').after(progress, summary);
  summary.hidden = true; summary.setAttribute('aria-labelledby', 'direct-demonstrated-title');
  const refresh = add(root, 'button', copy.refresh, 'account-analysis-refresh'); refresh.type = 'button';
  const details = add(root, 'section', null, 'direct-analysis-window'); details.hidden = true;
  add(details, 'h2', copy.title); add(details, 'p', copy.scope);
  const cards = add(details, 'div', null, 'direct-analysis-cards'); cards.className = 'direct-analysis-cards';
  const reflection = add(details, 'section', null, 'analysis-final-reflection');
  let rooms = null;
  const centerText = center => {
    const entries = rooms.flatMap(room => room.codes.map(code => DEMONSTRATED_CODES[code])
      .filter(item => item.center === center).map(item => item[lang]));
    if (entries.length) return [...new Set(entries)].join(' ');
    if (rooms.every(room => room.status === 'unavailable')) return copy.unavailable;
    if (rooms.some(room => room.status === 'unavailable')) return copy.partial;
    return copy.centerNone;
  };
  const isSemantic = id => id !== 'reciprocity' && id !== 'rhythm';
  const synapse = mountIndicatorSynapse(find('analytics-neural-scene'), {
    labels: find('analytics-center-labels'), controls: { in: find('analytics-zoom-in'), out: find('analytics-zoom-out'),
      reset: find('analytics-reset'), motion: find('analytics-motion'), next: find('analytics-next') },
    detail(node) {
      find('analytics-center-title').textContent = node.name;
      find('analytics-center-status').textContent = node.label ?? (node.status === 'locked' ? copy.waiting :
        node.status === 'not-validated' ? node.description : '');
      find('analytics-center-description').textContent = CENTERS.find(c => c.id === node.id)?.[lang + 'Detail'] ?? '';
      find('analytics-center-note').textContent = rooms && isSemantic(node.id) ? centerText(node.id) : node.description ?? '';
    },
  });
  function render(phase, view) {
    progress.dataset.phase = phase;
    refresh.disabled = phase !== 'ready' && phase !== 'error';
    if (view) {
      progress.dataset.completed = String(view.completed);
      progress.textContent = `${view.completed}/${view.required} ${copy.progress}${view.unlocked ? '' : ` · ${copy.waiting}`}`;
    } else {
      delete progress.dataset.completed;
      progress.textContent = phase === 'loading' ? copy.loading : copy.error;
    }
    details.hidden = !view?.unlocked;
    rooms = view?.unlocked ? view.demonstrated : null;
    summary.replaceChildren(); summary.hidden = !rooms;
    if (rooms) {
      add(summary, 'h2', copy.heading, 'direct-demonstrated-title'); add(summary, 'p', copy.note);
      const grid = add(summary, 'div'); grid.className = 'demonstrated-room-grid';
      for (const room of rooms) {
        const article = add(grid, 'article'); article.dataset.roomState = room.status;
        add(article, 'h3', `${copy.room} ${room.number}`);
        if (room.status === 'observed') {
          const list = add(article, 'ul'); for (const code of room.codes) add(list, 'li', DEMONSTRATED_CODES[code][lang]);
        } else add(article, 'p', room.status === 'none' ? copy.none : copy.unavailable);
      }
    }
    if (view?.result) mountIndicators(cards, view.result, { lang }); else cards.replaceChildren();
    if (rooms) for (const card of cards.querySelectorAll('[data-center]')) {
      if (isSemantic(card.dataset.center)) add(card, 'p', centerText(card.dataset.center)).className = 'analysis-observation-note';
    }
    reflection.replaceChildren();
    const text = composeFinalReflection(view, lang);
    reflection.hidden = !text;
    if (text) {
      add(reflection, 'h2', text.heading, 'analysis-final-reflection-title');
      reflection.setAttribute('aria-labelledby', 'analysis-final-reflection-title');
      for (const entry of text.entries) {
        const row = add(reflection, 'p');
        row.dataset.center = entry.id; row.dataset.status = entry.status;
        add(row, 'strong', entry.name + ': '); add(row, 'span', entry.text);
      }
      if (text.notValidated) add(reflection, 'p', text.notValidated).dataset.status = 'not-validated';
      for (const room of text.rooms) {
        const row = add(reflection, 'p'); row.dataset.roomState = room.status;
        add(row, 'strong', text.roomLabel + ' ' + room.number + ': '); add(row, 'span', room.observations.join(' '));
      }
    }
    synapse.setResult(view?.result ?? null, lang);
  }
  const styles = doc.createElement('link'); styles.rel = 'stylesheet'; styles.href = new URL('./release.css', import.meta.url).href;
  doc.head.append(styles);
  const session = createAccountAnalysisSession({ getCurrentOwner: currentUid,
    ownerAllowed: owner => owner === uid && owner === currentUid(), readWindow,
    fetchPage: async payload => (await call(payload)).data,
    checkPilotAccess: async () => (await call({ mode: 'access' })).data,
    onChange({ phase, result }) {
      render(phase, result?.view);
      if (phase === 'denied' || phase === 'signed-out') queueMicrotask(release);
    },
  });
  refresh.addEventListener('click', session.refresh, { signal });
  window.addEventListener('focus', session.recheckAccess, { signal });
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible') void session.recheckAccess();
  }, { signal });
  render('loading'); void session.setOwner(uid);
  return () => { stop.abort(); session.destroy(); synapse.destroy(); styles.remove(); };
}
