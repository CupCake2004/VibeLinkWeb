import { app, auth, db } from '../login/firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { collection, doc, onSnapshot, orderBy, query, where } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
import { notifyConversationChanged } from '../conversation-flow.runtime.mjs';
import { bindChatActivityView, renderChatDynamics } from './chat-activity-view.mjs';
import { toggleChatEmojiPicker, closeChatEmojiPicker } from './chat-emoji-picker.mjs';
import { clearDialogueOwner, publishConfirmedDialogue } from '../analysis/analysis-session.runtime.mjs';
import { clearContextualOwner, clearContextualRoom, publishContextualCandidates } from '../analysis/contextual-session.runtime.mjs';
import { localE2eePilotRequested } from '../crypto/e2ee-gate.mjs';
import { openEncryptedConversation } from '../crypto/encrypted-conversation-session.mjs';

// Dormant until CHAT_V2_UI_ENABLED and the independent server gate are both
// enabled after emulator and real two-account acceptance. Never fall back to
// client-written legacy rooms when a v2 command fails.
const functions = getFunctions(app, 'us-central1');
const call = async (name, data = {}) => (await httpsCallable(functions, name)(data)).data;
const node = id => document.getElementById(id);
const show = (id, visible) => node(id)?.classList.toggle('hidden', !visible);
const language = () => window.LanguageProvider?.currentLang === 'ro' ? 'ro' : 'en';
const local = (ro, en) => language() === 'en' ? en : ro;
const choiceLabel = (question, id) => question?.choices?.find(choice => choice.id === id)?.[language()] || '—';
const button = (label, action, disabled = false) => {
  const element = document.createElement('button');
  element.type = 'button'; element.textContent = label; element.disabled = disabled;
  if (action) element.addEventListener('click', action);
  return element;
};

export const ChatV2Controller = {
  uid: null, requestId: null, roomId: null, room: null, pulse: null, guess: null, conversationMessages: null, conversationEvents: null,
  guessCatalog: [], guessUsedQuestionIds: [], myGuessAnswerId: null, guessSummary: null, gameMode: 'together', interaction: null,
  catalog: [], usedQuestionIds: [], sparks: [], usedSparkIds: [], answered: false, serverOffsetMs: 0,
  polling: false, sending: false, exitCallback: null,
  walletAvailable: 30, unsubWallet: null,
  extensionPanelOpen: false, extensionBusy: false, extensionError: null, pendingExtensionOffer: null,
  streakCheckpointDone: false, streakCheckpointNextAt: 0,
  unsubAuth: null, unsubRoom: null, unsubMessages: null, unsubEvents: null, unsubPulse: null, unsubGuess: null,
  queueTimer: null, clockTimer: null, pendingModeration: null,
  pendingMessage: null, pendingPulseStart: null, pendingGuessStart: null, pendingSpark: null,
  roomServerConfirmed: false, consentPending: false,
  localCrypto: null, cryptoGeneration: 0,
  encryptedSession: null, encryptedOpeningRoomId: null,

  init(callback) {
    this.exitCallback = callback;
    for (const control of ['menu-premium', 'menu-ai', 'menu-theme', 'menu-song', 'menu-gif',
      'menu-invite', 'menu-mute', 'btn-leave-mutual', 'partner-leave-request-modal',
      'forced-exit-confirm-modal', 'btn-quick-react']) {
      node(control)?.classList.add('chat-v2-disabled-control');
    }
    document.querySelectorAll('.action-drawer-panel').forEach(element => element.classList.add('chat-v2-disabled-control'));
    document.querySelector('#local-chat-view .header-encryption-badge')?.classList.add('chat-v2-disabled-control');
    const partnerName = document.querySelector('#local-chat-view .cp-info h4');
    const partnerStatus = document.querySelector('#local-chat-view .cp-info > span');
    if (partnerName) partnerName.textContent = 'Partener anonim';
    if (partnerStatus) partnerStatus.textContent = 'Conversație activă';
    node('conversation-pulse-panel')?.removeAttribute('hidden');
    node('menu-open-together')?.removeAttribute('hidden');
    node('menu-open-guess')?.removeAttribute('hidden');
    node('menu-analysis-consent')?.removeAttribute('hidden');
    for (const id of ['chat-activity-questions', 'chat-mode-together', 'chat-mode-guess']) node(id)?.removeAttribute('disabled');
    node('chat-mode-together')?.closest('.chat-mode-picker')?.removeAttribute('hidden');
    bindChatActivityView({
      onPack: () => this.setStatus(local('Această activitate va fi disponibilă după verificarea jocurilor pe server.',
        'This activity will be available after server games are verified.')),
      onSurprise: () => {
      const available = this.sparks.filter(item => !this.usedSparkIds.includes(item.id));
      if (!available.length) { this.setStatus(local('Nu mai sunt întrebări-surpriză în această sesiune.', 'No surprise questions remain in this session.')); return; }
      this.sendSpark(available[Math.floor(Math.random() * available.length)].id);
      },
      onAction: action => action === 'react' ? toggleChatEmojiPicker()
        : this.setStatus(local('Reacția aceasta va fi disponibilă după verificarea pe server.',
          'This reaction will be available after server verification.')),
    });
    node('chat-mode-together').onclick = () => this.setGameMode('together', true);
    node('chat-mode-guess').onclick = () => this.setGameMode('guess', true);
    node('menu-open-questions').onclick = () => { show('chat-options-dropdown', false); this.setGameMode('together', true); };
    node('menu-open-together').onclick = () => { show('chat-options-dropdown', false); this.setGameMode('together', true); };
    node('menu-open-guess').onclick = () => { show('chat-options-dropdown', false); this.setGameMode('guess', true); };
    node('menu-analysis-consent').onclick = () => this.updateAnalysisConsent();
    node('conversation-game-close').onclick = () => { node('conversation-game-panel').hidden = true; };
    node('chat-extend-trigger').onclick = () => {
      this.extensionPanelOpen = !this.extensionPanelOpen; this.renderExtension();
    };
    node('chat-extension-close').onclick = () => { this.extensionPanelOpen = false; this.renderExtension(); };
    node('chat-extension-offer').onclick = () => this.offerExtension();
    node('chat-extension-accept').onclick = () => this.resolveExtension('accept');
    node('chat-extension-decline').onclick = () => this.resolveExtension('decline');
    node('chat-extension-cancel').onclick = () => this.resolveExtension('cancel');
    node('emoji-trigger-btn').onclick = () => toggleChatEmojiPicker();
    node('menu-block')?.removeAttribute('hidden');
    const reportCopy = node('report-user-modal')?.querySelector('p');
    if (reportCopy) reportCopy.textContent = 'Alege motivul. Raportul va fi înregistrat pentru această conversație.';
    if (node('btn-submit-report')) node('btn-submit-report').textContent = 'Trimite raportul';
    node('cancel-matchmaking-v2')?.removeAttribute('hidden');
    node('cancel-matchmaking-v2').onclick = () => this.cancelSearch();
    document.querySelectorAll('.time-btn').forEach(item => {
      item.onclick = () => this.startMatchmaking(Number(item.dataset.time));
    });
    node('cancel-time-btn').onclick = () => { show('time-selection-overlay', false); this.exitCallback?.(); };
    node('send-btn').onclick = () => this.sendMessage();
    node('message-input').onkeydown = event => { if (event.key === 'Enter') this.sendMessage(); };
    node('btn-open-leave-modal').onclick = () => { show('chat-options-dropdown', false); show('leave-chat-modal', true); };
    node('btn-open-report-modal').onclick = () => { show('chat-options-dropdown', false); show('report-user-modal', true); };
    node('btn-leave-forced').onclick = () => this.endSession();
    node('btn-cancel-leave').onclick = () => show('leave-chat-modal', false);
    node('btn-cancel-report').onclick = () => show('report-user-modal', false);
    node('btn-submit-report').onclick = () => this.report();
    node('menu-block').onclick = () => this.block();
    node('chat-options-btn').onclick = event => { event.stopPropagation(); node('chat-options-dropdown').classList.toggle('hidden'); };
    document.addEventListener('click', event => {
      const dropdown = node('chat-options-dropdown'), trigger = node('chat-options-btn');
      if (dropdown && trigger && !dropdown.contains(event.target) && !trigger.contains(event.target)) dropdown.classList.add('hidden');
    });
    this.unsubAuth?.();
    this.unsubAuth = onAuthStateChanged(auth, user => {
      if (user?.uid === this.uid) return;
      clearDialogueOwner();
      clearContextualOwner();
      this.cryptoGeneration += 1;
      const priorCrypto = this.localCrypto; this.localCrypto = null;
      if (priorCrypto) void priorCrypto.close();
      this.unsubWallet?.(); this.unsubWallet = null;
      this.cleanup(); this.uid = user?.uid || null;
      this.walletAvailable = 30; this.renderDurationChoices();
      if (this.uid) {
        if (localE2eePilotRequested()) void this.prepareLocalCrypto(this.uid, this.cryptoGeneration);
        this.unsubWallet = onSnapshot(doc(db, 'conversation_wallets', this.uid), snapshot => {
          this.walletAvailable = snapshot.exists() ? snapshot.data().availableMinutes : 30;
          this.renderDurationChoices(); this.renderExtension();
        }, () => this.setMatchStatus(local('Time Bank nu poate fi verificat acum.', 'Time Bank cannot be checked now.')));
        if (!localE2eePilotRequested()) this.resume();
      }
    });
  },

  async prepareLocalCrypto(uid, generation) {
    document.body.dataset.e2eePilotStatus = 'loading';
    try {
      const { openLocalE2eeClient } = await import('../vendor/open-e2ee-10.1.0/conversation-e2ee.mjs');
      const { createFirebaseConversationE2eeRelay } = await import('../crypto/firebase-conversation-e2ee-relay.mjs');
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      const relay = createFirebaseConversationE2eeRelay(uid);
      const localCrypto = await openLocalE2eeClient({ uid, relay });
      if (generation !== this.cryptoGeneration || uid !== this.uid) { await localCrypto.close(); return; }
      if (!localCrypto.transportReady) { await localCrypto.close(); throw new Error('e2ee-key-sync-failed'); }
      this.localCrypto = localCrypto;
      document.body.dataset.e2eePilotStatus = 'relay-keys-ready';
      this.setMatchStatus(local('Cheile sunt pregătite. Pilotul permite doar mesaje text criptate; jocurile și analiza rămân inactive.',
        'Keys are ready. This pilot supports encrypted text only; games and analysis remain disabled.'));
      void this.resume();
    } catch (error) {
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      document.body.dataset.e2eePilotStatus = 'unavailable';
      const code = ['functions/not-found', 'functions/failed-precondition',
        'functions/unauthenticated', 'functions/permission-denied', 'functions/unavailable',
        'functions/internal']
        .includes(error?.cause) ? error.cause : 'local-preflight-failed';
      document.body.dataset.e2eePilotFailure = code;
      const failureStage = error?.message === 'e2ee-key-sync-failed'
        ? 'server-key-sync' : error?.message === 'e2ee-account-already-open'
          ? 'account-lock' : 'local-client';
      document.body.dataset.e2eePilotFailureStage = failureStage;
      document.body.dataset.e2eePilotFailureType = typeof error?.cause === 'string' &&
        /^[A-Za-z][A-Za-z0-9/-]{0,48}$/u.test(error.cause) ? error.cause : 'unknown';
      this.setMatchStatus(failureStage === 'server-key-sync'
        ? local('Cheile E2EE nu s-au sincronizat cu serverul (' + code + '). Pilotul este oprit; nu trimite mesaje necriptate.',
          'E2EE keys did not sync with the server (' + code + '). The pilot is stopped and will not send plaintext messages.')
        : local('Criptarea locală nu a pornit (' + code + '). Pilotul nu trimite mesaje necriptate.',
          'Local encryption did not start (' + code + '). The pilot will not send plaintext messages.'));
    }
  },

  setStatus(message) { if (node('chat-send-status')) node('chat-send-status').textContent = message; },
  setMatchStatus(message, searching = false) {
    const target = node(searching ? 'matchmaking-status' : 'chat-match-status');
    if (target) target.textContent = message;
  },
  setPulseStatus(message) { if (node('conversation-pulse-status')) node('conversation-pulse-status').textContent = message; },
  setGuessStatus(message) { if (node('conversation-guess-status')) node('conversation-guess-status').textContent = message; },
  setGameMode(mode, open = false) {
    this.gameMode = mode;
    if (open) node('conversation-game-panel').hidden = false;
    node('conversation-pulse-panel').hidden = mode !== 'together';
    node('conversation-guess-panel').hidden = mode !== 'guess';
    node('conversation-game-title').textContent = mode === 'guess'
      ? local('Descoperă-mă', 'Discover Me')
      : local('Răspundem amândoi', 'Answer together');
    node('chat-mode-together').classList.toggle('is-selected', mode === 'together');
    node('chat-mode-guess').classList.toggle('is-selected', mode === 'guess');
  },
  syncClock(serverNowMs) { if (Number.isFinite(serverNowMs)) this.serverOffsetMs = serverNowMs - Date.now(); },
  renderDurationChoices() {
    document.querySelectorAll('.time-btn').forEach(item => {
      item.disabled = false;
      item.title = local('Durata aleasă este gratuită.', 'The selected duration is free.');
    });
  },
  openTimeSelection() { this.setMatchStatus(''); this.renderDurationChoices(); show('time-selection-overlay', true); },

  renderExtension() {
    const active = this.roomId && this.room?.status === 'active';
    const offer = this.room?.extensionOffer;
    const pending = active && offer?.status === 'offered' && offer.expiresAtMs > Date.now() + this.serverOffsetMs;
    if (pending) this.extensionPanelOpen = true;
    show('chat-extend-trigger', !!active);
    show('chat-extension-panel', !!active && (this.extensionPanelOpen || pending));
    node('chat-extend-trigger')?.setAttribute('aria-expanded', String(!!active && (this.extensionPanelOpen || pending)));
    show('chat-extension-form', !!active && !pending);
    show('chat-extension-pending', !!pending);
    if (!active) return;
    const own = offer?.initiatorUid === this.uid;
    const status = node('chat-extension-status');
    status.textContent = this.extensionError || (pending
      ? own
        ? local('Ai cerut ' + offer.minutes + ' minute. Așteptăm acordul partenerului; nu s-a retras nimic din Time Bank.',
          'You requested ' + offer.minutes + ' minutes. Waiting for your partner; nothing has been charged.')
        : local('Partenerul propune încă ' + offer.minutes + ' minute. Minutele vor fi luate din Time Bank-ul lui numai dacă accepți.',
          'Your partner proposes ' + offer.minutes + ' more minutes. Their Time Bank is charged only if you accept.')
      : offer?.status === 'accepted'
        ? local('Conversația a fost prelungită cu ' + offer.minutes + ' minute.',
          'The conversation was extended by ' + offer.minutes + ' minutes.')
        : local('Durata inițială este gratuită. Aici poți cere minute suplimentare din Time Bank.',
          'The initial duration is free. Request extra minutes from your Time Bank here.'));
    node('chat-extension-balance').textContent = local('Disponibile: ', 'Available: ') + this.walletAvailable + ' min';
    node('chat-extension-minutes').max = String(this.walletAvailable);
    node('chat-extension-offer').disabled = this.extensionBusy || this.walletAvailable < 1;
    node('chat-extension-accept').classList.toggle('hidden', !pending || own);
    node('chat-extension-decline').classList.toggle('hidden', !pending || own);
    node('chat-extension-cancel').classList.toggle('hidden', !pending || !own);
    for (const id of ['chat-extension-accept', 'chat-extension-decline', 'chat-extension-cancel'])
      node(id).disabled = this.extensionBusy;
  },
  async offerExtension() {
    const minutes = Number(node('chat-extension-minutes')?.value);
    if (!this.roomId || this.extensionBusy) return;
    if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > this.walletAvailable) {
      node('chat-extension-status').textContent = local('Alege un număr întreg de minute, în limita soldului disponibil.',
        'Choose whole minutes within your available balance.');
      return;
    }
    const roomId = this.roomId;
    if (this.pendingExtensionOffer?.roomId !== roomId || this.pendingExtensionOffer.minutes !== minutes)
      this.pendingExtensionOffer = { roomId, minutes, offerId: crypto.randomUUID() };
    this.extensionError = null;
    this.extensionBusy = true; this.renderExtension();
    try {
      await call('extendConversationV2', { action: 'offer', roomId,
        offerId: this.pendingExtensionOffer.offerId, minutes });
      this.pendingExtensionOffer = null;
    } catch (error) {
      if (roomId === this.roomId) this.extensionError = error?.details?.reason === 'insufficient-time-bank'
        ? local('Nu ai suficiente minute în Time Bank.', 'Not enough Time Bank minutes.')
        : local('Cererea nu a fost trimisă. Reîncearcă.', 'The request was not sent. Please retry.');
    } finally { this.extensionBusy = false; if (roomId === this.roomId) this.renderExtension(); }
  },
  async resolveExtension(action) {
    const roomId = this.roomId, offerId = this.room?.extensionOffer?.offerId;
    if (!roomId || !offerId || this.extensionBusy) return;
    this.extensionError = null;
    this.extensionBusy = true; this.renderExtension();
    try {
      await call('extendConversationV2', { action, roomId, offerId });
    } catch (_) {
      if (roomId === this.roomId) this.extensionError = local('Nu am putut confirma. Reîncearcă.',
        'Could not confirm. Please retry.');
    } finally { this.extensionBusy = false; if (roomId === this.roomId) this.renderExtension(); }
  },

  async startMatchmaking(durationMinutes) {
    if (!this.uid || ![15, 30, 45].includes(durationMinutes)) return;
    const encrypted = localE2eePilotRequested();
    if (encrypted && !this.localCrypto?.transportReady) {
      this.setMatchStatus(local('Criptarea nu este pregătită. Nu pornim o cameră necriptată.',
        'Encryption is not ready. An unencrypted room will not be started.'));
      return;
    }
    this.setMatchStatus(''); this.setMatchStatus('', true);
    show('time-selection-overlay', false); show('matchmaking-overlay', true);
    this.requestId ||= crypto.randomUUID();
    try {
      const state = await call(encrypted ? 'startConversationE2eePilot' : 'startConversationV2',
        { requestId: this.requestId, durationMinutes, mode: 'anonymous' });
      this.applyState(state);
    } catch (error) {
      this.setMatchStatus(local('Căutarea nu a pornit. Încearcă din nou.', 'Search could not start. Try again.'), false);
      show('matchmaking-overlay', false); show('time-selection-overlay', true);
    }
  },
  async resume() {
    if (!this.uid || this.polling) return false;
    this.polling = true;
    try { this.applyState(await call('resumeConversationV2')); return true; }
    catch (error) { this.setMatchStatus('Nu am putut verifica starea. Reîncercăm.', true); return false; }
    finally { this.polling = false; }
  },
  applyState(state) {
    this.syncClock(state.serverNowMs);
    if (state.status === 'queued') {
      this.requestId = state.requestId;
      show('matchmaking-overlay', true);
      clearInterval(this.queueTimer);
      this.queueTimer = setInterval(() => this.resume(), 2500);
      return;
    }
    clearInterval(this.queueTimer); this.queueTimer = null;
    show('matchmaking-overlay', false);
    if (state.status === 'active' && state.room?.status === 'active') {
      if (localE2eePilotRequested() && state.room.encryptionMode === 'e2ee-v1' &&
          this.localCrypto?.transportReady) {
        this.requestId = state.requestId;
        void this.openEncryptedRoom(state.room);
      } else if (state.room.encryptionMode === 'e2ee-v1' || localE2eePilotRequested()) {
        this.cleanupRoom();
        this.setMatchStatus(local('Modul camerei nu corespunde cu pilotul criptat. Nu deschidem camera.',
          'Room mode does not match the encrypted pilot. The room will not open.'));
        return;
      } else { this.requestId = state.requestId; this.openRoom(state.room); }
    } else if (state.status && state.status !== 'idle') {
      this.cleanupRoom();
      this.requestId = null;
      this.exitCallback?.();
    }
  },
  async cancelSearch() {
    if (!this.requestId) return;
    try { this.applyState(await call('cancelConversationV2', { requestId: this.requestId })); }
    catch (error) { this.setMatchStatus('Nu am putut opri căutarea. Reîncearcă.', true); }
  },

  publishObservation() {
    if (this.uid && this.roomId && this.room?.participants?.includes(this.uid)) {
      const input = { roomId: this.roomId, ownerUid: this.uid,
        participants: this.room.participants, messages: this.conversationMessages,
        events: this.conversationEvents };
      publishConfirmedDialogue(input);
      clearContextualRoom(this.uid, this.roomId);
      if (this.roomServerConfirmed && Array.isArray(this.conversationMessages) &&
          this.room.analysisConsent?.schemaVersion === 1 &&
          this.room.participants.every(uid => this.room.analysisConsent.grants?.[uid] === true)) {
        const consent = { serverConfirmed: true, roomId: this.roomId,
          participants: [...this.room.participants], analysisConsent: structuredClone(this.room.analysisConsent) };
        void publishContextualCandidates({ ...input, consent }).catch(() => {
          clearContextualRoom(input.ownerUid, input.roomId);
        });
      }
    }
  },

  renderAnalysisConsent() {
    const control = node('menu-analysis-consent');
    if (!control) return;
    const state = this.room?.analysisConsent;
    const valid = !state || (state.schemaVersion === 1 && Number.isSafeInteger(state.revision) &&
      state.revision >= 0 && state.grants && typeof state.grants === 'object');
    const own = valid && state?.grants?.[this.uid] === true;
    const both = own && this.room?.participants?.every(uid => state.grants[uid] === true);
    control.disabled = !this.roomId || !this.roomServerConfirmed || !valid || this.consentPending ||
      (this.room?.status !== 'active' && !own);
    control.setAttribute('aria-pressed', String(!!own));
    node('menu-analysis-consent-label').textContent = !this.roomServerConfirmed
      ? local('Se verifică permisiunea de analiză…', 'Checking analysis permission…')
      : own
        ? both
          ? local('Revocă analiza · ambii au permis', 'Revoke analysis · both opted in')
          : local('Revocă analiza · așteptăm partenerul', 'Revoke analysis · waiting for partner')
        : local('Permite analiza locală', 'Allow on-device analysis');
    control.title = local('Pilot: nu generează încă scoruri semantice.',
      'Pilot: semantic scores are not generated yet.');
  },

  async updateAnalysisConsent() {
    if (!this.roomId || !this.uid || !this.roomServerConfirmed || this.consentPending) return;
    const roomId = this.roomId;
    const enabled = this.room?.analysisConsent?.grants?.[this.uid] !== true;
    this.consentPending = true;
    this.renderAnalysisConsent();
    show('chat-options-dropdown', false);
    try {
      const result = await call('setConversationAnalysisConsentV2', { roomId, enabled });
      if (roomId === this.roomId) this.setStatus(result.bothConsented
        ? local('Amândoi ați permis analiza locală. Scorurile rămân inactive până la validare.',
          'Both opted into on-device analysis. Scores remain inactive until validation.')
        : enabled
          ? local('Permisiunea ta a fost înregistrată; așteptăm decizia partenerului.',
            'Your permission was recorded; waiting for the partner.')
          : local('Permisiunea ta pentru analiză a fost revocată.',
            'Your permission for analysis was revoked.'));
    } catch (_) {
      if (roomId === this.roomId) this.setStatus(local('Permisiunea nu a putut fi actualizată. Reîncearcă.',
        'Could not update analysis permission. Please retry.'));
    } finally {
      if (roomId === this.roomId) { this.consentPending = false; this.renderAnalysisConsent(); }
    }
  },

  openRoom(room) {
    if (this.roomId === room.roomId) { this.room = { ...this.room, ...room }; this.renderExtension(); return; }
    this.cleanupRoom(); this.roomId = room.roomId; this.room = room;
    this.renderExtension();
    this.roomServerConfirmed = false; this.renderAnalysisConsent();
    this.streakCheckpointDone = false; this.streakCheckpointNextAt = 0;
    show('local-chat-view', true);
    this.setStatus('');
    node('messages-area').replaceChildren();
    node('conversation-game-panel').hidden = true;
    this.setGameMode('together');
    this.renderInteraction();
    this.conversationMessages = null;
    // A missing/failed event listener is unknown coverage, never zero completed games.
    this.conversationEvents = null;
    this.unsubMessages = onSnapshot(query(collection(db, 'conversation_sessions', room.roomId, 'messages'), orderBy('createdAtMs')),
      { includeMetadataChanges: true },
      snapshot => {
        const area = node('messages-area'); area.replaceChildren();
        this.conversationMessages = snapshot.metadata.fromCache ? null :
          snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
        this.publishObservation();
        snapshot.docs.forEach(item => {
          const message = item.data();
          if (!['text', 'conversation_prompt'].includes(message.kind)) return;
          const bubble = document.createElement('div');
          bubble.className = message.kind === 'conversation_prompt' ? 'conversation-prompt-message' :
            `message-bubble ${message.senderId === this.uid ? 'msg-me' : 'msg-partner'}`;
          if (message.kind === 'text' && message.deletedAtMs != null) bubble.classList.add('is-deleted');
          bubble.textContent = message.kind === 'text' && message.deletedAtMs != null
            ? local('Mesaj șters', 'Message deleted') : message.text;
          area.append(bubble);
        });
        area.scrollTop = area.scrollHeight;
        renderChatDynamics(this.conversationMessages);
      }, () => {
        this.conversationMessages = null;
        this.publishObservation();
        renderChatDynamics([]);
        this.setStatus('Mesajele nu au putut fi încărcate.');
      });
    this.unsubEvents = onSnapshot(query(collection(db, 'conversation_sessions', room.roomId, 'events'),
      where('type', 'in', ['pulse_revealed', 'guess_revealed'])), { includeMetadataChanges: true }, snapshot => {
      this.conversationEvents = snapshot.metadata.fromCache ? null :
        snapshot.docs.map(item => ({ ...item.data(), id: item.id }));
      this.publishObservation();
    }, () => {
      this.conversationEvents = null;
      this.publishObservation();
      this.setStatus(local('Rezultatele jocurilor nu au putut fi citite.', 'Game results could not be loaded.'));
    });
    this.unsubRoom = onSnapshot(doc(db, 'conversation_sessions', room.roomId),
      { includeMetadataChanges: true }, snapshot => {
      const data = snapshot.data();
      if (!data || data.status !== 'active') { this.closeView('Conversația s-a încheiat.'); return; }
      this.room = { ...data, roomId: room.roomId };
      this.renderExtension();
      this.roomServerConfirmed = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
      this.renderAnalysisConsent();
      this.publishObservation();
      this.usedSparkIds = data.promptIds || [];
      this.renderSparks();
      this.renderInteraction();
      if (data.activePulseId !== this.pulse?.roundId) this.loadPulse();
      if (data.activeGuessId !== this.guess?.gameId) this.loadGuess();
    }, () => this.setStatus('Starea conversației nu a putut fi citită.'));
    this.clockTimer = setInterval(() => {
      if (!this.room) return;
      const serverNow = Date.now() + this.serverOffsetMs;
      if (!this.streakCheckpointDone && serverNow - this.room.startedAtMs >= 5 * 60000 &&
          serverNow >= this.streakCheckpointNextAt) {
        this.streakCheckpointNextAt = serverNow + 30000;
        this.resume().then(ok => { if (ok && this.roomId === room.roomId) this.streakCheckpointDone = true; });
      }
      const left = Math.max(0, Math.ceil((this.room.endsAtMs - Date.now() - this.serverOffsetMs) / 1000));
      node('active-timer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
      if (['offered', 'open'].includes(this.pulse?.status) && this.pulse.expiresAtMs <= Date.now() + this.serverOffsetMs) this.renderPulse();
      if (this.guess && this.guess.expiresAtMs <= Date.now() + this.serverOffsetMs) this.renderGuess();
      if (!left) this.resume();
    }, 1000);
    this.loadPulse();
    this.loadGuess();
  },

  async openEncryptedRoom(room) {
    if (this.roomId === room.roomId && this.encryptedSession) {
      this.room = { ...this.room, ...room }; this.renderExtension(); return;
    }
    if (this.encryptedOpeningRoomId === room.roomId) return;
    this.cleanupRoom();
    const roomId = room.roomId, uid = this.uid;
    this.roomId = roomId; this.room = room; this.encryptedOpeningRoomId = roomId;
    node('local-chat-view').classList.add('e2ee-pilot-room');
    show('local-chat-view', true);
    node('messages-area').replaceChildren();
    node('conversation-game-panel').hidden = true;
    this.setStatus(local('Conversație text criptată pe dispozitive. Jocurile și scorurile nu sunt active în acest pilot.',
      'Device-encrypted text chat. Games and scores are not active in this pilot.'));
    this.renderExtension();
    try {
      const session = await openEncryptedConversation({ uid, room, localCrypto: this.localCrypto,
        onMessages: messages => {
          if (this.roomId !== roomId || this.uid !== uid) return;
          const area = node('messages-area'); area.replaceChildren();
          for (const message of messages) {
            const bubble = document.createElement('div');
            bubble.className = `message-bubble ${message.senderUid === uid ? 'msg-me' : 'msg-partner'}`;
            bubble.textContent = message.body;
            area.append(bubble);
          }
          area.scrollTop = area.scrollHeight;
        },
        onError: () => this.setStatus(local('Istoricul local nu a putut fi afișat.',
          'Local history could not be displayed.')) });
      if (this.roomId !== roomId || this.uid !== uid) { session.close(); return; }
      this.encryptedSession = session;
      this.encryptedOpeningRoomId = null;
      this.unsubRoom = onSnapshot(doc(db, 'conversation_sessions', roomId),
        { includeMetadataChanges: true }, snapshot => {
          const data = snapshot.data();
          if (!data || data.status !== 'active') { this.closeView(local('Conversația s-a încheiat.',
            'Conversation ended.')); return; }
          if (data.encryptionMode !== 'e2ee-v1') {
            this.closeView(local('Modul de criptare s-a schimbat; conversația a fost închisă.',
              'Encryption mode changed; conversation closed.')); return;
          }
          this.room = { ...data, roomId };
          this.renderExtension();
        }, () => this.setStatus(local('Starea camerei nu poate fi verificată.',
          'Room state cannot be verified.')));
      this.clockTimer = setInterval(() => {
        if (this.roomId !== roomId || !this.room) return;
        const now = Date.now() + this.serverOffsetMs;
        const left = Math.max(0, Math.ceil((this.room.endsAtMs - now) / 1000));
        node('active-timer').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
        if (!left || (now - this.room.startedAtMs >= 5 * 60000 && !this.streakCheckpointDone &&
            now >= this.streakCheckpointNextAt)) {
          this.streakCheckpointNextAt = now + 30000;
          void this.resume().then(ok => { if (ok && this.roomId === roomId) this.streakCheckpointDone = true; });
        }
      }, 1000);
    } catch (_) {
      if (this.roomId === roomId) {
        this.cleanupRoom();
        this.setMatchStatus(local('Camera criptată nu s-a deschis. Nu a fost trimis niciun mesaj necriptat.',
          'Encrypted room could not open. No plaintext message was sent.'));
      }
    }
  },

  async loadPulse() {
    if (!this.roomId) return;
    const roomId = this.roomId;
    try {
      const state = await call('getConversationPulseV2', { roomId });
      if (roomId !== this.roomId) return;
      this.syncClock(state.serverNowMs);
      this.catalog = state.catalog; this.usedQuestionIds = state.usedQuestionIds;
      this.sparks = state.sparks; this.usedSparkIds = state.usedSparkIds;
      this.answered = state.answered; this.pulse = state.pulse;
      this.interaction = state.interaction;
      this.renderInteraction();
      this.renderSparks();
      this.unsubPulse?.(); this.unsubPulse = null;
      if (this.pulse) this.unsubPulse = onSnapshot(doc(db, 'conversation_sessions', roomId, 'pulses', this.pulse.roundId),
        snapshot => {
          const previousStatus = this.pulse?.status;
          this.pulse = snapshot.data() || null; this.renderPulse();
          if (previousStatus !== 'revealed' && this.pulse?.status === 'revealed') this.refreshSharedChoices();
        },
        () => this.setPulseStatus('Jocul nu a putut fi actualizat.'));
      this.renderPulse();
      if (['offered', 'open'].includes(this.pulse?.status)) this.setGameMode('together', true);
    } catch (error) { this.setPulseStatus('Jocul nu este disponibil acum.'); }
  },
  renderSparks() {
    const target = node('conversation-spark-content');
    if (!target) return;
    target.replaceChildren();
    const available = this.sparks.filter(item => !this.usedSparkIds.includes(item.id));
    if (!available.length) {
      const message = document.createElement('p');
      message.textContent = this.sparks.length ? 'Ați folosit toate întrebările de pornire.' : 'Se încarcă întrebările…';
      target.append(message); return;
    }
    const language = window.LanguageProvider?.currentLang === 'en' ? 'en' : 'ro';
    const wrapper = document.createElement('div'); wrapper.className = 'pulse-spark';
    const select = document.createElement('select'); select.setAttribute('aria-label', 'Întrebare de pornire');
    available.forEach(item => {
      const option = document.createElement('option'); option.value = item.id; option.textContent = item.text[language];
      select.append(option);
    });
    wrapper.append(select, button('Trimite întrebarea', () => this.sendSpark(select.value)));
    target.append(wrapper);
  },
  async sendSpark(promptId) {
    if (!this.roomId) return;
    const language = window.LanguageProvider?.currentLang === 'en' ? 'en' : 'ro';
    const operation = this.pendingSpark?.promptId === promptId && this.pendingSpark?.roomId === this.roomId
      ? this.pendingSpark : { roomId: this.roomId, promptId, language };
    this.pendingSpark = operation;
    try {
      const result = await call('sendConversationPromptV2', operation);
      if (result.accepted === false) { this.closeView('Conversația s-a încheiat.'); return; }
      this.pendingSpark = null;
      this.usedSparkIds = [...new Set([...this.usedSparkIds, promptId])];
      this.renderSparks();
    } catch (error) { this.setStatus('Întrebarea nu a fost trimisă. Reîncearcă.'); }
  },
  renderSharedChoices(summary) {
    if (summary) this.renderInteraction();
  },
  renderInteraction() {
    const data = this.interaction?.coverage || {};
    const messages = this.room?.messageCount || data.messages || 0;
    node('dynamic-compatibility-container').textContent = data.answeredTogether
      ? local(`${data.sharedChoices} din ${data.answeredTogether} alegeri comune în Răspundem amândoi.`,
        `${data.sharedChoices} of ${data.answeredTogether} shared choices in Answer Together.`)
      : local('Alegerile comune vor apărea după primele runde complete.', 'Shared choices will appear after completed rounds.');
    renderChatDynamics(this.conversationMessages);
    const stats = node('dynamic-stats-container'); stats.replaceChildren();
    for (const [label, value] of [
      [local('Mesaje', 'Messages'), messages],
      [local('Întrebări împreună', 'Answered together'), data.answeredTogether || 0],
      [local('Runde de descoperire', 'Discovery rounds'), data.discoveryRounds || 0],
      [local('Ghicite din prima', 'First-try guesses'), data.firstTryDiscoveries || 0],
    ]) {
      const row = document.createElement('div'); row.className = 'stat-item';
      const name = document.createElement('span'); name.className = 'stat-left'; name.textContent = label;
      const amount = document.createElement('strong'); amount.className = 'stat-right'; amount.textContent = String(value);
      row.append(name, amount); stats.append(row);
    }
    if (this.guessSummary?.completedRounds) for (const direction of this.guessSummary.directions || []) {
      const label = direction.ownerUid === this.uid
        ? local('Partenerul m-a descoperit', 'Partner discovered me')
        : local('Eu am descoperit partenerul', 'I discovered my partner');
      const row = document.createElement('div'); row.className = 'stat-item';
      const name = document.createElement('span'); name.className = 'stat-left'; name.textContent = label;
      const amount = document.createElement('strong'); amount.className = 'stat-right'; amount.textContent = String(direction.completed);
      row.append(name, amount); stats.append(row);
    }
  },
  async refreshSharedChoices() {
    const roomId = this.roomId;
    if (!roomId) return;
    try {
      const state = await call('getConversationPulseV2', { roomId });
      if (roomId === this.roomId) { this.interaction = state.interaction; this.renderInteraction(); }
    } catch (error) { /* Keep the last confirmed summary; a retry follows on the next round. */ }
  },
  renderPulse() {
    const content = node('conversation-pulse-content');
    if (!content) return;
    content.replaceChildren();
    const current = this.pulse;
    const question = this.catalog.find(item => item.id === current?.questionId);
    const expired = ['offered', 'open'].includes(current?.status) && current.expiresAtMs <= Date.now() + this.serverOffsetMs;
    if (!current || ['revealed', 'expired', 'skipped', 'cancelled', 'declined'].includes(current.status) || expired) {
      if (current?.status === 'revealed' && question) {
        const own = current.choices?.find(item => item.uid === this.uid);
        const partner = current.choices?.find(item => item.uid !== this.uid);
        const label = id => question.choices.find(choice => choice.id === id)?.[language() === 'en' ? 'labelEn' : 'label'] || '—';
        const result = document.createElement('p'); result.className = 'pulse-result';
        result.textContent = `${current.sameChoice ? local('Aceeași alegere', 'Same choice') : local('Alegeri diferite', 'Different choices')} · ${local('Tu', 'You')}: ${label(own?.choiceId)} · ${local('Partener', 'Partner')}: ${label(partner?.choiceId)}`;
        content.append(result);
      }
      const next = this.catalog.find(item => !this.usedQuestionIds.includes(item.id));
      if (next) {
        this.setPulseStatus(local('Alegeți aceeași întrebare, apoi răspundeți separat.', 'Choose one question, then answer separately.'));
        content.append(button(`${local('Invită la întrebare', 'Invite to answer')}: ${language() === 'en' ? next.promptEn : next.prompt}`, () => this.startPulse(next.id)));
      } else this.setPulseStatus(local('Ați parcurs toate întrebările din această sesiune.', 'You have completed this session’s questions.'));
      return;
    }
    if (!question) return;
    const title = document.createElement('p'); title.className = 'pulse-question'; title.textContent = language() === 'en' ? question.promptEn : question.prompt;
    content.append(title);
    if (current.status === 'offered') {
      const inviter = current.inviterUid === this.uid;
      this.setPulseStatus(inviter ? local('Invitația a fost trimisă. Așteptăm partenerul.', 'Invitation sent. Waiting for your partner.')
        : local('Partenerul te invită să răspundeți amândoi.', 'Your partner invites you to answer together.'));
      const actions = document.createElement('div'); actions.className = 'pulse-actions';
      if (!inviter) actions.append(button(local('Acceptă', 'Accept'), () => this.respondPulse('accept')),
        button(local('Refuză', 'Decline'), () => this.respondPulse('decline')));
      else actions.append(button(local('Anulează', 'Cancel'), () => this.skipPulse()));
      content.append(actions); return;
    }
    this.setPulseStatus(this.answered ? local('Ai răspuns. Așteptăm alegerea partenerului.', 'You answered. Waiting for your partner.')
      : local('Alege un răspuns. Rămâne privat până răspundeți amândoi.', 'Choose an answer. It stays private until you both answer.'));
    const choices = document.createElement('div'); choices.className = 'pulse-choices';
    const confirm = button(local('Confirmă', 'Confirm'), () => this.answerPulse(this.selectedPulseChoiceId), true);
    question.choices.forEach(choice => {
      const item = button(language() === 'en' ? choice.labelEn : choice.label, () => {
        this.selectedPulseChoiceId = choice.id;
        choices.querySelectorAll('button').forEach(child => child.classList.toggle('is-selected', child === item));
        confirm.disabled = false;
      }, this.answered);
      choices.append(item);
    });
    const actions = document.createElement('div'); actions.className = 'pulse-actions';
    if (!this.answered) actions.append(confirm);
    actions.append(button(local('Sari peste', 'Skip'), () => this.skipPulse()));
    content.append(choices, actions);
  },
  async respondPulse(action) {
    if (!this.roomId || !this.pulse) return;
    try {
      const result = await call('advanceConversationPulseV2', { action, roomId: this.roomId, roundId: this.pulse.roundId });
      if (result.accepted === false && result.reason === 'pulse-expired') {
        this.pulse = result.pulse; this.renderPulse(); return;
      }
      if (result.accepted === false) { this.closeView(local('Conversația s-a încheiat.', 'Conversation ended.')); return; }
      this.pulse = result.pulse; this.renderPulse();
    } catch (error) { this.setPulseStatus(local('Nu am putut confirma. Încearcă din nou.', 'Could not confirm. Try again.')); }
  },
  async startPulse(questionId) {
    if (!this.roomId) return;
    const operation = this.pendingPulseStart?.questionId === questionId && this.pendingPulseStart?.roomId === this.roomId
      ? this.pendingPulseStart : { roomId: this.roomId, roundId: crypto.randomUUID(), questionId };
    this.pendingPulseStart = operation;
    try {
      const result = await call('advanceConversationPulseV2', {
        action: 'start', ...operation,
      });
      if (result.accepted === false) { this.closeView('Conversația s-a încheiat.'); return; }
      this.pendingPulseStart = null;
      this.pulse = result.pulse; this.answered = false;
      this.loadPulse();
    } catch (error) { this.setPulseStatus(local('Întrebarea nu a pornit. Reîncearcă.', 'The question did not start. Try again.')); this.loadPulse(); }
  },
  async answerPulse(choiceId) {
    if (!this.roomId || !this.pulse || this.answered || !choiceId) return;
    try {
      const result = await call('advanceConversationPulseV2', {
        action: 'answer', roomId: this.roomId, roundId: this.pulse.roundId, choiceId,
      });
      if (result.accepted === false) { this.closeView('Conversația s-a încheiat.'); return; }
      this.pulse = result.pulse; this.answered = result.answered;
      if (this.pulse?.status === 'revealed') notifyConversationChanged(this.uid);
      this.renderPulse();
    } catch (error) { this.setPulseStatus(local('Răspunsul nu a fost salvat. Încearcă din nou.', 'Your answer was not saved. Try again.')); this.loadPulse(); }
  },
  async skipPulse() {
    if (!this.roomId || !this.pulse) return;
    try {
      const result = await call('advanceConversationPulseV2', {
        action: 'skip', roomId: this.roomId, roundId: this.pulse.roundId,
      });
      if (result.accepted === false) { this.closeView('Conversația s-a încheiat.'); return; }
      this.pulse = result.pulse; this.renderPulse();
    } catch (error) { this.setPulseStatus(local('Nu am putut sări întrebarea. Încearcă din nou.', 'Could not skip the question. Try again.')); this.loadPulse(); }
  },

  async loadGuess() {
    if (!this.roomId) return;
    const roomId = this.roomId;
    try {
      const state = await call('getConversationGuessV2', { roomId });
      if (roomId !== this.roomId) return;
      this.syncClock(state.serverNowMs);
      this.guess = state.game; this.guessCatalog = state.catalog;
      this.guessUsedQuestionIds = state.usedQuestionIds; this.myGuessAnswerId = state.myAnswerId;
      this.guessSummary = state.summary;
      this.interaction = state.interaction; this.renderInteraction();
      this.unsubGuess?.(); this.unsubGuess = null;
      if (this.guess) this.unsubGuess = onSnapshot(doc(db, 'conversation_sessions', roomId, 'guess_games', this.guess.gameId),
        snapshot => {
          const prior = this.guess?.status;
          this.guess = snapshot.data() || null;
          this.renderGuess();
          if (prior !== 'revealed' && this.guess?.status === 'revealed') this.loadGuess();
        }, () => this.setGuessStatus(local('Jocul nu a putut fi actualizat.', 'Could not update the game.')));
      this.renderGuess();
      if (['offered', 'guessing', 'hintPending', 'secondGuess'].includes(this.guess?.status)) this.setGameMode('guess', true);
    } catch (error) { this.setGuessStatus(local('Descoperă-mă nu este disponibil acum.', 'Discover Me is unavailable now.')); }
  },
  renderGuess() {
    const target = node('conversation-guess-content'); if (!target) return;
    target.replaceChildren();
    const game = this.guess;
    const question = this.guessCatalog.find(item => item.id === game?.questionId);
    const expired = game && game.expiresAtMs <= Date.now() + this.serverOffsetMs;
    if (!game || ['revealed', 'expired', 'skipped', 'declined', 'cancelled'].includes(game.status) || expired) {
      if (game?.status === 'revealed' && question) {
        const result = document.createElement('p'); result.className = 'pulse-result';
        result.textContent = `${local('Răspuns', 'Answer')}: ${choiceLabel(question, game.answerId)} · ${
          game.outcome === 'first_try' ? local('ghicit din prima', 'guessed on first try') :
          game.outcome === 'after_hint' ? local('ghicit la a doua încercare', 'guessed on second try') :
          game.outcome === 'second_try' ? local('ghicit la a doua încercare', 'guessed on second try') :
          local('nu a fost ghicit', 'not guessed')}`;
        target.append(result);
        const prompt = document.createElement('p');
        prompt.textContent = local('Ce îți place cel mai mult la alegerea asta?', 'What do you like most about that choice?');
        target.append(prompt);
      }
      const next = this.guessCatalog.find(item => !this.guessUsedQuestionIds.includes(item.id));
      this.setGuessStatus(next ? local('Alege o întrebare despre tine. Partenerul va ghici.', 'Choose a question about yourself. Your partner will guess.')
        : local('Ai folosit toate întrebările tale. Partenerul poate începe o rundă.', 'You used all your questions. Your partner can start a round.'));
      if (next) {
        const title = document.createElement('p'); title.className = 'pulse-question'; title.textContent = next.prompt[language()];
        const choices = document.createElement('div'); choices.className = 'pulse-choices';
        const confirm = button(local('Invită partenerul', 'Invite your partner'), () => this.startGuess(next.id, this.selectedGuessAnswerId), true);
        next.choices.forEach(choice => {
          const item = button(choice[language()], () => {
            this.selectedGuessAnswerId = choice.id;
            choices.querySelectorAll('button').forEach(child => child.classList.toggle('is-selected', child === item));
            confirm.disabled = false;
          }); choices.append(item);
        });
        const actions = document.createElement('div'); actions.className = 'pulse-actions'; actions.append(confirm);
        target.append(title, choices, actions);
      }
      return;
    }
    if (!question) return;
    const owner = game.ownerUid === this.uid;
    const title = document.createElement('p'); title.className = 'pulse-question';
    title.textContent = owner ? question.prompt[language()] : local(`Ce răspuns a ales partenerul? ${question.prompt.ro}`, `What did your partner choose? ${question.prompt.en}`);
    target.append(title);
    if (game.status === 'offered') {
      this.setGuessStatus(owner ? local('Invitația a fost trimisă. Răspunsul tău rămâne ascuns.', 'Invitation sent. Your answer stays hidden.')
        : local('Partenerul te invită să-i ghicești alegerea.', 'Your partner invites you to guess their choice.'));
      const actions = document.createElement('div'); actions.className = 'pulse-actions';
      if (!owner) actions.append(button(local('Acceptă', 'Accept'), () => this.advanceGuess('accept')),
        button(local('Refuză', 'Decline'), () => this.advanceGuess('decline')));
      else actions.append(button(local('Anulează', 'Cancel'), () => this.advanceGuess('skip')));
      target.append(actions); return;
    }
    if (owner) {
      this.setGuessStatus(local('Partenerul ghicește. Răspunsul tău rămâne ascuns până la dezvăluire.',
        'Your partner is guessing. Your answer stays hidden until reveal.'));
      target.append(button(local('Anulează runda', 'Cancel round'), () => this.advanceGuess('skip')));
      return;
    }
    this.setGuessStatus(['secondGuess', 'hintPending'].includes(game.status)
      ? local('A doua și ultima încercare.', 'Second and final attempt.')
      : local('Prima încercare. Răspunsul rămâne ascuns.', 'First attempt. The answer is hidden.'));
    const choices = document.createElement('div'); choices.className = 'pulse-choices';
    const confirm = button(local('Confirmă ghicirea', 'Confirm guess'), () => this.advanceGuess('guess', { choiceId: this.selectedGuessChoiceId }), true);
    for (const optionId of game.optionIds) {
      const item = button(choiceLabel(question, optionId), () => {
        this.selectedGuessChoiceId = optionId;
        choices.querySelectorAll('button').forEach(child => child.classList.toggle('is-selected', child === item));
        confirm.disabled = false;
      }, game.attempts?.some(attempt => attempt.choiceId === optionId));
      choices.append(item);
    }
    const actions = document.createElement('div'); actions.className = 'pulse-actions';
    actions.append(confirm, button(local('Sari peste', 'Skip'), () => this.advanceGuess('skip')));
    target.append(choices, actions);
  },
  async startGuess(questionId, answerId) {
    if (!this.roomId || !questionId || !answerId) return;
    const operation = this.pendingGuessStart?.roomId === this.roomId && this.pendingGuessStart.questionId === questionId &&
      this.pendingGuessStart.answerId === answerId ? this.pendingGuessStart
      : { roomId: this.roomId, gameId: crypto.randomUUID(), questionId, answerId };
    this.pendingGuessStart = operation;
    try {
      const result = await call('advanceConversationGuessV2', { action: 'start', ...operation });
      if (result.accepted === false) { this.closeView(local('Conversația s-a încheiat.', 'Conversation ended.')); return; }
      this.pendingGuessStart = null; this.guess = result.game; this.myGuessAnswerId = answerId;
      this.setGameMode('guess', true); this.loadGuess();
    } catch (error) { this.setGuessStatus(local('Runda nu a pornit. Încearcă din nou.', 'Could not start the round. Try again.')); this.loadGuess(); }
  },
  async advanceGuess(action, extras = {}) {
    if (!this.roomId || !this.guess) return;
    try {
      const result = await call('advanceConversationGuessV2', { action, roomId: this.roomId, gameId: this.guess.gameId, ...extras });
      if (result.accepted === false && result.reason === 'game-expired') {
        this.guess = result.game; this.renderGuess(); return;
      }
      if (result.accepted === false) { this.closeView(local('Conversația s-a încheiat.', 'Conversation ended.')); return; }
      this.guess = result.game; this.selectedGuessChoiceId = null; this.renderGuess();
      if (this.guess?.status === 'revealed') { notifyConversationChanged(this.uid); this.loadGuess(); }
    } catch (error) { this.setGuessStatus(local('Acțiunea nu a fost confirmată. Încearcă din nou.', 'Action was not confirmed. Try again.')); this.loadGuess(); }
  },

  async sendMessage() {
    if (localE2eePilotRequested()) {
      const input = node('message-input'), text = input?.value.trim();
      if (!text || this.sending) return;
      if (!this.encryptedSession || !this.roomId) {
        this.setStatus(local('Canalul criptat nu este pregătit.', 'Encrypted channel is not ready.'));
        return;
      }
      this.sending = true;
      try {
        await this.encryptedSession.send(text);
        input.value = '';
        notifyConversationChanged(this.uid);
        this.setStatus('');
      } catch (_) {
        this.setStatus(local('Trimiterea sau salvarea locală nu a fost confirmată. Nu retrimite automat mesajul.',
          'Send or local save was not confirmed. Do not automatically resend the message.'));
      } finally { this.sending = false; }
      return;
    }
    const input = node('message-input'), text = input?.value.trim();
    if (!text || !this.roomId || this.sending) return;
    this.sending = true;
    const operation = this.pendingMessage?.roomId === this.roomId && this.pendingMessage?.text === text
      ? this.pendingMessage : { roomId: this.roomId, messageId: crypto.randomUUID(), text };
    this.pendingMessage = operation;
    try {
      const result = await call('sendConversationMessageV2', operation);
      if (result.accepted) { input.value = ''; this.pendingMessage = null; notifyConversationChanged(this.uid); }
      else this.setStatus('Conversația s-a încheiat; mesajul nu a fost trimis.');
    } catch (error) { this.setStatus('Mesajul nu a fost trimis. Încearcă din nou.'); }
    finally { this.sending = false; }
  },
  async endSession() {
    if (!this.roomId) return;
    const roomId = this.roomId;
    try {
      await call('endConversationV2', { roomId });
      if (roomId === this.roomId) { notifyConversationChanged(this.uid); this.closeView('Ai părăsit conversația.'); }
    }
    catch (error) { this.setStatus('Nu am putut încheia conversația. Încearcă din nou.'); }
  },
  async report() {
    const reason = document.querySelector('input[name="report_reason"]:checked')?.value;
    if (!reason) { this.setStatus('Selectează un motiv pentru raportare.'); return; }
    await this.moderate('report', reason);
  },
  async block() { await this.moderate('block'); },
  async moderate(action, reason) {
    if (!this.roomId) return;
    const roomId = this.roomId;
    const operation = this.pendingModeration?.action === action && this.pendingModeration?.reason === reason
      ? this.pendingModeration : { action, reason, operationId: crypto.randomUUID() };
    this.pendingModeration = operation;
    try {
      await call('moderateConversationV2', { roomId, operationId: operation.operationId, action, reason });
      this.pendingModeration = null;
      if (roomId === this.roomId) this.closeView(action === 'block' ? 'Utilizatorul a fost blocat.' : 'Raportul a fost înregistrat.');
    } catch (error) { this.setStatus('Acțiunea nu a fost confirmată. Reîncearcă.'); }
  },

  closeView(message) { this.cleanupRoom(); this.requestId = null; this.setStatus(message); this.exitCallback?.(); },
  cleanupRoom() {
    clearContextualRoom(this.uid, this.roomId);
    this.encryptedSession?.close(); this.encryptedSession = null;
    this.encryptedOpeningRoomId = null;
    node('local-chat-view')?.classList.remove('e2ee-pilot-room');
    for (const key of ['unsubRoom', 'unsubMessages', 'unsubEvents', 'unsubPulse', 'unsubGuess']) { this[key]?.(); this[key] = null; }
    clearInterval(this.clockTimer); this.clockTimer = null;
    this.roomId = null; this.room = null; this.pulse = null; this.guess = null; this.answered = false;
    this.extensionPanelOpen = false; this.extensionBusy = false; this.extensionError = null;
    this.pendingExtensionOffer = null; show('chat-extend-trigger', false); show('chat-extension-panel', false);
    this.roomServerConfirmed = false; this.consentPending = false; this.renderAnalysisConsent();
    this.streakCheckpointDone = false; this.streakCheckpointNextAt = 0;
    this.interaction = null; this.myGuessAnswerId = null; this.guessSummary = null;
    this.conversationMessages = null;
    this.conversationEvents = null;
    this.pendingMessage = null; this.pendingPulseStart = null; this.pendingGuessStart = null; this.pendingModeration = null;
    this.pendingSpark = null;
    show('local-chat-view', false); show('leave-chat-modal', false); show('report-user-modal', false);
    closeChatEmojiPicker();
  },
  cleanup() {
    clearInterval(this.queueTimer); this.queueTimer = null;
    this.cleanupRoom(); this.requestId = null;
    show('matchmaking-overlay', false);
  },
};
