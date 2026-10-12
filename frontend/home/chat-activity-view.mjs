import { observeConversationDynamics } from './conversation-dynamics.mjs';

const ACTIVITY_GROUPS = new Set(['questions', 'mini', 'challenges', 'mystery', 'choices', 'quick']);

export function bindChatActivityView({ onPack, onSurprise, onAction } = {}) {
  const root = document.getElementById('local-chat-view');
  if (!root) return;
  const buttons = [...root.querySelectorAll('[data-chat-category]')];
  const rows = [...root.querySelectorAll('.chat-activity-row')];
  const title = root.querySelector('#chat-activity-list-title');
  const subtitle = root.querySelector('#chat-activity-list-subtitle');
  const nextPage = root.querySelector('#chat-activity-next-page');
  const pageCount = root.querySelector('#chat-activity-page-count');
  let selectedCategory = 'mini';
  let page = 0;

  const renderPage = () => {
    const available = rows.filter(row => row.dataset.chatGroup?.split(',').includes(selectedCategory));
    const pageTotal = Math.ceil(available.length / 4);
    const first = page === 0 ? 0 : Math.min(page * 4, available.length - 4);
    rows.forEach(row => { row.hidden = !available.slice(first, first + 4).includes(row); });
    if (nextPage) {
      nextPage.hidden = pageTotal <= 1;
      nextPage.setAttribute('aria-label', window.LanguageProvider?.currentLang === 'en' ? 'More activities' : 'Mai multe activități');
    }
    if (pageCount) pageCount.textContent = pageTotal > 1 ? `${page + 1}/${pageTotal}` : '';
  };

  const select = category => {
    if (!ACTIVITY_GROUPS.has(category)) return;
    selectedCategory = category;
    page = 0;
    buttons.forEach(button => {
      const active = button.dataset.chatCategory === category;
      button.classList.toggle('is-selected', active);
      button.setAttribute('aria-pressed', String(active));
      if (active && title) title.textContent = button.querySelector('span')?.textContent || '';
    });
    renderPage();
    if (subtitle) subtitle.textContent = category === 'mystery'
      ? (window.LanguageProvider?.currentLang === 'en' ? 'A surprise from the question library' : 'O surpriză din biblioteca de întrebări')
      : (window.LanguageProvider?.currentLang === 'en' ? 'Choose an activity' : 'Alegeți o activitate');
  };
  buttons.forEach(button => { button.onclick = () => select(button.dataset.chatCategory); });
  if (nextPage) nextPage.onclick = () => {
    const total = rows.filter(row => row.dataset.chatGroup?.split(',').includes(selectedCategory)).length;
    page = (page + 1) % Math.max(1, Math.ceil(total / 4));
    renderPage();
  };
  rows.forEach(row => {
    row.onclick = () => {
      if (row.dataset.chatPack) onPack?.(row.dataset.chatPack);
      else if (row.hasAttribute('data-chat-surprise')) onSurprise?.();
      else if (row.dataset.chatAction) onAction?.(row.dataset.chatAction);
    };
  });
  select('mini');
  return select;
}

export function renderChatDynamics(messages = []) {
  const meter = document.getElementById('chat-interaction-track');
  const fill = document.getElementById('chat-interaction-fill');
  const state = document.getElementById('interaction-state');
  if (!meter || !fill || !state) return null;
  const result = observeConversationDynamics(messages);
  const en = window.LanguageProvider?.currentLang === 'en';
  const names = en
    ? { insufficient: 'Not enough data', forming: 'Early signals', developing: 'Developing picture' }
    : { insufficient: 'Date insuficiente', forming: 'Primele semnale', developing: 'În formare' };
  if (result.value === null) meter.removeAttribute('aria-valuenow');
  else meter.setAttribute('aria-valuenow', String(result.value));
  meter.title = en
    ? `Exploratory structure index, version ${result.version}. ${result.evidence.recentTurns} recent turns; not compatibility or a validated quality score.`
    : `Indice structural exploratoriu, versiunea ${result.version}. ${result.evidence.recentTurns} ture recente; nu măsoară compatibilitatea sau calitatea oamenilor.`;
  meter.dataset.stage = result.status;
  fill.style.width = `${result.value ?? 0}%`;
  state.textContent = names[result.status];
  meter.setAttribute('aria-valuetext', result.value === null ? names.insufficient
    : `${result.value} / 100 — ${en ? 'exploratory structural signal, not compatibility' : 'semnal structural exploratoriu, nu compatibilitate'}`);
  const labels = en
    ? { balance: 'Participation', continuity: 'Literal continuity', followUp: 'Question follow-up' }
    : { balance: 'Participare', continuity: 'Continuitate literală', followUp: 'Întrebări continuate' };
  for (const [key, value] of Object.entries(result.indicators)) {
    const bar = document.querySelector(`[data-dynamics-indicator="${key}"]`);
    if (!bar) continue;
    bar.querySelector('label').textContent = labels[key];
    bar.querySelector('i').style.width = `${value ?? 0}%`;
    bar.querySelector('output').textContent = value === null ? '—' : `${value}%`;
  }
  const description = document.getElementById('dynamic-score-container');
  if (description) description.textContent = result.value === null
    ? (en ? 'More replies from both people are needed. No score from message count.' : 'Sunt necesare mai multe replici de la amândoi. Numărul mesajelor nu este un scor.')
    : (en ? 'Exploratory signals from recent turns, literal topic links and follow-ups—not interpersonal compatibility.'
      : 'Semnale exploratorii din ture recente, legături tematice explicite și continuări; nu compatibilitate.');
  return result;
}
