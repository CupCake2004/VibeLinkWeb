// Stable IDs are persisted in rooms. Never reuse an ID for a different question.
export const CATALOG_VERSION = 1;
const pack = (id, group, icon, title, description, depth, prompts) => Object.freeze({
  id, group, icon, title, description, depth, requires: [],
  prompts: Object.freeze(prompts.map(([ro, en], index) => Object.freeze({
    id: `${id}-${String(index + 1).padStart(2, '0')}`, packId: id,
    kind: 'conversation_prompt', depth, text: { ro, en },
  }))),
});
export const PACKS = Object.freeze([
  pack('icebreak', 'connect', '✦', { ro: 'Primul pas', en: 'First steps' },
    { ro: 'Lucruri mici care deschid conversații.', en: 'Small things that start conversations.' }, 1, [
    ['Ce lucru mărunt ți-a făcut ziua mai bună?', 'What little thing made your day better?'],
    ['Ce loc din orașul tău ai arăta unui prieten venit în vizită?', 'Which place in your town would you show a visiting friend?'],
    ['Ce ai învățat recent doar din curiozitate?', 'What have you learned recently just out of curiosity?'],
    ['Cum arată pentru tine o dimineață fără grabă?', 'What does an unhurried morning look like for you?'],
    ['Ce melodie ai pune la începutul unui drum lung?', 'Which song would you play at the start of a long journey?'],
    ['Ce lucru obișnuit ți se pare subapreciat?', 'What everyday thing do you think is underrated?'],
    ['Despre ce subiect ai putea povesti cu plăcere zece minute?', 'Which subject would you happily talk about for ten minutes?'],
    ['Ce ai vrea să încerci într-o după-amiază liberă?', 'What would you like to try on a free afternoon?'],
  ]),
  pack('choices', 'play', '⇄', { ro: 'Tu ce alegi?', en: 'Your choice' },
    { ro: 'Două variante. Povestea e în motiv.', en: 'Two options. The story is in the reason.' }, 1, [
    ['O zi fără plan sau un itinerar pregătit? Ce te atrage la alegerea ta?', 'A day without plans or a prepared itinerary? What draws you to your choice?'],
    ['Ai prefera să poți cânta la orice instrument sau să vorbești orice limbă?', 'Would you rather play every instrument or speak every language?'],
    ['Un concert mic sau un festival mare? De ce?', 'A small concert or a big festival? Why?'],
    ['O cabană cu ploaie la geam sau un cort sub stele?', 'A cabin with rain at the window or a tent under the stars?'],
    ['Ai alege să explorezi adâncul oceanului sau suprafața Lunii?', 'Would you choose to explore the deep ocean or the surface of the Moon?'],
    ['Să gătești ceva nou sau să comanzi felul preferat?', 'Cook something new or order your favourite dish?'],
    ['O fotografie reușită sau un jurnal al călătoriei?', 'A great photograph or a journal of the trip?'],
    ['Să revezi un film drag sau să descoperi unul necunoscut?', 'Rewatch a favourite film or discover an unfamiliar one?'],
  ]),
  pack('funny', 'play', '☺', { ro: 'Un pic de absurd', en: 'A little absurd' },
    { ro: 'Imaginație, umor și răspunsuri neașteptate.', en: 'Imagination, humour and unexpected answers.' }, 1, [
    ['Dacă frigiderul tău ar scrie o recenzie despre tine, ce ar spune?', 'If your fridge wrote a review of you, what would it say?'],
    ['Ce superputere complet inutilă ai inventa?', 'What completely useless superpower would you invent?'],
    ['Cum s-ar numi un muzeu dedicat micilor tale obiceiuri?', 'What would a museum of your little habits be called?'],
    ['Dacă luni ar fi un personaj de film, ce replică ar avea?', 'If Monday were a film character, what would its catchphrase be?'],
    ['Ce obiect din casă ar fi cel mai prost coleg de apartament?', 'Which household object would make the worst flatmate?'],
    ['Inventează o disciplină olimpică la care ai avea o șansă.', 'Invent an Olympic event you might have a chance at.'],
    ['Ce regulă ai propune într-un oraș locuit numai de pisici?', 'What rule would you propose in a city inhabited only by cats?'],
    ['Dă un nume dramatic unei sarcini banale, ca spălatul vaselor.', 'Give a dramatic title to a mundane task, like washing dishes.'],
  ]),
  pack('quick', 'connect', '⚡', { ro: 'Dintr-o suflare', en: 'In a few words' },
    { ro: 'Răspunsuri scurte, în ritmul vostru.', en: 'Short answers, at your own pace.' }, 1, [
    ['Ce sunet îți place să auzi dimineața?', 'What sound do you like hearing in the morning?'],
    ['Ce miros îți amintește de un loc drag?', 'What smell reminds you of a place you love?'],
    ['Care e gustarea ta de drum?', 'What is your go-to travel snack?'],
    ['Ce anotimp ai transforma într-o cameră?', 'Which season would you turn into a room?'],
    ['Ce aplicație ai putea lăsa deoparte pentru o zi?', 'Which app could you set aside for a day?'],
    ['Ce ai pune într-o capsulă a timpului de azi?', 'What would you put in a time capsule today?'],
    ['Ce cuvânt îți place doar pentru cum sună?', 'Which word do you like just for its sound?'],
    ['Ce obiect mic iei aproape mereu cu tine?', 'What small object do you almost always carry?'],
  ]),
  pack('emoji', 'play', '◌', { ro: 'Spune în emoji', en: 'Say it in emoji' },
    { ro: 'O invitație creativă, fără răspuns corect.', en: 'A creative invitation, with no right answer.' }, 1, [
    ['Descrie ziua de azi în trei emoji, apoi explică unul.', 'Describe today in three emoji, then explain one.'],
    ['Desenează în emoji o vacanță imaginară. Celălalt poate interpreta.', 'Draw an imaginary holiday in emoji. Let the other person interpret it.'],
    ['Prezintă un hobby folosind numai emoji, apoi spune care era.', 'Introduce a hobby using only emoji, then reveal what it was.'],
    ['Alege un emoji pentru coloana sonoră a săptămânii tale.', 'Pick an emoji for the soundtrack of your week.'],
    ['Compune un meniu imaginar din patru emoji.', 'Create an imaginary menu using four emoji.'],
    ['Descrie în emoji vremea perfectă pentru tine.', 'Describe your perfect weather in emoji.'],
    ['Alege două emoji care împreună ar putea fi titlul unei povești.', 'Pick two emoji that could form the title of a story.'],
    ['Trimite un emoji folosit rar și inventează-i un sens nou.', 'Send a rarely used emoji and invent a new meaning for it.'],
  ]),
  pack('stories', 'connect', '↗', { ro: 'Povești de buzunar', en: 'Pocket stories' },
    { ro: 'Întâmplări mici, oameni și locuri.', en: 'Little moments, people and places.' }, 2, [
    ['Povestește despre un drum greșit care te-a dus într-un loc interesant.', 'Tell a story about a wrong turn that led somewhere interesting.'],
    ['Ce recomandare primită întâmplător ți-a plăcut?', 'What recommendation did you enjoy after receiving it by chance?'],
    ['Când te-a surprins plăcut ceva făcut de un necunoscut?', 'When did a stranger pleasantly surprise you?'],
    ['Ce lucru ai reparat sau creat cu mâinile tale?', 'What have you repaired or created with your own hands?'],
    ['Ai o întâmplare amuzantă cu un animal?', 'Do you have a funny story involving an animal?'],
    ['Povestește despre prima dată când ai încercat un hobby.', 'Tell a story about the first time you tried a hobby.'],
    ['Ce tradiție mică ai inventat cu prietenii sau familia?', 'What little tradition have you invented with friends or family?'],
    ['Ce detaliu îți amintești dintr-o călătorie mai bine decât destinația?', 'What detail do you remember from a journey better than the destination?'],
  ]),
  pack('perspectives', 'reflect', '◇', { ro: 'Alt unghi', en: 'Another angle' },
    { ro: 'Explorați idei, fără să câștige cineva.', en: 'Explore ideas without needing a winner.' }, 2, [
    ['Ce avantaj vezi atât la lucrul în echipă, cât și la lucrul individual?', 'What advantage do you see in both teamwork and working alone?'],
    ['Când ajută un plan detaliat și când ajută improvizația?', 'When does a detailed plan help, and when does improvisation help?'],
    ['Cum ai combina liniștea unui sat cu posibilitățile unui oraș?', 'How would you combine the quiet of a village with the possibilities of a city?'],
    ['Ce poate învăța un începător de la un expert, dar și invers?', 'What can a beginner learn from an expert, and vice versa?'],
    ['Când e util să păstrezi o tradiție și când să o schimbi?', 'When is it useful to keep a tradition, and when to change it?'],
    ['Cum ar arăta o bibliotecă în care se împrumută și obiecte?', 'What would a library that also lends objects look like?'],
    ['Ce ai păstra din comunicarea online și din cea față în față?', 'What would you keep from both online and face-to-face communication?'],
    ['Dacă un parc ar avea un spațiu liniștit și unul pentru joacă, cum le-ai împăca?', 'How would you balance a quiet area and a play area in the same park?'],
  ]),
  pack('deeper', 'reflect', '≈', { ro: 'Mai aproape', en: 'A little closer' },
    { ro: 'Mai personal, doar cât vă simțiți confortabil.', en: 'More personal, only as far as feels comfortable.' }, 3, [
    ['Ce gest mic te ajută să te simți ascultat într-o conversație?', 'What small gesture helps you feel heard in a conversation?'],
    ['Ce părere ți-ai schimbat după ce ai aflat ceva nou?', 'What opinion have you changed after learning something new?'],
    ['Ce ai vrea să ai mai mult timp să explorezi în perioada asta?', 'What would you like more time to explore these days?'],
    ['Cum îți dai seama că ai nevoie de o pauză?', 'How do you recognise that you need a break?'],
    ['Ce înseamnă pentru tine o promisiune mică, dar respectată?', 'What does a small promise kept mean to you?'],
    ['Ce calitate apreciezi la un prieten și cum se vede în fapte?', 'What quality do you value in a friend, and how does it show in their actions?'],
    ['Cum preferi să primești o explicație când nu înțelegi ceva?', 'How do you prefer to receive an explanation when you do not understand something?'],
    ['Ce ai descoperit despre felul în care înveți lucruri noi?', 'What have you discovered about how you learn new things?'],
  ]),
]);
export const PROMPTS = Object.freeze(PACKS.flatMap(pack => pack.prompts));
export const PROMPT_BY_ID = new Map(PROMPTS.map(prompt => [prompt.id, prompt]));
export function languageOf(value) { return value === 'en' ? 'en' : 'ro'; }
export function countEmoji(text) {
  const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(String(text));
  return [...segments].filter(({ segment }) => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)).length;
}

// Unbiased Fisher–Yates; injectable entropy makes selection testable.
export function shuffle(values, random = Math.random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function choosePrompt({ packId, used = [], seen = [], recent = [], random = Math.random }) {
  const excluded = new Set([...used, ...seen]);
  const candidates = PROMPTS.filter(p => p.packId === packId && !excluded.has(p.id));
  const recentSet = new Set(recent);
  const fresh = candidates.filter(p => !recentSet.has(p.id));
  return shuffle(fresh.length ? fresh : candidates, random)[0] || null;
}
export function availableCount(packId, used = []) {
  const ids = new Set(used);
  return PROMPTS.filter(p => p.packId === packId && !ids.has(p.id)).length;
}

// This is a conversation invitation, not a scored game or evidence of a trait.
export function planPromptSend({ room, uid, promptId, language = 'ro', now = Date.now() }) {
  if (!uid || !room || ![room.user1, room.user2].includes(uid)) throw new Error('not-participant');
  if (room.status !== 'active') throw new Error('session-ended');
  const startedAt = room.startedAt?.toMillis?.() ?? room.startedAt;
  const duration = Number(room.duration);
  if (!Number.isFinite(startedAt) || ![15, 30, 45].includes(duration)) throw new Error('session-not-ready');
  if (now >= startedAt + duration * 60000) throw new Error('session-ended');
  const prompt = PROMPT_BY_ID.get(promptId);
  if (!prompt) throw new Error('unknown-prompt');
  const used = [...new Set((Array.isArray(room.promptIds) ? room.promptIds : []).filter(id => PROMPT_BY_ID.has(id)))];
  if (used.includes(promptId)) throw new Error('already-used');
  const locale = languageOf(language);
  return {
    promptIds: [...used, promptId],
    message: { senderId: uid, kind: 'conversation_prompt', isSystem: true, promptId,
      catalogVersion: CATALOG_VERSION, language: locale, text: prompt.text[locale] },
  };
}
