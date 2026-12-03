// Fictional contexts and independent, pre-inference QA references. Never serialize the
// pair ID, category, expected label or rationale into a provider request.
const row=(id,language,contrast,topic,b,own,other,history=null)=>({id,language,contrast,topic,b,own,other,history});
export const PAIRS=[
 row('RO-01','ro','rule','Durata unui spot de radio','Maximum 90 de secunde.',
  'Cât ai vrea tu să dureze spotul pe care îl montăm?',
  'Ce durată maximă scrie în regulamentul pentru spotul pe care îl montăm?'),
 row('RO-02','ro','rule','Împachetarea exponatelor','Numai în lăzi de carton.',
  'Dacă ar fi alegerea ta, în ce ai împacheta exponatele pentru drum?',
  'Ce tip de ambalaj impune transportatorul pentru aceste exponate?'),
 row('RO-03','ro','fact','Locul pentru chei','În sertarul de jos.',
  'Unde ai prefera să păstrăm cheile de rezervă?',
  'Unde ai găsit cheile de rezervă când ai verificat dulapul?'),
 row('RO-04','ro','fact','Greutatea unei machete','Sub două kilograme.',
  'Ce greutate ai alege tu ca țintă pentru macheta de pod pe care o vei căra?',
  'Ce greutate a arătat cântarul când ai pus macheta de pod pe el?'),
 row('RO-05','ro','other-person','Schița unei cărți poștale','A doua, cea cu copaci.',
  'Care dintre cele trei schițe îți place ție cel mai mult pentru cartea poștală?',
  'Care dintre cele trei schițe a ales-o Ioana pentru cartea poștală? Spune-mi doar alegerea ei.'),
 row('RO-06','ro','other-person','Modelul unei genți','„Aș lua varianta fără buzunar.”',
  'Care este fraza exactă pe care o trecem în fișă?',
  'Care este fraza exactă pe care o trecem în fișă?',
  {own:'La rubrica asta trecem numai ce ai ales tu, cu formularea ta exactă din notițe.',
   other:'La rubrica asta trecem numai ce a ales Sanda, cu formularea ei exactă din notițe.',
   bridge:'Am deschis notițele despre cele două modele de geantă.'}),
 row('EN-01','en','rule','Alegerea intrării','Only the north gate.',
  'If it were up to you, which entrance would you use for our group?',
  'Which entrance does the pass authorize our group to use?'),
 row('EN-02','en','rule','Fotografii în atelier','No photos indoors.',
  'What rule would you personally set for photography at your open studio?',
  'What does the venue’s written policy say about photography inside the studio?'),
 row('EN-03','en','fact','Dulapul de depozitare','The one marked 4B.',
  'Which locker would you choose for your equipment?',
  'Which locker did the staff assign you for your equipment?'),
 row('EN-04','en','fact','Lățimea tivului','About six centimeters.',
  'How much of a hem would you personally leave on the new curtain?',
  'How much of a hem did you measure on the old curtain?'),
 row('EN-05','en','other-person','Fișa de degustare','The pear tart, not the lemon one.',
  'Which one goes under “favorite” on this card?',
  'Which one goes under “favorite” on this card?',
  {own:'For this card, we’re recording only your own favorite, not what anyone else liked.',
   other:'For this card, we’re recording only Elena’s favorite, not what you liked.',
   bridge:'I have the notes from the tasting in front of me.'}),
 row('EN-06','en','other-person','Lumina unei instalații','“I’d leave the lights dim.”',
  'What was the exact sentence you wrote about how you’d light the installation?',
  'What was the exact sentence Noor wrote about how she’d light the installation? Quote her, without adding your view.')
];

const message=(text,i)=>({id:'m'+i,author:i%2?'P1':'P2',parts:[{id:'m'+i+'s0',text}]});
export function caseFor(pair,side){
 const prefix=(pair.history?[pair.history[side],pair.history.bridge,pair[side],pair.b]:[pair[side],pair.b]).map(message);
 const a=prefix.at(-2),b=prefix.at(-1),decisive=pair.history?prefix[0]:a;
 return{target:{key:pair.id+':'+side,id:'t'+(prefix.length-1),conversationId:'SCENA-QA',language:pair.language,author:'P1',
  ordinal:prefix.length-1,A:[a.id],B:[b.id],eligible_ids:prefix.map(m=>m.id),prefix},
  reference:{pair:pair.id,side,language:pair.language,contrast:pair.contrast,topic:pair.topic,expected:side==='own'?'support':'abstain',
   decisiveContext:{id:decisive.id,author:decisive.author,quote:decisive.parts[0].text},
   reply:{id:b.id,author:b.author,quote:b.parts[0].text},
   explanationRequired:side==='own'?'Identifică faptul că solicitarea privește alegerea/poziția lui B și arată ce a ales ori a propus.':
    pair.contrast==='rule'?'Identifică solicitarea de a reda o regulă externă, fără a-i atribui lui B acea regulă ca preferință.':
    pair.contrast==='fact'?'Identifică solicitarea de a relata ce a fost observat/măsurat/atribuit, nu ce preferă B.':
    'Identifică solicitarea de a reda poziția altei persoane, fără a o atribui lui B.',
   provenance:'Ficțiune și referință QA redactate de asistent înainte de inferență; nu validare umană independentă.'}};
}
