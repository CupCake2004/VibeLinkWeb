// Whole-room RAM ledger. No persistent text/hash/vector, Firebase or telemetry.
// At most one running request and one queued replacement survive. Cache hits
// preserve the exact evaluator/version/inputs, not a substitute model decision.
import {TECHNICAL_REASONS,ABSTENTION_REASONS} from './eight-center-contract.mjs';
import {canonicalCenterValue} from './center-release-contract.mjs';
export function createIncrementalContextualEvaluator(evaluator, { onInvalidate = () => {} } = {}) {
  if (typeof evaluator?.evaluateBatch !== 'function' || typeof evaluator.version !== 'string' || !evaluator.version)
    throw new TypeError('invalid-incremental-evaluator');
  const cache = new Map();
  const centerBindings=evaluator.centerBindings?structuredClone(evaluator.centerBindings):null;
  const bindingKey=canonicalCenterValue(centerBindings);
  let generation = 0, active = null, queued = null, closed = false;
  const cancelled = () => new DOMException('Room analysis cancelled', 'AbortError');
  const settle = (job, error, result) => {
    if (job.done) return;
    job.done = true; error ? job.reject(error) : job.resolve(result);
  };
  async function process(job) {
    active = job;
    try {
      if (closed || job.generation !== generation) throw cancelled();
      const input = job.input, keys = await Promise.all(input.opportunities.map(async item => {
        const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([
          input.roomId,input.ownerUid,input.consentRevision??null,evaluator.version,bindingKey,input.centerIds,item])));
        return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
      }));
      const missing = input.opportunities.filter((_, index) => !cache.has(keys[index]));
      const current = new Map(cache);
      if (missing.length) {
        const predictions=[];
        for(let offset=0;offset<missing.length;offset+=64){
          if(closed||job.generation!==generation)throw cancelled();
          const batch={...input,opportunities:missing.slice(offset,offset+64)};
          if(evaluator.evaluateDetailedBatch){
            const d=await evaluator.evaluateDetailedBatch(batch),byKey=new Map(d.decisions.map(r=>[r.dimensionId+'|'+r.opportunityId,r.reason]));
            predictions.push(...d.predictions.map(r=>({...r,reason:byKey.get(r.dimensionId+'|'+r.opportunityId)??'unspecified'})));
          }else predictions.push(...await evaluator.evaluateBatch(batch));
        }
        if (closed || job.generation !== generation) throw cancelled();
        if (!Array.isArray(predictions)) throw new TypeError('invalid-incremental-predictions');
        const byId = new Map(missing.map(item => [item.id, []]));
        const seen=new Set();
        for (const prediction of predictions) {
          const item=missing.find(r=>r.id===prediction?.opportunityId),key=prediction?.dimensionId+'|'+prediction?.opportunityId;
          if (!item || !input.centerIds.includes(prediction.dimensionId) || seen.has(key) ||
              prediction.actorUid!==item.actorUid || !['support','counter','abstain'].includes(prediction.label) ||
              prediction.dimensionId==='expression'&&prediction.label==='counter' ||
              !Array.isArray(prediction.evidenceMessageIds) ||
              prediction.evidenceMessageIds.some(id=>!item.evidenceMessageIds.includes(id))) throw new TypeError('invalid-incremental-predictions');
          seen.add(key);
          const {opportunityId,actorUid,dimensionId,label,evidenceMessageIds}=prediction;
          byId.get(prediction.opportunityId).push({opportunityId,actorUid,dimensionId,label,evidenceMessageIds:[...evidenceMessageIds],
            ...(['decision',...TECHNICAL_REASONS,...ABSTENTION_REASONS].includes(prediction.reason)?{reason:prediction.reason}:{})});
        }
        input.opportunities.forEach((item, index) => {
          if (byId.has(item.id)) {
            const rows=byId.get(item.id);current.set(keys[index],rows);
            // Omitted cells are reported as missing-output and remain retryable.
            // Typed evaluators intentionally omit structural semantic cells.
            const wanted=input.centerIds.filter(c=>!['reciprocity','rhythm'].includes(c));
            if(wanted.every(c=>rows.some(r=>r.dimensionId===c)))cache.set(keys[index],rows);
          }
        });
      }
      const retainedKeys = new Set(keys);
      for (const key of cache.keys()) if (!retainedKeys.has(key)) cache.delete(key);
      settle(job, null, keys.flatMap(key => structuredClone(current.get(key)??[])));
    } catch (error) { settle(job, error); }
    finally {
      job.input = null;
      if (active === job) active = null;
      const next = queued; queued = null;
      if (next) void process(next);
    }
  }
  function clear() {
    generation++; cache.clear();
    if (queued) { settle(queued, cancelled()); queued.input = null; queued = null; }
    if (active) {
      settle(active, cancelled());
      // The owner supplies worker termination. A late completion cannot fill
      // the cache or resolve an invalidated result, even without termination.
    }
    onInvalidate();
  }
  return Object.freeze({ version: evaluator.version,supportsWholeConversation:true,headInventory:evaluator.headInventory?structuredClone(evaluator.headInventory):null,
    get centerBindings(){return centerBindings?structuredClone(centerBindings):null;},
    evaluateBatch(input) {
      if (closed) return Promise.reject(cancelled());
      if (!Array.isArray(input?.opportunities) ||
          new Set(input.opportunities.map(item => item?.id)).size !== input.opportunities.length ||
          !Array.isArray(input.centerIds) || input.centerIds.length > 8)
        return Promise.reject(new TypeError('invalid-incremental-input'));
      const snapshot = structuredClone(input);
      return new Promise((resolve, reject) => {
        const job = { input: snapshot, generation, resolve, reject, done: false };
        if (active) {
          if (queued) { settle(queued, cancelled()); queued.input = null; }
          queued = job;
        } else void process(job);
      });
    },
    clear,
    close() { closed = true; clear(); },
  });
}
