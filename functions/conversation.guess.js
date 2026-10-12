"use strict";

const crypto = require('node:crypto');

// Only a choice deliberately confirmed for this round is used. The private
// Discovery document is never read or copied merely because a fact is enabled.
const QUESTIONS = Object.freeze([
  { id: 'sport', prompt: { ro: 'Ce sport preferi?', en: 'Which sport do you prefer?' }, choices: [
    { id: 'football', ro: 'Fotbal', en: 'Football' },
    { id: 'handball', ro: 'Handbal', en: 'Handball' },
    { id: 'tennis', ro: 'Tenis', en: 'Tennis' },
    { id: 'swimming', ro: 'Înot', en: 'Swimming' },
    { id: 'cycling', ro: 'Ciclism', en: 'Cycling' },
  ] },
  { id: 'music', prompt: { ro: 'Ce muzică preferi?', en: 'Which music do you prefer?' }, choices: [
    { id: 'pop', ro: 'Pop', en: 'Pop' }, { id: 'rock', ro: 'Rock', en: 'Rock' },
    { id: 'jazz', ro: 'Jazz', en: 'Jazz' }, { id: 'electronic', ro: 'Electronică', en: 'Electronic' },
    { id: 'hiphop', ro: 'Hip-hop', en: 'Hip-hop' }, { id: 'classical', ro: 'Clasică', en: 'Classical' },
  ] },
  { id: 'place', prompt: { ro: 'Unde îți place să evadezi?', en: 'Where do you like to escape?' }, choices: [
    { id: 'mountains', ro: 'Munte', en: 'Mountains' }, { id: 'sea', ro: 'Mare', en: 'Seaside' },
    { id: 'forest', ro: 'Pădure', en: 'Forest' }, { id: 'city', ro: 'Oraș', en: 'City' },
    { id: 'countryside', ro: 'La țară', en: 'Countryside' },
  ] },
  { id: 'weekend', prompt: { ro: 'Cum arată weekendul tău ideal?', en: 'What is your ideal weekend?' }, choices: [
    { id: 'outdoors', ro: 'În natură', en: 'Outdoors' }, { id: 'friends', ro: 'Cu prietenii', en: 'With friends' },
    { id: 'quiet', ro: 'Acasă, în liniște', en: 'Quiet time at home' },
    { id: 'exploring', ro: 'Explorând', en: 'Exploring' },
    { id: 'spontaneous', ro: 'Fără plan', en: 'No plans' },
  ] },
  { id: 'hobby', prompt: { ro: 'Ce îți place să faci în timpul liber?', en: 'What do you enjoy doing in your free time?' }, choices: [
    { id: 'reading', ro: 'Lectură', en: 'Reading' }, { id: 'gaming', ro: 'Jocuri', en: 'Gaming' },
    { id: 'cooking', ro: 'Gătit', en: 'Cooking' }, { id: 'art', ro: 'Artă', en: 'Art' },
    { id: 'photography', ro: 'Fotografie', en: 'Photography' },
  ] },
  { id: 'drink', prompt: { ro: 'Ce alegi într-o pauză?', en: 'What do you choose for a break?' }, choices: [
    { id: 'coffee', ro: 'Cafea', en: 'Coffee' }, { id: 'tea', ro: 'Ceai', en: 'Tea' },
    { id: 'water', ro: 'Apă', en: 'Water' }, { id: 'juice', ro: 'Suc', en: 'Juice' },
    { id: 'cocoa', ro: 'Cacao', en: 'Cocoa' },
  ] },
]);

const questionById = id => QUESTIONS.find(question => question.id === id);
const publicCatalog = () => QUESTIONS.map(question => ({
  id: question.id, prompt: { ...question.prompt },
  choices: question.choices.map(choice => ({ ...choice })),
}));

function shuffled(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = crypto.randomInt(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function optionIds(question, answerId) {
  const decoys = shuffled(question.choices.filter(choice => choice.id !== answerId)).slice(0, 2);
  return shuffled([answerId, ...decoys.map(choice => choice.id)]);
}

module.exports = { QUESTIONS, questionById, publicCatalog, optionIds };
