// Local, deterministic observations for the chat card. These are exploratory
// structural signals, not a validated measure of affinity, emotion or people.
export const DYNAMICS_VERSION = 'dialogue-structure-1';

const STOP_WORDS = new Set('a ai am are au ca ce cu da dar de din do ea el este eu in la mai nu o pe pentru sa se si sunt te tu un una unui the and are but for from have how i in is it me my of on or our she that this to we what with you your'.split(' '));
const words = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .match(/[\p{L}\p{N}]+/gu)?.filter(word => word.length >= 4 && !STOP_WORDS.has(word)) || [];

export function observeConversationDynamics(messages = []) {
  const latest = new Map();
  for (const [index, message] of (Array.isArray(messages) ? messages : []).entries()) {
    if (!message || message.isSystem || (message.kind && message.kind !== 'text') || !message.senderId) continue;
    const id = message.id ?? message.messageId ?? `position:${index}`;
    const revision = Number.isSafeInteger(message.revision) && message.revision > 0 ? message.revision : 1;
    const previous = latest.get(String(id));
    if (!previous || revision > previous.revision ||
        (revision === previous.revision && message.deletedAtMs != null && !previous.deleted))
      latest.set(String(id), { senderId: String(message.senderId), text: message.text,
        revision, deleted: message.deletedAtMs != null });
  }
  const eligible = [...latest.values()].filter(message => !message.deleted &&
    typeof message.text === 'string' && message.text.trim()).map(message => ({
    senderId: message.senderId, text: message.text.trim(),
  }));
  const participants = new Set(eligible.map(message => message.senderId));
  const turns = [];
  if (participants.size === 2) for (const message of eligible) {
    const last = turns.at(-1);
    if (last?.senderId === message.senderId) last.text += ` ${message.text}`;
    else turns.push({ senderId: message.senderId, text: message.text });
  }
  const recent = turns.slice(-16);
  const perPerson = [...participants].map(uid => recent.filter(turn => turn.senderId === uid)
    .reduce((sum, turn) => sum + Math.min(words(turn.text).length, 48), 0));
  const smaller = Math.min(...perPerson);
  const larger = Math.max(...perPerson);
  // A wide range of participation is accepted; 50/50 is not an ideal.
  const balance = larger && smaller ? Math.round(100 * Math.min(1, Math.sqrt((smaller / larger) / 0.45))) : null;
  let topicalPairs = 0;
  let explicitLinks = 0;
  let topicalQuestions = 0;
  let linkedQuestions = 0;
  for (let index = 1; index < recent.length; index += 1) {
    const previous = recent[index - 1];
    const current = recent[index];
    const previousWords = new Set(words(previous.text));
    const currentWords = new Set(words(current.text));
    if (previousWords.size < 2 || currentWords.size < 2) continue;
    topicalPairs += 1;
    const linked = [...previousWords].some(word => currentWords.has(word));
    if (linked) explicitLinks += 1;
    if (previous.text.includes('?')) {
      topicalQuestions += 1;
      if (linked) linkedQuestions += 1;
    }
  }
  const continuity = topicalPairs >= 3 ? Math.round(50 + 50 * explicitLinks / topicalPairs) : null;
  const followUp = topicalQuestions >= 2 ? Math.round(50 + 50 * linkedQuestions / topicalQuestions) : null;
  const indicators = { balance, continuity, followUp };
  const enough = recent.length >= 6 && perPerson.every(value => value >= 6) && topicalPairs >= 3;
  const weights = { balance: .45, continuity: .35, followUp: .20 };
  const measured = Object.entries(indicators).filter(([, value]) => value !== null);
  const weight = measured.reduce((sum, [key]) => sum + weights[key], 0);
  const value = enough && weight ? Math.round(measured.reduce((sum, [key, result]) => sum + weights[key] * result, 0) / weight) : null;
  return {
    version: DYNAMICS_VERSION,
    value,
    status: value === null ? 'insufficient' : recent.length >= 12 && topicalPairs >= 6 ? 'developing' : 'forming',
    indicators: value === null ? { balance: null, continuity: null, followUp: null } : indicators,
    evidence: { messages: eligible.length, turns: turns.length, recentTurns: recent.length, topicalPairs, topicalQuestions },
  };
}
