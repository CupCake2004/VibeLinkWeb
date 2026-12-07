// Writes (or reads) the server control document semantic_analysis_rollout/v1. Only this document.
// Usage: node tools/semantic-release/set-rollout.mjs read
//        node tools/semantic-release/set-rollout.mjs set <enabled:true|false> <dailyBudgetUSD> <perUserDailyRooms>
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const project='vibelink3-888ba',root=fileURLToPath(new URL('../../',import.meta.url));
const cli=createRequire(join(process.env.APPDATA,'npm/node_modules/firebase-tools/lib/auth.js'));
await cli('./requireAuth.js').requireAuth({project,projectRoot:root,...cli('./auth.js').getProjectDefaultAccount(root)});
const headers={Authorization:'Bearer '+await cli('./apiv2.js').getAccessToken(),'Content-Type':'application/json'};
const url='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/semantic_analysis_rollout/v1';
const [action,enabled,usd,rooms]=process.argv.slice(2);
if(action==='set'){
 assert(['true','false'].includes(enabled));const budget=Math.round(Number(usd)*1e6),per=Number(rooms);
 assert(Number.isSafeInteger(budget)&&budget>0&&budget<=50e6&&Number.isSafeInteger(per)&&per>0&&per<=50);
 const body={fields:{schemaVersion:{integerValue:'1'},enabled:{booleanValue:enabled==='true'},dailyBudgetMicroUSD:{integerValue:String(budget)},
  perUserDailyRooms:{integerValue:String(per)},updatedAt:{timestampValue:new Date().toISOString()}}};
 const r=await fetch(url,{method:'PATCH',headers,body:JSON.stringify(body)});assert.equal(r.status,200,'write failed '+r.status);
}
const r=await fetch(url,{headers});const v=await r.json();
console.log(JSON.stringify(r.status===200?Object.fromEntries(Object.entries(v.fields).map(([k,x])=>[k,Object.values(x)[0]])):{status:r.status}));
