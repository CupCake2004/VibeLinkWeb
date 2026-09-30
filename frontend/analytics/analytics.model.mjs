// Stable semantic locations, not a psychometric test and not user-declared preferences.
export const CENTERS = Object.freeze([
  { id: 'clarity', ro: 'Claritate', en: 'Clarity', x: .16, y: .25, roDetail: 'Cum devin ideile ușor de urmărit în context.', enDetail: 'How ideas become easy to follow in context.' },
  { id: 'continuity', ro: 'Continuitate', en: 'Continuity', x: .40, y: .16, roDetail: 'Cum construiți mai departe pe subiectele începute.', enDetail: 'How you build on topics already introduced.' },
  { id: 'listening', ro: 'Ascultare', en: 'Listening', x: .65, y: .24, roDetail: 'Cum răspunzi la ceea ce a spus efectiv celălalt.', enDetail: 'How you respond to what the other person actually said.' },
  { id: 'reciprocity', ro: 'Reciprocitate', en: 'Reciprocity', x: .85, y: .42, roDetail: 'Spațiul oferit fiecăruia pentru a participa, fără a impune un raport 50/50.', enDetail: 'Room for both people to participate, without imposing a 50/50 split.' },
  { id: 'expression', ro: 'Expresivitate', en: 'Expression', x: .80, y: .76, roDetail: 'Felul în care exprimi emoții și intenții, nu numărul de emoji.', enDetail: 'How you express feelings and intentions, not the number of emoji.' },
  { id: 'rhythm', ro: 'Ritm', en: 'Rhythm', x: .56, y: .64, roDetail: 'Coordonarea intervențiilor; viteza singură nu dovedește interes.', enDetail: 'Coordination of turns; speed alone does not prove interest.' },
  { id: 'repair', ro: 'Clarificare', en: 'Repair', x: .33, y: .80, roDetail: 'Cum clarificați neînțelegerile, atunci când apar.', enDetail: 'How you clear up misunderstandings when they occur.' },
  { id: 'reflection', ro: 'Reflecție', en: 'Reflection', x: .12, y: .60, roDetail: 'Reconsiderarea ideilor și integrarea altor perspective.', enDetail: 'Reconsidering ideas and integrating other perspectives.' },
]);
export function nextCenter(currentId) {
  const index = CENTERS.findIndex(center => center.id === currentId);
  return CENTERS[(index + 1) % CENTERS.length];
}
export function emptyOverview(reason = 'not-ready') {
  return { schemaVersion: 2, source: 'conversation-service-v2', reason, coverage: null,
    dimensions: CENTERS.map(c => ({ id: c.id, status: 'insufficient', value: null, evidenceCount: 0 })) };
}
// Accept only the current server observation contract. No demo/legacy/keyword fallback.
// The contextual evaluator is not connected yet: no score is accepted in this stage.
export function parseOverview(input) {
  if (input?.schemaVersion !== 2 || input.source !== 'conversation-service-v2' ||
      !Array.isArray(input.dimensions) || input.dimensions.length !== 8) throw new Error('unsupported-analysis');
  const ids = new Set(input.dimensions.map(d => d?.id));
  if (ids.size !== 8 || CENTERS.some(c => !ids.has(c.id)) ||
      input.dimensions.some(d => d.value !== null || d.status !== 'insufficient')) throw new Error('unverified-analysis');
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const coverage = input.coverage;
  if (coverage && (!count(coverage.completedSessions) || !count(coverage.examinedRequests) ||
      !count(coverage.confirmedMessages) || coverage.examinedRequests > 25 ||
      coverage.completedSessions > coverage.examinedRequests)) throw new Error('invalid-coverage');
  return { ...emptyOverview(input.reason || 'collecting'), coverage: coverage ? {
    completedSessions: coverage.completedSessions, confirmedMessages: coverage.confirmedMessages,
    examinedRequests: coverage.examinedRequests, window: 'recent-25-requests' } : null };
}
export function centerHubs() {
  return CENTERS.map(c => ({ x: c.x, y: c.y, weight: 1, radius: 46 }));
}
