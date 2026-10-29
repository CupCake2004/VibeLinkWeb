// Conservative, on-device RO/EN discourse baseline. No network, persistence,
// sentiment inference or compatibility score. Its labels are candidates until
// a separately adjudicated evaluation passes the product acceptance gates.
import { CENTER_IDS } from './dialogue-observations.mjs';

export const LOCAL_SEMANTIC_VERSION = 'local-discourse-ro-en-2';
const MAX_TURN_LENGTH = 4000;
const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’‘]/gu, "'").replace(/[\u2010-\u2011]/gu, '-').replace(/\s+/gu, ' ').toLowerCase();
const words = value => fold(value).match(/[\p{L}\p{N}]+/gu) || [];

function assertionText(value) {
  // Surface markers inside quotes/code are not assertions by this speaker.
  // This is a conservative guard, not a general quotation/negation parser.
  const unquoted = value.replace(/```[\s\S]*?```/gu, ' ')
    .replace(/^\s*>.*$/gmu, ' ')
    .replace(/"[^"\n]*"|“[^”\n]*”|„[^”\n]*”|«[^»\n]*»|`[^`\n]*`/gu, ' ')
    .replace(/(^|[\s:(])'[^'\n]+'(?=$|[\s.,;:!?])/gu, '$1 ');
  // Unclosed/unsupported double quotation is ambiguous; do not guess its scope.
  return /["“”„«»`]/u.test(unquoted) ? null : fold(unquoted);
}

const PACKS = Object.freeze({
  ro: {
    stop: new Set('acasa aici acum ai am are asta bine care cand ce cine cum cu da daca dar de din dupa este eu fi fost in la mai meu ne noi nu o pe pentru sa se si sunt te tine tot tu un una unde va vreau'.split(' ')),
    aliases: { filme: 'film', filmul: 'film', filmului: 'film', muzica: 'muzic', muzicii: 'muzic',
      sportul: 'sport', cartile: 'carte', cartea: 'carte', jocuri: 'joc', jocul: 'joc' },
    acknowledgment: /\b(?:ai dreptate|inteleg ce spui|am inteles ce spui|dupa cum ai spus|cum ai spus)\b/u,
    explanation: /\b(?:pentru ca|deoarece|inseamna ca|adica|vreau sa spun|ma refer la|motivul este)\b/u,
    clarification: /\b(?:nu am inteles|poti (?:sa )?(?:explici|clarifici)|ce vrei sa spui|la ce te referi)\b/u,
    repair: /\b(?:vreau sa spun|ma refer la|altfel spus|mai exact|scuze|imi pare rau|prin asta)\b/u,
    refusal: /\b(?:nu vreau sa (?:explic|clarific)|nu am de gand sa (?:explic|clarific))\b/u,
    unread: /\b(?:nu am citit (?:ce ai spus|mesajul)|nici nu am citit)\b/u,
    feeling: /\b(?:ma simt|m-am simtit|simt ca|mi-a fost (?:teama|frica)|sunt (?:bucuros|trist|ingrijorat))\b/u,
    reconsider: /\b(?:m-am razgandit|mi-am schimbat parerea|vad acum altfel|nu m-am gandit la asta|ai dreptate.*(?:acum|cred))\b/u,
    ambiguousAssertion: /\b(?:(?:el|ea|ei|ele|cineva|autorul|personajul)\s+(?:(?:mi|ti|ne)-a\s+|(?:a|au)\s+)?(?:spus|scris|zis|afirmat)|fraza|expresia|citatul|exemplul|nu (?:e|este|era) (?:adevarat|corect) ca|nu (?:spun|afirm|sustin) ca)\b/u,
  },
  en: {
    stop: new Set('a about all am an and are as at be because been but can could did do does for from had has have i if in is it like me more my of on or our so than that the their them there these this to was we were what when where which who why with would you your'.split(' ')),
    aliases: { movies: 'film', movie: 'film', films: 'film', music: 'music',
      songs: 'music', song: 'music', sports: 'sport', books: 'book', games: 'game' },
    acknowledgment: /\b(?:you are right|i see what you mean|i understand what you mean|as you said|like you said)\b/u,
    explanation: /\b(?:because|the reason is|that means|what i mean is|i meant|in other words)\b/u,
    clarification: /\b(?:i (?:did not|don't) understand|can you (?:explain|clarify)|could you (?:explain|clarify)|what do you mean)\b/u,
    repair: /\b(?:i meant|what i mean is|in other words|more precisely|sorry|let me explain)\b/u,
    refusal: /\b(?:i (?:will not|won't|refuse to) (?:explain|clarify))\b/u,
    unread: /\b(?:i (?:did not|didn't|have not|haven't) read (?:your message|what you said)|i never read your message)\b/u,
    feeling: /\b(?:i feel|i felt|i am (?:happy|sad|worried|afraid)|i'm (?:happy|sad|worried|afraid))\b/u,
    reconsider: /\b(?:i changed my mind|i see it differently now|i had not thought of that|you are right.*(?:now|think))\b/u,
    ambiguousAssertion: /\b(?:(?:he|she|they|someone|the (?:author|character))\s+(?:(?:had|has)\s+)?(?:said|wrote|says|writes|claimed|told (?:me|us|you))|phrase|quotation|example|(?:it|that|this) (?:is|was) (?:not|never) true|it (?:isn't|wasn't) true|i (?:do not|don't) (?:claim|say|mean))\b/u,
  },
});

function content(text, pack) {
  return new Set(words(text).filter(word => word.length >= 4 && !pack.stop.has(word))
    .map(word => pack.aliases[word] || word));
}

function classify(opportunity, dimensionId) {
  const pack = PACKS[opportunity.language];
  if (!pack || typeof opportunity.priorText !== 'string' || typeof opportunity.replyText !== 'string' ||
      opportunity.priorText.length > MAX_TURN_LENGTH || opportunity.replyText.length > MAX_TURN_LENGTH)
    return 'abstain';
  const prior = assertionText(opportunity.priorText), reply = assertionText(opportunity.replyText);
  if (prior === null || reply === null) return 'abstain';
  // Reported speech and denied assertions can invert a marker's meaning.
  // Keep these uncertain instead of treating a matched substring as evidence.
  if (dimensionId !== 'continuity' && pack.ambiguousAssertion.test(reply)) return 'abstain';
  const priorTopics = content(prior, pack), replyTopics = content(reply, pack);
  const overlap = [...priorTopics].filter(word => replyTopics.has(word)).length;
  const enoughReply = words(reply).length >= 6;
  const question = opportunity.priorText.includes('?');
  switch (dimensionId) {
    case 'clarity':
      return question && overlap >= 1 && enoughReply && !pack.refusal.test(reply) &&
        pack.explanation.test(reply) ? 'support' : 'abstain';
    case 'continuity':
      return overlap >= 2 && enoughReply ? 'support' : 'abstain';
    case 'listening':
      if (pack.unread.test(reply)) return 'counter';
      return overlap >= 1 && enoughReply && (pack.acknowledgment.test(reply) || question && pack.explanation.test(reply))
        ? 'support' : 'abstain';
    case 'expression':
      return enoughReply && pack.feeling.test(reply) ? 'support' : 'abstain';
    case 'repair':
      if (!pack.clarification.test(prior)) return 'abstain';
      if (pack.refusal.test(reply)) return 'counter';
      return enoughReply && (pack.repair.test(reply) || pack.explanation.test(reply)) ? 'support' : 'abstain';
    case 'reflection':
      return enoughReply && pack.reconsider.test(reply) ? 'support' : 'abstain';
    // Participation and timing are structural observations, not semantic
    // judgments about the quality or speed of an individual reply.
    case 'reciprocity':
    case 'rhythm':
      return 'abstain';
    default:
      throw new TypeError('unsupported-dimension');
  }
}

export const localSemanticEvaluator = Object.freeze({
  version: LOCAL_SEMANTIC_VERSION,
  async evaluateBatch({ centerIds, opportunities }) {
    if (!Array.isArray(opportunities) || !Array.isArray(centerIds) ||
        centerIds.some(id => !CENTER_IDS.includes(id))) throw new TypeError('invalid-evaluator-input');
    return opportunities.flatMap(opportunity => centerIds.map(dimensionId => {
      const label = classify(opportunity, dimensionId);
      const evidenceMessageIds = label === 'abstain' ? [] :
        dimensionId === 'expression' || dimensionId === 'reflection'
          ? opportunity.evidenceMessageIds.slice(-1) : [...opportunity.evidenceMessageIds];
      return { dimensionId, opportunityId: opportunity.id,
        actorUid: opportunity.actorUid, label, evidenceMessageIds };
    }));
  },
});
