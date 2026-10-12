const GROUPS = [
  ['Smileys & Emotion', '😀', 'Emoții', 'Smileys'],
  ['People & Body', '👋', 'Persoane', 'People'],
  ['Animals & Nature', '🌿', 'Natură', 'Nature'],
  ['Food & Drink', '🍓', 'Mâncare', 'Food'],
  ['Travel & Places', '🌍', 'Locuri', 'Travel'],
  ['Activities', '⚽', 'Activități', 'Activities'],
  ['Objects', '💡', 'Obiecte', 'Objects'],
  ['Symbols', '❤️', 'Simboluri', 'Symbols'],
  ['Flags', '🏳️', 'Steaguri', 'Flags'],
];
const PAGE_SIZE = 96;

let catalogPromise;
let picker;
let entries = [];
let matches = [];
let visibleCount = 0;
let currentGroup = GROUPS[0][0];
let searchTerm = '';

const node = id => document.getElementById(id);
const isEnglish = () => window.LanguageProvider?.currentLang === 'en';

function renderMore() {
  const grid = picker?.querySelector('.chat-emoji-results');
  if (!grid) return;
  const batch = matches.slice(visibleCount, visibleCount + PAGE_SIZE);
  const fragment = document.createDocumentFragment();
  for (const [emoji, name] of batch) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'chat-emoji-choice';
    choice.textContent = emoji;
    choice.title = name;
    choice.setAttribute('aria-label', name);
    choice.addEventListener('click', () => {
      const input = node('message-input');
      if (input) {
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        input.setRangeText(emoji, start, end, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
      }
      closeChatEmojiPicker();
    });
    fragment.append(choice);
  }
  grid.append(fragment);
  visibleCount += batch.length;
  picker.querySelector('.chat-emoji-count').textContent = `${visibleCount} / ${matches.length}`;
}

function renderResults() {
  const grid = picker.querySelector('.chat-emoji-results');
  const normalized = searchTerm.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  matches = entries.filter(([, name, group]) => normalized
    ? name.toLowerCase().includes(normalized) || group.toLowerCase().includes(normalized)
    : group === currentGroup);
  visibleCount = 0;
  grid.replaceChildren();
  grid.scrollTop = 0;
  renderMore();
  picker.querySelector('.chat-emoji-empty').hidden = matches.length > 0;
}

function renderGroups() {
  const groups = picker.querySelector('.chat-emoji-groups');
  groups.replaceChildren();
  for (const [group, icon, ro, en] of GROUPS) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = icon;
    tab.title = isEnglish() ? en : ro;
    tab.setAttribute('aria-label', tab.title);
    tab.setAttribute('aria-pressed', String(group === currentGroup && !searchTerm));
    tab.addEventListener('click', () => {
      currentGroup = group;
      searchTerm = '';
      picker.querySelector('.chat-emoji-search').value = '';
      renderGroups();
      renderResults();
    });
    groups.append(tab);
  }
}

function ensurePicker() {
  if (picker?.isConnected) return picker;
  picker = node('emoji-picker-container');
  if (!picker) return null;
  picker.className = 'chat-emoji-picker';
  picker.setAttribute('role', 'dialog');
  picker.setAttribute('aria-label', 'Emoji');
  picker.innerHTML = '<div class="chat-emoji-top"><input class="chat-emoji-search" type="search" autocomplete="off" aria-label="Caută emoji"><button type="button" class="chat-emoji-close" aria-label="Închide emoji">×</button></div><div class="chat-emoji-groups" role="group" aria-label="Categorii emoji"></div><div class="chat-emoji-results" role="group" aria-label="Emoji disponibile"></div><p class="chat-emoji-empty" hidden>Nu am găsit emoji.</p><span class="chat-emoji-count" aria-live="polite"></span>';
  picker.querySelector('.chat-emoji-search').addEventListener('input', event => {
    searchTerm = event.target.value.trim();
    renderGroups();
    renderResults();
  });
  picker.querySelector('.chat-emoji-close').addEventListener('click', closeChatEmojiPicker);
  picker.querySelector('.chat-emoji-results').addEventListener('scroll', event => {
    const grid = event.currentTarget;
    if (grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 100 && visibleCount < matches.length) renderMore();
  });
  return picker;
}

function onOutsidePointer(event) {
  if (!picker?.classList.contains('is-open')) return;
  if (!picker.contains(event.target) && !node('emoji-trigger-btn')?.contains(event.target)) closeChatEmojiPicker();
}

function onEscape(event) {
  if (event.key === 'Escape' && picker?.classList.contains('is-open')) closeChatEmojiPicker();
}

export function closeChatEmojiPicker() {
  picker?.classList.remove('is-open');
  node('emoji-trigger-btn')?.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', onOutsidePointer);
  document.removeEventListener('keydown', onEscape);
}

export async function toggleChatEmojiPicker() {
  if (picker?.classList.contains('is-open')) { closeChatEmojiPicker(); return; }
  if (!ensurePicker()) return;
  picker.classList.add('is-open');
  node('emoji-trigger-btn')?.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', onOutsidePointer);
  document.addEventListener('keydown', onEscape);
  picker.querySelector('.chat-emoji-results').textContent = isEnglish() ? 'Loading emoji…' : 'Se încarcă emoji…';
  try {
    catalogPromise ||= import('./emoji-catalog.generated.mjs').then(module => module.EMOJI_CATALOG);
    entries = await catalogPromise;
    if (!picker.classList.contains('is-open')) return;
    picker.querySelector('.chat-emoji-search').placeholder = isEnglish() ? 'Search emoji' : 'Caută emoji';
    renderGroups();
    renderResults();
    picker.querySelector('.chat-emoji-search').focus();
  } catch (error) {
    catalogPromise = null;
    picker.querySelector('.chat-emoji-results').textContent = isEnglish() ? 'Emoji could not load.' : 'Emoji nu au putut fi încărcate.';
  }
}
