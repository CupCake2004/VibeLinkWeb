"use strict";

// A small, fixed deck. Choices are IDs rather than client-supplied text so the
// server can validate answers without storing or exposing arbitrary payloads.
const QUESTIONS = Object.freeze([
  { id: 'ideal_evening', prompt: 'Cum arată o seară reușită pentru tine?', promptEn: 'What makes a great evening for you?', choices: [
    { id: 'talk', label: 'O conversație lungă', labelEn: 'A long conversation' },
    { id: 'movie', label: 'Un film bun', labelEn: 'A good film' },
    { id: 'explore', label: 'O plimbare spontană', labelEn: 'A spontaneous walk' },
    { id: 'quiet', label: 'Timp liniștit', labelEn: 'Quiet time' },
  ] },
  { id: 'new_place', prompt: 'Într-un loc nou, ce descoperi mai întâi?', promptEn: 'In a new place, what do you explore first?', choices: [
    { id: 'food', label: 'Mâncarea locală', labelEn: 'Local food' },
    { id: 'people', label: 'Oamenii', labelEn: 'The people' },
    { id: 'streets', label: 'Străzile', labelEn: 'The streets' },
    { id: 'nature', label: 'Natura', labelEn: 'Nature' },
  ] },
  { id: 'weekend', prompt: 'Ce ritm alegi pentru weekend?', promptEn: 'What pace do you choose for the weekend?', choices: [
    { id: 'active', label: 'Plin de activități', labelEn: 'Full of activities' },
    { id: 'slow', label: 'Fără grabă', labelEn: 'Unhurried' },
    { id: 'friends', label: 'Cu prietenii', labelEn: 'With friends' },
    { id: 'surprise', label: 'Las loc surprizelor', labelEn: 'Room for surprises' },
  ] },
  { id: 'conversation', prompt: 'Ce face o discuție memorabilă?', promptEn: 'What makes a conversation memorable?', choices: [
    { id: 'humor', label: 'Umorul', labelEn: 'Humor' },
    { id: 'honesty', label: 'Sinceritatea', labelEn: 'Honesty' },
    { id: 'curiosity', label: 'Curiozitatea', labelEn: 'Curiosity' },
    { id: 'listening', label: 'Ascultarea', labelEn: 'Listening' },
  ] },
  { id: 'music', prompt: 'Ce alegi pentru drumul de întoarcere?', promptEn: 'What do you choose for the journey home?', choices: [
    { id: 'playlist', label: 'Playlistul preferat', labelEn: 'A favorite playlist' },
    { id: 'podcast', label: 'Un podcast', labelEn: 'A podcast' },
    { id: 'silence', label: 'Liniște', labelEn: 'Silence' },
    { id: 'company', label: 'O conversație', labelEn: 'A conversation' },
  ] },
  { id: 'plan', prompt: 'Dacă planul se schimbă, cum reacționezi?', promptEn: 'If plans change, how do you respond?', choices: [
    { id: 'adapt', label: 'Mă adaptez', labelEn: 'I adapt' },
    { id: 'replan', label: 'Fac alt plan', labelEn: 'I make another plan' },
    { id: 'laugh', label: 'Râd și improvizez', labelEn: 'I laugh and improvise' },
    { id: 'pause', label: 'Iau o pauză', labelEn: 'I take a moment' },
  ] },
]);

const SPARKS = Object.freeze([
  { id: 'icebreak-01', text: { ro: 'Ce lucru mărunt ți-a făcut ziua mai bună?', en: 'What little thing made your day better?' } },
  { id: 'icebreak-02', text: { ro: 'Ce loc din orașul tău ai arăta unui prieten venit în vizită?', en: 'Which place in your town would you show a visiting friend?' } },
  { id: 'icebreak-03', text: { ro: 'Ce ai învățat recent doar din curiozitate?', en: 'What have you learned recently just out of curiosity?' } },
  { id: 'icebreak-04', text: { ro: 'Cum arată pentru tine o dimineață fără grabă?', en: 'What does an unhurried morning look like for you?' } },
  { id: 'icebreak-05', text: { ro: 'Ce melodie ai pune la începutul unui drum lung?', en: 'Which song would you play at the start of a long journey?' } },
  { id: 'icebreak-06', text: { ro: 'Ce lucru obișnuit ți se pare subapreciat?', en: 'What everyday thing do you think is underrated?' } },
  { id: 'icebreak-07', text: { ro: 'Despre ce subiect ai putea povesti cu plăcere zece minute?', en: 'Which subject would you happily talk about for ten minutes?' } },
  { id: 'icebreak-08', text: { ro: 'Ce ai vrea să încerci într-o după-amiază liberă?', en: 'What would you like to try on a free afternoon?' } },
]);

const questionById = id => QUESTIONS.find(question => question.id === id);
const publicCatalog = () => QUESTIONS.map(question => ({
  id: question.id, prompt: question.prompt, promptEn: question.promptEn,
  choices: question.choices.map(choice => ({ ...choice })),
}));

module.exports = { QUESTIONS, SPARKS, questionById, publicCatalog };
