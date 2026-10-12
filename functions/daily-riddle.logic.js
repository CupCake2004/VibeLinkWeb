'use strict';

// Answers stay server-side. All questions have a single, objective numeric
// answer; free-form personal journal entries are never graded as riddles.
const RIDDLES = Object.freeze([
  ['months', 'Câte luni din an au cel puțin 28 de zile?', 'How many months have at least 28 days?', '12'],
  ['apples', 'Ai trei mere și iei două. Câte mere ai?', 'You have three apples and take two. How many do you have?', '2'],
  ['sequence', 'Ce număr urmează: 2, 4, 8, 16, ...?', 'What comes next: 2, 4, 8, 16, ...?', '32'],
  ['triangles', 'Câte colțuri au împreună două triunghiuri?', 'How many corners do two triangles have together?', '6'],
  ['candles', 'Cinci lumânări ard; stingi două. Câte mai ard?', 'Five candles are burning; you blow out two. How many still burn?', '3'],
  ['half18', 'Cât este jumătate din 18?', 'What is half of 18?', '9'],
  ['hexagon', 'Câte laturi are un hexagon?', 'How many sides does a hexagon have?', '6'],
  ['clock', 'Ceasul arată ora 3. Ce oră arată peste două ore?', 'The clock shows 3. What time will it show two hours later?', '5'],
  ['week', 'Câte zile are o săptămână?', 'How many days are in a week?', '7'],
  ['quarter', 'Câte minute are un sfert de oră?', 'How many minutes are in a quarter of an hour?', '15'],
  ['pairs', 'Câte perechi poți forma din șase șosete, fără să rămână vreuna?', 'How many pairs can six socks make, with none left over?', '3'],
  ['legs', 'Câte picioare au împreună două scaune obișnuite, fiecare cu patru picioare?', 'How many legs do two ordinary four-legged chairs have together?', '8'],
  ['dozen', 'Câte obiecte sunt în două duzini?', 'How many objects are in two dozen?', '24'],
  ['square', 'Câte colțuri au trei pătrate la un loc?', 'How many corners do three squares have in total?', '12'],
].map(([id, ro, en, answer]) => Object.freeze({ id, ro, en, answer })));

function riddleForDay(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(`${day}T00:00:00Z`)))
    throw new Error('invalid-day');
  const index = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000) % RIDDLES.length;
  return RIDDLES[index];
}

function normalizeAnswer(value) {
  if (typeof value !== 'string' || value.length > 40) return null;
  const normalized = value.trim().replace(/^0+(?=\d)/, '');
  return /^\d{1,3}$/.test(normalized) ? normalized : null;
}

function answerIsCorrect(riddle, value) { return normalizeAnswer(value) === riddle.answer; }

function publicRiddle(riddle, locale = 'ro') {
  return { id: riddle.id, prompt: locale === 'en' ? riddle.en : riddle.ro };
}

module.exports = { RIDDLES, riddleForDay, normalizeAnswer, answerIsCorrect, publicRiddle };
