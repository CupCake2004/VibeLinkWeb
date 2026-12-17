import { app, auth, db } from '../login/firebase-config.js';
import {directEmulatorConfig} from '../analysis/direct-base/main-app/gate.mjs';
import {directPilotRequested,directQaOwner} from '../analysis/direct-base/pilot/gate.mjs';
import { EmailAuthProvider, GoogleAuthProvider, onAuthStateChanged,
  reauthenticateWithCredential, reauthenticateWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { collection, doc, getDocFromServer, onSnapshot, orderBy, query, where } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';
import { notifyConversationChanged } from '../conversation-flow.runtime.mjs';
import { bindChatActivityView, renderChatDynamics } from './chat-activity-view.mjs';
import { mountAnonymousActivities } from './anonymous-activities.mjs';
import { dailyLimitState, filterExplicit, loadChatPreferences } from './chat-preferences.mjs';
import { countEmoji } from './conversation-catalog.mjs';
import { toggleChatEmojiPicker, closeChatEmojiPicker } from './chat-emoji-picker.mjs';
import { clearDialogueOwner, clearDialogueRoom, publishConfirmedDialogue } from '../analysis/analysis-session.runtime.mjs';
import { clearContextualOwner, clearContextualRoom, publishContextualCandidates } from '../analysis/contextual-session.runtime.mjs';
import { localE2eePilotRequested, mainEncryptedAnalysisRequested } from '../crypto/e2ee-gate.mjs';
import { finishConversationForAnalysis } from '../crypto/finalize-structural-conversation.mjs';
import { uploadAccountFacts } from '../analysis/account-facts-sync.mjs';
import { SHARED_SEMANTIC_PROTOCOL,submitSharedSemanticTranscript,summaryFromServer } from '../analysis/indicators/semantic-v2-summary.mjs';
import { createOptimisticStructuralSend } from './structural-web-optimistic.mjs';
import { acceptsEncryptedHomeState } from './encrypted-home-route.mjs';
import { stopLocalQwenModel } from '../analysis/qwen-semantic-evaluator.mjs';
import { createIncrementalContextualEvaluator } from '../analysis/incremental-contextual-evaluator.mjs';
import { e2eePilotSemanticEvaluator } from '../analysis/e2ee-semantic-candidates.mjs';
import {stableContextualPilotRequested} from '../analysis/stable-contextual-pilot.mjs';
import { openEncryptedConversation } from '../crypto/encrypted-conversation-session.mjs?v=20261116-direct-datamessage1';
import { clearPilotSendDiagnostics, recordPilotSendFailure, safePilotCode,
  safePilotMessage } from '../crypto/e2ee-safe-diagnostics.mjs';
import { loadFactualOverview } from '../analytics/analytics.factual.mjs';
import { recordStructuralQaRoom, requireStructuralMatchHistory, structuralQaChatRequested, structuralQaOrigin,
  structuralQaOwner, structuralQaRoomIds, structuralQaRoomAllowed, verifiedObservationQaRoom,
  verifiedObservationQaReceiptScope, verifiedObservationsCloudQaRequested,
  deviceObservationQaRoom, deviceObservationsCloudQaRequested } from '../app/structural-cloud-qa.mjs';
import {chooseVerifiedQaResumeEnd,finalizeBeforeGenericRetention,finishVerifiedQaRoom,matchingVerifiedQaDigest} from '../analysis/indicators/verified-observations-cloud-qa.mjs';
import {traceForVerifiedQaRoom} from '../analysis/indicators/verified-observations-trace.mjs';

// The general site keeps legacy chat by default. Local development or the
// admitted encrypted Home can select this UI. Server commands still enforce
// grants and App Check. Never fall back to legacy rooms when a V2 call fails.
const functions = getFunctions(app, 'us-central1');
const call = async (name, data = {}) => {
  if(directEmulatorConfig()){
    const runtime=globalThis.__VIBELINK_DIRECT_RUNTIME__;
    if(!runtime)throw Error('direct-emulator-runtime-missing');
    return runtime.conversationCommand(name,data);
  }
  return (await httpsCallable(functions, name)(data)).data;
};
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
  pendingRoomFinalization: null,
  pendingRoomDrain: null,
  encryptedSession: null, encryptedOpeningRoomId: null,
  encryptedHome: null, initialHomeRecovery: null, encryptedHomeReady: false,
  mainEncryptedSend: null, mainSummaryRoomId: null,
  e2eeSecurity: null, e2eeVerificationBusy: false,
  qwenWarmRoomId: null,
  e2eeAnalysisEvaluator: null,
  e2eeSelectedSemanticEvaluator: null,
  recoveryMode: null, recoveryBusy: false,
  structuralQaCapture: null,
  directPostanalysis: null,
  directPilotClient: null,

  // Uses the existing endSession → closeView → cleanupRoom/finalization path.
  // Identity and room are supplied only by the authenticated emulator runtime.
  bindDirectDevelopment({uid,room,contentStore,client,onClosed,drain=Promise.resolve(),finishDevelopmentRoom=null}) {
    if(!directEmulatorConfig()||auth.currentUser?.uid!==uid||room.developmentOnly!==true)throw Error('direct-controller-development-only');
    this.uid=uid;this.roomId=room.roomId;this.room=room;this.roomServerConfirmed=true;
    this.localCrypto={contentStore,finishRoom:id=>finishDevelopmentRoom?finishDevelopmentRoom(id):contentStore.finishRoom(id)};
    this.directPostanalysis=client;this.exitCallback=onClosed;this.pendingRoomDrain=drain;
    this.encryptedSession={close:()=>drain};
    node('btn-leave-forced').onclick=()=>this.endSession();
    node('btn-open-leave-modal').onclick=()=>{show('chat-options-dropdown',false);show('leave-chat-modal',true);};
    node('btn-cancel-leave').onclick=()=>show('leave-chat-modal',false);
    node('chat-options-btn').onclick=()=>node('chat-options-dropdown').classList.toggle('hidden');
    show('chat-options-dropdown',false);show('leave-chat-modal',false);
    for(const b of node('chat-options-dropdown').querySelectorAll('button'))if(b.id!=='btn-open-leave-modal')b.hidden=true;
    show('local-chat-view',true);
  },

  init(callback, {encryptedHome=null} = {}) {
    this.exitCallback = callback;
    // Pin the chosen mode even if Auth changes before this module loads.
    // Losing the admitted UID must never switch this instance to plaintext.
    this.encryptedHome = encryptedHome?.kind==='encrypted' ? encryptedHome : null;
    this.initialHomeRecovery = this.encryptedHome?.recovery??null;
    this.encryptedHomeReady = false;
    if(['127.0.0.1','localhost'].includes(location.hostname)&&new URLSearchParams(location.search).get('structuralQa')==='1'){
      void import('../../tools/qa/structural-live-capture.mjs').then(({mountStructuralQaCapture,structuralQaRequested})=>{
        if(structuralQaRequested(location)&&!this.structuralQaCapture)
          this.structuralQaCapture=mountStructuralQaCapture(this,{getAuthenticatedUid:()=>auth.currentUser?.uid});
      }).catch(()=>{});
    }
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
    // In the encrypted product chat these open the server-verified games panel;
    // the older plaintext games stay only for development rooms.
    const openGames = (tool, legacy) => () => {
      show('chat-options-dropdown', false);
      if (this.anonymousActivities) this.anonymousActivities.show(tool); else this.setGameMode(legacy, true);
    };
    node('menu-open-questions').onclick = openGames('icebreak', 'together');
    node('menu-open-together').onclick = openGames('ab', 'together');
    node('menu-open-guess').onclick = openGames('guess', 'guess');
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
    if (node('e2ee-pilot-retry')) node('e2ee-pilot-retry').onclick = () => {
      this.clearPilotRecovery();
      if (this.localCrypto?.transportReady) {
        if(this.encryptedHome)void this.resumeEncryptedHome(this.uid,this.cryptoGeneration);
        else void this.resume();
      }
      else if (this.uid) void this.prepareLocalCrypto(this.uid, this.cryptoGeneration);
    };
    node('e2ee-identity-recovery-form').onsubmit = event => {
      event.preventDefault(); void this.submitIdentityRecovery();
    };
    node('e2ee-recovery-cancel').onclick = () => this.hideIdentityRecovery();
    const replaceIdentity = node('e2ee-pilot-replace-identity');
    if (replaceIdentity && this.encryptedChatRequested()) {
      // Recovery is shown only when encrypted chat cannot start on this device (see showDeviceRecovery).
      replaceIdentity.hidden = true;
      replaceIdentity.textContent = local('Am schimbat dispozitivul: recuperează criptarea', 'I changed devices: recover encryption');
      replaceIdentity.onclick = () => {
        if (!this.uid || this.roomId || this.requestId) {
          this.setMatchStatus(local('Încheie conversația sau căutarea înainte de înlocuirea identității.',
            'End the conversation or search before replacing the identity.'));
          return;
        }
        this.showIdentityRecovery('replace');
      };
    }
    document.querySelectorAll('.time-btn').forEach(item => {
      item.onclick = () => this.startMatchmaking(Number(item.dataset.time));
    });
    node('cancel-time-btn').onclick = () => { show('time-selection-overlay', false); this.exitCallback?.(); };
    node('send-btn').onclick = () => this.sendMessage();
    node('e2ee-verify-open').onclick = () => {
      node('e2ee-verify-panel').hidden = false;
      node('e2ee-verify-open').setAttribute('aria-expanded', 'true');
    };
    node('e2ee-verify-close').onclick = () => {
      node('e2ee-verify-panel').hidden = true;
      node('e2ee-verify-open').setAttribute('aria-expanded', 'false');
    };
    node('e2ee-verify-form').onsubmit = event => {
      event.preventDefault(); void this.confirmPeerIdentity();
    };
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
      const owner=user?.uid&&(!this.encryptedHome||(
        user.uid===this.encryptedHome.uid))?user.uid:null;
      if (owner === this.uid) return;
      this.encryptedHomeReady = false;
      if(!owner)this.initialHomeRecovery=null;
      this.structuralQaCapture?.reset();
      this.directPilotClient?.detach();this.directPilotClient=null;
      if(!this.encryptedHome)stopLocalQwenModel();
      clearDialogueOwner();
      clearContextualOwner();
      this.cryptoGeneration += 1;
      this.clearMainAnalysisHandoff();
      this.mainSummaryRoomId = null;
      this.hideIdentityRecovery();
      const priorCrypto = this.localCrypto; this.localCrypto = null;
      const pendingFinalization = this.pendingRoomFinalization;
      this.unsubWallet?.(); this.unsubWallet = null;
      this.cleanup();
      const pendingDrain = this.pendingRoomDrain;
      if (priorCrypto) void Promise.allSettled([pendingFinalization, pendingDrain])
        .then(() => priorCrypto.close()).catch(() => null);
      this.uid = owner;
      this.walletAvailable = 30; this.renderDurationChoices();
      if (this.uid) {
        if (this.encryptedChatRequested()) void this.prepareLocalCrypto(this.uid, this.cryptoGeneration);
        this.unsubWallet = onSnapshot(doc(db, 'conversation_wallets', this.uid), snapshot => {
          this.walletAvailable = snapshot.exists() ? snapshot.data().availableMinutes : 30;
          this.renderDurationChoices(); this.renderExtension();
        }, () => this.setMatchStatus(local('Time Bank nu poate fi verificat acum.', 'Time Bank cannot be checked now.')));
        if (!this.encryptedChatRequested()) this.resume();
      }
    });
  },

  encryptedChatRequested() { return Boolean(this.encryptedHome) || localE2eePilotRequested(); },

  async resumeEncryptedHome(uid,generation) {
    if(!uid||this.polling||uid!==this.uid||auth.currentUser?.uid!==uid||generation!==this.cryptoGeneration)return;
    const confirmed=await this.resume();
    if(uid===this.uid&&auth.currentUser?.uid===uid&&generation===this.cryptoGeneration){
      this.encryptedHomeReady=confirmed===true;this.encryptedReadyChanged();
    }
  },
  encryptedReadyChanged() {
    if(!this.encryptedHomeReady||!this.awaitingReady)return;
    this.awaitingReady=false;clearTimeout(this.awaitingReadyTimer);this.renderDurationChoices();
  },

  async prepareLocalCrypto(uid, generation) {
    if(this.encryptedHome&&(this.encryptedHome.uid!==uid||auth.currentUser?.uid!==uid))return;
    if (structuralQaOrigin() && (!structuralQaChatRequested() || !structuralQaOwner(uid))) return;
    document.body.dataset.e2eePilotStatus = 'loading';
    try {
      const { openLocalE2eeClient } = await import('../vendor/open-e2ee-10.1.0/conversation-e2ee.mjs?v=20261203-analysis-handoff');
      const { createFirebaseConversationE2eeRelay } = await import('../crypto/firebase-conversation-e2ee-relay.mjs?v=20261013-omit-undefined');
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      const admission = this.encryptedHome?.uid===uid ? this.initialHomeRecovery : null;
      this.initialHomeRecovery=null;
      const state = admission ?? await call('getConversationE2eeRecoveryStatePilot');
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      if (Number.isSafeInteger(state.generation))
        document.body.dataset.e2eePilotGeneration = String(state.generation);
      if (state.reauthenticationRequired) {
        document.body.dataset.e2eePilotStatus = 'reauthentication-required';
        if (this.encryptedHome) { void this.restartSignIn(); return; }
        this.showIdentityRecovery('reauth');
        return;
      }
      const relay = createFirebaseConversationE2eeRelay(uid);
      const localCrypto = await openLocalE2eeClient({ uid, relay,
        generation: state.generation });
      if (generation !== this.cryptoGeneration || uid !== this.uid) { await localCrypto.close(); return; }
      if (!localCrypto.transportReady) { await localCrypto.close(); throw new Error('e2ee-key-sync-failed'); }
      // Rooms with pseudonyms use a relay whose SDK address is the room alias.
      localCrypto.roomRelay = address => createFirebaseConversationE2eeRelay(uid, address);
      this.localCrypto = localCrypto;
      if(directPilotRequested()&&directQaOwner(uid)){
        const {installDirectPilot}=await import('../analysis/direct-base/pilot/runtime.mjs');
        if(generation!==this.cryptoGeneration||uid!==this.uid)return;
        this.directPilotClient?.detach();
        this.directPilotClient=installDirectPilot({uid,contentStore:localCrypto.contentStore,isCurrent:()=>uid===this.uid&&generation===this.cryptoGeneration&&auth.currentUser?.uid===uid});
      }
      document.body.dataset.e2eePilotStatus = 'relay-keys-ready';
      // Ready silently: no technical status on the product Home.
      this.setMatchStatus('');
      if(this.encryptedHome)await this.resumeEncryptedHome(uid,generation);
      else void this.resume();
    } catch (error) {
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      document.body.dataset.e2eePilotStatus = 'unavailable';
      const safeCause = safePilotCode(error?.cause);
      const code = safeCause === 'unknown' ? 'local-preflight-failed' : safeCause;
      document.body.dataset.e2eePilotFailure = code;
      const failureStage = error?.message === 'e2ee-key-sync-failed'
        ? 'server-key-sync' : error?.message === 'e2ee-account-already-open'
          ? 'account-lock' : 'local-client';
      document.body.dataset.e2eePilotFailureStage = failureStage;
      document.body.dataset.e2eePilotFailureType = safeCause;
      const failureDetail = safePilotMessage(error?.message);
      document.body.dataset.e2eePilotFailureDetail = failureDetail;
      console.warn('E2EE pilot setup failed:', failureStage, failureDetail);
      this.setMatchStatus(code === 'e2ee-identity-change-requires-recovery'
        ? local('Pregătim conversațiile pe acest dispozitiv.',
          'Preparing conversations on this device.')
        : failureStage === 'server-key-sync'
        ? local('Cheile E2EE nu s-au sincronizat cu serverul (' + code + '). Pilotul este oprit; nu trimite mesaje necriptate.',
          'E2EE keys did not sync with the server (' + code + '). The pilot is stopped and will not send plaintext messages.')
        : local('Criptarea locală nu a pornit (' + code + '). Pilotul nu trimite mesaje necriptate.',
          'Local encryption did not start (' + code + '). The pilot will not send plaintext messages.'));
      if (code === 'e2ee-identity-change-requires-recovery') void this.switchToThisDevice(uid, generation);
    }
  },
  // The account moved to another device since this browser signed in: like an expired session,
  // go to the ordinary sign-in page. After signing in, the device switch happens automatically.
  async restartSignIn() {
    if (this.restartingSignIn) return;
    this.restartingSignIn = true;
    try { await signOut(auth); } catch { /* the sign-in page is shown anyway */ }
    location.href = '/login/index.html';
  },
  // Product flow: conversations are temporary, so a new browser simply becomes the account's
  // encrypted device. No form. The server requires a sign-in from the last 5 minutes and an
  // idle account; older sessions (the previous device) must sign in again.
  async switchToThisDevice(uid, generation) {
    if (this.deviceSwitchBusy || generation !== this.cryptoGeneration || uid !== this.uid) return;
    this.deviceSwitchBusy = true;
    this.setMatchStatus('');
    try {
      const user = auth.currentUser;
      if (user?.uid !== uid) return;
      const authTime = Number((await user.getIdTokenResult()).claims.auth_time);
      if (!Number.isSafeInteger(authTime) || Date.now() / 1000 - authTime > 240) {
        await this.restartSignIn();
        return;
      }
      if (this.localCrypto) { const active = this.localCrypto; this.localCrypto = null; await active.close(); }
      const { replaceLostE2eeIdentity } = await import('../crypto/e2ee-identity-recovery.mjs');
      const { openLocalE2eeClient } = await import('../vendor/open-e2ee-10.1.0/conversation-e2ee.mjs?v=20261203-analysis-handoff');
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      await replaceLostE2eeIdentity({ uid, reauthenticate: async () => {},
        getState: () => call('getConversationE2eeRecoveryStatePilot'),
        openCandidate: next => openLocalE2eeClient({ uid, generation: next, identityCandidate: true }),
        replace: input => call('replaceConversationE2eeIdentityPilot', { ...input, mode: 'device-switch' }) });
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      this.deviceSwitchBusy = false;
      await this.prepareLocalCrypto(uid, generation);
    } catch (error) {
      if (generation !== this.cryptoGeneration || uid !== this.uid) return;
      const code = error?.details?.reason === 'e2ee-recovery-requires-idle-account' ? error.details.reason : 'device-switch-failed';
      document.body.dataset.e2eeDeviceSwitchFailure = code;
      // Only the one case the user can act on is shown; other failures retry on the next start.
      if (code === 'e2ee-recovery-requires-idle-account') {
        const panel = node('e2ee-pilot-recovery'), label = node('e2ee-pilot-recovery-message');
        if (panel) panel.hidden = false;
        if (label) label.textContent = local('Ai o conversație activă pe alt dispozitiv. Încheie-o acolo, apoi revino.',
          'You have an active conversation on another device. End it there, then come back.');
      }
    } finally { this.deviceSwitchBusy = false; }
  },

  hideIdentityRecovery() {
    this.recoveryMode = null;
    const form = node('e2ee-identity-recovery-form');
    if (form) { form.hidden = true; form.reset(); }
    if (node('e2ee-recovery-status')) node('e2ee-recovery-status').textContent = '';
  },
  showIdentityRecovery(mode) {
    if (!['replace', 'reauth'].includes(mode) || !this.encryptedChatRequested()) return;
    this.recoveryMode = mode;
    const form = node('e2ee-identity-recovery-form');
    const user = auth.currentUser;
    const hasPassword = user?.providerData?.some(provider => provider.providerId === 'password');
    const hasGoogle = user?.providerData?.some(provider => provider.providerId === 'google.com');
    const supported = hasPassword || hasGoogle;
    node('e2ee-recovery-ack').checked = false;
    node('e2ee-recovery-password-label').hidden = !hasPassword;
    node('e2ee-recovery-password').hidden = !hasPassword;
    node('e2ee-recovery-password').required = Boolean(hasPassword);
    node('e2ee-identity-recovery-copy').textContent = mode === 'replace'
      ? local('Recuperarea creează chei de criptare noi pentru acest cont. Folosește-o doar dacă ai schimbat sau pierdut dispozitivul. Confirmă contul; conversațiile vechi nu mai pot fi citite pe noul dispozitiv.',
        'Recovery creates new encryption keys for this account. Use it only if you changed or lost your device. Confirm your account; old conversations cannot be read on the new device.')
      : local('Contul tău a fost folosit pe alt dispozitiv. Confirmă contul pentru a continua conversațiile aici.',
        'Your account was used on another device. Confirm your account to continue your conversations here.');
    node('e2ee-recovery-ack-copy').textContent = mode === 'replace'
      ? local('Înțeleg că mesajele vechi nu pot fi recuperate și că sesiunile autentificate anterior vor fi blocate.',
        'I understand that old messages cannot be recovered and previously authenticated sessions will be blocked.')
      : local('Confirm că vreau să folosesc conversațiile pe acest dispozitiv.', 'I confirm I want to use conversations on this device.');
    node('e2ee-recovery-submit').textContent = mode === 'replace'
      ? local('Recuperează criptarea', 'Recover encryption')
      : local('Continuă aici', 'Continue here');
    node('e2ee-recovery-cancel').textContent = local('Anulează', 'Cancel');
    node('e2ee-recovery-submit').disabled = !supported;
    node('e2ee-recovery-status').textContent = supported ? '' : local(
      'Acest tip de cont nu are reautentificare disponibilă aici. Folosește mai întâi metodele de recuperare a contului, apoi revino.',
      'This account type cannot reauthenticate here. Use account recovery methods first, then return.');
    form.hidden = false;
  },
  async submitIdentityRecovery() {
    if (this.recoveryBusy || !this.recoveryMode || !node('e2ee-recovery-ack').checked ||
        !this.uid || this.roomId || this.requestId) {
      node('e2ee-recovery-status').textContent = local(
        'Confirmă opțiunea și încheie orice conversație înainte de recuperare.',
        'Confirm the choice and end any active conversation before recovery.');
      return;
    }
    const uid = this.uid, mode = this.recoveryMode, user = auth.currentUser;
    if (user?.uid !== uid) return;
    const passwordInput = node('e2ee-recovery-password');
    const password = passwordInput.value;
    delete document.body.dataset.e2eePilotRecoveryStage;
    delete document.body.dataset.e2eePilotRecoveryFailure;
    const hasPassword = user.providerData?.some(provider => provider.providerId === 'password');
    const hasGoogle = user.providerData?.some(provider => provider.providerId === 'google.com');
    const reauthenticate = async () => {
      if (auth.currentUser?.uid !== uid) throw new Error('account-changed');
      if (hasPassword && user.email && password)
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      else if (hasGoogle) await reauthenticateWithPopup(user, new GoogleAuthProvider());
      else throw new Error('e2ee-reauthentication-unavailable');
      if (auth.currentUser?.uid !== uid) throw new Error('account-changed');
      await auth.currentUser.getIdToken(true);
    };
    this.recoveryBusy = true;
    node('e2ee-recovery-submit').disabled = true;
    node('e2ee-recovery-status').textContent = local('Verificăm identitatea…', 'Verifying your identity…');
    let replacementSubmitted = false;
    let closedActiveCrypto = false;
    let recoveryStage = 'reauthentication';
    try {
      if (mode === 'replace') {
        // A Google popup must open while this submit still has user activation.
        // Importing the recovery modules first can trigger the popup blocker.
        await reauthenticate();
        recoveryStage = 'closing-current-key';
        // The Signal store holds an exclusive per-account browser lock. Release
        // the current generation before opening the isolated next-generation
        // candidate; never delete the old local store as part of this test.
        if (this.localCrypto) {
          const activeCrypto = this.localCrypto;
          this.localCrypto = null;
          closedActiveCrypto = true;
          await activeCrypto.close();
        }
        recoveryStage = 'loading-recovery-code';
        const { replaceLostE2eeIdentity } = await import('../crypto/e2ee-identity-recovery.mjs');
        const { openLocalE2eeClient } = await import('../vendor/open-e2ee-10.1.0/conversation-e2ee.mjs?v=20261203-analysis-handoff');
        const result = await replaceLostE2eeIdentity({ uid, reauthenticate: async () => {},
          getState: () => {
            recoveryStage = 'reading-generation';
            return call('getConversationE2eeRecoveryStatePilot');
          },
          openCandidate: generation => {
            recoveryStage = 'creating-candidate';
            return openLocalE2eeClient({ uid, generation, identityCandidate: true });
          },
          onBeforeReplace: () => { recoveryStage = 'submitting-replacement'; replacementSubmitted = true; },
          replace: input => call('replaceConversationE2eeIdentityPilot', input) });
        recoveryStage = 'waiting-for-fresh-auth';
        // Replacement invalidates the session that performed it. A second
        // reauthentication must occur after the server's auth-time cutoff.
        const waitMs = Math.min(6000, Math.max(0,
          (result.minimumAuthTimeSec * 1000) - Date.now() + 1000));
        if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
        passwordInput.value = '';
        document.body.dataset.e2eePilotStatus = 'reauthentication-required';
        this.showIdentityRecovery('reauth');
        node('e2ee-recovery-status').textContent = local(
          'Identitatea nouă este înregistrată. Confirmă încă o dată contul pentru a activa cheile.',
          'The new identity is registered. Confirm your account once more to activate its keys.');
        return;
      }
      await reauthenticate();
      recoveryStage = 'opening-new-keys';
      passwordInput.value = '';
      this.hideIdentityRecovery();
      document.body.dataset.e2eePilotStatus = 'loading';
      await this.prepareLocalCrypto(uid, this.cryptoGeneration);
    } catch (error) {
      // A network timeout could follow a committed replacement. Reloading
      // reads the authoritative generation; never resend automatically.
      passwordInput.value = '';
      if (this.recoveryMode === 'reauth') this.showIdentityRecovery('reauth');
      node('e2ee-recovery-status').textContent = replacementSubmitted ? local(
        'Rezultatul înlocuirii nu este sigur. Reîncarcă pagina pentru a citi generația confirmată; nu retrimite cererea.',
        'The replacement outcome is uncertain. Reload to read the confirmed generation; do not resubmit.') : recoveryStage === 'reauthentication' ? local(
        'Reautentificarea nu a reușit. Verifică metoda de conectare și încearcă din nou.',
        'Reauthentication failed. Check your sign-in method and try again.') : local(
        'Confirmarea contului sau pregătirea cheilor nu a reușit. Verifică datele și încearcă din nou.',
        'Account confirmation or key preparation failed. Check the details and try again.');
      const safeCode = safePilotCode(error?.code);
      document.body.dataset.e2eePilotRecoveryStage = recoveryStage;
      document.body.dataset.e2eePilotRecoveryFailure = safeCode !== 'unknown'
        ? safeCode : safePilotMessage(error?.message);
      if (mode === 'replace' && closedActiveCrypto && !replacementSubmitted &&
          auth.currentUser?.uid === uid)
        void this.prepareLocalCrypto(uid, this.cryptoGeneration);
    } finally {
      this.recoveryBusy = false;
      if (this.recoveryMode && !(mode === 'replace' && replacementSubmitted && this.recoveryMode === 'replace'))
        node('e2ee-recovery-submit').disabled = false;
    }
  },
  setStatus(message) { if (node('chat-send-status')) node('chat-send-status').textContent = message; },
  clearPilotRecovery() {
    const panel = node('e2ee-pilot-recovery');
    if (panel) panel.hidden = true;
    this.showDeviceRecovery(false);
  },
  showDeviceRecovery(visible) {
    const button = node('e2ee-pilot-replace-identity');
    if (button) button.hidden = true; // device switching is automatic
  },
  failEncryptedRoom(message, error, stage = 'room-open') {
    // A room can be active on the server even when this device cannot open it.
    // Never leave both the chat and the dashboard hidden after a local failure.
    const detail = safePilotMessage(error?.message);
    document.body.dataset.e2eePilotFailureStage = stage;
    document.body.dataset.e2eePilotRoomFailure = detail;
    console.warn('E2EE pilot room did not open:', stage, detail);
    this.cleanupRoom();
    this.exitCallback?.();
    const panel = node('e2ee-pilot-recovery');
    if (panel) panel.hidden = false;
    const label = node('e2ee-pilot-recovery-message');
    if (label) label.textContent = message;
    this.showDeviceRecovery(true);
  },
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
  openTimeSelection() {
    if(this.encryptedHome&&this.roomId)return;
    if(this.encryptedHome&&(!this.uid||auth.currentUser?.uid!==this.uid)){this.exitCallback?.();return;}
    if(this.encryptedHome&&!this.encryptedHomeReady){
      // No message: open the picker, keep the durations disabled and finish preparing in the background.
      this.clearPilotRecovery();this.setMatchStatus('');
      document.querySelectorAll('.time-btn').forEach(item=>{item.disabled=true;});
      show('time-selection-overlay',true);this.awaitingReady=true;
      clearTimeout(this.awaitingReadyTimer);
      this.awaitingReadyTimer=setTimeout(()=>{if(this.awaitingReady){this.awaitingReady=false;show('time-selection-overlay',false);this.exitCallback?.();}},25000);
      if(document.body.dataset.e2eePilotStatus!=='loading'&&!this.deviceSwitchBusy){
        if(this.localCrypto?.transportReady)void this.resumeEncryptedHome(this.uid,this.cryptoGeneration);
        else void this.prepareLocalCrypto(this.uid,this.cryptoGeneration);
      }
      return;
    }
    this.clearPilotRecovery();this.setMatchStatus('');this.renderDurationChoices();show('time-selection-overlay',true);
    this.applyDailyLimit();
  },
  // Achievements for the encrypted chat: each confirmed own message counts once,
  // also after a reload (a per-account watermark of the last counted message).
  recordMessageAchievements(uid, roomId, messages) {
    const engine = window.AchievementEngine;
    if (!engine || !uid || !roomId || !Array.isArray(messages)) return;
    const key = `vibelink_ach_wm_${uid}`;
    let mark = null;
    try { mark = JSON.parse(localStorage.getItem(key) || 'null'); } catch { return; }
    const since = mark?.roomId === roomId && Number.isFinite(mark.at) ? mark.at : 0;
    let latest = since;
    messages.forEach((message, index) => {
      if (message?.senderUid !== uid || !Number.isFinite(message.sentAtMs) || message.sentAtMs <= since) return;
      latest = Math.max(latest, message.sentAtMs);
      engine.increment('msg_sent', 1);
      const emoji = countEmoji(String(message.body ?? ''));
      if (emoji) engine.increment('expressive', emoji);
      const previous = messages[index - 1];
      if (previous && previous.senderUid !== uid && message.sentAtMs - previous.sentAtMs <= 3000) engine.increment('lightning', 1);
      const hour = new Date(message.sentAtMs).getHours();
      if (hour >= 22 || hour < 5) engine.increment('night_owl', 1);
      else if (hour < 9) engine.increment('early_bird', 1);
    });
    if (latest > since) try { localStorage.setItem(key, JSON.stringify({ roomId, at: latest })); } catch { /* counted once this session */ }
  },
  // In-app notifications respect Settings > Notifications (category and quiet hours).
  // Never include message text: messages are end-to-end encrypted.
  backgroundNotice(tag, title, body) {
    try { window.VibeLinkNotifications?.notify?.({ category: 'messages', title, body, tag }); } catch { /* optional */ }
  },
  notifyPartnerMessages(uid, roomId, messages) {
    if (!Array.isArray(messages)) return;
    const partnerIds = messages.filter(message => message?.senderUid && message.senderUid !== uid).map(message => message.id);
    if (this.partnerSeen?.roomId !== roomId) { this.partnerSeen = { roomId, ids: new Set(partnerIds) }; return; }
    const fresh = partnerIds.filter(id => !this.partnerSeen.ids.has(id));
    fresh.forEach(id => this.partnerSeen.ids.add(id));
    if (fresh.length && document.hidden) this.backgroundNotice(`message-${roomId}`,
      local('Mesaj nou', 'New message'), local('Partenerul anonim ți-a scris.', 'Your anonymous partner wrote to you.'));
  },
  recordRoomAchievements(uid, roomId, room) {
    const engine = window.AchievementEngine;
    if (!engine || !uid || !Number.isSafeInteger(room?.startedAtMs)) return;
    const key = `vibelink_ach_room_${uid}`;
    try { if (localStorage.getItem(key) === roomId) return; localStorage.setItem(key, roomId); } catch { return; }
    const end = Number.isSafeInteger(room.endedAtMs) ? room.endedAtMs : Date.now() + this.serverOffsetMs;
    const minutes = Math.floor(Math.max(0, end - room.startedAtMs) / 60000);
    if (minutes > 0) { engine.increment('time_traveler', minutes); engine.recordMax?.('marathon', minutes); }
  },
  // Settings > Daily limit: a new conversation does not start once today's
  // limit is reached. A conversation already in progress is never interrupted.
  applyDailyLimit() {
    const limit = dailyLimitState();
    if (!limit.exceeded) return false;
    document.querySelectorAll('.time-btn').forEach(item => { item.disabled = true; });
    this.setMatchStatus(local(
      `Ai atins limita zilnică de ${limit.limitMinutes} min pe care ai setat-o. O poți schimba din Setări › Limită zilnică.`,
      `You reached the ${limit.limitMinutes}-minute daily limit you set. You can change it in Settings › Daily limit.`));
    return true;
  },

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
    if (this.encryptedHome && this.applyDailyLimit()) return;
    const uid=this.uid,generation=this.cryptoGeneration;
    if(this.encryptedHome&&(!this.encryptedHomeReady||this.polling||auth.currentUser?.uid!==uid||
      this.encryptedHome.uid!==uid||this.roomId||this.pendingRoomFinalization)){
      this.setMatchStatus(local('Așteaptă verificarea ultimei conversații înainte de a porni alta.',
        'Wait for the last conversation to be checked before starting another.'));
      return;
    }
    const encrypted = this.encryptedChatRequested();
    if (structuralQaOrigin()) {
      const owner = this.uid;
      if (this.structuralQaPreflightInFlight) return;
      this.structuralQaPreflightInFlight = true;
      try {
        if (!structuralQaChatRequested() || owner !== auth.currentUser?.uid) throw new Error('structural-qa-owner-not-current');
        const planned = structuralQaRoomIds(owner);
        if (planned.length >= (deviceObservationsCloudQaRequested()?1:3) || this.roomId) throw new Error('structural-qa-room-limit');
        if (!deviceObservationsCloudQaRequested()) {
          const facts = await loadFactualOverview((cursor, generation) => {
            if (!structuralQaOwner(owner) || owner !== auth.currentUser?.uid || owner !== this.uid)
              throw new Error('structural-qa-owner-not-current');
            return call('getConversationAnalysisPageV2', { cursor, generation });
          },{receiptScope:verifiedObservationQaReceiptScope()});
          if (!structuralQaOwner(owner) || owner !== auth.currentUser?.uid || owner !== this.uid)
            throw new Error('structural-qa-owner-not-current');
          requireStructuralMatchHistory(facts, planned);
        }
      } catch {
        this.setMatchStatus(local('Proba QA este oprită: accesul sau istoricul nu permit următoarea cameră.',
          'QA trial stopped: access or history does not allow the next room.'));
        return;
      } finally { this.structuralQaPreflightInFlight = false; }
    }
    if (encrypted && !this.localCrypto?.transportReady) {
      this.setMatchStatus(local('Mai încearcă o dată în câteva secunde.',
        'Try again in a few seconds.'));
      return;
    }
    this.setMatchStatus(''); this.setMatchStatus('', true);
    show('time-selection-overlay', false); show('matchmaking-overlay', true);
    this.requestId ||= crypto.randomUUID();
    try {
      const state = await call(encrypted ? 'startConversationE2eePilot' : 'startConversationV2',
        { requestId: this.requestId, durationMinutes, mode: 'anonymous' });
      if(this.encryptedHome&&(uid!==this.uid||auth.currentUser?.uid!==uid||generation!==this.cryptoGeneration))return;
      this.applyState(state);
    } catch (error) {
      if(this.encryptedHome&&(uid!==this.uid||auth.currentUser?.uid!==uid||generation!==this.cryptoGeneration))return;
      const code = typeof error?.code === 'string' &&
        /^functions\/[a-z-]{1,40}$/u.test(error.code) ? error.code : 'functions/unknown';
      const reason = typeof error?.details?.reason === 'string' &&
        /^[a-z0-9-]{1,64}$/u.test(error.details.reason) ? error.details.reason : 'unknown';
      document.body.dataset.conversationV2StartFailure = `${code}:${reason}`;
      console.warn('Conversation V2 start rejected:', code, reason);
      this.setMatchStatus(local('Căutarea nu a pornit. Încearcă din nou.', 'Search could not start. Try again.'), false);
      show('matchmaking-overlay', false); show('time-selection-overlay', true);
    }
  },
  async resume() {
    if (!this.uid || this.polling) return false;
    if (structuralQaOrigin() && (!structuralQaChatRequested() || !structuralQaOwner(this.uid))) return false;
    const uid = this.uid, authGeneration=this.cryptoGeneration;
    this.polling = true;
    try {
      const state = await call('resumeConversationV2');
      if (uid !== this.uid || (this.encryptedHome&&
        (auth.currentUser?.uid!==uid||authGeneration!==this.cryptoGeneration)))return false;
      const qaEnd=chooseVerifiedQaResumeEnd(state,id=>this.observationQaContext(uid,id));
      const endedThroughView=Boolean(qaEnd&&this.roomId===qaEnd.roomId);
      // Do not let applyState's generic cleanup win over the opted-in
      // resolver when authenticated resume learns about the end first.
      if(endedThroughView){
        this.syncClock(state.serverNowMs);
        this.room=qaEnd.room;this.roomServerConfirmed=true;
        this.closeView(local('Conversația s-a încheiat.','Conversation ended.'),true,'resume');
      }else this.applyState(state);
      if (this.encryptedChatRequested() && this.localCrypto?.contentStore) {
        const localCrypto=this.localCrypto,generation=this.cryptoGeneration;
        const activeRoomId = state.status === 'active' && state.room?.status === 'active' &&
          state.room.encryptionMode === 'e2ee-v1' ? state.room.roomId : null;
        const endedRoom = state.room?.status === 'ended' && state.room.encryptionMode === 'e2ee-v1'
          ? state.room : null;
        const semanticContext = this.semanticContextForRoom(endedRoom, true);
        const semanticByRoom = semanticContext
          ? new Map([[endedRoom.roomId, semanticContext]]) : new Map();
        await this.pendingRoomDrain;
        const finalization=this.pendingRoomFinalization;
        if(await finalization===false&&this.encryptedHome)return false;
        if(uid!==this.uid||generation!==this.cryptoGeneration||localCrypto!==this.localCrypto)return false;
        if (this.mainAnalysisEnabled()) {
          if (endedRoom && this.mainSummaryRoomId !== endedRoom.roomId){
            const finished=await this.finishMainAnalysis(endedRoom, localCrypto, uid, generation);
            if(!finished&&this.encryptedHome)return false;
          }
          if (uid!==this.uid || auth.currentUser?.uid!==uid || generation!==this.cryptoGeneration || localCrypto!==this.localCrypto)
            return false;
          if (!activeRoomId && !this.roomId && !['queued','active'].includes(state.status))
            await localCrypto.retainOnlyRoom(null, undefined, undefined, { discardUnconfirmed:true });
          if(this.encryptedHome&&uid===this.uid&&auth.currentUser?.uid===uid&&generation===this.cryptoGeneration){
            this.encryptedHomeReady=true;this.encryptedReadyChanged();
          }
          return true;
        }
        let directCaptured=null;
        if(endedRoom&&this.directPilotClient&&(await this.localCrypto.contentStore.list(endedRoom.roomId)).length){try{directCaptured=await this.directPilotClient.capture({room:endedRoom,roomId:endedRoom.roomId});}catch(e){this.directPilotClient.failCapture(e.message);throw e;}}
        await finalizeBeforeGenericRetention(endedThroughView?null:qaEnd,
          end=>this.finishSelectedObservationForRoom(end,localCrypto,uid,generation,'resume',traceForVerifiedQaRoom(uid,end.roomId)),
          ()=>localCrypto.retainOnlyRoom(activeRoomId,semanticByRoom,id=>traceForVerifiedQaRoom(uid,id)));
        if(directCaptured)await this.directPilotClient.submit(directCaptured);
      }
      return true;
    }
    catch (error) {
      if(this.encryptedHome&&(uid!==this.uid||auth.currentUser?.uid!==uid||authGeneration!==this.cryptoGeneration))
        return false;
      const reason = typeof error?.details?.reason === 'string' &&
        /^[a-z0-9-]{1,64}$/u.test(error.details.reason) ? error.details.reason : 'unknown';
      const code = typeof error?.code === 'string' &&
        /^functions\/[a-z-]{1,40}$/u.test(error.code) ? error.code : 'functions/unknown';
      document.body.dataset.conversationV2ResumeFailure = `${code}:${reason}`;
      console.warn('Conversation V2 resume rejected:', code, reason);
      this.setMatchStatus(local('Nu am putut verifica starea conversației. Reîncearcă.',
        'Could not verify the conversation state. Try again.'), true);
      if (this.encryptedChatRequested() && !this.roomId) {
        const panel = node('e2ee-pilot-recovery');
        if (panel) panel.hidden = false;
        const label = node('e2ee-pilot-recovery-message');
        if (label) label.textContent = local('Conversația nu poate fi reluată acum. Reîncearcă.',
          'The conversation cannot be resumed now. Try again.');
      }
      return false;
    }
    finally { this.polling = false; }
  },
  applyState(state) {
    if(this.encryptedHome&&!acceptsEncryptedHomeState(state,this.uid,this.encryptedHome.product===true))
      throw new Error('ordinary-encrypted-room-not-current');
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
    if(this.encryptedHome&&state.room?.status==='ended'&&state.room.encryptionMode==='e2ee-v1'){
      const room=state.room;
      if(this.roomId&&this.roomId!==room.roomId)throw new Error('ended-room-id-mismatch');
      if(this.mainSummaryRoomId===room.roomId||(!this.roomId&&this.pendingRoomFinalization))return;
      this.roomId=room.roomId;this.room=room;this.roomServerConfirmed=true;
      this.closeView(local('Conversația s-a încheiat.','Conversation ended.'),true,'resume');
      return;
    }
    if (state.status === 'active' && state.room?.status === 'active') {
      if (this.encryptedChatRequested() && state.room.encryptionMode === 'e2ee-v1' &&
          this.localCrypto?.transportReady) {
        this.requestId = state.requestId;
        void this.openEncryptedRoom(state.room);
      } else if (state.room.encryptionMode === 'e2ee-v1' || this.encryptedChatRequested()) {
        this.failEncryptedRoom(local('Conversația nu s-a putut deschide. Reîncearcă.',
          'The conversation could not open. Try again.'),
        new Error('encryption-mode-or-keys-not-ready'), 'room-preflight');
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
    const uid=this.uid,generation=this.cryptoGeneration;
    try {
      const state=await call('cancelConversationV2', { requestId: this.requestId });
      if(this.encryptedHome&&(uid!==this.uid||uid!==auth.currentUser?.uid||generation!==this.cryptoGeneration))return;
      this.applyState(state);
    }
    catch (error) { this.setMatchStatus('Nu am putut opri căutarea. Reîncearcă.', true); }
  },

  publishObservation() {
    if (this.mainAnalysisEnabled()) return;
    if (this.uid && this.roomId && this.room?.participants?.includes(this.uid)) {
      const input = { roomId: this.roomId, ownerUid: this.uid,
        participants: this.room.participants, messages: this.conversationMessages,
        events: this.conversationEvents };
      publishConfirmedDialogue(input);
      clearContextualRoom(this.uid, this.roomId);
      if(directPilotRequested() || structuralQaOrigin())return;
      if (this.roomServerConfirmed && Array.isArray(this.conversationMessages) &&
          this.room.analysisConsent?.schemaVersion === 1 &&
          this.room.participants.every(uid => this.room.analysisConsent.grants?.[uid] === true)) {
        const consent = { serverConfirmed: true, roomId: this.roomId,
          participants: [...this.room.participants], analysisConsent: structuredClone(this.room.analysisConsent) };
        const pending = this.room.encryptionMode === 'e2ee-v1'
          ? publishContextualCandidates({ ...input, consent }, this.e2eeAnalysisEvaluator)
          : publishContextualCandidates({ ...input, consent });
        void pending.then(result => {
          if (result && this.uid === input.ownerUid && this.roomId === input.roomId && node('e2ee-analysis-progress'))
            node('e2ee-analysis-progress').textContent = local(
              `Analiză locală în curs · ${result.coverage.evaluableOpportunities} schimburi observate. Scorurile așteaptă validarea.`,
              `On-device analysis · ${result.coverage.evaluableOpportunities} exchanges observed. Scores await validation.`);
        }).catch(() => {
          clearContextualRoom(input.ownerUid, input.roomId);
          if (this.uid === input.ownerUid && this.roomId === input.roomId && node('e2ee-analysis-progress'))
            node('e2ee-analysis-progress').textContent = local('Analiza locală nu este disponibilă acum. Mesajele rămân criptate.',
              'On-device analysis is unavailable right now. Messages remain encrypted.');
        });
      }
    }
  },

  renderAnalysisConsent() {
    const control = node('menu-analysis-consent');
    if (!control) return;
    if (this.mainAnalysisEnabled()) {
      control.hidden = control.disabled = true;
      const toggle = node('e2ee-analysis-consent-toggle');
      if (toggle) toggle.hidden = toggle.disabled = true;
      const progress = node('e2ee-analysis-progress');
      if (progress) progress.textContent = '';
      return;
    }
    if (structuralQaOrigin()) {
      control.hidden = true; control.disabled = true;
      const toggle = node('e2ee-analysis-consent-toggle');
      if (toggle) { toggle.hidden = true; toggle.disabled = true; }
      return;
    }
    if(directPilotRequested()){
      control.hidden=true;control.disabled=true;
      const notice=document.querySelector('.e2ee-pilot-note [data-i18n="chat_e2ee_pilot_note"],.e2ee-pilot-note [data-i18n="pilot_chat_note"]');
      if(notice){notice.setAttribute('data-i18n','pilot_chat_note');notice.textContent=window.LanguageProvider?.getText('pilot_chat_note')||'';}
      if(node('e2ee-analysis-consent-toggle'))node('e2ee-analysis-consent-toggle').hidden=true;
      if(node('e2ee-analysis-progress'))node('e2ee-analysis-progress').textContent=window.LanguageProvider?.getText('pilot_wait')||'';
      return;
    }
    const state = this.room?.analysisConsent;
    const valid = !state || (state.schemaVersion === 1 && Number.isSafeInteger(state.revision) &&
      state.revision >= 0 && state.grants && typeof state.grants === 'object');
    const own = valid && state?.grants?.[this.uid] === true;
    const both = own && this.room?.participants?.every(uid => state.grants[uid] === true);
    if (this.room?.encryptionMode === 'e2ee-v1' && (!both || !this.roomServerConfirmed)) {
      this.e2eeAnalysisEvaluator?.clear(); clearContextualRoom(this.uid, this.roomId);
      if (node('e2ee-analysis-progress')) node('e2ee-analysis-progress').textContent = local(
        'Analiza se face pe dispozitiv numai după permisiunea ambilor participanți.',
        'Analysis runs on this device only after both participants opt in.');
    }
    const consentToggle = node('e2ee-analysis-consent-toggle');
    if (consentToggle) {
      consentToggle.disabled = !this.roomId || !this.roomServerConfirmed || !valid || this.consentPending;
      consentToggle.textContent = own ? local('Oprește analiza locală', 'Stop on-device analysis') :
        local('Permite analiza locală', 'Allow on-device analysis');
      consentToggle.setAttribute('aria-pressed', String(!!own));
      consentToggle.onclick = () => this.updateAnalysisConsent();
    }
    if (both && this.roomServerConfirmed && this.room?.status === 'active' &&
        this.room.encryptionMode === 'e2ee-v1' && this.roomId &&
        this.qwenWarmRoomId !== this.roomId) {
      this.qwenWarmRoomId = this.roomId;
      if(stableContextualPilotRequested())void this.e2eeSelectedSemanticEvaluator?.initialize?.().catch(()=>null);
      else void import('../analysis/qwen-semantic-evaluator.mjs').then(module => {
        if (module.localQwenPilotRequested()) return module.warmLocalQwenModel();
        return null;
      }).catch(() => {
        // A failed model load cannot unlock a rule-based substitute or retain
        // ended-room plaintext. Finalization records an unavailable candidate.
      });
    }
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
    if(this.mainAnalysisEnabled() || directPilotRequested() || structuralQaOrigin())return;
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
    const structural = structuralQaOrigin();
    if (structural) {
      try {
        if (!structuralQaChatRequested() || auth.currentUser?.uid !== this.uid) throw new Error('structural-qa-owner-not-current');
        recordStructuralQaRoom(this.uid, room); // This room came from the authenticated V2 callable.
      } catch (error) {
        this.failEncryptedRoom(local('Camera nu aparține probei QA.', 'This room is not part of the QA trial.'), error, 'structural-qa-pair');
        return;
      }
    }
    if (this.roomId === room.roomId && this.encryptedSession) {
      this.room = { ...this.room, ...room }; this.renderExtension(); return;
    }
    if (this.encryptedOpeningRoomId === room.roomId) return;
    this.cleanupRoom();
    const roomId = room.roomId, uid = this.uid;
    const main = this.mainAnalysisEnabled();
    if(main)this.clearMainAnalysisHandoff();
    this.roomId = roomId; this.room = room; this.encryptedOpeningRoomId = roomId;
    const selectedSemanticEvaluator = main || directPilotRequested() || structural ? null : e2eePilotSemanticEvaluator();
    this.e2eeSelectedSemanticEvaluator = selectedSemanticEvaluator;
    this.e2eeAnalysisEvaluator = selectedSemanticEvaluator?createIncrementalContextualEvaluator(selectedSemanticEvaluator,
      { onInvalidate: () => { selectedSemanticEvaluator.clear?.(); stopLocalQwenModel(); } }):null;
    this.roomServerConfirmed = true; // The initial room came from the V2 callable.
    node('local-chat-view').classList.add('e2ee-pilot-room');
    const showActivities = this.encryptedHome?.product === true && room.productEncrypted === true &&
      Boolean(node('local-chat-view').querySelector('[data-aa-panel] [data-aa-compat-percent]'));
    node('local-chat-view').classList.toggle('anonymous-workspace', showActivities);
    node('menu-analysis-consent')?.removeAttribute('hidden');
    show('local-chat-view', true);
    node('messages-area').replaceChildren();
    node('message-input').disabled = true;
    node('send-btn').disabled = true;
    node('conversation-game-panel').hidden = true;
    this.setStatus(main ? '' :
      local('Conversație text criptată pe dispozitive. Jocurile și scorurile nu sunt active în acest pilot.',
        'Device-encrypted text chat. Games and scores are not active in this pilot.'));
    this.renderAnalysisConsent();
    this.renderExtension();
    try {
      await this.pendingRoomDrain;
      await this.pendingRoomFinalization;
      if (this.roomId !== roomId || this.uid !== uid) return;
      if (main) await this.localCrypto.retainOnlyRoom(roomId, undefined, undefined, { discardUnconfirmed:true });
      else await this.localCrypto.retainOnlyRoom(roomId);
      if (structural && !structuralQaRoomAllowed(uid, roomId)) throw new Error('structural-qa-room-outside-window');
      let confirmed = [];
      const current = () => this.roomId === roomId && this.uid === uid && auth.currentUser?.uid === uid;
      const renderMessages = () => {
        if (!current()) return;
        const area = node('messages-area'); area.replaceChildren();
        const seen = new Set(confirmed.map(message => message.id));
        for (const message of confirmed) {
          const bubble = document.createElement('div');
          bubble.className = `message-bubble ${message.senderUid === uid ? 'msg-me' : 'msg-partner'}`;
          const level = message.senderUid !== uid ? this.chatPrefs?.explicitFilter : null;
          const shown = level ? filterExplicit(message.body, level) : { text: message.body, masked: 0 };
          bubble.textContent = shown.text;
          if (shown.masked) {
            bubble.classList.add('msg-filtered');
            bubble.title = local('Unele cuvinte au fost ascunse de filtrul tău de conținut.', 'Some words were hidden by your content filter.');
          }
          area.append(bubble);
        }
        for (const pending of this.mainEncryptedSend?.rows() ?? []) {
          if (seen.has(pending.messageId)) continue;
          const bubble = document.createElement('div'); bubble.className = 'message-bubble msg-me';
          bubble.textContent = pending.text;
          const status = document.createElement('small'); status.className = 'chat-pending-message';
          status.textContent = pending.state === 'sending' ? local('Se trimite…','Sending…') : local('Neconfirmat','Unconfirmed');
          bubble.append(status); area.append(bubble);
        }
        area.scrollTop = area.scrollHeight;
      };
      // Settings > Notifications: tell a person who is in another tab that the search ended.
      if (document.hidden) this.backgroundNotice(`room-${roomId}`,
        local('Ți-am găsit un partener', 'We found you a partner'),
        local('Conversația ta anonimă a început.', 'Your anonymous conversation has started.'));
      // Settings > Explicit content applies to what this person reads.
      void loadChatPreferences(db, uid).then(preferences => {
        if (!current()) return;
        this.chatPrefs = preferences; renderMessages();
      });
      const session = await openEncryptedConversation({ uid, room, localCrypto: this.localCrypto,
        directPilotText: structural || (directPilotRequested() && directQaOwner(uid)),
        onMessages: messages => {
          if (!current()) return;
          delete document.body.dataset.e2eePilotReceiveFailure;
          confirmed = messages; renderMessages();
          this.recordMessageAchievements(uid, roomId, messages);
          this.notifyPartnerMessages(uid, roomId, messages);
          if (main) return; // Structural finalization reads the encrypted vault, not a semantic/QA stream.
          this.conversationMessages = messages.map(message => ({ schemaVersion: 2, kind: 'text',
            id: message.id, senderId: message.senderUid, text: message.body, createdAtMs: message.sentAtMs }));
          if (verifiedObservationsCloudQaRequested()) void this.refreshVerifiedQaFixtureNotice();
          this.structuralQaCapture?.observe({uid,roomId,messages});
          this.publishObservation();
        },
        onError: () => this.setStatus(local('Istoricul local nu a putut fi afișat.',
          'Local history could not be displayed.')),
        onSecurity: state => {
          if (this.roomId === roomId && this.uid === uid) this.renderPeerSecurity(state);
        },
        onSendReceipt: id => { if (main && current()) this.mainEncryptedSend?.bindReceipt(id); },
        onReceiveError: () => {
          if (this.roomId !== roomId || this.uid !== uid) return;
          document.body.dataset.e2eePilotReceiveFailure = 'e2ee-decryption-failed';
          this.setStatus(local('Un mesaj nu a putut fi afișat încă.',
            'A message could not be shown yet.'));
        } });
      if (!current()) { session.close(); return; }
      this.encryptedSession = session;
      if (showActivities) {
        // Optional activities must not delay or prevent opening the E2EE chat.
        try {
          this.anonymousActivities = mountAnonymousActivities(node('local-chat-view'), {
            isCurrent: current, language, roomViewKey: JSON.stringify([uid, roomId]),
            request: input => call('conversationActivityV1', { ...input, roomId }),
            toComposer: text => {
              const input = node('message-input');
              if (!current() || !input || input.disabled) return 'unavailable';
              if (input.value.trim()) return 'draft';
              input.value = text; input.focus();
              return 'copied';
            },
          });
        } catch { /* The encrypted conversation remains usable. */ }
      }
      if (main) this.mainEncryptedSend = createOptimisticStructuralSend({ render:renderMessages,
        send:text=>{
          if(!current()||this.encryptedSession!==session||this.room?.status!=='active')throw Error('encrypted-room-not-current');
          return session.send(text);
        },
        timing:({state})=>{
          if(!current())return;
          if(state==='confirmed'){this.setStatus('');notifyConversationChanged(uid);}
          else this.setStatus(local('Trimiterea nu a fost confirmată. Mesajul nu se retrimite automat.',
            'Send was not confirmed. The message is not resent automatically.'));
        } });
      this.encryptedOpeningRoomId = null;
      // A room with pseudonyms is read only through this person's own view: the
      // room document itself holds both accounts and is closed to browsers.
      const roomSource = room.privacy === 'alias-v1'
        ? doc(db, 'conversation_sessions', roomId, 'views', uid) : doc(db, 'conversation_sessions', roomId);
      this.unsubRoom = onSnapshot(roomSource,
        { includeMetadataChanges: true }, snapshot => {
          if (main && !current()) return;
          const data = snapshot.data();
          if (!data || data.status !== 'active') {
            const confirmedEnd = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
            if (confirmedEnd && data?.encryptionMode === 'e2ee-v1') {
              this.room = { ...data, roomId };
              this.roomServerConfirmed = true;
            }
            this.closeView(local('Conversația s-a încheiat.', 'Conversation ended.'),
              confirmedEnd && (!main || data?.status==='ended'));
            // A cached terminal snapshot hides text immediately but cannot
            // authorize local erasure. Ask the server, then finalize only on
            // its confirmed state (or reopen if the cache was stale).
            if (!confirmedEnd || (main && data?.status!=='ended')) void this.resume();
            return;
          }
          if (data.encryptionMode !== 'e2ee-v1') {
            this.closeView(local('Conversația a fost închisă.',
              'The conversation was closed.')); return;
          }
          this.room = { ...data, roomId };
          this.roomServerConfirmed = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
          if (verifiedObservationsCloudQaRequested()) void this.refreshVerifiedQaFixtureNotice();
          this.renderExtension();
          this.renderAnalysisConsent();
          this.publishObservation();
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
    } catch (error) {
      if (this.roomId === roomId) {
        this.failEncryptedRoom(local('Conversația nu s-a putut deschide. Poți reîncerca.',
          'The conversation could not open. You can try again.'), error);
      }
    }
  },

  async refreshVerifiedQaFixtureNotice() {
    const room=this.room, observed=this.conversationMessages;
    const context=verifiedObservationQaRoom(this.uid,room?.roomId);
    if(!context)return;
    let notice=node('qa-verified-fixture-status');
    if(!notice){
      notice=document.createElement('p');notice.id='qa-verified-fixture-status';notice.setAttribute('role','status');
      node('messages-area').after(notice);
    }
    notice.textContent=local('QA: aștept transcriptul fictiv complet.', 'QA: waiting for the full fictional transcript.');
    if(!this.roomServerConfirmed||!observed)return;
    const digest=await matchingVerifiedQaDigest(context,room,observed.map(m=>({id:m.id,senderUid:m.senderId,body:m.text,sentAtMs:m.createdAtMs}))).catch(()=>null);
    if(this.room!==room||this.conversationMessages!==observed||!notice.isConnected||!digest)return;
    notice.textContent=local(`QA ${'ABC'[context.index]}: mesajele fictive coincid. Verifică și celălalt profil înainte să închei.`,
      `QA ${'ABC'[context.index]}: fictional messages match. Check the other profile before ending.`);
  },

  renderPeerSecurity(state) {
    const wasRequired = this.e2eeSecurity?.needsConfirmation;
    this.e2eeSecurity = state;
    const required = state.needsConfirmation;
    document.body.dataset.e2eePilotPeerTrust = required ? 'comparison-required' : 'ready';
    // Per-conversation trust: no manual key ceremony in the product.
    node('e2ee-verify-open').hidden = true;
    node('e2ee-verify-open').textContent = local('Verifică cheia', 'Verify key');
    const warning = node('e2ee-partner-key-warning');
    warning.hidden = true;
    warning.textContent = required ? local(
      'Cheia partenerului s-a schimbat. Compară codurile de siguranță înainte să continuați conversația.',
      'Your partner’s key changed. Compare safety numbers before continuing the conversation.') : '';
    node('e2ee-verify-title').textContent = local('Verificarea cheii', 'Verify encryption key');
    node('e2ee-verify-description').textContent = local(
      'Partenerul deschide „Verifică cheia”. Comparați codurile printr-un canal separat (de exemplu, față în față). Introdu codul de pe dispozitivul lui numai dacă toate grupele coincid.',
      'Ask your partner to open “Verify key”. Compare codes over a separate channel (for example, in person). Enter their device’s code only if every group matches.');
    node('e2ee-safety-number').textContent = state.numeric;
    node('e2ee-verify-label').textContent = local('Codul afișat de partener', 'Code displayed by your partner');
    node('e2ee-verify-confirm').textContent = local('Confirmă codul', 'Confirm code');
    node('e2ee-verify-close').textContent = local('Închide', 'Close');
    node('message-input').disabled = required;
    node('send-btn').disabled = required;
    // Per-conversation trust (owner decision 2026-12-07): the partner's current key is accepted at
    // the start of the conversation through the same confirmation the user would have made, then
    // stays pinned for the conversation (a change mid-conversation still blocks sending).
    if (required && !wasRequired) void this.trustPeerForConversation(state);
  },
  async trustPeerForConversation(state) {
    if (!this.encryptedSession || this.e2eeVerificationBusy) return;
    const session = this.encryptedSession, roomId = this.roomId;
    this.e2eeVerificationBusy = true;
    try {
      await session.confirmPeer(state.numeric);
      if (this.roomId === roomId && this.encryptedSession === session && session.security)
        this.renderPeerSecurity(session.security);
    } catch {
      if (this.roomId === roomId && this.encryptedSession === session)
        this.setStatus(local('Conversația criptată nu a putut porni. Încearcă o conversație nouă.',
          'The encrypted conversation could not start. Try a new conversation.'));
    } finally { this.e2eeVerificationBusy = false; }
  },

  async confirmPeerIdentity() {
    if (!this.encryptedSession || this.e2eeVerificationBusy) return;
    const session = this.encryptedSession, roomId = this.roomId;
    this.e2eeVerificationBusy = true;
    node('e2ee-verify-confirm').disabled = true;
    try {
      await session.confirmPeer(node('e2ee-partner-code').value);
      if (this.roomId !== roomId || this.encryptedSession !== session) return;
      node('e2ee-partner-code').value = '';
      node('e2ee-verify-status').textContent = local('Cod verificat. Puteți continua conversația.',
        'Code verified. You can continue the conversation.');
      this.setStatus('');
    } catch (error) {
      if (this.roomId !== roomId || this.encryptedSession !== session) return;
      node('e2ee-verify-status').textContent = error?.message === 'e2ee-safety-number-mismatch'
        ? local('Codurile nu coincid. Verifică toate grupele; cheia nu a fost acceptată.',
          'Codes do not match. Check every group; the key has not been accepted.')
        : local('Cheia nu a putut fi confirmată. Redeschide conversația și compară noul cod.',
          'The key could not be confirmed. Reopen the conversation and compare the new code.');
    } finally {
      this.e2eeVerificationBusy = false;
      node('e2ee-verify-confirm').disabled = false;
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
    if (structuralQaOrigin() && (auth.currentUser?.uid !== this.uid || !structuralQaRoomAllowed(this.uid, this.roomId))) return;
    if(this.encryptedHome&&(!this.uid||this.encryptedHome.uid!==this.uid||auth.currentUser?.uid!==this.uid))return;
    if (this.encryptedChatRequested()) {
      const input = node('message-input'), text = input?.value.trim();
      if (!text || this.sending) return;
      if (this.mainAnalysisEnabled()) {
        if (input.disabled || node('send-btn')?.disabled) return;
        if (this.mainEncryptedSend?.submit(text)) { input.value = ''; input.focus(); }
        return;
      }
      if (!this.encryptedSession || !this.roomId) {
        this.setStatus(local('Conversația nu este încă pregătită. Reîncearcă.', 'The conversation is not ready yet. Try again.'));
        return;
      }
      this.sending = true;
      clearPilotSendDiagnostics(document.body.dataset);
      try {
        await this.encryptedSession.send(text);
        input.value = '';
        notifyConversationChanged(this.uid);
        this.setStatus('');
      } catch (error) {
        // No arbitrary exception strings, message text, ciphertext or keys in DOM diagnostics.
        recordPilotSendFailure(document.body.dataset, error,
          this.localCrypto?.relay?.lastFailureCode);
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
    const uid = this.uid;
    try {
      await this.mainEncryptedSend?.drain();
      if (this.roomId !== roomId || this.uid !== uid || auth.currentUser?.uid !== uid) return;
      const result=await call('endConversationV2', { roomId });
      if(roomId===this.roomId&&this.uid===uid&&(this.mainAnalysisEnabled()||verifiedObservationsCloudQaRequested()||deviceObservationsCloudQaRequested())&&
         result?.room?.roomId===roomId&&result.room.status==='ended'&&result.room.encryptionMode==='e2ee-v1')
        this.room=result.room;
      if (roomId === this.roomId && this.uid === uid && auth.currentUser?.uid === uid) {
        if(!this.encryptedHome)notifyConversationChanged(this.uid);
        const confirmed = !this.mainAnalysisEnabled() || this.room?.encryptionMode!=='e2ee-v1' || this.room.status==='ended';
        this.closeView('Ai părăsit conversația.', confirmed);
        if(!confirmed)void this.resume();
      }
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
      const result = await call('moderateConversationV2', { roomId, operationId: operation.operationId, action, reason });
      this.pendingModeration = null;
      if (roomId === this.roomId) {
        const mainEncrypted = this.mainAnalysisEnabled() && this.room?.encryptionMode==='e2ee-v1';
        const ended = result?.room?.roomId===roomId && result.room.status==='ended' && result.room.encryptionMode==='e2ee-v1';
        if(mainEncrypted&&ended)this.room=result.room;
        this.closeView(action === 'block' ? 'Utilizatorul a fost blocat.' : 'Raportul a fost înregistrat.',!mainEncrypted||ended);
        if(mainEncrypted&&!ended)void this.resume();
      }
    } catch (error) { this.setStatus('Acțiunea nu a fost confirmată. Reîncearcă.'); }
  },

  async finishVerifiedObservationForRoom({context,room,roomId},localCrypto,owner,generation,source,trace){
    return finishVerifiedQaRoom({context,room,roomId,contentStore:localCrypto.contentStore,owner,source,trace,observeTransport:true,
      isCurrent:()=>this.uid===owner&&this.cryptoGeneration===generation&&
        auth.currentUser?.uid===owner&&verifiedObservationsCloudQaRequested(),
      readConfirmedRoom:async id=>{
        const limit=AbortSignal.timeout(3500);
        const snap=await Promise.race([getDocFromServer(doc(db,'conversation_sessions',id)),
          new Promise(resolve=>limit.addEventListener('abort',()=>resolve(null),{once:true}))]);
        return snap?.exists()&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites?{...snap.data(),roomId:id}:null;
      },
      callOnce:async payload=>(await httpsCallable(functions,'getVerifiedConversationObservationsQaV1',{timeout:7000})(payload)).data,
    });
  },
  observationQaContext(uid,roomId) {
    const device=deviceObservationQaRoom(uid,roomId);
    return device?{device}:verifiedObservationQaRoom(uid,roomId);
  },
  async finishSelectedObservationForRoom(end,localCrypto,owner,generation,source,trace) {
    if(!end.context?.device)return this.finishVerifiedObservationForRoom(end,localCrypto,owner,generation,source,trace);
    const {finishDeviceObservationsOnline}=await import('../analysis/indicators/device-observations-online-qa.mjs');
    const timeout=AbortSignal.timeout(5000);
    const limited=(promise,value)=>Promise.race([promise,new Promise(resolve=>timeout.addEventListener('abort',()=>resolve(value),{once:true}))]);
    return finishDeviceObservationsOnline({admission:end.context.device,roomId:end.roomId,owner,contentStore:localCrypto.contentStore,
      isCurrent:()=>this.uid===owner&&this.cryptoGeneration===generation&&auth.currentUser?.uid===owner&&
        Boolean(deviceObservationQaRoom(owner,end.roomId)),
      readTerminal:async id=>{
        const snap=await limited(getDocFromServer(doc(db,'conversation_sessions',id)).catch(()=>null),null);
        return snap?.exists()&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites?{...snap.data(),roomId:id}:null;
      },
      loadRules:()=>limited(import('/__device-observation-live/rules/postanalysis-adaptive/attributed-facts-qa.mjs'),null),
    });
  },
  mainAnalysisEnabled() { return Boolean(this.encryptedHome)||(!structuralQaOrigin() && mainEncryptedAnalysisRequested()); },
  clearMainAnalysisHandoff() {
    const root=node('conversation-analysis-handoff'), copy=node('conversation-analysis-status');
    if(root)root.hidden=true;
    if(copy)copy.textContent='';
  },
  showMainAnalysisHandoff(status) {
    const root=node('conversation-analysis-handoff'), copy=node('conversation-analysis-status'), action=node('conversation-analysis-open');
    if(!root || !copy || !action)return;
    // Product Home shows no technical notices; results appear in Analytics.
    if(this.encryptedHome){root.hidden=true;return;}
    const labels={
      saving:local('Conversație încheiată. Se salvează rezumatul…','Conversation ended. Saving your summary…'),
      saved:local('Rezumatul conversației este salvat pe acest dispozitiv.','Conversation summary saved on this device.'),
      unavailable:local('Rezumatul acestei conversații nu este disponibil pe acest dispozitiv.','This conversation summary is unavailable on this device.'),
      empty:local('Conversația s-a încheiat fără mesaje confirmate.','The conversation ended without confirmed messages.'),
      analyzing:local('Conversație încheiată. Analiza AI rulează (poate dura 1–3 minute); păstrează pagina deschisă…',
        'Conversation ended. The AI analysis is running (it can take 1–3 minutes); keep this page open…'),
      semantic:local('Rezumatul și analiza AI a conversației sunt salvate pe acest dispozitiv.','Your summary and the AI analysis are saved on this device.'),
      pendingSemantic:local('Rezumatul este salvat. Dacă partenerul finalizează analiza mai târziu, poți prelua rezultatul din Analiză.',
        'Summary saved. If your partner completes analysis later, you can retrieve the result from Analytics.'),
      unverifiedSemantic:local('Rezumatul este salvat. Analiza AI nu a pornit: conversația nu a putut fi confirmată pe ambele dispozitive.',
        'Summary saved. AI analysis did not start: the conversation could not be verified on both devices.'),
      noConsent:local('Rezumatul este salvat. Analiza AI rulează doar când ambii participanți au activat-o în Analiză.',
        'Summary saved. The AI analysis runs only when both participants have turned it on in Analytics.'),
    };
    copy.textContent=labels[status]??labels.unavailable;
    action.textContent=local('Vezi analiza','View analysis'); action.hidden=status==='saving'||status==='analyzing';
    root.hidden=false;
  },
  async finishMainAnalysis(room, localCrypto, uid, generation, drain) {
    // The analysis of an ended conversation belongs to the account, not to the screen: starting
    // the next conversation must not abandon it. Only the on-screen notices follow the open room.
    const accountCurrent = () => this.uid===uid && auth.currentUser?.uid===uid && this.cryptoGeneration===generation &&
      this.localCrypto===localCrypto;
    const isCurrent = () => accountCurrent() && (!this.roomId || this.roomId===room.roomId);
    const notice = status => { if(isCurrent())this.showMainAnalysisHandoff(status); };
    if(!isCurrent())return false;
    this.showMainAnalysisHandoff('saving');
    const semanticEnabled=this.encryptedHome?.product===true&&room.productEncrypted===true;
    let semanticReason=null;
    const analyze=httpsCallable(functions,'analyzeProductConversationSemanticsV1',{timeout:550000});
    const read=httpsCallable(functions,'analyzeProductConversationSemanticsV1',{timeout:8000});
    const remoteSemantic=async({roomId,owner,messages,digest,signal})=>{
      let attested=false;
      try{
        const status=await submitSharedSemanticTranscript({roomId,messages,digest,isCurrent:accountCurrent,signal,
          onAttested:()=>{attested=true;},
          call:async data=>{
            if(data.op==='submit')notice('analyzing');
            return (await (data.op==='submit'?analyze:read)(data)).data;
          }});
        if(!accountCurrent())return null;
        if(status?.state==='completed')return summaryFromServer(status.result,{roomId,owner});
        if(['waiting','claimed','running'].includes(status?.state)){semanticReason='pending';return {pending:true};}
        if(['mismatch','expired'].includes(status?.state))semanticReason='verification-unavailable';
        return null;
      }catch(error){semanticReason=error?.details?.reason??'unavailable';return attested&&accountCurrent()?{pending:true}:null;}
    };
    try {
      const result=await finishConversationForAnalysis({uid,room,serverConfirmed:true,isCurrent:accountCurrent,localCrypto,drain,
        semanticEnabled,remoteSemantic:semanticEnabled?remoteSemantic:null,
        onSemanticUnavailable:()=>{semanticReason='verification-unavailable';},
        retainIntervals:this.encryptedHome ? this.encryptedHome.retainIntervals===true : this.mainAnalysisEnabled()});
      if(!accountCurrent())return false;
      if(result.status==='not-confirmed'||result.status==='wrong-owner'){
        notice('unavailable');return false;
      }
      if(isCurrent())this.mainSummaryRoomId=room.roomId;
      if(result.status==='saved'&&result.semantic)
        void read({protocol:SHARED_SEMANTIC_PROTOCOL,roomId:room.roomId,op:'ack'}).catch(()=>{});
      notice(result.status==='saved'&&result.semantic?'semantic':
        result.status==='saved'&&semanticReason==='pending'?'pendingSemantic':
        result.status==='saved'&&semanticReason==='verification-unavailable'?'unverifiedSemantic':
        result.status==='saved'&&['own-consent-required','consent-missing'].includes(semanticReason)?'noConsent':result.status);
      // Account copy of the summary (numbers only), so Analytics is the same on every device.
      if(result.status==='saved'||result.status==='empty')void (async()=>{
        try{const facts=await (localCrypto.contentStore??localCrypto).getFacts(room.roomId);
          if(facts&&accountCurrent())await uploadAccountFacts(uid,facts);}catch{/* retried when Analytics opens */}
      })();
      notifyConversationChanged(uid);
      return true;
    } catch { notice('unavailable'); return false; }
  },
  closeView(message, confirmedEnd = false, source = 'live') {
    const endedEncryptedRoomId = confirmedEnd && this.room?.encryptionMode === 'e2ee-v1'
      ? this.roomId : null;
    const mainAnalysis=this.mainAnalysisEnabled();
    const mainRoom=mainAnalysis&&endedEncryptedRoomId&&this.room.status==='ended'?this.room:null;
    const discardActivityId = mainRoom?.productEncrypted === true && this.encryptedHome?.product === true &&
      auth.currentUser?.uid === this.uid ? endedEncryptedRoomId : null;
    if (endedEncryptedRoomId && this.room?.status === 'ended') this.recordRoomAchievements(this.uid, endedEncryptedRoomId, this.room);
    const semanticContext = endedEncryptedRoomId
      ? this.semanticContextForRoom(this.room, this.roomServerConfirmed) : null;
    const localCrypto = this.localCrypto;
    const directClient = directEmulatorConfig() ? this.directPostanalysis : directPilotRequested()?this.directPilotClient:null;
    const directRoom = directClient && endedEncryptedRoomId ? structuredClone(this.room) : null;
    const structuralQaContext={uid:this.uid,roomId:endedEncryptedRoomId};
    const structuralQaFinalizer=endedEncryptedRoomId?this.structuralQaCapture?.ending(structuralQaContext):null;
    const observationContext=endedEncryptedRoomId?this.observationQaContext(this.uid,endedEncryptedRoomId):null;
    const observationRoom=observationContext?{...this.room}:null;
    const observationOwner=this.uid, observationGeneration=this.cryptoGeneration;
    const observationTrace=traceForVerifiedQaRoom(observationOwner,this.roomId);
    if(!confirmedEnd&&this.roomId)observationTrace?.('route','unconfirmed');
    else if(endedEncryptedRoomId)observationTrace?.('route',observationContext?(source==='resume'?'observation-resume':'observation-live'):'generic');
    // Keep only this room's ephemeral cache through finalization. Its exact
    // input keys prevent reuse after an unseen/changed message. No cache text
    // survives completion, account changes or permission revocation.
    const retainedEvaluator = semanticContext?.evaluator;
    if (retainedEvaluator === this.e2eeAnalysisEvaluator) this.e2eeAnalysisEvaluator = null;
    this.cleanupRoom();
    if (mainAnalysis) {
      // Games have their own storage and cleanup; never block closing or analysis.
      if (discardActivityId) void call('conversationActivityV1', { action: 'discard', roomId: discardActivityId }).catch(() => {});
      if(this.encryptedHome)this.encryptedHomeReady=false;
      if (mainRoom && localCrypto?.contentStore) {
        const finalization=this.finishMainAnalysis(mainRoom,localCrypto,observationOwner,observationGeneration,this.pendingRoomDrain)
          .then(done=>{
            if(this.encryptedHome&&observationOwner===this.uid&&observationOwner===auth.currentUser?.uid&&
              observationGeneration===this.cryptoGeneration&&!this.roomId)this.encryptedHomeReady=done;
            return done;
          });
        this.pendingRoomFinalization=finalization;
        void finalization.finally(()=>{if(this.pendingRoomFinalization===finalization)this.pendingRoomFinalization=null;});
      }
      retainedEvaluator?.close();
    } else if (endedEncryptedRoomId && localCrypto?.contentStore) {
      const drain = this.pendingRoomDrain;
      let directCaptured=null;
      const finalization = Promise.resolve(drain).then(()=>observationTrace?.('drain','ready'),
        error=>{observationTrace?.('drain','failed');throw error;})
        .then(async()=>{if(directRoom)try{directCaptured=await directClient.capture({room:directRoom,roomId:endedEncryptedRoomId});}catch(e){directClient.failCapture(e.message);throw e;}})
        .then(async()=>{
          if(!observationContext)return localCrypto.finishRoom(endedEncryptedRoomId,semanticContext,observationTrace);
          await this.finishSelectedObservationForRoom({context:observationContext,room:observationRoom,roomId:endedEncryptedRoomId},
            localCrypto,observationOwner,observationGeneration,source,observationTrace);
          // The normal E2EE retention hook purges protocol caches after an
          // ended room; no second observation resolution occurs here.
          await localCrypto.retainOnlyRoom(null,undefined,id=>traceForVerifiedQaRoom(observationOwner,id));
        })
        .then(async()=>{if(directCaptured)await directClient.submit(directCaptured);})
        .then(async()=>{if(structuralQaFinalizer)try{
          await structuralQaFinalizer({facts:await localCrypto.contentStore.getFacts(endedEncryptedRoomId),
            remainingMessages:(await localCrypto.contentStore.list(endedEncryptedRoomId)).length});
        }catch(_){this.structuralQaCapture?.failFor(structuralQaContext,'qa-finalization-read-failed');}}).catch(() => {
        this.structuralQaCapture?.failFor(structuralQaContext,'qa-finalization-failed');
        this.setStatus(local('Salvarea conversației nu s-a terminat. Reîncearcă.',
          'Saving the conversation did not finish. Try again.'));
      });
      this.pendingRoomFinalization = finalization;
      void finalization.finally(() => {
        retainedEvaluator?.close();
        if (this.pendingRoomFinalization === finalization) this.pendingRoomFinalization = null;
      });
    } else retainedEvaluator?.close();
    this.requestId = null; this.setStatus(message); this.exitCallback?.();
  },
  semanticContextForRoom(room, serverConfirmed) {
    if(this.mainAnalysisEnabled() || directPilotRequested() || structuralQaOrigin())return null;
    const consent = room?.analysisConsent;
    if (!serverConfirmed || !room?.roomId || room.encryptionMode !== 'e2ee-v1' ||
        consent?.schemaVersion !== 1 || room.participants?.length !== 2 ||
        !room.participants.every(uid => consent.grants?.[uid] === true)) return null;
    return { participants: [...room.participants], evaluator: room.roomId === this.roomId
      ? this.e2eeAnalysisEvaluator || undefined : undefined,
      consent: { serverConfirmed: true,
      roomId: room.roomId, participants: [...room.participants],
      analysisConsent: structuredClone(consent) } };
  },
  cleanupRoom() {
    this.anonymousActivities?.destroy({ roomEnded: this.roomServerConfirmed && this.room?.status === 'ended' });
    this.anonymousActivities = null;
    node('qa-verified-fixture-status')?.remove();
    if (this.room?.encryptionMode === 'e2ee-v1') clearDialogueRoom(this.uid, this.roomId);
    this.e2eeAnalysisEvaluator?.close(); this.e2eeAnalysisEvaluator = null;
    this.e2eeSelectedSemanticEvaluator = null;
    this.mainEncryptedSend?.dispose(); this.mainEncryptedSend=null;
    clearContextualRoom(this.uid, this.roomId);
    if (this.encryptedSession) {
      const session = this.encryptedSession;
      const previousDrain = this.pendingRoomDrain;
      let closeResult;
      try { closeResult = session.close(); } catch (error) { closeResult = Promise.reject(error); }
      void Promise.resolve(closeResult).catch(() => null);
      const drain = Promise.resolve(previousDrain).then(() => closeResult);
      this.pendingRoomDrain = drain;
      const clearDrain = () => {
        if (this.pendingRoomDrain === drain) this.pendingRoomDrain = null;
      };
      void drain.then(clearDrain, clearDrain);
    }
    this.encryptedSession = null;
    this.encryptedOpeningRoomId = null;
    this.qwenWarmRoomId = null;
    node('local-chat-view')?.classList.remove('e2ee-pilot-room', 'anonymous-workspace');
    if (node('e2ee-partner-key-warning')) node('e2ee-partner-key-warning').hidden = true;
    this.e2eeSecurity = null;
    for (const id of ['e2ee-verify-open', 'e2ee-verify-panel']) if (node(id)) node(id).hidden = true;
    if (node('e2ee-partner-code')) node('e2ee-partner-code').value = '';
    if (node('e2ee-verify-status')) node('e2ee-verify-status').textContent = '';
    node('message-input').disabled = false; node('send-btn').disabled = false;
    delete document.body.dataset.e2eePilotPeerTrust;
    delete document.body.dataset.e2eePilotReceiveFailure;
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
    // Hiding a room is not transcript disposal: remove decrypted DOM text and
    // drafts too. An unconfirmed/offline resume reloads its encrypted records.
    node('messages-area')?.replaceChildren();
    if (node('message-input')) node('message-input').value = '';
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
