export const VERSION='qa-v1-evidence-questions-revision-1';
export const QWEN='Qwen/Qwen3-235B-A22B-Instruct-2507';

const replacements={
 Claritate:'Claritate — Parafrazează pe scurt ce întreabă, afirmă sau cere B. Dacă îi poți identifica sensul, dă support, chiar dacă tema este complet diferită de cea din A, B refuză ceva sau nu cunoști răspunsul la întrebarea sa. Dă counter numai când poți arăta ce parte a formulării lui B o face incoerentă ori ininteligibilă. Dă abstain dacă lipsa unui referent sau a contextului împiedică realmente înțelegerea lui B. Nu verifica adevărul extern al unui fapt. Judecă separat schimbarea subiectului, la Continuitate.',
 Ascultare:'Ascultare — Numește exact informația sau cerința din A, apoi arată cum o tratează B. Dă support dacă B o folosește corect, inclusiv când folosește corect un rezumat dat de A. Pentru counter, identifică acea informație sau cerință și pasajul din B care o deformează, este explicit incompatibil cu ea ori arată concret că B nu ține cont de o cerință aplicabilă. Verifică pasajele, nu presupune înțelegerea sau intenția persoanei. O confirmare generică nu oferă singură informația ori cerința necesară. O întârziere, un dezacord, lipsa unui răspuns sau o temă nouă nu dovedesc singure neascultare. Dacă nu se vede nici folosirea, nici o încălcare sau deformare demonstrabilă, dă abstain.',
 Exprimare:'Exprimare — Alege dintre trei situații. (1) B exprimă o idee, trăire, preferință, alegere identificabilă sau limită personală care îi aparține: support, cu abstainReason: none. A și istoricul pot lămuri titularul; o alegere poate fi scurtă și poate apărea într-o replică mixtă. (2) Replica lui B este inteligibilă și evaluabilă, dar cere doar un fapt, confirmă generic sau redă doar un fapt, o regulă ori poziția altei persoane: abstain cu abstainReason: evaluable-without-own-position. Include mesajul relevant din B în messageIds și, când este necesar, mesajul care stabilește titularul. Un citat la persoana întâi nu schimbă titularul. (3) B este ininteligibilă sau contextul necesar pentru a stabili poziția ori titularul lipsește: abținere generică, abstainReason: none și messageIds: []. Nu folosi cazul (3) doar pentru că nu există o poziție: dacă replica poate fi evaluată, verifică situația (2). Exprimarea nu are counter.',
 Clarificare:'Clarificare — Identifică mai întâi ambiguitatea concretă, neînțelegerea sau cererea de lămurire și mesajul unde se vede. Dă support dacă B pune o întrebare țintită despre ce e neclar, oferă răspunsul care lămurește sau se autocorectează explicit. Întrebarea țintită sau autorepararea poate arăta singură ce era neclar, chiar în B; nu cere o eroare anterioară sau un răspuns viitor. Pentru counter trebuie să poți arăta atât lămurirea concret cerută, cât și refuzul demonstrabil al lui B de a da acea lămurire, fără să fi furnizat deja răspunsul. Include mesajul care stabilește cererea și pasajul refuzului. Dacă nu există cererea sau nu se vede refuzul, nu da counter. O întrebare de informare, o schimbare de subiect, o întârziere, un text incoerent ori refuzul de a face altceva nu țin loc de refuz al clarificării. O negație nu anulează o lămurire deja dată. Dacă nu se vede nici lămurirea sau tentativa, nici refuzul relevant, dă abstain.',
};

export const CHANGE_NOTES=[
 {field:'Claritate',problem:'Temă nouă interpretată ca incoerență; sensul cererii confundat cu faptul că nu avem răspunsul la ea.',examples:['V1-HOLDOUT-RO-02:t3:clarity','V1-HOLDOUT-EN-02:t0:clarity'],change:'Parafrază a sensului lui B; dovada de incoerență trebuie să fie în formulare, nu în relația cu A.'},
 {field:'Ascultare',problem:'Contra dedus dintr-o schimbare de temă ori din reacția la o confirmare generică.',examples:['V1-HOLDOUT-RO-02:t3:listening','V1-HOLDOUT-EN-02:t3:listening'],change:'Identifică informația/cerința și acțiunea incompatibilă documentată; dacă relația nu se vede, abținere.'},
 {field:'Clarificare',problem:'Patru abțineri corecte au devenit contra fără o cerere de lămurire refuzată.',examples:['V1-HOLDOUT-RO-01:t3:repair','V1-HOLDOUT-RO-02:t3:repair','V1-HOLDOUT-EN-01:t1:repair','V1-HOLDOUT-EN-02:t3:repair'],change:'Două fapte obligatorii pentru contra: cerere precisă plus refuzul aceleiași lămuriri; inițierea și autorepararea rămân valabile.'},
 {field:'Exprimare',problem:'Niciunul dintre cele șapte A₀ așteptate nu a fost declarat; toate au rămas abțineri generice.',examples:['V1-HOLDOUT-RO-01:t1:expression','V1-HOLDOUT-EN-02:t1:expression'],change:'Trei situații distincte: poziție proprie, lipsă demonstrată într-o replică evaluabilă (A₀ explicit cu ID), imposibilitate de evaluare.'},
 {field:'Regulă comună',problem:'Un ID eligibil a fost tratat ca o dovadă suficientă pentru un contra.',examples:['V1-HOLDOUT-RO-01:t3:reflection','V1-HOLDOUT-EN-02:t3:continuity'],change:'Contra cere un pasaj care demonstrează comportamentul contrar definit de centrul respectiv; lipsa unui support nu se numără ca abatere.'},
];

export function improveArchivedSystem(system){
 const seen=new Set();let tail=0;
 const lines=system.split('\n').map(line=>{
  const name=line.split(' — ')[0];
  if(Object.hasOwn(replacements,name)){if(seen.has(name))throw Error('duplicate-system-center');seen.add(name);return replacements[name];}
  if(line.startsWith('Pentru support și counter,')){
   const old='Lipsa dovezii pentru support nu justifică un counter.';
   if(!line.endsWith(old))throw Error('archived-evidence-rule-changed');tail++;
   return line.slice(0,-old.length)+'Dă counter numai dacă pasajul selectat demonstrează comportamentul contrar definit pentru acel centru. Numește comportamentul și legătura cu dovada. Un ID eligibil, lipsa unei dovezi favorabile sau o problemă la alt centru nu dovedesc o abatere. Dacă nu poți arăta abaterea, nu da counter.';
  }
  return line;
 });
 if(seen.size!==Object.keys(replacements).length||tail!==1)throw Error('archived-system-does-not-match-revision');
 return lines.join('\n');
}
