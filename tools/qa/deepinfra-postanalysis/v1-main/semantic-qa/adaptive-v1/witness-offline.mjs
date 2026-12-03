import {replayWitness,saveWitnessArtifact} from './witness-replay.mjs';
import {verifyWitnessControls} from './witness-controls.mjs';
import {exerciseWitnessMemory} from './witness-memory.mjs';

const [replay,controls,memory]=await Promise.all([replayWitness(),verifyWitnessControls(),exerciseWitnessMemory()]);
if(process.argv.slice(2).join(' ')==='--write'){
 await Promise.all([saveWitnessArtifact('replay.json',replay),saveWitnessArtifact('controls.json',controls),saveWitnessArtifact('memory-simulation.json',memory)]);
}else if(process.argv.length>2)throw Error('only --write is accepted (offline)');
console.log(JSON.stringify({providerCalls:0,replay:replay.summary,quotes:replay.quotes,
 controlCases:{total:controls.reviewed,confirmed:controls.confirmed,rejected:controls.rejected,unverified:controls.unverified},
 memory:memory.controlOutcome},null,2));
