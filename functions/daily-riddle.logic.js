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
  // Appended 2026-12-16; keep new riddles at the end.
  ['spider', 'Câte picioare are un păianjen?', 'How many legs does a spider have?', '8'],
  ['hour', 'Câte minute are o oră și jumătate?', 'How many minutes are in an hour and a half?', '90'],
  ['odd', 'Ce număr urmează: 1, 3, 5, 7, ...?', 'What comes next: 1, 3, 5, 7, ...?', '9'],
  ['wheels', 'Câte roți au împreună trei biciclete?', 'How many wheels do three bicycles have together?', '6'],
  ['year', 'Câte luni are un an?', 'How many months are in a year?', '12'],
  ['fingers', 'Câte degete au două mâini?', 'How many fingers are on two hands?', '10'],
  ['fives', 'Ce număr urmează: 5, 10, 15, 20, ...?', 'What comes next: 5, 10, 15, 20, ...?', '25'],
  ['double', 'Cât este dublul lui 12?', 'What is double 12?', '24'],
  ['cube', 'Câte fețe are un cub?', 'How many faces does a cube have?', '6'],
  ['birds', 'Pe o creangă stau 7 vrăbii. Una zboară. Câte rămân?', 'Seven sparrows sit on a branch. One flies away. How many remain?', '6'],
  ['weekend', 'Câte zile are un weekend obișnuit?', 'How many days are in a normal weekend?', '2'],
  ['squares', 'Ce număr urmează: 1, 4, 9, 16, ...?', 'What comes next: 1, 4, 9, 16, ...?', '25'],
  ['halfhour', 'Câte secunde are jumătate de minut?', 'How many seconds are in half a minute?', '30'],
  ['octopus', 'Câte brațe are o caracatiță?', 'How many arms does an octopus have?', '8'],
  ['sum', 'Cât fac 7 + 8?', 'What is 7 + 8?', '15'],
  ['seasons', 'Câte anotimpuri are un an?', 'How many seasons are in a year?', '4'],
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
