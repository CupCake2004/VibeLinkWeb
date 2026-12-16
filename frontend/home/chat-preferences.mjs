// Personal chat preferences from Settings, applied on this device only.
// Messages are end-to-end encrypted, so filtering happens after decryption,
// for the reader, and never changes what the sender wrote.
import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.11.1/firebase-firestore.js';

const fold = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Exact words (after removing diacritics) and longer stems for inflected forms.
const LEVELS = {
  low: {
    words: ['muie', 'pizda', 'pizdei', 'pula', 'pulii', 'fut', 'futu', 'fute', 'futut', 'futui', 'futeti', 'futem', 'cur', 'curva', 'curve', 'curvei',
      'fuck', 'fucking', 'fucked', 'cunt', 'cock', 'dick', 'pussy', 'whore', 'slut', 'nigger', 'faggot', 'cumshot', 'porn'],
    stems: ['pizd', 'muist', 'curvar', 'fuck', 'motherf'],
  },
  medium: {
    words: ['dracu', 'naiba', 'cacat', 'rahat', 'bou', 'boule', 'idiot', 'idiotule', 'prost', 'proasta', 'proastei', 'proastele',
      'tampit', 'tampita', 'cretin', 'cretina', 'jegos', 'jegoasa', 'nesimtit', 'nesimtito', 'retardat', 'handicapat',
      'shit', 'bitch', 'bastard', 'asshole', 'ass', 'damn', 'crap', 'bullshit', 'moron', 'retard', 'jerk', 'dumbass'],
    stems: ['cacat', 'shit', 'bitch', 'asshol', 'bullsh', 'retard'],
  },
  high: {
    words: ['naibii', 'dracului', 'tacanit', 'nebun', 'nebuno', 'fraier', 'fraiere', 'fraiero', 'tont', 'tonto', 'prostule',
      'stupid', 'stupido', 'dumb', 'loser', 'idiots', 'hell', 'sucks', 'sexy', 'nude', 'nudes', 'boobs', 'horny', 'sex'],
    stems: ['fraier', 'stupid'],
  },
};
const ORDER = ['low', 'medium', 'high'];
function vocabulary(level) {
  const include = ORDER.slice(0, Math.max(0, ORDER.indexOf(level)) + 1);
  const words = new Set(), stems = [];
  for (const key of include) { LEVELS[key].words.forEach(w => words.add(w)); stems.push(...LEVELS[key].stems); }
  return { words, stems };
}
const cache = new Map();

export function filterExplicit(text, level) {
  if (typeof text !== 'string' || !ORDER.includes(level)) return { text, masked: 0 };
  if (!cache.has(level)) cache.set(level, vocabulary(level));
  const { words, stems } = cache.get(level);
  let masked = 0;
  const out = text.replace(/[\p{L}\p{N}]+/gu, token => {
    const plain = fold(token);
    if (words.has(plain) || stems.some(stem => plain.length > stem.length && plain.startsWith(stem))) {
      masked++;
      return token[0] + '•'.repeat(Math.max(2, token.length - 1));
    }
    return token;
  });
  return { text: out, masked };
}

// Reads the owner's own settings document (owner-only by Firestore rules).
export async function loadChatPreferences(db, uid) {
  try {
    const snapshot = await getDoc(doc(db, 'user_settings', uid));
    const data = snapshot.exists() ? snapshot.data() : {};
    const explicit = data.explicit_content ?? {};
    return {
      explicitFilter: explicit.isEnabled === true && ORDER.includes(explicit.filterLevel) ? explicit.filterLevel : null,
    };
  } catch {
    return { explicitFilter: null };
  }
}

// Daily limit from Settings, measured by the app time tracker on this device.
export function dailyLimitState() {
  const state = window.TimeTracker?.getDailyLimitState?.();
  return state && Number.isSafeInteger(state.limitMinutes) ? state : { limitMinutes: 0, usedMinutes: 0, exceeded: false };
}
