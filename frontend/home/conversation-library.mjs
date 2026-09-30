import { PACKS, PROMPTS, choosePrompt, availableCount, languageOf } from './conversation-catalog.mjs';

const COPY = {
  ro: { eyebrow: 'SPAȚIU PENTRU CONEXIUNI', title: 'O întrebare. Un început.',
    intro: 'Alege atmosfera, apoi lăsați conversația să vă surprindă.',
    all: 'Toate', connect: 'Conectare', play: 'Joacă', reflect: 'Perspective',
    cards: 'întrebări', remaining: 'rămase', level: ['Lejer', 'De povestit', 'Mai personal'],
    preview: 'DE EXPLORAT ÎMPREUNĂ', next: 'Altă întrebare', send: 'Trimite în conversație',
    offline: 'Trimiți întrebări când ești într-o conversație.', sending: 'Se trimite…',
    sent: 'Întrebarea a fost trimisă. Puteți răspunde pe rând, fără cronometru.',
    exhausted: 'Ați explorat toate întrebările acestui set. Alegeți altă atmosferă.',
    browsed: 'Ai răsfoit toate variantele disponibile. Le poți revedea înainte să alegi.',
    review: 'Răsfoiește din nou', error: 'Nu s-a trimis. Întrebarea rămâne aici; poți încerca din nou.',
    used: 'Întrebarea este deja în conversație. Alege alta.', ended: 'Conversația nu mai este activă.',
    noRepeat: 'O întrebare trimisă nu reapare în aceeași conversație.',
    skip: 'Orice întrebare poate fi sărită. Fără punctaje, fără presiune.',
    discovery: 'Descoperă-mă', discoveryText: 'Ghicește lucruri despre celălalt, pornind de la ce alege să împărtășească.',
    discoveryStatus: 'În pregătire · profil privat și răspunsuri verificate',
    close: 'Închide biblioteca', select: 'Alege o atmosferă', previewOnly: 'Explorează înainte să începi',
  },
  en: { eyebrow: 'ROOM FOR CONNECTION', title: 'One question. A beginning.',
    intro: 'Choose a mood, then let the conversation surprise you.',
    all: 'All', connect: 'Connect', play: 'Play', reflect: 'Perspectives',
    cards: 'questions', remaining: 'left', level: ['Light', 'Story time', 'More personal'],
    preview: 'EXPLORE TOGETHER', next: 'Another question', send: 'Send to conversation',
    offline: 'You can send questions when you are in a conversation.', sending: 'Sending…',
    sent: 'Question sent. Take turns answering, without a countdown.',
    exhausted: 'You have explored every question in this pack. Choose another mood.',
    browsed: 'You have browsed all available options. You can review them before choosing.',
    review: 'Browse again', error: 'Could not send. Your question is still here; you can retry.',
    used: 'This question is already in the conversation. Choose another.', ended: 'The conversation is no longer active.',
    noRepeat: 'A sent question never appears twice in the same conversation.',
    skip: 'You can skip any question. No scores, no pressure.',
    discovery: 'Discover me', discoveryText: 'Guess things about each other, based on what each person chooses to share.',
    discoveryStatus: 'In preparation · private profile and verified answers',
    close: 'Close library', select: 'Choose a mood', previewOnly: 'Explore before you start',
  },
};

function recentKey(uid) { return uid ? `vibelink:prompt-recency:v1:${uid}` : null; }
function readRecent(uid) {
  try {
    const value = JSON.parse(localStorage.getItem(recentKey(uid)) || '[]');
    return Array.isArray(value) ? value.filter(id => typeof id === 'string').slice(-32) : [];
  } catch { return []; }
}
function remember(uid, id) {
  if (!uid) return;
  try { localStorage.setItem(recentKey(uid), JSON.stringify([...readRecent(uid).filter(p => p !== id), id].slice(-32))); }
  catch { /* Session-level repetition protection does not depend on local storage. */ }
}
export function ensureLibraryStyle() {
  const href = new URL('./conversation-library.css', import.meta.url).href;
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href === href)) {
    const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = href; document.head.append(link);
  }
}

export function mountConversationLibrary(root, { getContext = () => ({}), onSend, language } = {}) {
  ensureLibraryStyle();
  let locale;
  try { locale = languageOf(language || localStorage.getItem('appLang')); } catch { locale = 'ro'; }
  const t = COPY[locale];
  let group = 'all', packId = PACKS[0].id, prompt = null, pending = false, status = '', disposed = false;
  let contextKey = '', seen = new Set();
  const abort = new AbortController();
  root.classList.add('conversation-library');
  // Only catalog constants enter markup. User messages never enter this template.
  root.innerHTML = `
    <header class="cl-header"><div><p class="cl-eyebrow">${t.eyebrow}</p><h2>${t.title}</h2><p class="cl-intro">${t.intro}</p></div>
      <span class="cl-total"><strong>${PROMPTS.length}</strong><span>${t.cards}</span></span></header>
    <div class="cl-filters" role="group" aria-label="${t.select}">${['all', 'connect', 'play', 'reflect'].map(id => `<button type="button" data-filter="${id}" aria-pressed="${id === 'all'}">${t[id]}</button>`).join('')}</div>
    <div class="cl-layout"><div class="cl-packs" aria-label="${t.select}"></div>
      <section class="cl-question" aria-label="${t.preview}"><div class="cl-orbit" aria-hidden="true">✦</div>
        <p class="cl-eyebrow">${t.preview}</p><div class="cl-question-meta"></div>
        <blockquote class="cl-question-text"></blockquote><p class="cl-question-note">${t.skip}</p>
        <div class="cl-question-actions"><button type="button" class="cl-send">${t.send}</button><button type="button" class="cl-next">${t.next}</button></div>
        <p class="cl-status" role="status" aria-live="polite" aria-atomic="true"></p>
      </section></div>
    <aside class="cl-discovery"><span class="cl-discovery-icon" aria-hidden="true">◇</span><div><h3>${t.discovery}</h3><p>${t.discoveryText}</p><small>${t.discoveryStatus}</small></div></aside>
    <p class="cl-footer"><span aria-hidden="true">↻</span> ${t.noRepeat}</p>`;
  const $ = selector => root.querySelector(selector);
  function context() {
    const value = getContext() || {};
    const key = `${value.uid || 'guest'}:${value.roomId || 'preview'}`;
    if (key !== contextKey) { contextKey = key; seen = new Set(); prompt = null; status = ''; }
    return { ...value, used: Array.isArray(value.used) ? value.used : [] };
  }
  function choose() {
    const ctx = context();
    prompt = choosePrompt({ packId, used: ctx.used, seen: [...seen], recent: readRecent(ctx.uid) });
    if (prompt) seen.add(prompt.id);
    status = '';
  }
  function render() {
    if (disposed) return;
    const focusedPack = root.contains(document.activeElement) ? document.activeElement?.dataset?.pack : null;
    const ctx = context();
    const pack = PACKS.find(p => p.id === packId);
    $('.cl-packs').innerHTML = PACKS.filter(p => group === 'all' || p.group === group).map(p => {
      const count = availableCount(p.id, ctx.used);
      return `<button type="button" class="cl-pack" data-pack="${p.id}" aria-pressed="${p.id === packId}" ${pending ? 'disabled' : ''}>
        <span class="cl-pack-icon cl-${p.group}" aria-hidden="true">${p.icon}</span><span class="cl-pack-copy"><strong>${p.title[locale]}</strong><span>${p.description[locale]}</span><small>${count} ${ctx.active ? t.remaining : t.cards} <b aria-hidden="true">·</b> ${t.level[p.depth - 1]}</small></span><span class="cl-pack-arrow" aria-hidden="true">↗</span></button>`;
    }).join('');
    root.querySelectorAll('[data-filter]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.filter === group)); button.disabled = pending;
    });
    $('.cl-question-meta').textContent = `${pack.title[locale]} · ${t.level[pack.depth - 1]}`;
    const count = availableCount(packId, ctx.used);
    $('.cl-question-text').textContent = prompt?.text[locale] || (count ? t.browsed : t.exhausted);
    const sent = !!prompt && ctx.used.includes(prompt.id);
    $('.cl-send').disabled = pending || !ctx.active || !prompt || sent || !onSend;
    $('.cl-send').textContent = pending ? t.sending : t.send;
    $('.cl-next').disabled = pending || count === 0;
    $('.cl-next').textContent = !prompt && count ? t.review : t.next;
    $('.cl-status').textContent = status || (sent ? t.used : ctx.active ? '' : t.offline);
    if (focusedPack) root.querySelector(`[data-pack="${focusedPack}"]`)?.focus({ preventScroll: true });
  }
  root.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || !root.contains(button) || button.disabled || pending) return;
    if (button.dataset.filter) {
      group = button.dataset.filter;
      if (group !== 'all' && PACKS.find(p => p.id === packId).group !== group) {
        packId = PACKS.find(p => p.group === group).id; choose();
      }
    } else if (button.dataset.pack) {
      if (packId !== button.dataset.pack || !prompt) { packId = button.dataset.pack; choose(); }
    } else if (button.classList.contains('cl-next')) {
      if (!prompt) {
        const inPack = new Set(PACKS.find(p => p.id === packId).prompts.map(p => p.id));
        seen = new Set([...seen].filter(id => !inPack.has(id)));
      }
      choose();
    } else if (button.classList.contains('cl-send') && prompt) {
      const ctx = context();
      if (!ctx.active || !prompt) { render(); return; }
      const chosen = prompt;
      pending = true; status = ''; render();
      try {
        await onSend({ roomId: ctx.roomId, uid: ctx.uid, promptId: chosen.id, language: locale });
        remember(ctx.uid, chosen.id);
        if (`${ctx.uid || 'guest'}:${ctx.roomId || 'preview'}` === contextKey) status = t.sent;
      } catch (error) {
        status = error.message === 'already-used' ? t.used : ['session-ended', 'session-not-ready', 'not-participant'].includes(error.message) ? t.ended : t.error;
      } finally { pending = false; render(); }
      return;
    }
    render();
  }, { signal: abort.signal });
  context(); choose(); render();
  return {
    refresh: render,
    select(id) { if (!pending && PACKS.some(p => p.id === id)) { packId = id; group = 'all'; choose(); render(); } },
    destroy() { disposed = true; abort.abort(); root.replaceChildren(); },
  };
}

export function createConversationLibraryDialog(options) {
  ensureLibraryStyle();
  let dialog, view, opener;
  return {
    open(packId) {
      if (!dialog) {
        dialog = document.createElement('dialog'); dialog.className = 'cl-dialog';
        let locale; try { locale = languageOf(localStorage.getItem('appLang')); } catch { locale = 'ro'; }
        dialog.setAttribute('aria-label', COPY[locale].title);
        const close = document.createElement('button'); close.type = 'button'; close.className = 'cl-close';
        close.textContent = '×'; close.setAttribute('aria-label', COPY[locale].close);
        close.onclick = () => dialog.close();
        const content = document.createElement('div'); dialog.append(close, content); document.body.append(dialog);
        view = mountConversationLibrary(content, options);
        dialog.addEventListener('click', event => { if (event.target === dialog) {
          const r = dialog.getBoundingClientRect();
          if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
        }});
        dialog.addEventListener('close', () => { if (opener?.isConnected) opener.focus(); });
      }
      opener = document.activeElement;
      view.refresh(); if (packId) view.select(packId);
      if (!dialog.open) dialog.showModal();
    },
    refresh() { view?.refresh(); },
    close() { dialog?.close(); },
    destroy() { view?.destroy(); dialog?.remove(); dialog = null; view = null; },
  };
}
