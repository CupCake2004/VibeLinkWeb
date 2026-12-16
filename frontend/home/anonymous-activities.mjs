import { PACKS } from './conversation-catalog.mjs';
import { createDiscoveryRevealPanel } from './anonymous-discovery-reveal.mjs';

// Every catalog pack is offered as chat suggestions; 'emoji' keeps its own tool.
const questionPacks = PACKS.filter(p => p.id !== 'emoji');
const promptPacks = new Map([['icebreak', null], ['emoji', PACKS.find(p => p.id === 'emoji').prompts]]);
const modes = ['preferences', 'scenarios'];
const labels = {
  ro: {
    quick: 'Funcții rapide', games: 'Jocuri', close: 'Ascunde panoul de jocuri', back: 'Înapoi la listă', compatibility: 'Compatibilitate',
    icebreak: 'Întrebări', ab: 'Alegi A sau B?', 'truth-dare': 'Adevăr sau provocare', mystery: 'Mystery Box',
    emoji: 'Spune în emoji', story: 'Poveste în doi', guess: 'Ghicește despre mine',
    intro: 'Întrebări și jocuri, fără să ieșiți din chat.',
    descriptions: { icebreak: `Alege dintre ${questionPacks.length} pachete de întrebări`, ab: 'Răspundeți separat, apoi comparați', guess: 'Partenerul ghicește un indiciu din Descoperă-mă',
      'truth-dare': 'Doar dacă acceptați amândoi', mystery: 'Deschide o provocare de echipă', emoji: 'Trimite o provocare cu emoji', story: 'Continuați povestea pe rând' },
    questions: 'Întrebări', packLabel: 'Pachet de întrebări',
    guessRules: 'Partenerul încearcă să ghicească unul dintre indiciile tale permise în Descoperă-mă. Răspunsul apare după ce ghicește.',
    guessInvite: 'Lasă partenerul să ghicească', guessWait: 'Partenerul ghicește acum. Răspunsul tău:', guessPick: 'Ghicește răspunsul partenerului:',
    guessRight: 'Corect! Ați câștigat puncte pentru Reveal.', guessWrong: 'Nu a fost corect, dar runda contează.',
    guessAnswer: 'Răspunsul corect', guessYours: 'Ai ghicit',
    noClues: 'Nu ai indicii permise. Deschide Descoperă-mă, completează și bifează „Include în joc”, apoi revino.',
    pointsHint: 'Fiecare joc terminat împreună vă apropie de Reveal.',
    preferences: 'Preferințe', scenarios: 'Stil de interacțiune',
    loadingCompat: 'Se încarcă', missingCompat: 'Indisponibil', revealProgress: 'Progres către Reveal',
    reveal: 'Reveal', discovery: 'Descoperă-mă',
    invite: 'Invită partenerul', accept: 'Acceptă', endGame: 'Încheie jocul', next: 'Rundă nouă',
    inviting: 'Invitație trimisă. Așteaptă răspunsul partenerului.', invited: 'Partenerul te invită să jucați.',
    private: 'Alegerile apar doar după ce ați răspuns amândoi.', wait: 'Ai răspuns. Alegerea partenerului rămâne ascunsă până răspunde.',
    picked: answer => `Ai ales ${answer}.`,
    same: 'Ați ales la fel.', different: 'Ați ales diferit.', you: 'Tu', partner: 'Partenerul',
    choose: 'Alege ce vrei să faci. Poți sări oricând, fără penalizare.',
    peerTurn: 'E rândul partenerului. Chatul rămâne deschis.', truth: 'Adevăr', dare: 'Provocare', done: 'Gata',
    continueChat: 'Puteți răspunde sau colabora aici, în chat. Oricare dintre voi poate sări runda.',
    skipped: 'Joc încheiat fără puncte pentru această rundă.', expired: 'Runda a expirat.', finished: 'Ați încheiat runda.',
    rules: 'Alegeți separat. Numărăm doar rundele la care ați răspuns amândoi.',
    iceNote: 'Alege o întrebare, apoi trimite-o din câmpul de mesaje.',
    emojiNote: 'Alege o provocare și trimite-o. Puteți răspunde cu emoji din chat.',
    draft: 'Ai deja un mesaj început. Trimite-l sau golește câmpul înainte de a alege o sugestie.',
    notReady: 'Conversația nu este încă pregătită pentru trimitere.',
    composer: 'Sugestia e în câmpul de scriere. Apasă Trimite când ești gata.',
    unavailable: 'Jocurile în doi sunt momentan indisponibile. Sugestiile pentru chat rămân disponibile.',
    rejected: 'Acțiunea nu a fost confirmată. Starea rundei se actualizează.',
    resume: 'Continuă jocul', resumeResult: 'Vezi ultima rundă',
    send: 'Trimite', sendMessage: 'Trimite mesajul', pickEmoji: 'Alege emoji',
    storyStart: 'Scrie prima continuare în chat. După ce o trimiți, pasează rândul.',
    storyFinish: 'Scrie finalul în chat. După ce îl trimiți, încheie povestea.',
    storyStep: n => `Pasul ${n} din 2`, storyPass: 'Pasează rândul', storyDone: 'Încheie povestea',
  },
  en: {
    quick: 'Quick actions', games: 'Games', close: 'Hide games panel', back: 'Back to list', compatibility: 'Compatibility',
    icebreak: 'Questions', ab: 'A or B?', 'truth-dare': 'Truth or Dare', mystery: 'Mystery Box',
    emoji: 'Say it in emoji', story: 'Story for two', guess: 'Guess about me',
    intro: 'Questions and games without leaving the chat.',
    descriptions: { icebreak: `Pick from ${questionPacks.length} question packs`, ab: 'Choose separately, then compare', guess: 'Your partner guesses a Discover Me clue',
      'truth-dare': 'Only if you both accept', mystery: 'Open a team challenge', emoji: 'Send an emoji challenge', story: 'Take turns continuing the story' },
    questions: 'Questions', packLabel: 'Question pack',
    guessRules: 'Your partner tries to guess one of the clues you allowed in Discover Me. The answer appears after they guess.',
    guessInvite: 'Let your partner guess', guessWait: 'Your partner is guessing. Your answer:', guessPick: 'Guess your partner’s answer:',
    guessRight: 'Correct! You both earned Reveal points.', guessWrong: 'Not quite, but the round still counts.',
    guessAnswer: 'Correct answer', guessYours: 'You guessed',
    noClues: 'You have no clues allowed. Open Discover Me, fill it in and tick “Include in game”, then come back.',
    pointsHint: 'Every game you finish together brings you closer to Reveal.',
    preferences: 'Preferences', scenarios: 'Interaction style',
    loadingCompat: 'Loading', missingCompat: 'Unavailable', revealProgress: 'Progress towards Reveal',
    reveal: 'Reveal', discovery: 'Discover Me',
    invite: 'Invite your partner', accept: 'Accept', endGame: 'End game', next: 'New round',
    inviting: 'Invitation sent. Wait for your partner’s response.', invited: 'Your partner invited you to play.',
    private: 'Choices appear only after you’ve both answered.', wait: 'You answered. Your partner’s choice stays hidden until they answer.',
    picked: answer => `You chose ${answer}.`,
    same: 'You chose the same option.', different: 'You chose different options.', you: 'You', partner: 'Your partner',
    choose: 'Choose what you’d like to do. Skip any time, with no penalty.',
    peerTurn: 'It’s your partner’s turn. You can keep chatting.', truth: 'Truth', dare: 'Dare', done: 'Done',
    continueChat: 'Respond or collaborate here in chat. Either of you can skip the round.',
    skipped: 'Game ended without points for this round.', expired: 'The round expired.', finished: 'The round is over.',
    rules: 'Choose separately. Only rounds answered by both people count.',
    iceNote: 'Pick a question, then send it from the message composer.',
    emojiNote: 'Choose a challenge and send it. You can answer with emoji from the chat.',
    draft: 'You already have a draft. Send it or clear the composer before choosing a suggestion.',
    notReady: 'This conversation is not ready to send messages yet.',
    composer: 'The suggestion is in the composer. Press Send whenever you’re ready.',
    unavailable: 'Two-player games are temporarily unavailable. Chat suggestions are still available.',
    rejected: 'That action wasn’t confirmed. The round status is being refreshed.',
    resume: 'Continue game', resumeResult: 'See the last round',
    send: 'Send', sendMessage: 'Send message', pickEmoji: 'Choose emoji',
    storyStart: 'Write the first continuation in chat. Once sent, pass the turn.',
    storyFinish: 'Write the ending in chat. Once sent, finish the story.',
    storyStep: n => `Step ${n} of 2`, storyPass: 'Pass the turn', storyDone: 'Finish the story',
  },
};

const tools = ['icebreak', 'ab', 'guess', 'truth-dare', 'mystery', 'emoji', 'story'];
const iconPaths = {
  icebreak: 'M12 2.5c0 6 3.5 9.5 9.5 9.5-6 0-9.5 3.5-9.5 9.5 0-6-3.5-9.5-9.5-9.5 6 0 9.5-3.5 9.5-9.5Z',
  ab: 'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',
  guess: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  'truth-dare': 'M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5ZM12 8.5v4m0 3h.01',
  mystery: 'M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9M10 14h4',
  emoji: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13.5 2a5 5 0 0 0 9 0M9 10h.01m5.99 0h.01',
  story: 'M12 6C9 3.9 5.7 3.5 3 4.5v14c3-1 6-.6 9 2 3-2.6 6-3 9-2v-14c-2.7-1-6-.6-9 1.5Zm0 0v14.5',
  chevron: 'm9 6 6 6-6 6',
};
const active = round => ['open', 'offered'].includes(round?.phase);
const canViewRound = round => active(round) || ['revealed', 'done'].includes(round?.phase);
const reasonOf = error => error?.details?.reason ?? error?.reason ?? null;

export function mountAnonymousActivities(root, { request, toComposer, isCurrent, roomViewKey, language = () => 'ro', refreshMs = 5000 }) {
  const panel = root?.querySelector('[data-aa-panel]'), toggle = root?.querySelector('[data-aa-toggle]');
  if (!panel || !toggle) return null;
  const doc = root.ownerDocument, menu = panel.querySelector('[data-aa-menu]'), game = panel.querySelector('[data-aa-game]');
  const summary = panel.querySelector('[data-aa-compat]'), percentLabel = panel.querySelector('[data-aa-compat-percent]');
  const status = panel.querySelector('[data-aa-status]');
  if (!summary || !percentLabel) return null;
  const close = panel.querySelector('[data-aa-close]'), resume = panel.querySelector('[data-aa-resume]');
  const win = doc.defaultView, media = win.matchMedia('(max-width: 1050px)');
  const reducedMotion = win.matchMedia('(prefers-reduced-motion: reduce)');
  const life = new AbortController();
  const listKey = roomViewKey ? `vibelink.activity.list:${roomViewKey}` : null;
  let state = null, view = null, lastView = '', lastCompatibility = '', error = null, busy = false, reading = false, open = false, invite = false;
  let mysteryTimer = null, mysteryRow = null, lastTool = null, packId = 'icebreak', notifiedInvite = null;
  const lang = () => language() === 'en' ? 'en' : 'ro';
  const t = () => labels[lang()];
  const live = () => !life.signal.aborted && isCurrent();
  const revealPanel = createDiscoveryRevealPanel(doc, { request, isCurrent: () => live() && view === 'reveal', language: lang });
  const copy = text => text?.[lang()] ?? '';
  // Session storage is just a tab's navigation choice. The round, answers and
  // points are always read from the server, including after reload.
  function restoreList(roundId) {
    if (!listKey) return false;
    try { return win.sessionStorage.getItem(listKey) === roundId; } catch { return false; }
  }
  function rememberView(roundId = null) {
    if (!listKey) return;
    try {
      if (roundId) win.sessionStorage.setItem(listKey, roundId);
      else win.sessionStorage.removeItem(listKey);
    } catch { /* the server still restores the active round */ }
  }
  function node(tag, value = '', className = '') {
    const n = doc.createElement(tag); n.textContent = value; n.className = className; return n;
  }
  function button(value, run, disabled = false) {
    const n = node('button', value); n.type = 'button'; n.disabled = disabled;
    n.onclick = run; return n;
  }
  function icon(id, className = 'anonymous-tool-icon') {
    const mark = node('span', '', className); mark.setAttribute('aria-hidden', 'true');
    const ns = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const draw = (d, className) => {
      const path = doc.createElementNS(ns, 'path'); path.setAttribute('d', d);
      if (className) path.setAttribute('class', className);
      svg.append(path);
    };
    draw(iconPaths[id]);
    if (id === 'mystery') draw('M4 10V7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3H4Z', 'anonymous-box-lid');
    mark.append(svg); return mark;
  }
  const setStatus = value => { status.textContent = value; };
  function cancelMystery() {
    if (mysteryTimer !== null) win.clearTimeout(mysteryTimer);
    mysteryTimer = null;
    mysteryRow?.classList.remove('is-opening'); mysteryRow = null;
  }
  function mobile(value, focus = false) {
    open = value;
    if (!open && media.matches) cancelMystery();
    root.dataset.aaOpen = String(open);
    toggle.setAttribute('aria-expanded', String(media.matches && open));
    if (view === 'reveal') {
      if (media.matches && !open) revealPanel.close(); else revealPanel.open();
    }
    if (focus && media.matches) (open ? close : toggle).focus();
  }
  function apply(next) {
    if (!live() || !next || !Number.isSafeInteger(next.revision) || state && next.revision < state.revision) return;
    const previous = state?.round?.id, wasReached = state?.revealProgress?.reached === true;
    state = next;
    // Achievement: reaching 100% towards Reveal, once per conversation.
    if (!wasReached && state.revealProgress?.reached === true && win.AchievementEngine && listKey) {
      try {
        const key = `vibelink.activity.vibe:${roomViewKey}`;
        if (win.localStorage.getItem(key) !== '1') { win.localStorage.setItem(key, '1'); win.AchievementEngine.increment('vibe_master', 1); }
      } catch { /* storage unavailable */ }
    }
    const r = state.round;
    invite = r?.phase === 'offered' && !r.initiatedByMe;
    if (invite && r.id !== notifiedInvite) {
      notifiedInvite = r.id;
      if (doc.hidden) try {
        win.VibeLinkNotifications?.notify?.({ category: 'messages', tag: `game-${r.id}`,
          title: lang() === 'en' ? 'Game invitation' : 'Invitație la joc',
          body: `${t()[r.kind] ?? ''}`.trim() || (lang() === 'en' ? 'Your partner invited you to play.' : 'Partenerul te invită să jucați.') });
      } catch { /* optional */ }
    }
    if (r?.id && r.id !== previous && active(r) && !restoreList(r.id) && view !== 'reveal') {
      cancelMystery(); view = 'round';
    }
  }
  async function refresh() {
    if (view === 'reveal') { await revealPanel.refresh(); return; }
    if (!live() || reading || busy || doc.hidden) return;
    reading = true;
    // A missing-clues hint stays until the player moves on; it is not a sync error.
    try { apply(await request({ action: 'state' })); if (live() && error !== 'noClues') error = null; }
    catch { if (live()) { error = state ? 'rejected' : 'unavailable'; } }
    finally { reading = false; if (live()) render(); }
  }
  async function send(action, fields, r = state?.round) {
    if (!live() || busy) return;
    busy = true; error = null;
    render();
    try { apply(await request({ action, roundId: r?.id, ...fields })); }
    catch (failure) { if (live()) error = reasonOf(failure) === 'guess-no-clues' ? 'noClues' : 'rejected'; }
    finally { busy = false; if (live()) render(); }
  }
  const start = (kind, mode) => send('invite', { roundId: doc.defaultView.crypto.randomUUID(), kind, ...(mode ? { mode } : {}) });
  const info = value => game.append(node('p', value, 'anonymous-game-note'));
  function actions(...list) { const wrap = node('div', '', 'anonymous-game-actions'); wrap.append(...list); return wrap; }
  function chooseAction(label, action, fields) { return button(label, () => { void send(action, fields); }, busy); }
  function endGame() {
    const item = chooseAction(t().endGame, 'skip');
    item.classList.add('anonymous-end-round');
    return item;
  }
  function back() {
    const wasReveal = view === 'reveal';
    if (error === 'noClues') error = null;
    if (wasReveal) revealPanel.close();
    if (canViewRound(state?.round)) rememberView(state.round.id);
    view = null; render(true);
    const target = !resume.hidden ? resume : lastTool ? menu.querySelector(`[data-tool="${lastTool}"]`) : menu.querySelector('button');
    target?.focus({ preventScroll: true });
    if (wasReveal) void refresh();
  }
  function title(value) { game.append(node('h4', value)); }
  function showRound() {
    const r = state?.round;
    if (!live() || !canViewRound(r)) return;
    cancelMystery(); lastTool = r.kind; rememberView(); view = 'round'; render(true);
    panel.scrollTop = 0;
    game.querySelector('button')?.focus({ preventScroll: true });
  }
  function showTool(id) {
    cancelMystery(); lastTool = id; if (error === 'noClues') error = null;
    const r = state?.round;
    if (r?.kind === id && active(r)) { showRound(); return; }
    view = id;
    render(true);
    panel.scrollTop = 0;
    game.querySelector('button')?.focus({ preventScroll: true });
  }
  function activateTool(id, row) {
    if (!live()) return;
    if (id !== 'mystery' || reducedMotion.matches) { showTool(id); return; }
    if (mysteryTimer !== null) return;
    mysteryRow = row;
    row.classList.add('is-opening');
    mysteryTimer = win.setTimeout(() => {
      cancelMystery();
      if (live() && !view) showTool(id);
    }, 215);
  }
  function compatibility() {
    const progress = state?.revealProgress;
    const available = Number.isSafeInteger(progress?.percent) && progress.percent >= 0 && progress.percent <= 100;
    const key = JSON.stringify([lang(), progress, !available && error, !available && !!state]);
    if (lastCompatibility === key) return;
    lastCompatibility = key;
    summary.replaceChildren();
    if (!available) {
      const noValue = node('span', '', 'anonymous-compat-track-empty');
      noValue.setAttribute('aria-hidden', 'true'); summary.append(noValue);
      percentLabel.textContent = '—';
      percentLabel.setAttribute('aria-label', t()[error || state ? 'missingCompat' : 'loadingCompat']);
      return;
    }
    const label = new Intl.NumberFormat(lang(), { style: 'percent' }).format(progress.percent / 100);
    percentLabel.textContent = label;
    percentLabel.removeAttribute('aria-label');
    const bar = node('progress'); bar.max = 100; bar.value = progress.percent;
    bar.setAttribute('aria-label', t().revealProgress);
    summary.append(bar);
    if (progress.percent < 100) summary.append(node('small', t().pointsHint, 'anonymous-compat-hint'));
    if (progress.percent === 100 && progress.reached === true) {
      const reveal = button(t().reveal, () => {
        if (!live() || state?.revealProgress?.reached !== true || state.revealProgress.percent !== 100) return;
        if (error === 'noClues') error = null;
        cancelMystery(); view = 'reveal'; render(true); panel.scrollTop = 0;
        // Opening the panel only reads; the two explicit opt-ins are separate.
        revealPanel.open();
        game.querySelector('button')?.focus({ preventScroll: true });
      });
      reveal.className = 'anonymous-reveal-trigger';
      reveal.setAttribute('aria-controls', game.id);
      summary.append(reveal);
    }
  }
  function roundView(r) {
    if (!r) { view = null; return; }
    title(t()[r.kind] + (r.mode ? ` · ${t()[r.mode]}` : ''));
    if (r.kind === 'guess') { guessView(r); return; }
    if (r.question) game.append(node('p', copy(r.question.prompt)));
    if (r.phase === 'offered') {
      info(t()[r.initiatedByMe ? 'inviting' : 'invited']);
      game.append(actions(...(r.initiatedByMe ? [] : [chooseAction(t().accept, 'accept')]), endGame()));
      return;
    }
    if (r.phase === 'open' && r.kind === 'ab') {
      if (r.myChoice) game.append(node('p', t().picked(`${r.myChoice} · ${copy(r.question.options[r.myChoice === 'A' ? 0 : 1])}`), 'anonymous-game-picked'));
      info(t()[r.myChoice ? 'wait' : 'private']);
      game.append(actions(...r.question.options.map((answer, i) => {
        const id = i === 0 ? 'A' : 'B', b = button(`${id} · ${copy(answer)}`, () => { void send('choose', { choice: id }); }, !!r.myChoice || busy);
        b.setAttribute('aria-pressed', String(r.myChoice === id)); return b;
      }), endGame()));
      return;
    }
    if (r.phase === 'open' && r.kind === 'story') {
      game.append(node('p', t().storyStep(r.step), 'anonymous-game-step'));
      info(copy(r.prompt));
      info(r.myTurn ? t()[r.step === 1 ? 'storyStart' : 'storyFinish'] : t().peerTurn);
      game.append(actions(...(r.myTurn ? [chooseAction(t()[r.step === 1 ? 'storyPass' : 'storyDone'], 'done')] : []),
        endGame()));
      return;
    }
    if (r.phase === 'open') {
      if (r.prompt) { info(copy(r.prompt)); info(t().continueChat); }
      else info(t()[r.myTurn ? 'choose' : 'peerTurn']);
      const buttons = [];
      if (!r.prompt && r.myTurn) buttons.push(...['truth', 'dare'].map(choice => chooseAction(t()[choice], 'choose', { choice })));
      if (r.prompt && (r.myTurn || r.kind === 'mystery')) buttons.push(chooseAction(t().done, 'done'));
      game.append(actions(...buttons, endGame()));
      return;
    }
    if (r.phase === 'revealed') {
      info(t()[r.same ? 'same' : 'different']);
      for (const [who, choice] of [['you', r.myChoice], ['partner', r.partnerChoice]])
        info(`${t()[who]}: ${copy(r.question.options[choice === 'A' ? 0 : 1])}`);
    } else info(t()[r.phase === 'done' ? 'finished' : r.phase]);
    game.append(actions(button(t().next, () => { void start(r.kind, r.mode); }, busy)));
  }
  function guessView(r) {
    if (r.phase === 'offered') {
      info(t()[r.initiatedByMe ? 'inviting' : 'invited']);
      game.append(actions(...(r.initiatedByMe ? [] : [chooseAction(t().accept, 'accept')]), endGame()));
      return;
    }
    if (r.question) game.append(node('p', copy(r.question), 'anonymous-game-question'));
    if (r.phase === 'open') {
      if (r.myTurn) {
        info(t().guessPick);
        game.append(actions(...r.options.map(option => chooseAction(copy(option.label), 'choose', { choice: option.id })), endGame()));
      } else {
        info(`${t().guessWait} ${copy(r.answer?.label)}`);
        game.append(actions(endGame()));
      }
      return;
    }
    if (r.phase === 'revealed') {
      const verdict = node('p', t()[r.correct ? 'guessRight' : 'guessWrong'], r.correct ? 'anonymous-guess-right' : 'anonymous-guess-wrong');
      verdict.setAttribute('role', 'status'); game.append(verdict);
      if (r.guess) info(`${r.initiatedByMe ? t().partner : t().guessYours}: ${copy(r.guess.label)}`);
      info(`${t().guessAnswer}: ${copy(r.answer?.label)}`);
    } else info(t()[r.phase === 'done' ? 'finished' : r.phase]);
    game.append(actions(button(t().next, () => { void start('guess'); }, busy)));
  }
  function render(force = false) {
    const key = JSON.stringify([lang(), state, view, error, busy]);
    if (!force && lastView === key) return;
    lastView = key;
    panel.querySelector('[data-aa-title]').textContent = t().quick;
    panel.querySelector('[data-aa-tools-intro]').textContent = t().intro;
    panel.querySelector('[data-aa-compat-title]').textContent = t().compatibility;
    const sendLabel = root.querySelector('[data-aa-send-label]');
    if (sendLabel) sendLabel.textContent = t().send;
    root.querySelector('#send-btn')?.setAttribute('aria-label', t().sendMessage);
    root.querySelector('#emoji-trigger-btn')?.setAttribute('aria-label', t().pickEmoji);
    toggle.textContent = t().games + (invite ? ' •' : '');
    close.setAttribute('aria-label', t().close);
    resume.hidden = !!view || !canViewRound(state?.round);
    resume.textContent = active(state?.round) ? t().resume : t().resumeResult;
    resume.onclick = showRound;
    setStatus(error ? t()[error] : '');
    menu.replaceChildren(); game.replaceChildren();
    menu.hidden = !!view; game.hidden = !view;
    if (!view) {
      // Prompt packs are local. Do not advertise a multiplayer action before its
      // server is available (in particular, no Mystery Box placeholder).
      for (const id of tools) {
        if (!promptPacks.has(id) && !state) continue;
        const item = button('', event => activateTool(id, event.currentTarget));
        item.dataset.tool = id;
        item.className = 'anonymous-tool-row';
        item.setAttribute('aria-controls', game.id);
        const description = node('span', '', 'anonymous-tool-copy');
        description.append(node('strong', t()[id]), node('small', t().descriptions[id]));
        if (id === 'mystery' && mysteryTimer !== null) { item.classList.add('is-opening'); mysteryRow = item; }
        item.append(icon(id), description, icon('chevron', 'anonymous-tool-arrow')); menu.append(item);
      }
    } else {
      game.append(button(t().back, back));
      if (view === 'round') roundView(state?.round);
      else if (view === 'reveal') {
        title(t().discovery);
        game.append(revealPanel.element);
      }
      else if (promptPacks.has(view)) {
        title(t()[view]); info(t()[view === 'icebreak' ? 'iceNote' : 'emojiNote']);
        let prompts = promptPacks.get(view);
        if (view === 'icebreak') {
          const chips = node('div', '', 'anonymous-pack-chips');
          chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', t().packLabel);
          for (const pack of questionPacks) {
            const chip = button(`${pack.icon} ${copy(pack.title)}`, () => { packId = pack.id; render(true); });
            chip.className = 'anonymous-pack-chip';
            chip.setAttribute('aria-pressed', String(pack.id === packId));
            chips.append(chip);
          }
          game.append(chips);
          prompts = (questionPacks.find(pack => pack.id === packId) ?? questionPacks[0]).prompts;
        }
        const list = node('div', '', 'anonymous-icebreak-list');
        for (const p of prompts) list.append(button(copy(p.text), () => {
          if (!live()) return;
          const result = toComposer(copy(p.text));
          if (result === 'copied' && media.matches) mobile(false);
          setStatus(t()[result === 'copied' ? 'composer' : result === 'draft' ? 'draft' : 'notReady']);
        }));
        game.append(list);
      } else if (view === 'guess') {
        title(t().guess); info(t().guessRules);
        game.append(actions(button(t().guessInvite, () => { void start('guess'); }, busy || active(state?.round))));
      } else if (view === 'ab') {
        title(t().ab); info(t().rules);
        const selectors = modes.map(mode => button(t()[mode], () => { void start('ab', mode); }, busy || active(state?.round)));
        game.append(actions(...selectors));
      } else {
        title(t()[view]);
        info(t().continueChat);
        game.append(actions(button(t().invite, () => { void start(view); }, busy || active(state?.round))));
      }
    }
    compatibility();
  }
  root.classList.add('anonymous-workspace');
  panel.hidden = false; toggle.hidden = false;
  toggle.addEventListener('click', () => { mobile(!open, true); if (open) void refresh(); }, { signal: life.signal });
  close.addEventListener('click', () => mobile(false, true), { signal: life.signal });
  media.addEventListener('change', () => mobile(open), { signal: life.signal });
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) void refresh(); }, { signal: life.signal });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && media.matches && open && panel.contains(e.target)) mobile(false, true);
  }, { signal: life.signal });
  const timer = doc.defaultView.setInterval(() => { void refresh(); }, refreshMs);
  render(); void refresh();
  return {
    // Opens the panel on a tool (used by the chat options menu).
    show(id) {
      if (!live() || !tools.includes(id)) return;
      if (media.matches && !open) mobile(true);
      if (view === 'reveal') revealPanel.close();
      showTool(id);
      void refresh();
    },
    destroy({ roomEnded = false } = {}) {
      if (roomEnded) rememberView();
      cancelMystery();
      revealPanel.close();
      life.abort(); doc.defaultView.clearInterval(timer);
      menu.replaceChildren(); game.replaceChildren(); summary.replaceChildren(); status.textContent = '';
      percentLabel.textContent = '—'; percentLabel.removeAttribute('aria-label');
      panel.hidden = true; toggle.hidden = true;
      root.classList.remove('anonymous-workspace'); delete root.dataset.aaOpen;
    },
  };
}
