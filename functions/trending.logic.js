'use strict';

// Curated, non-sensitive conversation subjects. These are lexical hints, not
// semantic judgements about a person or a conversation.
const EN_LABELS = Object.freeze({
  music: 'Music', films: 'Films', books: 'Books', games: 'Games', food: 'Food',
  coffee: 'Coffee & tea', travel: 'Travel', nature: 'Nature', walks: 'Walks',
  pets: 'Animals', sport: 'Sports', fitness: 'Movement', technology: 'Technology',
  science: 'Science', art: 'Art', photography: 'Photography', fashion: 'Style',
  education: 'Learning', languages: 'Languages', work: 'Work', weekend: 'Weekend',
  weather: 'Weather', gardening: 'Plants', crafts: 'Crafts', dance: 'Dance',
  theatre: 'Theatre', history: 'History', space: 'Space', cities: 'Cities',
  celebrations: 'Celebrations',
});

const TOPICS = Object.freeze([
  ['music', 'Muzică', ['muzica', 'music', 'concert', 'festival', 'playlist', 'cantec', 'song']],
  ['films', 'Filme', ['film', 'filme', 'movie', 'cinema', 'serial', 'series', 'actor']],
  ['books', 'Cărți', ['carte', 'carti', 'book', 'reading', 'citesc', 'roman']],
  ['games', 'Jocuri', ['jocuri', 'gaming', 'video game', 'steam', 'console', 'xbox', 'playstation']],
  ['food', 'Mâncare', ['mancare', 'food', 'gatit', 'cooking', 'reteta', 'recipe', 'restaurant']],
  ['coffee', 'Cafea și ceai', ['cafea', 'coffee', 'ceai', 'tea', 'espresso', 'latte']],
  ['travel', 'Călătorii', ['calatorie', 'calatorii', 'travel', 'vacanta', 'holiday', 'trip']],
  ['nature', 'Natură', ['natura', 'nature', 'padure', 'forest', 'lac', 'lake', 'peisaj']],
  ['walks', 'Plimbări', ['plimbare', 'plimbari', 'walking', 'walk', 'hiking', 'drumetie']],
  ['pets', 'Animale', ['animal', 'animale', 'pet', 'pets', 'pisica', 'cat', 'caine', 'dog']],
  ['sport', 'Sport', ['sport', 'fotbal', 'football', 'tenis', 'tennis', 'basketball', 'baschet']],
  ['fitness', 'Mișcare', ['fitness', 'alergare', 'running', 'yoga', 'gym', 'sala de sport']],
  ['technology', 'Tehnologie', ['tehnologie', 'technology', 'software', 'programare software', 'coding', 'computer']],
  ['science', 'Știință', ['stiinta', 'science', 'astronomie', 'astronomy', 'physics', 'fizica']],
  ['art', 'Artă', ['arta', 'art', 'pictura', 'painting', 'muzeu', 'museum', 'drawing']],
  ['photography', 'Fotografie', ['fotografie', 'photography', 'camera foto', 'fotograf', 'photo']],
  ['fashion', 'Stil', ['moda', 'fashion', 'outfit', 'haine', 'clothes', 'style']],
  ['education', 'Învățare', ['invatat', 'learning', 'curs', 'course', 'scoala', 'school', 'examen']],
  ['languages', 'Limbi', ['limba straina', 'foreign language', 'english', 'engleza', 'spaniola', 'spanish']],
  ['work', 'Muncă', ['munca', 'work', 'job', 'cariera', 'career', 'profesie']],
  ['weekend', 'Weekend', ['weekend', 'sambata', 'saturday', 'duminica', 'sunday']],
  ['weather', 'Vreme', ['vreme', 'weather', 'ploaie', 'rain', 'soare', 'sunny', 'zapada']],
  ['gardening', 'Plante', ['plante', 'plants', 'gradina', 'garden', 'flori', 'flowers']],
  ['crafts', 'Lucru manual', ['handmade', 'craft', 'crosetat', 'knitting', 'bricolaj', 'diy']],
  ['dance', 'Dans', ['dans', 'dance', 'dancing', 'coregrafie', 'choreography']],
  ['theatre', 'Teatru', ['teatru', 'theatre', 'theater', 'spectacol', 'stage play']],
  ['history', 'Istorie', ['istorie', 'history', 'istoric', 'historical', 'antic', 'ancient']],
  ['space', 'Spațiu', ['spatiu cosmic', 'outer space', 'planeta', 'planet', 'galaxie', 'galaxy']],
  ['cities', 'Orașe', ['oras', 'orase', 'city', 'cities', 'bucuresti', 'london']],
  ['celebrations', 'Sărbători', ['sarbatoare', 'holiday celebration', 'birthday', 'aniversare', 'craciun', 'christmas']],
].map(([id, label, keywords]) => Object.freeze({ id, label, labelEn: EN_LABELS[id],
  keywords: Object.freeze(keywords) })));

function normalize(text) {
  return String(text || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[șş]/g, 's').replace(/[țţ]/g, 't').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

function detectTopics(text) {
  if (typeof text !== 'string' || text.length < 4 || text.length > 2000) return [];
  const haystack = ` ${normalize(text)} `;
  return TOPICS.filter(topic => topic.keywords.some(keyword =>
    haystack.includes(` ${normalize(keyword)} `))).map(topic => topic.id).slice(0, 2);
}

function projectTrending(counts, { minRooms = 3, limit = 5 } = {}) {
  return TOPICS.map(topic => ({ id: topic.id, topic: topic.label, labelEn: topic.labelEn,
    rooms: Number.isSafeInteger(counts?.[topic.id]) ? counts[topic.id] : 0 }))
    .filter(topic => topic.rooms >= minRooms)
    .sort((a, b) => b.rooms - a.rooms || a.id.localeCompare(b.id))
    .slice(0, limit).map((topic, index) => ({ rank: index + 1,
      topic: topic.topic, labelEn: topic.labelEn, rooms: topic.rooms, id: topic.id }));
}

module.exports = { TOPICS, normalize, detectTopics, projectTrending };
