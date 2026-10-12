'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');

test('chat workspace keeps a contained two-column layout and real-message area', () => {
  const html = read('frontend/home/home.html');
  const css = read('frontend/home/chat.css');
  const chat = html.slice(html.indexOf('id="local-chat-view"'), html.indexOf('id="leave-chat-modal"'));
  for (const id of ['chat-col-main', 'chat-col-right', 'conversation-game-panel',
    'conversation-pulse-panel', 'conversation-guess-panel', 'chat-mode-together', 'chat-mode-guess',
    'dynamic-compatibility-container', 'chat-interaction-track', 'chat-activity-list', 'active-timer']) assert.ok(chat.includes(id), id);
  assert.doesNotMatch(chat, /chat-col-left|action-drawer-panel|Vibe:\s*<span|Hei! Ce fel de filme/);
  assert.match(css, /\.chat-master-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/);
  assert.match(css, /max-width:\s*1180px/);
  assert.match(css, /\.chat-game-panel\s*\{[^}]*width:\s*min\(480px, calc\(100% - 28px\)\)/);
  assert.match(css, /\.chat-game-panel\s*\{[^}]*align-self:\s*center/);
  assert.match(css, /\.full-overlay\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /@media \(max-width: 680px\)/);
  const ids = [...chat.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, 'duplicate chat IDs');
});

test('the game controller uses server callables and leaves legacy chat as the default', () => {
  const v2 = read('frontend/home/chat-v2.script.js');
  assert.match(v2, /getConversationGuessV2/);
  assert.match(v2, /advanceConversationGuessV2/);
  assert.match(v2, /action: 'start'/);
  assert.match(v2, /respondPulse\('accept'\)/);
  assert.doesNotMatch(v2, /\b(?:addDoc|setDoc|updateDoc)\s*\(/);
  assert.match(read('frontend/home/home.script.js'), /CHAT_V2_UI_ENABLED\s*=\s*localConversationPilotRequested\(\)/);
});

test('Time Bank cutover uses the private wallet and a five-minute streak checkpoint', () => {
  const home = read('frontend/home/home.script.js');
  const v2 = read('frontend/home/chat-v2.script.js');
  const legacy = read('frontend/home/chat.script.js');
  assert.match(home, /conversation_wallets/);
  assert.match(home, /completeConversationDailyQuestV2/);
  assert.match(v2, /item\.disabled = false/);
  assert.match(v2, /extendConversationV2/);
  assert.match(v2, /minutes > this\.walletAvailable/);
  assert.match(v2, /serverNow - this\.room\.startedAtMs >= 5 \* 60000/);
  assert.match(legacy, /durationSec >= 300 \|\| participants\.size >= 2/);
  const streak = home.slice(home.indexOf('handleStreakLogic: async function'), home.indexOf('showNotification: function'));
  assert.doesNotMatch(streak, /lastDailyQuest/);
});

test('right-column activities point to existing prompt packs and dynamics need conversation evidence', async () => {
  const html = read('frontend/home/home.html');
  const { PACKS } = await import('../../frontend/home/conversation-catalog.mjs');
  const { observeConversationDynamics } = await import('../../frontend/home/conversation-dynamics.mjs');
  const ids = new Set(PACKS.map(pack => pack.id));
  const rows = [...html.matchAll(/data-chat-pack="([^"]+)"/g)].map(match => match[1]);
  assert.ok(rows.length >= 6);
  for (const id of rows) assert.ok(ids.has(id), `unknown prompt pack: ${id}`);
  for (const action of ['react', 'superlike']) assert.match(html, new RegExp(`data-chat-action="${action}"`));
  assert.equal(observeConversationDynamics([]).value, null);
  assert.equal(observeConversationDynamics(Array.from({ length: 40 }, (_, id) => ({ id, senderId: 'a', text: 'mesaj' }))).value, null);
});

test('chat activities use two-column choices without an analysis link or visible room ID', () => {
  const html = read('frontend/home/home.html');
  const css = read('frontend/home/chat.css');
  const chat = html.slice(html.indexOf('id="local-chat-view"'), html.indexOf('id="leave-chat-modal"'));
  assert.match(css, /\.chat-activity-list\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(chat, /data-app-page="analytics"|chat-idea-bar|Conversation ID|ID conversa/i);
  assert.match(chat, /class="chat-mode-picker" hidden/);
  assert.match(css, /grid-template-columns:\s*minmax\(0, 1fr\) minmax\(330px, 34%\)/);
  assert.match(css, /\.chat-col-right\s*\{[^}]*grid-template-rows:\s*minmax\(0, 1fr\) auto/);
  assert.match(css, /\.chat-emoji-results\s*\{[^}]*scrollbar-color:\s*var\(--nav-icon-active\)/);
});

test('both chat controllers use the same complete, local Unicode emoji picker', async () => {
  const { EMOJI_CATALOG } = await import('../../frontend/home/emoji-catalog.generated.mjs');
  assert.ok(EMOJI_CATALOG.length > 3900);
  assert.ok(EMOJI_CATALOG.some(([emoji, , group]) => emoji === '🚀' && group === 'Travel & Places'));
  assert.ok(EMOJI_CATALOG.some(([, , group]) => group === 'Flags'));
  for (const file of ['frontend/home/chat.script.js', 'frontend/home/chat-v2.script.js']) {
    assert.match(read(file), /import \{ toggleChatEmojiPicker, closeChatEmojiPicker \} from '\.\/chat-emoji-picker\.mjs'/);
  }
  const picker = read('frontend/home/chat-emoji-picker.mjs');
  assert.match(picker, /onOutsidePointer/);
  assert.match(picker, /addEventListener\('pointerdown', onOutsidePointer\)/);
  assert.match(picker, /event\.key === 'Escape'/);
  assert.match(picker, /input\.setRangeText/);
});
