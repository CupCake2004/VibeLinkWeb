// Prompt-only QA revision. Do not patch the served bodies of the sealed V2 comparison.
import assert from 'node:assert/strict';
import {VERSION} from '../../../../../../functions/postanalysis-adaptive/attributed-facts-v2.qa.mjs';

export const PROMPT_REVISION='qa-attributed-facts-2-verdict-first-1';
const OLD='Verdictul vine din rubrică, nu din lista de relații. Folosește o relație permisă numai dacă pasajele originale o susțin.';
const OLD_FALLBACK='Când niciun tip disponibil nu se potrivește, păstrează verdictul justificat, folosește unestablished și facts=[]. ';
export const VERDICT_FIRST_INSTRUCTIONS=[
 'Pentru fiecare centru, urmează pașii în această ordine:',
 '1. Stabilește mai întâi verdictul numai după rubrica centrului și mesajele originale eligibile. Nu folosi lista de relații ca să alegi verdictul.',
 '2. Pentru verdictul deja stabilit, alege o relație permisă numai dacă pasajele originale demonstrează exact acea relație și susțin verdictul.',
 '3. Dacă nicio relație permisă nu se potrivește, păstrează verdictul de la pasul 1 și emite relation=unestablished cu facts=[]. Nu schimba verdictul ca să se potrivească unei relații; unestablished nu dă vot.',
 'La Claritate, decide dacă replica B este inteligibilă, nu dacă exprimă o alegere proprie. O relatare inteligibilă despre altcineva poate primi support la Claritate fără să fie o alegere sau o limită proprie la Exprimare. Folosește counter numai dacă formularea este realmente incoerentă sau neinteligibilă conform rubricii. Lipsa unei relații tipizate nu este dovadă de neclaritate.',
].join('\n');

export function withV2VerdictFirst(body){
 const format=body?.response_format?.json_schema;
 assert.equal(format?.name,'qa_attributed_facts_2','verdict-first-requires-v2');
 assert.deepEqual(format.schema.properties.version.enum,[VERSION],'verdict-first-requires-v2');
 const [system,user,...rest]=body.messages;
 assert(system?.role==='system'&&user?.role==='user'&&!rest.length,'verdict-first-requires-original-two-message-body');
 assert.equal(system.content.split(OLD).length,2,'expected-one-old-verdict-instruction');
 assert.equal(system.content.split(OLD_FALLBACK).length,2,'expected-one-old-fallback');
 const revised=structuredClone(body);
 revised.messages[0].content=system.content.replace(OLD,'\n'+VERDICT_FIRST_INSTRUCTIONS+'\n').replace(OLD_FALLBACK,'');
 return revised;
}
