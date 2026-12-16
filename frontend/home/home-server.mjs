// Home dashboard values that the server owns: the daily riddle (minutes only
// for a correct answer), the Time Bank and streak wallet, and the history of
// ended conversations. Nothing here writes balances from the browser.
import { doc, onSnapshot } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-functions.js';

const lang = () => (window.LanguageProvider?.currentLang ?? localStorage.getItem('appLang')) === 'en' ? 'en' : 'ro';
const t = (ro, en) => lang() === 'en' ? en : ro;
const utcDay = ms => new Date(ms).toISOString().slice(0, 10);
const validWallet = w => w && ['availableMinutes', 'currentStreak'].every(k => Number.isSafeInteger(w[k]) && w[k] >= 0) &&
  (w.lastStreakDay === null || w.lastStreakDay === undefined || /^\d{4}-\d{2}-\d{2}$/u.test(w.lastStreakDay));

export function mountServerHome(home, { app, auth, db }) {
  const functions = getFunctions(app, 'us-central1');
  const call = async (name, data = {}) => (await httpsCallable(functions, name, { timeout: 12000 })(data)).data;
  const $ = id => document.getElementById(id);
  let uid = null, epoch = 0, wallet = null, quest = null, questState = 'loading', entries = null, unsubscribeWallet = null, busy = false;

  function streakOf(value) {
    if (!value?.lastStreakDay) return 0;
    const today = utcDay(Date.now()), yesterday = utcDay(Date.now() - 86400000);
    return [today, yesterday].includes(value.lastStreakDay) ? value.currentStreak : 0;
  }
  function minutes() { return wallet ? wallet.availableMinutes : quest?.availableMinutes ?? null; }
  function renderWallet() {
    const available = minutes();
    if (available === null) return;
    const streak = wallet ? streakOf(wallet) : 0;
    if ($('user-timebank-value')) $('user-timebank-value').textContent = `${available} min`;
    if ($('hud-timebank')) $('hud-timebank').textContent = `${available} min`;
    if ($('user-streak-value')) $('user-streak-value').textContent = lang() === 'en' ? `${streak} ${streak === 1 ? 'day' : 'days'}` : `${streak} ${streak === 1 ? 'zi' : 'zile'}`;
    // Streak achievements follow the server streak, once per day.
    if (uid && wallet?.lastStreakDay === utcDay(Date.now()) && window.AchievementEngine) {
      const key = `vibelink_server_streak_ach_${uid}`;
      try {
        if (localStorage.getItem(key) !== wallet.lastStreakDay) {
          localStorage.setItem(key, wallet.lastStreakDay);
          window.AchievementEngine.increment('days_streak', 1);
          if ([0, 6].includes(new Date().getDay())) window.AchievementEngine.increment('weekend_warrior', 1);
        }
      } catch { /* storage unavailable: skip the local achievement counter */ }
    }
  }

  function renderQuest() {
    const label = document.querySelector('.icebreaker-header .ib-label');
    if (label) label.innerHTML = `<i class="fa-solid fa-brain"></i> ${t('Ghicitoarea zilei', 'Daily riddle')}`;
    const topic = $('daily-topic-text'), activeArea = $('quest-active-area'), doneArea = $('quest-completed-area');
    const input = $('quest-inline-input'), hint = document.querySelector('#quest-active-area .reward-hint');
    if (!topic || !activeArea || !doneArea) return;
    if (input) { input.placeholder = t('Răspunsul tău (număr)', 'Your answer (number)'); input.inputMode = 'numeric'; input.maxLength = 6; }
    if (hint) hint.innerHTML = `<i class="fa-solid fa-gift"></i> ${t('+5 min dacă e corect', '+5 min if correct')}`;
    const badge = doneArea.querySelector('.success-badge'), quote = doneArea.querySelector('.quote-finish');
    const finish = (ok, title, text) => {
      activeArea.classList.add('hidden'); doneArea.classList.remove('hidden');
      if (badge) badge.innerHTML = `<i class="fa-solid ${ok ? 'fa-check' : 'fa-xmark'}"></i> ${title}`;
      if (quote) quote.textContent = text;
    };
    if (questState === 'unavailable') {
      topic.textContent = t('Ghicitoarea zilei este disponibilă pentru conturile cu email confirmat.',
        'The daily riddle is available for accounts with a confirmed email.');
      finish(false, t('Indisponibil', 'Unavailable'), t('Confirmă emailul și revino.', 'Confirm your email and come back.'));
      return;
    }
    if (!quest) { topic.textContent = t('Se încarcă ghicitoarea…', 'Loading the riddle…'); return; }
    topic.textContent = `"${quest.question.prompt}"`;
    if (quest.solved) { finish(true, t('Corect!', 'Correct!'), t('Ai primit 5 minute în Time Bank. Revino mâine.', 'You earned 5 minutes. Come back tomorrow.')); return; }
    if (quest.attemptsUsed >= quest.maxAttempts) {
      finish(false, t('Nu de data asta', 'Not this time'), t('Răspunsul nu a fost corect, deci nu ai primit minute. Revino mâine.', 'The answer was not correct, so no minutes were added. Come back tomorrow.'));
      return;
    }
    activeArea.classList.remove('hidden'); doneArea.classList.add('hidden');
  }

  async function loadQuest(generation) {
    try {
      const next = await call('getConversationDailyQuestV2', { locale: lang() });
      if (generation !== epoch) return;
      quest = next; questState = 'ready';
    } catch (error) {
      if (generation !== epoch) return;
      questState = error?.details?.reason === 'conversation-v2-disabled' || error?.code === 'functions/permission-denied' ? 'unavailable' : 'retry';
    }
    renderQuest(); renderWallet();
  }

  async function submit() {
    const input = $('quest-inline-input'), button = $('submit-quest-inline-btn');
    const answer = input?.value.trim() ?? '';
    if (!uid || !quest || busy) return;
    if (!/^\d{1,3}$/u.test(answer)) { home.showNotification(t('Răspunsul este un număr.', 'The answer is a number.'), 'error'); return; }
    busy = true; if (button) button.disabled = true;
    const generation = epoch;
    try {
      const result = await call('completeConversationDailyQuestV2', { questionId: quest.question.id, answer });
      if (generation !== epoch) return;
      quest = { ...quest, solved: result.correct === true, attemptsUsed: result.attemptsUsed, maxAttempts: result.maxAttempts,
        availableMinutes: result.availableMinutes };
      if (result.awarded) {
        home.showNotification(t('Corect! +5 minute în Time Bank.', 'Correct! +5 minutes in your Time Bank.'), 'reward');
        window.AchievementEngine?.increment('journalist', 1);
      }
      else if (result.reason === 'legacy-completed') home.showNotification(t('Ai completat deja provocarea de azi.', 'You already completed today’s challenge.'), 'error');
      else if (!result.correct && result.attemptsUsed < result.maxAttempts) home.showNotification(t('Greșit. Mai ai o încercare.', 'Wrong. You have one more try.'), 'error');
      else if (!result.correct) home.showNotification(t('Greșit. Nu ai primit minute azi.', 'Wrong. No minutes today.'), 'error');
      if (input) input.value = '';
    } catch (error) {
      if (generation === epoch) {
        const changed = error?.details?.reason === 'daily-question-changed';
        home.showNotification(changed ? t('Ghicitoarea s-a schimbat. Încearcă din nou.', 'The riddle changed. Try again.')
          : t('Răspunsul nu a fost trimis. Încearcă din nou.', 'Your answer was not sent. Try again.'), 'error');
        if (changed) void loadQuest(generation);
      }
    } finally {
      busy = false; if (button) button.disabled = false;
      if (generation === epoch) { renderQuest(); renderWallet(); }
    }
  }

  function duration(seconds) {
    const m = Math.floor(seconds / 60), s = seconds % 60;
    return m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
  }
  function when(ms) {
    const d = new Date(ms), now = new Date(), yesterday = new Date(Date.now() - 86400000);
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (d.toDateString() === now.toDateString()) return `${t('Azi', 'Today')}, ${hm}`;
    if (d.toDateString() === yesterday.toDateString()) return `${t('Ieri', 'Yesterday')}, ${hm}`;
    return `${d.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'ro-RO')} ${hm}`;
  }
  function renderHistory() {
    const list = $('history-list');
    if (!list || entries === null) return false;
    list.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('div'); empty.className = 'empty-history';
      empty.style.cssText = 'opacity:0.5; text-align:center; padding:20px;';
      empty.innerHTML = '<i class="fa-regular fa-clock" style="font-size:20px; margin-bottom:5px;"></i>';
      const p = document.createElement('p'); p.style.cssText = 'font-size:12px; margin:0;';
      p.textContent = t('Conversațiile încheiate apar aici.', 'Finished conversations appear here.');
      empty.append(p); list.append(empty); return true;
    }
    for (const entry of entries) {
      const row = document.createElement('div'); row.className = 'recent-item';
      row.innerHTML = '<div class="avatar-small chill"><i class="fa-solid fa-user-secret"></i></div><div class="recent-info"><span class="r-name"></span><span class="r-time" style="font-size:11px; opacity:0.7;"><i class="fa-regular fa-calendar"></i> <span data-when></span> • <i class="fa-solid fa-stopwatch"></i> <span data-length></span></span></div>';
      row.querySelector('.r-name').textContent = t('Partener anonim', 'Anonymous partner');
      row.querySelector('[data-when]').textContent = when(entry.endedAtMs);
      row.querySelector('[data-length]').textContent = duration(entry.durationSeconds);
      list.append(row);
    }
    return true;
  }
  async function loadHistory(generation) {
    try {
      const page = await call('getConversationHistoryV2');
      if (generation !== epoch || !Array.isArray(page?.entries)) return;
      entries = page.entries.filter(e => Number.isSafeInteger(e?.endedAtMs) && Number.isSafeInteger(e?.durationSeconds) && e.durationSeconds >= 0);
      renderHistory();
    } catch { /* Keep the existing list. */ }
  }

  onAuthStateChanged(auth, user => {
    const next = user && !user.isAnonymous ? user.uid : null;
    if (next === uid) return;
    epoch++; uid = next; wallet = null; quest = null; entries = null; questState = 'loading';
    unsubscribeWallet?.(); unsubscribeWallet = null;
    if (!uid) return;
    const generation = epoch;
    renderQuest();
    unsubscribeWallet = onSnapshot(doc(db, 'conversation_wallets', uid), snapshot => {
      if (generation !== epoch) return;
      const value = snapshot.exists() ? snapshot.data() : null;
      wallet = validWallet(value) ? value : null;
      renderWallet();
    }, () => {});
    void loadQuest(generation); void loadHistory(generation);
  });
  document.addEventListener('vibelink:conversation-changed', () => {
    if (!uid) return;
    const generation = epoch;
    setTimeout(() => { if (generation === epoch) { void loadHistory(generation); void loadQuest(generation); } }, 1500);
  });
  document.addEventListener('click', event => {
    if (event.target.closest?.('#submit-quest-inline-btn')) { event.preventDefault(); void submit(); }
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Enter' && event.target?.id === 'quest-inline-input') { event.preventDefault(); void submit(); }
  }, true);

  return {
    // Values the server owns replace the older browser-written ones.
    merge(data) {
      const available = minutes();
      return { ...data, ...(available === null ? {} : { timeBank: available }), ...(wallet ? { currentStreak: streakOf(wallet) } : {}) };
    },
    renderQuest, renderHistory, renderWallet,
  };
}
