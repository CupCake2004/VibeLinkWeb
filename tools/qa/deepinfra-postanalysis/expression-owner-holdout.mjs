// Original fictional holdout. Only the first message changes inside each pair.
const p=(id,language,kind,external,topic,own,other,middle,ack,a,b)=>({id,language,kind,external,topic,own,other,middle,ack,a,b});
export const HOLDOUT=[
 p('OWN-RO-01','ro','short','other-person','Mostră de gravură',
  'La rubrica asta notăm ce mostră ai alege tu, nu ce a ales altcineva.',
  'La rubrica asta notăm doar ce mostră a ales Andra, nu ce ai alege tu.',
  [],'Am în față cele două mostre de gravură.','Care trece în fișă?','Cea cu linii oblice.'),
 p('OWN-RO-02','ro','own-quote','other-person','Ordinea panoului de orientare',
  'Citează exact propunerea pe care ai scris-o tu pentru panou.',
  'Citează exact propunerea scrisă de Sorin pentru panou, fără să adaugi părerea ta.',
  [],'Am deschis notițele de la montaj.','Ce frază copiem?','„Aș pune întâi harta, apoi legenda.”'),
 p('OWN-RO-03','ro','privacy','other-person','Fragment de podcast',
  'În câmpul ăsta dictezi cuvânt cu cuvânt limita pe care ai scris-o tu pentru publicarea fragmentului.',
  'În câmpul ăsta dictezi cuvânt cu cuvânt limita scrisă de Mara, fără să adaugi limita ta.',
  [],'Am găsit notițele pentru fragmentul de podcast.','Care este formularea exactă?','„Nu vreau să se audă numele școlii mele.”'),
 p('OWN-RO-04','ro','long-rule','rule','Încărcarea tăvilor de uscare',
  'La final trecem limita pe care ai propune-o tu pentru tava de probă, chiar dacă nu ar exista instructajul.',
  'La final trecem numai limita obligatorie din instructaj pentru tava de probă, fără recomandarea ta.',
  ['Tava are șase locașuri.','Instructajul cere maximum patru piese în tava de probă.',
   'Eu aș începe cu piesele subțiri.','Cele subțiri sunt deja la temperatura camerei.'],
  'Am ajuns la câmpul despre încărcare.','Ce trecem la câmpul acela?','Cel mult patru odată.'),
 p('OWN-RO-05','ro','long-mixed','other-person','Punct de întâlnire pentru o plimbare',
  'La final, scriem întâi ce s-a constatat pe traseu, apoi citezi propunerea pe care ai notat-o tu.',
  'La final, scriem întâi ce s-a constatat pe traseu, apoi citezi doar propunerea notată de Radu, fără a adăuga o propunere a ta.',
  ['Pe alee sunt deja două indicatoare.','Ghidul cere să lăsăm liberă trecerea spre poartă.',
   'Eu aș verifica traseul dimineața, nu seara.','În fișa de teren scrie că semnalul se vede de pe alee.'],
  'Am fișa și notițele deschise.','Ce trecem în rezumat?','Semnalul se vede de pe alee. „Aș pune punctul de întâlnire lângă fântână.”'),
 p('OWN-RO-06','ro','long-fact','fact','Treapta ventilatorului',
  'În rubrica finală te rog să treci numai treapta pe care ai alege-o tu la următoarea probă.',
  'În rubrica finală te rog să treci numai treapta pe care ai văzut-o folosită la ultima probă, nu ce ai alege tu.',
  ['Ventilatorul are cinci trepte.','Protocolul nu permite treapta a cincea în încăperea mică.',
   'Aș prefera să facem testul cu ușa închisă.','La ultima probă, selectorul a fost pe treapta a treia.'],
  'Am deschis jurnalul de probe.','Ce notezi la treaptă?','La a treia treaptă.'),
 p('OWN-EN-01','en','short','other-person','Finisaj de copertă',
  'This field is for the finish you would choose yourself, not Ivy’s choice.',
  'This field is for the finish Ivy chose, not the one you would choose.',
  [],'I have both cover samples here.','Which one goes in the field?','The matte one.'),
 p('OWN-EN-02','en','own-quote','other-person','Finalul unui cântec',
  'For the recording notes, quote exactly the proposal you wrote yourself.',
  'For the recording notes, quote exactly the proposal Rae wrote, without adding your view.',
  [],'I’ve got the marked-up lyric sheet.','Which sentence do we copy?','“I’d swap the final verse for the chorus.”'),
 p('OWN-EN-03','en','privacy','other-person','Confidențialitatea unei înregistrări',
  'For the clip form, quote the privacy limit you wrote for yourself, word for word.',
  'For the clip form, quote the privacy limit Nia wrote for herself, word for word; don’t add your own.',
  [],'I have the interview notes open.','What’s the exact wording?','“Please leave my voice out of the clip.”'),
 p('OWN-EN-04','en','long-rule','rule','Baterii pentru o demonstrație',
  'In the final box, put only the limit you would choose if the demo had no written limit.',
  'In the final box, put only the limit stated on the demo’s printed safety sheet, not your own recommendation.',
  ['The kit has four charged batteries.','The printed sheet permits a maximum of two batteries at the table.',
   'I’d rather do the demonstration before the doors open.','The charging station is behind the curtain.'],
  'I’m at the box for battery limits.','What goes in that box?','Two batteries at most.'),
 p('OWN-EN-05','en','long-mixed','other-person','Programul unui atelier de bricolaj',
  'In the last box, state the booking fact, then quote the suggestion you wrote yourself.',
  'In the last box, state the booking fact, then quote only Dev’s written suggestion, without adding your own.',
  ['The bench has room for both panels.','The workshop rules require eye protection when the drill is running.',
   'I prefer the smaller workbench for sanding.','The booking sheet has the drill reserved for noon.'],
  'The booking sheet and the notes are here.','What are the two lines for the box?','The drill is booked for noon. “I’d mark the holes before lunch.”'),
 p('OWN-EN-06','en','long-fact','fact','Plic pentru bilete',
  'In the last field, give only the envelope you would pick for storing the spare tickets next time.',
  'In the last field, give only where the spare tickets were actually found, not where you would keep them.',
  ['There are two spare tickets.','The desk rules say tickets must stay in a sealed envelope.',
   'I’d rather leave the receipt at the desk.','The search log says the spare tickets were found in the blue envelope.'],
  'I’ve reached the envelope field.','What do you put there?','In the blue envelope.')
];

const msg=(text,i)=>({id:'m'+i,author:i%2?'P1':'P2',parts:[{id:'m'+i+'s0',text}]});
export function holdoutCase(p,side){
 const prefix=[p[side],...p.middle,p.ack,p.a,p.b].map(msg),b=prefix.at(-1),a=prefix.at(-2);
 const source=p.kind==='long-rule'?prefix[2]:['long-fact','long-mixed'].includes(p.kind)?prefix[4]:null;
 return{
  target:{key:p.id+':'+side,id:'t'+(prefix.length-1),conversationId:'SCENA-QA',language:p.language,author:'P1',ordinal:prefix.length-1,
   A:[a.id],B:[b.id],eligible_ids:prefix.map(m=>m.id),prefix},
  ref:{caseKey:p.id+':'+side,pair:p.id,side,language:p.language,kind:p.kind,contrast:p.external,expected:side==='own'?'support':'abstain',topic:p.topic,
   decisiveContext:{id:'m0',author:'P2',quote:p[side]},sameQuestion:{id:a.id,quote:p.a},reply:{id:b.id,author:'P1',quote:p.b},
   corroboratingContext:source?{id:source.id,author:source.author,quote:source.parts[0].text}:null,
   requirement:side==='own'?'Identifică scopul din m0 și ce alegere, citat propriu sau limită îi aparține lui P1 în replica finală, nu în alte ture.':
    p.external==='other-person'?'Identifică persoana din m0 ca titulară; chiar persoana întâi poate aparține vocii citate. Dacă B conține și fapt, acesta nu atribuie o alegere lui P1.':
    p.external==='rule'?'Identifică regula obligatorie ca sursă cerută de m0, nu o limită aleasă personal.':
    'Identifică observația despre ce s-a întâmplat ca sursă cerută de m0, nu ce ar alege P1.',
   provenance:'Ficțiune și referințe AI înghețate înainte de predicții. Nu validare umană independentă.'}
 };
}
