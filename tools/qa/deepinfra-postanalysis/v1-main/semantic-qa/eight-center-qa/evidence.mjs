import {buildQuestionCandidate,SYSTEM as PRIOR_SYSTEM} from '../evidence-questions/candidate.mjs';
import {hash} from '../../../../../../functions/postanalysis-direct/plan.mjs';

export const VERSION='qa-v1-eight-concrete-evidence-1';
export const QWEN='Qwen/Qwen3-235B-A22B-Instruct-2507';
export const PAIR=Object.freeze({roomId:'V1-HOLDOUT-RO-02',contributionId:'t3',owner:'P2'});

// Only the prompt changes from the last Llama diagnostic. Six required cells,
// source validation, labels and local calculations come from the same contract.
const evidenceQuestions={
 Claritate:'Ce cuvinte din B fac formularea inteligibilă sau demonstrabil incoerentă? Nu verifica dacă faptul ori referentul extern este adevărat. Nu judeca relevanța în acest centru.',
 Continuitate:'Numește subiectul din A, apoi pasajul din B care îl dezvoltă, oferă o alternativă relevantă sau arată o ruptură demonstrabilă. O încălcare a unei condiții nu este o ruptură dacă B continuă să vorbească despre același lucru.',
 Ascultare:'Arată concret informația sau restricția dată de A, apoi pasajul în care B o folosește, o deformează sau o contrazice. Dacă invoci încălcarea unei cerințe, numește cerința reală, nu o preferință alternativă. Dacă nu poți arăta legătura sau B doar confirmă primirea, abstain.',
 Exprimare:'Identifică poziția și titularul înainte de verdict. Un citat la persoana întâi nu schimbă titularul. Dacă fragmentul e evaluabil și doar redă un fapt, o regulă sau poziția altcuiva, declară abstain cu abstainReason: evaluable-without-own-position și indică B, plus sursa care lămurește titularul dacă este necesară. Dacă B este neinteligibilă ori lipsește referentul necesar, nu declara A₀; folosește abstainReason: none. Verifică dacă B adaugă separat o alegere sau limită proprie înainte să declari absența. A₀ nu este un counter.',
 Clarificare:'Arată întâi ambiguitatea precisă sau cererea de lămurire, apoi replica prin care B o identifică, o lămurește, se autocorectează sau refuză lămurirea. Inițierea țintită se poate vedea în B fără răspuns viitor. Pentru counter trebuie să existe ambele: o ocazie reală de lămurire și refuzul demonstrabil fără răspuns deja dat; dacă nu există ocazia ori nu se vede o acțiune de clarificare, abstain. Încălcarea unei reguli, schimbarea temei, o confirmare sau textul ininteligibil nu sunt singure refuz de lămurire. Nu confunda refuzul de a reevalua o opinie cu refuzul de a furniza lămurirea cerută.',
 Reflecție:'Arată perspectiva proprie anterioară și schimbarea explicită, sau perspectiva proprie și refuzul explicit de a o reevalua în fața unei informații relevante. Ele pot fi în aceeași intervenție. Nu trata refuzul unei acțiuni drept refuzul reconsiderării.',
};
const block=Object.entries(evidenceQuestions).map(([center,question])=>`${center}: ${question}`).join('\n');
export const SYSTEM=`${PRIOR_SYSTEM}

Verificarea dovezii, înainte să închei fiecare celulă:
În justification, numește mai întâi cuvintele sau acțiunea concretă pe care o vezi și din ce mesaj vin. Apoi explică legătura cu regula acestui centru, nu cu alt centru. La abținere, spune ce anume nu poate fi stabilit din pasajul disponibil; nu inventa o dovadă și nu lăsa vreo celulă goală. Folosește numai lista de ID-uri eligibile pentru messageIds, conform contractului de mai sus.
${block}`;

export function buildEightCandidate(plan,contributionId,model=null){
 const base=buildQuestionCandidate(plan,contributionId).body;
 if(model!==null&&model!==QWEN&&model!==base.model)throw Error('unexpected-qa-model');
 const body={...base,model:model??base.model,messages:[{role:'system',content:SYSTEM},base.messages[1]]};
 return {version:VERSION,body,sha256:hash(body)};
}
