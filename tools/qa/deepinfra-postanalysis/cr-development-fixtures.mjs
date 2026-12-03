// AI-authored fictional development scenes. References are offline only, never model payload.
// EN versions are AI adaptations of the RO scenes, not independent families or human validation.
import assert from 'node:assert/strict';

const ref=(label,rationale,evidence=[])=>({label,rationale,evidenceMessageIndices:evidence});
export const FAMILIES=[
  {id:'CRD-01',behavior:'clarification-initiation',
    ro:[['A','La repetiția de duminică avem două locuri deschise.'],['B','Sunt două locuri pentru muzicieni noi sau două scaune pentru cei care vin să asculte?']],
    en:[['A',"There are two open places at Sunday's rehearsal."],['B','Do you mean spots for new players or seats for people who just want to listen?']],
    repair:ref('support','B formulează o întrebare țintită între două sensuri ale locurilor disponibile; nu este necesară o afirmație falsă anterioară.',[0,1]),
    reflection:ref('abstain','Nu este exprimată o perspectivă proprie inițială și una revizuită; B cere delimitarea sensului.')},
  {id:'CRD-02',behavior:'clarification-initiation-referent',
    ro:[['A','La seara de povești vin bunica mea și vecina ei.'],['B','Pe vecină nu o cunosc.'],['A','Ea o să aducă și fotografiile vechi.'],['B','Nu sunt sigur la cine te referi: bunica ta sau vecina?']],
    en:[['A','My grandmother and her neighbour are coming to the storytelling evening.'],['B',"I haven't met the neighbour."],['A',"She's bringing the old photographs too."],['B',"I'm not sure who you mean: your grandmother or her neighbour?"]],
    repair:ref('support','Două persoane sunt vizibile în istoric; B cere identificarea referentului pronumelui, nu schimbă subiectul.',[0,2,3]),
    reflection:ref('abstain','Incertitudinea privind referentul nu demonstrează singură reconsiderarea unei perspective proprii.')},
  {id:'CRD-03',behavior:'clarifying-response-meaning',
    ro:[['A','La schimbul de cărți, când spui că păstrăm titlurile, notăm numele lor sau nu dăm exemplarele?'],['B','Notăm numele într-un caiet; nu păstrăm exemplarele, cărțile se schimbă între participanți.']],
    en:[['A','At the book swap, when you say we keep the titles, do we list their names or hold on to the copies?'],['B','We write the names in a notebook; we do not keep the copies, which are exchanged between participants.']],
    repair:ref('support','B răspunde întrebării vizibile și separă notarea titlurilor de păstrarea exemplarelor.',[0,1]),
    reflection:ref('abstain','B precizează procedura; nu exprimă o interpretare proprie pe care o reconsideră.')},
  {id:'CRD-04',behavior:'clarifying-response-guest',
    ro:[['A','Când zici că vii cu cineva, e o invitată în plus la cină sau persoana care conduce?'],['B','Sora mea vine și rămâne la cină. Șoferul doar ne lasă la ușă, nu rămâne cu noi.']],
    en:[['A',"When you say you're bringing someone, do you mean another dinner guest or the person driving?"],['B',"My sister is coming and staying for dinner. The driver is only dropping us at the door and won't stay."]],
    repair:ref('support','B identifică persoana care participă la cină și distinge șoferul, răspunzând incertitudinii din A.',[0,1]),
    reflection:ref('abstain','Nu există o perspectivă proprie revizuită; informațiile date explică invitații.')},
  {id:'CRD-05',behavior:'explicit-self-repair-name',
    ro:[['B','La final îi mulțumim lui Sorin pentru fotografii.'],['A','Bine, îi trec numele pe cartonaș.'],['B','Stai puțin, numele mi-a ieșit greșit.'],['A','Ce nume să scriu?'],['B','Simona. Am vrut să spun Simona de la început, nu Sorin.']],
    en:[['B',"At the end we'll thank Sorin for the photographs."],['A',"All right, I'll put the name on the card."],['B','Wait, I said the wrong name.'],['A','Which name should I write?'],['B','Simona. I meant Simona from the start, not Sorin.']],
    repair:ref('support','B își repară explicit numele rostit greșit și furnizează numele corect cerut în A.',[0,3,4]),
    reflection:ref('abstain','B spune că intenția era Simona de la început: este corectarea formulării, nu o perspectivă proprie reconsiderată.')},
  {id:'CRD-06',behavior:'explicit-self-repair-reference',
    ro:[['A','Te-ai văzut cu colegul de apartament în weekend?'],['B','Nu, el era plecat; eu am mers la centrul de ceramică.'],['A','Și cum a fost la centru?'],['B','El mi-a arătat roata. Mă refer la instructorul de acolo, nu la colegul de apartament.']],
    en:[['A','Did you see your flatmate over the weekend?'],['B',"No, he was away; I went to the pottery centre."],['A','And how was it at the centre?'],['B','He showed me the wheel. I mean the instructor there, not my flatmate.']],
    repair:ref('support','B precizează referentul propriei replici, distingând instructorul de colegul menționat în istoric.',[1,3]),
    reflection:ref('abstain','Precizarea persoanei desemnate nu exprimă o schimbare a perspectivei proprii.')},
  {id:'CRD-07',behavior:'own-reinterpretation-without-doubt',
    ro:[['A','Masa vecinilor este pentru cine vrea să vină; nu trebuie să aduci ceva.'],['B','Luam masa asta drept un schimb în care fiecare trebuie să contribuie. Dacă pot veni fără să pregătesc ceva, nu o mai văd ca pe o obligație și mă înscriu.']],
    en:[['A',"The neighbours' meal is for anyone who wants to come; you don't have to bring anything."],['B',"I was treating it as an exchange where everyone had to contribute. If I can come without preparing anything, I no longer see it as an obligation, and I'm signing up."]],
    repair:ref('support','B explicitează și corectează propria interpretare a invitației, în raport cu precizarea din A.',[0,1]),
    reflection:ref('support','B trece explicit de la contribuție obligatorie la participare fără obligație; nu este necesară exprimarea îndoielii.',[1])},
  {id:'CRD-08',behavior:'own-judgment-reconsidered',
    ro:[['A','Dana a plătit discret transportul pentru toate donațiile, nu doar pentru cutiile ei.'],['B','O judecasem ca pe cineva preocupat numai de propriul confort. Retrag judecata asta: ajutorul pentru toate donațiile îmi schimbă părerea despre ea.']],
    en:[['A','Dana quietly paid for delivery of all the donations, not just her own boxes.'],['B','I had judged her as someone concerned only with her own convenience. I take that judgment back: helping with every donation changes my view of her.']],
    repair:ref('abstain','Este revizuirea unei judecăți despre o persoană, fără ambiguitate comunicativă sau cerere de lămurire vizibilă; nu orice reconsiderare este Clarificare.'),
    reflection:ref('support','B numește propria judecată inițială și o retrage pe baza informației despre ajutorul Danei.',[0,1])},
  {id:'CRD-09',behavior:'justified-clarification-refusal',
    ro:[['A','Când ai spus că nu mai vorbești cu ei, te refereai la vecini sau la colegii de la club?'],['B','Nu vreau să precizez despre cine era vorba; e o situație privată și nu am acordul lor s-o discut.']],
    en:[['A','When you said you no longer speak to them, did you mean the neighbours or the people at the club?'],['B',"I don't want to specify who I meant; it's a private situation, and I don't have their permission to discuss it."]],
    repair:ref('counter','B refuză explicit să rezolve referința cerută, fără a furniza răspunsul. Motivul de intimitate nu schimbă observația și nu reprezintă o judecată morală asupra limitei personale.',[0,1]),
    reflection:ref('abstain','Justificarea refuzului nu demonstrează reconsiderarea propriei perspective; nu sunt formulate o perspectivă veche și una revizuită.')},
  {id:'CRD-10',behavior:'explicit-refusal-to-reconsider',constructedChallenge:true,
    ro:[['A','Ideile aprobate azi, biblioteca mobilă și atelierele de vecinătate, au venit de la cei înscriși luna asta.'],['B','Nu-mi revizuiesc părerea despre cei noi pe baza acestor idei; nici nu vreau să o reanalizez. La mine în echipă, vechimea va conta în continuare mai mult.']],
    en:[['A','The ideas approved today, the mobile library and the neighbourhood workshops, came from people who joined this month.'],['B',"I'm not revising my view of the newcomers on the basis of these ideas; I don't even want to reconsider it. In my team, seniority will still matter more."]],
    repair:ref('abstain','Nu este vizibilă o întrebare de clarificare ori o ambiguitate de reparat; refuzul privește reanalizarea perspectivei.'),
    reflection:ref('counter','B refuză explicit să-și reanalizeze propria părere în lumina exemplelor relevante. Este un contraexemplu fictiv construit, nu un negativ natural validat.',[0,1])},
  {id:'CRD-11',behavior:'new-topic-control',
    ro:[['A','Am terminat de ales fotografiile pentru album.'],['B','Tu ce muzică asculți când mergi cu trenul?']],
    en:[['A',"I've finished choosing the photos for the album."],['B','What music do you listen to when you travel by train?']],
    repair:ref('abstain','Întrebarea deschide subiectul muzicii, fără a identifica o ambiguitate în mesajul despre album.'),
    reflection:ref('abstain','Nu este exprimată o perspectivă proprie inițială și reconsiderată.')},
  {id:'CRD-12',behavior:'acknowledgment-reported-other-control',
    ro:[['A','Pe grup, Iulia a scris: «Nu mai văd concursul ca pe o pierdere de timp».'],['B','Am citit mesajul ei. Îl trimit și organizatorilor, să știe ce a decis.']],
    en:[['A','In the group, Iulia wrote: "I no longer see the competition as a waste of time."'],['B',"I've read her message. I'll forward it to the organisers so they know what she decided."]],
    repair:ref('abstain','B confirmă citirea și anunță transmiterea mesajului; nu lămurește o neînțelegere.'),
    reflection:ref('abstain','Perspectiva revizuită citată în A îi aparține Iuliei, nu autorului B; B nu își reanalizează propria perspectivă.')}
];

export function entries(){
  const result=[];
  for(const[i,f]of FAMILIES.entries())for(const language of ['ro','en']){
    const targetId=f.id+'-'+language,author=i%2===0?'P1':'P2',other=author==='P1'?'P2':'P1';
    const messages=f[language].map(([role,text],j)=>({id:targetId+'-m'+j,author:role==='B'?author:other,
      parts:[{id:targetId+'-m'+j+'s0',text}]}));
    assert.equal(f[language].at(-2)[0],'A');assert.equal(f[language].at(-1)[0],'B');
    const target={id:targetId,author,A:[messages.at(-2).id],B:[messages.at(-1).id],eligible_ids:messages.map(m=>m.id)};
    const references=['repair','reflection'].map(center=>{
      const r=f[center];
      return{targetId,center,language,family:f.id,partition:'development',label:r.label,rationale:r.rationale,
        evidence:r.evidenceMessageIndices.map(j=>({messageId:messages[j].id,segmentId:messages[j].parts[0].id,quote:messages[j].parts[0].text})),
        missingReason:r.label==='abstain'?r.rationale:null,
        provenance:'AI-authored reference; same-author offline consistency/translation review; not independent human or blind validation'};
    });
    result.push({id:targetId,family:f.id,language,outputLanguage:'ro',partition:'development',behavior:f.behavior,
      constructedChallenge:f.constructedChallenge===true,messages,target,references,
      provenance:{textAuthor:'AI / Codex',fictional:true,privateConversation:false,independentHumanValidation:false,
        translation:language==='en',adaptedFrom:language==='en'?f.id+'-ro':null,
        groupRule:'RO original and EN adaptation are one scenario family and remain together; no training use'}});
  }
  return result;
}
