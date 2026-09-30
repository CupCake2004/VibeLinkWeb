export const FACTS = [
  { id: 'birthDate', type: 'date', ro: 'Vârsta', en: 'Age', hint: 'Data nașterii rămâne privată. Jocul va folosi doar vârsta.' },
  { id: 'hobby', ro: 'Ce îți place să faci', en: 'A favourite hobby', choices: ['reading', 'music', 'gaming', 'cooking', 'sport', 'art', 'nature', 'photography'] },
  { id: 'music', ro: 'Muzica ta', en: 'Your music', choices: ['pop', 'rock', 'jazz', 'electronic', 'hiphop', 'classical', 'folk', 'mixed'] },
  { id: 'weekend', ro: 'Weekendul ideal', en: 'An ideal weekend', choices: ['outdoors', 'friends', 'quiet', 'exploring', 'creative', 'spontaneous'] },
  { id: 'place', ro: 'Unde ai evada', en: 'A favourite escape', choices: ['mountains', 'sea', 'forest', 'city', 'countryside'] },
  { id: 'drink', ro: 'Ce alegi la o pauză', en: 'Your break-time drink', choices: ['coffee', 'tea', 'water', 'juice', 'cocoa'] },
];
export const CHOICES = {
  reading: ['Lectură', 'Reading'], music: ['Muzică', 'Music'], gaming: ['Jocuri', 'Gaming'], cooking: ['Gătit', 'Cooking'], sport: ['Sport', 'Sport'], art: ['Artă', 'Art'], nature: ['Natură', 'Nature'], photography: ['Fotografie', 'Photography'],
  pop: ['Pop', 'Pop'], rock: ['Rock', 'Rock'], jazz: ['Jazz', 'Jazz'], electronic: ['Electronică', 'Electronic'], hiphop: ['Hip-hop', 'Hip-hop'], classical: ['Clasică', 'Classical'], folk: ['Folk', 'Folk'], mixed: ['Un mix', 'A mix'],
  outdoors: ['În natură', 'Outdoors'], friends: ['Cu prietenii', 'With friends'], quiet: ['Liniște acasă', 'Quiet time at home'], exploring: ['Explorând', 'Exploring'], creative: ['Creând ceva', 'Creating something'], spontaneous: ['Fără plan', 'No plans'],
  mountains: ['Munte', 'Mountains'], sea: ['Mare', 'Seaside'], forest: ['Pădure', 'Forest'], city: ['Oraș', 'City'], countryside: ['La țară', 'Countryside'],
  coffee: ['Cafea', 'Coffee'], tea: ['Ceai', 'Tea'], water: ['Apă', 'Water'], juice: ['Suc', 'Juice'], cocoa: ['Cacao', 'Cocoa'],
};
export function ageAt(value, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  const age = today.getUTCFullYear() - y - (today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d) ? 1 : 0);
  return age >= 0 && age <= 120 ? age : null;
}
export function normalizeDiscovery(input = {}, today = new Date()) {
  const answers = {}, enabledFacts = [];
  for (const fact of FACTS) {
    const value = input.answers?.[fact.id];
    if (value === '' || value == null) continue;
    if (fact.type === 'date' ? ageAt(value, today) === null : !fact.choices.includes(value)) throw new Error(`invalid:${fact.id}`);
    answers[fact.id] = value;
    if (Array.isArray(input.enabledFacts) && input.enabledFacts.includes(fact.id)) enabledFacts.push(fact.id);
  }
  return { schemaVersion: 1, answers, enabledFacts };
}
// Saved preferences are self-declared. A later game must validate and snapshot them on the server.
export function planDiscoverySave(current, draft, expectedRevision) {
  if (current && current.schemaVersion !== 1) throw new Error('unsupported-version');
  const revision = current?.revision ?? 0;
  if (!Number.isSafeInteger(revision) || revision < 0 || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= Number.MAX_SAFE_INTEGER || revision !== expectedRevision) throw new Error('conflict');
  return { ...normalizeDiscovery(draft), revision: expectedRevision + 1 };
}
